import { describe, expect, it } from "vitest";
import { leesConfig } from "../../src/kern/config.js";
import { InvoerFout, planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, DagPlan, RoosterInvoer } from "../../src/kern/types.js";
import { demo, demoRuw } from "./demo.js";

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

describe("planRooster met de demoweek van 14 tot 20 december 2026", () => {
  const invoer: RoosterInvoer = {
    periode: { van: "2026-12-14", tot: "2026-12-20" },
    dagen: [
      dag("2026-12-14", "V"),
      dag("2026-12-15", "L"),
      dag("2026-12-16", "N"),
      dag("2026-12-17", "D"),
      dag("2026-12-18", "X"),
      dag("2026-12-19", "V"),
      dag("2026-12-20", "L"),
    ],
  };

  it("plant de vroege shift van 07:00 tot 15:00 met de wekker om 05:10", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[0]).toEqual({
      status: "shift",
      datum: "2026-12-14",
      code: "V",
      type: "vroeg",
      naam: "Vroege shift",
      begin: "2026-12-14T07:00:00+01:00",
      einde: "2026-12-14T15:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-14T05:10:00+01:00" },
    });
  });

  it("plant de late shift van 13:00 tot 21:00 met de wekker om 09:00", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[1]).toEqual({
      status: "shift",
      datum: "2026-12-15",
      code: "L",
      type: "laat",
      naam: "Late shift",
      begin: "2026-12-15T13:00:00+01:00",
      einde: "2026-12-15T21:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-15T09:00:00+01:00" },
    });
  });

  it("laat de nachtshift de volgende dag om 07:00 eindigen en zet er geen wekker voor", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[2]).toMatchObject({
      status: "shift",
      datum: "2026-12-16",
      code: "N",
      type: "nacht",
      begin: "2026-12-16T21:00:00+01:00",
      einde: "2026-12-17T07:00:00+01:00",
      duurMinuten: 600,
      wekker: { soort: "geen" },
    });
  });

  it("plant de dagshift van 09:00 tot 17:00 zonder wekker", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[3]).toMatchObject({
      status: "shift",
      datum: "2026-12-17",
      begin: "2026-12-17T09:00:00+01:00",
      einde: "2026-12-17T17:00:00+01:00",
      wekker: { soort: "geen" },
    });
  });

  it("geeft een vrije dag zonder tijden en zonder wekker", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[4]).toEqual({ status: "vrij", datum: "2026-12-18", code: "X" });
  });

  it("geeft één dag per dag van de periode, op datum", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.dagen.map((d) => d.datum)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
  });

  it("is volledig, want geen dag is onzeker", () => {
    expect(planRooster(invoer, demo).volledig).toBe(true);
  });

  it("meldt per shift zonder ingestelde wekkertijd dat er geen wekker komt", () => {
    const plan = planRooster(invoer, demo);

    expect(plan.meldingen).toHaveLength(2);
    expect(plan.meldingen[0]).toMatch(/2026-12-16.*[Nn]achtshift.*geen wekker/);
    expect(plan.meldingen[1]).toMatch(/2026-12-17.*[Dd]agshift.*geen wekker/);
  });

  it("zegt in de uitleg van de ontbrekende wekker om welk shifttype het gaat", () => {
    const nacht = planRooster(invoer, demo).dagen[2];

    expect(nacht?.status === "shift" && nacht.wekker.soort === "geen" && nacht.wekker.uitleg).toMatch(
      /nacht/i,
    );
  });

  it("noemt de tijdzone van het plan", () => {
    expect(planRooster(invoer, demo).tijdzone).toBe("Europe/Brussels");
  });

  it("sorteert een door elkaar gegooide invoer op datum", () => {
    const geschud: RoosterInvoer = {
      periode: invoer.periode,
      dagen: [...invoer.dagen].reverse(),
    };

    expect(planRooster(geschud, demo)).toEqual(planRooster(invoer, demo));
  });
});

describe("planRooster: de code in de cel", () => {
  it("leest een code met kleine letters en spaties", () => {
    const plan = planRooster(eenDag("2026-12-14", " v "), demo);

    expect(plan.dagen[0]).toMatchObject({ status: "shift", code: "V", type: "vroeg" });
  });

  it.each([null, "", "   "])("maakt van een lege cel (%j) een onzekere dag", (code) => {
    const plan = planRooster(eenDag("2026-12-14", code), demo);

    expect(redenen(plan.dagen[0])).toEqual(["lege_cel"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
    expect(plan.volledig).toBe(false);
  });

  it("maakt van een onbekende code een onzekere dag zonder voorstel", () => {
    const plan = planRooster(eenDag("2026-12-14", "Q"), demo);

    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      datum: "2026-12-14",
      invoer: [{ datum: "2026-12-14", code: "Q" }],
    });
    expect(redenen(plan.dagen[0])).toEqual(["onbekende_code"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("geeft bij elke reden een uitleg in gewone taal", () => {
    const plan = planRooster(eenDag("2026-12-14", "Q"), demo);
    const eerste = plan.dagen[0];

    expect(eerste?.status === "onzeker" && eerste.redenen[0]?.uitleg).toMatch(/Q/);
  });
});

describe("planRooster: een rooster waarop een lege cel een vrije dag is", () => {
  const legeCelIsVrij = leesConfig({ ...demoRuw(), legeCel: "vrij" });

  it.each([null, "", "   "])("maakt van een lege cel (%j) een vrije dag", (code) => {
    const plan = planRooster(eenDag("2026-12-14", code), legeCelIsVrij);

    expect(plan.dagen[0]).toEqual({ status: "vrij", datum: "2026-12-14", code: "" });
    expect(plan.volledig).toBe(true);
  });

  it("plant een lege cel niet als het model aan zijn lezing twijfelt, en stelt 'vrij' voor", () => {
    const plan = planRooster(eenDag("2026-12-14", null, { zeker: false }), legeCelIsVrij);

    expect(redenen(plan.dagen[0])).toEqual(["twijfel_bij_lezen"]);
    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      voorstel: { status: "vrij", datum: "2026-12-14", code: "" },
    });
  });

  it("maakt van een dag die in de invoer ontbreekt nog altijd een onzekere dag", () => {
    const plan = planRooster(
      { periode: { van: "2026-12-14", tot: "2026-12-15" }, dagen: [dag("2026-12-14", null)] },
      legeCelIsVrij,
    );

    expect(plan.dagen[0]).toMatchObject({ status: "vrij" });
    expect(redenen(plan.dagen[1])).toEqual(["ontbreekt"]);
  });

  it("leest een streepje als vrije dag wanneer de config dat als code kent", () => {
    const ruw = demoRuw();
    ruw["codes"] = { ...(ruw["codes"] as object), "-": { type: "vrij" } };
    const plan = planRooster(eenDag("2026-12-14", " - "), leesConfig(ruw));

    expect(plan.dagen[0]).toEqual({ status: "vrij", datum: "2026-12-14", code: "-" });
  });
});

describe("planRooster: twijfel bij het lezen", () => {
  it("plant een dag niet als het model twijfelt, en geeft het plan als voorstel", () => {
    const plan = planRooster(eenDag("2026-12-14", "V", { zeker: false }), demo);

    expect(redenen(plan.dagen[0])).toEqual(["twijfel_bij_lezen"]);
    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      datum: "2026-12-14",
      voorstel: {
        status: "shift",
        begin: "2026-12-14T07:00:00+01:00",
        wekker: { soort: "wekker", tijdstip: "2026-12-14T05:10:00+01:00" },
      },
    });
    expect(plan.volledig).toBe(false);
  });

  it("geeft bij twijfel over een vrije dag 'vrij' als voorstel", () => {
    const plan = planRooster(eenDag("2026-12-14", "X", { zeker: false }), demo);

    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      voorstel: { status: "vrij", datum: "2026-12-14" },
    });
  });

  it("geeft geen melding over een wekker voor een dag die nog onzeker is", () => {
    const plan = planRooster(eenDag("2026-12-16", "N", { zeker: false }), demo);

    expect(plan.meldingen).toEqual([]);
  });

  it("plant de dag wel zodra hij bevestigd is", () => {
    const plan = planRooster(eenDag("2026-12-14", "V", { zeker: false, bevestigd: true }), demo);

    expect(plan.dagen[0]).toMatchObject({ status: "shift", code: "V" });
    expect(plan.volledig).toBe(true);
  });

  it("laat een bevestiging een onbekende code niet goedmaken", () => {
    const plan = planRooster(eenDag("2026-12-14", "Q", { bevestigd: true }), demo);

    expect(redenen(plan.dagen[0])).toEqual(["onbekende_code"]);
  });

  it("geeft geen voorstel als het model twijfelt en de code ook onbekend is", () => {
    const plan = planRooster(eenDag("2026-12-14", "Q", { zeker: false }), demo);

    expect(redenen(plan.dagen[0])).toContain("onbekende_code");
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });
});

describe("planRooster: de periode", () => {
  it("maakt van een dag die in de invoer ontbreekt een onzekere dag, geen vrije dag", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-16" },
        dagen: [dag("2026-12-14", "V"), dag("2026-12-16", "V")],
      },
      demo,
    );

    expect(plan.dagen).toHaveLength(3);
    expect(plan.dagen[1]).toMatchObject({ status: "onzeker", datum: "2026-12-15", invoer: [] });
    expect(redenen(plan.dagen[1])).toEqual(["ontbreekt"]);
    expect(plan.volledig).toBe(false);
  });

  it("maakt van een lege invoer een periode vol onzekere dagen", () => {
    const plan = planRooster({ periode: { van: "2026-12-14", tot: "2026-12-15" }, dagen: [] }, demo);

    expect(plan.dagen.map(redenen)).toEqual([["ontbreekt"], ["ontbreekt"]]);
  });

  it("maakt van een datum die twee keer voorkomt één onzekere dag met beide lezingen", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-14" },
        dagen: [dag("2026-12-14", "V"), dag("2026-12-14", "L")],
      },
      demo,
    );

    expect(plan.dagen).toHaveLength(1);
    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      datum: "2026-12-14",
      invoer: [
        { datum: "2026-12-14", code: "V" },
        { datum: "2026-12-14", code: "L" },
      ],
    });
    expect(redenen(plan.dagen[0])).toEqual(["dubbele_dag"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("laat een bevestiging een dubbele dag niet goedmaken", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-14" },
        dagen: [
          dag("2026-12-14", "V", { bevestigd: true }),
          dag("2026-12-14", "V", { bevestigd: true }),
        ],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["dubbele_dag"]);
  });

  it("maakt van een datum buiten de periode een onzekere dag", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-14" },
        dagen: [dag("2026-12-14", "V"), dag("2026-12-21", "V")],
      },
      demo,
    );

    expect(plan.dagen).toHaveLength(2);
    expect(plan.dagen[1]).toMatchObject({ status: "onzeker", datum: "2026-12-21" });
    expect(redenen(plan.dagen[1])).toEqual(["buiten_periode"]);
  });

  it("maakt van een datum die niet bestaat een onzekere dag zonder datum, achteraan", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-02-27", tot: "2026-02-28" },
        dagen: [dag("2026-02-30", "V"), dag("2026-02-27", "V"), dag("2026-02-28", "V")],
      },
      demo,
    );

    expect(plan.dagen).toHaveLength(3);
    expect(plan.dagen[2]).toMatchObject({
      status: "onzeker",
      datum: null,
      invoer: [{ datum: "2026-02-30", code: "V" }],
    });
    expect(redenen(plan.dagen[2])).toEqual(["ongeldige_datum"]);
  });

  it("plant een nachtshift op oudejaarsavond tot in het nieuwe jaar", () => {
    const plan = planRooster(eenDag("2026-12-31", "N"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-12-31T21:00:00+01:00",
      einde: "2027-01-01T07:00:00+01:00",
    });
  });

  it("aanvaardt een periode van 31 dagen", () => {
    const plan = planRooster({ periode: { van: "2026-12-01", tot: "2026-12-31" }, dagen: [] }, demo);

    expect(plan.dagen).toHaveLength(31);
  });

  it("weigert een periode van meer dan 31 dagen", () => {
    expect(() =>
      planRooster({ periode: { van: "2026-12-01", tot: "2027-01-01" }, dagen: [] }, demo),
    ).toThrow(InvoerFout);
  });

  it("weigert een periode die eindigt voor ze begint", () => {
    expect(() =>
      planRooster({ periode: { van: "2026-12-15", tot: "2026-12-14" }, dagen: [] }, demo),
    ).toThrow(InvoerFout);
  });

  it.each([
    ["1999-12-31", "1999-12-31"],
    ["2100-01-01", "2100-01-01"],
    ["9999-12-31", "9999-12-31"],
    ["0100-01-01", "9999-12-31"],
  ])("weigert een periode buiten 2000 tot en met 2099 (%s tot %s)", (van, tot) => {
    expect(() => planRooster({ periode: { van, tot }, dagen: [] }, demo)).toThrow(InvoerFout);
  });

  it("plant een nachtshift op de laatste dag die de kern aanvaardt", () => {
    const plan = planRooster(eenDag("2099-12-31", "N"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2099-12-31T21:00:00+01:00",
      einde: "2100-01-01T07:00:00+01:00",
    });
  });

  it("weigert een periode met een ongeldige datum", () => {
    expect(() =>
      planRooster({ periode: { van: "2026-02-30", tot: "2026-03-02" }, dagen: [] }, demo),
    ).toThrow(InvoerFout);
  });
});

describe("planRooster: invoer die niet de afgesproken vorm heeft", () => {
  const periode = { van: "2026-12-14", tot: "2026-12-14" };

  it("weigert een dag zonder het veld 'zeker', zodat ontbrekende twijfel nooit zekerheid wordt", () => {
    const invoer = { periode, dagen: [{ datum: "2026-12-14", code: "V" }] };

    expect(() => planRooster(invoer as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });

  it("weigert een dag waarvan de code geen tekst en geen null is", () => {
    const invoer = { periode, dagen: [{ datum: "2026-12-14", code: 7, zeker: true }] };

    expect(() => planRooster(invoer as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });

  it("weigert een dag waarvan de datum geen tekst is", () => {
    const invoer = { periode, dagen: [{ datum: 20261214, code: "V", zeker: true }] };

    expect(() => planRooster(invoer as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });

  it("weigert 'bevestigd' als het geen boolean is", () => {
    const invoer = {
      periode,
      dagen: [{ datum: "2026-12-14", code: "V", zeker: false, bevestigd: "ja" }],
    };

    expect(() => planRooster(invoer as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });

  it("weigert invoer zonder lijst van dagen", () => {
    expect(() => planRooster({ periode } as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });

  it("weigert invoer zonder periode", () => {
    expect(() => planRooster({ dagen: [] } as unknown as RoosterInvoer, demo)).toThrow(InvoerFout);
  });
});

describe("planRooster: shiften die niet na elkaar kunnen", () => {
  const metLangeNacht = leesConfig({
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      nacht: { naam: "Nachtshift", wekker: null },
      dag: { naam: "Dagshift", wekker: null },
    },
    codes: {
      N: { type: "nacht", begin: "22:00", einde: "10:00" },
      D: { type: "dag", begin: "08:00", einde: "18:00" },
    },
  });

  it("maakt beide dagen onzeker als een shift begint voor de vorige eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-15" },
        dagen: [dag("2026-12-14", "N"), dag("2026-12-15", "D")],
      },
      metLangeNacht,
    );

    expect(redenen(plan.dagen[0])).toEqual(["overlap"]);
    expect(redenen(plan.dagen[1])).toEqual(["overlap"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
    expect(plan.volledig).toBe(false);
  });

  it("laat een bevestiging een overlap niet goedmaken", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-15" },
        dagen: [
          dag("2026-12-14", "N", { bevestigd: true }),
          dag("2026-12-15", "D", { bevestigd: true }),
        ],
      },
      metLangeNacht,
    );

    expect(redenen(plan.dagen[0])).toEqual(["overlap"]);
    expect(redenen(plan.dagen[1])).toEqual(["overlap"]);
  });

  it("ziet geen overlap als een shift begint op het uur waarop de vorige eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", "N"), dag("2026-12-17", "D")],
      },
      leesConfig({
        tijdzone: "Europe/Brussels",
        agenda: "Werk",
        avondrun: "20:00",
        shifttypes: {
          nacht: { naam: "Nachtshift", wekker: null },
          dag: { naam: "Dagshift", wekker: null },
        },
        codes: {
          N: { type: "nacht", begin: "21:00", einde: "07:00" },
          D: { type: "dag", begin: "07:00", einde: "15:00" },
        },
      }),
    );

    expect(plan.dagen.map((d) => d.status)).toEqual(["shift", "shift"]);
  });

  it("maakt beide dagen onzeker als de wekker zou afgaan voor de vorige shift eindigt", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", "N"), dag("2026-12-17", "V")],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["wekker_voor_einde_vorige_shift"]);
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it("plant een late shift na een nachtshift gewoon, want de wekker van 09:00 valt na 07:00", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", "N"), dag("2026-12-17", "L")],
      },
      demo,
    );

    expect(plan.dagen.map((d) => d.status)).toEqual(["shift", "shift"]);
  });

  it("rekent een voorstel mee, zodat bevestigen op de telefoon nooit een botsing oplevert", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", "N", { zeker: false }), dag("2026-12-17", "V")],
      },
      demo,
    );

    expect(redenen(plan.dagen[0])).toEqual(["twijfel_bij_lezen", "wekker_voor_einde_vorige_shift"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
    expect(redenen(plan.dagen[1])).toEqual(["wekker_voor_einde_vorige_shift"]);
  });

  it("houdt bij een botsing de gelezen code bij de dag", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-16", tot: "2026-12-17" },
        dagen: [dag("2026-12-16", " n "), dag("2026-12-17", "V")],
      },
      demo,
    );

    expect(plan.dagen[0]).toMatchObject({
      status: "onzeker",
      datum: "2026-12-16",
      invoer: [{ datum: "2026-12-16", code: " n " }],
    });
  });

  it("vergelijkt alleen shiften: een vrije dag ertussen geeft geen overlap", () => {
    const plan = planRooster(
      {
        periode: { van: "2026-12-14", tot: "2026-12-16" },
        dagen: [dag("2026-12-14", "N"), dag("2026-12-15", "X"), dag("2026-12-16", "V")],
      },
      demo,
    );

    expect(plan.dagen.map((d) => d.status)).toEqual(["shift", "vrij", "shift"]);
  });
});

describe("planRooster: een shift met wekker die over middernacht loopt", () => {
  const metAvondshift = leesConfig({
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: { avond: { naam: "Avondshift", wekker: "12:00" } },
    codes: { A: { type: "avond", begin: "18:00", einde: "02:00" } },
  });

  it("zet de wekker op de dag waarop de shift begint, niet op de dag waarop hij eindigt", () => {
    const plan = planRooster(eenDag("2026-12-14", "A"), metAvondshift);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-12-14T18:00:00+01:00",
      einde: "2026-12-15T02:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-14T12:00:00+01:00" },
    });
  });
});

describe("planRooster: zomer- en wintertijd", () => {
  it("houdt de kloktijden van een nachtshift in de nacht van 29 maart en telt 9 uur", () => {
    const plan = planRooster(eenDag("2026-03-28", "N"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-03-28T21:00:00+01:00",
      einde: "2026-03-29T07:00:00+02:00",
      duurMinuten: 540,
    });
  });

  it("houdt de kloktijden van een nachtshift in de nacht van 25 oktober en telt 11 uur", () => {
    const plan = planRooster(eenDag("2026-10-24", "N"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-10-24T21:00:00+02:00",
      einde: "2026-10-25T07:00:00+01:00",
      duurMinuten: 660,
    });
  });

  it("zet de wekker op 29 maart om 05:10 zomertijd", () => {
    const plan = planRooster(eenDag("2026-03-29", "V"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-03-29T07:00:00+02:00",
      wekker: { soort: "wekker", tijdstip: "2026-03-29T05:10:00+02:00" },
    });
  });

  it("zet de wekker op 25 oktober om 05:10 wintertijd", () => {
    const plan = planRooster(eenDag("2026-10-25", "V"), demo);

    expect(plan.dagen[0]).toMatchObject({
      begin: "2026-10-25T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2026-10-25T05:10:00+01:00" },
    });
  });

  const metNachtelijkeUren = leesConfig({
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      bakker: { naam: "Bakkersshift", wekker: null },
      avond: { naam: "Avondshift", wekker: null },
      ochtend: { naam: "Ochtendshift", wekker: "02:30" },
    },
    codes: {
      B: { type: "bakker", begin: "02:30", einde: "10:30" },
      A: { type: "avond", begin: "18:00", einde: "02:30" },
      O: { type: "ochtend", begin: "06:00", einde: "14:00" },
    },
  });

  it("maakt de dag onzeker als het begin van de shift op 29 maart niet bestaat", () => {
    const plan = planRooster(eenDag("2026-03-29", "B"), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual(["tijd_bestaat_niet"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("maakt de dag onzeker als het begin van de shift op 25 oktober twee keer voorkomt", () => {
    const plan = planRooster(eenDag("2026-10-25", "B"), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual(["tijd_dubbelzinnig"]);
  });

  it("maakt de dag onzeker als het einde van de shift in het verdwenen uur valt", () => {
    const plan = planRooster(eenDag("2026-03-28", "A"), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual(["tijd_bestaat_niet"]);
  });

  it("maakt de dag onzeker als de wekkertijd die dag niet bestaat", () => {
    const plan = planRooster(eenDag("2026-03-29", "O"), metNachtelijkeUren);
    const eerste = plan.dagen[0];

    expect(redenen(eerste)).toEqual(["tijd_bestaat_niet"]);
    expect(eerste?.status === "onzeker" && eerste.redenen[0]?.uitleg).toMatch(/wekker/i);
    expect(eerste).not.toHaveProperty("voorstel");
  });

  it("geeft geen voorstel zonder wekker als de wekkertijd niet bestaat en het model ook twijfelt", () => {
    const plan = planRooster(eenDag("2026-03-29", "O", { zeker: false }), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual(["twijfel_bij_lezen", "tijd_bestaat_niet"]);
    expect(plan.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("laat een bevestiging een tijd die niet bestaat niet goedmaken", () => {
    const plan = planRooster(eenDag("2026-03-29", "B", { bevestigd: true }), metNachtelijkeUren);

    expect(redenen(plan.dagen[0])).toEqual(["tijd_bestaat_niet"]);
  });

  it("plant dezelfde shift op een gewone dag zonder probleem", () => {
    const plan = planRooster(eenDag("2026-12-14", "B"), metNachtelijkeUren);

    expect(plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2026-12-14T02:30:00+01:00",
      einde: "2026-12-14T10:30:00+01:00",
    });
  });
});
