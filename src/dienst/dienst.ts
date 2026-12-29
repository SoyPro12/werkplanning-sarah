import { planRooster } from "../kern/planning.js";
import type { RoosterConfig, RoosterInvoer, RoosterPlan } from "../kern/types.js";
import { LeesFout, lezingNaarInvoer } from "../lezing/lezing.js";
import type { LeesFoutCode } from "../lezing/lezing.js";
import { voegLezingenSamen } from "../lezing/vergelijk.js";
import { bouwAanvraag } from "./aanvraag.js";
import type { Aanvraag, Beeld } from "./aanvraag.js";
import { ModelFout, leesAntwoord } from "./antwoord.js";
import { naarKalender } from "./kalender.js";
import type { Kalender } from "./kalender.js";
import type { ModelFoutCode, Modelbericht } from "./antwoord.js";

export interface Afhankelijkheden {
  /** De aanroep naar de Messages API. In de tests een nagemaakte functie. */
  vraagModel: (aanvraag: Aanvraag) => Promise<Modelbericht>;
  config: RoosterConfig;
  /** De naam van Sarah's rij op het rooster. Komt uit een geheim, nooit uit git. */
  rijNaam: string;
}

export type FoutCode = LeesFoutCode | ModelFoutCode | "interne_fout";

export type Uitkomst =
  | { ok: true; periode: RoosterInvoer["periode"]; plan: RoosterPlan; kalender: Kalender }
  | { ok: false; fout: FoutCode; uitleg: string };

function mislukt(fout: FoutCode, uitleg: string): Uitkomst {
  return { ok: false, fout, uitleg };
}

/** Statussen in de 400 die later wel kunnen lukken: time-out, botsing, te veel aanvragen. */
const LATER_OPNIEUW = new Set([408, 409, 429]);

/**
 * De aanroep naar de API mislukte. Van de fout gaat alleen de status mee, en
 * alleen als ze een getal is. Een status in de 400 betekent dat de API dit
 * verzoek niet wil: dan helpt opnieuw proberen niet en zegt de uitleg dat.
 */
function aanroepMislukt(fout: unknown): ModelFout {
  const ruw = typeof fout === "object" && fout !== null && "status" in fout ? fout.status : undefined;
  const status = typeof ruw === "number" && Number.isInteger(ruw) ? ruw : undefined;
  if (status === 401 || status === 403) {
    return new ModelFout(
      "model_verzoek",
      `De dienst mag Claude niet gebruiken (status ${status}). Jonas moet de sleutel van de API nakijken.`,
    );
  }
  if (status !== undefined && status >= 400 && status < 500 && !LATER_OPNIEUW.has(status)) {
    return new ModelFout(
      "model_verzoek",
      `Claude nam de foto niet aan (status ${status}). Ze is mogelijk te groot of beschadigd. Opnieuw proberen helpt niet.`,
    );
  }
  const tussen = status === undefined ? "" : ` (status ${status})`;
  return new ModelFout("model_onbereikbaar", `Claude gaf geen antwoord${tussen}. Probeer het later opnieuw.`);
}

const AANROEP_MISLUKT: ReadonlySet<string> = new Set(["model_onbereikbaar", "model_verzoek"]);

/**
 * Welke fout de dienst meldt als minstens één lezing geen bruikbaar antwoord
 * gaf. Een mislukte aanroep gaat voor, in welke lezing ze ook zat. Anders telt
 * de eerste lezing.
 */
function kiesModelFout(fouten: readonly ModelFout[]): ModelFout | undefined {
  return fouten.find((fout) => AANROEP_MISLUKT.has(fout.code)) ?? fouten[0];
}

/** Eén lezing: de invoer voor de kern, of de fout die ze gaf. */
type Lezing = RoosterInvoer | LeesFout | ModelFout;

async function leesEenKeer(aanvraag: Aanvraag, afh: Afhankelijkheden): Promise<Lezing> {
  let bericht: Modelbericht;
  try {
    bericht = await afh.vraagModel(aanvraag);
  } catch (fout) {
    return aanroepMislukt(fout);
  }
  try {
    return lezingNaarInvoer(leesAntwoord(bericht), afh.config);
  } catch (fout) {
    if (fout instanceof LeesFout || fout instanceof ModelFout) return fout;
    throw fout;
  }
}

/**
 * Laat het model het beeld twee keer lezen, legt de lezingen naast elkaar en
 * geeft het plan van de kern terug. Plant niets op één lezing. Gooit nooit:
 * elke fout wordt een uitkomst met een code en een zin voor Sarah.
 */
export async function leesRooster(beeld: Beeld, afh: Afhankelijkheden): Promise<Uitkomst> {
  try {
    const aanvraag = bouwAanvraag(beeld, afh.rijNaam);
    const [a, b] = await Promise.all([leesEenKeer(aanvraag, afh), leesEenKeer(aanvraag, afh)]);

    // Het model gaf geen bruikbaar antwoord: dan valt er niets te vergelijken.
    const modelFout = kiesModelFout([a, b].filter((lezing) => lezing instanceof ModelFout));
    if (modelFout !== undefined) return mislukt(modelFout.code, modelFout.message);
    // Alleen voor de typecontrole: elke ModelFout is hierboven al afgehandeld.
    if (a instanceof ModelFout || b instanceof ModelFout) throw new Error("Een ModelFout is niet afgehandeld.");
    if (a instanceof LeesFout || b instanceof LeesFout) {
      if (a instanceof LeesFout && b instanceof LeesFout && a.code === b.code) {
        return mislukt(a.code, a.message);
      }
      return mislukt(
        "lezingen_verschillen",
        "De foto is twee keer gelezen en de lezingen spreken elkaar tegen. Probeer een scherpere foto.",
      );
    }

    const invoer = voegLezingenSamen(a, b, afh.config);
    const plan = planRooster(invoer, afh.config);
    return { ok: true, periode: invoer.periode, plan, kalender: naarKalender(invoer, plan, afh.config) };
  } catch (fout) {
    if (fout instanceof LeesFout) return mislukt(fout.code, fout.message);
    return mislukt("interne_fout", "Er ging iets mis in de dienst. Probeer het later opnieuw.");
  }
}
