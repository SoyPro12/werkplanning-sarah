import type { Kleur } from "./kleur.js";

export interface Shifttype {
  naam: string;
  /** Kloktijd "HH:MM" op de dag waarop de shift begint, of null als er nog geen tijd beslist is. */
  wekker: string | null;
}

/** `kleur` is de achtergrondkleur van de cel op het rooster. Alle codes hebben er een, of geen enkele. */
export type CodeConfig =
  | { soort: "vrij"; kleur?: Kleur }
  | { soort: "shift"; type: string; begin: string; einde: string; kleur?: Kleur };

export interface RoosterConfig {
  tijdzone: "Europe/Brussels";
  agenda: string;
  /** Kloktijd "HH:MM" waarop de automatisering elke avond de wekker voor morgen zet. */
  avondrun: string;
  /** True zolang de codes en uren verzonnen zijn. */
  demodata: boolean;
  /** Wat een lege cel betekent die het model zeker leest: een vrije dag, of een dag om na te kijken. */
  legeCel: "vrij" | "onzeker";
  /** De achtergrondkleur van een lege cel op het rooster. Staat er zodra de codes een kleur hebben. */
  legeCelKleur?: Kleur;
  shifttypes: Record<string, Shifttype>;
  /** Sleutels in hoofdletters. */
  codes: Record<string, CodeConfig>;
}

export interface RoosterInvoer {
  /** Lokale datums "JJJJ-MM-DD", beide dagen inbegrepen. */
  periode: { van: string; tot: string };
  dagen: DagInvoer[];
}

export interface DagInvoer {
  datum: string;
  /** De tekst uit de cel, null bij een lege cel. */
  code: string | null;
  /** False als het model twijfelt aan zijn lezing. */
  zeker: boolean;
  /** True als Sarah of Jonas deze dag heeft nagekeken. */
  bevestigd?: boolean;
  /**
   * Waarom de lezing zichzelf tegenspreekt, in een zin voor Sarah. De dag is
   * dan onzeker zonder voorstel, en bevestigen heft dat niet op.
   */
  conflict?: string;
}

export type Wekker =
  | { soort: "wekker"; tijdstip: string }
  | { soort: "geen"; uitleg: string };

export interface ShiftDag {
  status: "shift";
  datum: string;
  code: string;
  type: string;
  naam: string;
  /** Tijdstip met datum en offset, bijvoorbeeld "2026-12-14T07:00:00+01:00". */
  begin: string;
  einde: string;
  duurMinuten: number;
  wekker: Wekker;
}

export interface VrijeDag {
  status: "vrij";
  datum: string;
  code: string;
}

export type RedenCode =
  | "ongeldige_datum"
  | "buiten_periode"
  | "ontbreekt"
  | "dubbele_dag"
  | "lege_cel"
  | "onbekende_code"
  | "twijfel_bij_lezen"
  | "lezing_spreekt_zich_tegen"
  | "tijd_bestaat_niet"
  | "tijd_dubbelzinnig"
  | "overlap"
  | "wekker_voor_einde_vorige_shift";

export interface Reden {
  code: RedenCode;
  uitleg: string;
}

export interface OnzekereDag {
  status: "onzeker";
  /** Null als de datum zelf ongeldig is. */
  datum: string | null;
  /** Wat er voor deze dag gelezen is: leeg als de dag ontbreekt, meer dan één bij een dubbele dag. */
  invoer: { datum: string; code: string | null }[];
  redenen: Reden[];
  /** Het plan dat geldt zodra de dag bevestigd is. Alleen bij twijfel van het model. */
  voorstel?: ShiftDag | VrijeDag;
}

export type DagPlan = ShiftDag | VrijeDag | OnzekereDag;

export interface RoosterPlan {
  tijdzone: "Europe/Brussels";
  /** Op datum gesorteerd. Dagen met een ongeldige datum staan achteraan. */
  dagen: DagPlan[];
  /** True als geen enkele dag onzeker is. */
  volledig: boolean;
  meldingen: string[];
}
