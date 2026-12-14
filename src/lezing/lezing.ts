import { normaliseerCode } from "../kern/config.js";
import { KLEUREN, isKleur } from "../kern/kleur.js";
import type { Kleur } from "../kern/kleur.js";
import type { DagInvoer, RoosterConfig, RoosterInvoer } from "../kern/types.js";

/** Wat het model van één cel in Sarah's rij teruggeeft. */
export interface CelLezing {
  /** Het dagnummer uit de kop boven de cel. */
  dag: number;
  /** De achtergrondkleur van de cel, zonder de rand. */
  kleur: Kleur;
  /** De tekst in de cel, null bij een lege cel. Een streepje is de tekst "-". */
  code: string | null;
  /** False als het model twijfelt aan de code. */
  zeker: boolean;
}

/** Wat het model van de foto teruggeeft. */
export interface FotoLezing {
  /** False als de rij met de gevraagde naam niet op de foto staat. */
  rijGevonden: boolean;
  /** False als het model twijfelt of het de juiste rij volgt. */
  rijZeker: boolean;
  /** Maand (1 tot 12) en jaar uit de kop, null als de kop niet te lezen is. */
  maand: number | null;
  jaar: number | null;
  /** False als het model twijfelt aan de maand of het jaar. */
  kopZeker: boolean;
  cellen: CelLezing[];
}

/**
 * Het antwoordformaat als JSON-schema, voor `output_config.format.schema`.
 * Bereiken (maand 1 tot 12, dag 1 tot 31) kan zo'n schema niet afdwingen: die
 * controleert lezingNaarInvoer. Het model schrijft de velden in de volgorde
 * van het schema. De kleur staat daarom voor de code: zo benoemt het model de
 * kleur voor het de tekst gelezen heeft, en blijft ze een tweede signaal.
 */
export const LEZING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["rijGevonden", "rijZeker", "maand", "jaar", "kopZeker", "cellen"],
  properties: {
    rijGevonden: {
      type: "boolean",
      description: "True als de rij met de gevraagde naam op de foto staat.",
    },
    rijZeker: {
      type: "boolean",
      description:
        "False bij twijfel of elke cel uit de gevraagde rij komt en niet uit de rij erboven of eronder.",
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
        required: ["dag", "kleur", "code", "zeker"],
        properties: {
          dag: {
            type: "integer",
            description: "Het dagnummer uit de kop boven de cel.",
          },
          kleur: {
            type: "string",
            enum: [...KLEUREN],
            description: "De achtergrondkleur van de cel, zonder de rand.",
          },
          code: {
            anyOf: [{ type: "string" }, { type: "null" }],
            description:
              'De tekst in de cel, letter voor letter. Null bij een lege cel. Een streepje is de tekst "-".',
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

export type LeesFoutCode =
  | "vorm"
  | "rij_niet_gevonden"
  | "rij_onzeker"
  | "kop_onleesbaar"
  | "kop_onzeker"
  | "dagen_passen_niet"
  | "lezingen_verschillen";

/** Een lezing waar niets van gepland kan worden. `code` zegt waarom. */
export class LeesFout extends Error {
  readonly code: LeesFoutCode;

  constructor(code: LeesFoutCode, melding: string) {
    super(melding);
    this.name = "LeesFout";
    this.code = code;
  }
}

// Dezelfde jaren als de kern aanvaardt (zie planning.ts).
const VROEGSTE_JAAR = 2000;
const LAATSTE_JAAR = 2099;
// Een maand heeft hoogstens 31 cellen. Het dubbele laat dubbele dagen toe,
// die de kern dan meldt, en houdt een ontspoord antwoord klein.
const MAX_CELLEN = 62;
// De codes op het rooster zijn hoogstens vier tekens. Een veel langere tekst
// is geen code, en zou anders in een melding voor Sarah terechtkomen.
const MAX_CODE_LENGTE = 12;
/** Tekens die een model voor het streepje in een cel kan teruggeven. */
const STREEPJES = new Set(["-", "\u2010", "\u2011", "\u2012", "\u2013", "\u2014", "\u2212"]);

function isObject(waarde: unknown): waarde is Record<string, unknown> {
  return typeof waarde === "object" && waarde !== null && !Array.isArray(waarde);
}

function isGeheelTussen(waarde: unknown, van: number, tot: number): waarde is number {
  return typeof waarde === "number" && Number.isInteger(waarde) && waarde >= van && waarde <= tot;
}

function tweeCijfers(getal: number): string {
  return String(getal).padStart(2, "0");
}

function metHoofdletter(tekst: string): string {
  return tekst.charAt(0).toUpperCase() + tekst.slice(1);
}

/** "A", "A en B" of "A, B en C". */
function opsomming(delen: string[]): string {
  if (delen.length <= 1) return delen.join("");
  return `${delen.slice(0, -1).join(", ")} en ${delen[delen.length - 1]}`;
}

/** De kop van het antwoord: de types kloppen, de waarden zijn nog niet gecontroleerd. */
type Kop = Omit<FotoLezing, "cellen"> & { cellen: unknown[] };

function controleerKopvorm(ruw: unknown): Kop {
  if (!isObject(ruw)) throw new LeesFout("vorm", "Het antwoord van het model is geen object.");
  const { rijGevonden, rijZeker, maand, jaar, kopZeker, cellen } = ruw;
  if (typeof rijGevonden !== "boolean") {
    throw new LeesFout("vorm", 'Het veld "rijGevonden" ontbreekt of is geen true of false.');
  }
  if (typeof rijZeker !== "boolean") {
    throw new LeesFout("vorm", 'Het veld "rijZeker" ontbreekt of is geen true of false.');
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
  if (cellen.length > MAX_CELLEN) {
    throw new LeesFout("vorm", `Het antwoord bevat meer dan ${MAX_CELLEN} cellen.`);
  }
  return { rijGevonden, rijZeker, maand, jaar, kopZeker, cellen };
}

/** De meldingen herhalen nooit tekst uit het antwoord van het model. */
function controleerCel(ruw: unknown, plek: string): CelLezing {
  if (!isObject(ruw)) throw new LeesFout("vorm", `${plek} is geen object.`);
  const { dag, code, zeker } = ruw;
  if (!isGeheelTussen(dag, 1, 31)) {
    throw new LeesFout("vorm", `${plek}: het dagnummer is geen geheel getal van 1 tot 31.`);
  }
  if (code !== null && typeof code !== "string") {
    throw new LeesFout("vorm", `${plek}: de code is geen tekst en geen null.`);
  }
  if (code !== null && code.length > MAX_CODE_LENGTE) {
    throw new LeesFout("vorm", `${plek}: de code is langer dan ${MAX_CODE_LENGTE} tekens.`);
  }
  // Gestructureerde uitvoer belooft de kleuren uit de lijst, maar niet hun hoofdletters.
  const kleur = typeof ruw["kleur"] === "string" ? ruw["kleur"].toLowerCase() : null;
  if (!isKleur(kleur)) {
    throw new LeesFout("vorm", `${plek}: de kleur staat niet in de lijst van kleuren.`);
  }
  if (typeof zeker !== "boolean") {
    throw new LeesFout("vorm", `${plek}: het veld "zeker" ontbreekt of is geen true of false.`);
  }
  const alleenStreepje = code !== null && STREEPJES.has(code.trim());
  return { dag, kleur, code: alleenStreepje ? "-" : code, zeker };
}

/** Wat er in de config allemaal de gegeven kleur heeft, als tip bij een tegenspraak. */
function metKleur(kleur: Kleur, config: RoosterConfig): string[] {
  const namen = Object.entries(config.codes)
    .filter(([, instelling]) => instelling.kleur === kleur)
    .map(([code]) => code);
  if (config.legeCelKleur === kleur) namen.push("een lege cel");
  return namen;
}

/**
 * Een gelezen dag met één extra teken voor het samenvoegen van twee lezingen.
 * kleurKlopt staat alleen bij een cel waaraan het model twijfelt en waarvan de
 * kleur de kleur is die de config voor die code verwacht. De kern kent het
 * veld niet: voegLezingenSamen haalt het weg.
 */
export type GelezenDag = DagInvoer & { kleurKlopt?: true };

export interface GelezenRooster extends RoosterInvoer {
  dagen: GelezenDag[];
}

/** De kleur die de config verwacht voor de code van een cel, of undefined als ze er geen verwacht. */
function verwachteKleur(cel: CelLezing, config: RoosterConfig): Kleur | undefined {
  const code = cel.code === null ? "" : normaliseerCode(cel.code);
  if (code === "") return config.legeCelKleur;
  return Object.hasOwn(config.codes, code) ? config.codes[code]?.kleur : undefined;
}

/**
 * Vergelijkt de kleur van een cel met de kleur die de config voor haar code
 * verwacht. Geeft de tegenspraak terug in een zin voor Sarah, of null als de
 * kleur klopt, de code niet in de config staat of de config geen kleuren heeft.
 */
function kleurConflict(cel: CelLezing, config: RoosterConfig): string | null {
  const code = cel.code === null ? "" : normaliseerCode(cel.code);
  const verwacht = verwachteKleur(cel, config);
  if (verwacht === undefined || verwacht === cel.kleur) return null;
  const naam = code === "" ? "een lege cel" : code;
  const zelfde = metKleur(cel.kleur, config);
  const tip =
    zelfde.length > 0 ? ` ${metHoofdletter(cel.kleur)} is de kleur van ${opsomming(zelfde)}.` : "";
  return `De cel is ${cel.kleur}, maar ${naam} hoort ${verwacht} te zijn.${tip}`;
}

/**
 * Controleert het antwoord van het model en maakt er invoer voor planRooster
 * van. De periode is de hele maand uit de kop. Gooit een LeesFout als er
 * niets van te plannen valt. Wat per dag fout kan zijn (een dag die
 * ontbreekt, een onbekende code), beslist de kern.
 */
export function lezingNaarInvoer(ruw: unknown, config: RoosterConfig): GelezenRooster {
  const kop = controleerKopvorm(ruw);
  if (!kop.rijGevonden) {
    throw new LeesFout("rij_niet_gevonden", "De rij van Sarah staat niet op de foto.");
  }
  if (!kop.rijZeker) {
    throw new LeesFout("rij_onzeker", "Het is niet zeker welke rij op de foto van Sarah is.");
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

  // Array.from bezoekt ook een gat in de lijst, map slaat het over.
  const cellen = Array.from(kop.cellen, (cel, index) => controleerCel(cel, `Cel ${index + 1}`));

  // Dag 0 van de volgende maand is de laatste dag van deze maand.
  const laatsteDag = new Date(Date.UTC(jaar, maand, 0)).getUTCDate();
  // Een dagnummer voorbij het einde van de maand, of een maand die te vroeg
  // stopt, zegt dat de kop of de kolommen verkeerd gelezen zijn. Dan klopt
  // geen enkele datum meer.
  const hoogsteDag = Math.max(0, ...cellen.map((cel) => cel.dag));
  if (hoogsteDag !== laatsteDag) {
    throw new LeesFout(
      "dagen_passen_niet",
      `Maand ${maand} van ${jaar} heeft ${laatsteDag} dagen, maar de laatste dag die gelezen is, is ${hoogsteDag}.`,
    );
  }

  const maandTekst = `${jaar}-${tweeCijfers(maand)}`;
  const dagen = cellen.map((cel): GelezenDag => {
    const dag: GelezenDag = {
      datum: `${maandTekst}-${tweeCijfers(cel.dag)}`,
      code: cel.code,
      zeker: cel.zeker,
    };
    const conflict = kleurConflict(cel, config);
    if (conflict !== null) dag.conflict = conflict;
    else if (!cel.zeker && verwachteKleur(cel, config) === cel.kleur) dag.kleurKlopt = true;
    return dag;
  });

  return {
    periode: { van: `${maandTekst}-01`, tot: `${maandTekst}-${tweeCijfers(laatsteDag)}` },
    dagen,
  };
}
