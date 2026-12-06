import type { VercelRequest, VercelResponse } from "@vercel/node";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Importación de tipos de Supabase (con extensión .js para NodeNext)
import type { Database } from "../../src/types/database.types.js";

type SupabaseAuthClient = ReturnType<typeof createClient<Database>>;

function getSupabaseParaPeticion(
  req: VercelRequest,
): SupabaseAuthClient | null {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return null;

  return createClient<Database>(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } } },
  );
}

const BUCKET = "vouchers";

// ── Posiciones verticales de la tabla (plantilla nueva) ─────────────────────
// ⚠️ Estimadas desde la imagen: afinar con una prueba si hace falta.
const Y_LINEA1 = 214; // concepto principal + su importe
const Y_LINEA2 = 179; // alquiler de radios + su importe
const Y_TOTAL = 138; // pax y TOTAL (misma fila)

const X_IMPORTE = 511;

// URL directa del archivo estático de Caveat SemiBold (600), servido por el
// propio repo oficial de Google Fonts. No requiere API key ni parseo de CSS.
const GOOGLE_FONT_URL =
  "https://raw.githubusercontent.com/google/fonts/main/ofl/caveat/static/Caveat-SemiBold.ttf";

// Caché en memoria del proceso: mientras la función serverless siga "caliente"
// no se vuelve a descargar la fuente.
let cacheFontScriptBytes: Uint8Array | null = null;

async function obtenerFontScript(pdfDoc: PDFDocument) {
  try {
    if (!cacheFontScriptBytes) {
      const respuesta = await fetch(GOOGLE_FONT_URL);
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
      const buffer = await respuesta.arrayBuffer();
      cacheFontScriptBytes = new Uint8Array(buffer);
      console.log(
        "Fuente script (Caveat) descargada correctamente, bytes:",
        cacheFontScriptBytes.length,
      );
    }
    return await pdfDoc.embedFont(cacheFontScriptBytes);
  } catch (err) {
    console.error(
      "No se pudo descargar la fuente script (usando Inter como fallback):",
      err,
    );
    return null;
  }
}

interface VoucherInput {
  empresa: string;
  nif: string;
  direccion: string;
  cpCiudad: string;
  guiaTour: string;
  concepto: string;
  importe: number;
  pax: number;
  guiaEncargado: string;
  /** Opcional: alquiler de radios (segunda línea). */
  radios?: { cantidad: number; precio: number };
}

interface RadiosCalculadas {
  cantidad: number;
  precio: number;
  subtotal: number;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

// 12 -> "12 €" · 12.5 -> "12.50 €"
const formatearEuros = (n: number) =>
  `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)} €`;

async function generarNumeroVoucher(
  supabase: SupabaseAuthClient,
): Promise<string> {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, "0");
  const anio = ahora.getFullYear();

  const inicioMes = new Date(anio, ahora.getMonth(), 1).toISOString();
  const { count, error } = await supabase
    .from("vouchers")
    .select("id", { count: "exact", head: true })
    .gte("created_at", inicioMes);

  if (error) throw error;

  const siguiente = (count ?? 0) + 1;
  // Formato n-mes/año (ej: 02-09/2026) para evitar confusión con el día
  return `${String(siguiente).padStart(2, "0")}-${mes}/${anio}`;
}

async function generarPdf(
  datos: VoucherInput,
  numero: string,
  radios: RadiosCalculadas | null,
  total: number,
): Promise<Uint8Array> {
  const templatePath = path.join(
    process.cwd(),
    "src/assets/voucher_template.pdf",
  );
  const fontPath = path.join(
    process.cwd(),
    "src/assets/fonts/Inter-Regular.ttf",
  );

  const templateBytes = fs.readFileSync(templatePath);
  const plantilla = await PDFDocument.load(templateBytes);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);
  const [paginaPlantilla] = await pdfDoc.copyPages(plantilla, [0]);
  pdfDoc.addPage(paginaPlantilla);

  const fontBytes = fs.readFileSync(fontPath);
  const font = await pdfDoc.embedFont(fontBytes);

  const fontScript = await obtenerFontScript(pdfDoc);

  const page = pdfDoc.getPages()[0];
  const draw = (
    text: string,
    x: number,
    y: number,
    size = 11,
    color = rgb(0.106, 0.165, 0.29),
    customFont = font,
  ) => page.drawText(text, { x, y, size, font: customFont, color });

  // Importe con "negrita" de triple trazo, como el TOTAL
  const drawImporte = (texto: string, y: number) =>
    [0, 0.4, 0.8].forEach((offset) => draw(texto, X_IMPORTE + offset, y, 14));

  const hoy = new Date().toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  // Formateos de datos
  const textoNif = datos.nif.toUpperCase().startsWith("NIF")
    ? datos.nif
    : `NIF ${datos.nif}`;
  const textoPax = `Pax: ${datos.pax} adultos`;

  // 1. Número de Voucher
  draw(`No. ${numero}`, 594, 476, 16, rgb(1, 1, 1));

  // 2. Fecha
  draw(hoy, 510, 396);

  // 3. Empresa
  draw(datos.empresa, 137, 442, 18);
  draw(datos.empresa, 137.5, 442, 18);

  // 4. Dirección, C.P./Ciudad y NIF
  draw(datos.direccion, 137, 397);
  draw(
    /^cp\b/i.test(datos.cpCiudad.trim())
      ? datos.cpCiudad
      : `CP: ${datos.cpCiudad}`,
    137,
    373,
  );
  draw(textoNif, 137, 349);

  // 5. Guía Tour
  draw(datos.guiaTour, 166, 308);

  // 6. Línea 1: concepto principal + su importe
  draw(datos.concepto, 73, Y_LINEA1, 14);
  drawImporte(formatearEuros(datos.importe), Y_LINEA1);

  // 7. Línea 2 (solo si hay radios)
  if (radios) {
    const textoRadios = `Alquiler de radios: ${radios.cantidad} ${
      radios.cantidad === 1 ? "radio" : "radios"
    } - ${radios.precio} c/u`;
    draw(textoRadios, 73, Y_LINEA2, 14);
    drawImporte(formatearEuros(radios.subtotal), Y_LINEA2);
  }

  // 8. Fila del TOTAL: pax + total
  draw(textoPax, 154, Y_TOTAL, 13);
  drawImporte(formatearEuros(total), Y_TOTAL);

  // 9. Guía Encargado / "Tu Guía en Brujas"
  if (fontScript) {
    draw(datos.guiaEncargado, 233, 56, 16, undefined, fontScript);
  } else {
    draw(datos.guiaEncargado, 233, 56, 14);
    draw(datos.guiaEncargado, 233.3, 56, 14);
  }

  return pdfDoc.save({ useObjectStreams: false });
}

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

  try {
    const datos = req.body as VoucherInput;

    const camposObligatorios: (keyof VoucherInput)[] = [
      "empresa",
      "nif",
      "direccion",
      "cpCiudad",
      "guiaTour",
      "concepto",
      "importe",
      "pax",
      "guiaEncargado",
    ];
    const faltante = camposObligatorios.find((c) =>
      datos[c] === undefined || datos[c] === ""
    );
    if (faltante) {
      return res.status(400).json({ error: `Falta el campo: ${faltante}` });
    }

    // Radios (opcional): se valida y el subtotal se calcula aquí
    let radios: RadiosCalculadas | null = null;
    if (datos.radios) {
      const cantidad = Number(datos.radios.cantidad);
      const precio = Number(datos.radios.precio);
      if (
        !Number.isInteger(cantidad) || cantidad <= 0 ||
        !Number.isFinite(precio) || precio <= 0
      ) {
        return res.status(400).json({ error: "Datos de radios no válidos" });
      }
      radios = { cantidad, precio, subtotal: redondear(cantidad * precio) };
    }

    const total = redondear(datos.importe + (radios?.subtotal ?? 0));

    const numero = await generarNumeroVoucher(supabase);
    const pdfBytes = await generarPdf(datos, numero, radios, total);

    const nombreArchivo = `${numero.replace(/\//g, "-")}-${Date.now()}.pdf`;
    const rutaStorage = `${userId}/${
      new Date().getFullYear()
    }/${nombreArchivo}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(rutaStorage, Buffer.from(pdfBytes), {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: signedData, error: signedError } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(rutaStorage, 60 * 60 * 24 * 365);

    if (signedError) throw signedError;

    // `concepto` guarda solo el principal (así el autocompletado nunca
    // arrastra las radios); `importe` guarda el total.
    const { data: registro, error: insertError } = await supabase
      .from("vouchers")
      .insert({
        numero,
        empresa: datos.empresa,
        nif: datos.nif,
        direccion: datos.direccion,
        cp_ciudad: datos.cpCiudad,
        guia_tour: datos.guiaTour,
        concepto: datos.concepto,
        importe: total,
        pax: datos.pax,
        guia_encargado: datos.guiaEncargado,
        pdf_path: rutaStorage,
        user_id: userId,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    return res.status(200).json({
      id: registro.id,
      pdfUrl: signedData.signedUrl,
      numero,
    });
  } catch (err) {
    console.error("Error generando voucher:", err);
    return res.status(500).json({ error: "No se pudo generar el voucher" });
  }
}
