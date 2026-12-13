import { planRooster } from "../kern/planning.js";
import type { RoosterConfig, RoosterInvoer, RoosterPlan } from "../kern/types.js";
import { LeesFout, lezingNaarInvoer } from "../lezing/lezing.js";
import type { LeesFoutCode } from "../lezing/lezing.js";
import { voegLezingenSamen } from "../lezing/vergelijk.js";
import { bouwAanvraag } from "./aanvraag.js";
import type { Aanvraag, Beeld } from "./aanvraag.js";
import { ModelFout, leesAntwoord } from "./antwoord.js";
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
  | { ok: true; periode: RoosterInvoer["periode"]; plan: RoosterPlan }
  | { ok: false; fout: FoutCode; uitleg: string };

function mislukt(fout: FoutCode, uitleg: string): Uitkomst {
  return { ok: false, fout, uitleg };
}

/** Van een fout van de API gaat alleen de status mee, en alleen als ze een getal is. */
function onbereikbaar(fout: unknown): ModelFout {
  const status =
    typeof fout === "object" && fout !== null && "status" in fout ? fout.status : undefined;
  const tussen = typeof status === "number" && Number.isInteger(status) ? ` (status ${status})` : "";
  return new ModelFout(
    "model_onbereikbaar",
    `Claude gaf geen antwoord${tussen}. Probeer het later opnieuw.`,
  );
}

/** Eén lezing: de invoer voor de kern, of de fout die ze gaf. */
type Lezing = RoosterInvoer | LeesFout | ModelFout;

async function leesEenKeer(aanvraag: Aanvraag, afh: Afhankelijkheden): Promise<Lezing> {
  let bericht: Modelbericht;
  try {
    bericht = await afh.vraagModel(aanvraag);
  } catch (fout) {
    return onbereikbaar(fout);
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
    if (a instanceof ModelFout) return mislukt(a.code, a.message);
    if (b instanceof ModelFout) return mislukt(b.code, b.message);
    if (a instanceof LeesFout || b instanceof LeesFout) {
      if (a instanceof LeesFout && b instanceof LeesFout && a.code === b.code) {
        return mislukt(a.code, a.message);
      }
      return mislukt(
        "lezingen_verschillen",
        "De foto is twee keer gelezen en de lezingen spreken elkaar tegen. Probeer een scherpere foto.",
      );
    }

    const invoer = voegLezingenSamen(a, b);
    return { ok: true, periode: invoer.periode, plan: planRooster(invoer, afh.config) };
  } catch (fout) {
    if (fout instanceof LeesFout) return mislukt(fout.code, fout.message);
    return mislukt("interne_fout", "Er ging iets mis in de dienst. Probeer het later opnieuw.");
  }
}
