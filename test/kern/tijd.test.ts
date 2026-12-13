import { describe, expect, it } from "vitest";
import {
  aantalDagen,
  dagenTussen,
  isGeldigeDatum,
  isGeldigeTijd,
  lokaalNaarTijdstip,
  minutenVanDag,
  volgendeDag,
} from "../../src/kern/tijd.js";

describe("lokaalNaarTijdstip", () => {
  it("geeft in de winter een tijdstip met offset +01:00", () => {
    const resultaat = lokaalNaarTijdstip("2026-12-14", "07:00");

    expect(resultaat).toEqual({
      ok: true,
      tijdstip: {
        iso: "2026-12-14T07:00:00+01:00",
        epochMs: Date.UTC(2026, 11, 14, 6, 0),
      },
    });
  });

  it("geeft in de zomer een tijdstip met offset +02:00", () => {
    const resultaat = lokaalNaarTijdstip("2026-07-01", "07:00");

    expect(resultaat).toEqual({
      ok: true,
      tijdstip: {
        iso: "2026-07-01T07:00:00+02:00",
        epochMs: Date.UTC(2026, 6, 1, 5, 0),
      },
    });
  });

  it("geeft middernacht op de juiste datum", () => {
    const resultaat = lokaalNaarTijdstip("2027-01-01", "00:00");

    expect(resultaat).toEqual({
      ok: true,
      tijdstip: {
        iso: "2027-01-01T00:00:00+01:00",
        epochMs: Date.UTC(2026, 11, 31, 23, 0),
      },
    });
  });

  describe("in de nacht van 29 maart 2026, als de klok vooruit gaat", () => {
    it("kent 01:59 nog in wintertijd", () => {
      expect(lokaalNaarTijdstip("2026-03-29", "01:59")).toMatchObject({
        ok: true,
        tijdstip: { iso: "2026-03-29T01:59:00+01:00" },
      });
    });

    it("meldt dat 02:00 niet bestaat", () => {
      expect(lokaalNaarTijdstip("2026-03-29", "02:00")).toEqual({
        ok: false,
        fout: "bestaat_niet",
      });
    });

    it("meldt dat 02:30 niet bestaat", () => {
      expect(lokaalNaarTijdstip("2026-03-29", "02:30")).toEqual({
        ok: false,
        fout: "bestaat_niet",
      });
    });

    it("kent 03:00 in zomertijd", () => {
      expect(lokaalNaarTijdstip("2026-03-29", "03:00")).toEqual({
        ok: true,
        tijdstip: {
          iso: "2026-03-29T03:00:00+02:00",
          epochMs: Date.UTC(2026, 2, 29, 1, 0),
        },
      });
    });
  });

  describe("in de nacht van 25 oktober 2026, als de klok terug gaat", () => {
    it("kent 01:59 nog in zomertijd", () => {
      expect(lokaalNaarTijdstip("2026-10-25", "01:59")).toMatchObject({
        ok: true,
        tijdstip: { iso: "2026-10-25T01:59:00+02:00" },
      });
    });

    it("meldt dat 02:00 twee keer voorkomt", () => {
      expect(lokaalNaarTijdstip("2026-10-25", "02:00")).toEqual({
        ok: false,
        fout: "dubbelzinnig",
      });
    });

    it("meldt dat 02:30 twee keer voorkomt", () => {
      expect(lokaalNaarTijdstip("2026-10-25", "02:30")).toEqual({
        ok: false,
        fout: "dubbelzinnig",
      });
    });

    it("kent 03:00 in wintertijd", () => {
      expect(lokaalNaarTijdstip("2026-10-25", "03:00")).toEqual({
        ok: true,
        tijdstip: {
          iso: "2026-10-25T03:00:00+01:00",
          epochMs: Date.UTC(2026, 9, 25, 2, 0),
        },
      });
    });
  });

  it("weigert een ongeldige datum", () => {
    expect(() => lokaalNaarTijdstip("2026-02-30", "07:00")).toThrow(/datum/i);
  });

  it("weigert een ongeldige tijd", () => {
    expect(() => lokaalNaarTijdstip("2026-12-14", "25:00")).toThrow(/tijd/i);
  });
});

describe("isGeldigeDatum", () => {
  it.each(["2026-12-14", "2028-02-29", "2026-01-01", "2026-12-31"])(
    "aanvaardt %s",
    (datum) => {
      expect(isGeldigeDatum(datum)).toBe(true);
    },
  );

  it.each([
    "2026-02-29",
    "2026-02-30",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "14/12/2026",
    "2026-2-3",
    "2026-12-14T07:00",
    "",
  ])("weigert %s", (datum) => {
    expect(isGeldigeDatum(datum)).toBe(false);
  });
});

describe("isGeldigeTijd", () => {
  it.each(["00:00", "05:10", "23:59"])("aanvaardt %s", (tijd) => {
    expect(isGeldigeTijd(tijd)).toBe(true);
  });

  it.each(["24:00", "07:60", "7:00", "07:00:00", "0700", ""])(
    "weigert %s",
    (tijd) => {
      expect(isGeldigeTijd(tijd)).toBe(false);
    },
  );
});

describe("minutenVanDag", () => {
  it("telt de minuten sinds middernacht", () => {
    expect(minutenVanDag("05:10")).toBe(310);
  });
});

describe("volgendeDag", () => {
  it("gaat over de jaargrens", () => {
    expect(volgendeDag("2026-12-31")).toBe("2027-01-01");
  });

  it("gaat over het einde van februari", () => {
    expect(volgendeDag("2026-02-28")).toBe("2026-03-01");
  });

  it("slaat geen dag over in de nacht waarin het uur verzet wordt", () => {
    expect(volgendeDag("2026-03-28")).toBe("2026-03-29");
    expect(volgendeDag("2026-10-24")).toBe("2026-10-25");
    expect(volgendeDag("2026-10-25")).toBe("2026-10-26");
  });
});

describe("dagenTussen", () => {
  it("geeft elke dag van de periode, de laatste inbegrepen", () => {
    expect(dagenTussen("2026-12-28", "2027-01-03")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });

  it("geeft één dag als begin en einde gelijk zijn", () => {
    expect(dagenTussen("2026-12-14", "2026-12-14")).toEqual(["2026-12-14"]);
  });

  it("geeft niets als het einde voor het begin ligt", () => {
    expect(dagenTussen("2026-12-15", "2026-12-14")).toEqual([]);
  });
});

describe("aantalDagen", () => {
  it("telt de dagen van een periode, de laatste inbegrepen", () => {
    expect(aantalDagen("2026-12-28", "2027-01-03")).toBe(7);
  });

  it("telt een dag te weinig noch te veel over de nacht waarin het uur verzet wordt", () => {
    expect(aantalDagen("2026-03-28", "2026-03-30")).toBe(3);
    expect(aantalDagen("2026-10-24", "2026-10-26")).toBe(3);
  });

  it("geeft nul of minder als het einde voor het begin ligt", () => {
    expect(aantalDagen("2026-12-15", "2026-12-14")).toBeLessThanOrEqual(0);
  });
});
