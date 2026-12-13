import { readFileSync } from "node:fs";
import { leesConfig } from "../../src/kern/config.js";
import type { Modelbericht } from "../../src/dienst/antwoord.js";

/** De echte codes uit config/rooster.json. De maand hieronder is verzonnen. */
export const echt = leesConfig(
  JSON.parse(readFileSync(new URL("../../config/rooster.json", import.meta.url), "utf8")),
);

export interface Cel {
  dag: number;
  kleur: string;
  code: string | null;
  zeker: boolean;
}

export interface Lezing {
  rijGevonden: boolean;
  rijZeker: boolean;
  maand: number | null;
  jaar: number | null;
  kopZeker: boolean;
  cellen: Cel[];
}

const KLEUR: Record<string, string> = { V074: "roze", D132: "blauw", F: "geel", FR: "geel", "-": "wit" };

export function cel(dag: number, code: string | null, kleur?: string): Cel {
  return { dag, kleur: kleur ?? (code === null ? "wit" : (KLEUR[code] ?? "anders")), code, zeker: true };
}

/** Een verzonnen februari 2027: vier weken met vroege en late shiften, lege cellen en streepjes. */
export function februari(): Lezing {
  const week = ["V074", "V074", "D132", "D132", null, "-", "-"];
  const cellen: Cel[] = [];
  for (let dag = 1; dag <= 28; dag += 1) cellen.push(cel(dag, week[(dag - 1) % 7] ?? null));
  return { rijGevonden: true, rijZeker: true, maand: 2, jaar: 2027, kopZeker: true, cellen };
}

/** Een antwoord van de API met de gegeven tekst, zoals de SDK het teruggeeft. */
export function bericht(tekst: string, stopReason = "end_turn"): Modelbericht {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-5",
    stop_reason: stopReason,
    content: [
      { type: "thinking", thinking: "", signature: "" },
      { type: "text", text: tekst },
    ],
  } as unknown as Modelbericht;
}

export function berichtMet(lezing: unknown): Modelbericht {
  return bericht(JSON.stringify(lezing));
}

/** Het begin van een PNG en van een JPEG in base64, met wat verzonnen tekens erachter. */
export const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==";
export const JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/";
