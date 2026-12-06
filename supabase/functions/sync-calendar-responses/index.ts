import { createClient } from "npm:@supabase/supabase-js@2";
import {
  CALENDAR_API,
  getCalendarId,
  getGoogleAccessToken,
} from "../_shared/google-calendar.ts";
import { fetchRetry, withRetry } from "../_shared/retry.ts";

interface Row {
  id: string;
  status: "pending" | "accepted";
  google_event_id: string;
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");

  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("No autorizado", { status: 401 });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const today = new Date().toISOString().slice(0, 10);

    // Solo asignaciones activas, con evento y de tours que aún no han pasado.
    const { data, error } = await admin
      .from("tour_assignments")
      .select("id, status, google_event_id, tours!inner(date)")
      .in("status", ["pending", "accepted"])
      .not("google_event_id", "is", null)
      .gte("tours.date", today)
      .limit(5000);

    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as Row[];

    // Un 503 puntual de Google OAuth ya no tumba la ejecución entera.
    const accessToken = await withRetry(() => getGoogleAccessToken());
    const base = `${CALENDAR_API}/calendars/${getCalendarId()}/events`;

    const summary = { checked: 0, accepted: 0, rejected: 0, errors: 0 };

    async function processRow(row: Row) {
      summary.checked++;

      const res = await fetchRetry(`${base}/${row.google_event_id}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      // Evento borrado a mano: se ignora.
      if (res.status === 404 || res.status === 410) return;

      if (!res.ok) {
        throw new Error(`Google respondió ${res.status}: ${await res.text()}`);
      }

      const event = await res.json();
      if (event.status === "cancelled") return;

      // El invitado es el único que no es el organizador.
      const guest = (event.attendees ?? []).find(
        (att: { organizer?: boolean; self?: boolean }) =>
          !att.organizer && !att.self,
      );

      const response = guest?.responseStatus as string | undefined;

      let accept: boolean | null = null;

      if (response === "accepted" && row.status === "pending") accept = true;
      if (response === "declined") accept = false;

      if (accept === null) return;

      const { error: rpcError } = await admin.rpc(
        "apply_external_assignment_response",
        {
          p_assignment_id: row.id,
          p_accept: accept,
          p_method: "google_calendar",
        },
      );

      if (rpcError) throw new Error(rpcError.message);

      if (accept) summary.accepted++;
      else summary.rejected++;
    }

    // Lotes de 10 para no saturar la API de Google.
    for (let i = 0; i < rows.length; i += 10) {
      const batch = rows.slice(i, i + 10);

      const results = await Promise.allSettled(batch.map(processRow));

      results.forEach((result, index) => {
        if (result.status === "rejected") {
          summary.errors++;
          console.error(`Asignación ${batch[index].id}:`, result.reason);
        }
      });
    }

    console.log("sync-calendar-responses resumen:", JSON.stringify(summary));

    return new Response(JSON.stringify(summary), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("sync-calendar-responses error:", err);

    return new Response(
      JSON.stringify({
        error: err instanceof Error ? err.message : String(err),
      }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
