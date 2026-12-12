/**
 * Randgevallen uit docs/spec.md die de andere testbestanden niet dekken.
 * Alle data is verzonnen. Verwachte tijden staan voluit, met datum en offset.
 */
import { describe, expect, it } from "vitest";
import { ConfigFout, leesConfig } from "../../src/kern/config.js";
import { InvoerFout, planRooster } from "../../src/kern/planning.js";
import {
  dagenTussen,
  isGeldigeDatum,
  lokaalNaarTijdstip,
  volgendeDag,
} from "../../src/kern/tijd.js";
import type {
  DagInvoer,
  DagPlan,
  RoosterConfig,
  ShiftDag,
  RoosterInvoer,
  RoosterPlan,
} from "../../src/kern/types.js";
import { demo } from "./demo.js";

function dag(datum: string, code: string | null, extra: Partial<DagInvoer> = {}): DagInvoer {
  return { datum, code, zeker: true, ...extra };
}

function eenDag(datum: string, code: string | null, extra: Partial<DagInvoer> = {}): RoosterInvoer {
  return { periode: { van: datum, tot: datum }, dagen: [dag(datum, code, extra)] };
}

function redenen(plan: DagPlan | undefined): string[] {
  if (plan?.status !== "onzeker") return [];
  return plan.redenen.map((reden) => reden.code);
}

/** De enige rij van het plan voor een datum. Gooit als er geen of meer dan één is. */
function rijVan(plan: RoosterPlan, datum: string): DagPlan {
  const rijen = plan.dagen.filter((rij) => rij.datum === datum);
  const [enige] = rijen;
  if (rijen.length !== 1 || !enige) {
    throw new Error(`${datum}: ${rijen.length} rijen in het plan, verwacht 1`);
  }
  return enige;
}

function foutenVan(ruw: unknown): string[] {
  try {
    leesConfig(ruw);
  } catch (fout) {
    if (fout instanceof ConfigFout) return [...fout.fouten];
    throw fout;
  }
  throw new Error("leesConfig gaf geen fout");
}

function geldigeConfig(): Record<string, unknown> {
  return {
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      vroeg: { naam: "Vroege shift", wekker: "05:10" },
      nacht: { naam: "Nachtshift", wekker: null },
    },
    codes: {
      V: { type: "vroeg", begin: "07:00", einde: "15:00" },
      N: { type: "nacht", begin: "21:00", einde: "07:00" },
      X: { type: "vrij" },
    },
  };
}

const GEEN_WEKKER = { soort: "geen", uitleg: expect.any(String) };

// ---------------------------------------------------------------------------
// Onafhankelijke controle van een plan tegen de regels van de spec.
// Rekent zelf met Date en Intl, niet met de functies van de kern.
// ---------------------------------------------------------------------------

const TIJDSTIP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+0[12]:00$/;
const LOSSE_TIJD = /^\s*\d{1,2}\s*[:.uh]\s*\d{2}\s*$/;

const brusselseKlok = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Wat de klok in Brussel toont op dit tijdstip, als "JJJJ-MM-DDTUU:MM:SS". */
function kloktijdInBrussel(iso: string): string {
  const delen: Record<string, string> = {};
  for (const deel of brusselseKlok.formatToParts(new Date(iso))) delen[deel.type] = deel.value;
  return `${delen["year"]}-${delen["month"]}-${delen["day"]}T${delen["hour"]}:${delen["minute"]}:${delen["second"]}`;
}

function plusDagen(datum: string, aantal: number): string {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + aantal);
  return d.toISOString().slice(0, 10);
}

function eigenPeriode(van: string, tot: string): string[] {
  const dagen: string[] = [];
  for (let datum = van; datum <= tot; datum = plusDagen(datum, 1)) dagen.push(datum);
  return dagen;
}

function shiftenIn(plan: RoosterPlan): ShiftDag[] {
  return plan.dagen.flatMap((rij) => {
    if (rij.status === "shift") return [rij];
    if (rij.status === "onzeker" && rij.voorstel?.status === "shift") return [rij.voorstel];
    return [];
  });
}

/** Elk begin, einde en wekkertijdstip in het plan, ook die in een voorstel. */
function tijdstippenIn(plan: RoosterPlan): string[] {
  return shiftenIn(plan).flatMap((shift) => [
    shift.begin,
    shift.einde,
    ...(shift.wekker.soort === "wekker" ? [shift.wekker.tijdstip] : []),
  ]);
}

/**
 * Elke tekst die de kern zelf in het plan zet. Het veld `invoer` van een onzekere dag
 * telt niet mee: dat herhaalt letterlijk wat er in de cel stond.
 */
function alleTeksten(waarde: unknown): string[] {
  if (typeof waarde === "string") return [waarde];
  if (Array.isArray(waarde)) return waarde.flatMap(alleTeksten);
  if (typeof waarde === "object" && waarde !== null) {
    return Object.entries(waarde).flatMap(([sleutel, inhoud]) =>
      sleutel === "invoer" ? [] : alleTeksten(inhoud),
    );
  }
  return [];
}

/** Geeft elke regel van de spec terug die dit plan schendt. Leeg als alles klopt. */
function problemenIn(invoer: RoosterInvoer, plan: RoosterPlan, config: RoosterConfig): string[] {
  const problemen: string[] = [];
  const periode = eigenPeriode(invoer.periode.van, invoer.periode.tot);

  // Periode 2: elke dag van de periode komt één keer in het plan.
  for (const datum of periode) {
    const aantal = plan.dagen.filter((rij) => rij.datum === datum).length;
    if (aantal !== 1) problemen.push(`${datum}: ${aantal} rijen in plaats van 1`);
  }
  const metDatum = plan.dagen.flatMap((rij) => (rij.datum === null ? [] : [rij.datum]));
  if (new Set(metDatum).size !== metDatum.length) problemen.push("een datum staat twee keer in het plan");

  // Uitvoer: op datum gesorteerd, rijen zonder datum achteraan.
  if (JSON.stringify(metDatum) !== JSON.stringify([...metDatum].sort())) {
    problemen.push(`niet op datum gesorteerd: ${metDatum.join(", ")}`);
  }
  const eersteZonderDatum = plan.dagen.findIndex((rij) => rij.datum === null);
  if (eersteZonderDatum !== -1 && plan.dagen.slice(eersteZonderDatum).some((rij) => rij.datum !== null)) {
    problemen.push("een rij zonder datum staat niet achteraan");
  }

  // Uitvoer: elk tijdstip heeft een datum en een offset, en die offset klopt voor Brussel.
  for (const tijdstip of tijdstippenIn(plan)) {
    if (!TIJDSTIP.test(tijdstip)) {
      problemen.push(`"${tijdstip}" is geen tijdstip met datum en offset`);
    } else if (kloktijdInBrussel(tijdstip) !== tijdstip.slice(0, 19)) {
      problemen.push(`"${tijdstip}" heeft de verkeerde offset: in Brussel is het dan ${kloktijdInBrussel(tijdstip)}`);
    }
  }
  for (const tekst of alleTeksten(plan)) {
    if (LOSSE_TIJD.test(tekst)) problemen.push(`losse tijd in de uitvoer: "${tekst}"`);
  }

  // Een dag 2: begin op de datum van de dag, einde dezelfde of de volgende dag, wekker op de datum van het begin.
  for (const shift of shiftenIn(plan)) {
    const begin = Date.parse(shift.begin);
    const einde = Date.parse(shift.einde);
    if (shift.begin.slice(0, 10) !== shift.datum) problemen.push(`${shift.datum}: begint op ${shift.begin}`);
    if (![shift.datum, plusDagen(shift.datum, 1)].includes(shift.einde.slice(0, 10))) {
      problemen.push(`${shift.datum}: eindigt op ${shift.einde}`);
    }
    if (!(einde > begin)) problemen.push(`${shift.datum}: einde ${shift.einde} ligt niet na begin ${shift.begin}`);
    if (shift.duurMinuten !== (einde - begin) / 60_000) {
      problemen.push(`${shift.datum}: duur ${shift.duurMinuten} klopt niet met ${shift.begin} tot ${shift.einde}`);
    }
    if (shift.wekker.soort === "wekker") {
      const wekker = shift.wekker.tijdstip;
      if (wekker.slice(0, 10) !== shift.datum) problemen.push(`${shift.datum}: wekker op ${wekker}`);
      if (!(Date.parse(wekker) < begin)) problemen.push(`${shift.datum}: wekker ${wekker} valt niet voor ${shift.begin}`);
    }
  }

  // Uitvoer: volledig is true als geen enkele dag onzeker is.
  const heeftOnzeker = plan.dagen.some((rij) => rij.status === "onzeker");
  if (plan.volledig === heeftOnzeker) problemen.push(`volledig is ${plan.volledig} terwijl onzeker ${heeftOnzeker} is`);

  for (const rij of plan.dagen) {
    if (rij.status === "onzeker") {
      // Een onzekere dag heeft een reden met uitleg. Een voorstel is er alleen als bevestigen volstaat.
      if (rij.redenen.length === 0) problemen.push(`${rij.datum}: onzeker zonder reden`);
      if (rij.redenen.some((reden) => reden.uitleg.trim() === "")) problemen.push(`${rij.datum}: reden zonder uitleg`);
      if (rij.voorstel && rij.redenen.some((reden) => reden.code !== "twijfel_bij_lezen")) {
        problemen.push(`${rij.datum}: voorstel bij ${rij.redenen.map((reden) => reden.code).join(", ")}`);
      }
      continue;
    }

    // De kern gokt nooit: een geplande dag komt uit precies één lezing die zeker of bevestigd is,
    // met een code die in de config staat.
    const lezingen = invoer.dagen.filter((lezing) => lezing.datum === rij.datum);
    const [lezing] = lezingen;
    if (!periode.includes(rij.datum)) problemen.push(`${rij.datum}: gepland buiten de periode`);
    if (lezingen.length !== 1 || !lezing) {
      problemen.push(`${rij.datum}: gepland uit ${lezingen.length} lezingen`);
      continue;
    }
    if (!lezing.zeker && lezing.bevestigd !== true) problemen.push(`${rij.datum}: gepland ondanks twijfel`);
    const code = (lezing.code ?? "").trim().toUpperCase();
    const instelling = Object.hasOwn(config.codes, code) ? config.codes[code] : undefined;
    if (!instelling) {
      problemen.push(`${rij.datum}: gepland uit de onbekende cel ${JSON.stringify(lezing.code)}`);
    } else if (instelling.soort !== rij.status) {
      problemen.push(`${rij.datum}: ${rij.status} voor een code van de soort ${instelling.soort}`);
    }
    if (rij.code !== code) problemen.push(`${rij.datum}: code ${rij.code} in plaats van ${code}`);

    // Een dag 4: een shift zonder wekkertijd geeft een melding voor de week.
    if (rij.status === "shift" && rij.wekker.soort === "geen") {
      if (!plan.meldingen.some((melding) => melding.includes(rij.datum))) {
        problemen.push(`${rij.datum}: geen melding over de ontbrekende wekker`);
      }
    }
  }

  // Periode 4 en 5: twee geplande shiften na elkaar botsen nooit.
  const gepland = plan.dagen.filter((rij): rij is ShiftDag => rij.status === "shift");
  for (let i = 1; i < gepland.length; i += 1) {
    const vorige = gepland[i - 1];
    const huidige = gepland[i];
    if (!vorige || !huidige) continue;
    if (Date.parse(huidige.begin) < Date.parse(vorige.einde)) {
      problemen.push(`${huidige.datum}: begint voor de shift van ${vorige.datum} eindigt`);
    }
    if (huidige.wekker.soort === "wekker" && Date.parse(huidige.wekker.tijdstip) < Date.parse(vorige.einde)) {
      problemen.push(`${huidige.datum}: wekker voor de shift van ${vorige.datum} eindigt`);
    }
  }

  return problemen;
}

// ---------------------------------------------------------------------------
// Configs met verzonnen shiften
// ---------------------------------------------------------------------------

/** Nacht van 22:00 tot 10:00 en dag van 08:00 tot 18:00: die twee overlappen na elkaar. */
const metLangeNacht = leesConfig({
  tijdzone: "Europe/Brussels",
  agenda: "Werk",
  avondrun: "20:00",
  shifttypes: {
    nacht: { naam: "Nachtshift", wekker: null },
    dag: { naam: "Dagshift", wekker: null },
    vrijdag: { naam: "Ongebruikt", wekker: null },
  },
  codes: {
    N: { type: "nacht", begin: "22:00", einde: "10:00" },
    D: { type: "dag", begin: "08:00", einde: "18:00" },
    X: { type: "vrij" },
  },
});

/** Shiften in de nachtelijke uren, voor de nachten waarin het uur verzet wordt. */
const metNachtelijkeUren = leesConfig({
  tijdzone: "Europe/Brussels",
  agenda: "Werk",
  avondrun: "20:00",
  shifttypes: {
    bakker: { naam: "Bakkersshift", wekker: null },
    avond: { naam: "Avondshift", wekker: null },
    ochtend: { naam: "Ochtendshift", wekker: "02:30" },
    middernacht: { naam: "Middernachtshift", wekker: null },
    kort: { naam: "Korte shift", wekker: "02:10" },
  },
  codes: {
    B: { type: "bakker", begin: "02:30", einde: "10:30" },
    A: { type: "avond", begin: "18:00", einde: "02:30" },
    O: { type: "ochtend", begin: "06:00", einde: "14:00" },
    M: { type: "middernacht", begin: "00:00", einde: "08:00" },
    K: { type: "kort", begin: "02:40", einde: "06:00" },
  },
});

/** Een mengeling die veel botsingen en veel problemen met het verzette uur geeft. */
const druk = leesConfig({
  tijdzone: "Europe/Brussels",
  agenda: "Werk",
  avondrun: "20:00",
  shifttypes: {
    vroeg: { naam: "Vroege shift", wekker: "05:10" },
    laat: { naam: "Late shift", wekker: "09:00" },
    nacht: { naam: "Nachtshift", wekker: null },
    langenacht: { naam: "Lange nacht", wekker: null },
    bakker: { naam: "Bakkersshift", wekker: null },
    avond: { naam: "Avondshift", wekker: "12:00" },
    ochtend: { naam: "Ochtendshift", wekker: "02:30" },
    middernacht: { naam: "Middernachtshift", wekker: null },
  },
  codes: {
    V: { type: "vroeg", begin: "07:00", einde: "15:00" },
    L: { type: "laat", begin: "13:00", einde: "21:00" },
    N: { type: "nacht", begin: "21:00", einde: "07:00" },
    LN: { type: "langenacht", begin: "22:00", einde: "10:00" },
    B: { type: "bakker", begin: "02:30", einde: "10:30" },
    A: { type: "avond", begin: "18:00", einde: "02:30" },
    O: { type: "ochtend", begin: "06:00", einde: "14:00" },
    M: { type: "middernacht", begin: "00:00", einde: "08:00" },
    K: { type: "middernacht", begin: "23:59", einde: "00:00" },
    X: { type: "vrij" },
  },
});

// ---------------------------------------------------------------------------
// Periodes over een maand-, jaar- en schrikkeldaggrens
// ---------------------------------------------------------------------------

describe("randgevallen: periode over een maandgrens, jaargrens en 29 februari", () => {
  it("plant een week over 29 februari 2028 met een nachtshift op en voor de schrikkeldag", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2028-02-26", tot: "2028-03-03" },
      dagen: [
        dag("2028-02-26", "V"),
        dag("2028-02-27", "L"),
        dag("2028-02-28", "N"),
        dag("2028-02-29", "N"),
        dag("2028-03-01", "X"),
        dag("2028-03-02", "V"),
        dag("2028-03-03", "D"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((rij) => rij.datum)).toEqual([
      "2028-02-26",
      "2028-02-27",
      "2028-02-28",
      "2028-02-29",
      "2028-03-01",
      "2028-03-02",
      "2028-03-03",
    ]);
    expect(rijVan(plan, "2028-02-28")).toMatchObject({
      status: "shift",
      begin: "2028-02-28T21:00:00+01:00",
      einde: "2028-02-29T07:00:00+01:00",
      duurMinuten: 600,
    });
    expect(rijVan(plan, "2028-02-29")).toMatchObject({
      status: "shift",
      begin: "2028-02-29T21:00:00+01:00",
      einde: "2028-03-01T07:00:00+01:00",
      duurMinuten: 600,
    });
    expect(rijVan(plan, "2028-03-01")).toEqual({ status: "vrij", datum: "2028-03-01", code: "X" });
    expect(rijVan(plan, "2028-03-02")).toMatchObject({
      status: "shift",
      begin: "2028-03-02T07:00:00+01:00",
      einde: "2028-03-02T15:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2028-03-02T05:10:00+01:00" },
    });
    expect(plan.volledig).toBe(true);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("laat in een gewoon jaar de nachtshift van 28 februari op 1 maart eindigen", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2027-02-26", tot: "2027-03-02" },
      dagen: [
        dag("2027-02-26", "V"),
        dag("2027-02-27", "L"),
        dag("2027-02-28", "N"),
        dag("2027-03-01", "L"),
        dag("2027-03-02", "V"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((rij) => rij.datum)).toEqual([
      "2027-02-26",
      "2027-02-27",
      "2027-02-28",
      "2027-03-01",
      "2027-03-02",
    ]);
    expect(rijVan(plan, "2027-02-28")).toMatchObject({
      status: "shift",
      begin: "2027-02-28T21:00:00+01:00",
      einde: "2027-03-01T07:00:00+01:00",
      duurMinuten: 600,
    });
    expect(rijVan(plan, "2027-03-01")).toMatchObject({
      status: "shift",
      begin: "2027-03-01T13:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-03-01T09:00:00+01:00" },
    });
    expect(plan.volledig).toBe(true);
  });

  it("maakt van 29 februari in een gewoon jaar een onzekere dag zonder datum, naast een volledige periode", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2027-02-28", tot: "2027-03-01" },
      dagen: [dag("2027-02-28", "V"), dag("2027-02-29", "V"), dag("2027-03-01", "V")],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toHaveLength(3);
    expect(plan.dagen.map((rij) => rij.datum)).toEqual(["2027-02-28", "2027-03-01", null]);
    expect(redenen(plan.dagen[2])).toEqual(["ongeldige_datum"]);
    expect(plan.volledig).toBe(false);
  });

  it("aanvaardt een periode van één dag op 29 februari 2028 en weigert er een op 29 februari 2027", () => {
    expect(planRooster(eenDag("2028-02-29", "V"), demo).dagen[0]).toMatchObject({
      status: "shift",
      begin: "2028-02-29T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2028-02-29T05:10:00+01:00" },
    });
    expect(() => planRooster(eenDag("2027-02-29", "V"), demo)).toThrow(InvoerFout);
  });

  it("plant een door elkaar gegooide week over de jaargrens in de juiste volgorde", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-28", tot: "2027-01-03" },
      dagen: [
        dag("2027-01-03", "V"),
        dag("2026-12-31", "N"),
        dag("2027-01-01", "L"),
        dag("2026-12-28", "V"),
        dag("2027-01-02", "D"),
        dag("2026-12-30", "X"),
        dag("2026-12-29", "L"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((rij) => [rij.datum, rij.status])).toEqual([
      ["2026-12-28", "shift"],
      ["2026-12-29", "shift"],
      ["2026-12-30", "vrij"],
      ["2026-12-31", "shift"],
      ["2027-01-01", "shift"],
      ["2027-01-02", "shift"],
      ["2027-01-03", "shift"],
    ]);
    expect(rijVan(plan, "2027-01-01")).toMatchObject({
      begin: "2027-01-01T13:00:00+01:00",
      einde: "2027-01-01T21:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-01-01T09:00:00+01:00" },
    });
    expect(rijVan(plan, "2027-01-03")).toMatchObject({
      begin: "2027-01-03T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-01-03T05:10:00+01:00" },
    });
    expect(plan.volledig).toBe(true);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it.each([
    ["de jaargrens", "2026-12-31", "2027-01-01"],
    ["de maandgrens", "2026-11-30", "2026-12-01"],
    ["29 februari 2028", "2028-02-29", "2028-03-01"],
    ["28 februari 2027", "2027-02-28", "2027-03-01"],
  ])("ziet over %s dat de wekker van 05:10 afgaat voor de nachtshift eindigt", (_naam, eerste, tweede) => {
    const plan = planRooster(
      { periode: { van: eerste, tot: tweede }, dagen: [dag(eerste, "N"), dag(tweede, "V")] },
      demo,
    );

    expect(redenen(rijVan(plan, eerste))).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(rijVan(plan, tweede))).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it.each([
    ["2026-03-01", "2026-03-31", 31],
    ["2026-10-01", "2026-10-31", 31],
    ["2028-02-01", "2028-02-29", 29],
    ["2027-02-01", "2027-02-28", 28],
    ["2026-12-15", "2027-01-14", 31],
  ])("geeft voor de periode van %s tot %s precies %i rijen, elke dag één keer", (van, tot, aantal) => {
    const invoer: RoosterInvoer = { periode: { van, tot }, dagen: [] };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toHaveLength(aantal);
    expect(plan.dagen.map((rij) => rij.datum)).toEqual(eigenPeriode(van, tot));
    expect(plan.dagen.every((rij) => redenen(rij).join() === "ontbreekt")).toBe(true);
  });

  it("zet een datum van voor de periode vooraan, want het plan is op datum gesorteerd", () => {
    const plan = planRooster(
      {
        periode: { van: "2027-01-01", tot: "2027-01-02" },
        dagen: [dag("2027-01-02", "V"), dag("2027-01-01", "X"), dag("2026-12-31", "V")],
      },
      demo,
    );

    expect(plan.dagen.map((rij) => rij.datum)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(redenen(plan.dagen[0])).toEqual(["buiten_periode"]);
    expect(plan.volledig).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Zomer- en wintertijd
// ---------------------------------------------------------------------------

describe("randgevallen: een volledige week rond de nacht waarin het uur verzet wordt", () => {
  it("plant de week van 26 maart tot 1 april 2026 met de juiste offset voor en na 29 maart", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-03-26", tot: "2026-04-01" },
      dagen: [
        dag("2026-03-26", "V"),
        dag("2026-03-27", "L"),
        dag("2026-03-28", "N"),
        dag("2026-03-29", "L"),
        dag("2026-03-30", "N"),
        dag("2026-03-31", "X"),
        dag("2026-04-01", "V"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toEqual([
      {
        status: "shift",
        datum: "2026-03-26",
        code: "V",
        type: "vroeg",
        naam: "Vroege shift",
        begin: "2026-03-26T07:00:00+01:00",
        einde: "2026-03-26T15:00:00+01:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-03-26T05:10:00+01:00" },
      },
      {
        status: "shift",
        datum: "2026-03-27",
        code: "L",
        type: "laat",
        naam: "Late shift",
        begin: "2026-03-27T13:00:00+01:00",
        einde: "2026-03-27T21:00:00+01:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-03-27T09:00:00+01:00" },
      },
      {
        status: "shift",
        datum: "2026-03-28",
        code: "N",
        type: "nacht",
        naam: "Nachtshift",
        begin: "2026-03-28T21:00:00+01:00",
        einde: "2026-03-29T07:00:00+02:00",
        duurMinuten: 540,
        wekker: GEEN_WEKKER,
      },
      {
        status: "shift",
        datum: "2026-03-29",
        code: "L",
        type: "laat",
        naam: "Late shift",
        begin: "2026-03-29T13:00:00+02:00",
        einde: "2026-03-29T21:00:00+02:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-03-29T09:00:00+02:00" },
      },
      {
        status: "shift",
        datum: "2026-03-30",
        code: "N",
        type: "nacht",
        naam: "Nachtshift",
        begin: "2026-03-30T21:00:00+02:00",
        einde: "2026-03-31T07:00:00+02:00",
        duurMinuten: 600,
        wekker: GEEN_WEKKER,
      },
      { status: "vrij", datum: "2026-03-31", code: "X" },
      {
        status: "shift",
        datum: "2026-04-01",
        code: "V",
        type: "vroeg",
        naam: "Vroege shift",
        begin: "2026-04-01T07:00:00+02:00",
        einde: "2026-04-01T15:00:00+02:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-04-01T05:10:00+02:00" },
      },
    ]);
    expect(plan.volledig).toBe(true);
    expect(plan.meldingen).toHaveLength(2);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("plant de week van 22 tot 28 oktober 2026 met de juiste offset voor en na 25 oktober", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-10-22", tot: "2026-10-28" },
      dagen: [
        dag("2026-10-22", "D"),
        dag("2026-10-23", "V"),
        dag("2026-10-24", "N"),
        dag("2026-10-25", "L"),
        dag("2026-10-26", "N"),
        dag("2026-10-27", "X"),
        dag("2026-10-28", "V"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toEqual([
      {
        status: "shift",
        datum: "2026-10-22",
        code: "D",
        type: "dag",
        naam: "Dagshift",
        begin: "2026-10-22T09:00:00+02:00",
        einde: "2026-10-22T17:00:00+02:00",
        duurMinuten: 480,
        wekker: GEEN_WEKKER,
      },
      {
        status: "shift",
        datum: "2026-10-23",
        code: "V",
        type: "vroeg",
        naam: "Vroege shift",
        begin: "2026-10-23T07:00:00+02:00",
        einde: "2026-10-23T15:00:00+02:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-10-23T05:10:00+02:00" },
      },
      {
        status: "shift",
        datum: "2026-10-24",
        code: "N",
        type: "nacht",
        naam: "Nachtshift",
        begin: "2026-10-24T21:00:00+02:00",
        einde: "2026-10-25T07:00:00+01:00",
        duurMinuten: 660,
        wekker: GEEN_WEKKER,
      },
      {
        status: "shift",
        datum: "2026-10-25",
        code: "L",
        type: "laat",
        naam: "Late shift",
        begin: "2026-10-25T13:00:00+01:00",
        einde: "2026-10-25T21:00:00+01:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-10-25T09:00:00+01:00" },
      },
      {
        status: "shift",
        datum: "2026-10-26",
        code: "N",
        type: "nacht",
        naam: "Nachtshift",
        begin: "2026-10-26T21:00:00+01:00",
        einde: "2026-10-27T07:00:00+01:00",
        duurMinuten: 600,
        wekker: GEEN_WEKKER,
      },
      { status: "vrij", datum: "2026-10-27", code: "X" },
      {
        status: "shift",
        datum: "2026-10-28",
        code: "V",
        type: "vroeg",
        naam: "Vroege shift",
        begin: "2026-10-28T07:00:00+01:00",
        einde: "2026-10-28T15:00:00+01:00",
        duurMinuten: 480,
        wekker: { soort: "wekker", tijdstip: "2026-10-28T05:10:00+01:00" },
      },
    ]);
    expect(plan.volledig).toBe(true);
    expect(plan.meldingen).toHaveLength(3);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("ziet ook in de nacht van 25 oktober dat de wekker van 05:10 afgaat voor de nachtshift eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-10-24", tot: "2026-10-25" },
        dagen: [dag("2026-10-24", "N"), dag("2026-10-25", "V")],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it("ziet ook in de nacht van 29 maart dat de wekker van 05:10 afgaat voor de nachtshift eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-03-28", tot: "2026-03-29" },
        dagen: [dag("2026-03-28", "N"), dag("2026-03-29", "V")],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });
});

describe("randgevallen: zomer- en wintertijd buiten de gevallen uit de spec", () => {
  it("telt 7 uur voor een shift van 00:00 tot 08:00 op 29 maart, met twee offsets op één datum", () => {
    const plan = planRooster(eenDag("2026-03-29", "M"), metNachtelijkeUren);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-03-29T00:00:00+01:00",
      einde: "2026-03-29T08:00:00+02:00",
      duurMinuten: 420,
    });
  });

  it("telt 9 uur voor een shift van 00:00 tot 08:00 op 25 oktober, met twee offsets op één datum", () => {
    const plan = planRooster(eenDag("2026-10-25", "M"), metNachtelijkeUren);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-10-25T00:00:00+02:00",
      einde: "2026-10-25T08:00:00+01:00",
      duurMinuten: 540,
    });
  });

  it.each([
    ["2027-03-27", "2027-03-27T21:00:00+01:00", "2027-03-28T07:00:00+02:00", 540],
    ["2027-10-30", "2027-10-30T21:00:00+02:00", "2027-10-31T07:00:00+01:00", 660],
    ["2028-03-25", "2028-03-25T21:00:00+01:00", "2028-03-26T07:00:00+02:00", 540],
    ["2028-10-28", "2028-10-28T21:00:00+02:00", "2028-10-29T07:00:00+01:00", 660],
  ])("rekent de nachtshift van %s over de overgang van dat jaar", (datum, begin, einde, duurMinuten) => {
    const plan = planRooster(eenDag(datum, "N"), demo);

    expect(plan.dagen[0]).toMatchObject({ status: "shift", begin, einde, duurMinuten });
  });

  it.each([
    ["2026-03-21", "2026-03-21T21:00:00+01:00", "2026-03-22T07:00:00+01:00"],
    ["2026-03-29", "2026-03-29T21:00:00+02:00", "2026-03-30T07:00:00+02:00"],
    ["2026-10-17", "2026-10-17T21:00:00+02:00", "2026-10-18T07:00:00+02:00"],
    ["2026-10-25", "2026-10-25T21:00:00+01:00", "2026-10-26T07:00:00+01:00"],
  ])("telt 10 uur voor de nachtshift van %s, een nacht zonder overgang", (datum, begin, einde) => {
    const plan = planRooster(eenDag(datum, "N"), demo);

    expect(plan.dagen[0]).toMatchObject({ status: "shift", begin, einde, duurMinuten: 600 });
  });

  it.each([
    ["2027-03-28", "tijd_bestaat_niet"],
    ["2028-03-26", "tijd_bestaat_niet"],
    ["2027-10-31", "tijd_dubbelzinnig"],
    ["2028-10-29", "tijd_dubbelzinnig"],
  ])("maakt een shift die om 02:30 begint op %s onzeker (%s)", (datum, reden) => {
    const plan = planRooster(eenDag(datum, "B"), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual([reden]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it.each([
    ["2026-03-28", "2026-03-28T02:30:00+01:00", "2026-03-28T10:30:00+01:00"],
    ["2026-03-30", "2026-03-30T02:30:00+02:00", "2026-03-30T10:30:00+02:00"],
    ["2026-10-24", "2026-10-24T02:30:00+02:00", "2026-10-24T10:30:00+02:00"],
    ["2026-10-26", "2026-10-26T02:30:00+01:00", "2026-10-26T10:30:00+01:00"],
  ])("plant een shift die om 02:30 begint gewoon op %s, de dag voor of na de overgang", (datum, begin, einde) => {
    const plan = planRooster(eenDag(datum, "B"), metNachtelijkeUren);

    expect(plan.dagen[0]).toMatchObject({ status: "shift", begin, einde, duurMinuten: 480 });
  });

  it("maakt de dag onzeker als het einde van de shift op 25 oktober twee keer voorkomt", () => {
    const plan = planRooster(eenDag("2026-10-24", "A"), metNachtelijkeUren);
    const eerste = plan.dagen[0];

    expect(redenen(eerste)).toEqual(["tijd_dubbelzinnig"]);
    expect(eerste?.status === "onzeker" && eerste.redenen[0]?.uitleg).toMatch(/einde/i);
    expect(eerste).not.toHaveProperty("voorstel");
  });

  it("maakt de dag onzeker als de wekkertijd op 25 oktober twee keer voorkomt", () => {
    const plan = planRooster(eenDag("2026-10-25", "O"), metNachtelijkeUren);
    const eerste = plan.dagen[0];

    expect(redenen(eerste)).toEqual(["tijd_dubbelzinnig"]);
    expect(eerste?.status === "onzeker" && eerste.redenen[0]?.uitleg).toMatch(/wekker/i);
    expect(eerste).not.toHaveProperty("voorstel");
  });

  it("laat een bevestiging een tijd die twee keer voorkomt niet goedmaken", () => {
    const plan = planRooster(
      eenDag("2026-10-25", "O", { zeker: false, bevestigd: true }),
      metNachtelijkeUren,
    );

    expect(redenen(plan.dagen[0])).toEqual(["tijd_dubbelzinnig"]);
    expect(plan.volledig).toBe(false);
  });

  it("plant niets als zowel de wekker (02:10) als het begin (02:40) op 29 maart niet bestaan", () => {
    const plan = planRooster(eenDag("2026-03-29", "K"), metNachtelijkeUren);

    expect(plan.dagen[0]?.status).toBe("onzeker");
    expect(new Set(redenen(plan.dagen[0]))).toEqual(new Set(["tijd_bestaat_niet"]));
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("plant de shift met wekker om 02:30 gewoon op een dag zonder overgang", () => {
    const plan = planRooster(eenDag("2026-10-26", "O"), metNachtelijkeUren);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-10-26T06:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-10-26T02:30:00+01:00" },
    });
  });
});

describe("randgevallen: lokaalNaarTijdstip op de rand van het verzette uur", () => {
  it("meldt dat 02:59 op 29 maart 2026 niet bestaat", () => {
    expect(lokaalNaarTijdstip("2026-03-29", "02:59")).toEqual({ ok: false, fout: "bestaat_niet" });
  });

  it("meldt dat 02:59 op 25 oktober 2026 twee keer voorkomt", () => {
    expect(lokaalNaarTijdstip("2026-10-25", "02:59")).toEqual({ ok: false, fout: "dubbelzinnig" });
  });

  it.each([
    ["2026-03-28", "02:30", "2026-03-28T02:30:00+01:00", Date.UTC(2026, 2, 28, 1, 30)],
    ["2026-03-28", "23:59", "2026-03-28T23:59:00+01:00", Date.UTC(2026, 2, 28, 22, 59)],
    ["2026-03-29", "00:00", "2026-03-29T00:00:00+01:00", Date.UTC(2026, 2, 28, 23, 0)],
    ["2026-03-29", "23:59", "2026-03-29T23:59:00+02:00", Date.UTC(2026, 2, 29, 21, 59)],
    ["2026-03-30", "00:30", "2026-03-30T00:30:00+02:00", Date.UTC(2026, 2, 29, 22, 30)],
    ["2026-03-30", "02:30", "2026-03-30T02:30:00+02:00", Date.UTC(2026, 2, 30, 0, 30)],
    ["2026-10-24", "02:30", "2026-10-24T02:30:00+02:00", Date.UTC(2026, 9, 24, 0, 30)],
    ["2026-10-25", "00:00", "2026-10-25T00:00:00+02:00", Date.UTC(2026, 9, 24, 22, 0)],
    ["2026-10-25", "23:59", "2026-10-25T23:59:00+01:00", Date.UTC(2026, 9, 25, 22, 59)],
    ["2026-10-26", "00:30", "2026-10-26T00:30:00+01:00", Date.UTC(2026, 9, 25, 23, 30)],
    ["2026-10-26", "02:30", "2026-10-26T02:30:00+01:00", Date.UTC(2026, 9, 26, 1, 30)],
    ["2028-02-29", "12:00", "2028-02-29T12:00:00+01:00", Date.UTC(2028, 1, 29, 11, 0)],
  ])("geeft voor %s om %s het tijdstip %s", (datum, tijd, iso, epochMs) => {
    expect(lokaalNaarTijdstip(datum, tijd)).toEqual({ ok: true, tijdstip: { iso, epochMs } });
  });

  it("volgt op elke dag van 2026 tot en met 2028 de regel van de laatste zondag van maart en oktober", () => {
    // De regel zelf, los van Intl: zomertijd loopt van de laatste zondag van maart 03:00
    // tot de laatste zondag van oktober 03:00. Het uur ervoor bestaat niet of komt twee keer voor.
    const laatsteZondag = (jaar: number, maand: number): string => {
      const laatsteDag = new Date(Date.UTC(jaar, maand, 0));
      const dagVanMaand = laatsteDag.getUTCDate() - laatsteDag.getUTCDay();
      return `${jaar}-${String(maand).padStart(2, "0")}-${String(dagVanMaand).padStart(2, "0")}`;
    };
    const tijden = ["00:00", "01:59", "02:00", "02:30", "02:59", "03:00", "12:00", "23:59"];
    const afwijkingen: string[] = [];
    let aantal = 0;

    for (const datum of eigenPeriode("2026-01-01", "2028-12-31")) {
      const jaar = Number(datum.slice(0, 4));
      const maart = laatsteZondag(jaar, 3);
      const oktober = laatsteZondag(jaar, 10);
      for (const tijd of tijden) {
        const inVerzetUur = tijd >= "02:00" && tijd < "03:00";
        const moment = `${datum}T${tijd}`;
        const zomertijd = moment >= `${maart}T03:00` && moment < `${oktober}T03:00`;
        const verwacht =
          datum === maart && inVerzetUur
            ? "bestaat_niet"
            : datum === oktober && inVerzetUur
              ? "dubbelzinnig"
              : `${datum}T${tijd}:00${zomertijd ? "+02:00" : "+01:00"}`;
        const resultaat = lokaalNaarTijdstip(datum, tijd);
        const gekregen = resultaat.ok ? resultaat.tijdstip.iso : resultaat.fout;

        if (gekregen !== verwacht) afwijkingen.push(`${datum} ${tijd}: ${gekregen}, verwacht ${verwacht}`);
        if (resultaat.ok && Date.parse(resultaat.tijdstip.iso) !== resultaat.tijdstip.epochMs) {
          afwijkingen.push(`${datum} ${tijd}: epochMs past niet bij ${resultaat.tijdstip.iso}`);
        }
        aantal += 1;
      }
    }

    expect(aantal).toBe(1096 * tijden.length);
    expect(laatsteZondag(2026, 3)).toBe("2026-03-29");
    expect(laatsteZondag(2026, 10)).toBe("2026-10-25");
    expect(afwijkingen).toEqual([]);
  });
});

describe("randgevallen: datums rond een schrikkeldag", () => {
  it("gaat in 2028 van 28 naar 29 februari en dan naar 1 maart", () => {
    expect(volgendeDag("2028-02-28")).toBe("2028-02-29");
    expect(volgendeDag("2028-02-29")).toBe("2028-03-01");
  });

  it("telt 29 dagen in februari 2028 en 28 in februari 2027", () => {
    expect(dagenTussen("2028-02-01", "2028-02-29")).toHaveLength(29);
    expect(dagenTussen("2027-02-01", "2027-02-28")).toHaveLength(28);
  });

  it("slaat geen dag over en telt er geen dubbel rond de nachten waarin het uur verzet wordt", () => {
    expect(dagenTussen("2026-03-27", "2026-03-31")).toEqual([
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
      "2026-03-31",
    ]);
    expect(dagenTussen("2026-10-23", "2026-10-27")).toEqual([
      "2026-10-23",
      "2026-10-24",
      "2026-10-25",
      "2026-10-26",
      "2026-10-27",
    ]);
  });

  it("kent 29 februari in 2000 en niet in 2100", () => {
    expect(isGeldigeDatum("2000-02-29")).toBe(true);
    expect(isGeldigeDatum("2100-02-29")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Meerdere problemen tegelijk
// ---------------------------------------------------------------------------

describe("randgevallen: meerdere problemen op één dag of in één week", () => {
  it("houdt een dubbele dag naast een overlap uit elkaar", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-17" },
      dagen: [
        dag("2026-12-14", "N"),
        dag("2026-12-15", "D"),
        dag("2026-12-16", "D"),
        dag("2026-12-16", "D"),
        dag("2026-12-17", "D"),
      ],
    };
    const plan = planRooster(invoer, metLangeNacht);

    expect(plan.dagen).toHaveLength(4);
    expect(redenen(rijVan(plan, "2026-12-14"))).toEqual(["overlap"]);
    expect(redenen(rijVan(plan, "2026-12-15"))).toEqual(["overlap"]);
    expect(redenen(rijVan(plan, "2026-12-16"))).toContain("dubbele_dag");
    expect(rijVan(plan, "2026-12-16")).not.toHaveProperty("voorstel");
    expect(rijVan(plan, "2026-12-17")).toMatchObject({
      status: "shift",
      begin: "2026-12-17T08:00:00+01:00",
      einde: "2026-12-17T18:00:00+01:00",
    });
    expect(problemenIn(invoer, plan, metLangeNacht)).toEqual([]);
  });

  it("maakt van een dubbele dag na een nachtshift één onzekere rij, ook als elke lezing zou botsen", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-15" },
      dagen: [dag("2026-12-14", "N"), dag("2026-12-15", "D"), dag("2026-12-15", "D")],
    };
    const plan = planRooster(invoer, metLangeNacht);

    expect(plan.dagen).toHaveLength(2);
    expect(redenen(rijVan(plan, "2026-12-15"))).toContain("dubbele_dag");
    expect(rijVan(plan, "2026-12-15")).not.toHaveProperty("voorstel");
    expect(plan.volledig).toBe(false);
  });

  it("houdt drie lezingen voor één dag in één rij, ook met een lege cel erbij", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-14" },
        dagen: [dag("2026-12-14", "V"), dag("2026-12-14", null), dag("2026-12-14", "X")],
      },
      demo,
    );
    const enige = rijVan(plan, "2026-12-14");

    expect(plan.dagen).toHaveLength(1);
    expect(redenen(enige)).toContain("dubbele_dag");
    expect(enige.status === "onzeker" && enige.invoer).toHaveLength(3);
    expect(enige.status === "onzeker" && enige.invoer).toEqual(
      expect.arrayContaining([
        { datum: "2026-12-14", code: "V" },
        { datum: "2026-12-14", code: null },
        { datum: "2026-12-14", code: "X" },
      ]),
    );
  });

  it("maakt van een datum buiten de periode die twee keer voorkomt één onzekere rij met beide lezingen", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-15" },
      dagen: [
        dag("2026-12-14", "V"),
        dag("2026-12-15", "L"),
        dag("2026-12-21", "V"),
        dag("2026-12-21", "L"),
      ],
    };
    const plan = planRooster(invoer, demo);
    const buiten = rijVan(plan, "2026-12-21");

    expect(plan.dagen).toHaveLength(3);
    expect(redenen(buiten)).toContain("buiten_periode");
    expect(buiten).not.toHaveProperty("voorstel");
    expect(buiten.status === "onzeker" && buiten.invoer).toEqual(
      expect.arrayContaining([
        { datum: "2026-12-21", code: "V" },
        { datum: "2026-12-21", code: "L" },
      ]),
    );
    expect(rijVan(plan, "2026-12-14").status).toBe("shift");
    expect(rijVan(plan, "2026-12-15").status).toBe("shift");
    expect(plan.volledig).toBe(false);
  });

  it("laat een bevestiging een datum buiten de periode niet goedmaken", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-14" },
        dagen: [dag("2026-12-14", "V"), dag("2026-12-21", "V", { bevestigd: true })],
      },
      demo,
    );

    expect(redenen(rijVan(plan, "2026-12-21"))).toEqual(["buiten_periode"]);
  });

  it("heft met een bevestiging de twijfel op, maar niet de onbekende code op dezelfde dag", () => {
    const plan = planRooster(eenDag("2026-12-14", "Q", { zeker: false, bevestigd: true }), demo);

    expect(redenen(plan.dagen[0])).toEqual(["onbekende_code"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("plant een lege cel waar het model ook aan twijfelt niet, en geeft geen voorstel", () => {
    const plan = planRooster(eenDag("2026-12-14", null, { zeker: false }), demo);

    expect(redenen(plan.dagen[0])).toContain("lege_cel");
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("laat een bevestiging een lege cel niet goedmaken", () => {
    const plan = planRooster(eenDag("2026-12-14", null, { zeker: false, bevestigd: true }), demo);

    expect(redenen(plan.dagen[0])).toEqual(["lege_cel"]);
  });

  it("laat een bevestiging een wekker voor het einde van de vorige shift niet goedmaken", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [
          dag("2026-12-16", "N", { zeker: false, bevestigd: true }),
          dag("2026-12-17", "V", { zeker: false, bevestigd: true }),
        ],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it("neemt het voorstel weg als de twijfelachtige vroege shift botst met de nachtshift ervoor", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", "N"), dag("2026-12-17", "V", { zeker: false })],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect([...redenen(plan.dagen[1])].sort()).toEqual([
      "twijfel_bij_lezen",
      "wekker_voor_einde_vorige_shift",
    ]);
    expect(plan.dagen[1]).not.toHaveProperty("voorstel");
  });

  it("geeft elke ongeldige datum een eigen onzekere rij, ook als dezelfde twee keer voorkomt", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-14" },
      dagen: [
        dag("2026-02-30", "V"),
        dag("2026-12-14", "V"),
        dag("2026-02-30", "L"),
        dag("14/12/2026", "V"),
        dag("", "X"),
      ],
    };
    const plan = planRooster(invoer, demo);
    const zonderDatum = plan.dagen.filter((rij) => rij.datum === null);

    expect(rijVan(plan, "2026-12-14").status).toBe("shift");
    expect(zonderDatum.every((rij) => redenen(rij).join() === "ongeldige_datum")).toBe(true);
    expect(zonderDatum.flatMap((rij) => (rij.status === "onzeker" ? rij.invoer : []))).toEqual(
      expect.arrayContaining([
        { datum: "2026-02-30", code: "V" },
        { datum: "2026-02-30", code: "L" },
        { datum: "14/12/2026", code: "V" },
        { datum: "", code: "X" },
      ]),
    );
    expect(plan.volledig).toBe(false);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("verwerkt een week met elk probleem tegelijk en laat de ene goede dag met rust", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-13", tot: "2026-12-20" },
      dagen: [
        dag("2026-12-25", "V"),
        dag("2026-12-20", "V"),
        dag("2026-12-13", "V"),
        dag("2026-12-14", "V", { zeker: false }),
        dag("2026-12-15", "Q", { zeker: false }),
        // 16 december ontbreekt
        dag("2026-12-17", "N"),
        dag("2026-12-17", "L"),
        dag("2026-12-18", null),
        dag("2026-12-19", "N"),
        dag("2026-13-01", "V"),
        dag("2026-12-25", "V"),
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((rij) => rij.datum)).toEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-25",
      null,
    ]);
    expect(rijVan(plan, "2026-12-13")).toEqual({
      status: "shift",
      datum: "2026-12-13",
      code: "V",
      type: "vroeg",
      naam: "Vroege shift",
      begin: "2026-12-13T07:00:00+01:00",
      einde: "2026-12-13T15:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-13T05:10:00+01:00" },
    });
    expect(redenen(rijVan(plan, "2026-12-14"))).toEqual(["twijfel_bij_lezen"]);
    expect(rijVan(plan, "2026-12-14")).toMatchObject({
      voorstel: {
        status: "shift",
        begin: "2026-12-14T07:00:00+01:00",
        wekker: { soort: "wekker", tijdstip: "2026-12-14T05:10:00+01:00" },
      },
    });
    expect(redenen(rijVan(plan, "2026-12-15"))).toContain("onbekende_code");
    expect(redenen(rijVan(plan, "2026-12-16"))).toEqual(["ontbreekt"]);
    expect(redenen(rijVan(plan, "2026-12-17"))).toContain("dubbele_dag");
    expect(redenen(rijVan(plan, "2026-12-18"))).toEqual(["lege_cel"]);
    expect(redenen(rijVan(plan, "2026-12-19"))).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(rijVan(plan, "2026-12-20"))).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(rijVan(plan, "2026-12-25"))).toContain("buiten_periode");
    expect(redenen(plan.dagen[9])).toEqual(["ongeldige_datum"]);
    expect(plan.dagen.filter((rij) => rij.status !== "onzeker")).toHaveLength(1);
    expect(plan.dagen.filter((rij) => "voorstel" in rij)).toHaveLength(1);
    expect(plan.volledig).toBe(false);
    expect(plan.meldingen).toEqual([]);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Vreemde celinhoud
// ---------------------------------------------------------------------------

describe("randgevallen: vreemde inhoud in een cel", () => {
  it.each([
    ["een punt achter de code", "v."],
    ["twee codes met een schuine streep", "V/L"],
    ["twee codes met een spatie", "V L"],
    ["twee codes met een plusteken", "V+L"],
    ["twee codes met een regeleinde ertussen", "V\nL"],
    ["een dubbele letter", "VV"],
    ["een cijfer", "7"],
    ["een nul", "0"],
    ["een uur", "07:00"],
    ["uren in plaats van een code", "07:00-15:00"],
    ["een code met uren erachter", "V 07:00-15:00"],
    ["een streepje", "-"],
    ["een vraagteken", "?"],
    ["een emoji", "\u{1F319}"],
    ["een code met een emoji", "V\u{1F319}"],
    ["de naam van het shifttype", "vroeg"],
    ["de naam van de shift", "Vroege shift"],
    ["het woord vrij", "vrij"],
    ["een Cyrillische letter die op X lijkt", "Х"],
    ["een Griekse letter die op N lijkt", "Ν"],
    ["de eigenschap constructor", "constructor"],
    ["de eigenschap __proto__", "__proto__"],
    ["de eigenschap toString", "toString"],
    ["de eigenschap hasOwnProperty", "hasOwnProperty"],
    ["de eigenschap valueOf", "valueOf"],
    ["de eigenschap prototype", "prototype"],
    ["de tekst null", "null"],
    ["de tekst undefined", "undefined"],
    ["heel lange tekst", "lorem ipsum ".repeat(5_000)],
    ["tienduizend keer de code", "V".repeat(10_000)],
  ])("maakt van %s een onzekere dag zonder voorstel, zonder iets te gokken", (_naam, code) => {
    const invoer = eenDag("2026-12-14", code);
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toHaveLength(1);
    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      datum: "2026-12-14",
      invoer: [{ datum: "2026-12-14", code }],
    });
    expect(redenen(plan.dagen[0])).toEqual(["onbekende_code"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
    expect(plan.volledig).toBe(false);
    expect(tijdstippenIn(plan)).toEqual([]);
  });

  it.each([
    ["tabs", "\tV\t"],
    ["regeleinden", "\nV\r\n"],
    ["tabs, spaties en regeleinden door elkaar", " \t v \r\n"],
  ])("snijdt %s rond de code weg", (_naam, code) => {
    const plan = planRooster(eenDag("2026-12-14", code), demo);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      code: "V",
      begin: "2026-12-14T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-12-14T05:10:00+01:00" },
    });
  });

  it.each([
    ["een tab", "\t"],
    ["een regeleinde", "\n"],
    ["tabs, spaties en regeleinden", " \t \r\n "],
  ])("leest een cel met alleen %s als een lege cel", (_naam, code) => {
    const plan = planRooster(eenDag("2026-12-14", code), demo);

    expect(redenen(plan.dagen[0])).toEqual(["lege_cel"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("plant niets voor een cel met alleen harde spaties", () => {
    const plan = planRooster(eenDag("2026-12-14", "  "), demo);

    expect(plan.dagen[0]?.status).toBe("onzeker");
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
    expect(plan.volledig).toBe(false);
  });

  it("leest de code voor vrij ook in kleine letters met witruimte errond", () => {
    const plan = planRooster(eenDag("2026-12-14", "\tx "), demo);

    expect(plan.dagen[0]).toEqual({ status: "vrij", datum: "2026-12-14", code: "X" });
  });

  it("geeft bij twijfel over een vreemde cel nooit een voorstel", () => {
    const plan = planRooster(eenDag("2026-12-14", "V/L", { zeker: false }), demo);

    expect(redenen(plan.dagen[0])).toContain("onbekende_code");
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("vindt een code uit de config die zelf vreemde tekens bevat", () => {
    const config = leesConfig({
      tijdzone: "Europe/Brussels",
      agenda: "Werk",
      avondrun: "20:00",
      shifttypes: {
        vroeg: { naam: "Vroege shift", wekker: "05:10" },
        laat: { naam: "Late shift", wekker: "09:00" },
      },
      codes: {
        "V/L": { type: "vroeg", begin: "07:00", einde: "15:00" },
        "7-15": { type: "vroeg", begin: "07:00", einde: "15:00" },
        "Vr.": { type: "vroeg", begin: "06:00", einde: "14:00" },
        constructor: { type: "laat", begin: "13:00", einde: "21:00" },
        "\u{1F319}": { type: "vrij" },
      },
    });
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-18" },
        dagen: [
          dag("2026-12-14", " v/l "),
          dag("2026-12-15", "7-15"),
          dag("2026-12-16", "vr."),
          dag("2026-12-17", "Constructor"),
          dag("2026-12-18", "\u{1F319}"),
        ],
      },
      config,
    );

    expect(plan.dagen.map((rij) => rij.status)).toEqual(["shift", "shift", "shift", "shift", "vrij"]);
    expect(rijVan(plan, "2026-12-16")).toMatchObject({
      begin: "2026-12-16T06:00:00+01:00",
      einde: "2026-12-16T14:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-12-16T05:10:00+01:00" },
    });
    expect(rijVan(plan, "2026-12-17")).toMatchObject({
      type: "laat",
      begin: "2026-12-17T13:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-12-17T09:00:00+01:00" },
    });
  });
});

// ---------------------------------------------------------------------------
// Vreemde configs
// ---------------------------------------------------------------------------

describe("randgevallen: leesConfig met vreemde codes en shifttypes", () => {
  it.each([
    ["een spatie ervoor", " V"],
    ["een spatie erachter", "V "],
    ["een tab ervoor en een kleine letter", "\tv"],
  ])("weigert twee codes die na bijsnijden gelijk zijn (%s)", (_naam, tweede) => {
    const ruw = geldigeConfig();
    ruw["codes"] = {
      V: { type: "vroeg", begin: "07:00", einde: "15:00" },
      [tweede]: { type: "vroeg", begin: "06:00", einde: "14:00" },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/V.*twee keer/);
  });

  it("snijdt een code in de config bij, zodat de cel hem terugvindt", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { " v ": { type: "vroeg", begin: "07:00", einde: "15:00" } };
    const config = leesConfig(ruw);

    expect(Object.keys(config.codes)).toEqual(["V"]);
    expect(planRooster(eenDag("2026-12-14", "V"), config).dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-12-14T07:00:00+01:00",
    });
  });

  it("weigert een wekker na de avondrun, ook voor een shifttype zonder codes", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "05:10" },
      nacht: { naam: "Nachtshift", wekker: null },
      reserve: { naam: "Reserveshift", wekker: "21:00" },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/reserve.*21:00.*avondrun/);
  });

  it("weigert een wekker die voor de ene code van het shifttype klopt en voor de andere niet", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = {
      V: { type: "vroeg", begin: "07:00", einde: "15:00" },
      VV: { type: "vroeg", begin: "05:00", einde: "13:00" },
      N: { type: "nacht", begin: "21:00", einde: "07:00" },
    };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/05:10.*VV.*05:00/);
    expect(fouten).not.toMatch(/05:10.*code V \(07:00\)/);
  });

  it.each(["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"])(
    "weigert een code met het shifttype %s als dat shifttype niet in de config staat",
    (type) => {
      const ruw = geldigeConfig();
      ruw["codes"] = { V: { type, begin: "07:00", einde: "15:00" } };

      expect(() => leesConfig(ruw)).toThrow(ConfigFout);
    },
  );

  /** Een config als JSON-tekst, zodat ook "__proto__" een gewone sleutel is, net als in een bestand. */
  function configMetShifttype(naamVanType: string, wekker: string): unknown {
    return JSON.parse(`{
      "tijdzone": "Europe/Brussels",
      "agenda": "Werk",
      "avondrun": "20:00",
      "shifttypes": { ${JSON.stringify(naamVanType)}: { "naam": "Proefshift", "wekker": ${JSON.stringify(wekker)} } },
      "codes": { "P": { "type": ${JSON.stringify(naamVanType)}, "begin": "07:00", "einde": "15:00" } }
    }`);
  }

  it.each(["gewoon", "constructor", "toString", "hasOwnProperty", "__proto__"])(
    "plant een shift van een shifttype dat %s heet met zijn eigen naam en wekker",
    (type) => {
      const config = leesConfig(configMetShifttype(type, "05:10"));
      const plan = planRooster(eenDag("2026-12-14", "P"), config);

      expect(plan.dagen[0]).toMatchObject({
        status: "shift",
        type,
        naam: "Proefshift",
        begin: "2026-12-14T07:00:00+01:00",
        wekker: { soort: "wekker", tijdstip: "2026-12-14T05:10:00+01:00" },
      });
    },
  );

  it.each(["gewoon", "constructor", "toString", "hasOwnProperty", "__proto__"])(
    "weigert een wekker na het begin van de shift, ook als het shifttype %s heet",
    (type) => {
      expect(() => leesConfig(configMetShifttype(type, "08:00"))).toThrow(ConfigFout);
    },
  );

  it.each(["gewoon", "constructor", "toString", "hasOwnProperty", "__proto__"])(
    "weigert een wekker na de avondrun, ook als het shifttype %s heet",
    (type) => {
      expect(() => leesConfig(configMetShifttype(type, "21:30"))).toThrow(ConfigFout);
    },
  );
});

describe("randgevallen: leesConfig met shiften rond middernacht", () => {
  const rondMiddernacht = leesConfig({
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      kort: { naam: "Korte shift", wekker: null },
      lang: { naam: "Lange shift", wekker: null },
      nachtvroeg: { naam: "Vroege nachtshift", wekker: "00:10" },
    },
    codes: {
      K: { type: "kort", begin: "23:59", einde: "00:00" },
      M: { type: "kort", begin: "00:00", einde: "00:01" },
      E: { type: "lang", begin: "00:01", einde: "00:00" },
      Z: { type: "nachtvroeg", begin: "00:30", einde: "08:30" },
    },
  });

  it("laat een shift van 23:59 tot 00:00 één minuut duren en de volgende dag eindigen", () => {
    const plan = planRooster(eenDag("2026-12-31", "K"), rondMiddernacht);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-12-31T23:59:00+01:00",
      einde: "2027-01-01T00:00:00+01:00",
      duurMinuten: 1,
    });
  });

  it("laat een shift van 00:00 tot 00:01 één minuut duren op dezelfde dag", () => {
    const plan = planRooster(eenDag("2027-01-01", "M"), rondMiddernacht);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2027-01-01T00:00:00+01:00",
      einde: "2027-01-01T00:01:00+01:00",
      duurMinuten: 1,
    });
  });

  it("laat een shift van 00:01 tot 00:00 de volgende dag eindigen, 23 uur en 59 minuten later", () => {
    const plan = planRooster(eenDag("2026-12-14", "E"), rondMiddernacht);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-12-14T00:01:00+01:00",
      einde: "2026-12-15T00:00:00+01:00",
      duurMinuten: 1439,
    });
  });

  it("ziet geen overlap als een shift om middernacht begint op het moment dat de vorige eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-31", tot: "2027-01-01" },
        dagen: [dag("2026-12-31", "K"), dag("2027-01-01", "M")],
      },
      rondMiddernacht,
    );

    expect(plan.dagen.map((rij) => rij.status)).toEqual(["shift", "shift"]);
  });

  it("ziet een overlap van één minuut over middernacht", () => {
    const config = leesConfig({
      tijdzone: "Europe/Brussels",
      agenda: "Werk",
      avondrun: "20:00",
      shifttypes: { kort: { naam: "Korte shift", wekker: null } },
      codes: {
        A: { type: "kort", begin: "23:00", einde: "00:01" },
        M: { type: "kort", begin: "00:00", einde: "01:00" },
      },
    });
    const plan = planRooster(
      {
        periode: { van: "2026-12-31", tot: "2027-01-01" },
        dagen: [dag("2026-12-31", "A"), dag("2027-01-01", "M")],
      },
      config,
    );

    expect(redenen(plan.dagen[0])).toEqual(["overlap"]);
    expect(redenen(plan.dagen[1])).toEqual(["overlap"]);
  });

  it("weigert elke wekker voor een shift die om 00:00 begint, want vroeger op de dag bestaat niet", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = { middernacht: { naam: "Middernachtshift", wekker: "00:00" } };
    ruw["codes"] = { M: { type: "middernacht", begin: "00:00", einde: "08:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/middernacht.*00:00.*M/);
  });

  it("weigert voor een shift kort na middernacht een wekker op de avond ervoor (buiten V1)", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = { nachtvroeg: { naam: "Vroege nachtshift", wekker: "23:30" } };
    ruw["codes"] = { Z: { type: "nachtvroeg", begin: "00:30", einde: "08:30" } };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/nachtvroeg.*23:30.*avondrun/);
    expect(fouten).toMatch(/nachtvroeg.*23:30.*Z.*00:30/);
  });

  it("zet de wekker voor een shift kort na middernacht op de datum van het begin, niet op de avond ervoor", () => {
    const plan = planRooster(eenDag("2026-12-15", "Z"), rondMiddernacht);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-12-15T00:30:00+01:00",
      einde: "2026-12-15T08:30:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-12-15T00:10:00+01:00" },
    });
  });
});

describe("randgevallen: leesConfig met waarden van het verkeerde type", () => {
  it.each([
    ["undefined", undefined],
    ["een getal", 42],
    ["true", true],
  ])("weigert %s als config", (_naam, ruw) => {
    expect(() => leesConfig(ruw)).toThrow(ConfigFout);
  });

  it.each([
    ["null", null],
    ["een getal", 1],
    ["kleine letters", "europe/brussels"],
    ["een spatie erachter", "Europe/Brussels "],
    ["een lijst", ["Europe/Brussels"]],
  ])("weigert %s als tijdzone", (_naam, tijdzone) => {
    const ruw = geldigeConfig();
    ruw["tijdzone"] = tijdzone;

    expect(foutenVan(ruw).join("\n")).toMatch(/tijdzone/);
  });

  it.each([
    ["een lijst", []],
    ["een tekst", "V"],
    ["null", null],
    ["een getal", 7],
  ])("weigert %s als codes", (_naam, codes) => {
    const ruw = geldigeConfig();
    ruw["codes"] = codes;

    expect(foutenVan(ruw).join("\n")).toMatch(/codes/);
  });

  it.each([
    ["een lijst", []],
    ["een tekst", "vroeg"],
    ["null", null],
  ])("weigert %s als shifttypes", (_naam, shifttypes) => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = shifttypes;

    expect(foutenVan(ruw).join("\n")).toMatch(/shifttypes/);
  });

  it.each([
    ["een tekst", "05:10"],
    ["null", null],
    ["een lijst", []],
    ["een getal", 510],
  ])("weigert %s als shifttype", (_naam, vroeg) => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = { vroeg, nacht: { naam: "Nachtshift", wekker: null } };

    expect(foutenVan(ruw).join("\n")).toMatch(/vroeg/);
  });

  it.each([
    ["een getal", 510],
    ["false", false],
    ["een lege tekst", ""],
    ["een uur zonder voorloopnul", "5:10"],
    ["een uur met seconden", "05:10:00"],
    ["een uur met een spatie ervoor", " 05:10"],
    ["24:00", "24:00"],
    ["een lijst", ["05:10"]],
    ["een object", { uur: 5, minuut: 10 }],
  ])("weigert %s als wekkertijd", (_naam, wekker) => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker },
      nacht: { naam: "Nachtshift", wekker: null },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/vroeg.*wekker/);
  });

  it.each([
    ["null", null],
    ["een tekst", "vroeg"],
    ["een lijst", []],
    ["een getal", 7],
  ])("weigert %s als instelling van een code", (_naam, instelling) => {
    const ruw = geldigeConfig();
    ruw["codes"] = { V: instelling };

    expect(foutenVan(ruw).join("\n")).toMatch(/V/);
  });

  it.each([
    ["een getal", 5],
    ["null", null],
    ["een lijst", ["vroeg"]],
    ["een ontbrekend veld", undefined],
    ["een hoofdletter", "Vroeg"],
    ["Vrij met een hoofdletter", "Vrij"],
  ])("weigert %s als shifttype van een code", (_naam, type) => {
    const ruw = geldigeConfig();
    ruw["codes"] = { V: { type, begin: "07:00", einde: "15:00" } };

    expect(() => leesConfig(ruw)).toThrow(ConfigFout);
  });

  it.each([
    ["een getal", 700],
    ["null", null],
    ["24:00", "24:00"],
    ["een uur met een spatie erachter", "07:00 "],
    ["een uur zonder voorloopnul", "7:00"],
    ["een uur met seconden", "07:00:00"],
    ["een uur met een punt", "07.00"],
    ["een lijst", ["07:00"]],
  ])("weigert %s als begin en als einde van een shift", (_naam, tijd) => {
    const alsBegin = geldigeConfig();
    alsBegin["codes"] = { V: { type: "vroeg", begin: tijd, einde: "15:00" } };
    const alsEinde = geldigeConfig();
    alsEinde["codes"] = { N: { type: "nacht", begin: "21:00", einde: tijd } };

    expect(foutenVan(alsBegin).join("\n")).toMatch(/V.*begin/);
    expect(foutenVan(alsEinde).join("\n")).toMatch(/N.*einde/);
  });
});

describe("randgevallen: leesConfig meldt alle fouten in één keer", () => {
  it("meldt fouten in de tijdzone, de avondrun, een shifttype en meerdere codes samen", () => {
    const fouten = foutenVan({
      tijdzone: "UTC",
      agenda: "Werk",
      avondrun: "8 uur",
      shifttypes: {
        vroeg: { naam: "Vroege shift", wekker: "vijf uur" },
        laat: { naam: "Late shift", wekker: "14:00" },
        nacht: { naam: "Nachtshift", wekker: null },
      },
      codes: {
        V: { type: "vroeg", begin: "07:00", einde: "15:00" },
        L: { type: "laat", begin: "13:00", einde: "21:00" },
        N: { type: "nacht", begin: "21:00", einde: "21:00" },
        n: { type: "nacht", begin: "21:00", einde: "07:00" },
        Q: { type: "onbekend", begin: "07:00", einde: "15:00" },
        R: { type: "nacht", begin: "negen", einde: "25:00" },
      },
    }).join("\n");

    expect(fouten).toMatch(/tijdzone/);
    expect(fouten).toMatch(/avondrun/);
    expect(fouten).toMatch(/vroeg.*wekker/);
    expect(fouten).toMatch(/laat.*14:00.*L.*13:00/);
    expect(fouten).toMatch(/N.*gelijk/);
    expect(fouten).toMatch(/N.*twee keer/);
    expect(fouten).toMatch(/Q.*onbekend/);
    expect(fouten).toMatch(/R.*begin/);
    expect(fouten).toMatch(/R.*einde/);
  });

  it("meldt een wekker na het begin van de shift ook als hetzelfde shifttype geen naam heeft", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { wekker: "08:00" },
      nacht: { naam: "Nachtshift", wekker: null },
    };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/vroeg.*naam/);
    expect(fouten).toMatch(/08:00.*V.*07:00/);
  });
});

// ---------------------------------------------------------------------------
// Shiften na elkaar
// ---------------------------------------------------------------------------

describe("randgevallen: drie of meer shiften na elkaar", () => {
  const ketting = leesConfig({
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      nacht: { naam: "Nachtshift", wekker: null },
      avond: { naam: "Avondshift", wekker: "06:00" },
      bakker: { naam: "Bakkersshift", wekker: null },
      dag: { naam: "Dagshift", wekker: null },
      vroegbakker: { naam: "Vroege bakkersshift", wekker: "01:30" },
      lang: { naam: "Lange shift", wekker: null },
    },
    codes: {
      N: { type: "nacht", begin: "21:00", einde: "07:00" },
      A: { type: "avond", begin: "18:00", einde: "02:00" },
      B: { type: "bakker", begin: "01:00", einde: "09:00" },
      D: { type: "dag", begin: "09:00", einde: "17:00" },
      E: { type: "vroegbakker", begin: "03:00", einde: "11:00" },
      P: { type: "lang", begin: "18:00", einde: "10:00" },
      Q: { type: "lang", begin: "08:00", einde: "02:00" },
    },
  });

  it("geeft de middelste shift beide redenen als zijn wekker en zijn einde botsen met de buren", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-17" },
      dagen: [
        dag("2026-12-14", "N"),
        dag("2026-12-15", "A"),
        dag("2026-12-16", "B"),
        dag("2026-12-17", "D"),
      ],
    };
    const plan = planRooster(invoer, ketting);

    expect(redenen(rijVan(plan, "2026-12-14"))).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect([...redenen(rijVan(plan, "2026-12-15"))].sort()).toEqual([
      "overlap",
      "wekker_voor_einde_vorige_shift",
    ]);
    expect(redenen(rijVan(plan, "2026-12-16"))).toEqual(["overlap"]);
    expect(rijVan(plan, "2026-12-17")).toMatchObject({
      status: "shift",
      begin: "2026-12-17T09:00:00+01:00",
      einde: "2026-12-17T17:00:00+01:00",
    });
    expect(plan.dagen.filter((rij) => "voorstel" in rij)).toEqual([]);
    expect(problemenIn(invoer, plan, ketting)).toEqual([]);
  });

  it("maakt drie dagen onzeker als de middelste shift met beide buren overlapt", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-17" },
      dagen: [
        dag("2026-12-14", "P"),
        dag("2026-12-15", "Q"),
        dag("2026-12-16", "B"),
        dag("2026-12-17", "D"),
      ],
    };
    const plan = planRooster(invoer, ketting);

    expect(new Set(redenen(rijVan(plan, "2026-12-14")))).toEqual(new Set(["overlap"]));
    expect(new Set(redenen(rijVan(plan, "2026-12-15")))).toEqual(new Set(["overlap"]));
    expect(new Set(redenen(rijVan(plan, "2026-12-16")))).toEqual(new Set(["overlap"]));
    expect(rijVan(plan, "2026-12-17").status).toBe("shift");
    expect(plan.dagen).toHaveLength(4);
  });

  it("laat een twijfelachtige middelste shift die met beide buren botst zonder voorstel", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-16" },
        dagen: [
          dag("2026-12-14", "P"),
          dag("2026-12-15", "Q", { zeker: false }),
          dag("2026-12-16", "B"),
        ],
      },
      ketting,
    );

    expect(plan.dagen.map((rij) => rij.status)).toEqual(["onzeker", "onzeker", "onzeker"]);
    expect(redenen(rijVan(plan, "2026-12-15"))).toContain("twijfel_bij_lezen");
    expect(redenen(rijVan(plan, "2026-12-15"))).toContain("overlap");
    expect(rijVan(plan, "2026-12-15")).not.toHaveProperty("voorstel");
  });

  it("ziet een wekker om 01:30 die afgaat voor de avondshift van de dag ervoor om 02:00 eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-15" },
        dagen: [dag("2026-12-14", "A"), dag("2026-12-15", "E")],
      },
      ketting,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it("plant vijf nachtshiften na elkaar zonder botsing", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-18" },
      dagen: eigenPeriode("2026-12-14", "2026-12-18").map((datum) => dag(datum, "N")),
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((rij) => rij.status)).toEqual(["shift", "shift", "shift", "shift", "shift"]);
    expect(rijVan(plan, "2026-12-18")).toMatchObject({
      begin: "2026-12-18T21:00:00+01:00",
      einde: "2026-12-19T07:00:00+01:00",
    });
    expect(plan.meldingen).toHaveLength(5);
  });
});

describe("randgevallen: een nachtshift aan de rand van wat de kern weet", () => {
  it("plant een nachtshift op de laatste dag van de periode tot de dag erna, zonder extra rij", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-16" },
      dagen: [dag("2026-12-14", "V"), dag("2026-12-15", "L"), dag("2026-12-16", "N")],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toHaveLength(3);
    expect(plan.dagen[2]).toMatchObject({
      status: "shift",
      datum: "2026-12-16",
      begin: "2026-12-16T21:00:00+01:00",
      einde: "2026-12-17T07:00:00+01:00",
      duurMinuten: 600,
    });
    expect(plan.volledig).toBe(true);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("plant een nachtshift op de laatste dag van een periode die op de laatste dag van de maand eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-11-29", tot: "2026-11-30" },
        dagen: [dag("2026-11-29", "X"), dag("2026-11-30", "N")],
      },
      demo,
    );

    expect(plan.dagen).toHaveLength(2);
    expect(plan.dagen[1]).toMatchObject({
      begin: "2026-11-30T21:00:00+01:00",
      einde: "2026-12-01T07:00:00+01:00",
    });
  });

  it("maakt van de dag na een nachtshift geen vrije dag als die dag in de invoer ontbreekt", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-16" },
      dagen: [dag("2026-12-14", "N"), dag("2026-12-16", "V")],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen).toHaveLength(3);
    expect(rijVan(plan, "2026-12-14")).toMatchObject({
      status: "shift",
      begin: "2026-12-14T21:00:00+01:00",
      einde: "2026-12-15T07:00:00+01:00",
    });
    expect(rijVan(plan, "2026-12-15")).toMatchObject({ status: "onzeker", invoer: [] });
    expect(redenen(rijVan(plan, "2026-12-15"))).toEqual(["ontbreekt"]);
    expect(rijVan(plan, "2026-12-16")).toMatchObject({
      status: "shift",
      begin: "2026-12-16T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-12-16T05:10:00+01:00" },
    });
    expect(plan.volledig).toBe(false);
    expect(problemenIn(invoer, plan, demo)).toEqual([]);
  });

  it("maakt van de laatste dag geen vrije dag als hij ontbreekt na een nachtshift", () => {
    const plan = planRooster(
      { periode: { van: "2026-12-14", tot: "2026-12-15" }, dagen: [dag("2026-12-14", "N")] },
      demo,
    );

    expect(plan.dagen).toHaveLength(2);
    expect(redenen(rijVan(plan, "2026-12-15"))).toEqual(["ontbreekt"]);
  });
});

// ---------------------------------------------------------------------------
// Bevestigen
// ---------------------------------------------------------------------------

describe("randgevallen: het voorstel is het plan dat na bevestiging geldt", () => {
  const datums = ["2026-12-14", "2026-03-29", "2026-10-25", "2028-02-29", "2026-12-31"];
  const gevallen = datums.flatMap((datum) => ["V", "L", "N", "D", "X"].map((code) => [datum, code] as const));

  it.each(gevallen)("geeft op %s voor code %s hetzelfde als voorstel en na bevestiging", (datum, code) => {
    const metTwijfel = planRooster(eenDag(datum, code, { zeker: false }), demo).dagen[0];
    const bevestigd = planRooster(eenDag(datum, code, { zeker: false, bevestigd: true }), demo).dagen[0];

    expect(redenen(metTwijfel)).toEqual(["twijfel_bij_lezen"]);
    expect(bevestigd?.status).not.toBe("onzeker");
    expect(metTwijfel?.status === "onzeker" && metTwijfel.voorstel).toEqual(bevestigd);
  });

  it("houdt 'bevestigd: false' voor wat het is: de twijfel blijft", () => {
    const plan = planRooster(eenDag("2026-12-14", "V", { zeker: false, bevestigd: false }), demo);

    expect(redenen(plan.dagen[0])).toEqual(["twijfel_bij_lezen"]);
    expect(plan.volledig).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// De periode en de vorm van de invoer
// ---------------------------------------------------------------------------

describe("randgevallen: een ongeldige periode weigert de hele invoer", () => {
  it.each([
    ["een begin met een uur erbij", { van: "2026-12-14T00:00:00+01:00", tot: "2026-12-20" }],
    ["een einde in een ander formaat", { van: "2026-12-14", tot: "20/12/2026" }],
    ["een einde dat niet bestaat", { van: "2026-04-28", tot: "2026-04-31" }],
    ["een begin op 29 februari in een gewoon jaar", { van: "2026-02-29", tot: "2026-03-02" }],
    ["getallen in plaats van tekst", { van: 20261214, tot: 20261220 }],
    ["een leeg begin", { van: "", tot: "2026-12-20" }],
    ["een ontbrekend einde", { van: "2026-12-14" }],
    ["null", null],
    ["een lijst", ["2026-12-14", "2026-12-20"]],
    ["een periode van 32 dagen over de jaargrens", { van: "2026-12-15", tot: "2027-01-15" }],
    ["een periode van een jaar", { van: "2026-01-01", tot: "2026-12-31" }],
    ["een periode die een dag terug loopt over de jaargrens", { van: "2027-01-01", tot: "2026-12-31" }],
  ])("weigert %s", (_naam, periode) => {
    const invoer = { periode, dagen: [] } as unknown as RoosterInvoer;

    expect(() => planRooster(invoer, demo)).toThrow(InvoerFout);
  });

  it("weigert een ongeldige periode ook als alle dagen in orde zijn", () => {
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-20", tot: "2026-12-14" },
      dagen: [dag("2026-12-14", "V"), dag("2026-12-15", "L")],
    };

    expect(() => planRooster(invoer, demo)).toThrow(InvoerFout);
  });
});

// ---------------------------------------------------------------------------
// Eén rij per dag en elk tijdstip met datum en offset, in elk geval
// ---------------------------------------------------------------------------

describe("randgevallen: de controle van een plan zelf", () => {
  const invoer = eenDag("2026-12-14", "V");
  const goed = planRooster(invoer, demo);

  it("vindt niets in een goed plan", () => {
    expect(problemenIn(invoer, goed, demo)).toEqual([]);
  });

  it("vindt een losse tijd, een verkeerde offset, een dubbele rij en een gegokte dag", () => {
    const eerste = goed.dagen[0];
    if (eerste?.status !== "shift") throw new Error("verwacht een shift");

    const losseTijd: RoosterPlan = { ...goed, dagen: [{ ...eerste, begin: "07:00" }] };
    const verkeerdeOffset: RoosterPlan = { ...goed, dagen: [{ ...eerste, begin: "2026-12-14T07:00:00+02:00" }] };
    const zonderOffset: RoosterPlan = { ...goed, dagen: [{ ...eerste, einde: "2026-12-14T15:00:00" }] };
    const dubbel: RoosterPlan = { ...goed, dagen: [eerste, eerste] };
    const leeg: RoosterPlan = { ...goed, dagen: [] };
    const gegokt = planRooster(eenDag("2026-12-14", "V", { zeker: false, bevestigd: true }), demo);

    expect(problemenIn(invoer, losseTijd, demo)).not.toEqual([]);
    expect(problemenIn(invoer, verkeerdeOffset, demo)).not.toEqual([]);
    expect(problemenIn(invoer, zonderOffset, demo)).not.toEqual([]);
    expect(problemenIn(invoer, dubbel, demo)).not.toEqual([]);
    expect(problemenIn(invoer, leeg, demo)).not.toEqual([]);
    expect(problemenIn(eenDag("2026-12-14", "V", { zeker: false }), gegokt, demo)).not.toEqual([]);
  });
});

describe("randgevallen: elk tijdstip in de uitvoer heeft een datum en een offset", () => {
  const weken: [string, RoosterInvoer, RoosterConfig][] = [
    [
      "de demoweek",
      {
        periode: { van: "2026-12-14", tot: "2026-12-20" },
        dagen: ["V", "L", "N", "D", "X", "V", "L"].map((code, i) => dag(plusDagen("2026-12-14", i), code)),
      },
      demo,
    ],
    [
      "een week vol voorstellen rond 29 maart 2026",
      {
        periode: { van: "2026-03-26", tot: "2026-04-01" },
        dagen: ["V", "L", "N", "L", "N", "X", "V"].map((code, i) =>
          dag(plusDagen("2026-03-26", i), code, { zeker: false }),
        ),
      },
      demo,
    ],
    [
      "een week rond 25 oktober 2026 met nachtelijke uren",
      {
        periode: { van: "2026-10-22", tot: "2026-10-28" },
        dagen: ["V", "L", "A", "M", "O", "K", "N"].map((code, i) => dag(plusDagen("2026-10-22", i), code)),
      },
      druk,
    ],
    [
      "een week over de jaargrens met botsingen",
      {
        periode: { van: "2026-12-28", tot: "2027-01-03" },
        dagen: ["LN", "V", "N", "K", "M", "B", "X"].map((code, i) => dag(plusDagen("2026-12-28", i), code)),
      },
      druk,
    ],
    [
      "een week over 29 februari 2028",
      {
        periode: { van: "2028-02-26", tot: "2028-03-03" },
        dagen: ["N", "N", "N", "N", "L", "V", "A"].map((code, i) => dag(plusDagen("2028-02-26", i), code)),
      },
      druk,
    ],
  ];

  it.each(weken)("in %s", (_naam, invoer, config) => {
    const plan = planRooster(invoer, config);
    const tijdstippen = tijdstippenIn(plan);

    expect(tijdstippen.length).toBeGreaterThan(0);
    for (const tijdstip of tijdstippen) {
      expect(tijdstip).toMatch(TIJDSTIP);
      expect(kloktijdInBrussel(tijdstip)).toBe(tijdstip.slice(0, 19));
    }
    expect(alleTeksten(plan).filter((tekst) => LOSSE_TIJD.test(tekst))).toEqual([]);
    expect(problemenIn(invoer, plan, config)).toEqual([]);
  });
});

describe("randgevallen: de regels van de spec in honderden verzonnen weken", () => {
  /** Vaste reeks willekeurige getallen (mulberry32), zodat een fout altijd terugkomt. */
  function willekeur(zaad: number): () => number {
    let a = zaad >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    };
  }

  function kies<T>(rng: () => number, lijst: readonly T[]): T {
    const gekozen = lijst[Math.floor(rng() * lijst.length)];
    if (gekozen === undefined) throw new Error("lege lijst");
    return gekozen;
  }

  const STARTDAGEN = [
    "2026-12-14",
    "2026-03-23",
    "2026-03-27",
    "2026-10-19",
    "2026-10-23",
    "2026-12-28",
    "2027-02-24",
    "2028-02-24",
    "2027-03-22",
    "2027-10-25",
    "2026-03-01",
    "2026-10-01",
  ] as const;
  const VREEMDE_CELLEN: (string | null)[] = [null, "", "  ", "Q", "V/L", "constructor", "__proto__", "07:00"];
  const ONGELDIGE_DATUMS = ["2026-02-30", "14/12/2026", "", "2027-02-29", "2026-12-14T07:00"] as const;

  function lezing(rng: () => number, datum: string, config: RoosterConfig): DagInvoer {
    const bekend = Object.keys(config.codes);
    const soort = rng();
    const code =
      soort < 0.75
        ? kies(rng, bekend)
        : soort < 0.85
          ? ` ${kies(rng, bekend).toLowerCase()}\t`
          : kies(rng, VREEMDE_CELLEN);
    const basis: DagInvoer = { datum, code, zeker: rng() < 0.85 };
    const bevestiging = rng();
    if (bevestiging < 0.15) return { ...basis, bevestigd: true };
    if (bevestiging < 0.25) return { ...basis, bevestigd: false };
    return basis;
  }

  function verzinWeek(rng: () => number, config: RoosterConfig): RoosterInvoer {
    const van = kies(rng, STARTDAGEN);
    const lengte = rng() < 0.6 ? 7 : 1 + Math.floor(rng() * 31);
    const tot = plusDagen(van, lengte - 1);
    const dagen: DagInvoer[] = [];
    for (let i = 0; i < lengte; i += 1) {
      const datum = plusDagen(van, i);
      const lot = rng();
      if (lot < 0.07) continue;
      dagen.push(lezing(rng, datum, config));
      if (lot > 0.93) dagen.push(lezing(rng, datum, config));
    }
    if (rng() < 0.3) dagen.push(lezing(rng, plusDagen(van, -1 - Math.floor(rng() * 3)), config));
    if (rng() < 0.3) dagen.push(lezing(rng, plusDagen(tot, 1 + Math.floor(rng() * 3)), config));
    if (rng() < 0.2) dagen.push(lezing(rng, kies(rng, ONGELDIGE_DATUMS), config));
    for (let i = dagen.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const a = dagen[i];
      const b = dagen[j];
      if (a && b) {
        dagen[i] = b;
        dagen[j] = a;
      }
    }
    return { periode: { van, tot }, dagen };
  }

  it.each([
    ["de democonfig", demo, 2026],
    ["een config met nachtelijke uren en lange shiften", druk, 1214],
  ])("houdt zich met %s in 400 weken aan elke regel", (_naam, config, zaad) => {
    const rng = willekeur(zaad);
    let shiften = 0;
    let onzeker = 0;
    let tijdstippen = 0;

    for (let nummer = 0; nummer < 400; nummer += 1) {
      const invoer = verzinWeek(rng, config);
      const plan = planRooster(invoer, config);

      expect(problemenIn(invoer, plan, config), `week ${nummer}: ${JSON.stringify(invoer)}`).toEqual([]);
      shiften += plan.dagen.filter((rij) => rij.status === "shift").length;
      onzeker += plan.dagen.filter((rij) => rij.status === "onzeker").length;
      tijdstippen += tijdstippenIn(plan).length;
    }

    // De verzonnen weken moeten zelf genoeg van elk soort bevatten, anders bewijst de test niets.
    expect(shiften).toBeGreaterThan(500);
    expect(onzeker).toBeGreaterThan(500);
    expect(tijdstippen).toBeGreaterThan(1000);
  });

  it("geeft twee keer hetzelfde plan voor dezelfde invoer en laat de invoer ongemoeid", () => {
    const rng = willekeur(7);

    for (let nummer = 0; nummer < 50; nummer += 1) {
      const invoer = verzinWeek(rng, druk);
      const kopie = JSON.stringify(invoer);
      const eerste = planRooster(invoer, druk);

      expect(planRooster(invoer, druk)).toEqual(eerste);
      expect(JSON.stringify(invoer)).toBe(kopie);
    }
  });
});
