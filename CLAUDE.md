# Werkplanning Sarah

Sarah krijgt haar rooster als foto: een schermafbeelding met een hele maand en één rij per medewerker. Dit project zet die foto om in items in haar Apple-kalender en zet elke avond haar wekker voor de volgende shift.

Gekozen door Jonas op 12 december 2026: een opdracht in de app Opdrachten (Shortcuts) op haar iPhone, met een kleine dienst erachter. Er komt geen native app. Op 13 december 2026 koos hij Cloudflare Workers voor de dienst, en dat de hele schermafbeelding naar de dienst gaat. Het plan en de fasen staan in `task_plan.md`, de regels in `docs/spec.md` (kern), `docs/spec-lezing.md` (lezing) en `docs/spec-dienst.md` (dienst).

## Werkinstructies

Letterlijk uit `fable-prompt.md` in skills-library. Pas de tekst niet aan; wijzigingen gebeuren daar.

Voor elk model:

```
-Before you say it's done, run the tests and show me the output. If something is missing or broken, tell me instead of working around it
-Work through ordinary obstacles such as errors and timeouts. Leave deliberate blocks alone and tell me about them, and still ask before risky or destructive actions
-In CLAUDE.md and other rule files, propose removing outdated cautions, strict style rules and "think less" lines: show me the diff and wait for my yes before you change them. Keep rules that protect data, secrets or production
-Before you start, say in a line what you're about to do; brief updates while you work help the user follow along. Close with a short recap that stands on its own (what you found, what you did, and what's next), so a reader who only sees the last message has the full picture
```

Alleen voor Fable 5.2:

```
Instructions for Fable 5.2:
Fable 5.2
-Effort lv High
-Every thread that runs on Fable 5.2 gets effort level high: start each new Fable thread with effort high, and if a Fable thread is running at a lower level, switch it to high before it does any work
-Please avoid stopping while you still owe work the user asked for. Be persistent and do not stop unless needed. While status notes are welcome, as is clarifying with the user on open decisions, carry on with work that does not depend on the user's answer without unnecessary stops
-This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it. Disregard this for minimal changes
-I let you decide when to delegate
```

Voor de regel over regelbestanden geldt in dit project: stel eerst voor wat je wil schrappen of herschrijven, en wacht op het ja van Jonas voor je `CLAUDE.md`, een skill of een subagent aanpast (keuze van Jonas, 31 december 2026).

## Obsidian-vault bijhouden

- De projectnotities staan in `C:\Users\jonas\Obsidian Vault\Obsidian Vault\Werkplanning Sarah\` (in WSL: `/mnt/c/Users/jonas/Obsidian Vault/Obsidian Vault/Werkplanning Sarah/`): de hub `Werkplanning Sarah.md`, `Beslissingen.md`, `Logboek.md` en `Architectuur.md`, met properties `type`, `project`, `status`, `repo`, `bijgewerkt`. Lees bij de start van elke taak de hub en de laatste ingangen van `Logboek.md` en `Beslissingen.md`, zodat je weet waar het project staat.
- Draai de skill `/vault-bijwerken` in dezelfde sessie, zonder het te vragen, telkens als: een taak af is, een PR geopend of gemerged is, er een beslissing valt, of de architectuur verandert. Dit is Jonas' vaste opdracht om op te slaan. Bereik je de vault niet, dan schrijft de skill naar `vault-updates/` in de repo.
- Schrijf in de vault alleen in de projectmap van dit project, en overschrijf Jonas' eigen tekst niet.
- Zet in de vault en in `vault-updates/` geen namen van collega's, geen inhoud van een roosterfoto en niet het adres van de dienst (harde regel 4 en 7).
- Een taak is pas af als de vault bijgewerkt is.

## Onderdelen

- `src/kern/`: TypeScript zonder netwerk. Shiftcode naar tijden, wekkertijd, controle van een uitgelezen rooster.
- `src/lezing/`: TypeScript zonder netwerk. Het antwoordformaat waarin het model de foto teruggeeft, de omzetting naar invoer voor de kern, en het samenvoegen van twee lezingen van dezelfde foto. Een dag is zeker als beide lezingen dezelfde code zien en elke lezing zeker is of door de kleur van de cel gesteund wordt (keuze van Jonas, 14 december 2026).
- `config/rooster.json`: de echte shiftcodes uit Sarah's rij, hun uren, hun kleur op het rooster en de wekkertijden. Jonas gaf de uren op 13 december 2026.
- `src/dienst/`: de dienst op Cloudflare Workers, uitgerold sinds 14 december 2026. Neemt een foto aan op `POST /rooster`, laat Claude hem twee keer lezen en haalt het resultaat door de kern. Alleen `worker.ts` praat met het netwerk. Instellingen in `wrangler.jsonc`. Het adres staat niet in git, want de repo is publiek.
- `.github/workflows/`: `tests.yml` draait bij elke pull request, `uitrollen.yml` rolt de dienst uit en start alleen met de hand. De omgeving `productie` laat alleen `main` toe en wacht op de goedkeuring van Jonas.
- `src/dienst/kalender.ts`: zet het plan om in het veld `kalender` dat de opdracht leest: items voor "Werk", en per onzekere dag keuzes die de kern al gepland heeft. Bevat ook `MARKERING` en `WEKKER_PATROON`, die in de handleidingen terugkomen.
- De opdracht "Rooster inlezen" (fase 3) en de automatisering "Wekker voor morgen" (fase 4) op de iPhone. Ze worden met de hand gebouwd volgens `docs/opdracht-rooster-inlezen.md` en `docs/automatisering-wekker.md`. Verandert de notitie of de markering, werk dan ook die handleidingen bij: een test vergelijkt ze.

## Commando's

- `npm test`: alle tests.
- `npm run typecheck`: TypeScript-controle zonder uitvoer.
- `npm run geheimen`: zoekt in de repo naar het adres van de dienst en naar namen (`RIJ_NAAM`, `VERBODEN_NAMEN`). Draait ook in `tests.yml`.
- `npm run bouw`: bouwt de Worker met `wrangler deploy --dry-run`. Rolt niets uit.

## Harde regels

1. Gok nooit. Een twijfelachtige uitlezing wordt "onzeker" en krijgt geen kalenderitem en geen wekker voor Sarah of Jonas hem bevestigt. Twijfel van het model telt niet als twijfel wanneer twee lezingen dezelfde code geven en de kleur bij die code past. Een kleur die de code tegenspreekt, telt altijd als twijfel.
2. Werk test-driven aan alles wat tijden, kalenderitems of wekkers berekent: eerst de falende test, dan de code. Een fout daar betekent dat Sarah te laat komt.
3. Meld niets als klaar zonder de tests te draaien en de uitvoer te tonen. Ontbreekt iets of is iets kapot, meld dat.
4. Echte roosterfoto's en namen van collega's staan alleen in `private/`. Ze komen niet in git, logs, tests of fixtures.
5. Een tijd heeft altijd een datum en de tijdzone Europe/Brussels. Geef nooit een losse "08:00" door als tijdstip.
6. Wekkertijden komen uit `config/rooster.json`. Verzin geen wekkertijd voor een shifttype zonder ingestelde tijd. Vraag Jonas.
7. Geheimen staan in `.env` of in de geheimen van de hostingdienst, nooit in code. Sarah's naam op het rooster is zo'n geheim (`RIJ_NAAM`).
8. De dienst bewaart en logt niets. Uitrollen gebeurt alleen via `uitrollen.yml`, gestart door Jonas.
9. Installeer geen skill, plugin of betaalde dienst zonder het ja van Jonas.
10. Antwoord Jonas in het Nederlands.

## Werkwijze

1. Zoek bij de start van een taak in het geheugen (claude-mem of het projectgeheugen) naar eerdere beslissingen. Herhaal geen werk dat al gedaan is.
2. Gebruik planning-with-files als werk over meerdere sessies loopt: `task_plan.md`, `findings.md` en `progress.md` in de hoofdmap.
3. Volg agent-skills bij een wijziging aan code (`src/`, `scripts/`, de workflows): korte spec, dan tests, dan code, dan een code review voor je iets als klaar meldt. Een wijziging aan alleen documentatie of regelbestanden heeft die stappen niet nodig.
4. Vraagt een taak om een vaardigheid die het project niet heeft (bijvoorbeeld opdrachten bouwen of een nieuwe hostingdienst), zoek dan eerst met find-skills (skills.sh en `npx skills find`). Toon Jonas de beste opties met aantal installaties en GitHub-sterren.
5. Haal teksten die blijven staan (README, documentatie, handleidingen, teksten in de opdracht) door Humanizer voor je ze oplevert. Voor antwoorden in het gesprek hoeft dat niet (keuze van Jonas, 31 december 2026).
6. Test de opdracht en de automatisering op een echte iPhone en bekijk het resultaat voor je zegt dat het werkt. Playwright is alleen voor web-onderdelen, zoals een testpagina voor de dienst. Gebruik daarvoor de skill `playwright-cli`. Ontbreekt het commando op dit toestel, installeer het dan met `npm install -g @playwright/cli@latest`.
7. Schrijf notities voor Jonas' Obsidian-vault met obsidian-skills, in Obsidian-flavored Markdown (wikilinks, callouts, properties). Gebruik Bases en Canvas waar dat past, bijvoorbeeld een Base met shiften per week.
8. Komt een werkwijze voor de tweede keer terug, stel dan voor er met skill-creator een skill van te maken.
9. Draai de automation-recommender van claude-code-setup opnieuw als het project sterk verandert, bijvoorbeeld wanneer de opdracht op de iPhone of een tweede gebruiker erbij komt. Laatst gedraaid op 14 december 2026. Vraag Jonas dan ook om `/doctor prompt-audit` te draaien, en pas niets aan zonder Jonas' ja.
10. Maak met archify een diagram bij de start van een grote wijziging, bijvoorbeeld de weg van foto naar dienst naar kalender naar wekker, of een nieuwe fase uit `task_plan.md`. Gebruik `archify-pr` bij een PR die de architectuur, een datastroom of een schema verandert. Zet in een diagram geen namen, geen inhoud van een roosterfoto en niet het adres van de dienst.
11. Gebruik claude-obsidian wanneer onderzoek, artikels of beslissingen van dit project in Jonas' Obsidian-vault moeten landen: gelinkte notities met bronnen, en af en toe de health check (dode links, wezen). Schrijf nooit in mappen die gesynchroniseerd of overschreven worden. De vault staat op Jonas' laptop: een cloudsessie kan er niet in schrijven en levert de notitie dan als bestand.
12. Laat met Elephant-Goldfish Model (EGM) een spec of plan met ontwerpkeuzes nalezen voor je begint te bouwen, met `/egm:egm-review <pad>`. Gebruik `/egm:egm-review-loop` voor teksten die geen code zijn en `/egm:egm-drift-report <map met docs>` bij een mijlpaal. Het is een reviewstap, geen tweede manier van plannen.
13. Scan met SkillSpector elke skill of plugin van buitenaf voor je hem installeert, met `skillspector scan <map of GitHub-link> --no-llm`, en toon het resultaat bij het voorstel. Een schone scan is geen garantie. Ontbreekt het commando op dit toestel, installeer het dan met `uv tool install --python 3.13 skillspector`.

## Automations

- Hooks in `.claude/hooks/`: bewerken van `.env`-bestanden, van `.dev.vars` (de lokale geheimen van Wrangler) en van alles in `private/` is geblokkeerd, en na een wijziging in `src/`, `test/` of `config/` draaien de tests. Na een wijziging aan een TypeScript-bestand draait ook de typecontrole, en een `git commit` wordt tegengehouden als er een adres van de dienst of een naam klaarstaat. Dat geldt alleen in een lokale sessie. In een cloudsessie draaien deze hooks niet: draai daar `npm test`, `npm run typecheck` en `npm run geheimen` zelf en schrijf niets in `private/` of `.env`.
- Subagents in `.claude/agents/`: `privacy-reviewer` na werk aan foto's, opslag, logging of kalendertoegang. `test-writer` voor randgevallen zoals nachtshiften en zomer- of wintertijd.
- Skills: `/uitrol-check` voor Jonas de dienst uitrolt. `/shift-parser-check` om een nieuwe roosterfoto te testen. Een cloudsessie bereikt `*.workers.dev` niet: daar draait Jonas de aanvraag op zijn laptop en plakt hij de uitvoer. `planning-conventies` met tijdzone, nachtshiftregels, shiftcodes en wekkertijden.
- Plugins: planning-with-files en agent-skills hangen sinds 12 december 2026 aan Jonas' claude.ai-account en laden zo in een cloudsessie. Een cloudsessie laadt geen plugins uit `.claude/settings.json`.
- Plugins op een nieuw toestel: ontbreken de plugins uit `.claude/settings.json` in `claude plugin list` (nieuw toestel of nieuwe kloon), voeg dan elke marketplace uit `extraKnownMarketplaces` toe met `claude plugin marketplace add <repo>` en installeer elke plugin uit `enabledPlugins` met `claude plugin install <plugin>@<marketplace> --scope project`. Vraag Jonas daarna om `/reload-plugins` te draaien. In een cloud-sessie hoeft dit niet.
- Overgenomen skills in `.claude/skills/`: `planning-with-files` en de skills van agent-skills (onder meer `spec-driven-development`, `test-driven-development`, `code-review-and-quality`). Ze zijn het vangnet voor een sessie waarin de plugins ontbreken. Daarnaast `wrangler` van Cloudflare, geïnstalleerd op 13 december 2026 met het ja van Jonas. Cherri wil Jonas niet: de opdracht komt er zonder. Versies staan in `skills-lock.json`; werk ze bij met `npx skills update`.
- archify en archify-pr staan sinds 14 december 2026 als kopie in `.claude/skills/`, geïnstalleerd vanaf de officiële GitHub-repo `tt-a1i/archify`. claude-obsidian is een plugin in `.claude/settings.json` en laadt dus alleen in een lokale sessie.
- Geheugen: het projectgeheugen is de bron tussen sessies. claude-mem bewaart in een cloudsessie alleen binnen de container. Zet er geen namen van collega's of inhoud van een roosterfoto in.
- MCP: context7 voor actuele documentatie van libraries en Apple-onderdelen. Voor werk in de browser is er de skill `playwright-cli`, geen MCP-server.

## Research library
Earlier research is in the public repository SoyPro12/research-agent. Before you research a topic,
compare tools or choose an architecture, read its index:
https://raw.githubusercontent.com/SoyPro12/research-agent/main/INDEX.md
Open the files the index lists (same base URL plus the path) and build on them instead of repeating
the work. Check the date of a report before relying on it. The library is read-only from here: new
research is requested in the Research Agent project.
