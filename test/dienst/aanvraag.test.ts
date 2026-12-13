import { describe, expect, it } from "vitest";
import { MODEL, SYSTEEMTEKST, bouwAanvraag, clientOpties } from "../../src/dienst/aanvraag.js";
import { LEZING_SCHEMA } from "../../src/lezing/lezing.js";
import { JPEG, PNG, echt } from "./hulp.js";

describe("bouwAanvraag", () => {
  const aanvraag = bouwAanvraag({ type: "image/png", base64: PNG }, "Voorbeeld Naam");

  it("vraagt het model uit de spec, zonder stroom", () => {
    expect(MODEL).toBe("claude-opus-5-5");
    expect(aanvraag.model).toBe(MODEL);
    expect(aanvraag.stream).toBeUndefined();
    expect(aanvraag.max_tokens).toBe(16000);
  });

  it("dwingt het antwoordformaat af met het schema van de lezing", () => {
    expect(aanvraag.output_config?.format).toEqual({ type: "json_schema", schema: LEZING_SCHEMA });
  });

  it("zet de inspanning op high", () => {
    expect(aanvraag.output_config?.effort).toBe("high");
  });

  it("stelt het denken niet zelf in: dit model aanvaardt geen budget en geen uit", () => {
    expect(aanvraag.thinking).toBeUndefined();
    expect(aanvraag.tool_choice).toBeUndefined();
  });

  it("laat de API een ander model nemen als het eerste weigert", () => {
    expect(aanvraag.fallbacks).toBe("default");
    expect(aanvraag.betas).toEqual(["server-side-fallback-2026-07-01"]);
  });

  it("stuurt één bericht met eerst het beeld en dan de vraag", () => {
    expect(aanvraag.messages).toHaveLength(1);
    const [eerste] = aanvraag.messages;
    expect(eerste?.role).toBe("user");
    expect(eerste?.content).toEqual([
      { type: "image", source: { type: "base64", media_type: "image/png", data: PNG } },
      { type: "text", text: 'Lees de rij met de naam "Voorbeeld Naam".' },
    ]);
  });

  it("geeft het type van een JPEG door", () => {
    const jpeg = bouwAanvraag({ type: "image/jpeg", base64: JPEG }, "Voorbeeld Naam");
    expect(jpeg.messages[0]?.content).toMatchObject([
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: JPEG } },
      { type: "text" },
    ]);
  });

  it("zet de naam van de rij niet in de systeemtekst", () => {
    expect(aanvraag.system).toBe(SYSTEEMTEKST);
    expect(SYSTEEMTEKST).not.toContain("Voorbeeld Naam");
  });

  it.each([
    ["  Voorbeeld   Naam  ", "Voorbeeld Naam"],
    ["Voorbeeld\nNaam", "Voorbeeld Naam"],
    ['Voor"beeld', "Voorbeeld"],
  ])("maakt de naam %j schoon voor ze in de vraag komt", (ruw, schoon) => {
    const vraag = bouwAanvraag({ type: "image/png", base64: PNG }, ruw);
    expect(vraag.messages[0]?.content).toMatchObject([
      { type: "image" },
      { type: "text", text: `Lees de rij met de naam "${schoon}".` },
    ]);
  });

  it("kapt een naam af op 80 tekens", () => {
    const vraag = bouwAanvraag({ type: "image/png", base64: PNG }, "a".repeat(200));
    expect(vraag.messages[0]?.content).toMatchObject([
      { type: "image" },
      { type: "text", text: `Lees de rij met de naam "${"a".repeat(80)}".` },
    ]);
  });
});

describe("de systeemtekst", () => {
  it("noemt geen enkele code uit de config", () => {
    for (const code of Object.keys(echt.codes)) {
      if (code === "-") continue;
      expect(SYSTEEMTEKST).not.toMatch(new RegExp(`\\b${code}\\b`));
    }
  });

  it("zegt dat twijfel melden beter is dan gokken", () => {
    expect(SYSTEEMTEKST).toContain("twijfel");
    expect(SYSTEEMTEKST).toContain("wekker");
  });

  it("bevat geen lange streepjes", () => {
    expect(SYSTEEMTEKST).not.toMatch(/[–—]/);
  });
});

describe("clientOpties", () => {
  it("geeft de sleutel door zonder witruimte eromheen", () => {
    expect(clientOpties(" verzonnen-sleutel\n").apiKey).toBe("verzonnen-sleutel");
  });

  it("laat de SDK niets loggen", () => {
    expect(clientOpties("verzonnen-sleutel").logLevel).toBe("off");
  });

  it("begrenst het wachten: drie minuten per poging en één herkansing", () => {
    expect(clientOpties("verzonnen-sleutel")).toMatchObject({ timeout: 180_000, maxRetries: 1 });
  });
});
