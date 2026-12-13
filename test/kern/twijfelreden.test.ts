import { describe, expect, it } from "vitest";
import { InvoerFout, planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, DagPlan, RoosterInvoer } from "../../src/kern/types.js";
import { demo } from "./demo.js";

const DATUM = "2026-12-14";

function eenDag(dag: Omit<DagInvoer, "datum">): RoosterInvoer {
  return { periode: { van: DATUM, tot: DATUM }, dagen: [{ datum: DATUM, ...dag }] };
}

function enige(invoer: RoosterInvoer): DagPlan | undefined {
  return planRooster(invoer, demo).dagen[0];
}

function uitleg(plan: DagPlan | undefined): string[] {
  return plan?.status === "onzeker" ? plan.redenen.map((reden) => reden.uitleg) : [];
}

describe("twijfelReden", () => {
  const reden = "De cel is roze, maar een lege cel hoort wit te zijn.";

  it("zet de reden vooraan in de uitleg van een onzekere dag", () => {
    const plan = enige(eenDag({ code: "V", zeker: false, twijfelReden: reden }));

    expect(uitleg(plan)).toEqual([`${reden} Kijk na of de lezing voor ${DATUM} klopt.`]);
  });

  it("houdt de gewone uitleg als er geen reden is", () => {
    const plan = enige(eenDag({ code: "V", zeker: false }));

    expect(uitleg(plan)).toEqual([`De lezing voor ${DATUM} is niet zeker. Kijk na of ze klopt.`]);
  });

  it("verandert het voorstel niet", () => {
    const met = enige(eenDag({ code: "V", zeker: false, twijfelReden: reden }));
    const zonder = enige(eenDag({ code: "V", zeker: false }));

    expect(met?.status === "onzeker" && met.voorstel).toEqual(
      zonder?.status === "onzeker" && zonder.voorstel,
    );
    expect(met?.status === "onzeker" && met.voorstel?.status).toBe("shift");
  });

  it("doet niets bij een dag die zeker gelezen is", () => {
    const plan = enige(eenDag({ code: "V", zeker: true, twijfelReden: reden }));

    expect(plan?.status).toBe("shift");
  });

  it("vervalt als de dag bevestigd is", () => {
    const plan = enige(eenDag({ code: "V", zeker: false, bevestigd: true, twijfelReden: reden }));

    expect(plan?.status).toBe("shift");
  });

  it("staat ook in de uitleg van een lege cel die als vrij telt", () => {
    const config = { ...demo, legeCel: "vrij" as const };
    const plan = planRooster(eenDag({ code: null, zeker: false, twijfelReden: reden }), config)
      .dagen[0];

    expect(uitleg(plan)).toEqual([`${reden} Kijk na of de lezing voor ${DATUM} klopt.`]);
    expect(plan?.status === "onzeker" && plan.voorstel).toEqual({
      status: "vrij",
      datum: DATUM,
      code: "",
    });
  });

  it.each([3, null, true, [["tekst"]]])("weigert %j als twijfelReden", (waarde) => {
    const invoer = eenDag({ code: "V", zeker: false });
    (invoer.dagen[0] as unknown as Record<string, unknown>)["twijfelReden"] = waarde;

    expect(() => planRooster(invoer, demo)).toThrow(InvoerFout);
    expect(() => planRooster(invoer, demo)).toThrow(/twijfelReden/);
  });
});
