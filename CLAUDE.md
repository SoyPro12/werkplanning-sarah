# Werkplanning Sarah

App die de foto van Sarah's weekplanning omzet naar een bruikbare planning. Sarah uploadt de foto, de app leest de shiften eruit, toont ze in de app zelf en kan ze in haar kalender zetten. Omdat ze in shiften werkt, past de app ook haar wekker automatisch aan op het begin van elke shift.

## Basis-skills

- **planning-with-files**: gebruik dit bij elke taak van meer dan een paar stappen (bijvoorbeeld de foto-herkenning, de kalenderkoppeling of de wekkerlogica). Hou plan, bevindingen en voortgang bij in bestanden in plaats van alleen in de chat.
- **agent-skills**: volg deze skills bij het bouwen. Schrijf eerst een korte spec, werk test-driven (zeker voor het uitlezen van shifttijden en het berekenen van wekkertijden, want een fout daar betekent dat Sarah te laat komt), en doe een code review voor je iets als klaar meldt.
- **claude-mem / mem-search**: zoek bij de start van een taak in het geheugen naar eerdere beslissingen en werk over dit onderwerp, zoals het formaat van de planningsfoto's, gekozen OCR-aanpak of kalender-API. Herhaal geen werk dat al gedaan is.
- **Playwright**: test elke wijziging aan de web-app of een pagina (upload, planningsoverzicht, instellingen) in een echte browser en bekijk het resultaat voor je zegt dat het werkt.
- **Humanizer**: haal elke tekst voor mensen (README, documentatie, berichten, UI-teksten in de app) door Humanizer voor je hem oplevert.
- **obsidian-skills**: notities voor Jonas' Obsidian-vault schrijf je in Obsidian-flavored Markdown (wikilinks, callouts, properties). Gebruik Bases en Canvas waar dat past, bijvoorbeeld een Base met shiften per week.
- **find-skills**: als een taak om een vaardigheid vraagt die het project nog niet heeft (bijvoorbeeld OCR, iCal/Google Calendar of Android/iOS-wekkers), zoek dan eerst met find-skills (skills.sh en `npx skills find`) naar een bestaande skill. Toon Jonas de beste opties met aantal installaties en GitHub-sterren, en installeer niets zonder zijn ja.
- **skill-creator**: als een werkwijze in dit project voor de tweede keer terugkomt, stel voor er een skill van te maken.
- **claude-code-setup**: de automation-recommender is één keer gedraaid bij de opzet. Draai hem opnieuw als het project sterk verandert (bijvoorbeeld wanneer de eerste code, een framework of een mobiele app erbij komt).

## Automations

- **Hooks** (`.claude/hooks/`): bewerken van `.env`-bestanden en alles in `private/` wordt geblokkeerd. Na een wijziging aan parser-, kalender- of wekkercode draaien de tests automatisch zodra er een testsuite is.
- **Subagents** (`.claude/agents/`): `privacy-reviewer` na werk aan upload, opslag, logging of kalendertoegang; `test-writer` voor randgevallen zoals nachtshiften en zomer- of wintertijd.
- **Skills**: `/shift-parser-check` om een nieuwe planningsfoto te testen; `planning-conventies` met tijdzone, nachtshiftregels, demo-shiftcodes en vaste wekkertijden (vroeg 05:10, laat 09:00).
- **MCP**: context7 voor actuele documentatie van libraries en API's, Playwright voor browsertests.
- Echte roosterfoto's horen in `private/` en komen nooit in git.
