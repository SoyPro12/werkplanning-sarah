import { isKleur } from "./kleur.js";
import type { Kleur } from "./kleur.js";
import { TIJDZONE, isGeldigeTijd, minutenVanDag } from "./tijd.js";
import type { CodeConfig, RoosterConfig, Shifttype } from "./types.js";

/** Een ongeldige config. `fouten` bevat elke fout apart. */
export class ConfigFout extends Error {
  readonly fouten: readonly string[];

  constructor(fouten: readonly string[]) {
    super(`Ongeldige config:\n- ${fouten.join("\n- ")}`);
    this.name = "ConfigFout";
    this.fouten = fouten;
  }
}

function isObject(waarde: unknown): waarde is Record<string, unknown> {
  return typeof waarde === "object" && waarde !== null && !Array.isArray(waarde);
}

function isTijd(waarde: unknown): waarde is string {
  return typeof waarde === "string" && isGeldigeTijd(waarde);
}

function toon(waarde: unknown): string {
  return typeof waarde === "string" ? `"${waarde}"` : String(waarde);
}

/**
 * Leest een optionele verwachte kleur. Geeft undefined bij een ontbrekend
 * veld en bij een fout, en meldt die fout: de config wordt dan als geheel
 * geweigerd. "anders" zegt niet welke kleur de cel heeft en kan dus geen
 * verwachting zijn.
 */
function leesKleur(waarde: unknown, plek: string, fouten: string[]): Kleur | undefined {
  if (waarde === undefined) return undefined;
  if (!isKleur(waarde)) {
    fouten.push(`${plek} ${toon(waarde)} is geen bekende kleur`);
    return undefined;
  }
  if (waarde === "anders") {
    fouten.push(`${plek} "anders" kan geen verwachte kleur zijn`);
    return undefined;
  }
  return waarde;
}

/** Normaliseert een code uit de config of uit een cel: bijgesneden, in hoofdletters. */
export function normaliseerCode(code: string): string {
  return code.trim().toUpperCase();
}

interface GelezenShifttypes {
  /** Alleen de shifttypes zonder fout. */
  shifttypes: Record<string, Shifttype>;
  /** Elke geldige wekkertijd, ook van een shifttype met een andere fout, zodat alle fouten samen gemeld worden. */
  wekkers: Map<string, string>;
  /** Elke naam die in de config staat, geldig of niet. */
  namen: Set<string>;
}

function leesShifttypes(ruw: unknown, fouten: string[]): GelezenShifttypes {
  // Zonder prototype, zodat een shifttype dat "__proto__" of "constructor" heet een gewone sleutel is.
  const shifttypes = Object.create(null) as Record<string, Shifttype>;
  const wekkers = new Map<string, string>();
  const namen = new Set<string>();
  if (!isObject(ruw)) {
    fouten.push("shifttypes ontbreekt of is geen object");
    return { shifttypes, wekkers, namen };
  }
  for (const [sleutel, waarde] of Object.entries(ruw)) {
    if (sleutel === "vrij") {
      fouten.push('shifttype "vrij" kan niet: die naam is voorbehouden voor vrije dagen');
      continue;
    }
    namen.add(sleutel);
    if (!isObject(waarde)) {
      fouten.push(`shifttype ${sleutel}: is geen object`);
      continue;
    }
    const naam = waarde["naam"];
    const wekker = waarde["wekker"];
    const naamGeldig = typeof naam === "string" && naam.trim() !== "";
    if (!naamGeldig) fouten.push(`shifttype ${sleutel}: naam ontbreekt`);

    // Een ontbrekend veld is geen null: "geen wekker" moet een bewuste keuze zijn.
    let wekkerGeldig = true;
    if (wekker === undefined) {
      fouten.push(`shifttype ${sleutel}: wekker ontbreekt, geef een tijd of null`);
      wekkerGeldig = false;
    } else if (wekker !== null && !isTijd(wekker)) {
      fouten.push(`shifttype ${sleutel}: wekker ${toon(wekker)} is geen tijd in de vorm HH:MM`);
      wekkerGeldig = false;
    }
    if (isTijd(wekker)) wekkers.set(sleutel, wekker);

    if (naamGeldig && wekkerGeldig) {
      shifttypes[sleutel] = { naam: naam.trim(), wekker: isTijd(wekker) ? wekker : null };
    }
  }
  return { shifttypes, wekkers, namen };
}

interface GelezenCodes {
  /** De codes zonder fout in type of uren. */
  codes: Record<string, CodeConfig>;
  /** True als minstens één code een veld kleur heeft, geldig of niet. */
  heeftKleur: boolean;
  /** De codes zonder veld kleur. */
  zonderKleur: string[];
}

function leesCodes(
  ruw: unknown,
  bekendeTypes: ReadonlySet<string>,
  fouten: string[],
): GelezenCodes {
  const codes: Record<string, CodeConfig> = {};
  const zonderKleur: string[] = [];
  let heeftKleur = false;
  if (!isObject(ruw) || Object.keys(ruw).length === 0) {
    fouten.push("codes ontbreekt of is leeg");
    return { codes, heeftKleur, zonderKleur };
  }
  const gezien = new Set<string>();
  for (const [sleutel, waarde] of Object.entries(ruw)) {
    const code = normaliseerCode(sleutel);
    if (code === "") {
      fouten.push("codes: een lege code kan niet");
      continue;
    }
    if (gezien.has(code)) {
      fouten.push(`code ${code}: staat twee keer in de config`);
      continue;
    }
    gezien.add(code);
    if (!isObject(waarde)) {
      fouten.push(`code ${code}: is geen object`);
      continue;
    }
    const type = waarde["type"];
    const begin = waarde["begin"];
    const einde = waarde["einde"];
    if (waarde["kleur"] === undefined) zonderKleur.push(code);
    else heeftKleur = true;
    const kleur = leesKleur(waarde["kleur"], `code ${code}: kleur`, fouten);
    if (type === "vrij") {
      if (begin !== undefined || einde !== undefined) {
        fouten.push(`code ${code}: een vrije dag heeft geen begin of einde`);
        continue;
      }
      codes[code] = kleur ? { soort: "vrij", kleur } : { soort: "vrij" };
      continue;
    }
    const typeGeldig = typeof type === "string" && bekendeTypes.has(type);
    if (!typeGeldig) fouten.push(`code ${code}: shifttype ${toon(type)} bestaat niet`);
    if (!isTijd(begin)) {
      fouten.push(`code ${code}: begin ${toon(begin)} is geen tijd in de vorm HH:MM`);
    }
    if (!isTijd(einde)) {
      fouten.push(`code ${code}: einde ${toon(einde)} is geen tijd in de vorm HH:MM`);
    }
    if (!isTijd(begin) || !isTijd(einde)) continue;
    if (begin === einde) {
      fouten.push(`code ${code}: begin en einde zijn gelijk (${begin})`);
      continue;
    }
    // Ook met een foute kleur gaat de code mee naar de controle van de wekkers.
    if (typeGeldig) {
      codes[code] = kleur
        ? { soort: "shift", type, begin, einde, kleur }
        : { soort: "shift", type, begin, einde };
    }
  }
  return { codes, heeftKleur, zonderKleur };
}

/**
 * Kleuren zijn alles of niets. Een code zonder kleur zou stil aan de
 * kleurcontrole ontsnappen, en zonder kleur voor de lege cel gaat een shift
 * die als lege cel gelezen is door als vrije dag.
 */
function controleerKleuren(
  gelezen: GelezenCodes,
  heeftLegeCelKleur: boolean,
  fouten: string[],
): void {
  if (!gelezen.heeftKleur && !heeftLegeCelKleur) return;
  for (const code of gelezen.zonderKleur) {
    fouten.push(`code ${code}: kleur ontbreekt. Geef elke code een kleur, of geen enkele`);
  }
  if (!heeftLegeCelKleur) {
    fouten.push("legeCelKleur ontbreekt. Wie de codes een kleur geeft, geeft ook de lege cel een kleur");
  }
}

/**
 * Een wekker moet vroeger op de dag vallen dan het begin van de shift en dan
 * de avondrun. De automatisering zet de wekker de avond ervoor, en een
 * Klok-wekker gaat af op het eerstvolgende moment met die kloktijd.
 */
function controleerWekkers(
  wekkers: ReadonlyMap<string, string>,
  codes: Record<string, CodeConfig>,
  avondrun: string | null,
  fouten: string[],
): void {
  for (const [sleutel, wekker] of wekkers) {
    if (avondrun !== null && minutenVanDag(wekker) >= minutenVanDag(avondrun)) {
      fouten.push(
        `shifttype ${sleutel}: wekker ${wekker} valt niet voor de avondrun van ${avondrun} en zou dezelfde avond afgaan`,
      );
    }
    for (const [code, instelling] of Object.entries(codes)) {
      if (instelling.soort !== "shift" || instelling.type !== sleutel) continue;
      if (minutenVanDag(wekker) >= minutenVanDag(instelling.begin)) {
        fouten.push(
          `shifttype ${sleutel}: wekker ${wekker} valt niet voor het begin van code ${code} (${instelling.begin})`,
        );
      }
    }
  }
}

/**
 * Controleert een ingelezen config en geeft hem terug in een vaste vorm.
 * Gooit een ConfigFout met alle fouten als er iets niet klopt.
 */
export function leesConfig(ruw: unknown): RoosterConfig {
  if (!isObject(ruw)) throw new ConfigFout(["de config is geen object"]);
  const fouten: string[] = [];

  if (ruw["tijdzone"] !== TIJDZONE) {
    fouten.push(`tijdzone moet ${TIJDZONE} zijn, niet ${toon(ruw["tijdzone"])}`);
  }

  const agenda = ruw["agenda"];
  if (typeof agenda !== "string" || agenda.trim() === "") {
    fouten.push("agenda ontbreekt: geef de naam van de agenda voor de shiften");
  }

  const avondrun = ruw["avondrun"];
  if (!isTijd(avondrun)) {
    fouten.push(`avondrun ${toon(avondrun)} is geen tijd in de vorm HH:MM`);
  }

  const demodata = ruw["demodata"] === undefined ? false : ruw["demodata"];
  if (typeof demodata !== "boolean") {
    fouten.push("demodata moet true of false zijn");
  }

  const legeCel = ruw["legeCel"] === undefined ? "onzeker" : ruw["legeCel"];
  if (legeCel !== "vrij" && legeCel !== "onzeker") {
    fouten.push(`legeCel moet "vrij" of "onzeker" zijn, niet ${toon(legeCel)}`);
  }

  const legeCelKleur = leesKleur(ruw["legeCelKleur"], "legeCelKleur", fouten);

  const { shifttypes, wekkers, namen } = leesShifttypes(ruw["shifttypes"], fouten);
  const gelezenCodes = leesCodes(ruw["codes"], namen, fouten);
  const { codes } = gelezenCodes;
  controleerKleuren(gelezenCodes, ruw["legeCelKleur"] !== undefined, fouten);
  controleerWekkers(wekkers, codes, isTijd(avondrun) ? avondrun : null, fouten);

  if (
    fouten.length > 0 ||
    typeof agenda !== "string" ||
    !isTijd(avondrun) ||
    typeof demodata !== "boolean" ||
    (legeCel !== "vrij" && legeCel !== "onzeker")
  ) {
    throw new ConfigFout(fouten);
  }

  return {
    tijdzone: TIJDZONE,
    agenda: agenda.trim(),
    avondrun,
    demodata,
    legeCel,
    ...(legeCelKleur ? { legeCelKleur } : {}),
    shifttypes,
    codes,
  };
}
