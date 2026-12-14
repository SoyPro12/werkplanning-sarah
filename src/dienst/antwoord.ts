import type Anthropic from "@anthropic-ai/sdk";

/** Het antwoord van de Messages API zoals de SDK het teruggeeft. */
export type Modelbericht = Anthropic.Beta.Messages.BetaMessage;

export type ModelFoutCode =
  | "model_geweigerd"
  | "model_afgekapt"
  | "model_antwoord"
  | "model_onbereikbaar"
  | "model_verzoek";

/** Het model gaf geen antwoord waar een lezing uit te halen is. `code` zegt waarom. */
export class ModelFout extends Error {
  readonly code: ModelFoutCode;

  constructor(code: ModelFoutCode, melding: string) {
    super(melding);
    this.name = "ModelFout";
    this.code = code;
  }
}

/**
 * Haalt de JSON uit het antwoord van het model. Kijkt eerst naar stop_reason:
 * bij een weigering of een afgekapt antwoord belooft de API het schema niet
 * meer. De meldingen herhalen nooit tekst van het model.
 */
export function leesAntwoord(bericht: Modelbericht): unknown {
  if (bericht.stop_reason === "refusal") {
    throw new ModelFout("model_geweigerd", "Claude wilde deze foto niet lezen.");
  }
  if (bericht.stop_reason === "max_tokens") {
    throw new ModelFout("model_afgekapt", "Het antwoord van Claude was niet volledig.");
  }
  const onleesbaar = new ModelFout("model_antwoord", "Het antwoord van Claude was niet te lezen.");
  if (bericht.stop_reason !== "end_turn" || !Array.isArray(bericht.content)) throw onleesbaar;

  // Het laatste tekstblok: weigert het eerste model halverwege, dan schrijft
  // het model dat overneemt het hele antwoord opnieuw.
  let tekst: string | undefined;
  for (const blok of bericht.content) {
    if (blok.type === "text") tekst = blok.text;
  }
  if (tekst === undefined) throw onleesbaar;
  try {
    return JSON.parse(tekst) as unknown;
  } catch {
    throw onleesbaar;
  }
}
