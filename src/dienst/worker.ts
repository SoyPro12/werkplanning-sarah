import Anthropic from "@anthropic-ai/sdk";
import ruweConfig from "../../config/rooster.json" with { type: "json" };
import { leesConfig } from "../kern/config.js";
import { clientOpties } from "./aanvraag.js";
import { leesRooster } from "./dienst.js";
import { behandelVerzoek } from "./http.js";
import type { Omgeving } from "./http.js";

// Een fout in de config stopt de Worker bij het opstarten, niet bij Sarah's eerste foto.
const config = leesConfig(ruweConfig);

/**
 * De ingang voor Cloudflare Workers. Dit is het enige bestand dat met het
 * netwerk praat: het maakt de client voor de Messages API en geeft de rest
 * door aan behandelVerzoek. De sleutel en de naam van de rij komen uit de
 * geheimen van de Worker.
 */
export default {
  fetch(request: Request, omgeving: Omgeving): Promise<Response> {
    return behandelVerzoek(request, omgeving, (beeld) => {
      const client = new Anthropic(clientOpties(omgeving.ANTHROPIC_API_KEY ?? ""));
      return leesRooster(beeld, {
        vraagModel: (aanvraag) => client.beta.messages.create(aanvraag),
        config,
        rijNaam: omgeving.RIJ_NAAM ?? "",
      });
    });
  },
};
