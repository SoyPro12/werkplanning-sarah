import { normaliseerCode } from "../kern/config.js";
import { KLEUREN, isKleur } from "../kern/kleur.js";
import type { Kleur } from "../kern/kleur.js";
import type { DagInvoer, RoosterConfig, RoosterInvoer } from "../kern/types.js";

/** Wat het model van één cel in Sarah's rij teruggeeft. */
export interface CelLezing {
  /** Het dagnummer uit de kop boven de cel. */
  dag: number;
  /** De tekst in de cel, null bij een lege cel. Een streepje is de tekst "-". */
  code: string | null;
  /** De achtergrondkleur van de cel, zonder de rand. */
  kleur: Kleur;
  /** False als het model twijfelt aan de code. */
  zeker: boolean;
}

/** Wat het model van de foto teruggeeft. */
export interface FotoLezing {
  /** False als de rij met de gevraagde naam niet op de foto staat. */
  rijGevonden: boolean;
  /** Maand (1 tot 12) en jaar uit de kop, null als de kop niet te lezen is. */
  maand: number | null;
  jaar: number | null;
  /** False als het model twijfelt aan de maand of het jaar. */
  kopZeker: boolean;
  cellen: CelLezing[];
}

/**
 * Het antwoordformaat als JSON-schema, voor gestructureerde uitvoer. Bereiken
 * (maand 1 tot 12, dag 1 tot 31) kan zo'n schema niet afdwingen: die
 * controleert lezingNaarInvoer.
 */
export const LEZING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["rijGevonden", "maand", "jaar", "kopZeker", "cellen"],
  properties: {
    rijGevonden: {
      type: "boolean",
      description: "True als de rij met de gevraagde naam op de foto staat.",
    },
    maand: {
      anyOf: [{ type: "integer" }, { type: "null" }],
      description: "De maand uit de kop van het rooster, 1 tot 12. Null als ze niet te lezen is.",
    },
    jaar: {
      anyOf: [{ type: "integer" }, { type: "null" }],
      description: "Het jaar uit de kop van het rooster, vier cijfers. Null als het niet te lezen is.",
    },
    kopZeker: {
      type: "boolean",
      description: "False bij twijfel over de maand of het jaar.",
    },
    cellen: {
      type: "array",
      description: "Eén cel per dagnummer in de kop, alleen uit de gevraagde rij.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dag", "code", "kleur", "zeker"],
        properties: {
          dag: {
            type: "integer",
            description: "Het dagnummer uit de kop boven de cel.",
          },
          code: {
            anyOf: [{ type: "string" }, { type: "null" }],
            description:
              'De tekst in de cel, letter voor letter. Null bij een lege cel. Een streepje is de tekst "-".',
          },
          kleur: {
            type: "string",
            enum: [...KLEUREN],
            description: "De achtergrondkleur van de cel, zonder de rand.",
          },
          zeker: {
            type: "boolean",
            description: "False bij twijfel over een teken van de code of over de vraag of de cel leeg is.",
          },
        },
      },
    },
  },
} as const;

export type LeesFoutCode = "vorm" | "rij_niet_gevonden" | "kop_onleesbaar" | "kop_onzeker";

/** Een lezing waar niets van gepland kan worden. `code` zegt waarom. */
export class LeesFout extends Error {
  readonly code: LeesFoutCode;

  constructor(code: LeesFoutCode, melding: string) {
    super(melding);
    this.name = "LeesFout";
    this.code = code;
  }
}

const VROEGSTE_JAAR = 2000;
const LAATSTE_JAAR = 2099;

function isObject(waarde: unknown): waarde is Record<string, unknown> {
  return typeof waarde === "object" && waarde !== null && !Array.isArray(waarde);
}

function isGeheelTussen(waarde: unknown, van: number, tot: number): waarde is number {
  return typeof waarde === "number" && Number.isInteger(waarde) && waarde >= van && waarde <= tot;
}

function tweeCijfers(getal: number): string {
  return String(getal).padStart(2, "0");
}

/** De kop van het antwoord, nog zonder dat maand en jaar op hun bereik gecontroleerd zijn. */
interface Kop {
  rijGevonden: boolean;
  maand: number | null;
  jaar: number | null;
  kopZeker: boolean;
  cellen: unknown[];
}

function controleerKopvorm(ruw: unknown): Kop {
  if (!isObject(ruw)) throw new LeesFout("vorm", "Het antwoord van het model is geen object.");
  const { rijGevonden, maand, jaar, kopZeker, cellen } = ruw;
  if (typeof rijGevonden !== "boolean") {
    throw new LeesFout("vorm", 'Het veld "rijGevonden" ontbreekt of is geen true of false.');
  }
  if (maand !== null && typeof maand !== "number") {
    throw new LeesFout("vorm", 'Het veld "maand" ontbreekt of is geen getal en geen null.');
  }
  if (jaar !== null && typeof jaar !== "number") {
    throw new LeesFout("vorm", 'Het veld "jaar" ontbreekt of is geen getal en geen null.');
  }
  if (typeof kopZeker !== "boolean") {
    throw new LeesFout("vorm", 'Het veld "kopZeker" ontbreekt of is geen true of false.');
  }
  if (!Array.isArray(cellen)) {
    throw new LeesFout("vorm", 'Het veld "cellen" ontbreekt of is geen lijst.');
  }
  return { rijGevonden, maand, jaar, kopZeker, cellen };
}

function controleerCel(ruw: unknown, plek: string): CelLezing {
  if (!isObject(ruw)) throw new LeesFout("vorm", `${plek} is geen object.`);
  const { dag, code, kleur, zeker } = ruw;
  if (!isGeheelTussen(dag, 1, 31)) {
    throw new LeesFout("vorm", `${plek}: het dagnummer is geen geheel getal van 1 tot 31.`);
  }
  if (code !== null && typeof code !== "string") {
    throw new LeesFout("vorm", `${plek}: de code is geen tekst en geen null.`);
  }
  if (!isKleur(kleur)) {
    throw new LeesFout("vorm", `${plek}: de kleur staat niet in de lijst van kleuren.`);
  }
  if (typeof zeker !== "boolean") {
    throw new LeesFout("vorm", `${plek}: het veld "zeker" ontbreekt of is geen true of false.`);
  }
  return { dag, code, kleur, zeker };
}

/**
 * Vergelijkt de kleur van een cel met de kleur die de config voor haar code
 * verwacht. Geeft de reden van de twijfel terug, of null als de kleur klopt
 * of als er voor deze code geen kleur ingesteld is.
 */
function kleurTwijfel(cel: CelLezing, config: RoosterConfig): string | null {
  const code = cel.code === null ? "" : normaliseerCode(cel.code);
  let verwacht: Kleur | undefined;
  let naam: string;
  if (code === "") {
    verwacht = config.legeCelKleur;
    naam = "een lege cel";
  } else {
    verwacht = Object.hasOwn(config.codes, code) ? config.codes[code]?.kleur : undefined;
    naam = code;
  }
  if (verwacht === undefined || verwacht === cel.kleur) return null;
  return `De cel is ${cel.kleur}, maar ${naam} hoort ${verwacht} te zijn.`;
}

/**
 * Controleert het antwoord van het model en maakt er invoer voor planRooster
 * van. De periode is de hele maand uit de kop. Gooit een LeesFout als er
 * niets van te plannen valt. Wat per dag fout kan zijn (een dag die
 * ontbreekt, een onbekende code), beslist de kern.
 */
export function lezingNaarInvoer(ruw: unknown, config: RoosterConfig): RoosterInvoer {
  const kop = controleerKopvorm(ruw);
  if (!kop.rijGevonden) {
    throw new LeesFout("rij_niet_gevonden", "De rij van Sarah staat niet op de foto.");
  }
  const { maand, jaar } = kop;
  if (!isGeheelTussen(maand, 1, 12) || !isGeheelTussen(jaar, VROEGSTE_JAAR, LAATSTE_JAAR)) {
    throw new LeesFout(
      "kop_onleesbaar",
      `De maand en het jaar van het rooster zijn niet te lezen (maand ${String(maand)}, jaar ${String(jaar)}).`,
    );
  }
  if (!kop.kopZeker) {
    throw new LeesFout(
      "kop_onzeker",
      `De maand en het jaar van het rooster zijn niet zeker (maand ${maand}, jaar ${jaar}).`,
    );
  }

  const cellen = kop.cellen.map((cel, index) => controleerCel(cel, `Cel ${index + 1}`));

  const maandTekst = `${jaar}-${tweeCijfers(maand)}`;
  // Dag 0 van de volgende maand is de laatste dag van deze maand.
  const laatsteDag = new Date(Date.UTC(jaar, maand, 0)).getUTCDate();

  const dagen = cellen.map((cel): DagInvoer => {
    const datum = `${maandTekst}-${tweeCijfers(cel.dag)}`;
    const twijfel = kleurTwijfel(cel, config);
    if (twijfel === null) return { datum, code: cel.code, zeker: cel.zeker };
    return { datum, code: cel.code, zeker: false, twijfelReden: twijfel };
  });

  return {
    periode: { van: `${maandTekst}-01`, tot: `${maandTekst}-${tweeCijfers(laatsteDag)}` },
    dagen,
  };
}
