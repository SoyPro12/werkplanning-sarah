import { leesConfig } from "../../src/kern/config.js";

/**
 * Verzonnen codes en uren voor de tests. Ze staan los van config/rooster.json,
 * zodat de echte codes kunnen veranderen zonder dat de tests van de regels breken.
 */
export function demoRuw(): Record<string, unknown> {
  return {
    tijdzone: "Europe/Brussels",
    agenda: "Werk",
    avondrun: "20:00",
    shifttypes: {
      vroeg: { naam: "Vroege shift", wekker: "05:10" },
      laat: { naam: "Late shift", wekker: "09:00" },
      nacht: { naam: "Nachtshift", wekker: null },
      dag: { naam: "Dagshift", wekker: null },
    },
    codes: {
      V: { type: "vroeg", begin: "07:00", einde: "15:00" },
      L: { type: "laat", begin: "13:00", einde: "21:00" },
      N: { type: "nacht", begin: "21:00", einde: "07:00" },
      D: { type: "dag", begin: "09:00", einde: "17:00" },
      X: { type: "vrij" },
    },
  };
}

export const demo = leesConfig(demoRuw());
