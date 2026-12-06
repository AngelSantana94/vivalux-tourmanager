import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, Plus, Share2, Trash2, X } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../login/AuthContext";
import { supabase } from "../../lib/supabaseClient";

// =============================================================================
// Configuración
// =============================================================================

// Las tablas admin_* aún no están en database.types.ts: se consultan con el
// cliente sin tipos. Cuando regeneres los tipos puedes quitar este cast.
const db = supabase as unknown as SupabaseClient;

// Fondo de las superficies: base-100 en tema oscuro y blanco en tema claro.
const SURFACE = "bg-base-100 [html[data-theme='light']_&]:bg-white";

// ⚠️ Bucket donde /api/vouchers/admin guarda los PDF. Ajústalo si es otro.
const ADMIN_BUCKET = "vouchers";

const MAX_ITEMS = 4;
const MAX_GUIDES = 2;

const OPCION_NUEVA = "__nueva__";

interface Descripcion {
  texto: string;
  importe: string;
}

interface Emisor {
  nombre: string;
  btw: string;
  email: string;
  telefono: string;
  ciudad: string;
}

interface VoucherResult {
  id: string;
  pdfUrl: string;
  fileName: string;
}

// Tour de un día, tal como se ofrece en el selector de EXP.
interface TourOpcion {
  id: string;
  service_id: string | null;
  tour_type: string | null;
  operator: string | null;
  status: string | null;
}

// Datos de una empresa ya registrada (salen del último voucher de esa empresa).
interface DatosEmpresa {
  razonSocial: string;
  direccion: string;
  ciudad: string;
  codigoPostal: string;
  docTipo: "CIF" | "NIF";
  docNumero: string;
}

interface HistoryRow {
  id: string;
  numero: number;
  anio: number;
  doc_numero: string;
  empresa: string;
  exp: string;
  total: number;
  pdf_path: string;
  created_at: string;
}

type Tab = "voucher" | "history";

const EMISOR_VACIO: Emisor = {
  nombre: "",
  btw: "",
  email: "",
  telefono: "",
  ciudad: "",
};

async function getAuthHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

// El nombre del operador no es una columna de `tours`: está en la tabla
// `tour_operators` y se une por tour_operator_id. Al pedir
// `tour_operators(name)` en el select, Supabase lo devuelve anidado como
// objeto (o como array de un elemento, según cómo infiera la relación).
function nombreOperador(rel: unknown): string | null {
  const first = Array.isArray(rel) ? rel[0] : rel;
  const name = (first as { name?: unknown } | null | undefined)?.name;
  return typeof name === "string" && name.trim() !== "" ? name : null;
}

// ⚠️ Convierte una fila de admin_vouchers en datos de empresa. Si tus columnas
// se llaman distinto, este es el único sitio que hay que ajustar.
function filaAEmpresa(fila: Record<string, unknown>): DatosEmpresa {
  let docTipo: "CIF" | "NIF" = str(fila.doc_tipo) === "NIF" ? "NIF" : "CIF";
  let docNumero = str(fila.doc_numero);

  // Si doc_numero viniera con el prefijo ("CIF B123"), se separa.
  const m = docNumero.match(/^(CIF|NIF)\s*[:\-]?\s*(.*)$/i);
  if (m && !fila.doc_tipo) {
    docTipo = m[1].toUpperCase() as "CIF" | "NIF";
    docNumero = m[2];
  }

  return {
    razonSocial: str(fila.razon_social),
    direccion: str(fila.direccion),
    ciudad: str(fila.ciudad),
    codigoPostal: str(fila.codigo_postal),
    docTipo,
    docNumero,
  };
}

export default function VoucherAdmin() {
  const { isAdmin } = useAuth();
  const { t } = useTranslation("billing");

  const [tab, setTab] = useState<Tab>("voucher");
  const [historyKey, setHistoryKey] = useState(0);

  // ── Cabecera: EXP = service_id del tour ──
  // Dos modos: elegir el tour (primero el día, luego el tour de ese día) o
  // escribir el EXP a mano. `exp` es siempre el valor final que viaja al PDF.
  const [exp, setExp] = useState("");
  const [expModo, setExpModo] = useState<"tour" | "manual">("tour");
  const [expFecha, setExpFecha] = useState("");
  const [toursDia, setToursDia] = useState<TourOpcion[]>([]);
  const [tourSel, setTourSel] = useState("");
  const [cargandoTours, setCargandoTours] = useState(false);
  const [errorTours, setErrorTours] = useState<string | null>(null);

  // ── TO ──
  const [empresa, setEmpresa] = useState("");
  const [razonSocial, setRazonSocial] = useState("");
  const [direccion, setDireccion] = useState("");
  const [ciudad, setCiudad] = useState("");
  const [codigoPostal, setCodigoPostal] = useState("");
  const [docTipo, setDocTipo] = useState<"CIF" | "NIF">("CIF");
  const [docNumero, setDocNumero] = useState("");

  // Empresas ya registradas: elegirlas de la lista o escribir una nueva.
  const [empresasConocidas, setEmpresasConocidas] = useState<
    Record<string, DatosEmpresa>
  >({});
  const [empresaModoNuevo, setEmpresaModoNuevo] = useState(true);

  // ── Descripciones y Local guide ──
  const [items, setItems] = useState<Descripcion[]>([
    { texto: "", importe: "" },
  ]);

  const [guides, setGuides] = useState<string[]>([""]);

  // ── FROM (se guarda por cuenta) ──
  const [emisor, setEmisor] = useState<Emisor>(EMISOR_VACIO);
  const [emisorGuardado, setEmisorGuardado] = useState(false);
  const [editandoEmisor, setEditandoEmisor] = useState(false);

  const [generando, setGenerando] = useState(false);
  const [resultado, setResultado] = useState<VoucherResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrando, setBorrando] = useState(false);

  // Carga el FROM guardado de esta cuenta (la RLS ya limita a la propia fila).
  useEffect(() => {
    if (!isAdmin) return;

    (async () => {
      const { data } = await db
        .from("admin_voucher_issuers")
        .select("nombre, btw, email, telefono, ciudad")
        .maybeSingle();

      if (data) {
        setEmisor(data as Emisor);
        setEmisorGuardado(true);
      }
    })();
  }, [isAdmin]);

  // Empresas registradas: la fila más reciente de cada empresa manda.
  const cargarEmpresas = useCallback(async () => {
    const { data, error } = await db
      .from("admin_vouchers")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error || !data) return;

    const empresas: Record<string, DatosEmpresa> = {};

    for (const fila of data as Record<string, unknown>[]) {
      const nombre = str(fila.empresa).trim();
      if (nombre && !empresas[nombre]) {
        empresas[nombre] = filaAEmpresa(fila);
      }
    }

    setEmpresasConocidas(empresas);
    setEmpresaModoNuevo(Object.keys(empresas).length === 0);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void cargarEmpresas();
  }, [isAdmin, cargarEmpresas]);

  // Tours del día elegido en el calendario.
  useEffect(() => {
    if (!isAdmin || expModo !== "tour" || !expFecha) {
      setToursDia([]);
      return;
    }

    let cancelled = false;

    setCargandoTours(true);
    setErrorTours(null);

    (async () => {
      // El operador sale de la relación tours.tour_operator_id -> tour_operators.
      const { data, error } = await supabase
        .from("tours")
        .select("id, service_id, tour_type, status, tour_operators(name)")
        .eq("date", expFecha);

      if (cancelled) return;

      if (error) {
        setToursDia([]);
        setErrorTours(t("vouchers.messages.toursLoadError"));
      } else {
        const filas = (data ?? []) as unknown as Record<string, unknown>[];

        const opciones: TourOpcion[] = filas.map((f) => ({
          id: String(f.id),
          service_id: (f.service_id as string | null) ?? null,
          tour_type: (f.tour_type as string | null) ?? null,
          operator: nombreOperador(f.tour_operators),
          status: (f.status as string | null) ?? null,
        }));

        // Orden: operador y, dentro de cada operador, tipo de tour.
        opciones.sort(
          (a, b) =>
            (a.operator ?? "").localeCompare(b.operator ?? "") ||
            (a.tour_type ?? "").localeCompare(b.tour_type ?? ""),
        );

        setToursDia(opciones);
      }

      setCargandoTours(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, expModo, expFecha, t]);

  const cambiarExpModo = (modo: "tour" | "manual") => {
    setExpModo(modo);
    setExp("");
    setTourSel("");
  };

  const cambiarExpFecha = (fecha: string) => {
    setExpFecha(fecha);
    setTourSel("");
    setExp("");
  };

  const elegirTour = (id: string) => {
    setTourSel(id);
    const tour = toursDia.find((td) => td.id === id);
    setExp(tour?.service_id ?? "");
  };

  // Elegir una empresa de la lista trae sus datos; "+ Añadir nueva" pasa a
  // escribirla a mano y borra lo que se había autorrellenado.
  const handleSeleccionarEmpresa = (valor: string) => {
    if (valor === OPCION_NUEVA) {
      setEmpresaModoNuevo(true);
      setEmpresa("");
      setRazonSocial("");
      setDireccion("");
      setCiudad("");
      setCodigoPostal("");
      setDocTipo("CIF");
      setDocNumero("");
      return;
    }

    setEmpresa(valor);

    const conocida = empresasConocidas[valor];
    if (conocida) {
      setRazonSocial(conocida.razonSocial);
      setDireccion(conocida.direccion);
      setCiudad(conocida.ciudad);
      setCodigoPostal(conocida.codigoPostal);
      setDocTipo(conocida.docTipo);
      setDocNumero(conocida.docNumero);
    }
  };

  const total = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.importe) || 0), 0),
    [items],
  );

  const emisorCompleto = Object.values(emisor).every((v) => v.trim() !== "");

  const itemsCompletos = items.every(
    (it) => it.texto.trim() !== "" && Number(it.importe) > 0,
  );

  const camposCompletos =
    exp.trim() !== "" &&
    empresa.trim() !== "" &&
    direccion.trim() !== "" &&
    ciudad.trim() !== "" &&
    codigoPostal.trim() !== "" &&
    docNumero.trim() !== "" &&
    itemsCompletos &&
    emisorCompleto;

  const updateItem = (i: number, campo: keyof Descripcion, valor: string) =>
    setItems((prev) =>
      prev.map((it, idx) => (idx === i ? { ...it, [campo]: valor } : it)),
    );

  const updateGuide = (i: number, valor: string) =>
    setGuides((prev) => prev.map((g, idx) => (idx === i ? valor : g)));

  const handleGenerar = async () => {
    if (!camposCompletos) return;

    setError(null);
    setGenerando(true);

    try {
      const res = await fetch("/api/vouchers/admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeader()),
        },
        body: JSON.stringify({
          exp,
          empresa,
          razonSocial,
          direccion,
          ciudad,
          codigoPostal,
          docTipo,
          docNumero,
          items: items.map((it) => ({
            descripcion: it.texto,
            importe: Number(it.importe),
          })),
          localGuides: guides.map((g) => g.trim()).filter(Boolean),
          from: emisor,
        }),
      });

      if (!res.ok) {
        const msg = await res.json().catch(() => null);
        throw new Error(msg?.error ?? t("vouchers.messages.generationError"));
      }

      setResultado((await res.json()) as VoucherResult);
      setHistoryKey((k) => k + 1);

      // Se vacía el documento; el FROM se queda (ya quedó guardado).
      setExp("");
      setExpFecha("");
      setTourSel("");
      setEmpresa("");
      setRazonSocial("");
      setDireccion("");
      setCiudad("");
      setCodigoPostal("");
      setDocTipo("CIF");
      setDocNumero("");
      setItems([{ texto: "", importe: "" }]);
      setGuides([""]);
      setEmisorGuardado(true);
      setEditandoEmisor(false);

      // La empresa recién usada pasa a estar en la lista.
      void cargarEmpresas();
    } catch (e) {
      setError(
        e instanceof Error && e.message
          ? e.message
          : t("vouchers.messages.generationError"),
      );
    } finally {
      setGenerando(false);
    }
  };

  // ── Descargar ──
  const handleDescargar = async () => {
    if (!resultado) return;

    try {
      const res = await fetch(resultado.pdfUrl);
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = resultado.fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(resultado.pdfUrl, "_blank");
    }
  };

  // ── Compartir como archivo adjunto ──
  const handleCompartir = async () => {
    if (!resultado) return;

    try {
      const res = await fetch(resultado.pdfUrl);
      const blob = await res.blob();

      const file = new File([blob], resultado.fileName, {
        type: "application/pdf",
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: t("vouchers.messages.voucherTitle"),
          text: t("vouchers.messages.voucherText"),
        });
      } else if (navigator.share) {
        await navigator.share({
          title: t("vouchers.messages.voucherTitle"),
          url: resultado.pdfUrl,
        });
      } else {
        await navigator.clipboard.writeText(resultado.pdfUrl);
        alert(t("vouchers.messages.linkCopied"));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        console.error("Error al compartir:", err);
      }
    }
  };

  const handleBorrar = async () => {
    if (!resultado) return;

    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) {
      return;
    }

    setBorrando(true);

    try {
      const res = await fetch(`/api/vouchers/admin/${resultado.id}`, {
        method: "DELETE",
        headers: await getAuthHeader(),
      });

      if (!res.ok) throw new Error();

      setResultado(null);
      setHistoryKey((k) => k + 1);
    } catch {
      setError(t("vouchers.messages.deleteError"));
    } finally {
      setBorrando(false);
    }
  };

  const handleLimpiarVentana = () => {
    setResultado(null);
    setError(null);
  };

  if (!isAdmin) {
    return (
      <div className="p-6 text-sm opacity-70">
        {t("vouchers.messages.adminOnly")}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-8">
      <div>
        <h1 className="text-2xl font-black tracking-tight">
          {t("vouchers.adminTitle")}
        </h1>
      </div>

      <div className="mx-auto w-full max-w-xl">
        {/* ── Pestañas ── */}
        <div
          role="tablist"
          className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-base-200 p-1"
        >
          {(
            [
              ["voucher", t("vouchers.tabs.voucher")],
              ["history", t("vouchers.tabs.history")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
                tab === key
                  ? "bg-base-100 [html[data-theme='light']_&]:bg-white shadow-sm"
                  : "opacity-50 hover:opacity-80"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "voucher" ? (
          <>
            <div
              className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 space-y-6 shadow-sm`}
            >
              {/* ── EXP ── */}
              <Seccion titulo={t("vouchers.exp.title")}>
                <div role="tablist" className="tabs tabs-boxed w-fit">
                  <button
                    type="button"
                    role="tab"
                    className={`tab ${expModo === "tour" ? "tab-active" : ""}`}
                    onClick={() => cambiarExpModo("tour")}
                  >
                    {t("vouchers.exp.chooseTour")}
                  </button>

                  <button
                    type="button"
                    role="tab"
                    className={`tab ${expModo === "manual" ? "tab-active" : ""}`}
                    onClick={() => cambiarExpModo("manual")}
                  >
                    {t("vouchers.exp.writeManually")}
                  </button>
                </div>

                {expModo === "manual" ? (
                  <Campo
                    label={t("vouchers.exp.title")}
                    value={exp}
                    onChange={setExp}
                  />
                ) : (
                  <>
                    <Campo
                      label={t("vouchers.exp.tourDay")}
                      value={expFecha}
                      onChange={cambiarExpFecha}
                      type="date"
                    />

                    {expFecha && (
                      <label className="block">
                        <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
                          {t("vouchers.exp.tour")}
                        </span>

                        <select
                          value={tourSel}
                          onChange={(e) => elegirTour(e.target.value)}
                          disabled={cargandoTours || toursDia.length === 0}
                          className={`select select-bordered w-full ${SURFACE}`}
                        >
                          <option value="" disabled>
                            {cargandoTours
                              ? t("vouchers.exp.loadingTours")
                              : toursDia.length === 0
                                ? t("vouchers.exp.noToursThatDay")
                                : t("vouchers.exp.selectTour")}
                          </option>

                          {/* Operador · Tipo de tour · ID */}
                          {toursDia.map((td) => (
                            <option
                              key={td.id}
                              value={td.id}
                              disabled={!td.service_id}
                            >
                              {`${
                                td.operator ?? t("vouchers.exp.noOperator")
                              } · ${
                                td.tour_type ?? t("vouchers.exp.noName")
                              } · ${td.service_id ?? t("vouchers.exp.noId")}${
                                td.status === "Cancelado"
                                  ? ` (${t("vouchers.exp.cancelled")})`
                                  : ""
                              }`}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {errorTours && (
                      <p className="text-xs text-red-500">{errorTours}</p>
                    )}

                    {exp && (
                      <p className="text-xs opacity-60">
                        {t("vouchers.exp.expLabel")}:{" "}
                        <span className="font-bold">{exp}</span>
                      </p>
                    )}
                  </>
                )}
              </Seccion>

              {/* ── TO ── */}
              <Seccion titulo={t("vouchers.sections.to")}>
                <ComboBox
                  label={t("vouchers.to.company")}
                  valorLibre={empresa}
                  onChangeLibre={setEmpresa}
                  modoNuevo={empresaModoNuevo}
                  onVolverALista={() => setEmpresaModoNuevo(false)}
                  opciones={Object.keys(empresasConocidas).sort((a, b) =>
                    a.localeCompare(b),
                  )}
                  onSeleccionar={handleSeleccionarEmpresa}
                />

                <Campo
                  label={t("vouchers.to.businessNameOptional")}
                  value={razonSocial}
                  onChange={setRazonSocial}
                />

                <Campo
                  label={t("vouchers.to.address")}
                  value={direccion}
                  onChange={setDireccion}
                />

                <div className="grid grid-cols-2 gap-4">
                  <Campo
                    label={t("vouchers.to.city")}
                    value={ciudad}
                    onChange={setCiudad}
                  />

                  <Campo
                    label={t("vouchers.to.postalCode")}
                    value={codigoPostal}
                    onChange={setCodigoPostal}
                  />
                </div>

                <div className="grid grid-cols-[6rem_1fr] gap-4">
                  <label className="block">
                    <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
                      {t("vouchers.to.type")}
                    </span>

                    <select
                      value={docTipo}
                      onChange={(e) =>
                        setDocTipo(e.target.value as "CIF" | "NIF")
                      }
                      className={`select select-bordered w-full ${SURFACE}`}
                    >
                      <option value="CIF">CIF</option>
                      <option value="NIF">NIF</option>
                    </select>
                  </label>

                  <Campo
                    label={t("vouchers.to.number")}
                    value={docNumero}
                    onChange={setDocNumero}
                  />
                </div>
              </Seccion>

              {/* ── Descripciones ── */}
              <Seccion titulo={t("vouchers.sections.description")}>
                {items.map((it, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[1fr_7rem_2rem] gap-2 items-end"
                  >
                    <Campo
                      label={
                        i === 0
                          ? t("vouchers.description.description")
                          : t("vouchers.description.descriptionNumber", {
                              number: i + 1,
                            })
                      }
                      value={it.texto}
                      onChange={(v) => updateItem(i, "texto", v)}
                      maxLength={90}
                    />

                    <Campo
                      label={t("vouchers.description.amount")}
                      value={it.importe}
                      onChange={(v) => updateItem(i, "importe", v)}
                      type="number"
                    />

                    {i > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setItems((prev) => prev.filter((_, idx) => idx !== i))
                        }
                        className="btn btn-ghost btn-sm btn-square mb-1"
                        aria-label={t("vouchers.description.remove")}
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => [...prev, { texto: "", importe: "" }])
                  }
                  disabled={items.length >= MAX_ITEMS}
                  className="btn btn-sm btn-ghost gap-1.5 self-start disabled:opacity-30"
                >
                  <Plus size={14} />

                  {t("vouchers.description.add")}

                  <span className="opacity-50">
                    ({items.length}/{MAX_ITEMS})
                  </span>
                </button>

                <div className="flex items-center justify-between border-t border-base-content/10 pt-3">
                  <span className="text-sm font-bold">
                    {t("vouchers.description.total")}
                  </span>

                  <span className="text-sm font-bold">
                    {total.toFixed(2)} €
                  </span>
                </div>
              </Seccion>

              {/* ── Local guide ── */}
              <Seccion titulo={t("vouchers.sections.localGuide")}>
                {guides.map((g, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-[1fr_2rem] gap-2 items-end"
                  >
                    <Campo
                      label={
                        i === 0
                          ? t("vouchers.localGuide.label")
                          : t("vouchers.localGuide.number", { number: i + 1 })
                      }
                      value={g}
                      onChange={(v) => updateGuide(i, v)}
                      maxLength={60}
                    />

                    {i > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setGuides((prev) =>
                            prev.filter((_, idx) => idx !== i),
                          )
                        }
                        className="btn btn-ghost btn-sm btn-square mb-1"
                        aria-label={t("vouchers.localGuide.remove")}
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => setGuides((prev) => [...prev, ""])}
                  disabled={guides.length >= MAX_GUIDES}
                  className="btn btn-sm btn-ghost gap-1.5 self-start disabled:opacity-30"
                >
                  <Plus size={14} />

                  {t("vouchers.localGuide.add")}
                </button>
              </Seccion>

              {/* ── FROM ── */}
              <Seccion titulo={t("vouchers.sections.from")}>
                {emisorGuardado && !editandoEmisor ? (
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-base-content/10 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-bold truncate">{emisor.nombre}</p>

                      <p className="opacity-60 truncate">BTW {emisor.btw}</p>

                      <p className="opacity-60 truncate">{emisor.email}</p>

                      <p className="opacity-60 truncate">{emisor.telefono}</p>

                      <p className="opacity-60 truncate">{emisor.ciudad}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditandoEmisor(true)}
                      className="btn btn-ghost btn-xs shrink-0"
                    >
                      {t("vouchers.from.change")}
                    </button>
                  </div>
                ) : (
                  <>
                    <Campo
                      label={t("vouchers.from.name")}
                      value={emisor.nombre}
                      onChange={(v) => setEmisor((p) => ({ ...p, nombre: v }))}
                    />

                    <Campo
                      label={t("vouchers.from.btw")}
                      value={emisor.btw}
                      onChange={(v) => setEmisor((p) => ({ ...p, btw: v }))}
                    />

                    <Campo
                      label={t("vouchers.from.email")}
                      value={emisor.email}
                      onChange={(v) => setEmisor((p) => ({ ...p, email: v }))}
                      type="email"
                    />

                    <Campo
                      label={t("vouchers.from.phone")}
                      value={emisor.telefono}
                      onChange={(v) =>
                        setEmisor((p) => ({ ...p, telefono: v }))
                      }
                      type="tel"
                    />

                    <Campo
                      label={t("vouchers.from.city")}
                      value={emisor.ciudad}
                      onChange={(v) => setEmisor((p) => ({ ...p, ciudad: v }))}
                    />

                    <p className="text-xs opacity-50">
                      {t("vouchers.from.savedMessage")}
                    </p>
                  </>
                )}
              </Seccion>
            </div>

            {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

            <button
              onClick={handleGenerar}
              disabled={!camposCompletos || generando}
              className="btn mt-6 w-full bg-base-content text-base-100 hover:bg-base-content/85 border-none font-semibold disabled:opacity-30"
            >
              {generando ? (
                <>
                  <span className="loading loading-spinner loading-sm" />
                  {t("vouchers.actions.generating")}
                </>
              ) : (
                t("vouchers.actions.generate")
              )}
            </button>
          </>
        ) : (
          <AdminHistory
            refreshKey={historyKey}
            onOpen={(r) => {
              setError(null);
              setResultado(r);
            }}
            onDeleted={(id) => {
              // si el voucher borrado es el que está abierto abajo, se cierra
              if (resultado?.id === id) setResultado(null);
            }}
          />
        )}

        {/* Resultado (recién generado o abierto desde el historial) */}
        {resultado && (
          <div
            className={`mt-8 ${SURFACE} border border-base-content/10 rounded-2xl p-5 shadow-sm`}
          >
            <h2 className="mb-3 text-xs font-bold opacity-40 uppercase tracking-widest">
              {t("vouchers.generated")}
            </h2>

            <div className="overflow-hidden rounded-xl border border-base-content/10">
              <iframe
                src={resultado.pdfUrl}
                title={t("vouchers.generated")}
                className="h-[70vh] w-full"
              />
            </div>

            {tab === "history" && error && (
              <p className="mt-3 text-sm text-red-500">{error}</p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={handleCompartir}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Share2 size={14} />
                {t("vouchers.actions.share")}
              </button>

              <button
                onClick={handleDescargar}
                className="btn btn-sm gap-2 bg-base-200 hover:bg-base-300 border-none"
              >
                <Download size={14} />
                {t("vouchers.actions.download")}
              </button>

              <button
                onClick={handleBorrar}
                disabled={borrando}
                className={`btn btn-sm gap-2 ${SURFACE} text-red-500 hover:bg-red-50 border-none disabled:opacity-40`}
              >
                {borrando ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Trash2 size={14} />
                )}

                {t("vouchers.actions.delete")}
              </button>

              <button
                onClick={handleLimpiarVentana}
                className="btn btn-sm btn-ghost ml-auto"
              >
                {t("vouchers.actions.clearWindow")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Historial de vouchers de admin ─────────────────────────────────────
// Lee la tabla admin_vouchers y genera la URL firmada solo al abrir uno
// (las firmadas caducan, por eso no se guardan).
function AdminHistory({
  refreshKey,
  onOpen,
  onDeleted,
}: {
  refreshKey: number;
  onOpen: (r: VoucherResult) => void;
  onDeleted: (id: string) => void;
}) {
  const { t, i18n } = useTranslation("billing");
  const [rows, setRows] = useState<HistoryRow[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }); // "" = todos

  useEffect(() => {
    let cancelled = false;
    setRows(null);

    (async () => {
      let q = db
        .from("admin_vouchers")
        .select(
          "id, numero, anio, doc_numero, empresa, exp, total, pdf_path, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(200);

      if (month) {
        const [y, mo] = month.split("-").map(Number);
        q = q
          .gte("created_at", new Date(y, mo - 1, 1).toISOString())
          .lt("created_at", new Date(y, mo, 1).toISOString());
      }

      const { data, error } = await q;
      if (cancelled) return;
      if (error) setError(t("vouchers.history.loadError"));
      setRows((data as HistoryRow[]) ?? []);
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, month, t]);

  async function openRow(r: HistoryRow) {
    setOpening(r.id);
    setError(null);

    const { data, error } = await supabase.storage
      .from(ADMIN_BUCKET)
      .createSignedUrl(r.pdf_path, 60 * 60);

    setOpening(null);

    if (error || !data) {
      setError(t("vouchers.history.openError"));
      return;
    }

    onOpen({
      id: r.id,
      pdfUrl: data.signedUrl,
      fileName: r.pdf_path.split("/").pop() || `Voucher_${r.numero}.pdf`,
    });
  }

  async function deleteRow(r: HistoryRow) {
    if (!window.confirm(t("vouchers.messages.deleteConfirmation"))) return;
    setDeleting(r.id);
    setError(null);
    try {
      const res = await fetch(`/api/vouchers/admin/${r.id}`, {
        method: "DELETE",
        headers: await getAuthHeader(),
      });
      if (!res.ok) throw new Error();
      setRows((prev) => prev?.filter((x) => x.id !== r.id) ?? prev);
      onDeleted(r.id);
    } catch {
      setError(t("vouchers.messages.deleteError"));
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div
      className={`${SURFACE} border border-base-content/10 rounded-2xl p-5 shadow-sm`}
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-xs font-bold opacity-40 uppercase tracking-widest">
          {t("vouchers.history.title")}
        </h2>
        <div className="ml-auto flex items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="input input-bordered input-sm"
            aria-label={t("vouchers.history.monthLabel")}
          />
          {month && (
            <button
              type="button"
              onClick={() => setMonth("")}
              className="btn btn-ghost btn-xs"
            >
              {t("vouchers.history.showAll")}
            </button>
          )}
        </div>
      </div>

      {error && <p className="mb-2 text-sm text-red-500">{error}</p>}

      {!rows ? (
        <span className="loading loading-spinner loading-sm" />
      ) : rows.length === 0 ? (
        <p className="text-sm opacity-50">
          {month
            ? t("vouchers.history.noneInMonth")
            : t("vouchers.history.noneYet")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex items-center gap-1 border-b border-base-content/5 last:border-none"
            >
              <button
                type="button"
                onClick={() => openRow(r)}
                disabled={opening === r.id || deleting === r.id}
                className="flex-1 min-w-0 flex items-center gap-3 py-2.5 text-left hover:bg-base-content/[0.03] disabled:opacity-50"
              >
                <FileText size={16} className="opacity-40 shrink-0" />

                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold truncate">
                    {r.empresa}
                  </span>
                  <span className="block text-xs opacity-50 truncate">
                    {r.doc_numero} · {r.exp} ·{" "}
                    {new Date(r.created_at).toLocaleDateString(i18n.language)}
                  </span>
                </span>

                <span className="text-sm font-semibold shrink-0">
                  {Number(r.total).toFixed(2)} €
                </span>
              </button>

              <button
                type="button"
                onClick={() => deleteRow(r)}
                disabled={deleting === r.id}
                className="btn btn-ghost btn-xs btn-square text-red-500 disabled:opacity-40"
                aria-label={t("vouchers.history.deleteVoucher")}
                title={t("vouchers.history.deleteVoucher")}
              >
                {deleting === r.id ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <Trash2 size={14} />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ─── Sección con título ─────────────────────────────────────────────────
function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xs font-black uppercase tracking-widest opacity-60">
        {titulo}
      </h2>

      {children}
    </section>
  );
}

// ─── Campo de texto simple ──────────────────────────────────────────────
function Campo({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (valor: string) => void;
  type?: string;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
        {label}
      </span>

      <input
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        step={type === "number" ? "0.01" : undefined}
        min={type === "number" ? "0" : undefined}
        onChange={(e) => onChange(e.target.value)}
        className={`input input-bordered w-full ${SURFACE}`}
      />
    </label>
  );
}

// ─── Selector con opción "Añadir nueva" (lista ↔ texto libre) ───────────
function ComboBox({
  label,
  valorLibre,
  onChangeLibre,
  modoNuevo,
  onVolverALista,
  opciones,
  onSeleccionar,
}: {
  label: string;
  valorLibre: string;
  onChangeLibre: (valor: string) => void;
  modoNuevo: boolean;
  onVolverALista: () => void;
  opciones: string[];
  onSeleccionar: (valor: string) => void;
}) {
  const { t } = useTranslation("billing");

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold opacity-40 uppercase tracking-wider">
        {label}
      </span>

      {modoNuevo ? (
        <div className="flex flex-col gap-1">
          <input
            type="text"
            value={valorLibre}
            onChange={(e) => onChangeLibre(e.target.value)}
            className={`input input-bordered w-full ${SURFACE}`}
          />

          {opciones.length > 0 && (
            <button
              type="button"
              onClick={onVolverALista}
              className="self-start text-xs opacity-50 hover:opacity-90 underline"
            >
              {t("vouchers.actions.chooseFromList")}
            </button>
          )}
        </div>
      ) : (
        <select
          value={valorLibre || ""}
          onChange={(e) => onSeleccionar(e.target.value)}
          className={`select select-bordered w-full ${SURFACE}`}
        >
          <option value="" disabled>
            {t("vouchers.actions.selectOption")}
          </option>

          {opciones.map((op) => (
            <option key={op} value={op}>
              {op}
            </option>
          ))}

          <option value={OPCION_NUEVA}>+ {t("vouchers.actions.addNew")}</option>
        </select>
      )}
    </label>
  );
}
