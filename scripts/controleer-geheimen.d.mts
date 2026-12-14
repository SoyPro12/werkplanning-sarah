export function vindLekken(
  tekst: string,
  namen?: readonly string[],
): { regel: number; soort: "adres" | "naam" }[];
export function leesWaarde(tekst: string, sleutel: string): string | undefined;
