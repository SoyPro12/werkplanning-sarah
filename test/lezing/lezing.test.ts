import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leesConfig } from "../../src/kern/config.js";
import { KLEUREN } from "../../src/kern/kleur.js";
import { planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, RoosterConfig, RoosterPlan } from "../../src/kern/types.js";
import { LEZING_SCHEMA, LeesFout, lezingNaarInvoer } from "../../src/lezing/lezing.js";
import { demo, demoRuw } from "../kern/demo.js";

/** De verzonnen config uit demo.ts, met een kleur voor elke code en voor de lege cel. */
function configMetKleuren(): RoosterConfig {
  const ruw = demoRuw();
  ruw["legeCel"] = "vrij";
  ruw["legeCelKleur"] = "wit";
  ruw["codes"] = {
    V: { type: "vroeg", begin: "07:00", einde: "15:00", kleur: "roze" },
    L: { type: "laat", begin: "13:00", einde: "21:00", kleur: "blauw" },
    N: { type: "nacht", begin: "21:00", einde: "07:00", kleur: "paars" },
    D: { type: "dag", begin: "09:00", einde: "17:00", kleur: "groen" },
    X: { type: "vrij", kleur: "geel" },
    Y: { type: "vrij", kleur: "geel" },
    "-": { type: "vrij", kleur: "wit" },
  };
  return leesConfig(ruw);
}

const config = configMetKleuren();

type Cel = { dag: unknown; kleur: unknown; code: unknown; zeker: unknown };

function cel(dag: number, code: string | null, kleur: string, zeker = true): Cel {
  return { dag, kleur, code, zeker };
}

/** Dertig lege witte cellen: een volledige juni. */
function juni(): Cel[] {
  return Array.from({ length: 30 }, (_, index) => cel(index + 1, null, "wit"));
}

/** Een volledige juni waarin de gegeven cellen de lege cel van hun dag vervangen. */
function juniMet(...cellen: Cel[]): Cel[] {
  const maand = juni();
  for (const nieuw of cellen) maand[(nieuw.dag as number) - 1] = nieuw;
  return maand;
}

/** Een lezing van juni 2027 met de gegeven cellen. */
function lezing(cellen: unknown = juni(), extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    rijGevonden: true,
    rijZeker: true,
    maand: 6,
    jaar: 2027,
    kopZeker: true,
    cellen,
    ...extra,
  };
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

/** De invoer voor één dag van juni, uit een volledige maand met die ene cel. */
function dagVan(nieuw: Cel, metConfig: RoosterConfig = config): DagInvoer | undefined {
  const { dagen } = lezingNaarInvoer(lezing(juniMet(nieuw)), metConfig);
  return dagen[(nieuw.dag as number) - 1];
}

/** Een volledige maand van lege witte cellen met het gegeven aantal dagen. */
function maandVan(aantal: number): Cel[] {
  return Array.from({ length: aantal }, (_, index) => cel(index + 1, null, "wit"));
}

describe("lezingNaarInvoer: de periode", () => {
  it.each([
    [6, 2027, 30, "2027-06-01", "2027-06-30"],
    [11, 2026, 30, "2026-11-01", "2026-11-30"],
    [12, 2026, 31, "2026-12-01", "2026-12-31"],
    [1, 2027, 31, "2027-01-01", "2027-01-31"],
    [2, 2027, 28, "2027-02-01", "2027-02-28"],
    [2, 2028, 29, "2028-02-01", "2028-02-29"],
    [2, 2000, 29, "2000-02-01", "2000-02-29"],
    [12, 2099, 31, "2099-12-01", "2099-12-31"],
  ])("maakt van maand %i in %i met %i cellen de periode %s tot %s", (maand, jaar, aantal, van, tot) => {
    const invoer = lezingNaarInvoer(lezing(maandVan(aantal), { maand, jaar }), config);

    expect(invoer.periode).toEqual({ van, tot });
    expect(invoer.dagen).toHaveLength(aantal);
  });
});

describe("lezingNaarInvoer: een cel", () => {
  it("zet het dagnummer om in een datum van de gelezen maand", () => {
    const { dagen } = lezingNaarInvoer(
      lezing(juniMet(cel(1, "V", "roze"), cel(9, "L", "blauw"), cel(30, "X", "geel"))),
      config,
    );

    expect(dagen[0]).toEqual({ datum: "2027-06-01", code: "V", zeker: true });
    expect(dagen[8]).toEqual({ datum: "2027-06-09", code: "L", zeker: true });
    expect(dagen[29]).toEqual({ datum: "2027-06-30", code: "X", zeker: true });
  });

  it("geeft een lege cel door als code null", () => {
    expect(dagVan(cel(5, null, "wit"))).toEqual({ datum: "2027-06-05", code: null, zeker: true });
  });

  it("geeft de code ongewijzigd door, ook in kleine letters of met spaties", () => {
    expect(dagVan(cel(5, " v ", "roze"))).toEqual({ datum: "2027-06-05", code: " v ", zeker: true });
  });

  it.each(["-", "–", "—", "−", "‐", "‑", " – "])("leest het streepje %j als de code -", (streepje) => {
    expect(dagVan(cel(5, streepje, "wit"))).toEqual({ datum: "2027-06-05", code: "-", zeker: true });
  });

  it("laat een streepje binnen een langere code met rust", () => {
    expect(dagVan(cel(5, "A–B", "wit"))?.code).toBe("A–B");
  });

  it("houdt de volgorde van de cellen", () => {
    const cellen = [...juni()].reverse();
    const { dagen } = lezingNaarInvoer(lezing(cellen), config);

    expect(dagen[0]?.datum).toBe("2027-06-30");
    expect(dagen[29]?.datum).toBe("2027-06-01");
  });

  it("geeft een dubbele dag twee keer door", () => {
    const { dagen } = lezingNaarInvoer(lezing([...juni(), cel(4, "L", "blauw")]), config);

    expect(dagen.filter((dag) => dag.datum === "2027-06-04")).toHaveLength(2);
  });

  it("geeft een maand met een gat in het midden door: de kern meldt de dag die ontbreekt", () => {
    const cellen = juni().filter((_, index) => index !== 11);
    const { dagen } = lezingNaarInvoer(lezing(cellen), config);

    expect(dagen).toHaveLength(29);
    expect(dagen.some((dag) => dag.datum === "2027-06-12")).toBe(false);
  });

  it("houdt de twijfel van het model", () => {
    expect(dagVan(cel(5, "V", "roze", false))).toMatchObject({
      datum: "2027-06-05",
      code: "V",
      zeker: false,
    });
  });

  it("neemt geen andere velden van het model over", () => {
    const dag = dagVan({ ...cel(5, "V", "roze"), bevestigd: true, conflict: "x" } as Cel);

    expect(dag).toEqual({ datum: "2027-06-05", code: "V", zeker: true });
  });

  it("leest een kleur met hoofdletters als dezelfde kleur", () => {
    expect(dagVan(cel(5, "V", "Roze"))).toEqual({ datum: "2027-06-05", code: "V", zeker: true });
    expect(dagVan(cel(5, "V", "ROZE"))).toEqual({ datum: "2027-06-05", code: "V", zeker: true });
  });
});

describe("lezingNaarInvoer: de kleurcontrole", () => {
  it("meldt een tegenspraak als de kleur de code tegenspreekt, met de code die wel die kleur heeft", () => {
    expect(dagVan(cel(5, "V", "blauw"))).toEqual({
      datum: "2027-06-05",
      code: "V",
      zeker: true,
      conflict: "De cel is blauw, maar V hoort roze te zijn. Blauw is de kleur van L.",
    });
  });

  it("meldt een lege cel met een kleur: daar kan een shift gemist zijn", () => {
    expect(dagVan(cel(5, null, "roze"))).toEqual({
      datum: "2027-06-05",
      code: null,
      zeker: true,
      conflict: "De cel is roze, maar een lege cel hoort wit te zijn. Roze is de kleur van V.",
    });
  });

  it("meldt een streepje met de kleur van een shift", () => {
    expect(dagVan(cel(5, "–", "paars"))?.conflict).toBe(
      "De cel is paars, maar - hoort wit te zijn. Paars is de kleur van N.",
    );
  });

  it("meldt een vrije code met de kleur van een shift", () => {
    expect(dagVan(cel(5, "X", "roze"))?.conflict).toBe(
      "De cel is roze, maar X hoort geel te zijn. Roze is de kleur van V.",
    );
  });

  it("noemt alle codes met die kleur", () => {
    expect(dagVan(cel(5, "V", "geel"))?.conflict).toBe(
      "De cel is geel, maar V hoort roze te zijn. Geel is de kleur van X en Y.",
    );
  });

  it("noemt de lege cel en het streepje als de cel hun kleur heeft", () => {
    expect(dagVan(cel(5, "V", "wit"))?.conflict).toBe(
      "De cel is wit, maar V hoort roze te zijn. Wit is de kleur van - en een lege cel.",
    );
  });

  it("geeft geen tip bij een kleur die bij geen enkele code hoort", () => {
    expect(dagVan(cel(5, "V", "oranje"))?.conflict).toBe(
      "De cel is oranje, maar V hoort roze te zijn.",
    );
    expect(dagVan(cel(5, "V", "anders"))?.conflict).toBe(
      "De cel is anders, maar V hoort roze te zijn.",
    );
  });

  it("behandelt een code met alleen witruimte als een lege cel", () => {
    expect(dagVan(cel(5, "  ", "blauw"))?.conflict).toMatch(
      /^De cel is blauw, maar een lege cel hoort wit te zijn\./,
    );
    expect(dagVan(cel(5, "  ", "wit"))).toEqual({ datum: "2027-06-05", code: "  ", zeker: true });
  });

  it("vergelijkt de code zoals de kern haar leest: bijgesneden en in hoofdletters", () => {
    expect(dagVan(cel(5, " v ", "roze"))).not.toHaveProperty("conflict");
    expect(dagVan(cel(5, " v ", "geel"))?.conflict).toMatch(/^De cel is geel, maar V hoort roze te zijn\./);
  });

  it("vergelijkt de kleur zonder op hoofdletters te letten", () => {
    expect(dagVan(cel(5, "V", "Blauw"))?.conflict).toMatch(/^De cel is blauw, maar V hoort roze/);
  });

  it("laat twee codes met dezelfde kleur elk in hun eigen kleur toe", () => {
    expect(dagVan(cel(5, "X", "geel"))).not.toHaveProperty("conflict");
    expect(dagVan(cel(5, "Y", "geel"))).not.toHaveProperty("conflict");
  });

  it("slaat de controle over bij een code die niet in de config staat", () => {
    expect(dagVan(cel(5, "ZZ9", "roze"))).toEqual({ datum: "2027-06-05", code: "ZZ9", zeker: true });
    expect(dagVan(cel(5, "constructor", "roze"))).not.toHaveProperty("conflict");
    expect(dagVan(cel(5, "__proto__", "roze"))).not.toHaveProperty("conflict");
  });

  it("slaat de controle over met een config zonder kleuren", () => {
    const zonder = { ...demo, legeCel: "vrij" as const };

    expect(dagVan(cel(5, null, "roze"), zonder)).toEqual({
      datum: "2027-06-05",
      code: null,
      zeker: true,
    });
    expect(dagVan(cel(5, "V", "blauw"), zonder)).toEqual({
      datum: "2027-06-05",
      code: "V",
      zeker: true,
    });
  });

  it("maakt een dag nooit zekerder: twijfel van het model blijft bij een juiste kleur", () => {
    expect(dagVan(cel(5, "V", "roze", false))).toEqual({
      datum: "2027-06-05",
      code: "V",
      zeker: false,
      kleurKlopt: true,
    });
  });

  it("noteert bij twijfel dat de kleur bij een lege cel past", () => {
    expect(dagVan(cel(5, null, "wit", false))).toEqual({
      datum: "2027-06-05",
      code: null,
      zeker: false,
      kleurKlopt: true,
    });
  });

  it("noteert bij twijfel dat de kleur bij een streepje past", () => {
    expect(dagVan(cel(5, "-", "wit", false))).toMatchObject({ code: "-", zeker: false, kleurKlopt: true });
  });

  it("noteert de kleur niet bij een lezing zonder twijfel: daar voegt ze niets toe", () => {
    expect(dagVan(cel(5, "V", "roze"))).not.toHaveProperty("kleurKlopt");
  });

  it("noteert de kleur niet als ze de code tegenspreekt", () => {
    const dag = dagVan(cel(5, "V", "blauw", false));
    expect(dag).not.toHaveProperty("kleurKlopt");
    expect(dag?.conflict).toBeDefined();
  });

  it("noteert de kleur niet bij een code die niet in de config staat", () => {
    expect(dagVan(cel(5, "ZZ9", "roze", false))).not.toHaveProperty("kleurKlopt");
    expect(dagVan(cel(5, "__proto__", "roze", false))).not.toHaveProperty("kleurKlopt");
  });

  it("noteert de kleur niet met een config zonder kleuren", () => {
    const zonder = { ...demo, legeCel: "vrij" as const };
    expect(dagVan(cel(5, "V", "roze", false), zonder)).not.toHaveProperty("kleurKlopt");
    expect(dagVan(cel(5, null, "wit", false), zonder)).not.toHaveProperty("kleurKlopt");
  });

  it("houdt de twijfel van het model naast een tegenspraak", () => {
    expect(dagVan(cel(5, "V", "geel", false))).toMatchObject({ zeker: false, conflict: expect.any(String) });
  });
});

describe("lezingNaarInvoer: dagen die niet bij de maand passen", () => {
  it("weigert een lezing zonder cellen", () => {
    expect(foutcode(lezing([]))).toBe("dagen_passen_niet");
  });

  it("weigert dag 31 in een maand van 30 dagen", () => {
    expect(foutcode(lezing([...juni(), cel(31, "V", "roze")]))).toBe("dagen_passen_niet");
  });

  it("weigert een maand van 30 dagen waarvan de laatste dag ontbreekt", () => {
    expect(foutcode(lezing(juni().slice(0, 29)))).toBe("dagen_passen_niet");
  });

  it("weigert 31 cellen onder een kop die februari zegt", () => {
    expect(foutcode(lezing(maandVan(31), { maand: 2 }))).toBe("dagen_passen_niet");
  });

  it("weigert 28 cellen onder een kop die januari zegt", () => {
    expect(foutcode(lezing(maandVan(28), { maand: 1 }))).toBe("dagen_passen_niet");
  });

  it("weigert 29 cellen in februari van een gewoon jaar en aanvaardt ze in een schrikkeljaar", () => {
    expect(foutcode(lezing(maandVan(29), { maand: 2, jaar: 2027 }))).toBe("dagen_passen_niet");
    expect(() => lezingNaarInvoer(lezing(maandVan(29), { maand: 2, jaar: 2028 }), config)).not.toThrow();
  });

  it("zegt in de melding hoeveel dagen de maand heeft en welke dag gelezen is", () => {
    expect(() => lezingNaarInvoer(lezing([...juni(), cel(31, "V", "roze")]), config)).toThrow(
      /30 dagen.*31/,
    );
  });
});

describe("lezingNaarInvoer: een antwoord in de verkeerde vorm", () => {
  it.each([null, undefined, "tekst", 3, [[]], true])("weigert %j als antwoord", (ruw) => {
    expect(foutcode(ruw)).toBe("vorm");
  });

  it.each(["rijGevonden", "rijZeker", "maand", "jaar", "kopZeker", "cellen"])(
    "weigert een antwoord zonder het veld %s",
    (veld) => {
      const ruw = lezing();
      delete ruw[veld];

      expect(foutcode(ruw)).toBe("vorm");
    },
  );

  it.each([
    ["rijGevonden", "ja"],
    ["rijGevonden", null],
    ["rijZeker", "ja"],
    ["rijZeker", null],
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
    expect(foutcode(lezing(juni(), { [veld]: waarde }))).toBe("vorm");
  });

  it("meldt een fout in de vorm voor een rij die niet gevonden is", () => {
    expect(foutcode(lezing(null, { rijGevonden: false }))).toBe("vorm");
    expect(foutcode(lezing(juni(), { rijGevonden: false, kopZeker: "nee" }))).toBe("vorm");
  });

  it("weigert meer dan 62 cellen", () => {
    const cellen = [...juni(), ...juni(), cel(1, null, "wit"), cel(2, null, "wit")];

    expect(cellen).toHaveLength(62);
    expect(() => lezingNaarInvoer(lezing(cellen), config)).not.toThrow();
    expect(foutcode(lezing([...cellen, cel(3, null, "wit")]))).toBe("vorm");
  });

  it.each([null, "V", 3, [[cel(1, "V", "roze")]]])("weigert %j als cel", (waarde) => {
    expect(foutcode(lezing([...juni(), waarde]))).toBe("vorm");
  });

  it("weigert een lijst met een gat", () => {
    const cellen = juni();
    delete cellen[3];

    expect(foutcode(lezing(cellen))).toBe("vorm");
  });

  it.each([0, 32, -1, 1.5, "1", null, undefined, Number.NaN, Number.POSITIVE_INFINITY, 1e21])(
    "weigert %j als dagnummer",
    (dag) => {
      expect(foutcode(lezing([...juni(), { ...cel(1, "V", "roze"), dag }]))).toBe("vorm");
    },
  );

  it.each([3, undefined, true, [["V"]], {}])("weigert %j als code", (code) => {
    expect(foutcode(lezing(juniMet({ ...cel(1, "V", "roze"), code })))).toBe("vorm");
  });

  it("weigert een code van meer dan 12 tekens", () => {
    expect(dagVan(cel(1, "ABCDEFGHIJKL", "roze"))?.code).toBe("ABCDEFGHIJKL");
    expect(foutcode(lezing(juniMet(cel(1, "ABCDEFGHIJKLM", "roze"))))).toBe("vorm");
  });

  it.each(["zalm", "", null, undefined, 3])("weigert %j als kleur", (kleur) => {
    expect(foutcode(lezing(juniMet({ ...cel(1, "V", "roze"), kleur })))).toBe("vorm");
  });

  it.each(["true", 1, null, undefined])("weigert %j als zeker", (zeker) => {
    expect(foutcode(lezing(juniMet({ ...cel(1, "V", "roze"), zeker })))).toBe("vorm");
  });

  it("zegt in de melding welke cel fout is, zonder de tekst van het model te herhalen", () => {
    const ruw = lezing(juniMet({ ...cel(2, "V", "roze"), kleur: "zalmroze" }));

    expect(() => lezingNaarInvoer(ruw, config)).toThrow(/Cel 2/);
    expect(() => lezingNaarInvoer(ruw, config)).not.toThrow(/zalmroze/);
  });

  it("weigert het hele antwoord als één cel fout is", () => {
    const ruw = lezing([...juni(), { ...cel(3, "V", "roze"), dag: 0 }]);

    expect(() => lezingNaarInvoer(ruw, config)).toThrow(LeesFout);
  });
});

describe("lezingNaarInvoer: de rij en de kop", () => {
  it("weigert een lezing waarin de rij niet gevonden is", () => {
    expect(foutcode(lezing(juni(), { rijGevonden: false }))).toBe("rij_niet_gevonden");
  });

  it("weigert een lezing waarin het model twijfelt welke rij van Sarah is", () => {
    expect(foutcode(lezing(juni(), { rijZeker: false }))).toBe("rij_onzeker");
  });

  it("meldt de rij voor de kop", () => {
    expect(foutcode(lezing([], { rijGevonden: false, rijZeker: false, maand: null, jaar: null }))).toBe(
      "rij_niet_gevonden",
    );
    expect(foutcode(lezing(juni(), { rijZeker: false, maand: null, kopZeker: false }))).toBe(
      "rij_onzeker",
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
    expect(foutcode(lezing(juni(), { maand, jaar }))).toBe("kop_onleesbaar");
  });

  it("weigert een kop waaraan het model twijfelt", () => {
    expect(foutcode(lezing(juni(), { kopZeker: false }))).toBe("kop_onzeker");
  });

  it("meldt een onleesbare kop voor een onzekere kop", () => {
    expect(foutcode(lezing(juni(), { maand: null, kopZeker: false }))).toBe("kop_onleesbaar");
  });

  it("meldt de kop voor een fout in een cel en voor dagen die niet passen", () => {
    const fouteCel = [...juni(), { ...cel(1, "V", "roze"), dag: 0 }];

    expect(foutcode(lezing(fouteCel, { kopZeker: false }))).toBe("kop_onzeker");
    expect(foutcode(lezing(fouteCel, { rijGevonden: false }))).toBe("rij_niet_gevonden");
    expect(foutcode(lezing([], { kopZeker: false }))).toBe("kop_onzeker");
  });

  it("meldt een fout in een cel voor dagen die niet passen", () => {
    expect(foutcode(lezing([{ ...cel(1, "V", "roze"), dag: 0 }]))).toBe("vorm");
  });

  it("geeft een LeesFout met een melding in gewone taal", () => {
    expect(() => lezingNaarInvoer(lezing(juni(), { rijGevonden: false }), config)).toThrow(/rij/i);
    expect(() => lezingNaarInvoer(lezing(juni(), { maand: 13 }), config)).toThrow(/13/);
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
    expect(schema.required).toEqual(Object.keys(schema.properties));
    expect(Object.keys(schema.properties)).toEqual([
      "rijGevonden",
      "rijZeker",
      "maand",
      "jaar",
      "kopZeker",
      "cellen",
    ]);
  });

  it("vraagt elk veld van een cel en laat geen andere toe", () => {
    expect(celSchema.type).toBe("object");
    expect(celSchema.additionalProperties).toBe(false);
    expect(celSchema.required).toEqual(Object.keys(celSchema.properties));
  });

  it("vraagt de kleur voor de code, zodat het model de kleur niet uit de code afleidt", () => {
    expect(Object.keys(celSchema.properties)).toEqual(["dag", "kleur", "code", "zeker"]);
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

  function plan(cellen: Cel[], maand = 2): RoosterPlan {
    const ruw = { rijGevonden: true, rijZeker: true, maand, jaar: 2027, kopZeker: true, cellen };
    return planRooster(lezingNaarInvoer(ruw, echt), echt);
  }

  function redenen(resultaat: RoosterPlan, index: number): string[] {
    const dag = resultaat.dagen[index];
    return dag?.status === "onzeker" ? dag.redenen.map((reden) => reden.code) : [];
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

  it("vangt een vroege shift op die als lege cel gelezen is, zonder een vrije dag voor te stellen", () => {
    const cellen = februari();
    cellen[0] = cel(1, null, "roze");
    const resultaat = plan(cellen);

    expect(resultaat.volledig).toBe(false);
    expect(resultaat.dagen[0]).toEqual({
      status: "onzeker",
      datum: "2027-02-01",
      invoer: [{ datum: "2027-02-01", code: null }],
      redenen: [
        {
          code: "lezing_spreekt_zich_tegen",
          uitleg:
            "De cel is roze, maar een lege cel hoort wit te zijn. Roze is de kleur van V074. Kies zelf wat er op 2027-02-01 staat.",
        },
      ],
    });
    expect(resultaat.dagen.filter((dag) => dag.status === "onzeker")).toHaveLength(1);
  });

  it.each([
    ["-", "roze"],
    ["–", "blauw"],
    ["F", "roze"],
    ["FR", "blauw"],
  ])("vangt een shift op die als %s gelezen is in een cel die %s is", (code, kleur) => {
    const cellen = februari();
    cellen[0] = cel(1, code, kleur);
    const resultaat = plan(cellen);

    expect(redenen(resultaat, 0)).toEqual(["lezing_spreekt_zich_tegen"]);
    expect(resultaat.dagen[0]).not.toHaveProperty("voorstel");
  });

  it("vangt een late shift op die als vroege gelezen is, zonder de vroege voor te stellen", () => {
    const cellen = februari();
    cellen[2] = cel(3, "V074", "blauw");
    const resultaat = plan(cellen);
    const derde = resultaat.dagen[2];

    expect(redenen(resultaat, 2)).toEqual(["lezing_spreekt_zich_tegen"]);
    expect(derde).not.toHaveProperty("voorstel");
    expect(derde?.status === "onzeker" && derde.redenen[0]?.uitleg).toMatch(
      /^De cel is blauw, maar V074 hoort roze te zijn\. Blauw is de kleur van D132\./,
    );
  });

  it("meldt een cel die het model oversloeg als ontbrekende dag", () => {
    const resultaat = plan(februari().filter((_, index) => index !== 6));

    expect(redenen(resultaat, 6)).toEqual(["ontbreekt"]);
  });

  it("plant niets van een januari die onder de kop februari gelezen is", () => {
    const januari = [...februari(), cel(29, "V074", "roze"), cel(30, "V074", "roze"), cel(31, "D132", "blauw")];

    expect(() => plan(januari)).toThrow(LeesFout);
    expect(() => plan(januari, 1)).not.toThrow();
  });

  it("plant niets van een februari die onder de kop januari gelezen is", () => {
    expect(() => plan(februari(), 1)).toThrow(LeesFout);
  });
});
