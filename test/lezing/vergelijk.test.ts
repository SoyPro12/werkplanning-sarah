import { describe, expect, it } from "vitest";
import { planRooster } from "../../src/kern/planning.js";
import type { RoosterConfig, RoosterInvoer } from "../../src/kern/types.js";
import { LeesFout } from "../../src/lezing/lezing.js";
import type { GelezenDag } from "../../src/lezing/lezing.js";
import { voegLezingenSamen } from "../../src/lezing/vergelijk.js";
import { demo } from "../kern/demo.js";

/** De demo-config waarin een lege cel en een streepje allebei een vrije dag zijn. */
function demoMetStreepje(): RoosterConfig {
  return {
    ...demo,
    legeCel: "vrij",
    codes: { ...demo.codes, "-": { soort: "vrij" } },
  };
}

/** Een verzonnen week in februari 2027. */
function week(dagen: GelezenDag[]): RoosterInvoer & { dagen: GelezenDag[] } {
  return { periode: { van: "2027-02-01", tot: "2027-02-03" }, dagen };
}

function dag(nummer: number, code: string | null, extra: Partial<GelezenDag> = {}): GelezenDag {
  return { datum: `2027-02-0${nummer}`, code, zeker: true, ...extra };
}

function gooitCode(actie: () => unknown): string {
  try {
    actie();
  } catch (fout) {
    if (fout instanceof LeesFout) return fout.code;
    throw fout;
  }
  throw new Error("Er is geen LeesFout gegooid.");
}

describe("voegLezingenSamen: de lezingen zijn het eens", () => {
  it("geeft de dagen terug als beide lezingen hetzelfde zeggen", () => {
    const a = week([dag(1, "V"), dag(2, null), dag(3, "L")]);
    const b = week([dag(1, "V"), dag(2, null), dag(3, "L")]);
    expect(voegLezingenSamen(a, b)).toEqual(a);
  });

  it("telt hoofdletters en witruimte niet mee, en houdt de code van de eerste lezing", () => {
    const samen = voegLezingenSamen(week([dag(1, "V")]), week([dag(1, " v ")]));
    expect(samen.dagen).toEqual([dag(1, "V")]);
  });

  it.each([
    [null, ""],
    [null, "  "],
    ["", null],
  ])("ziet een lege cel (%j) en lege tekst (%j) als hetzelfde", (links, rechts) => {
    const samen = voegLezingenSamen(week([dag(1, links)]), week([dag(1, rechts)]));
    expect(samen.dagen).toHaveLength(1);
    expect(samen.dagen[0]?.conflict).toBeUndefined();
  });

  it.each([
    [true, true, true],
    [true, false, false],
    [false, true, false],
    [false, false, false],
  ])("is alleen zeker als beide lezingen zeker zijn (%j en %j)", (links, rechts, verwacht) => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: links })]),
      week([dag(1, "V", { zeker: rechts })]),
    );
    expect(samen.dagen[0]?.zeker).toBe(verwacht);
    expect(samen.dagen[0]?.conflict).toBeUndefined();
  });

  it("houdt een conflict uit de eerste lezing", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { conflict: "De cel is wit." })]),
      week([dag(1, "V")]),
    );
    expect(samen.dagen[0]?.conflict).toBe("De cel is wit.");
  });

  it("houdt een conflict uit de tweede lezing", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V")]),
      week([dag(1, "V", { conflict: "De cel is geel." })]),
    );
    expect(samen.dagen[0]?.conflict).toBe("De cel is geel.");
  });

  it("neemt een bevestiging uit een lezing nooit over", () => {
    // Alleen Sarah of Jonas bevestigt een dag. Kwam het veld mee, dan hief de kern de twijfel op.
    const a = week([dag(1, "V", { zeker: false, bevestigd: true }), dag(2, "V", { bevestigd: true })]);
    const b = week([dag(1, "V", { zeker: false, bevestigd: true }), dag(2, "L", { bevestigd: true })]);
    for (const samen of voegLezingenSamen(a, b).dagen) expect(samen).not.toHaveProperty("bevestigd");
    const zonderA = week([dag(1, "V", { bevestigd: true })]);
    const leeg = week([]);
    for (const samen of voegLezingenSamen(zonderA, leeg).dagen) expect(samen).not.toHaveProperty("bevestigd");
  });

  it("sorteert de dagen op datum", () => {
    const samen = voegLezingenSamen(
      week([dag(3, "L"), dag(1, "V"), dag(2, null)]),
      week([dag(2, null), dag(3, "L"), dag(1, "V")]),
    );
    expect(samen.dagen.map((d) => d.datum)).toEqual(["2027-02-01", "2027-02-02", "2027-02-03"]);
  });

  it("laat de twee lezingen zelf ongemoeid", () => {
    const a = week([dag(1, "V"), dag(2, "L")]);
    const b = week([dag(1, "L"), dag(2, "L", { zeker: false })]);
    const kopieA = structuredClone(a);
    const kopieB = structuredClone(b);
    voegLezingenSamen(a, b);
    expect(a).toEqual(kopieA);
    expect(b).toEqual(kopieB);
  });
});

describe("voegLezingenSamen: de kleur als derde signaal", () => {
  it("maakt een dag zeker als beide lezingen dezelfde code zien en de kleur telkens past", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: false, kleurKlopt: true })]),
      week([dag(1, "V", { zeker: false, kleurKlopt: true })]),
    );
    expect(samen.dagen).toEqual([dag(1, "V")]);
  });

  it("maakt een dag zeker als de ene lezing zeker is en de kleur de twijfel van de andere steunt", () => {
    const samen = voegLezingenSamen(week([dag(1, "V")]), week([dag(1, "V", { zeker: false, kleurKlopt: true })]));
    expect(samen.dagen[0]?.zeker).toBe(true);
  });

  const steun: Partial<GelezenDag> = { zeker: false, kleurKlopt: true };
  it.each<[Partial<GelezenDag>, Partial<GelezenDag>]>([
    [steun, { zeker: false }],
    [{ zeker: false }, steun],
    [{ zeker: false }, { zeker: false }],
    [{ zeker: true }, { zeker: false }],
  ])("laat de twijfel staan als de kleur een lezing met twijfel niet steunt (%j, %j)", (links, rechts) => {
    const samen = voegLezingenSamen(week([dag(1, "V", links)]), week([dag(1, "V", rechts)]));
    expect(samen.dagen[0]?.zeker).toBe(false);
  });

  it("geeft nog altijd een conflict als de lezingen een andere code zien, ook met passende kleuren", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: false, kleurKlopt: true })]),
      week([dag(1, "L", { zeker: false, kleurKlopt: true })]),
    );
    expect(samen.dagen[0]?.zeker).toBe(false);
    expect(samen.dagen[0]?.conflict).toContain("de lezingen verschillen");
  });

  it("maakt een dag die in één lezing ontbreekt nooit zeker", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: false, kleurKlopt: true }), dag(2, "L")]),
      week([dag(2, "L")]),
    );
    expect(samen.dagen[0]).toMatchObject({ zeker: false, conflict: expect.any(String) });
  });

  it("geeft het teken van de kleur niet door aan de kern", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: false, kleurKlopt: true }), dag(2, "L", { zeker: false, kleurKlopt: true })]),
      week([dag(1, "V", { zeker: false, kleurKlopt: true }), dag(2, "X")]),
    );
    for (const d of samen.dagen) expect(d).not.toHaveProperty("kleurKlopt");
  });

  it("neemt een bevestiging ook met passende kleuren niet over", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { zeker: false, kleurKlopt: true, bevestigd: true })]),
      week([dag(1, "V", { zeker: false, kleurKlopt: true })]),
    );
    expect(samen.dagen[0]).not.toHaveProperty("bevestigd");
  });
});

describe("voegLezingenSamen: een lege cel en een streepje", () => {
  it.each([
    [null, "-"],
    ["-", null],
    ["", " - "],
  ])("ziet %j en %j als hetzelfde als de config beide vrij maakt", (links, rechts) => {
    const samen = voegLezingenSamen(week([dag(1, links)]), week([dag(1, rechts)]), demoMetStreepje());
    expect(samen.dagen).toEqual([dag(1, links)]);
  });

  it("laat de twijfel staan: gelijk tellen maakt een dag niet zekerder", () => {
    const samen = voegLezingenSamen(
      week([dag(1, null, { zeker: false })]),
      week([dag(1, "-")]),
      demoMetStreepje(),
    );
    expect(samen.dagen[0]).toEqual(dag(1, null, { zeker: false }));
  });

  it("geeft een conflict zonder config", () => {
    const samen = voegLezingenSamen(week([dag(1, null)]), week([dag(1, "-")]));
    expect(samen.dagen[0]?.conflict).toContain("de ene keer een lege cel, de andere keer -");
  });

  it("geeft een conflict als een lege cel volgens de config onzeker is", () => {
    const config = { ...demoMetStreepje(), legeCel: "onzeker" as const };
    const samen = voegLezingenSamen(week([dag(1, null)]), week([dag(1, "-")]), config);
    expect(samen.dagen[0]?.conflict).toBeDefined();
  });

  it("geeft een conflict als het streepje volgens de config geen vrije dag is", () => {
    const config = demoMetStreepje();
    config.codes["-"] = { soort: "shift", type: "vroeg", begin: "07:00", einde: "15:00" };
    const samen = voegLezingenSamen(week([dag(1, null)]), week([dag(1, "-")]), config);
    expect(samen.dagen[0]?.conflict).toBeDefined();
  });

  it("geeft een conflict als de config geen streepje kent", () => {
    const config = { ...demo, legeCel: "vrij" as const };
    const samen = voegLezingenSamen(week([dag(1, null)]), week([dag(1, "-")]), config);
    expect(samen.dagen[0]?.conflict).toBeDefined();
  });

  it("blijft een lege cel en een vrije code met een andere naam uit elkaar houden", () => {
    const samen = voegLezingenSamen(week([dag(1, null)]), week([dag(1, "X")]), demoMetStreepje());
    expect(samen.dagen[0]?.conflict).toBeDefined();
  });
});

describe("voegLezingenSamen: de lezingen verschillen", () => {
  it("geeft een conflict dat beide codes noemt", () => {
    const samen = voegLezingenSamen(week([dag(1, "V")]), week([dag(1, "L")]));
    expect(samen.dagen).toHaveLength(1);
    expect(samen.dagen[0]?.conflict).toBe(
      "De foto is twee keer gelezen en de lezingen verschillen: de ene keer V, de andere keer L.",
    );
  });

  it("noemt een lege cel bij haar naam", () => {
    const samen = voegLezingenSamen(week([dag(1, "V")]), week([dag(1, null)]));
    expect(samen.dagen[0]?.conflict).toBe(
      "De foto is twee keer gelezen en de lezingen verschillen: de ene keer V, de andere keer een lege cel.",
    );
  });

  it("schrijft de codes in hoofdletters en zonder witruimte in het conflict", () => {
    const samen = voegLezingenSamen(week([dag(1, " v ")]), week([dag(1, "l")]));
    expect(samen.dagen[0]?.conflict).toContain("de ene keer V, de andere keer L.");
  });

  it("vervangt een kleurconflict door het verschil tussen de lezingen", () => {
    const samen = voegLezingenSamen(
      week([dag(1, "V", { conflict: "De cel is wit." })]),
      week([dag(1, "L")]),
    );
    expect(samen.dagen[0]?.conflict).toContain("de lezingen verschillen");
  });

  it("geeft een conflict als de dag in de tweede lezing ontbreekt", () => {
    const samen = voegLezingenSamen(week([dag(1, "V"), dag(2, "L")]), week([dag(1, "V")]));
    expect(samen.dagen).toEqual([
      dag(1, "V"),
      dag(2, "L", {
        zeker: false,
        conflict: "De foto is twee keer gelezen en de lezingen komen voor deze dag niet overeen.",
      }),
    ]);
  });

  it("geeft een conflict als de dag in de eerste lezing ontbreekt", () => {
    const samen = voegLezingenSamen(week([dag(1, "V")]), week([dag(1, "V"), dag(2, "L")]));
    expect(samen.dagen[1]).toEqual(
      dag(2, "L", {
        zeker: false,
        conflict: "De foto is twee keer gelezen en de lezingen komen voor deze dag niet overeen.",
      }),
    );
  });

  it("geeft elke cel een conflict als een dag in een lezing twee keer voorkomt", () => {
    const samen = voegLezingenSamen(week([dag(1, "V"), dag(1, "V")]), week([dag(1, "V")]));
    expect(samen.dagen).toHaveLength(2);
    expect(samen.dagen.every((d) => d.conflict !== undefined && !d.zeker)).toBe(true);
  });

  it("geeft elke cel een conflict als een dag in beide lezingen twee keer voorkomt", () => {
    const dubbel = week([dag(1, "V"), dag(1, "V")]);
    const samen = voegLezingenSamen(dubbel, structuredClone(dubbel));
    expect(samen.dagen).toHaveLength(2);
    expect(samen.dagen.every((d) => d.conflict !== undefined)).toBe(true);
  });

  it.each([
    [{ van: "2027-03-01", tot: "2027-02-03" }],
    [{ van: "2027-02-01", tot: "2027-02-28" }],
  ])("weigert twee lezingen met een andere periode (%j)", (periode) => {
    const a = week([dag(1, "V")]);
    const b = { ...week([dag(1, "V")]), periode };
    expect(gooitCode(() => voegLezingenSamen(a, b))).toBe("lezingen_verschillen");
  });

  it("zegt in de melding niet wat er gelezen is", () => {
    const a = week([dag(1, "V")]);
    const b = { ...week([dag(1, "V")]), periode: { van: "2027-03-01", tot: "2027-03-31" } };
    expect(() => voegLezingenSamen(a, b)).toThrow(
      "De foto is twee keer gelezen en de lezingen zagen een andere maand.",
    );
  });
});

describe("voegLezingenSamen met de kern", () => {
  const config = demo;

  it("geeft een volledig plan als de lezingen het eens zijn", () => {
    const a = week([dag(1, "V"), dag(2, "X"), dag(3, "L")]);
    const plan = planRooster(voegLezingenSamen(a, structuredClone(a)), config);
    expect(plan.volledig).toBe(true);
    expect(plan.dagen.map((d) => d.status)).toEqual(["shift", "vrij", "shift"]);
  });

  it("maakt een dag waarover de lezingen verschillen onzeker, zonder voorstel", () => {
    const a = week([dag(1, "V"), dag(2, "X"), dag(3, "L")]);
    const b = week([dag(1, "V"), dag(2, "V"), dag(3, "L")]);
    const plan = planRooster(voegLezingenSamen(a, b), config);
    const tweede = plan.dagen[1];
    expect(tweede?.status).toBe("onzeker");
    if (tweede?.status !== "onzeker") return;
    expect(tweede.redenen.map((r) => r.code)).toEqual(["lezing_spreekt_zich_tegen"]);
    expect(tweede.voorstel).toBeUndefined();
    expect(plan.dagen[0]?.status).toBe("shift");
    expect(plan.dagen[2]?.status).toBe("shift");
  });

  it("geeft een voorstel als beide lezingen dezelfde code zien en er één twijfelt", () => {
    const a = week([dag(1, "V", { zeker: false }), dag(2, "X"), dag(3, "L")]);
    const b = week([dag(1, "V"), dag(2, "X"), dag(3, "L")]);
    const plan = planRooster(voegLezingenSamen(a, b), config);
    const eerste = plan.dagen[0];
    expect(eerste?.status).toBe("onzeker");
    if (eerste?.status !== "onzeker") return;
    expect(eerste.redenen.map((r) => r.code)).toEqual(["twijfel_bij_lezen"]);
    expect(eerste.voorstel?.status).toBe("shift");
  });
});
