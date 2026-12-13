import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leesConfig } from "../../src/kern/config.js";
import { KLEUREN } from "../../src/kern/kleur.js";
import { planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, RoosterConfig } from "../../src/kern/types.js";
import { LEZING_SCHEMA, LeesFout, lezingNaarInvoer } from "../../src/lezing/lezing.js";
import { demoRuw } from "../kern/demo.js";

/** De verzonnen config uit demo.ts, met een kleur voor V, L en X en voor de lege cel. N en D hebben er geen. */
function configMetKleuren(): RoosterConfig {
  const ruw = demoRuw();
  ruw["legeCel"] = "vrij";
  ruw["legeCelKleur"] = "wit";
  ruw["codes"] = {
    V: { type: "vroeg", begin: "07:00", einde: "15:00", kleur: "roze" },
    L: { type: "laat", begin: "13:00", einde: "21:00", kleur: "blauw" },
    N: { type: "nacht", begin: "21:00", einde: "07:00" },
    D: { type: "dag", begin: "09:00", einde: "17:00" },
    X: { type: "vrij", kleur: "geel" },
  };
  return leesConfig(ruw);
}

const config = configMetKleuren();

type Cel = { dag: unknown; code: unknown; kleur: unknown; zeker: unknown };

function cel(dag: number, code: string | null, kleur: string, zeker = true): Cel {
  return { dag, code, kleur, zeker };
}

/** Een lezing van juni 2027 met de gegeven cellen. */
function lezing(cellen: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { rijGevonden: true, maand: 6, jaar: 2027, kopZeker: true, cellen, ...extra };
}

function foutcode(ruw: unknown, metConfig: RoosterConfig = config): string {
  try {
    lezingNaarInvoer(ruw, metConfig);
  } catch (fout) {
    if (fout instanceof LeesFout) return fout.code;
    throw fout;
  }
  throw new Error("lezingNaarInvoer gaf geen fout");
}

function dagen(cellen: Cel[], metConfig: RoosterConfig = config): DagInvoer[] {
  return lezingNaarInvoer(lezing(cellen), metConfig).dagen;
}

describe("lezingNaarInvoer: de periode", () => {
  it.each([
    [6, 2027, "2027-06-01", "2027-06-30"],
    [11, 2026, "2026-11-01", "2026-11-30"],
    [12, 2026, "2026-12-01", "2026-12-31"],
    [1, 2027, "2027-01-01", "2027-01-31"],
    [2, 2027, "2027-02-01", "2027-02-28"],
    [2, 2028, "2028-02-01", "2028-02-29"],
    [2, 2000, "2000-02-01", "2000-02-29"],
    [12, 2099, "2099-12-01", "2099-12-31"],
  ])("maakt van maand %i in %i de periode %s tot %s", (maand, jaar, van, tot) => {
    const invoer = lezingNaarInvoer(lezing([], { maand, jaar }), config);

    expect(invoer.periode).toEqual({ van, tot });
  });

  it("geeft een lege lijst van dagen bij een lezing zonder cellen", () => {
    expect(lezingNaarInvoer(lezing([]), config).dagen).toEqual([]);
  });
});

describe("lezingNaarInvoer: een cel", () => {
  it("zet het dagnummer om in een datum van de gelezen maand", () => {
    expect(dagen([cel(1, "V", "roze"), cel(9, "L", "blauw"), cel(30, "X", "geel")])).toEqual([
      { datum: "2027-06-01", code: "V", zeker: true },
      { datum: "2027-06-09", code: "L", zeker: true },
      { datum: "2027-06-30", code: "X", zeker: true },
    ]);
  });

  it("geeft een lege cel door als code null", () => {
    expect(dagen([cel(5, null, "wit")])).toEqual([{ datum: "2027-06-05", code: null, zeker: true }]);
  });

  it("geeft de code ongewijzigd door, ook in kleine letters of met spaties", () => {
    expect(dagen([cel(5, " v ", "roze")])).toEqual([
      { datum: "2027-06-05", code: " v ", zeker: true },
    ]);
  });

  it("houdt de volgorde van de cellen", () => {
    const resultaat = dagen([cel(3, "V", "roze"), cel(1, "V", "roze"), cel(2, "V", "roze")]);

    expect(resultaat.map((dag) => dag.datum)).toEqual(["2027-06-03", "2027-06-01", "2027-06-02"]);
  });

  it("geeft een dubbele dag twee keer door", () => {
    const resultaat = dagen([cel(4, "V", "roze"), cel(4, "L", "blauw")]);

    expect(resultaat.map((dag) => dag.datum)).toEqual(["2027-06-04", "2027-06-04"]);
  });

  it("geeft dag 31 in een maand van 30 dagen door als datum die niet bestaat", () => {
    expect(dagen([cel(31, "V", "roze")])).toEqual([
      { datum: "2027-06-31", code: "V", zeker: true },
    ]);
  });

  it("houdt de twijfel van het model", () => {
    expect(dagen([cel(5, "V", "roze", false)])).toEqual([
      { datum: "2027-06-05", code: "V", zeker: false },
    ]);
  });

  it("neemt geen andere velden van het model over, zoals bevestigd", () => {
    const [dag] = dagen([{ ...cel(5, "V", "geel"), bevestigd: true, twijfelReden: "x" } as Cel]);

    expect(dag).not.toHaveProperty("bevestigd");
    expect(dag?.twijfelReden).not.toBe("x");
  });
});

describe("lezingNaarInvoer: de kleurcontrole", () => {
  it("maakt een dag onzeker als de kleur de code tegenspreekt", () => {
    expect(dagen([cel(5, "V", "blauw")])).toEqual([
      {
        datum: "2027-06-05",
        code: "V",
        zeker: false,
        twijfelReden: "De cel is blauw, maar V hoort roze te zijn.",
      },
    ]);
  });

  it("maakt een lege cel met een kleur onzeker: daar kan een shift gemist zijn", () => {
    expect(dagen([cel(5, null, "roze")])).toEqual([
      {
        datum: "2027-06-05",
        code: null,
        zeker: false,
        twijfelReden: "De cel is roze, maar een lege cel hoort wit te zijn.",
      },
    ]);
  });

  it("behandelt een code met alleen witruimte als een lege cel", () => {
    expect(dagen([cel(5, "  ", "blauw")])[0]).toMatchObject({
      zeker: false,
      twijfelReden: "De cel is blauw, maar een lege cel hoort wit te zijn.",
    });
    expect(dagen([cel(5, "  ", "wit")])[0]).toEqual({ datum: "2027-06-05", code: "  ", zeker: true });
  });

  it("vergelijkt de code zoals de kern haar leest: bijgesneden en in hoofdletters", () => {
    expect(dagen([cel(5, " v ", "roze")])[0]?.zeker).toBe(true);
    expect(dagen([cel(5, " v ", "geel")])[0]).toMatchObject({
      zeker: false,
      twijfelReden: "De cel is geel, maar V hoort roze te zijn.",
    });
  });

  it("controleert ook een vrije code", () => {
    expect(dagen([cel(5, "X", "geel")])[0]?.zeker).toBe(true);
    expect(dagen([cel(5, "X", "wit")])[0]?.zeker).toBe(false);
  });

  it('ziet "anders" als een andere kleur dan de verwachte', () => {
    expect(dagen([cel(5, "V", "anders")])[0]).toMatchObject({
      zeker: false,
      twijfelReden: "De cel is anders, maar V hoort roze te zijn.",
    });
  });

  it("slaat de controle over bij een code zonder kleur in de config", () => {
    expect(dagen([cel(5, "N", "paars"), cel(6, "D", "anders")])).toEqual([
      { datum: "2027-06-05", code: "N", zeker: true },
      { datum: "2027-06-06", code: "D", zeker: true },
    ]);
  });

  it("slaat de controle over bij een code die niet in de config staat", () => {
    expect(dagen([cel(5, "ZZ9", "roze")])).toEqual([
      { datum: "2027-06-05", code: "ZZ9", zeker: true },
    ]);
  });

  it("slaat de controle over bij een code die een eigenschap van elk object is", () => {
    expect(dagen([cel(5, "constructor", "roze"), cel(6, "__proto__", "roze")])).toEqual([
      { datum: "2027-06-05", code: "constructor", zeker: true },
      { datum: "2027-06-06", code: "__proto__", zeker: true },
    ]);
  });

  it("slaat de controle van een lege cel over zonder legeCelKleur in de config", () => {
    const zonder = leesConfig({ ...demoRuw(), legeCel: "vrij" });

    expect(dagen([cel(5, null, "roze")], zonder)).toEqual([
      { datum: "2027-06-05", code: null, zeker: true },
    ]);
  });

  it("maakt een dag nooit zekerder: twijfel van het model blijft bij een juiste kleur", () => {
    expect(dagen([cel(5, "V", "roze", false)])[0]).toEqual({
      datum: "2027-06-05",
      code: "V",
      zeker: false,
    });
  });

  it("geeft de kleur als reden als het model twijfelt en de kleur ook niet klopt", () => {
    expect(dagen([cel(5, "V", "geel", false)])[0]).toEqual({
      datum: "2027-06-05",
      code: "V",
      zeker: false,
      twijfelReden: "De cel is geel, maar V hoort roze te zijn.",
    });
  });
});

describe("lezingNaarInvoer: een antwoord in de verkeerde vorm", () => {
  it.each([null, undefined, "tekst", 3, [[]], true])("weigert %j als antwoord", (ruw) => {
    expect(foutcode(ruw)).toBe("vorm");
  });

  it.each(["rijGevonden", "maand", "jaar", "kopZeker", "cellen"])(
    "weigert een antwoord zonder het veld %s",
    (veld) => {
      const ruw = lezing([]);
      delete ruw[veld];

      expect(foutcode(ruw)).toBe("vorm");
    },
  );

  it.each([
    ["rijGevonden", "ja"],
    ["rijGevonden", null],
    ["maand", "11"],
    ["maand", true],
    ["jaar", "2027"],
    ["jaar", [2027]],
    ["kopZeker", 1],
    ["kopZeker", null],
    ["cellen", {}],
    ["cellen", null],
    ["cellen", "V"],
  ])("weigert %s met de waarde %j", (veld, waarde) => {
    expect(foutcode(lezing([], { [veld]: waarde }))).toBe("vorm");
  });

  it.each([null, "V", 3, [[cel(1, "V", "roze")]]])("weigert %j als cel", (waarde) => {
    expect(foutcode(lezing([waarde]))).toBe("vorm");
  });

  it.each([0, 32, -1, 1.5, "1", null, undefined, Number.NaN, Number.POSITIVE_INFINITY, 1e21])(
    "weigert %j als dagnummer",
    (dag) => {
      expect(foutcode(lezing([{ ...cel(1, "V", "roze"), dag }]))).toBe("vorm");
    },
  );

  it.each([3, undefined, true, [["V"]], {}])("weigert %j als code", (code) => {
    expect(foutcode(lezing([{ ...cel(1, "V", "roze"), code }]))).toBe("vorm");
  });

  it.each(["zalm", "Roze", "", null, undefined, 3])("weigert %j als kleur", (kleur) => {
    expect(foutcode(lezing([{ ...cel(1, "V", "roze"), kleur }]))).toBe("vorm");
  });

  it.each(["true", 1, null, undefined])("weigert %j als zeker", (zeker) => {
    expect(foutcode(lezing([{ ...cel(1, "V", "roze"), zeker }]))).toBe("vorm");
  });

  it("zegt in de melding welke cel fout is", () => {
    const ruw = lezing([cel(1, "V", "roze"), { ...cel(2, "V", "roze"), kleur: "zalm" }]);

    expect(() => lezingNaarInvoer(ruw, config)).toThrow(/Cel 2/);
  });

  it("weigert het hele antwoord als één cel fout is", () => {
    const ruw = lezing([cel(1, "V", "roze"), cel(2, "V", "roze"), { ...cel(3, "V", "roze"), dag: 0 }]);

    expect(() => lezingNaarInvoer(ruw, config)).toThrow(LeesFout);
  });
});

describe("lezingNaarInvoer: de rij en de kop", () => {
  it("weigert een lezing waarin de rij niet gevonden is", () => {
    expect(foutcode(lezing([], { rijGevonden: false }))).toBe("rij_niet_gevonden");
  });

  it("meldt de ontbrekende rij voor een onleesbare kop", () => {
    expect(foutcode(lezing([], { rijGevonden: false, maand: null, jaar: null }))).toBe(
      "rij_niet_gevonden",
    );
  });

  it.each([
    [null, 2027],
    [6, null],
    [null, null],
    [0, 2027],
    [13, 2027],
    [6.5, 2027],
    [-6, 2027],
    [Number.NaN, 2027],
    [6, 1999],
    [6, 2100],
    [6, 27],
    [6, 2027.5],
    [6, Number.POSITIVE_INFINITY],
  ])("weigert maand %j en jaar %j als onleesbare kop", (maand, jaar) => {
    expect(foutcode(lezing([], { maand, jaar }))).toBe("kop_onleesbaar");
  });

  it("weigert een kop waaraan het model twijfelt", () => {
    expect(foutcode(lezing([cel(1, "V", "roze")], { kopZeker: false }))).toBe("kop_onzeker");
  });

  it("meldt een onleesbare kop voor een onzekere kop", () => {
    expect(foutcode(lezing([], { maand: null, kopZeker: false }))).toBe("kop_onleesbaar");
  });

  it("meldt de kop voor een fout in een cel", () => {
    const fouteCel = { ...cel(1, "V", "roze"), dag: 0 };

    expect(foutcode(lezing([fouteCel], { kopZeker: false }))).toBe("kop_onzeker");
    expect(foutcode(lezing([fouteCel], { rijGevonden: false }))).toBe("rij_niet_gevonden");
  });

  it("geeft een LeesFout met een melding in gewone taal", () => {
    expect(() => lezingNaarInvoer(lezing([], { rijGevonden: false }), config)).toThrow(/rij/i);
    expect(() => lezingNaarInvoer(lezing([], { maand: 13 }), config)).toThrow(/13/);
  });
});

describe("LEZING_SCHEMA", () => {
  const schema = LEZING_SCHEMA as unknown as {
    type: string;
    additionalProperties: boolean;
    required: string[];
    properties: Record<string, Record<string, unknown>>;
  };
  const celSchema = schema.properties["cellen"]?.["items"] as {
    type: string;
    additionalProperties: boolean;
    required: string[];
    properties: Record<string, Record<string, unknown>>;
  };

  it("vraagt elk veld van het antwoord en laat geen andere toe", () => {
    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
    expect([...schema.required].sort()).toEqual(Object.keys(schema.properties).sort());
    expect(Object.keys(schema.properties).sort()).toEqual(
      ["cellen", "jaar", "kopZeker", "maand", "rijGevonden"].sort(),
    );
  });

  it("vraagt elk veld van een cel en laat geen andere toe", () => {
    expect(celSchema.type).toBe("object");
    expect(celSchema.additionalProperties).toBe(false);
    expect([...celSchema.required].sort()).toEqual(["code", "dag", "kleur", "zeker"]);
    expect(Object.keys(celSchema.properties).sort()).toEqual(["code", "dag", "kleur", "zeker"]);
  });

  it("biedt het model precies de kleuren uit de kern aan", () => {
    expect(celSchema.properties["kleur"]?.["enum"]).toEqual([...KLEUREN]);
  });

  it("gebruikt niets wat gestructureerde uitvoer niet ondersteunt", () => {
    const tekst = JSON.stringify(LEZING_SCHEMA);

    for (const sleutel of ["minimum", "maximum", "multipleOf", "minLength", "maxLength", "minItems", "maxItems"]) {
      expect(tekst).not.toContain(`"${sleutel}"`);
    }
  });

  it("beschrijft elk veld voor het model", () => {
    for (const veld of Object.values(schema.properties)) expect(veld["description"]).toBeTypeOf("string");
    for (const veld of Object.values(celSchema.properties)) expect(veld["description"]).toBeTypeOf("string");
  });
});

describe("van lezing tot plan met de echte codes", () => {
  const echt = leesConfig(
    JSON.parse(readFileSync(new URL("../../config/rooster.json", import.meta.url), "utf8")),
  );

  const KLEUR: Record<string, string> = { V074: "roze", D132: "blauw", F: "geel", FR: "geel", "-": "wit" };

  /** Een verzonnen februari 2027: vier weken met vroege en late shiften, een F, een FR, streepjes en lege cellen. */
  function februari(): Cel[] {
    const week = ["V074", "V074", "D132", "D132", null, "-", "-"];
    const cellen: Cel[] = [];
    for (let dag = 1; dag <= 28; dag += 1) {
      let code = week[(dag - 1) % 7] ?? null;
      if (dag === 10) code = "F";
      if (dag === 18) code = "FR";
      cellen.push(cel(dag, code, code === null ? "wit" : (KLEUR[code] ?? "anders")));
    }
    return cellen;
  }

  function plan(cellen: Cel[]) {
    const ruw = { rijGevonden: true, maand: 2, jaar: 2027, kopZeker: true, cellen };
    return planRooster(lezingNaarInvoer(ruw, echt), echt);
  }

  it("geeft een volledig plan voor een maand met de juiste kleuren", () => {
    const resultaat = plan(februari());

    expect(resultaat.volledig).toBe(true);
    expect(resultaat.dagen).toHaveLength(28);
    expect(resultaat.meldingen).toEqual([]);
    expect(resultaat.dagen.filter((dag) => dag.status === "shift")).toHaveLength(14);
    expect(resultaat.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2027-02-01T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-02-01T05:10:00+01:00" },
    });
    expect(resultaat.dagen[2]).toMatchObject({
      status: "shift",
      einde: "2027-02-03T21:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-02-03T09:00:00+01:00" },
    });
  });

  it("vangt een vroege shift op die als lege cel gelezen is", () => {
    const cellen = februari();
    cellen[0] = cel(1, null, "roze");
    const resultaat = plan(cellen);
    const eerste = resultaat.dagen[0];

    expect(resultaat.volledig).toBe(false);
    expect(eerste).toEqual({
      status: "onzeker",
      datum: "2027-02-01",
      invoer: [{ datum: "2027-02-01", code: null }],
      redenen: [
        {
          code: "twijfel_bij_lezen",
          uitleg:
            "De cel is roze, maar een lege cel hoort wit te zijn. Kijk na of de lezing voor 2027-02-01 klopt.",
        },
      ],
      voorstel: { status: "vrij", datum: "2027-02-01", code: "" },
    });
    expect(resultaat.dagen.filter((dag) => dag.status === "onzeker")).toHaveLength(1);
  });

  it("vangt een late shift op die als vroege gelezen is", () => {
    const cellen = februari();
    cellen[2] = cel(3, "V074", "blauw");
    const derde = plan(cellen).dagen[2];

    expect(derde?.status).toBe("onzeker");
    expect(derde?.status === "onzeker" && derde.redenen[0]?.uitleg).toMatch(
      /^De cel is blauw, maar V074 hoort roze te zijn\./,
    );
  });

  it("meldt een cel die het model oversloeg als ontbrekende dag", () => {
    const cellen = februari().filter((_, index) => index !== 6);
    const zevende = plan(cellen).dagen[6];

    expect(zevende?.status === "onzeker" && zevende.redenen.map((reden) => reden.code)).toEqual([
      "ontbreekt",
    ]);
  });

  it("meldt dag 29 in een februari van 28 dagen als ongeldige datum", () => {
    const resultaat = plan([...februari(), cel(29, "V074", "roze")]);
    const laatste = resultaat.dagen.at(-1);

    expect(resultaat.dagen).toHaveLength(29);
    expect(laatste?.status === "onzeker" && laatste.redenen.map((reden) => reden.code)).toEqual([
      "ongeldige_datum",
    ]);
  });
});
