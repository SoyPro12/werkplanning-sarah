# Werkplanning Sarah

Sarah krijgt haar rooster als foto: een schermafbeelding met een hele maand en één rij per medewerker. Dit project zet die foto om in items in haar Apple-kalender en zet elke avond haar wekker voor de volgende shift.

Gekozen door Jonas op 12 december 2026: een opdracht in de app Opdrachten (Shortcuts) op haar iPhone, met een kleine dienst erachter. Er komt geen native app. Het plan en de fasen staan in `task_plan.md`, de regels van de kern in `docs/spec.md`.

## Onderdelen

- `src/kern/`: TypeScript zonder netwerk. Shiftcode naar tijden, wekkertijd, controle van een uitgelezen rooster.
- `src/lezing/`: TypeScript zonder netwerk. Het antwoordformaat waarin het model de foto teruggeeft, en de omzetting naar invoer voor de kern.
- `config/rooster.json`: de echte shiftcodes uit Sarah's rij, hun uren, hun kleur op het rooster en de wekkertijden. Jonas gaf de uren op 13 december 2026.
- De dienst (fase 2): neemt een foto aan, laat Claude hem lezen en haalt het resultaat door de kern.
- De opdracht "Rooster inlezen" (fase 3) en de automatisering "Wekker voor morgen" (fase 4) op de iPhone.

## Commando's

- `npm test`: alle tests.
- `npm run typecheck`: TypeScript-controle zonder uitvoer.

## Harde regels

1. Gok nooit. Een twijfelachtige uitlezing wordt "onzeker" en krijgt geen kalenderitem en geen wekker voor Sarah of Jonas hem bevestigt.
2. Werk test-driven aan alles wat tijden, kalenderitems of wekkers berekent: eerst de falende test, dan de code. Een fout daar betekent dat Sarah te laat komt.
3. Meld niets als klaar zonder de tests te draaien en de uitvoer te tonen. Ontbreekt iets of is iets kapot, meld dat.
4. Echte roosterfoto's en namen van collega's staan alleen in `private/`. Ze komen niet in git, logs, tests of fixtures.
5. Een tijd heeft altijd een datum en de tijdzone Europe/Brussels. Geef nooit een losse "08:00" door als tijdstip.
6. Wekkertijden komen uit `config/rooster.json`. Verzin geen wekkertijd voor een shifttype zonder ingestelde tijd. Vraag Jonas.
7. Geheimen staan in `.env` of in de geheimen van de hostingdienst, nooit in code.
8. Installeer geen skill, plugin of betaalde dienst zonder het ja van Jonas.
9. Antwoord Jonas in het Nederlands.

## Werkwijze

1. Zoek bij de start van een taak in het geheugen (claude-mem of het projectgeheugen) naar eerdere beslissingen. Herhaal geen werk dat al gedaan is.
2. Gebruik planning-with-files bij elke taak van meer dan een paar stappen: `task_plan.md`, `findings.md` en `progress.md` in de hoofdmap.
3. Volg agent-skills: korte spec, dan tests, dan code, dan een code review voor je iets als klaar meldt.
4. Vraagt een taak om een vaardigheid die het project niet heeft (bijvoorbeeld opdrachten bouwen met Cherri of uitrollen naar Cloudflare Workers), zoek dan eerst met find-skills (skills.sh en `npx skills find`). Toon Jonas de beste opties met aantal installaties en GitHub-sterren.
5. Haal elke tekst voor mensen (README, documentatie, berichten, teksten in de opdracht) door Humanizer voor je hem oplevert.
6. Test de opdracht en de automatisering op een echte iPhone en bekijk het resultaat voor je zegt dat het werkt. Playwright is alleen voor web-onderdelen, zoals een testpagina voor de dienst.
7. Schrijf notities voor Jonas' Obsidian-vault in Obsidian-flavored Markdown (wikilinks, callouts, properties). Gebruik Bases en Canvas waar dat past, bijvoorbeeld een Base met shiften per week.
8. Komt een werkwijze voor de tweede keer terug, stel dan voor er met skill-creator een skill van te maken.
9. Draai de automation-recommender van claude-code-setup opnieuw als het project sterk verandert, bijvoorbeeld wanneer de dienst of de opdracht erbij komt.

## Automations

- Hooks in `.claude/hooks/`: bewerken van `.env`-bestanden en van alles in `private/` is geblokkeerd, en na een wijziging aan code draaien de tests. Dat geldt alleen in een lokale sessie. In een cloudsessie draaien deze hooks niet: draai daar `npm test` zelf na elke wijziging en schrijf niets in `private/` of `.env`.
- Subagents in `.claude/agents/`: `privacy-reviewer` na werk aan foto's, opslag, logging of kalendertoegang. `test-writer` voor randgevallen zoals nachtshiften en zomer- of wintertijd.
- Skills: `/shift-parser-check` om een nieuwe roosterfoto te testen. `planning-conventies` met tijdzone, nachtshiftregels, shiftcodes en wekkertijden.
- Plugins: planning-with-files en agent-skills hangen sinds 12 december 2026 aan Jonas' claude.ai-account en laden zo in een cloudsessie. Een cloudsessie laadt geen plugins uit `.claude/settings.json`.
- Overgenomen skills in `.claude/skills/`: `planning-with-files` en de skills van agent-skills (onder meer `spec-driven-development`, `test-driven-development`, `code-review-and-quality`). Ze zijn het vangnet voor een sessie waarin de plugins ontbreken. Versies staan in `skills-lock.json`; werk ze bij met `npx skills update`.
- Geheugen: het projectgeheugen is de bron tussen sessies. claude-mem bewaart in een cloudsessie alleen binnen de container. Zet er geen namen van collega's of inhoud van een roosterfoto in.
- MCP: context7 voor actuele documentatie van libraries en Apple-onderdelen. Playwright alleen voor web-onderdelen.
