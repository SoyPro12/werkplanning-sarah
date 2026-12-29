import { describe, expect, it } from "vitest";
import type { Aanvraag } from "../../src/dienst/aanvraag.js";
import type { Modelbericht } from "../../src/dienst/antwoord.js";
import { leesRooster } from "../../src/dienst/dienst.js";
import type { Uitkomst } from "../../src/dienst/dienst.js";
import { PNG, bericht, berichtMet, cel, echt, februari } from "./hulp.js";

const beeld = { type: "image/png", base64: PNG } as const;

/** Een nagemaakt model dat de gegeven antwoorden in volgorde teruggeeft en de aanvragen bewaart. */
function model(...antwoorden: (Modelbericht | Error | { status: number })[]) {
  const aanvragen: Aanvraag[] = [];
  let beurt = 0;
  const vraagModel = async (aanvraag: Aanvraag): Promise<Modelbericht> => {
    aanvragen.push(aanvraag);
    const antwoord = antwoorden[beurt];
    beurt += 1;
    if (antwoord === undefined) throw new Error("Het model is vaker gevraagd dan verwacht.");
    if (antwoord instanceof Error || "status" in antwoord) throw antwoord;
    return antwoord;
  };
  return { vraagModel, aanvragen };
}

function lees(...antwoorden: (Modelbericht | Error | { status: number })[]): Promise<Uitkomst> {
  return leesRooster(beeld, { vraagModel: model(...antwoorden).vraagModel, config: echt, rijNaam: "Voorbeeld Naam" });
}

async function fout(...antwoorden: (Modelbericht | Error | { status: number })[]): Promise<string> {
  const uitkomst = await lees(...antwoorden);
  if (uitkomst.ok) throw new Error("De uitkomst is gelukt, een fout was verwacht.");
  return uitkomst.fout;
}

describe("leesRooster: twee gelijke lezingen", () => {
  it("vraagt het model twee keer, met dezelfde aanvraag", async () => {
    const nep = model(berichtMet(februari()), berichtMet(februari()));
    await leesRooster(beeld, { vraagModel: nep.vraagModel, config: echt, rijNaam: "Voorbeeld Naam" });
    expect(nep.aanvragen).toHaveLength(2);
    expect(nep.aanvragen[0]).toEqual(nep.aanvragen[1]);
    expect(nep.aanvragen[0]?.messages[0]?.content).toMatchObject([
      { type: "image", source: { data: PNG } },
      { type: "text", text: 'Lees de rij met de naam "Voorbeeld Naam".' },
    ]);
  });

  it("stuurt de tweede aanvraag zonder op de eerste te wachten", async () => {
    let lopend = 0;
    let tegelijk = 0;
    const vraagModel = async (): Promise<Modelbericht> => {
      lopend += 1;
      tegelijk = Math.max(tegelijk, lopend);
      await new Promise((klaar) => setTimeout(klaar, 5));
      lopend -= 1;
      return berichtMet(februari());
    };
    await leesRooster(beeld, { vraagModel, config: echt, rijNaam: "Voorbeeld Naam" });
    expect(tegelijk).toBe(2);
  });

  it("geeft een volledig plan met de periode van de maand", async () => {
    const uitkomst = await lees(berichtMet(februari()), berichtMet(februari()));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.periode).toEqual({ van: "2027-02-01", tot: "2027-02-28" });
    expect(uitkomst.plan.volledig).toBe(true);
    expect(uitkomst.plan.dagen).toHaveLength(28);
    expect(uitkomst.plan.dagen[0]).toMatchObject({
      status: "shift",
      begin: "2027-02-01T07:00:00+01:00",
      wekker: { soort: "wekker", tijdstip: "2027-02-01T05:10:00+01:00" },
    });
  });

  it("geeft de maand ook in de vorm voor de opdracht: items voor de agenda en niets na te kijken", async () => {
    const uitkomst = await lees(berichtMet(februari()), berichtMet(februari()));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.kalender.agenda).toBe("Werk");
    expect(uitkomst.kalender.items).toHaveLength(16);
    expect(uitkomst.kalender.nakijken).toEqual([]);
    expect(uitkomst.kalender.wisVanaf).toBe("2027-02-01T00:00:00+01:00");
  });
});

describe("leesRooster: twijfel van het model", () => {
  /** Februari waarin het model aan elke cel twijfelt, met telkens de juiste kleur. */
  function volTwijfel() {
    const lezing = februari();
    for (const c of lezing.cellen) c.zeker = false;
    return lezing;
  }

  it("geeft een volledig plan als beide lezingen twijfelen maar overeenkomen en de kleuren passen", async () => {
    const uitkomst = await lees(berichtMet(volTwijfel()), berichtMet(volTwijfel()));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.plan.volledig).toBe(true);
    expect(uitkomst.plan.dagen.filter((d) => d.status === "shift")).toHaveLength(16);
  });

  it("houdt een dag onzeker als de kleur niet bij de code past", async () => {
    const eerste = volTwijfel();
    const tweede = volTwijfel();
    for (const lezing of [eerste, tweede]) lezing.cellen[0] = { ...cel(1, "V074", "geel"), zeker: false };
    const uitkomst = await lees(berichtMet(eerste), berichtMet(tweede));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.plan.dagen[0]?.status).toBe("onzeker");
    expect(uitkomst.plan.dagen.filter((d) => d.status === "onzeker")).toHaveLength(1);
  });

  it("ziet een lege cel en een streepje als dezelfde vrije dag", async () => {
    const tweede = februari();
    tweede.cellen[4] = cel(5, "-");
    const uitkomst = await lees(berichtMet(februari()), berichtMet(tweede));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.plan.volledig).toBe(true);
    expect(uitkomst.plan.dagen[4]?.status).toBe("vrij");
  });
});

describe("leesRooster: de lezingen verschillen", () => {
  it("maakt een dag onzeker zonder voorstel als één cel verschilt", async () => {
    const tweede = februari();
    tweede.cellen[2] = cel(3, "V074");
    const uitkomst = await lees(berichtMet(februari()), berichtMet(tweede));
    expect(uitkomst.ok).toBe(true);
    if (!uitkomst.ok) return;
    expect(uitkomst.plan.volledig).toBe(false);
    const dag = uitkomst.plan.dagen[2];
    expect(dag?.status).toBe("onzeker");
    if (dag?.status !== "onzeker") return;
    expect(dag.voorstel).toBeUndefined();
    expect(dag.redenen[0]?.uitleg).toContain("de ene keer D132, de andere keer V074");
    expect(uitkomst.plan.dagen.filter((d) => d.status === "onzeker")).toHaveLength(1);
    expect(uitkomst.kalender.nakijken.map((d) => d.datum)).toEqual(["2027-02-03"]);
    expect(Object.keys(uitkomst.kalender.nakijken[0]?.keuzes ?? {})).toContain(
      "D132, late shift van 13:00 tot 21:00, wekker 09:00",
    );
  });

  it("weigert alles als de lezingen een andere maand zagen", async () => {
    const maart = februari();
    maart.maand = 3;
    for (let dag = 29; dag <= 31; dag += 1) maart.cellen.push(cel(dag, null));
    expect(await fout(berichtMet(februari()), berichtMet(maart))).toBe("lezingen_verschillen");
  });

  it("weigert alles als maar één lezing de rij vond", async () => {
    const zonderRij = { ...februari(), rijGevonden: false };
    expect(await fout(berichtMet(februari()), berichtMet(zonderRij))).toBe("lezingen_verschillen");
    expect(await fout(berichtMet(zonderRij), berichtMet(februari()))).toBe("lezingen_verschillen");
  });

  it("weigert alles als de lezingen om een andere reden falen", async () => {
    const zonderRij = { ...februari(), rijGevonden: false };
    const kopOnzeker = { ...februari(), kopZeker: false };
    expect(await fout(berichtMet(zonderRij), berichtMet(kopOnzeker))).toBe("lezingen_verschillen");
  });

  it("geeft de fout van de lezing als beide om dezelfde reden falen", async () => {
    const zonderRij = { ...februari(), rijGevonden: false };
    const uitkomst = await lees(berichtMet(zonderRij), berichtMet(zonderRij));
    expect(uitkomst).toEqual({
      ok: false,
      fout: "rij_niet_gevonden",
      uitleg: "De rij van Sarah staat niet op de foto.",
    });
  });
});

describe("leesRooster: het model geeft geen bruikbaar antwoord", () => {
  it.each([
    ["refusal", "model_geweigerd"],
    ["max_tokens", "model_afgekapt"],
  ])("geeft bij stop_reason %s de fout %s, ook als de andere lezing goed is", async (stopReason, code) => {
    const slecht = bericht(JSON.stringify(februari()), stopReason);
    expect(await fout(slecht, berichtMet(februari()))).toBe(code);
    expect(await fout(berichtMet(februari()), slecht)).toBe(code);
  });

  it("geeft model_antwoord bij tekst die geen JSON is", async () => {
    expect(await fout(bericht("geen json"), berichtMet(februari()))).toBe("model_antwoord");
  });

  it("geeft model_onbereikbaar als een van de twee aanroepen mislukt", async () => {
    expect(await fout(new Error("netwerk"), berichtMet(februari()))).toBe("model_onbereikbaar");
    expect(await fout(berichtMet(februari()), new Error("netwerk"))).toBe("model_onbereikbaar");
  });

  it("noemt de status van de API in de uitleg, en niets anders uit de fout", async () => {
    const apiFout = Object.assign(new Error("geheime melding van de API"), { status: 529 });
    const uitkomst = await lees(apiFout, berichtMet(februari()));
    expect(uitkomst).toEqual({
      ok: false,
      fout: "model_onbereikbaar",
      uitleg: "Claude gaf geen antwoord (status 529). Probeer het later opnieuw.",
    });
  });

  it.each([408, 409, 429, 500, 503])("noemt status %i een storing die later kan lukken", async (status) => {
    const apiFout = Object.assign(new Error("x"), { status });
    expect(await fout(apiFout, berichtMet(februari()))).toBe("model_onbereikbaar");
  });

  it.each([400, 404, 413, 422])("zegt bij status %i dat opnieuw proberen niet helpt", async (status) => {
    const apiFout = Object.assign(new Error("geheime melding van de API"), { status });
    expect(await lees(apiFout, berichtMet(februari()))).toEqual({
      ok: false,
      fout: "model_verzoek",
      uitleg: `Claude nam de foto niet aan (status ${status}). Ze is mogelijk te groot of beschadigd. Opnieuw proberen helpt niet.`,
    });
  });

  it.each([401, 403])("wijst bij status %i naar de sleutel van de API", async (status) => {
    const apiFout = Object.assign(new Error("geheime melding van de API"), { status });
    expect(await lees(apiFout, berichtMet(februari()))).toEqual({
      ok: false,
      fout: "model_verzoek",
      uitleg: `De dienst mag Claude niet gebruiken (status ${status}). Jonas moet de sleutel van de API nakijken.`,
    });
  });

  it("laat een mislukte aanroep voorgaan op een ander antwoord dat niet bruikbaar is, in beide volgordes", async () => {
    const geweigerd = bericht(JSON.stringify(februari()), "refusal");
    expect(await fout(geweigerd, new Error("netwerk"))).toBe("model_onbereikbaar");
    expect(await fout(new Error("netwerk"), geweigerd)).toBe("model_onbereikbaar");
    const teGroot = Object.assign(new Error("x"), { status: 413 });
    expect(await fout(bericht("geen json"), teGroot)).toBe("model_verzoek");
    expect(await fout(teGroot, bericht("geen json"))).toBe("model_verzoek");
  });

  it("geeft bij twee onbruikbare antwoorden de fout van de eerste lezing", async () => {
    const geweigerd = bericht(JSON.stringify(februari()), "refusal");
    const afgekapt = bericht(JSON.stringify(februari()), "max_tokens");
    expect(await fout(geweigerd, afgekapt)).toBe("model_geweigerd");
    expect(await fout(afgekapt, geweigerd)).toBe("model_afgekapt");
  });

  it("laat een status weg die geen getal is", async () => {
    const apiFout = Object.assign(new Error("x"), { status: "<script>" });
    const uitkomst = await lees(apiFout, berichtMet(februari()));
    expect(uitkomst).toMatchObject({ uitleg: "Claude gaf geen antwoord. Probeer het later opnieuw." });
  });

  it("gooit zelf nooit, ook niet als het antwoord geen object is", async () => {
    const kapot = { stop_reason: "end_turn" } as unknown as Modelbericht;
    expect(await fout(kapot, berichtMet(februari()))).toBe("model_antwoord");
  });

  it("zet nooit de naam van de rij of tekst van het model in een fout", async () => {
    const gevallen: Promise<Uitkomst>[] = [
      lees(bericht("Voorbeeld Naam staat hier"), berichtMet(februari())),
      lees(new Error("Voorbeeld Naam"), berichtMet(februari())),
      lees(berichtMet({ ...februari(), rijGevonden: false }), berichtMet(februari())),
    ];
    for (const uitkomst of await Promise.all(gevallen)) {
      expect(JSON.stringify(uitkomst)).not.toContain("Voorbeeld");
    }
  });
});
