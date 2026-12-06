import { createClient } from "npm:@supabase/supabase-js@2";
import {
  CALENDAR_API,
  getCalendarId,
  getGoogleAccessToken,
} from "../_shared/google-calendar.ts";
import { fetchRetry, withRetry } from "../_shared/retry.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const VIVALUX_GREEN = "#003D2F";
const VIVALUX_GREEN_DARK = "#002B22";
const VIVALUX_GOLD = "#D8B65A";
const VIVALUX_CREAM = "#F7F5EE";
const VIVALUX_TEXT = "#17352E";
const VIVALUX_MUTED = "#60716C";
const VIVALUX_LOGO_URL =
  "https://jaxkgotbstcvbqhpbnnl.supabase.co/storage/v1/object/public/tour-photos/assets/vivalux-logo.png";

const SLOT_LABEL: Record<string, string> = {
  guide_lead_id: "Guía lead",
  backup_1_id: "Back-up 1",
  backup_2_id: "Back-up 2",
  backup_3_id: "Back-up 3",
};

// Proveedores cuya invitación va SOLO por Google (sin correo de marca de
// VivaLux): Google envía su invitación estándar con Sí / No / Quizás.
// El resto de proveedores siguen con el correo de Resend como hasta ahora.
const GOOGLE_INVITE_PROVIDERS = /bespoke/;

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Los eventos de día completo terminan el día siguiente (fin exclusivo).
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function formatDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

function buildEmailHtml(opts: {
  guideName: string;
  dayText: string;
  summary: string;
  roleLabel: string;
  meetingPoint: string | null;
  notes: string | null;
  appUrl: string;
}): string {
  const firstName = escapeHtml(opts.guideName.split(" ")[0]);

  // `multiline`: respeta los saltos de línea del texto (para las notas).
  const row = (label: string, value: string, multiline = false) => {
    const safe = escapeHtml(value);
    const content = multiline ? safe.replace(/\r?\n/g, "<br />") : safe;
    return `
    <tr>
      <td style="padding:6px 0; color:${VIVALUX_MUTED}; font-size:12px; width:120px; vertical-align:top;">${label}</td>
      <td style="padding:6px 0; color:${VIVALUX_TEXT}; font-size:14px; font-weight:600; line-height:1.5;">${content}</td>
    </tr>`;
  };

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0; padding:0; background:${VIVALUX_CREAM}; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif; color:${VIVALUX_TEXT};">
  <div style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:20px; overflow:hidden;">
      <tr>
        <td style="padding:26px 34px; background:${VIVALUX_GREEN};">
          <img src="${VIVALUX_LOGO_URL}" alt="VivaLux" width="130" style="display:block; width:130px; height:auto; border:0;" />
        </td>
      </tr>
      <tr><td style="height:3px; line-height:3px; font-size:3px; background:${VIVALUX_GOLD};">&nbsp;</td></tr>
      <tr>
        <td style="padding:36px 34px 30px;">
          <h1 style="margin:0 0 14px; color:${VIVALUX_GREEN}; font-family:Georgia,'Times New Roman',serif; font-size:26px; font-weight:500;">
            Hola, ${firstName}
          </h1>
          <p style="margin:0 0 22px; color:${VIVALUX_MUTED}; font-size:15px; line-height:1.7;">
            Tienes una nueva asignación pendiente de confirmar. Revisa los datos y responde desde Tour Manager.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px; padding:14px 18px; background:#F2F6F2; border:1px solid #E2EBE5; border-radius:12px;">
            ${row("Día", opts.dayText)}
            ${row("Tour", opts.summary)}
            ${row("Puesto", opts.roleLabel)}
            ${
    opts.meetingPoint ? row("Punto de encuentro", opts.meetingPoint) : ""
  }
            ${opts.notes ? row("Notas", opts.notes, true) : ""}
          </table>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
            <tr>
              <td>
                <a href="${opts.appUrl}" style="display:inline-block; background:${VIVALUX_GREEN}; color:#ffffff; text-decoration:none; font-size:14px; font-weight:700; padding:15px 26px; border-radius:10px;">
                  Responder en Tour Manager &nbsp;→
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:0; color:#8A9691; font-size:12px; line-height:1.6;">
            Si usas Google Calendar, también verás esta invitación en tu calendario y podrás aceptarla o rechazarla desde ahí.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 34px; background:${VIVALUX_GREEN_DARK}; text-align:center; color:rgba(255,255,255,0.5); font-size:10px;">
          © VivaLux · Tour Manager
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY_AUTH_GUIDE") ?? "";
    const appUrl = Deno.env.get("APP_URL") ?? "";
    const emailFrom = "VivaLux <info@vivalux.tours>";

    if (!resendApiKey || !appUrl) {
      throw new Error(
        "Faltan los secrets RESEND_API_KEY_AUTH_GUIDE o APP_URL.",
      );
    }

    // ── Solo la coordinadora puede enviar invitaciones ──────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado" }, 401);

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: isAdmin, error: adminError } = await userClient.rpc(
      "is_admin",
    );
    if (adminError || !isAdmin) return json({ error: "No autorizado" }, 403);

    const { assignmentId } = await req.json();
    if (!assignmentId) return json({ error: "Falta assignmentId" }, 400);

    // ── Datos de la asignación ──────────────────────────────────────────
    const admin = createClient(supabaseUrl, serviceKey);

    const { data: a, error: aError } = await admin
      .from("tour_assignments")
      .select("id, tour_id, guide_id, slot, status, google_event_id")
      .eq("id", assignmentId)
      .single();

    if (aError || !a) return json({ error: "Asignación no encontrada" }, 404);

    if (a.status !== "pending") {
      return json(
        { error: `La asignación no está pendiente (${a.status})` },
        409,
      );
    }

    const [{ data: guide }, { data: tour }] = await Promise.all([
      admin.from("guides").select("name, email").eq("id", a.guide_id).single(),
      admin
        .from("tours")
        .select(
          "date, period, tour_type, meeting_point, notes, service_id, provider:providers!tours_provider_id_fkey ( name )",
        )
        .eq("id", a.tour_id)
        .single(),
    ]);

    if (!guide?.email) return json({ error: "El guía no tiene email" }, 422);
    if (!tour) return json({ error: "Tour no encontrado" }, 404);

    // Notas del tour: null si están vacías o solo tienen espacios.
    const notes = tour.notes?.trim() ? tour.notes.trim() : null;

    // ── ¿Invitación nativa de Google o correo de marca? ─────────────────
    const providerRel = tour.provider as
      | { name: string }
      | { name: string }[]
      | null;
    const providerName =
      (Array.isArray(providerRel) ? providerRel[0]?.name : providerRel?.name) ??
        "";
    const useGoogleInvite = GOOGLE_INVITE_PROVIDERS.test(norm(providerName));

    // ── Evento de Google Calendar (día completo) ────────────────────────
    const periodLabel = tour.period === "AM" || tour.period === "PM"
      ? tour.period
      : null;
    const summary = ["Tour", periodLabel, tour.tour_type]
      .filter(Boolean)
      .join(" · ");
    const roleLabel = SLOT_LABEL[a.slot] ?? a.slot;

    const description = [
      `Puesto: ${roleLabel}`,
      tour.meeting_point ? `Punto de encuentro: ${tour.meeting_point}` : null,
      tour.service_id ? `ID de servicio: ${tour.service_id}` : null,
      notes ? `Notas: ${notes}` : null,
      ...(useGoogleInvite
        ? []
        : ["", "Acepta o rechaza esta invitación aquí o desde Tour Manager."]),
    ]
      .filter((line) => line !== null)
      .join("\n");

    const eventBody = {
      summary,
      description,
      start: { date: tour.date },
      end: { date: nextDay(tour.date) },
      attendees: [{ email: guide.email, displayName: guide.name }],
      guestsCanSeeOtherGuests: false,
      guestsCanInviteOthers: false,
      extendedProperties: { private: { assignment_id: a.id } },
    };

    // "all": Google manda su invitación estándar (con Sí / No / Quizás).
    // "none": Google no manda nada; el aviso va por el correo de Resend.
    const sendUpdates = useGoogleInvite ? "all" : "none";

    // Un 503 puntual de Google OAuth se reintenta antes de rendirse.
    const accessToken = await withRetry(() => getGoogleAccessToken());
    const base = `${CALENDAR_API}/calendars/${getCalendarId()}/events`;
    const gHeaders = {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    };

    let eventId = a.google_event_id as string | null;
    let res: Response | null = null;

    // Reenvío: se actualiza el evento existente en vez de duplicarlo.
    // El PATCH es idempotente, así que se puede reintentar sin riesgo.
    if (eventId) {
      res = await fetchRetry(`${base}/${eventId}?sendUpdates=${sendUpdates}`, {
        method: "PATCH",
        headers: gHeaders,
        body: JSON.stringify(eventBody),
      });

      // Si lo borraron a mano en Google, se crea uno nuevo.
      if (res.status === 404 || res.status === 410) eventId = null;
    }

    // El POST NO se reintenta: si Google creó el evento pero devolvió un
    // error, reintentar duplicaría la invitación al guía.
    if (!eventId) {
      res = await fetch(`${base}?sendUpdates=${sendUpdates}`, {
        method: "POST",
        headers: gHeaders,
        body: JSON.stringify(eventBody),
      });
    }

    if (!res || !res.ok) {
      throw new Error(
        `Google Calendar respondió ${res?.status}: ${await res?.text()}`,
      );
    }

    const event = await res.json();

    // Se guarda ya el id para que un reintento actualice en vez de duplicar.
    const { error: saveError } = await admin
      .from("tour_assignments")
      .update({ google_event_id: event.id })
      .eq("id", a.id);

    if (saveError) {
      throw new Error(`No se pudo guardar el evento: ${saveError.message}`);
    }

    // ── Correo con Resend (solo si NO es invitación nativa de Google) ───
    if (!useGoogleInvite) {
      const html = buildEmailHtml({
        guideName: guide.name,
        dayText: formatDay(tour.date),
        summary,
        roleLabel,
        meetingPoint: tour.meeting_point ?? null,
        notes,
        appUrl,
      });

      const sendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [guide.email],
          subject: `Nueva asignación · ${formatDay(tour.date)}`,
          html,
        }),
      });

      if (!sendRes.ok) {
        throw new Error(
          `Resend respondió ${sendRes.status}: ${await sendRes.text()}`,
        );
      }
    }

    await admin
      .from("tour_assignments")
      .update({ invite_sent_at: new Date().toISOString() })
      .eq("id", a.id);

    return json({
      ok: true,
      eventId: event.id,
      channel: useGoogleInvite ? "google" : "resend",
    });
  } catch (error) {
    console.error("send-guide-invite error:", error);
    return json(
      { error: error instanceof Error ? error.message : String(error) },
      500,
    );
  }
});
