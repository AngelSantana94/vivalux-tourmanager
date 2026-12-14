import { FIELD_LABEL } from "./constants";
import type { LeaderRow } from "./types";

const nameWords = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

export const isClub60Type = (t: string) => /club.*60|60.*club/i.test(t);

export const fieldLabel = (f: string) => FIELD_LABEL[f] ?? f;

// Devuelve el guía solo si hay UN candidato claro.
export function matchLeader(
  name: string,
  leaders: LeaderRow[],
): LeaderRow | null {
  const words = nameWords(name);
  if (!words.length) return null;
  const hits = leaders.filter((l) => {
    const lw = nameWords(l.name);
    return words.every((w) => lw.includes(w));
  });
  if (hits.length === 1) return hits[0];
  const exact = hits.filter(
    (l) => nameWords(l.name).join(" ") === words.join(" "),
  );
  return exact.length === 1 ? exact[0] : null;
}
