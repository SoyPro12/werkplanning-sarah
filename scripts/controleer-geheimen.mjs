// Zoekt in de repo naar wat er niet in mag staan: het adres van de dienst en namen.
// De repo is publiek. Gebruik:
//   node scripts/controleer-geheimen.mjs            alle bestanden in git, en nieuwe die git niet negeert
//   node scripts/controleer-geheimen.mjs --staged   alleen wat klaarstaat voor een commit
// Namen komen uit RIJ_NAAM en VERBODEN_NAMEN (komma's ertussen), uit de omgeving
// of uit .dev.vars en .env. Zonder namen controleert het script alleen het adres.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Een echt adres heeft twee delen voor het domein: eerst de dienst, dan het account.
// "*.workers.dev" in een uitleg valt hier niet onder.
const ADRES = /[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*\.workers\.dev/i;

/**
 * @param {string} tekst
 * @param {readonly string[]} namen
 * @returns {{ regel: number, soort: "adres" | "naam" }[]}
 */
export function vindLekken(tekst, namen = []) {
  const zoek = namen.map((n) => n.trim().toLowerCase()).filter((n) => n.length >= 3);
  const lekken = [];
  const regels = tekst.split("\n");
  for (let i = 0; i < regels.length; i++) {
    const regel = regels[i] ?? "";
    if (ADRES.test(regel)) lekken.push({ regel: i + 1, soort: /** @type {const} */ ("adres") });
    const klein = regel.toLowerCase();
    if (zoek.some((n) => klein.includes(n))) lekken.push({ regel: i + 1, soort: /** @type {const} */ ("naam") });
  }
  return lekken;
}

/**
 * Leest NAAM=waarde uit de tekst van een .env- of .dev.vars-bestand.
 * @param {string} tekst
 * @param {string} sleutel
 * @returns {string | undefined}
 */
export function leesWaarde(tekst, sleutel) {
  for (const regel of tekst.split("\n")) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(regel);
    if (m && m[1] === sleutel) return (m[2] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return undefined;
}

function verzamelNamen() {
  const namen = [];
  for (const sleutel of ["RIJ_NAAM", "VERBODEN_NAMEN"]) {
    let waarde = process.env[sleutel];
    for (const bestand of [".dev.vars", ".env"]) {
      if (!waarde && existsSync(bestand)) waarde = leesWaarde(readFileSync(bestand, "utf8"), sleutel);
    }
    if (waarde) namen.push(...waarde.split(","));
  }
  return namen;
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  const staged = process.argv.includes("--staged");
  const lijst = staged
    ? git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"])
    : git(["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  const bestanden = lijst.split("\0").filter(Boolean);
  const namen = verzamelNamen();
  let aantal = 0;
  for (const bestand of bestanden) {
    let tekst;
    try {
      tekst = staged ? git(["show", `:${bestand}`]) : readFileSync(bestand, "utf8");
    } catch {
      continue; // verwijderd of niet leesbaar
    }
    if (tekst.includes("\0")) continue; // binair
    for (const lek of vindLekken(tekst, namen)) {
      aantal++;
      // Toon alleen de plaats, nooit de inhoud van de regel.
      console.error(`${bestand}:${lek.regel}: ${lek.soort === "adres" ? "adres van een dienst op workers.dev" : "een naam die niet in git mag"}`);
    }
  }
  if (namen.length === 0) console.error("Let op: geen RIJ_NAAM of VERBODEN_NAMEN gevonden, alleen het adres is gecontroleerd.");
  if (aantal > 0) {
    console.error(`${aantal} vondst(en). De repo is publiek: haal ze weg voor je commit.`);
    process.exit(1);
  }
  console.log(`Geen adres${namen.length ? " of naam" : ""} gevonden in ${bestanden.length} bestanden.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
