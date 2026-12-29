import { normaliseerCode } from "../kern/config.js";
import { planRooster } from "../kern/planning.js";
import { lokaalNaarTijdstip, volgendeDag } from "../kern/tijd.js";
import type {
  DagInvoer,
  DagPlan,
  OnzekereDag,
  RoosterConfig,
  RoosterInvoer,
  RoosterPlan,
  ShiftDag,
} from "../kern/types.js";

/**
 * Staat in de notitie van elk item dat de opdracht zet. Zo wist de opdracht
 * bij opnieuw inlezen alleen haar eigen items, en niet wat Sarah zelf in
 * "Werk" zette.
 */
export const MARKERING = "Gezet door Rooster inlezen";

/**
 * Het patroon waarmee de automatisering "Wekker voor morgen" de wekkertijd
 * en de datum uit de notitie haalt. Groep 1 is de kloktijd, groep 2 de datum.
 * Dezelfde tekst staat in docs/automatisering-wekker.md; een test bewaakt dat.
 */
export const WEKKER_PATROON = "Wekker: ([0-2][0-9]:[0-5][0-9]) op ([0-9]{4}-[0-9]{2}-[0-9]{2})";

/** De laatste keuze bij elke dag om na te kijken. */
export const OVERSLAAN = "Sla deze dag over, ik zet hem zelf";

const VOORSTEL = "Zoals gelezen: ";

export interface KalenderItem {
  datum: string;
  titel: string;
  /** Tijdstip met datum en offset. */
  begin: string;
  einde: string;
  /** Tijdstip met datum en offset, of "" als er geen wekker komt. */
  wekker: string;
  notitie: string;
}

export type Keuze = { soort: "shift"; item: KalenderItem } | { soort: "vrij" } | { soort: "overslaan" };

export interface NaTeKijken {
  datum: string;
  /** Bijvoorbeeld "Wat staat er op maandag 1 februari?" */
  vraag: string;
  /** De redenen van de kern, in zinnen voor Sarah. */
  uitleg: string;
  /**
   * Label naar keuze, in de volgorde waarin de opdracht ze toont. Wat zo
   * gelezen is, staat bovenaan. De laatste is altijd overslaan.
   */
  keuzes: Record<string, Keuze>;
}

/** Het antwoord in de vorm die de opdracht "Rooster inlezen" verwerkt. */
export interface Kalender {
  agenda: string;
  markering: string;
  /** Oude items met de markering die in dit tijdvak beginnen, wist de opdracht. */
  wisVanaf: string;
  wisTot: string;
  items: KalenderItem[];
  nakijken: NaTeKijken[];
  samenvatting: string;
}

const MAANDEN = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];
const WEEKDAGEN = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];

function delen(datum: string): { jaar: number; maand: number; dag: number } {
  const [jaar, maand, dag] = datum.split("-").map(Number);
  return { jaar: jaar ?? 0, maand: maand ?? 0, dag: dag ?? 0 };
}

function dagNaam(datum: string): string {
  const { jaar, maand, dag } = delen(datum);
  const weekdag = WEEKDAGEN[new Date(Date.UTC(jaar, maand - 1, dag)).getUTCDay()];
  return `${weekdag} ${dag} ${MAANDEN[maand - 1]}`;
}

function middernacht(datum: string): string {
  const resultaat = lokaalNaarTijdstip(datum, "00:00");
  // Middernacht bestaat in Europe/Brussels altijd precies één keer.
  if (!resultaat.ok) throw new Error(`Middernacht van ${datum} is geen tijdstip.`);
  return resultaat.tijdstip.iso;
}

function kloktijd(iso: string): string {
  return iso.slice(11, 16);
}

function naarItem(shift: ShiftDag): KalenderItem {
  const wekkerRegel =
    shift.wekker.soort === "wekker"
      ? `Wekker: ${kloktijd(shift.wekker.tijdstip)} op ${shift.datum}`
      : `Geen wekker op ${shift.datum}: ${shift.wekker.uitleg}`;
  return {
    datum: shift.datum,
    titel: shift.naam,
    begin: shift.begin,
    einde: shift.einde,
    wekker: shift.wekker.soort === "wekker" ? shift.wekker.tijdstip : "",
    notitie: `${wekkerRegel}\nCode: ${shift.code}\n${MARKERING}`,
  };
}

function shiftLabel(shift: ShiftDag): string {
  const wekker =
    shift.wekker.soort === "wekker" ? `wekker ${kloktijd(shift.wekker.tijdstip)}` : "geen wekker";
  return `${shift.code}, ${shift.naam.toLowerCase()} van ${kloktijd(shift.begin)} tot ${kloktijd(shift.einde)}, ${wekker}`;
}

function dagErnaast(datum: string, stap: 1 | -1): string {
  const { jaar, maand, dag } = delen(datum);
  return new Date(Date.UTC(jaar, maand - 1, dag + stap)).toISOString().slice(0, 10);
}

/**
 * Plant deze ene dag zoals Sarah hem kiest, samen met de dag ervoor en de dag
 * erna, en geeft terug wat de kern er dan van maakt. Zo gaan ook de controles
 * op de buren (overlap, wekker voor het einde van de vorige shift) over de
 * keuze. Een shift duurt korter dan een etmaal, dus verder dan één dag reikt
 * een botsing niet. De hele maand opnieuw plannen kost per dag een paar
 * milliseconden rekentijd, en een gratis Worker heeft er 10.
 */
function planMetKeuze(invoer: RoosterInvoer, datum: string, code: string, config: RoosterConfig): DagPlan | undefined {
  const voor = dagErnaast(datum, -1);
  const na = dagErnaast(datum, 1);
  const periode = {
    van: voor < invoer.periode.van ? invoer.periode.van : voor,
    tot: na > invoer.periode.tot ? invoer.periode.tot : na,
  };
  const dagen: DagInvoer[] = invoer.dagen.filter(
    (dag) => dag.datum !== datum && dag.datum >= periode.van && dag.datum <= periode.tot,
  );
  dagen.push({ datum, code, zeker: true, bevestigd: true });
  return planRooster({ periode, dagen }, config).dagen.find((dag) => dag.datum === datum);
}

/** Eén code per soort keuze: elke shiftcode, en één vrije code voor alle vrije dagen. */
function kandidaten(config: RoosterConfig): string[] {
  const codes = Object.keys(config.codes);
  const shiften = codes.filter((code) => config.codes[code]?.soort === "shift");
  const vrij = codes.find((code) => config.codes[code]?.soort === "vrij");
  return vrij === undefined ? shiften : [...shiften, vrij];
}

function naTeKijken(dag: OnzekereDag & { datum: string }, invoer: RoosterInvoer, config: RoosterConfig): NaTeKijken {
  const keuzes: Record<string, Keuze> = {};
  const voorstel = dag.voorstel;
  if (voorstel?.status === "shift") keuzes[VOORSTEL + shiftLabel(voorstel)] = { soort: "shift", item: naarItem(voorstel) };
  if (voorstel?.status === "vrij") keuzes[`${VOORSTEL}vrije dag`] = { soort: "vrij" };

  for (const code of kandidaten(config)) {
    const plan = planMetKeuze(invoer, dag.datum, code, config);
    if (plan?.status === "shift" && !(voorstel?.status === "shift" && normaliseerCode(voorstel.code) === code)) {
      keuzes[shiftLabel(plan)] = { soort: "shift", item: naarItem(plan) };
    }
    if (plan?.status === "vrij" && voorstel?.status !== "vrij") keuzes["Vrije dag"] = { soort: "vrij" };
  }
  keuzes[OVERSLAAN] = { soort: "overslaan" };

  return {
    datum: dag.datum,
    vraag: `Wat staat er op ${dagNaam(dag.datum)}?`,
    uitleg: dag.redenen.map((reden) => reden.uitleg).join(" "),
    keuzes,
  };
}

function meervoud(aantal: number, enkel: string, meer: string): string {
  return `${aantal} ${aantal === 1 ? enkel : meer}`;
}

/**
 * Zet het plan van de kern om in wat de opdracht in de agenda zet en wat ze
 * Sarah vraagt. Een onzekere dag krijgt geen item: alleen keuzes die de kern
 * goedkeurt als Sarah ze bevestigt, en altijd de keuze om over te slaan.
 */
export function naarKalender(invoer: RoosterInvoer, plan: RoosterPlan, config: RoosterConfig): Kalender {
  const { van, tot } = invoer.periode;
  const inPeriode = (datum: string | null): datum is string => datum !== null && datum >= van && datum <= tot;

  const items: KalenderItem[] = [];
  const nakijken: NaTeKijken[] = [];
  let vrij = 0;
  let buiten = 0;
  for (const dag of plan.dagen) {
    if (!inPeriode(dag.datum)) {
      buiten += 1;
      continue;
    }
    if (dag.status === "shift") items.push(naarItem(dag));
    else if (dag.status === "vrij") vrij += 1;
    else nakijken.push(naTeKijken({ ...dag, datum: dag.datum }, invoer, config));
  }

  const { jaar, maand } = delen(van);
  const maandNaam = MAANDEN[maand - 1] ?? "";
  const zinnen = [
    `${maandNaam.charAt(0).toUpperCase()}${maandNaam.slice(1)} ${jaar}: ${meervoud(items.length, "shift", "shiften")} en ${meervoud(vrij, "vrije dag", "vrije dagen")}.`,
  ];
  if (nakijken.length > 0) zinnen.push(`${meervoud(nakijken.length, "dag", "dagen")} moet je nakijken.`);
  if (buiten > 0) {
    zinnen.push(
      `${meervoud(buiten, "gelezen dag valt", "gelezen dagen vallen")} buiten de maand en ${buiten === 1 ? "wordt" : "worden"} niet gezet.`,
    );
  }
  if (nakijken.length === 0 && buiten === 0) zinnen.push("Alles is zeker gelezen.");
  const zonderWekker = items.filter((item) => item.wekker === "").length;
  if (zonderWekker > 0) {
    zinnen.push(
      `Voor ${meervoud(zonderWekker, "shift", "shiften")} is geen wekkertijd ingesteld: zet daar zelf een wekker.`,
    );
  }

  return {
    agenda: config.agenda,
    markering: MARKERING,
    wisVanaf: middernacht(van),
    wisTot: middernacht(volgendeDag(tot)),
    items,
    nakijken,
    samenvatting: zinnen.join(" "),
  };
}
