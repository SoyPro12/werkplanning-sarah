/**
 * De kleuren waarin het model de achtergrond van een cel benoemt. "anders" is
 * voor een kleur die in geen van de andere past.
 */
export const KLEUREN = [
  "roze",
  "blauw",
  "geel",
  "groen",
  "oranje",
  "rood",
  "paars",
  "grijs",
  "wit",
  "anders",
] as const;

export type Kleur = (typeof KLEUREN)[number];

export function isKleur(waarde: unknown): waarde is Kleur {
  return typeof waarde === "string" && (KLEUREN as readonly string[]).includes(waarde);
}
