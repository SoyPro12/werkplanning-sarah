import { describe, expect, it } from "vitest";
import { leesWaarde, vindLekken } from "../../scripts/controleer-geheimen.mjs";

// In stukken, zodat dit bestand zelf geen adres bevat.
const adres = ["rooster", "voorbeeld", "workers", "dev"].join(".");

describe("vindLekken", () => {
  it("vindt het adres van een dienst en geeft de regel", () => {
    expect(vindLekken(`eerste regel\ncurl https://${adres}/rooster\n`)).toEqual([{ regel: 2, soort: "adres" }]);
  });

  it("vindt het adres ook in hoofdletters", () => {
    expect(vindLekken(adres.toUpperCase())).toEqual([{ regel: 1, soort: "adres" }]);
  });

  it("laat de uitleg met een sterretje en het kale domein door", () => {
    expect(vindLekken("Een cloudsessie bereikt `*.workers.dev` niet.\nZie workers.dev en account.workers.dev.")).toEqual([]);
  });

  it("vindt een naam, ongeacht hoofdletters", () => {
    expect(vindLekken("rij van JANSSENS An\n", ["Janssens An"])).toEqual([{ regel: 1, soort: "naam" }]);
  });

  it("zoekt niet naar lege of heel korte namen", () => {
    expect(vindLekken("an en de rest", ["", "  ", "an"])).toEqual([]);
  });

  it("meldt adres en naam op dezelfde regel allebei", () => {
    expect(vindLekken(`${adres} voor Peeters`, ["Peeters"])).toEqual([
      { regel: 1, soort: "adres" },
      { regel: 1, soort: "naam" },
    ]);
  });

  it("vindt niets in gewone tekst", () => {
    expect(vindLekken("const x = 1;\n", ["Peeters"])).toEqual([]);
  });
});

describe("leesWaarde", () => {
  it("leest een waarde met en zonder aanhalingstekens", () => {
    const tekst = 'ANDERS=1\nRIJ_NAAM="Peeters Jo"\nVERBODEN_NAMEN = a,b\n';
    expect(leesWaarde(tekst, "RIJ_NAAM")).toBe("Peeters Jo");
    expect(leesWaarde(tekst, "VERBODEN_NAMEN")).toBe("a,b");
  });

  it("geeft niets terug als de sleutel ontbreekt", () => {
    expect(leesWaarde("ANDERS=1\n", "RIJ_NAAM")).toBeUndefined();
  });
});
