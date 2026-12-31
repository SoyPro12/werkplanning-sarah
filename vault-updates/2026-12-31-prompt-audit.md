---
type: logboek
project: Werkplanning Sarah
status: open
repo: SoyPro12/werkplanning-sarah
bijgewerkt: 2026-12-31
---

# Prompt-audit van de regelbestanden (31 december 2026)

Voor [[Logboek]]:

- Audit gedraaid met `/claude-api prompt-audit` over `CLAUDE.md`, de eigen skills, de subagents en de prompt van de dienst. Er is niets aangepast in de repo.
- Vier voorstellen: de verwijzing naar een oude thread in `shift-parser-check`, de opdracht van `test-writer` die smaller is dan zijn beschrijving, Werkwijze 3 zonder bereik, en de regel over Playwright in `CLAUDE.md`.
- De prompt en de aanvraag van de dienst zijn in orde.

Voor [[Beslissingen]] (open, Jonas kiest):

- `privacy-reviewer` meldt "de hele foto waar Sarah's rij volstaat" als probleem, terwijl de keuze van 13 december is dat de hele schermafbeelding naar de dienst gaat.
- Mag een sessie verouderde regels in regelbestanden zelf schrappen en achteraf tonen, of eerst vragen? Het Fable-blok, Werkwijze 9 en de projectinstructies zeggen elk iets anders.
- Blijven de overgenomen skills in `.claude/skills/` als vangnet, nu ze in een cloudsessie dubbel laden?

> [!note]
> Het volledige rapport en het patchbestand staan in de projectbestanden van het Claude-project, niet in de repo.

Later op 31 december: Jonas vroeg om de vier voorstellen toe te passen. Ze staan in dezelfde PR. De drie open keuzes hierboven liggen bij Jonas.

Beslist door Jonas op 31 december 2026: Humanizer geldt voor teksten die blijven staan (README, documentatie, handleidingen, teksten in de opdracht), niet voor antwoorden in het gesprek. Staat in `CLAUDE.md`, Werkwijze 5.

Beslist door Jonas op 31 december 2026: de `privacy-reviewer` aanvaardt dat de hele schermafbeelding naar de dienst en naar Anthropic gaat, en meldt alleen nog andere ontvangers of extra gegevens.

Beslist door Jonas op 31 december 2026: Claude stelt eerst voor wat het in regelbestanden wil schrappen of herschrijven en wacht op zijn ja. Staat in `CLAUDE.md` onder het Fable-blok. Nog door Jonas zelf aan te passen: dezelfde regel in `fable-prompt.md` in skills-library en in de projectinstructies op claude.ai.
