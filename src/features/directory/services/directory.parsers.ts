import type { Json } from "../../../types/database.types";
import {
  RATE_PRODUCTS,
  type DirectoryItem,
  type DirectoryKind,
  type DirectoryProvider,
  type ItemUsage,
  type NotDuplicatePair,
  type OperatorAttachmentRule,
  type OperatorRate,
  type ProviderAttachmentRules,
  type RateProduct,
} from "./directory.types";

// Las RPC del directorio devuelven `Json`. Aquí se estrecha a los tipos del
// directorio con comprobaciones en tiempo de ejecución (sin `as`).

type JsonObject = { [key: string]: Json | undefined };

function isObject(v: Json | undefined): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const asList = (v: Json | undefined): Json[] => (Array.isArray(v) ? v : []);
const asString = (v: Json | undefined): string | null =>
  typeof v === "string" ? v : null;

function isDirectoryKind(v: string | null): v is DirectoryKind {
  return v === "provider" || v === "operator" || v === "leader";
}

function isRateProduct(v: string | null): v is RateProduct {
  return RATE_PRODUCTS.some((p) => p === v);
}

// Valores que la importación mete cuando el tour no trae guía correo ("0", "-"...).
const isPlaceholderName = (name: string) => /^[0\s.\-–—]*$/.test(name);

function parseItem(v: Json): DirectoryItem | null {
  if (!isObject(v)) return null;
  const id = asString(v.id);
  const name = asString(v.name);
  if (id === null || name === null) return null;
  return { id, name, tours: Number(v.tours ?? 0), phone: asString(v.phone) };
}

function parseItems(v: Json | undefined, dropPlaceholders = false) {
  const items: DirectoryItem[] = [];
  for (const raw of asList(v)) {
    const item = parseItem(raw);
    if (!item) continue;
    if (dropPlaceholders && isPlaceholderName(item.name)) continue;
    items.push(item);
  }
  return items;
}

export function parseDirectory(data: Json): {
  providers: DirectoryProvider[];
  unassigned: { operators: DirectoryItem[]; leaders: DirectoryItem[] };
} {
  const root = isObject(data) ? data : {};
  const providers: DirectoryProvider[] = [];

  for (const raw of asList(root.providers)) {
    if (!isObject(raw)) continue;
    const id = asString(raw.id);
    const name = asString(raw.name);
    if (id === null || name === null) continue;
    providers.push({
      id,
      name,
      operators: parseItems(raw.operators),
      leaders: parseItems(raw.leaders, true),
    });
  }

  const un = isObject(root.unassigned) ? root.unassigned : {};
  return {
    providers,
    unassigned: {
      operators: parseItems(un.operators),
      leaders: parseItems(un.leaders, true),
    },
  };
}

export function parseNotDuplicates(data: Json): NotDuplicatePair[] {
  const out: NotDuplicatePair[] = [];
  for (const raw of asList(data)) {
    if (!isObject(raw)) continue;
    const kind = asString(raw.kind);
    const a = asString(raw.a);
    const b = asString(raw.b);
    if (isDirectoryKind(kind) && a !== null && b !== null) {
      out.push({ kind, a, b });
    }
  }
  return out;
}

export function parseItemUsage(data: Json): ItemUsage {
  const d = isObject(data) ? data : {};
  return { tours: Number(d.tours ?? 0), leaders: Number(d.leaders ?? 0) };
}

export function parseAttachmentRules(data: Json): ProviderAttachmentRules {
  const d = isObject(data) ? data : {};
  const rules: OperatorAttachmentRule[] = [];
  for (const raw of asList(d.operators)) {
    if (!isObject(raw)) continue;
    const id = asString(raw.id);
    if (id === null) continue;
    rules.push({
      id,
      requires_voucher: !!raw.requires_voucher,
      requires_pax_photo: !!raw.requires_pax_photo,
    });
  }
  return { skipsAttachments: !!d.skips_attachments, rules };
}

// Tarifas agrupadas por id de operador.
export function parseOperatorRates(data: Json): Record<string, OperatorRate[]> {
  const d = isObject(data) ? data : {};
  const out: Record<string, OperatorRate[]> = {};
  for (const raw of asList(d.rates)) {
    if (!isObject(raw)) continue;
    const operatorId = asString(raw.operator_id);
    const product = asString(raw.product);
    if (operatorId === null || !isRateProduct(product)) continue;
    (out[operatorId] ??= []).push({
      product,
      invoiced: !!raw.invoiced,
      price: Number(raw.price),
      guide_pay: Number(raw.guide_pay),
      city: asString(raw.city),
      tour_type: asString(raw.tour_type),
    });
  }
  return out;
}
