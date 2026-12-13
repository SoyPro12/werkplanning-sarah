import { describe, expect, it } from "vitest";
import { ModelFout, leesAntwoord } from "../../src/dienst/antwoord.js";
import type { Modelbericht } from "../../src/dienst/antwoord.js";
import { bericht } from "./hulp.js";

function gooitCode(actie: () => unknown): string {
  try {
    actie();
  } catch (fout) {
    if (fout instanceof ModelFout) return fout.code;
    throw fout;
  }
  throw new Error("Er is geen ModelFout gegooid.");
}

function metInhoud(content: unknown[], stopReason = "end_turn"): Modelbericht {
  return { ...bericht(""), stop_reason: stopReason, content } as unknown as Modelbericht;
}

describe("leesAntwoord", () => {
  it("geeft de JSON uit het tekstblok terug", () => {
    expect(leesAntwoord(bericht('{"rijGevonden":false}'))).toEqual({ rijGevonden: false });
  });

  it("kijkt eerst naar een weigering, ook als er tekst is", () => {
    expect(gooitCode(() => leesAntwoord(bericht('{"a":1}', "refusal")))).toBe("model_geweigerd");
  });

  it("kijkt eerst naar een afgekapt antwoord, ook als de tekst toevallig JSON is", () => {
    expect(gooitCode(() => leesAntwoord(bericht('{"a":1}', "max_tokens")))).toBe("model_afgekapt");
  });

  it.each(["pause_turn", "tool_use", "stop_sequence", "model_context_window_exceeded", null])(
    "weigert een antwoord dat stopte met %j",
    (stopReason) => {
      const antwoord = { ...bericht('{"a":1}'), stop_reason: stopReason } as unknown as Modelbericht;
      expect(gooitCode(() => leesAntwoord(antwoord))).toBe("model_antwoord");
    },
  );

  it("weigert een antwoord zonder tekstblok", () => {
    const antwoord = metInhoud([{ type: "thinking", thinking: "", signature: "" }]);
    expect(gooitCode(() => leesAntwoord(antwoord))).toBe("model_antwoord");
  });

  it.each(["", "geen json", '{"half":'])("weigert tekst die geen JSON is (%j)", (tekst) => {
    expect(gooitCode(() => leesAntwoord(bericht(tekst)))).toBe("model_antwoord");
  });

  it("neemt het laatste tekstblok: na een weigering halverwege schrijft het andere model het hele antwoord", () => {
    const antwoord = metInhoud([
      { type: "text", text: '{"rijGevon' },
      { type: "fallback", from: { model: "a" }, to: { model: "b" } },
      { type: "text", text: '{"rijGevonden":true}' },
    ]);
    expect(leesAntwoord(antwoord)).toEqual({ rijGevonden: true });
  });

  it("herhaalt de tekst van het model niet in de melding", () => {
    try {
      leesAntwoord(bericht("geheime tekst van het model"));
    } catch (fout) {
      expect(fout).toBeInstanceOf(ModelFout);
      expect((fout as Error).message).not.toContain("geheime");
      return;
    }
    throw new Error("Er is geen fout gegooid.");
  });
});
