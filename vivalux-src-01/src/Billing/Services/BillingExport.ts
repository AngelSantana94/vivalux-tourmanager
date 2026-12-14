import { supabase } from "../../lib/supabaseClient"; // ajusta la ruta a tu proyecto
import { fetchMonthTours } from "./Billing.adapter";
import { fetchBillingExtras } from "./BillingExtra.adapter";
import { buildMonthBilling } from "../BillingRules";
import { loadOverrides } from "../GuideBilling";

function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

// "2026-10" -> { mes: "octubre", anio: "2026" }
function monthParts(month: string) {
  const [y, m] = month.split("-").map(Number);
  const mes = new Intl.DateTimeFormat("es-ES", { month: "long" }).format(
    new Date(y, m - 1, 1),
  );
  return { mes, anio: String(y) };
}

async function resolveGuideName(guideId: string, hint?: string | null) {
  if (hint) return hint;
  const { data } = await supabase
    .from("guides")
    .select("name")
    .eq("id", guideId)
    .maybeSingle();
  return (data as { name: string | null } | null)?.name ?? "guia";
}

const HEADER = [
  "Fecha",
  "Franja",
  "ID servicio",
  "Tour / Concepto",
  "Ciudad / Detalle",
  "Proveedor",
  "Operador",
  "Rol / Tipo",
  "Cobro",
  "Tu parte (€)",
  "A entregar (€)",
  "Nota",
];
const PERIOD_ORDER = { AM: 0, PM: 1, NT: 2 } as const;

type Cell = string | number | null;
interface Line {
  date: string;
  order: number;
  cells: Cell[];
}

export async function downloadGuideBillingExcel(opts: {
  month: string;
  guideId: string;
  guideName?: string | null;
}) {
  const { month, guideId } = opts;

  const [tours, extrasRes, guideName] = await Promise.all([
    fetchMonthTours(month),
    fetchBillingExtras(month, guideId),
    resolveGuideName(guideId, opts.guideName),
  ]);

  // Mismo cálculo que la tabla, con el tour principal elegido a mano.
  const model = buildMonthBilling(tours, loadOverrides(guideId, month));
  const mine = model.lines.filter((l) => l.guideId === guideId);

  // KPIs (misma lógica que GuideBilling)
  const k = {
    share: 0,
    deliver: 0,
    pending: 0,
    invoiceSum: 0,
    invoiceN: 0,
    cashSum: 0,
    cashN: 0,
  };
  for (const line of mine) {
    if (!line.counted) continue;
    const { fin } = line;
    k.share += fin.guide;
    k.deliver += fin.commission ?? 0;
    if (!fin.rated) k.pending += 1;
    else if (fin.invoiced) {
      k.invoiceSum += fin.guide;
      k.invoiceN += 1;
    } else {
      k.cashSum += fin.guide;
      k.cashN += 1;
    }
  }
  for (const e of extrasRes.items) {
    k.share += e.guide;
    k.deliver += e.commission ?? 0;
    if (e.payment === "invoice") {
      k.invoiceSum += e.guide;
      k.invoiceN += 1;
    } else {
      k.cashSum += e.guide;
      k.cashN += 1;
    }
  }

  // Filas del detalle (tours + extras), ordenadas como la tabla.
  const lines: Line[] = [];

  for (const line of mine) {
    const t = model.tourById.get(line.tourId)!;
    const { fin } = line;
    const cobro = !fin.rated
      ? "Pendiente"
      : fin.invoiced
      ? "Factura"
      : "Efectivo";
    lines.push({
      date: t.date,
      order: PERIOD_ORDER[t.period] * 10 + (line.counted ? 0 : 1),
      cells: [
        t.date,
        t.period,
        t.serviceId ?? "",
        t.tourType ?? "",
        t.city ?? "",
        t.providerName ?? "",
        t.operatorName ?? "",
        line.role === "lead" ? "Lead" : "Back-up",
        cobro,
        line.counted && fin.rated ? fin.guide : null,
        line.counted ? (fin.commission ?? null) : null,
        line.counted
          ? line.manual ? "Elegido a mano" : ""
          : `Ya contado en ${line.countedIn ?? ""}`,
      ],
    });
  }

  for (const e of extrasRes.items) {
    lines.push({
      date: e.date,
      order: 100, // tras los tours de su día
      cells: [
        e.date,
        "",
        e.serviceId ?? "",
        e.quantity ? `${e.concept} ×${e.quantity}` : e.concept,
        e.detail ?? "",
        e.providerName ?? "",
        e.operatorName ?? "",
        e.kind === "radio" ? "Radios" : "Extra",
        e.payment === "invoice" ? "Factura" : "Efectivo",
        e.guide,
        e.commission,
        e.notes ?? "",
      ],
    });
  }

  lines.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  const detailRows: Cell[][] = [
    HEADER,
    ...lines.map((l) => l.cells),
    [],
    ["TOTAL MENSUAL", "", "", "", "", "", "", "", "", k.share, k.deliver, ""],
  ];

  const { mes, anio } = monthParts(month);

  const summaryRows: Cell[][] = [
    ["Guía", guideName],
    ["Mes", `${mes} ${anio}`],
    [],
    ["Concepto", "Importe (€)", "Nº cobros"],
    ["Tu parte", k.share, null],
    ["A entregar (comisión en efectivo)", k.deliver, null],
    ["Facturación", k.invoiceSum, k.invoiceN],
    ["Efectivo", k.cashSum, k.cashN],
    ["Tours pendientes de tarifa", null, k.pending],
  ];

  const XLSX = await import("xlsx");
  const MONEY = "#,##0.00";

  const detail = XLSX.utils.aoa_to_sheet(detailRows);
  detail["!cols"] = [12, 8, 14, 28, 22, 22, 22, 12, 12, 14, 16, 26].map((
    wch,
  ) => ({ wch }));
  for (let r = 1; r < detailRows.length; r++) {
    for (const c of [9, 10]) {
      const cell = detail[XLSX.utils.encode_cell({ r, c })];
      if (cell && typeof cell.v === "number") cell.z = MONEY;
    }
  }

  const summary = XLSX.utils.aoa_to_sheet(summaryRows);
  summary["!cols"] = [{ wch: 36 }, { wch: 16 }, { wch: 12 }];
  for (let r = 4; r < summaryRows.length; r++) {
    const cell = summary[XLSX.utils.encode_cell({ r, c: 1 })];
    if (cell && typeof cell.v === "number") cell.z = MONEY;
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, detail, "Detalle");
  XLSX.utils.book_append_sheet(wb, summary, "Resumen");
  XLSX.writeFile(wb, `${slug(guideName)}-${mes}-${anio}.xlsx`);
}
