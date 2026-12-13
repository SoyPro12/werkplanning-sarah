import { describe, expect, it } from "vitest";
import worker from "../../src/dienst/worker.js";
import type { Omgeving } from "../../src/dienst/http.js";

// De ingang zelf, zonder netwerk: elk verzoek hieronder strandt voor de aanroep naar Claude.
const volledig: Omgeving = {
  ANTHROPIC_API_KEY: "verzonnen-sleutel",
  DIENST_GEHEIM: "een-verzonnen-geheim-van-ruim-32-tekens",
  RIJ_NAAM: "Voorbeeld Naam",
  LIMIET: { limit: async () => ({ success: true }) },
};

async function fout(request: Request, omgeving: Omgeving): Promise<{ status: number; fout: string }> {
  const antwoord = await worker.fetch(request, omgeving);
  return { status: antwoord.status, fout: ((await antwoord.json()) as { fout: string }).fout };
}

describe("de Worker", () => {
  it("laadt de echte config en antwoordt op een onbekend adres", async () => {
    expect(await fout(new Request("https://dienst.example/"), volledig)).toEqual({ status: 404, fout: "onbekend_adres" });
  });

  it("meldt een Worker zonder instellingen", async () => {
    const request = new Request("https://dienst.example/rooster", { method: "POST", body: "{}" });
    expect(await fout(request, {})).toEqual({ status: 500, fout: "niet_ingesteld" });
  });

  it("weigert een aanvraag zonder geheim", async () => {
    const request = new Request("https://dienst.example/rooster", { method: "POST", body: "{}" });
    expect(await fout(request, volledig)).toEqual({ status: 401, fout: "geen_toegang" });
  });
});
