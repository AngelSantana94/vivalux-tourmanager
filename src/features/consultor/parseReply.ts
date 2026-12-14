import { MAX_CARDS, MAX_GUIDE_CARDS, MAX_LOOKUPS, SLOTS } from "./constants";
import type {
  Agenda,
  AssignProposal,
  BillingRequest,
  LookupRequest,
} from "./types";

export interface ParsedReply {
  clean: string;
  tourIds: string[];
  guideIds: string[];
  assigns: AssignProposal[];
  billings: BillingRequest[];
  lookups: LookupRequest[];
}

// Convierte la respuesta del modelo (texto con etiquetas) en texto limpio +
// las tarjetas que hay que pintar. Solo se aceptan ids que existen en la
// agenda: lo que el modelo se invente se descarta.
export function parseReply(reply: string, agenda: Agenda): ParsedReply {
  const eventIds = new Set(agenda.events.map((e) => e.id));
  const guideIdSet = new Set(agenda.guides.map((g) => g.id));
  const csv = (s: string) =>
    s
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
  const attrsOf = (raw: string) => {
    const attrs: Record<string, string> = {};
    for (const a of raw.matchAll(/(\w+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    return attrs;
  };

  const taggedTourIds = [...reply.matchAll(/<tours>([\s\S]*?)<\/tours>/g)]
    .flatMap((m) => csv(m[1]))
    .filter((id) => eventIds.has(id));

  const guideIds = [
    ...new Set(
      [...reply.matchAll(/<guides>([\s\S]*?)<\/guides>/g)]
        .flatMap((m) => csv(m[1]))
        .filter((id) => guideIdSet.has(id)),
    ),
  ].slice(0, MAX_GUIDE_CARDS);

  const assigns: AssignProposal[] = [];
  for (const m of reply.matchAll(/<assign\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (!attrs.tour || !eventIds.has(attrs.tour)) continue;
    const slot = SLOTS.find((s) => s.key === attrs.slot)?.key;
    assigns.push({
      tourId: attrs.tour,
      guideIds: csv(attrs.guides ?? "").filter((id) => guideIdSet.has(id)),
      slot,
    });
  }

  const billings: BillingRequest[] = [];
  for (const m of reply.matchAll(/<billing\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (!/^\d{4}-\d{2}$/.test(attrs.month ?? "")) continue;
    billings.push({
      month: attrs.month,
      guideId: guideIdSet.has(attrs.guide) ? attrs.guide : undefined,
    });
  }

  const lookups: LookupRequest[] = [];
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  for (const m of reply.matchAll(/<lookup\s+([^>]*?)\/?>/g)) {
    const attrs = attrsOf(m[1]);
    if (attrs.type !== "billing" && attrs.type !== "radios") continue;
    if (!dateRe.test(attrs.from ?? "") || !dateRe.test(attrs.to ?? "")) continue;
    if (attrs.from > attrs.to) continue;
    lookups.push({
      type: attrs.type,
      // Si trae un id que no existe, se conserva: runLookup responde con error
      // en vez de devolver el resumen de todos los guías por equivocación.
      guideId: attrs.guide || undefined,
      from: attrs.from,
      to: attrs.to,
    });
  }

  let clean = reply
    .replace(/<lookup\s+[^>]*?\/?>/g, "")
    .replace(/<billing\s+[^>]*?\/?>/g, "")
    .replace(/<tours>[\s\S]*?<\/tours>/g, "")
    .replace(/<guides>[\s\S]*?<\/guides>/g, "")
    .replace(/<assign\s+[^>]*?\/?>/g, "");

  // Etiquetas desconocidas (p. ej. <sin_confirmar>ids</sin_confirmar>): nunca se
  // muestran. Si traen ids de tours, se rescatan como tarjetas.
  const rescued: string[] = [];
  clean = clean.replace(
    /<([a-z_]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi,
    (_m, _tag, inner: string) => {
      rescued.push(...csv(inner).filter((id) => eventIds.has(id)));
      return "";
    },
  );
  clean = clean
    .replace(/<\/?[a-z_]+(?:\s[^>]*)?\/?>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const tourIds = [...new Set([...taggedTourIds, ...rescued])].slice(
    0,
    MAX_CARDS,
  );

  return {
    clean,
    tourIds,
    guideIds,
    assigns: assigns.slice(0, 3),
    billings: billings.slice(0, 2),
    lookups: lookups.slice(0, MAX_LOOKUPS),
  };
}
