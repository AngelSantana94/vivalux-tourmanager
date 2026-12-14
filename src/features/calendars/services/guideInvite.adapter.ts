import { FunctionsHttpError } from "@supabase/supabase-js";
import i18next from "i18next";
import { supabase } from "../../../lib/supabaseClient";

// Invitación al guía (evento de Google + email). La edge `send-guide-invite`
// rellena tour_assignments.invite_sent_at solo si todo salió bien.
export async function sendGuideInvite(assignmentId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("send-guide-invite", {
    body: { assignmentId },
  });
  if (!error) return;

  let message = i18next.t("errors.sendInvite", { ns: "eventBody" });

  if (error instanceof FunctionsHttpError) {
    try {
      const body = await error.context.json();
      if (body?.error) message = body.error;
    } catch {
      // sin detalle adicional
    }
  }

  throw new Error(message);
}

// Mapa: id de asignación -> fecha de envío (solo las ya enviadas).
export async function fetchInviteSentAt(
  tourId: string,
): Promise<Record<string, string>> {
  const { data, error } = await supabase
    .from("tour_assignments")
    .select("id, invite_sent_at")
    .eq("tour_id", tourId)
    .not("invite_sent_at", "is", null);
  if (error) throw new Error(error.message);

  const sent: Record<string, string> = {};
  for (const row of data ?? []) {
    if (row.invite_sent_at) sent[row.id] = row.invite_sent_at;
  }
  return sent;
}
