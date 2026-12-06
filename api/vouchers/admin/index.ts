import type { VercelRequest, VercelResponse } from "@vercel/node";
import { PDFDocument, rgb } from "pdf-lib";
import type { PDFFont, PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Cliente SIN tipos genéricos a propósito: las tablas admin_* y la función
// next_admin_voucher_number todavía no están en database.types.ts. Cuando
// regeneres los tipos puedes volver a pasarle <Database>.
function getSupabaseParaPeticion(req: VercelRequest): SupabaseClient | null {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return null;

  return createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } },
  );
}

const BUCKET = "vouchers";
const STORAGE_PREFIX = "admin"; // vouchers/admin/<user_id>/<año>/<archivo>.pdf

// ─── ARCHIVOS (plantilla + fuentes estáticas) ────────────────────────────────
// Las fuentes deben ser TTF ESTÁTICOS (no variables): pdf-lib no puede elegir
// el peso de una fuente variable, por eso Regular y Bold van en archivos aparte.
const TEMPLATE_PATH = "src/assets/voucher_admin_template.pdf";
const FONT_PATHS = {
  dmRegular: "src/assets/fonts/DMSans-Regular.ttf",
  dmBold: "src/assets/fonts/DMSans-Bold.ttf",
  josefinRegular: "src/assets/fonts/JosefinSans-Regular.ttf",
  josefinBold: "src/assets/fonts/JosefinSans-Bold.ttf",
};

// ─── TIPOS ───────────────────────────────────────────────────────────────────
interface VoucherItem {
  descripcion: string;
  importe: number;
}

interface Emisor {
  nombre: string;
  btw: string;
  email: string;
  telefono: string;
  ciudad: string;
}

interface VoucherAdminInput {
  exp: string;
  empresa: string;
  razonSocial: string; // opcional
  direccion: string;
  ciudad: string;
  codigoPostal: string;
  docTipo: "CIF" | "NIF";
  docNumero: string;
  items: VoucherItem[]; // 1..4
  localGuides: string[]; // 0..2
  from: Emisor;
}

const MAX_ITEMS = 4;
const MAX_GUIDES = 2;

// ─── GEOMETRÍA ───────────────────────────────────────────────────────────────
// Todas las medidas están en puntos PDF con origen ARRIBA-izquierda (como se
// ven en pantalla). `baseline` = línea base del texto. La plantilla es A4
// (595.28 x 841.89) y estas cifras salen de medirla junto al voucher de ejemplo.
const INK = rgb(43 / 255, 41 / 255, 41 / 255);

const L = {
  // Cabecera
  voucherX: 117.5,
  headerBase: 71.8,
  fechaX: 461,
  expX: 418.5,
  expBase: 170.2,
  expRule: { x: 376.8, top: 177.7, h: 1.3 }, // la raya a la derecha de EXP

  // Bloque TO
  toX: 52.5,
  toFirstBase: 280.2,
  toPitch: 12.4,
  toMaxWidth: 300,

  // Tabla
  tableX: 55.2,
  tableW: 301.2,
  textX: 59.5,
  priceRight: 352,
  firstTextBase: 462.5,
  firstPriceBase: 463.2,
  rowPitch: 27,
  rule1FromLastPrice: 27.4, // desde la última fila hasta la raya sobre el TOTAL
  totalFromRule1: 19.2,
  rule2FromRule1: 30.8,
  localFromRule2: 21.2,
  ruleH: 1.2,
  totalX: 60.5,
  localX: 57.5,

  // FROM
  fromNameX: 419,
  fromNameMaxRight: 536,
  fromRight: 533,
  fromNameBase: 725.2,
  fromFirstBase: 740.8,
  fromPitch: 12.4,
  fromMinLeft: 377,
};

// Espaciado entre letras (en em). pdf-lib no lo soporta de serie: se dibuja
// letra a letra. Calculado a ojo sobre el ejemplo; si tras el primer PDF ves
// algún texto más apretado o más suelto que en el original, retoca SOLO estos.
const TRACK = {
  header: 0.12, // VOUCHER / FECHA
  exp: 0.09, // valor de EXP
  to: 0.12, // bloque TO
  from: 0.12, // bloque FROM
};

// ─── HELPERS DE TEXTO ────────────────────────────────────────────────────────
function clean(v: unknown, max: number): string {
  return typeof v === "string"
    ? v.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

const upper = (s: string) => s.toLocaleUpperCase("es-ES");

function textWidth(
  text: string,
  font: PDFFont,
  size: number,
  tracking: number,
): number {
  return font.widthOfTextAtSize(text, size) +
    tracking * Math.max([...text].length - 1, 0);
}

interface DrawOpts {
  font: PDFFont;
  size: number;
  tracking?: number; // en puntos
  align?: "left" | "right";
}

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  baseline: number,
  { font, size, tracking = 0, align = "left" }: DrawOpts,
) {
  if (!text) return;
  const y = page.getHeight() - baseline;
  let cx = align === "right" ? x - textWidth(text, font, size, tracking) : x;

  if (!tracking) {
    page.drawText(text, { x: cx, y, size, font, color: INK });
    return;
  }
  for (const ch of text) {
    page.drawText(ch, { x: cx, y, size, font, color: INK });
    cx += font.widthOfTextAtSize(ch, size) + tracking;
  }
}

// Reduce el tamaño hasta que quepa; si aun así no cabe, recorta con "...".
function fit(
  text: string,
  font: PDFFont,
  size: number,
  trackingEm: number,
  maxWidth: number,
  minSize: number,
): { text: string; size: number } {
  let s = size;
  while (
    s > minSize &&
    textWidth(text, font, s, trackingEm * s) > maxWidth
  ) s -= 0.2;

  let t = text;
  while (
    t.length > 1 &&
    textWidth(t, font, s, trackingEm * s) > maxWidth
  ) t = t.slice(0, -1);
  return { text: t === text ? t : `${t.trimEnd()}...`, size: s };
}

// Parte el texto en líneas que caben en maxWidth (máx. maxLines; la última se
// recorta con "..." si sobra texto). Parte palabras gigantes por letras.
function wrap(
  text: string,
  font: PDFFont,
  size: number,
  tracking: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  const fits = (s: string) => textWidth(s, font, size, tracking) <= maxWidth;
  const lines: string[] = [];
  let current = "";

  for (const word of text.split(" ")) {
    const candidate = current ? `${current} ${word}` : word;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    while (!fits(current) && current.length > 1) {
      let cut = current.length - 1;
      while (cut > 1 && !fits(current.slice(0, cut))) cut--;
      lines.push(current.slice(0, cut));
      current = current.slice(cut);
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && !fits(`${last}...`)) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}...`;
  return kept;
}

function formatImporte(n: number): string {
  return Number.isInteger(n) ? `${n}€` : `${n.toFixed(2).replace(".", ",")}€`;
}

// Fecha y año en hora de Bruselas (el servidor de Vercel va en UTC; así el
// voucher del 31/12 por la noche no salta de año antes de tiempo).
function fechaBruselas(): { texto: string; anio: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Brussels",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return {
    texto: `${get("day")}- ${get("month")}- ${get("year")}`, // "01- 10- 2026"
    anio: Number(get("year")),
  };
}

// ─── PDF ─────────────────────────────────────────────────────────────────────
async function generarPdf(
  d: VoucherAdminInput,
  numeroTexto: string,
  fecha: string,
  total: number,
): Promise<Uint8Array> {
  const root = process.cwd();
  const plantilla = await PDFDocument.load(
    fs.readFileSync(path.join(root, TEMPLATE_PATH)),
  );
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const [paginaPlantilla] = await pdfDoc.copyPages(plantilla, [0]);
  pdfDoc.addPage(paginaPlantilla);

  const read = (p: string) => fs.readFileSync(path.join(root, p));
  const dmRegular = await pdfDoc.embedFont(read(FONT_PATHS.dmRegular));
  const dmBold = await pdfDoc.embedFont(read(FONT_PATHS.dmBold));
  const josefinRegular = await pdfDoc.embedFont(
    read(FONT_PATHS.josefinRegular),
  );
  const josefinBold = await pdfDoc.embedFont(read(FONT_PATHS.josefinBold));

  const page = pdfDoc.getPages()[0];
  const H = page.getHeight();

  const rect = (x: number, top: number, w: number, h: number) =>
    page.drawRectangle({ x, y: H - top - h, width: w, height: h, color: INK });

  // ── Cabecera ──
  drawText(page, numeroTexto, L.voucherX, L.headerBase, {
    font: dmRegular,
    size: 9.6,
    tracking: TRACK.header * 9.6,
  });
  drawText(page, fecha, L.fechaX, L.headerBase, {
    font: dmRegular,
    size: 9.6,
    tracking: TRACK.header * 9.6,
  });
  drawText(page, upper(d.exp), L.expX, L.expBase, {
    font: dmBold,
    size: 13.3,
    tracking: TRACK.exp * 13.3,
  });
  // La plantilla vacía no trae la raya de EXP que sí tiene el voucher original.
  rect(L.expRule.x, L.expRule.top, page.getWidth() - L.expRule.x, L.expRule.h);

  // ── TO ──
  const SIZE_TO = 9.6;
  const trackTo = TRACK.to * SIZE_TO;
  const toBlocks: { lines: string[]; bold: boolean }[] = [];
  const addBlock = (text: string, bold: boolean, maxLines: number) => {
    if (!text) return;
    toBlocks.push({
      lines: wrap(
        upper(text),
        bold ? dmBold : dmRegular,
        SIZE_TO,
        trackTo,
        L.toMaxWidth,
        maxLines,
      ),
      bold,
    });
  };
  addBlock(d.empresa, true, 2);
  addBlock(d.razonSocial, false, 2);
  addBlock(d.direccion, false, 2);
  addBlock(`${d.codigoPostal} ${d.ciudad}`, false, 1); // CP y ciudad, misma fila
  const docNumero = d.docNumero.toUpperCase().startsWith(d.docTipo)
    ? d.docNumero
    : `${d.docTipo}: ${d.docNumero}`;
  addBlock(docNumero, false, 1);

  let lineIdx = 0;
  for (const block of toBlocks) {
    for (const line of block.lines) {
      drawText(page, line, L.toX, L.toFirstBase + lineIdx * L.toPitch, {
        font: block.bold ? dmBold : dmRegular,
        size: SIZE_TO,
        tracking: trackTo,
      });
      lineIdx++;
    }
  }

  // ── Descripciones (1..4 filas) ──
  d.items.forEach((item, i) => {
    const textBase = L.firstTextBase + i * L.rowPitch;
    const priceBase = L.firstPriceBase + i * L.rowPitch;

    const price = formatImporte(item.importe);
    const priceW = dmRegular.widthOfTextAtSize(price, 10.8);
    const fitted = fit(
      item.descripcion,
      josefinRegular,
      10.8,
      0,
      L.priceRight - priceW - 16 - L.textX,
      8,
    );
    drawText(page, fitted.text, L.textX, textBase, {
      font: josefinRegular,
      size: fitted.size,
    });
    drawText(page, price, L.priceRight, priceBase, {
      font: dmRegular,
      size: 10.8,
      align: "right",
    });
  });

  // ── TOTAL y Local guide: bajan según el número de filas ──
  const lastPriceBase = L.firstPriceBase + (d.items.length - 1) * L.rowPitch;
  const rule1 = lastPriceBase + L.rule1FromLastPrice;
  const rule2 = rule1 + L.rule2FromRule1;

  rect(L.tableX, rule1 - L.ruleH / 2, L.tableW, L.ruleH);
  rect(L.tableX, rule2 - L.ruleH / 2, L.tableW, L.ruleH);

  drawText(page, "TOTAL:", L.totalX, rule1 + L.totalFromRule1, {
    font: dmBold,
    size: 12,
  });
  drawText(page, formatImporte(total), L.priceRight, rule1 + L.totalFromRule1, {
    font: dmBold,
    size: 12,
    align: "right",
  });

  if (d.localGuides.length > 0) {
    const fitted = fit(
      `Local guide: ${d.localGuides.join(" - ")}.`,
      josefinBold,
      10.8,
      0,
      L.tableW - (L.localX - L.tableX),
      8,
    );
    drawText(page, fitted.text, L.localX, rule2 + L.localFromRule2, {
      font: josefinBold,
      size: fitted.size,
    });
  }

  // ── FROM (posición fija) ──
  const name = fit(
    upper(d.from.nombre),
    dmBold,
    10,
    0,
    L.fromNameMaxRight - L.fromNameX,
    6.5,
  );
  drawText(page, name.text, L.fromNameX, L.fromNameBase, {
    font: dmBold,
    size: name.size,
  });

  const fromLines = [
    `BTW ${d.from.btw}`,
    d.from.email,
    d.from.telefono,
    d.from.ciudad,
  ];
  fromLines.forEach((raw, i) => {
    const f = fit(
      upper(raw),
      dmRegular,
      9.6,
      TRACK.from,
      L.fromRight - L.fromMinLeft,
      7,
    );
    drawText(page, f.text, L.fromRight, L.fromFirstBase + i * L.fromPitch, {
      font: dmRegular,
      size: f.size,
      tracking: TRACK.from * f.size,
      align: "right",
    });
  });

  return pdfDoc.save({ useObjectStreams: false });
}

// ─── HANDLER ─────────────────────────────────────────────────────────────────
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido" });
  }

  const supabase = getSupabaseParaPeticion(req);
  if (!supabase) {
    return res.status(401).json({ error: "Falta el token de sesión" });
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return res.status(401).json({ error: "Sesión no válida" });
  }
  const userId = userData.user.id;

  const { data: esAdmin, error: adminError } = await supabase.rpc("is_admin");
  if (adminError || esAdmin !== true) {
    return res.status(403).json({ error: "Solo para administradores" });
  }

  // ── Validación del cuerpo ──
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawItems = Array.isArray(body.items) ? body.items : [];
  const rawGuides = Array.isArray(body.localGuides) ? body.localGuides : [];
  const rawFrom = (body.from ?? {}) as Record<string, unknown>;

  const items: VoucherItem[] = rawItems.slice(0, MAX_ITEMS).map((it) => {
    const r = (it ?? {}) as Record<string, unknown>;
    return {
      descripcion: clean(r.descripcion, 90),
      importe: Math.round(Number(r.importe) * 100) / 100,
    };
  });

  const datos: VoucherAdminInput = {
    exp: clean(body.exp, 40),
    empresa: clean(body.empresa, 80),
    razonSocial: clean(body.razonSocial, 80),
    direccion: clean(body.direccion, 120),
    ciudad: clean(body.ciudad, 60),
    codigoPostal: clean(body.codigoPostal, 12),
    docTipo: body.docTipo === "NIF" ? "NIF" : "CIF",
    docNumero: clean(body.docNumero, 30),
    items,
    localGuides: rawGuides
      .slice(0, MAX_GUIDES)
      .map((g) => clean(g, 60))
      .filter(Boolean),
    from: {
      nombre: clean(rawFrom.nombre, 60),
      btw: clean(rawFrom.btw, 30),
      email: clean(rawFrom.email, 80),
      telefono: clean(rawFrom.telefono, 30),
      ciudad: clean(rawFrom.ciudad, 40),
    },
  };

  const obligatorios: [string, string][] = [
    ["exp", datos.exp],
    ["empresa", datos.empresa],
    ["direccion", datos.direccion],
    ["ciudad", datos.ciudad],
    ["codigoPostal", datos.codigoPostal],
    ["docNumero", datos.docNumero],
    ["from.nombre", datos.from.nombre],
    ["from.btw", datos.from.btw],
    ["from.email", datos.from.email],
    ["from.telefono", datos.from.telefono],
    ["from.ciudad", datos.from.ciudad],
  ];
  const faltante = obligatorios.find(([, v]) => !v);
  if (faltante) {
    return res.status(400).json({ error: `Falta el campo: ${faltante[0]}` });
  }
  if (
    items.length < 1 ||
    items.some((i) =>
      !i.descripcion || !Number.isFinite(i.importe) || i.importe <= 0
    )
  ) {
    return res.status(400).json({
      error: "Cada descripción necesita texto e importe mayor que 0",
    });
  }

  const total = Math.round(items.reduce((s, i) => s + i.importe, 0) * 100) /
    100;

  let rutaStorage: string | null = null;
  try {
    const { texto: fecha, anio } = fechaBruselas();

    // Número atómico por año (función SQL): no falla si se borra un voucher
    // ni si dos admins generan a la vez.
    const { data: numero, error: numError } = await supabase.rpc(
      "next_admin_voucher_number",
      { p_anio: anio },
    );
    if (numError || typeof numero !== "number") {
      throw numError ?? new Error("Número de voucher no válido");
    }
    const numeroTexto = `${numero} — ${anio}`;

    const pdfBytes = await generarPdf(datos, numeroTexto, fecha, total);

    rutaStorage =
      `${STORAGE_PREFIX}/${userId}/${anio}/${numero}-${anio}-${Date.now()}.pdf`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(rutaStorage, Buffer.from(pdfBytes), {
        contentType: "application/pdf",
        upsert: false,
      });
    if (uploadError) throw uploadError;

    const { data: signed, error: signedError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(rutaStorage, 60 * 60 * 24 * 365);
    if (signedError) throw signedError;

    // Guarda/actualiza el FROM de esta cuenta para autorrellenarlo la próxima vez.
    const { error: issuerError } = await supabase
      .from("admin_voucher_issuers")
      .upsert({
        user_id: userId,
        ...datos.from,
        updated_at: new Date().toISOString(),
      });
    if (issuerError) throw issuerError;

    const { data: registro, error: insertError } = await supabase
      .from("admin_vouchers")
      .insert({
        anio,
        numero,
        exp: datos.exp,
        empresa: datos.empresa,
        razon_social: datos.razonSocial || null,
        direccion: datos.direccion,
        ciudad: datos.ciudad,
        codigo_postal: datos.codigoPostal,
        doc_tipo: datos.docTipo,
        doc_numero: datos.docNumero,
        items: datos.items,
        total,
        local_guides: datos.localGuides,
        pdf_path: rutaStorage,
        user_id: userId,
      })
      .select("id")
      .single();
    if (insertError) throw insertError;

    const fileName = `Voucher_${numero}-${anio}_${
      datos.empresa.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 30)
    }.pdf`;

    return res.status(200).json({
      id: registro.id,
      pdfUrl: signed.signedUrl,
      fileName,
    });
  } catch (err) {
    console.error("Error generando voucher admin:", err);
    // Si el PDF llegó a subirse pero falló algo después, no lo dejamos huérfano.
    if (rutaStorage) {
      await supabase.storage.from(BUCKET).remove([rutaStorage]).catch(() => {});
    }
    return res.status(500).json({ error: "No se pudo generar el voucher" });
  }
}
