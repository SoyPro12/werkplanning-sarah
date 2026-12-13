import { describe, expect, it } from "vitest";
import { InvoerFout, planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, DagPlan, RoosterInvoer } from "../../src/kern/types.js";
import { demo } from "./demo.js";

const DATUM = "2026-12-14";
const CONFLICT = "De cel is roze, maar een lege cel hoort wit te zijn.";

function eenDag(dag: Omit<DagInvoer, "datum">): RoosterInvoer {
  return { periode: { van: DATUM, tot: DATUM }, dagen: [{ datum: DATUM, ...dag }] };
}

function enige(invoer: RoosterInvoer, config = demo): DagPlan | undefined {
  return planRooster(invoer, config).dagen[0];
}

describe("een lezing die zichzelf tegenspreekt", () => {
  it("maakt de dag onzeker met de tegenspraak in de uitleg", () => {
    expect(enige(eenDag({ code: "V", zeker: true, conflict: CONFLICT }))).toEqual({
      status: "onzeker",
      datum: DATUM,
      invoer: [{ datum: DATUM, code: "V" }],
      redenen: [
        {
          code: "lezing_spreekt_zich_tegen",
          uitleg: `${CONFLICT} Kies zelf wat er op ${DATUM} staat.`,
        },
      ],
    });
  });

  it("geeft geen voorstel: Sarah moet zelf kiezen", () => {
    for (const code of ["V", "X", null]) {
      const plan = enige(eenDag({ code, zeker: true, conflict: CONFLICT }), {
        ...demo,
        legeCel: "vrij",
      });

      expect(plan?.status).toBe("onzeker");
      expect(plan).not.toHaveProperty("voorstel");
    }
  });

  it("blijft onzeker als de dag ook bevestigd is", () => {
    const plan = enige(eenDag({ code: "V", zeker: true, bevestigd: true, conflict: CONFLICT }));

    expect(plan?.status).toBe("onzeker");
    expect(plan).not.toHaveProperty("voorstel");
  });

  it("geeft alleen de tegenspraak als reden, ook als het model twijfelt of de code onbekend is", () => {
    const twijfel = enige(eenDag({ code: "V", zeker: false, conflict: CONFLICT }));
    const onbekend = enige(eenDag({ code: "ZZ9", zeker: true, conflict: CONFLICT }));

    for (const plan of [twijfel, onbekend]) {
      expect(plan?.status === "onzeker" && plan.redenen.map((reden) => reden.code)).toEqual([
        "lezing_spreekt_zich_tegen",
      ]);
    }
  });

  it("gaat voor op de regel voor een lege cel", () => {
    const plan = enige(eenDag({ code: null, zeker: true, conflict: CONFLICT }));

    expect(plan?.status === "onzeker" && plan.redenen.map((reden) => reden.code)).toEqual([
      "lezing_spreekt_zich_tegen",
    ]);
  });

  it("telt niet mee als shift bij de controle van opeenvolgende dagen", () => {
    // Een nachtshift die botst met de vroege shift van de dag erna. Met een
    // tegenspraak op de nacht is er geen shift om mee te botsen.
    const invoer: RoosterInvoer = {
      periode: { van: "2026-12-14", tot: "2026-12-15" },
      dagen: [
        { datum: "2026-12-14", code: "N", zeker: true, conflict: CONFLICT },
        { datum: "2026-12-15", code: "V", zeker: true },
      ],
    };
    const plan = planRooster(invoer, demo);

    expect(plan.dagen[1]?.status).toBe("shift");
  });

  it("laat het plan niet volledig zijn", () => {
    expect(planRooster(eenDag({ code: "V", zeker: true, conflict: CONFLICT }), demo).volledig).toBe(
      false,
    );
  });

  it.each([3, null, true, [["tekst"]], "", "   "])("weigert %j als conflict", (waarde) => {
    const invoer = eenDag({ code: "V", zeker: true });
    (invoer.dagen[0] as unknown as Record<string, unknown>)["conflict"] = waarde;

    expect(() => planRooster(invoer, demo)).toThrow(InvoerFout);
    expect(() => planRooster(invoer, demo)).toThrow(/conflict/);
  });
});
