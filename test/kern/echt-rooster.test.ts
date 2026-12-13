import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { leesConfig } from "../../src/kern/config.js";
import { planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, DagPlan } from "../../src/kern/types.js";

/**
 * De echte codes uit config/rooster.json op een verzonnen week. Het rooster
 * van Sarah zelf staat hier niet: alleen de codes en hun uren.
 */
const config = leesConfig(
  JSON.parse(readFileSync(new URL("../../config/rooster.json", import.meta.url), "utf8")),
);

function dag(datum: string, code: string | null): DagInvoer {
  return { datum, code, zeker: true };
}

function planVan(dagen: DagInvoer[], van: string, tot: string): DagPlan[] {
  return planRooster({ periode: { van, tot }, dagen }, config).dagen;
}

describe("de echte codes in de winter", () => {
  // Maandag 14 tot zondag 20 december 2026, wintertijd (+01:00).
  const week = [
    dag("2026-12-14", "D132"),
    dag("2026-12-15", "V074"),
    dag("2026-12-16", "F"),
    dag("2026-12-17", "FR"),
    dag("2026-12-18", null),
    dag("2026-12-19", "-"),
    dag("2026-12-20", "v074"),
  ];
  const plan = planVan(week, "2026-12-14", "2026-12-20");

  it("plant D132 van 13:00 tot 21:00 met de wekker om 09:00", () => {
    expect(plan[0]).toEqual({
      status: "shift",
      datum: "2026-12-14",
      code: "D132",
      type: "laat",
      naam: "Late shift",
      begin: "2026-12-14T13:00:00+01:00",
      einde: "2026-12-14T21:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-14T09:00:00+01:00" },
    });
  });

  it("plant V074 van 07:00 tot 15:00 met de wekker om 05:10", () => {
    expect(plan[1]).toEqual({
      status: "shift",
      datum: "2026-12-15",
      code: "V074",
      type: "vroeg",
      naam: "Vroege shift",
      begin: "2026-12-15T07:00:00+01:00",
      einde: "2026-12-15T15:00:00+01:00",
      duurMinuten: 480,
      wekker: { soort: "wekker", tijdstip: "2026-12-15T05:10:00+01:00" },
    });
  });

  it("laat een vroege shift toe op de dag na een late", () => {
    expect(plan[0]?.status).toBe("shift");
    expect(plan[1]?.status).toBe("shift");
  });

  it("maakt van F, FR, een lege cel en een streepje een vrije dag zonder wekker", () => {
    expect(plan.slice(2, 6)).toEqual([
      { status: "vrij", datum: "2026-12-16", code: "F" },
      { status: "vrij", datum: "2026-12-17", code: "FR" },
      { status: "vrij", datum: "2026-12-18", code: "" },
      { status: "vrij", datum: "2026-12-19", code: "-" },
    ]);
  });

  it("leest een code in kleine letters als dezelfde code", () => {
    expect(plan[6]).toMatchObject({ status: "shift", code: "V074" });
  });

  it("geeft een volledig plan zonder meldingen", () => {
    const resultaat = planRooster(
      { periode: { van: "2026-12-14", tot: "2026-12-20" }, dagen: week },
      config,
    );

    expect(resultaat.volledig).toBe(true);
    expect(resultaat.meldingen).toEqual([]);
  });
});

describe("de echte codes in de zomer", () => {
  it("plant de uren in zomertijd (+02:00)", () => {
    const [vroeg, laat] = planVan(
      [dag("2027-07-05", "V074"), dag("2027-07-06", "D132")],
      "2027-07-05",
      "2027-07-06",
    );

    expect(vroeg).toMatchObject({
      begin: "2027-07-05T07:00:00+02:00",
      wekker: { soort: "wekker", tijdstip: "2027-07-05T05:10:00+02:00" },
    });
    expect(laat).toMatchObject({
      einde: "2027-07-06T21:00:00+02:00",
      wekker: { soort: "wekker", tijdstip: "2027-07-06T09:00:00+02:00" },
    });
  });
});

describe("codes van collega's", () => {
  it.each(["V072", "D144", "V", "ELFC", "(/)", "801"])(
    "plant niets voor %s en vraagt het na",
    (code) => {
      const [enige] = planVan([dag("2026-12-14", code)], "2026-12-14", "2026-12-14");

      expect(enige?.status).toBe("onzeker");
      expect(enige?.status === "onzeker" && enige.redenen.map((reden) => reden.code)).toEqual([
        "onbekende_code",
      ]);
      expect(enige?.status === "onzeker" && enige.voorstel).toBeUndefined();
    },
  );
});
