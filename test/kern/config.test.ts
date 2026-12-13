import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ConfigFout, leesConfig } from "../../src/kern/config.js";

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

function foutenVan(ruw: unknown): string[] {
  try {
    leesConfig(ruw);
  } catch (fout) {
    if (fout instanceof ConfigFout) return [...fout.fouten];
    throw fout;
  }
  throw new Error("leesConfig gaf geen fout");
}

describe("leesConfig met config/rooster.json", () => {
  const ruw: unknown = JSON.parse(
    readFileSync(new URL("../../config/rooster.json", import.meta.url), "utf8"),
  );

  it("leest het bestand zonder fouten", () => {
    expect(() => leesConfig(ruw)).not.toThrow();
  });

  it("heeft de wekkertijden die Jonas gaf: vroeg 05:10 en laat 09:00", () => {
    const config = leesConfig(ruw);

    expect(config.shifttypes["vroeg"]?.wekker).toBe("05:10");
    expect(config.shifttypes["laat"]?.wekker).toBe("09:00");
  });

  it("heeft alleen de shifttypes vroeg en laat", () => {
    expect(Object.keys(leesConfig(ruw).shifttypes).sort()).toEqual(["laat", "vroeg"]);
  });

  it("heeft de uren die Jonas op 13 december 2026 gaf: V074 van 7 tot 15 uur, D132 van 13 tot 21 uur", () => {
    const { codes } = leesConfig(ruw);

    expect(codes["V074"]).toMatchObject({ soort: "shift", type: "vroeg", begin: "07:00", einde: "15:00" });
    expect(codes["D132"]).toMatchObject({ soort: "shift", type: "laat", begin: "13:00", einde: "21:00" });
  });

  it("kent F, FR en het streepje als vrije dag", () => {
    const { codes } = leesConfig(ruw);

    expect(codes["F"]?.soort).toBe("vrij");
    expect(codes["FR"]?.soort).toBe("vrij");
    expect(codes["-"]?.soort).toBe("vrij");
  });

  it("kent alleen de codes uit Sarah's rij", () => {
    expect(Object.keys(leesConfig(ruw).codes).sort()).toEqual(["-", "D132", "F", "FR", "V074"]);
  });

  it("leest een lege cel als vrije dag", () => {
    expect(leesConfig(ruw).legeCel).toBe("vrij");
  });

  it("zet de avondrun op 20:00 in Europe/Brussels", () => {
    const config = leesConfig(ruw);

    expect(config.avondrun).toBe("20:00");
    expect(config.tijdzone).toBe("Europe/Brussels");
  });

  it("bevat geen demodata meer", () => {
    expect(leesConfig(ruw).demodata).toBe(false);
  });

  it("kent de kleuren van het rooster: V074 roze, D132 blauw, F en FR geel, streepje en lege cel wit", () => {
    const config = leesConfig(ruw);

    expect(config.codes["V074"]?.kleur).toBe("roze");
    expect(config.codes["D132"]?.kleur).toBe("blauw");
    expect(config.codes["F"]?.kleur).toBe("geel");
    expect(config.codes["FR"]?.kleur).toBe("geel");
    expect(config.codes["-"]?.kleur).toBe("wit");
    expect(config.legeCelKleur).toBe("wit");
  });
});

describe("leesConfig", () => {
  it("geeft shifts en vrije codes terug in een vaste vorm", () => {
    const config = leesConfig(geldigeConfig());

    expect(config.codes).toEqual({
      V: { soort: "shift", type: "vroeg", begin: "07:00", einde: "15:00" },
      N: { soort: "shift", type: "nacht", begin: "21:00", einde: "07:00" },
      X: { soort: "vrij" },
    });
  });

  it("zet codes om naar hoofdletters", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { v: { type: "vroeg", begin: "07:00", einde: "15:00" } };

    expect(Object.keys(leesConfig(ruw).codes)).toEqual(["V"]);
  });

  it("behandelt een lege cel als onzeker wanneer de config er niets over zegt", () => {
    expect(leesConfig(geldigeConfig()).legeCel).toBe("onzeker");
  });

  it("aanvaardt dat een lege cel een vrije dag is", () => {
    const ruw = geldigeConfig();
    ruw["legeCel"] = "vrij";

    expect(leesConfig(ruw).legeCel).toBe("vrij");
  });

  it.each(["misschien", "", null, true])("weigert %j als betekenis van een lege cel", (waarde) => {
    const ruw = geldigeConfig();
    ruw["legeCel"] = waarde;

    expect(foutenVan(ruw).join("\n")).toMatch(/legeCel/);
  });

  it("neemt demodata als false wanneer het veld ontbreekt", () => {
    expect(leesConfig(geldigeConfig()).demodata).toBe(false);
  });

  it("weigert iets wat geen object is", () => {
    expect(() => leesConfig(null)).toThrow(ConfigFout);
    expect(() => leesConfig("rooster")).toThrow(ConfigFout);
    expect(() => leesConfig([])).toThrow(ConfigFout);
  });

  it("weigert een andere tijdzone dan Europe/Brussels", () => {
    const ruw = geldigeConfig();
    ruw["tijdzone"] = "Europe/London";

    expect(foutenVan(ruw).join("\n")).toMatch(/Europe\/Brussels/);
  });

  it("weigert een ontbrekende tijdzone", () => {
    const ruw = geldigeConfig();
    delete ruw["tijdzone"];

    expect(foutenVan(ruw).join("\n")).toMatch(/tijdzone/);
  });

  it("weigert een lege naam voor de agenda", () => {
    const ruw = geldigeConfig();
    ruw["agenda"] = "  ";

    expect(foutenVan(ruw).join("\n")).toMatch(/agenda/);
  });

  it.each(["25:00", "7:00", "20.00", 2000, null])(
    "weigert %s als uur van de avondrun",
    (avondrun) => {
      const ruw = geldigeConfig();
      ruw["avondrun"] = avondrun;

      expect(foutenVan(ruw).join("\n")).toMatch(/avondrun/);
    },
  );

  it("weigert een code die naar een onbekend shifttype verwijst", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { L: { type: "laat", begin: "13:00", einde: "21:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/L.*laat/);
  });

  it("weigert een shift zonder begin of einde", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { V: { type: "vroeg", begin: "07:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/V.*einde/);
  });

  it("weigert een ongeldig beginuur", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { V: { type: "vroeg", begin: "7u", einde: "15:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/V.*begin/);
  });

  it("weigert een shift waarvan begin en einde gelijk zijn", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { N: { type: "nacht", begin: "21:00", einde: "21:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/N.*gelijk/);
  });

  it("weigert twee codes die alleen in hoofdletters verschillen", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = {
      V: { type: "vroeg", begin: "07:00", einde: "15:00" },
      v: { type: "vroeg", begin: "06:00", einde: "14:00" },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/V.*twee keer/);
  });

  it("weigert een lege code", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { " ": { type: "vrij" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/lege code/);
  });

  it("weigert een config zonder codes", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = {};

    expect(foutenVan(ruw).join("\n")).toMatch(/codes/);
  });

  it("weigert een shifttype dat 'vrij' heet", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = { vrij: { naam: "Vrij", wekker: null } };

    expect(foutenVan(ruw).join("\n")).toMatch(/vrij/);
  });

  it("weigert een shifttype zonder naam", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = { vroeg: { wekker: "05:10" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/vroeg.*naam/);
  });

  it("weigert een shifttype zonder veld wekker, zodat 'geen wekker' een bewuste keuze is", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift" },
      nacht: { naam: "Nachtshift", wekker: null },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/vroeg.*wekker ontbreekt/);
  });

  it("weigert een ongeldige wekkertijd", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "5u10" },
      nacht: { naam: "Nachtshift", wekker: null },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/vroeg.*wekker/);
  });

  it("weigert een wekker die niet voor het begin van de shift valt", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "07:30" },
      nacht: { naam: "Nachtshift", wekker: null },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/07:30.*V.*07:00/);
  });

  it("weigert een wekker op het uur waarop de shift begint", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "07:00" },
      nacht: { naam: "Nachtshift", wekker: null },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/07:00.*V/);
  });

  it("weigert een wekker op of na het uur van de avondrun, want die gaat dezelfde avond af", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "05:10" },
      nacht: { naam: "Nachtshift", wekker: "20:00" },
    };

    expect(foutenVan(ruw).join("\n")).toMatch(/nacht.*20:00.*avondrun/);
  });

  it("aanvaardt een wekker één minuut voor de avondrun", () => {
    const ruw = geldigeConfig();
    ruw["shifttypes"] = {
      vroeg: { naam: "Vroege shift", wekker: "05:10" },
      nacht: { naam: "Nachtshift", wekker: "19:59" },
    };

    expect(leesConfig(ruw).shifttypes["nacht"]?.wekker).toBe("19:59");
  });

  it("weigert een vrije code met uren, want dan is niet duidelijk wat bedoeld is", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { X: { type: "vrij", begin: "07:00", einde: "15:00" } };

    expect(foutenVan(ruw).join("\n")).toMatch(/X.*vrij.*begin/);
  });

  it("controleert de uren van een code ook als haar shifttype niet bestaat", () => {
    const ruw = geldigeConfig();
    ruw["codes"] = { Q: { type: "onbekend", begin: "7u", einde: "15:00" } };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/Q.*onbekend/);
    expect(fouten).toMatch(/Q.*begin/);
  });

  it("weigert demodata die geen true of false is", () => {
    const ruw = geldigeConfig();
    ruw["demodata"] = null;

    expect(foutenVan(ruw).join("\n")).toMatch(/demodata/);
  });

  it("meldt alle fouten in één keer", () => {
    const ruw = geldigeConfig();
    ruw["tijdzone"] = "UTC";
    ruw["avondrun"] = "25:00";
    ruw["codes"] = { Q: { type: "onbekend", begin: "07:00", einde: "15:00" } };

    expect(foutenVan(ruw).length).toBeGreaterThanOrEqual(3);
  });

  it("zet alle fouten in de melding van de uitzondering", () => {
    const ruw = geldigeConfig();
    ruw["tijdzone"] = "UTC";

    expect(() => leesConfig(ruw)).toThrow(/Europe\/Brussels/);
  });
});

describe("leesConfig met kleuren", () => {
  /** Een geldige config waarin elke code en de lege cel een kleur hebben. */
  function metKleuren(): Record<string, unknown> {
    const ruw = geldigeConfig();
    ruw["legeCelKleur"] = "wit";
    ruw["codes"] = {
      V: { type: "vroeg", begin: "07:00", einde: "15:00", kleur: "roze" },
      N: { type: "nacht", begin: "21:00", einde: "07:00", kleur: "paars" },
      X: { type: "vrij", kleur: "geel" },
    };
    return ruw;
  }

  function codesVan(ruw: Record<string, unknown>): Record<string, Record<string, unknown>> {
    return ruw["codes"] as Record<string, Record<string, unknown>>;
  }

  it("geeft de kleur van een shiftcode, van een vrije code en van de lege cel terug", () => {
    const config = leesConfig(metKleuren());

    expect(config.codes).toEqual({
      V: { soort: "shift", type: "vroeg", begin: "07:00", einde: "15:00", kleur: "roze" },
      N: { soort: "shift", type: "nacht", begin: "21:00", einde: "07:00", kleur: "paars" },
      X: { soort: "vrij", kleur: "geel" },
    });
    expect(config.legeCelKleur).toBe("wit");
  });

  it("laat de velden weg in een config zonder kleuren", () => {
    const config = leesConfig(geldigeConfig());

    expect(config.codes["V"]).not.toHaveProperty("kleur");
    expect(config.codes["X"]).not.toHaveProperty("kleur");
    expect(config).not.toHaveProperty("legeCelKleur");
  });

  it("laat twee codes met dezelfde kleur toe", () => {
    const ruw = metKleuren();
    codesVan(ruw)["Y"] = { type: "vrij", kleur: "geel" };

    expect(() => leesConfig(ruw)).not.toThrow();
  });

  it.each(["fuchsia", "Roze", "", 3, null, [["roze"]]])(
    "weigert %j als kleur van een shiftcode",
    (kleur) => {
      const ruw = metKleuren();
      codesVan(ruw)["V"] = { type: "vroeg", begin: "07:00", einde: "15:00", kleur };

      expect(foutenVan(ruw).join("\n")).toMatch(/code V: kleur/);
    },
  );

  it("weigert een onbekende kleur bij een vrije code", () => {
    const ruw = metKleuren();
    codesVan(ruw)["X"] = { type: "vrij", kleur: "zalm" };

    expect(foutenVan(ruw).join("\n")).toMatch(/code X: kleur "zalm"/);
  });

  it.each(["zalm", 0, null])("weigert %j als legeCelKleur", (kleur) => {
    const ruw = metKleuren();
    ruw["legeCelKleur"] = kleur;

    expect(foutenVan(ruw).join("\n")).toMatch(/legeCelKleur/);
  });

  it('weigert "anders" als verwachte kleur van een code en van een lege cel', () => {
    const ruw = metKleuren();
    ruw["legeCelKleur"] = "anders";
    codesVan(ruw)["V"] = { type: "vroeg", begin: "07:00", einde: "15:00", kleur: "anders" };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/code V: kleur "anders"/);
    expect(fouten).toMatch(/legeCelKleur "anders"/);
  });

  it("meldt een foute kleur samen met een wekker die na het begin van dezelfde code valt", () => {
    const ruw = metKleuren();
    codesVan(ruw)["V"] = { type: "vroeg", begin: "05:00", einde: "13:00", kleur: "zalm" };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/code V: kleur/);
    expect(fouten).toMatch(/wekker 05:10 valt niet voor het begin van code V/);
  });

  it("meldt een foute kleur samen met een fout uur van dezelfde code", () => {
    const ruw = metKleuren();
    codesVan(ruw)["V"] = { type: "vroeg", begin: "7u", einde: "15:00", kleur: "zalm" };
    const fouten = foutenVan(ruw).join("\n");

    expect(fouten).toMatch(/code V: begin/);
    expect(fouten).toMatch(/code V: kleur/);
  });

  describe("alles of niets", () => {
    it("weigert een vrije code zonder kleur als de andere codes er een hebben", () => {
      const ruw = metKleuren();
      codesVan(ruw)["X"] = { type: "vrij" };

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/code X: kleur ontbreekt/)]);
    });

    it("weigert een shiftcode zonder kleur als de andere codes er een hebben", () => {
      const ruw = metKleuren();
      codesVan(ruw)["N"] = { type: "nacht", begin: "21:00", einde: "07:00" };

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/code N: kleur ontbreekt/)]);
    });

    it("weigert een config met kleuren bij de codes en zonder legeCelKleur", () => {
      const ruw = metKleuren();
      delete ruw["legeCelKleur"];

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/legeCelKleur ontbreekt/)]);
    });

    it("weigert een config met alleen legeCelKleur", () => {
      const ruw = geldigeConfig();
      ruw["legeCelKleur"] = "wit";
      const fouten = foutenVan(ruw).join("\n");

      expect(fouten).toMatch(/code V: kleur ontbreekt/);
      expect(fouten).toMatch(/code N: kleur ontbreekt/);
      expect(fouten).toMatch(/code X: kleur ontbreekt/);
    });

    it("meldt een foute kleur één keer, niet ook als ontbrekend", () => {
      const ruw = metKleuren();
      codesVan(ruw)["X"] = { type: "vrij", kleur: "zalm" };

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/code X: kleur "zalm"/)]);
    });

    it("meldt een foute legeCelKleur één keer, niet ook als ontbrekend", () => {
      const ruw = metKleuren();
      ruw["legeCelKleur"] = "zalm";

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/legeCelKleur "zalm"/)]);
    });

    it("vraagt geen kleur voor een code die om een andere reden al fout is", () => {
      const ruw = metKleuren();
      (ruw["codes"] as Record<string, unknown>)["Q"] = "geen object";

      expect(foutenVan(ruw)).toEqual([expect.stringMatching(/code Q: is geen object/)]);
    });
  });
});
