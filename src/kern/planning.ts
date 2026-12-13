import { normaliseerCode } from "./config.js";
import {
  aantalDagen,
  dagenTussen,
  isGeldigeDatum,
  lokaalNaarTijdstip,
  minutenVanDag,
  volgendeDag,
} from "./tijd.js";
import type {
  CodeConfig,
  DagInvoer,
  DagPlan,
  OnzekereDag,
  Reden,
  RoosterConfig,
  ShiftDag,
  VrijeDag,
  RoosterInvoer,
  RoosterPlan,
} from "./types.js";

const MAX_DAGEN = 31;
// Een rooster buiten deze jaren is een leesfout. De grens houdt ook de dag na
// de periode (het einde van een nachtshift) binnen wat de tijdrekening aankan.
const VROEGSTE_DAG = "2000-01-01";
const LAATSTE_DAG = "2099-12-31";
const MS_PER_MINUUT = 60_000;

/** Invoer die niet de afgesproken vorm heeft. De kern plant er dan niets van. */
export class InvoerFout extends Error {
  constructor(melding: string) {
    super(melding);
    this.name = "InvoerFout";
  }
}

type Lezing = OnzekereDag["invoer"][number];

/** Een dag van het plan met de lezingen waaruit hij komt. */
interface Rij {
  plan: DagPlan;
  lezingen: Lezing[];
}

function isObject(waarde: unknown): waarde is Record<string, unknown> {
  return typeof waarde === "object" && waarde !== null && !Array.isArray(waarde);
}

function controleerVorm(invoer: unknown): RoosterInvoer {
  if (!isObject(invoer)) throw new InvoerFout("De invoer is geen object.");
  const { periode, dagen } = invoer;
  if (!isObject(periode) || typeof periode["van"] !== "string" || typeof periode["tot"] !== "string") {
    throw new InvoerFout("De periode ontbreekt: geef een eerste en een laatste dag.");
  }
  const { van, tot } = periode;
  if (!isGeldigeDatum(van) || !isGeldigeDatum(tot)) {
    throw new InvoerFout(`De periode van "${van}" tot "${tot}" bevat een ongeldige datum.`);
  }
  if (van > tot) {
    throw new InvoerFout(`De periode eindigt (${tot}) voor ze begint (${van}).`);
  }
  if (van < VROEGSTE_DAG || tot > LAATSTE_DAG) {
    throw new InvoerFout(
      `De periode van ${van} tot ${tot} valt buiten ${VROEGSTE_DAG} tot ${LAATSTE_DAG}.`,
    );
  }
  if (aantalDagen(van, tot) > MAX_DAGEN) {
    throw new InvoerFout(`De periode van ${van} tot ${tot} is langer dan ${MAX_DAGEN} dagen.`);
  }
  if (!Array.isArray(dagen)) throw new InvoerFout("De lijst van dagen ontbreekt.");
  dagen.forEach((dag: unknown, index) => {
    const plek = `Dag ${index + 1}`;
    if (!isObject(dag)) throw new InvoerFout(`${plek} is geen object.`);
    if (typeof dag["datum"] !== "string") throw new InvoerFout(`${plek}: de datum is geen tekst.`);
    if (dag["code"] !== null && typeof dag["code"] !== "string") {
      throw new InvoerFout(`${plek}: de code is geen tekst en geen null.`);
    }
    if (typeof dag["zeker"] !== "boolean") {
      throw new InvoerFout(`${plek}: het veld "zeker" ontbreekt of is geen true of false.`);
    }
    if (dag["bevestigd"] !== undefined && typeof dag["bevestigd"] !== "boolean") {
      throw new InvoerFout(`${plek}: het veld "bevestigd" is geen true of false.`);
    }
    const { conflict } = dag;
    if (conflict !== undefined && (typeof conflict !== "string" || conflict.trim() === "")) {
      throw new InvoerFout(`${plek}: het veld "conflict" is geen tekst of is leeg.`);
    }
  });
  return { periode: { van, tot }, dagen: dagen as DagInvoer[] };
}

function onzeker(datum: string | null, lezingen: Lezing[], redenen: Reden[]): OnzekereDag {
  return { status: "onzeker", datum, invoer: lezingen, redenen };
}

type TijdVeld = "begin" | "einde" | "wekker";

const VELDNAAM: Record<TijdVeld, string> = {
  begin: "Het begin van de shift",
  einde: "Het einde van de shift",
  wekker: "De wekker",
};

/** Zet een kloktijd op een datum om, of voegt de reden toe waarom dat niet kan. */
function tijdstipOfReden(
  veld: TijdVeld,
  datum: string,
  tijd: string,
  redenen: Reden[],
): { iso: string; epochMs: number } | null {
  const resultaat = lokaalNaarTijdstip(datum, tijd);
  if (resultaat.ok) return resultaat.tijdstip;
  if (resultaat.fout === "bestaat_niet") {
    redenen.push({
      code: "tijd_bestaat_niet",
      uitleg: `${VELDNAAM[veld]} (${tijd}) bestaat niet op ${datum}: die nacht gaat de klok een uur vooruit.`,
    });
  } else {
    redenen.push({
      code: "tijd_dubbelzinnig",
      uitleg: `${VELDNAAM[veld]} (${tijd}) komt op ${datum} twee keer voor: die nacht gaat de klok een uur terug.`,
    });
  }
  return null;
}

function berekenShift(
  datum: string,
  code: string,
  instelling: Extract<CodeConfig, { soort: "shift" }>,
  config: RoosterConfig,
  redenen: Reden[],
): ShiftDag | null {
  const shifttype = Object.hasOwn(config.shifttypes, instelling.type)
    ? config.shifttypes[instelling.type]
    : undefined;
  if (!shifttype) {
    throw new Error(`Shifttype "${instelling.type}" ontbreekt. Lees de config in met leesConfig.`);
  }

  const eindigtVolgendeDag = minutenVanDag(instelling.einde) <= minutenVanDag(instelling.begin);
  const einddatum = eindigtVolgendeDag ? volgendeDag(datum) : datum;

  const begin = tijdstipOfReden("begin", datum, instelling.begin, redenen);
  const einde = tijdstipOfReden("einde", einddatum, instelling.einde, redenen);
  const wekker =
    shifttype.wekker === null ? null : tijdstipOfReden("wekker", datum, shifttype.wekker, redenen);

  if (!begin || !einde) return null;
  if (shifttype.wekker !== null && !wekker) return null;

  return {
    status: "shift",
    datum,
    code,
    type: instelling.type,
    naam: shifttype.naam,
    begin: begin.iso,
    einde: einde.iso,
    duurMinuten: Math.round((einde.epochMs - begin.epochMs) / MS_PER_MINUUT),
    wekker: wekker
      ? { soort: "wekker", tijdstip: wekker.iso }
      : {
          soort: "geen",
          uitleg: `Voor het shifttype ${instelling.type} is geen wekkertijd ingesteld.`,
        },
  };
}

function planDag(lezing: DagInvoer, config: RoosterConfig): DagPlan {
  const { datum } = lezing;
  const lezingen: Lezing[] = [{ datum, code: lezing.code }];
  // Een lezing die zichzelf tegenspreekt, krijgt geen voorstel: er is geen
  // lezing om te bevestigen, Sarah moet zelf zeggen wat er staat.
  if (lezing.conflict !== undefined) {
    return onzeker(datum, lezingen, [
      {
        code: "lezing_spreekt_zich_tegen",
        uitleg: `${lezing.conflict} Kies zelf wat er op ${datum} staat.`,
      },
    ]);
  }

  const redenen: Reden[] = [];
  const twijfel = !lezing.zeker && lezing.bevestigd !== true;
  if (twijfel) {
    redenen.push({
      code: "twijfel_bij_lezen",
      uitleg: `De lezing voor ${datum} is niet zeker. Kijk na of ze klopt.`,
    });
  }

  const code = lezing.code === null ? "" : normaliseerCode(lezing.code);
  if (code === "") {
    if (config.legeCel === "onzeker") {
      return onzeker(datum, lezingen, [
        {
          code: "lege_cel",
          uitleg: `De cel voor ${datum} is leeg. Kies de shift of geef aan dat het een vrije dag is.`,
        },
      ]);
    }
    const vrij: VrijeDag = { status: "vrij", datum, code: "" };
    if (!twijfel) return vrij;
    const dag = onzeker(datum, lezingen, redenen);
    dag.voorstel = vrij;
    return dag;
  }

  const instelling = Object.hasOwn(config.codes, code) ? config.codes[code] : undefined;
  if (!instelling) {
    redenen.push({
      code: "onbekende_code",
      uitleg: `De code "${code}" staat niet in de lijst met shiftcodes.`,
    });
    return onzeker(datum, lezingen, redenen);
  }

  const gepland: ShiftDag | VrijeDag | null =
    instelling.soort === "vrij"
      ? { status: "vrij", datum, code }
      : berekenShift(datum, code, instelling, config, redenen);

  if (redenen.length === 0 && gepland) return gepland;

  const dag = onzeker(datum, lezingen, redenen);
  if (gepland) dag.voorstel = gepland;
  return dag;
}

/** De shift van een dag, ook als hij nog als voorstel op een bevestiging wacht. */
function shiftVan(plan: DagPlan): ShiftDag | null {
  if (plan.status === "shift") return plan;
  if (plan.status === "onzeker" && plan.voorstel?.status === "shift") return plan.voorstel;
  return null;
}

function kloktijd(iso: string): string {
  return iso.slice(11, 16);
}

/**
 * Twee shiften na elkaar kunnen niet als de tweede begint, of zijn wekker
 * afgaat, voor de eerste eindigt. Dat wijst op een leesfout, dus beide dagen
 * worden onzeker. Voorstellen tellen mee: wat Sarah op haar telefoon
 * bevestigt, mag daarna geen botsing meer geven.
 */
function controleerOpeenvolging(rijen: Rij[]): void {
  const extra = new Map<Rij, Reden[]>();
  const meld = (rij: Rij, reden: Reden): void => {
    extra.set(rij, [...(extra.get(rij) ?? []), reden]);
  };

  const metShift = rijen.flatMap((rij) => {
    const shift = shiftVan(rij.plan);
    return shift ? [{ rij, shift }] : [];
  });

  for (let i = 1; i < metShift.length; i += 1) {
    const vorige = metShift[i - 1];
    const huidige = metShift[i];
    if (!vorige || !huidige) continue;
    const eindeVorige = Date.parse(vorige.shift.einde);

    if (Date.parse(huidige.shift.begin) < eindeVorige) {
      const reden: Reden = {
        code: "overlap",
        uitleg:
          `De shift van ${huidige.shift.datum} begint om ${kloktijd(huidige.shift.begin)}, ` +
          `voor de shift van ${vorige.shift.datum} eindigt (${kloktijd(vorige.shift.einde)}).`,
      };
      meld(vorige.rij, reden);
      meld(huidige.rij, reden);
      continue;
    }

    const wekker = huidige.shift.wekker;
    if (wekker.soort === "wekker" && Date.parse(wekker.tijdstip) < eindeVorige) {
      const reden: Reden = {
        code: "wekker_voor_einde_vorige_shift",
        uitleg:
          `De wekker van ${huidige.shift.datum} (${kloktijd(wekker.tijdstip)}) gaat af ` +
          `voor de shift van ${vorige.shift.datum} eindigt (${kloktijd(vorige.shift.einde)}).`,
      };
      meld(vorige.rij, reden);
      meld(huidige.rij, reden);
    }
  }

  for (const [rij, redenen] of extra) {
    const eerdere = rij.plan.status === "onzeker" ? rij.plan.redenen : [];
    rij.plan = onzeker(rij.plan.datum, rij.lezingen, [...eerdere, ...redenen]);
  }
}

/**
 * Zet een uitgelezen rooster om in een plan. Wat niet zeker is, komt terug
 * als onzekere dag met de reden. De kern gokt nooit.
 */
export function planRooster(invoer: RoosterInvoer, config: RoosterConfig): RoosterPlan {
  const { periode, dagen } = controleerVorm(invoer);
  const periodeDagen = dagenTussen(periode.van, periode.tot);
  const inPeriode = new Set(periodeDagen);

  const perDatum = new Map<string, DagInvoer[]>();
  const zonderDatum: DagInvoer[] = [];
  for (const dag of dagen) {
    if (!isGeldigeDatum(dag.datum)) {
      zonderDatum.push(dag);
      continue;
    }
    perDatum.set(dag.datum, [...(perDatum.get(dag.datum) ?? []), dag]);
  }

  const datums = [...new Set([...periodeDagen, ...perDatum.keys()])].sort();
  const rijen: Rij[] = datums.map((datum) => {
    const gelezen = perDatum.get(datum) ?? [];
    const lezingen: Lezing[] = gelezen.map((dag) => ({ datum: dag.datum, code: dag.code }));
    const [enige] = gelezen;

    if (!inPeriode.has(datum)) {
      return {
        lezingen,
        plan: onzeker(datum, lezingen, [
          {
            code: "buiten_periode",
            uitleg: `${datum} valt buiten de periode van ${periode.van} tot ${periode.tot}.`,
          },
        ]),
      };
    }
    if (!enige) {
      return {
        lezingen,
        plan: onzeker(datum, lezingen, [
          { code: "ontbreekt", uitleg: `Voor ${datum} is niets gelezen.` },
        ]),
      };
    }
    if (gelezen.length > 1) {
      const codes = lezingen.map((lezing) => lezing.code ?? "leeg").join(", ");
      return {
        lezingen,
        plan: onzeker(datum, lezingen, [
          {
            code: "dubbele_dag",
            uitleg: `Voor ${datum} zijn ${gelezen.length} shiften gelezen: ${codes}.`,
          },
        ]),
      };
    }
    return { lezingen, plan: planDag(enige, config) };
  });

  controleerOpeenvolging(rijen);

  for (const dag of zonderDatum) {
    const lezingen: Lezing[] = [{ datum: dag.datum, code: dag.code }];
    rijen.push({
      lezingen,
      plan: onzeker(null, lezingen, [
        { code: "ongeldige_datum", uitleg: `"${dag.datum}" is geen bestaande datum.` },
      ]),
    });
  }

  const plannen = rijen.map((rij) => rij.plan);
  const meldingen = plannen.flatMap((plan) =>
    plan.status === "shift" && plan.wekker.soort === "geen"
      ? [
          `${plan.datum}: voor de ${plan.naam} is geen wekkertijd ingesteld, dus er komt geen wekker. Zet er zelf een.`,
        ]
      : [],
  );

  return {
    tijdzone: config.tijdzone,
    dagen: plannen,
    volledig: plannen.every((plan) => plan.status !== "onzeker"),
    meldingen,
  };
}
