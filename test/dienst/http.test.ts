import { afterEach, describe, expect, it, vi } from "vitest";
import type { Beeld } from "../../src/dienst/aanvraag.js";
import type { Uitkomst } from "../../src/dienst/dienst.js";
import { HARTSLAG_MS, MAX_BEELD_TEKENS, MAX_BYTES, MAX_WACHT_MS, behandelVerzoek } from "../../src/dienst/http.js";
import type { Omgeving } from "../../src/dienst/http.js";
import { JPEG, PNG } from "./hulp.js";

const GEHEIM = "een-verzonnen-geheim-van-ruim-32-tekens";
const GELUKT: Uitkomst = {
  ok: true,
  periode: { van: "2027-02-01", tot: "2027-02-28" },
  plan: { tijdzone: "Europe/Brussels", dagen: [], volledig: true, meldingen: [] },
  kalender: {
    agenda: "Werk",
    markering: "Gezet door Rooster inlezen",
    wisVanaf: "2027-02-01T00:00:00+01:00",
    wisTot: "2027-03-01T00:00:00+01:00",
    items: [],
    nakijken: [],
    samenvatting: "Februari 2027: 0 shiften en 0 vrije dagen. Alles is zeker gelezen.",
  },
};

function omgeving(anders: Partial<Omgeving> = {}): Omgeving {
  return {
    ANTHROPIC_API_KEY: "verzonnen-sleutel",
    DIENST_GEHEIM: GEHEIM,
    RIJ_NAAM: "Voorbeeld Naam",
    LIMIET: { limit: async () => ({ success: true }) },
    ...anders,
  };
}

interface Opties {
  methode?: string;
  pad?: string;
  geheim?: string | null;
  lengte?: string | null;
  body?: string;
}

function verzoek(opties: Opties = {}): Request {
  const body = opties.body ?? JSON.stringify({ beeld: PNG });
  const headers = new Headers({ "content-type": "application/json" });
  const geheim = opties.geheim === undefined ? `Bearer ${GEHEIM}` : opties.geheim;
  if (geheim !== null) headers.set("authorization", geheim);
  const lengte = opties.lengte === undefined ? String(new TextEncoder().encode(body).length) : opties.lengte;
  if (lengte !== null) headers.set("content-length", lengte);
  const methode = opties.methode ?? "POST";
  return new Request(`https://dienst.example${opties.pad ?? "/rooster"}`, {
    method: methode,
    headers,
    ...(methode === "GET" || methode === "HEAD" ? {} : { body }),
  });
}

/** Een nagemaakte lezing die bijhoudt hoe vaak en waarmee ze gevraagd is. */
function lezer(uitkomst: Uitkomst | Promise<Uitkomst> = GELUKT) {
  const beelden: Beeld[] = [];
  const lees = (beeld: Beeld): Promise<Uitkomst> => {
    beelden.push(beeld);
    return Promise.resolve(uitkomst);
  };
  return { lees, beelden };
}

async function geweigerd(
  aanvraag: Request,
  env: Omgeving = omgeving(),
): Promise<{ status: number; fout: string; gelezen: number; antwoord: Response }> {
  const nep = lezer();
  const antwoord = await behandelVerzoek(aanvraag, env, nep.lees);
  const inhoud = (await antwoord.clone().json()) as { ok: boolean; fout: string; uitleg: string };
  expect(inhoud.ok).toBe(false);
  expect(inhoud.uitleg).toBeTypeOf("string");
  return { status: antwoord.status, fout: inhoud.fout, gelezen: nep.beelden.length, antwoord };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("behandelVerzoek: adres en methode", () => {
  it.each(["/", "/rooster/", "/Rooster", "/rooster/x", "/favicon.ico"])("geeft 404 op %s", async (pad) => {
    expect(await geweigerd(verzoek({ pad }))).toMatchObject({ status: 404, fout: "onbekend_adres", gelezen: 0 });
  });

  it.each(["GET", "PUT", "DELETE"])("geeft 405 op %s", async (methode) => {
    const resultaat = await geweigerd(verzoek({ methode }));
    expect(resultaat).toMatchObject({ status: 405, fout: "verkeerde_methode", gelezen: 0 });
    expect(resultaat.antwoord.headers.get("allow")).toBe("POST");
  });

  it("negeert een zoekopdracht achter het pad", async () => {
    const antwoord = await behandelVerzoek(verzoek({ pad: "/rooster?x=1" }), omgeving(), lezer().lees);
    expect(antwoord.status).toBe(200);
  });
});

describe("behandelVerzoek: instellingen", () => {
  it.each([
    ["ANTHROPIC_API_KEY", { ANTHROPIC_API_KEY: "" }],
    ["DIENST_GEHEIM", { DIENST_GEHEIM: "" }],
    ["RIJ_NAAM", { RIJ_NAAM: "   " }],
  ])("geeft 500 als %s leeg is", async (naam, anders) => {
    const resultaat = await geweigerd(verzoek(), omgeving(anders));
    expect(resultaat).toMatchObject({ status: 500, fout: "niet_ingesteld", gelezen: 0 });
    expect(await resultaat.antwoord.text()).toContain(naam);
  });

  it("geeft 500 als een instelling ontbreekt", async () => {
    const env: Omgeving = { DIENST_GEHEIM: GEHEIM, RIJ_NAAM: "Voorbeeld Naam" };
    const resultaat = await geweigerd(verzoek(), env);
    expect(resultaat).toMatchObject({ status: 500, fout: "niet_ingesteld" });
    const tekst = await resultaat.antwoord.text();
    expect(tekst).toContain("ANTHROPIC_API_KEY");
    expect(tekst).toContain("LIMIET");
  });

  it("weigert een geheim van minder dan 32 tekens, ook als de afzender het kent", async () => {
    const kort = "a".repeat(31);
    const resultaat = await geweigerd(verzoek({ geheim: `Bearer ${kort}` }), omgeving({ DIENST_GEHEIM: kort }));
    expect(resultaat).toMatchObject({ status: 500, fout: "niet_ingesteld", gelezen: 0 });
  });

  it("telt witruimte rond het geheim niet mee voor de lengte", async () => {
    const kort = `${"a".repeat(31)}\n`;
    const resultaat = await geweigerd(verzoek({ geheim: `Bearer ${"a".repeat(31)}` }), omgeving({ DIENST_GEHEIM: kort }));
    expect(resultaat).toMatchObject({ status: 500, fout: "niet_ingesteld", gelezen: 0 });
  });

  it("meldt een ontbrekende instelling voor het naar het geheim kijkt", async () => {
    const resultaat = await geweigerd(verzoek({ geheim: null }), omgeving({ RIJ_NAAM: "" }));
    expect(resultaat).toMatchObject({ status: 500, fout: "niet_ingesteld", gelezen: 0 });
  });

  it("zet nooit de waarde van een instelling in het antwoord", async () => {
    const resultaat = await geweigerd(verzoek(), omgeving({ ANTHROPIC_API_KEY: "" }));
    const tekst = await resultaat.antwoord.text();
    expect(tekst).not.toContain(GEHEIM);
    expect(tekst).not.toContain("Voorbeeld");
  });
});

describe("behandelVerzoek: het geheim", () => {
  it.each([
    ["geen kop", null],
    ["een leeg geheim", "Bearer "],
    ["een verkeerd geheim", `Bearer ${GEHEIM}x`],
    ["een geheim dat één teken korter is", `Bearer ${GEHEIM.slice(0, -1)}`],
    ["het geheim zonder Bearer", GEHEIM],
    ["een ander schema", `Basic ${GEHEIM}`],
  ])("geeft 401 bij %s", async (_naam, geheim) => {
    expect(await geweigerd(verzoek({ geheim }))).toMatchObject({ status: 401, fout: "geen_toegang", gelezen: 0 });
  });

  it("aanvaardt bearer in kleine letters", async () => {
    const antwoord = await behandelVerzoek(verzoek({ geheim: `bearer ${GEHEIM}` }), omgeving(), lezer().lees);
    expect(antwoord.status).toBe(200);
  });

  it("aanvaardt het geheim als de instelling eindigt op een regeleinde", async () => {
    const env = omgeving({ DIENST_GEHEIM: `${GEHEIM}\n` });
    expect((await behandelVerzoek(verzoek(), env, lezer().lees)).status).toBe(200);
    expect(await geweigerd(verzoek({ geheim: `Bearer ${GEHEIM}x` }), env)).toMatchObject({ status: 401 });
  });

  it("kijkt naar het geheim voor het naar de lengte kijkt", async () => {
    const resultaat = await geweigerd(verzoek({ geheim: null, lengte: null }));
    expect(resultaat).toMatchObject({ status: 401, fout: "geen_toegang", gelezen: 0 });
  });

  it("vraagt de limiet niet voor een afzender zonder geheim", async () => {
    const limit = vi.fn(async () => ({ success: true }));
    await geweigerd(verzoek({ geheim: null }), omgeving({ LIMIET: { limit } }));
    expect(limit).not.toHaveBeenCalled();
  });
});

describe("behandelVerzoek: de limiet", () => {
  it("geeft 429 als de limiet bereikt is", async () => {
    const env = omgeving({ LIMIET: { limit: async () => ({ success: false }) } });
    expect(await geweigerd(verzoek(), env)).toMatchObject({ status: 429, fout: "te_veel", gelezen: 0 });
  });

  it("kijkt naar de limiet voor het naar de lengte kijkt", async () => {
    const env = omgeving({ LIMIET: { limit: async () => ({ success: false }) } });
    for (const lengte of [null, String(MAX_BYTES + 1)]) {
      expect(await geweigerd(verzoek({ lengte }), env)).toMatchObject({ status: 429, fout: "te_veel", gelezen: 0 });
    }
  });

  it("telt elke aanvraag met het juiste geheim op dezelfde sleutel", async () => {
    const limit = vi.fn(async () => ({ success: true }));
    await behandelVerzoek(verzoek(), omgeving({ LIMIET: { limit } }), lezer().lees);
    expect(limit).toHaveBeenCalledExactlyOnceWith({ key: "rooster" });
  });
});

describe("behandelVerzoek: de inhoud", () => {
  it.each([null, "", "abc", "-1", "1.5"])("geeft 411 bij Content-Length %j", async (lengte) => {
    expect(await geweigerd(verzoek({ lengte }))).toMatchObject({ status: 411, fout: "lengte_ontbreekt", gelezen: 0 });
  });

  it("geeft 413 als Content-Length boven de grens ligt, zonder de inhoud te lezen", async () => {
    const aanvraag = verzoek({ lengte: String(MAX_BYTES + 1) });
    const resultaat = await geweigerd(aanvraag);
    expect(resultaat).toMatchObject({ status: 413, fout: "te_groot", gelezen: 0 });
    expect(aanvraag.bodyUsed).toBe(false);
  });

  it("aanvaardt een verzoek van precies de grens", async () => {
    expect(MAX_BYTES).toBe(5_250_000);
    const antwoord = await behandelVerzoek(verzoek({ lengte: String(MAX_BYTES) }), omgeving(), lezer().lees);
    expect(antwoord.status).toBe(200);
  });

  it("geeft 413 als de inhoud groter is dan Content-Length beloofde", async () => {
    const body = JSON.stringify({ beeld: PNG + "A".repeat(MAX_BYTES) });
    expect(await geweigerd(verzoek({ body, lengte: "100" }))).toMatchObject({ status: 413, fout: "te_groot" });
  });

  it("geeft 413 als de base64-tekst langer is dan de API aanneemt", async () => {
    expect(MAX_BEELD_TEKENS).toBe(5_000_000);
    const opGrens = PNG + "A".repeat(MAX_BEELD_TEKENS - PNG.length);
    const nep = lezer();
    const goed = await behandelVerzoek(verzoek({ body: JSON.stringify({ beeld: opGrens }) }), omgeving(), nep.lees);
    expect(goed.status).toBe(200);
    expect(nep.beelden[0]?.base64).toHaveLength(MAX_BEELD_TEKENS);

    const body = JSON.stringify({ beeld: `${opGrens}A` });
    expect(await geweigerd(verzoek({ body }))).toMatchObject({ status: 413, fout: "te_groot", gelezen: 0 });
  });

  it("telt regeleinden niet mee voor de grootte van het beeld", async () => {
    const opGrens = PNG + "A".repeat(MAX_BEELD_TEKENS - PNG.length);
    const body = JSON.stringify({ beeld: `${opGrens.slice(0, 76)}\r\n${opGrens.slice(76)}\r\n` });
    expect((await behandelVerzoek(verzoek({ body }), omgeving(), lezer().lees)).status).toBe(200);
  });

  it.each([
    ["geen JSON", "dit is geen json"],
    ["een lijst", "[]"],
    ["null", "null"],
    ["een object zonder beeld", "{}"],
    ["een beeld dat geen tekst is", '{"beeld":123}'],
    ["een beeld dat null is", '{"beeld":null}'],
  ])("geeft 400 bij %s", async (_naam, body) => {
    expect(await geweigerd(verzoek({ body }))).toMatchObject({ status: 400, fout: "ongeldig_verzoek", gelezen: 0 });
  });

  it.each([
    ["lege tekst", ""],
    ["een GIF", "R0lGODlhAQABAAAAACw="],
    ["een WebP", "UklGRhoAAABXRUJQVlA4"],
    ["een HEIC", "AAAAGGZ0eXBoZWlj"],
    ["een data-URL", `data:image/png;base64,${PNG}`],
  ])("geeft 415 bij %s", async (_naam, beeld) => {
    const body = JSON.stringify({ beeld });
    expect(await geweigerd(verzoek({ body }))).toMatchObject({ status: 415, fout: "beeldtype", gelezen: 0 });
  });

  it.each([
    ["een PNG", PNG, "image/png"],
    ["een JPEG", JPEG, "image/jpeg"],
  ])("herkent %s aan het begin van de base64-tekst", async (_naam, beeld, type) => {
    const nep = lezer();
    await behandelVerzoek(verzoek({ body: JSON.stringify({ beeld }) }), omgeving(), nep.lees);
    expect(nep.beelden).toEqual([{ type, base64: beeld }]);
  });

  it("vertrouwt geen type dat de afzender opgeeft", async () => {
    const nep = lezer();
    const body = JSON.stringify({ beeld: JPEG, type: "image/png" });
    await behandelVerzoek(verzoek({ body }), omgeving(), nep.lees);
    expect(nep.beelden[0]?.type).toBe("image/jpeg");
  });

  it("haalt regeleinden, spaties en tabs uit de base64-tekst", async () => {
    const nep = lezer();
    const metRegels = ` ${PNG.slice(0, 40)} \t${PNG.slice(40, 76)}\r\n${PNG.slice(76)}\n`;
    await behandelVerzoek(verzoek({ body: JSON.stringify({ beeld: metRegels }) }), omgeving(), nep.lees);
    expect(nep.beelden).toEqual([{ type: "image/png", base64: PNG }]);
  });
});

describe("behandelVerzoek: het antwoord na het lezen", () => {
  it("geeft de uitkomst als JSON met status 200", async () => {
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer().lees);
    expect(antwoord.status).toBe(200);
    expect(antwoord.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await antwoord.json()).toEqual(GELUKT);
  });

  it("verbiedt bewaren en samenpersen onderweg", async () => {
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer().lees);
    expect(antwoord.headers.get("cache-control")).toBe("no-store, no-transform");
    expect(antwoord.headers.get("content-encoding")).toBe("identity");
    const fout = await geweigerd(verzoek({ geheim: null }));
    expect(fout.antwoord.headers.get("cache-control")).toBe("no-store");
  });

  it("geeft een mislukte lezing ook met status 200, met ok op false", async () => {
    const mislukt: Uitkomst = { ok: false, fout: "rij_niet_gevonden", uitleg: "De rij van Sarah staat niet op de foto." };
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(mislukt).lees);
    expect(antwoord.status).toBe(200);
    expect(await antwoord.json()).toEqual(mislukt);
  });

  it("antwoordt meteen en stuurt elke tien seconden een spatie tot de lezing klaar is", async () => {
    vi.useFakeTimers();
    expect(HARTSLAG_MS).toBe(10_000);
    let klaar: (uitkomst: Uitkomst) => void = () => {};
    const wachtend = new Promise<Uitkomst>((losOp) => {
      klaar = losOp;
    });
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(wachtend).lees);
    expect(antwoord.status).toBe(200);

    const lezerVanStroom = antwoord.body?.getReader();
    if (lezerVanStroom === undefined) throw new Error("Het antwoord heeft geen inhoud.");
    const decoder = new TextDecoder();

    // De eerste spatie komt meteen: de telefoon ziet dat de dienst bezig is.
    expect(decoder.decode((await lezerVanStroom.read()).value)).toBe(" ");
    await vi.advanceTimersByTimeAsync(HARTSLAG_MS);
    expect(decoder.decode((await lezerVanStroom.read()).value)).toBe(" ");
    await vi.advanceTimersByTimeAsync(HARTSLAG_MS);
    expect(decoder.decode((await lezerVanStroom.read()).value)).toBe(" ");

    klaar(GELUKT);
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(decoder.decode((await lezerVanStroom.read()).value))).toEqual(GELUKT);
    expect((await lezerVanStroom.read()).done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stopt de klok als de telefoon de verbinding verbreekt", async () => {
    vi.useFakeTimers();
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(new Promise<Uitkomst>(() => {})).lees);
    expect(vi.getTimerCount()).toBe(2);
    await antwoord.body?.cancel();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("schrijft niets meer als de lezing klaar is nadat de telefoon is afgehaakt", async () => {
    vi.useFakeTimers();
    const fouten: unknown[] = [];
    const vang = (fout: unknown): void => void fouten.push(fout);
    process.on("unhandledRejection", vang);
    try {
      let klaar: (uitkomst: Uitkomst) => void = () => {};
      const wachtend = new Promise<Uitkomst>((losOp) => {
        klaar = losOp;
      });
      const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(wachtend).lees);
      await antwoord.body?.cancel();
      klaar(GELUKT);
      await vi.advanceTimersByTimeAsync(MAX_WACHT_MS);
      vi.useRealTimers();
      await new Promise((losOp) => setTimeout(losOp, 0));
      expect(fouten).toEqual([]);
    } finally {
      process.off("unhandledRejection", vang);
    }
  });

  it("geeft het na vijf minuten op en sluit het antwoord af", async () => {
    vi.useFakeTimers();
    expect(MAX_WACHT_MS).toBe(300_000);
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(new Promise<Uitkomst>(() => {})).lees);
    const tekst = antwoord.text();
    await vi.advanceTimersByTimeAsync(MAX_WACHT_MS - 1);
    expect(vi.getTimerCount()).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(JSON.parse(await tekst)).toEqual({
      ok: false,
      fout: "model_onbereikbaar",
      uitleg: "Claude deed er langer dan vijf minuten over. Probeer het later opnieuw.",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("geeft interne_fout als de uitkomst niet als JSON te schrijven is", async () => {
    const kapot = { ...GELUKT, plan: { teller: 1n } } as unknown as Uitkomst;
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lezer(kapot).lees);
    expect(await antwoord.json()).toMatchObject({ ok: false, fout: "interne_fout" });
  });

  it("geeft interne_fout als de lezing toch gooit", async () => {
    const lees = (): Promise<Uitkomst> => Promise.reject(new Error("geheime details"));
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lees);
    const tekst = await antwoord.text();
    expect(JSON.parse(tekst)).toMatchObject({ ok: false, fout: "interne_fout" });
    expect(tekst).not.toContain("geheime");
  });

  it("geeft interne_fout als de lezing gooit voor ze een belofte teruggeeft", async () => {
    const lees = (): Promise<Uitkomst> => {
      throw new Error("meteen stuk");
    };
    const antwoord = await behandelVerzoek(verzoek(), omgeving(), lees);
    expect(await antwoord.json()).toMatchObject({ ok: false, fout: "interne_fout" });
  });
});
