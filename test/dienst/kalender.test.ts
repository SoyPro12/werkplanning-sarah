import { describe, expect, it } from "vitest";
import { planRooster } from "../../src/kern/planning.js";
import type { DagInvoer, RoosterConfig, RoosterInvoer } from "../../src/kern/types.js";
import {
  MARKERING,
  OVERSLAAN,
  WEKKER_PATROON,
  naarKalender,
} from "../../src/dienst/kalender.js";
import type { Kalender, Keuze } from "../../src/dienst/kalender.js";
import { echt } from "./hulp.js";

/** Een verzonnen februari 2027 als invoer voor de kern: V074, V074, D132, D132, leeg, -, -. */
function februari(): RoosterInvoer {
  const week = ["V074", "V074", "D132", "D132", null, "-", "-"];
  const dagen: DagInvoer[] = [];
  for (let dag = 1; dag <= 28; dag += 1) {
    dagen.push({ datum: `2027-02-${String(dag).padStart(2, "0")}`, code: week[(dag - 1) % 7] ?? null, zeker: true });
  }
  return { periode: { van: "2027-02-01", tot: "2027-02-28" }, dagen };
}

function kalender(invoer: RoosterInvoer, config: RoosterConfig = echt): Kalender {
  return naarKalender(invoer, planRooster(invoer, config), config);
}

function met(invoer: RoosterInvoer, index: number, dag: Partial<DagInvoer>): RoosterInvoer {
  const dagen = invoer.dagen.map((d, i) => (i === index ? { ...d, ...dag } : d));
  return { ...invoer, dagen };
}

const regex = new RegExp(WEKKER_PATROON);

describe("naarKalender: een zekere maand", () => {
  const k = kalender(februari());

  it("noemt de agenda en de markering", () => {
    expect(k.agenda).toBe("Werk");
    expect(k.markering).toBe(MARKERING);
  });

  it("geeft het tijdvak waarin oude items gewist worden, met datum en offset", () => {
    expect(k.wisVanaf).toBe("2027-02-01T00:00:00+01:00");
    expect(k.wisTot).toBe("2027-03-01T00:00:00+01:00");
  });

  it("maakt een item per shift en geen item voor een vrije dag", () => {
    expect(k.items).toHaveLength(16);
    expect(k.items.map((item) => item.datum)).not.toContain("2027-02-05");
    expect(k.items[0]).toEqual({
      datum: "2027-02-01",
      titel: "Vroege shift",
      begin: "2027-02-01T07:00:00+01:00",
      einde: "2027-02-01T15:00:00+01:00",
      wekker: "2027-02-01T05:10:00+01:00",
      notitie: `Wekker: 05:10 op 2027-02-01\nCode: V074\n${MARKERING}`,
    });
    expect(k.items[2]).toMatchObject({ titel: "Late shift", wekker: "2027-02-03T09:00:00+01:00" });
  });

  it("heeft niets na te kijken", () => {
    expect(k.nakijken).toEqual([]);
  });

  it("vat de maand samen in een zin", () => {
    expect(k.samenvatting).toBe("Februari 2027: 16 shiften en 12 vrije dagen. Alles is zeker gelezen.");
  });
});

describe("naarKalender: de notitie die de wekker leest", () => {
  it("geeft met het patroon de wekkertijd en de datum terug", () => {
    const item = kalender(februari()).items[0];
    const gevonden = regex.exec(item?.notitie ?? "");
    expect(gevonden?.[1]).toBe("05:10");
    expect(gevonden?.[2]).toBe("2027-02-01");
  });

  it("past bij elke shift in een zekere maand, met de wekkertijd uit het item", () => {
    for (const item of kalender(februari()).items) {
      const gevonden = regex.exec(item.notitie);
      expect(gevonden).not.toBeNull();
      expect(`${gevonden?.[2]}T${gevonden?.[1]}`).toBe(item.wekker.slice(0, 16));
    }
  });

  it("schrijft geen wekkerregel als het shifttype geen wekkertijd heeft", () => {
    const zonder: RoosterConfig = {
      ...echt,
      shifttypes: Object.assign(Object.create(null) as RoosterConfig["shifttypes"], echt.shifttypes, {
        vroeg: { naam: "Vroege shift", wekker: null },
      }),
    };
    const k = kalender(februari(), zonder);
    const item = k.items[0];
    expect(item?.wekker).toBe("");
    expect(regex.test(item?.notitie ?? "")).toBe(false);
    expect(item?.notitie).toContain("Geen wekker op 2027-02-01");
    expect(item?.notitie).toContain(MARKERING);
    expect(k.samenvatting).toContain("geen wekkertijd");
  });
});

describe("naarKalender: een dag om na te kijken", () => {
  it("geeft geen item maar een vraag met het voorstel bovenaan", () => {
    const k = kalender(met(februari(), 0, { zeker: false }));
    expect(k.items.map((item) => item.datum)).not.toContain("2027-02-01");
    expect(k.nakijken).toHaveLength(1);
    const dag = k.nakijken[0];
    expect(dag?.datum).toBe("2027-02-01");
    expect(dag?.vraag).toBe("Wat staat er op maandag 1 februari?");
    expect(dag?.uitleg).toContain("niet zeker");
    const labels = Object.keys(dag?.keuzes ?? {});
    expect(labels[0]).toBe("Zoals gelezen: V074, vroege shift van 07:00 tot 15:00, wekker 05:10");
    expect(labels).toContain("D132, late shift van 13:00 tot 21:00, wekker 09:00");
    expect(labels).toContain("Vrije dag");
    expect(labels.at(-1)).toBe(OVERSLAAN);
    expect(k.samenvatting).toBe(
      "Februari 2027: 15 shiften en 12 vrije dagen. 1 dag moet je nakijken.",
    );
  });

  it("geeft bij elke keuze het item dat in de agenda komt", () => {
    const dag = kalender(met(februari(), 0, { zeker: false })).nakijken[0];
    const keuzes = Object.values(dag?.keuzes ?? {});
    const shift = keuzes.find((k): k is Extract<Keuze, { soort: "shift" }> => k.soort === "shift");
    expect(shift?.item).toMatchObject({
      datum: "2027-02-01",
      begin: "2027-02-01T07:00:00+01:00",
      wekker: "2027-02-01T05:10:00+01:00",
    });
    expect(regex.exec(shift?.item.notitie ?? "")?.[1]).toBe("05:10");
    expect(keuzes).toContainEqual({ soort: "vrij" });
    expect(keuzes.at(-1)).toEqual({ soort: "overslaan" });
  });

  it("geeft één keuze voor een vrije dag, ook al zijn er meerdere vrije codes", () => {
    const dag = kalender(met(februari(), 0, { zeker: false })).nakijken[0];
    const vrij = Object.values(dag?.keuzes ?? {}).filter((k) => k.soort === "vrij");
    expect(vrij).toHaveLength(1);
  });

  it("zet een twijfelachtige vrije dag als voorstel bovenaan", () => {
    const dag = kalender(met(februari(), 4, { zeker: false })).nakijken[0];
    expect(Object.keys(dag?.keuzes ?? {})[0]).toBe("Zoals gelezen: vrije dag");
  });

  it("zet geen voorstel bovenaan als de lezingen elkaar tegenspreken", () => {
    const dag = kalender(met(februari(), 2, { conflict: "De foto is twee keer gelezen: de ene keer D132, de andere keer V074." }))
      .nakijken[0];
    const labels = Object.keys(dag?.keuzes ?? {});
    expect(labels.some((label) => label.startsWith("Zoals gelezen"))).toBe(false);
    expect(labels).toEqual([
      "V074, vroege shift van 07:00 tot 15:00, wekker 05:10",
      "D132, late shift van 13:00 tot 21:00, wekker 09:00",
      "Vrije dag",
      OVERSLAAN,
    ]);
  });

  it("geeft een onbekende code als vraag zonder voorstel", () => {
    const dag = kalender(met(februari(), 0, { code: "X999" })).nakijken[0];
    expect(dag?.uitleg).toContain("X999");
    expect(Object.keys(dag?.keuzes ?? {}).some((label) => label.startsWith("Zoals gelezen"))).toBe(false);
  });

  it("biedt geen keuze aan die met de buren zou botsen", () => {
    // Een nachtshift van 22:00 tot 06:00 op de dag ervoor: een vroege shift
    // erna heeft dan een wekker (05:10) voor het einde (06:00).
    const nacht: RoosterConfig = {
      ...echt,
      shifttypes: Object.assign(Object.create(null) as RoosterConfig["shifttypes"], echt.shifttypes, {
        nacht: { naam: "Nachtshift", wekker: "20:00" },
      }),
      codes: Object.assign(Object.create(null) as RoosterConfig["codes"], echt.codes, {
        N220: { soort: "shift", type: "nacht", begin: "22:00", einde: "06:00" },
      }),
    };
    let invoer = met(februari(), 0, { code: "N220" });
    invoer = met(invoer, 1, { zeker: false });
    const dag = kalender(invoer, nacht).nakijken.find((d) => d.datum === "2027-02-02");
    const labels = Object.keys(dag?.keuzes ?? {});
    expect(labels.some((label) => label.includes("V074"))).toBe(false);
    expect(labels).toContain("D132, late shift van 13:00 tot 21:00, wekker 09:00");
  });

  it("noemt meer dagen in het meervoud", () => {
    let invoer = met(februari(), 0, { zeker: false });
    invoer = met(invoer, 1, { zeker: false });
    expect(kalender(invoer).samenvatting).toContain("2 dagen moet je nakijken.");
  });

  it("vraagt niets voor een datum buiten de maand", () => {
    const invoer = februari();
    invoer.dagen.push({ datum: "2027-03-01", code: "V074", zeker: true });
    const k = kalender(invoer);
    expect(k.nakijken.map((d) => d.datum)).not.toContain("2027-03-01");
    expect(k.items.map((d) => d.datum)).not.toContain("2027-03-01");
    expect(k.samenvatting).toContain("buiten de maand");
  });
});

describe("naarKalender: zomer- en wintertijd", () => {
  it("geeft in maart de offset van de wintertijd voor en de zomertijd na de omschakeling", () => {
    const dagen: DagInvoer[] = [];
    for (let dag = 1; dag <= 31; dag += 1) {
      dagen.push({ datum: `2027-03-${String(dag).padStart(2, "0")}`, code: "V074", zeker: true });
    }
    const k = kalender({ periode: { van: "2027-03-01", tot: "2027-03-31" }, dagen });
    expect(k.wisVanaf).toBe("2027-03-01T00:00:00+01:00");
    expect(k.wisTot).toBe("2027-04-01T00:00:00+02:00");
    expect(k.items.find((i) => i.datum === "2027-03-28")?.begin).toBe("2027-03-28T07:00:00+02:00");
    expect(k.items.find((i) => i.datum === "2027-03-27")?.begin).toBe("2027-03-27T07:00:00+01:00");
  });
});

describe("naarKalender: de documentatie", () => {
  it("gebruikt in de handleiding van de automatisering hetzelfde patroon en dezelfde markering", async () => {
    const { readFileSync } = await import("node:fs");
    const tekst = readFileSync(new URL("../../docs/automatisering-wekker.md", import.meta.url), "utf8");
    expect(tekst).toContain(WEKKER_PATROON);
    expect(tekst).toContain(MARKERING);
  });

  it("gebruikt in de handleiding van de opdracht dezelfde markering en dezelfde keuze om over te slaan", async () => {
    const { readFileSync } = await import("node:fs");
    const tekst = readFileSync(new URL("../../docs/opdracht-rooster-inlezen.md", import.meta.url), "utf8");
    expect(tekst).toContain(MARKERING);
    expect(tekst).toContain(OVERSLAAN);
  });
});
