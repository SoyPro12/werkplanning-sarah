# Progress Log

## 2026-12-12: plan opgesteld

Gedaan:

- Projectgeheugen en repo gelezen. De repo bevat alleen de opzet (CLAUDE.md, hooks, agents, skills), nog geen code.
- De vier besproken opties nagetrokken bij Apple, Expo en de Shortcuts-gemeenschap. Resultaat in [findings.md](findings.md).
- [task_plan.md](task_plan.md) geschreven: vergelijking, aanbeveling (opdracht op de iPhone met een kleine geteste dienst) en zes fasen.
- De tekst langs de Humanizer-regels gelegd.

Niet gedaan, met reden:

- Niets gebouwd. Jonas kiest eerst de weg.
- Geen tests gedraaid: er is nog geen testsuite en deze wijziging bevat alleen documenten.
- De plugins planning-with-files, agent-skills en claude-mem waren in deze sessie niet geladen. Ik heb de bestandsindeling van planning-with-files met de hand gevolgd (task_plan.md, findings.md, progress.md) en het projectgeheugen gebruikt in de plaats van claude-mem.

Volgende stap: Jonas kiest een optie en beantwoordt de vragen onderaan het plan. Daarna start fase 0.

## Session: 2026-12-12, keuze en fase 1

### Keuze en regelbestanden

- Jonas koos de opdracht in Opdrachten met een kleine dienst.
- `CLAUDE.md`, `planning-conventies`, `test-writer`, `privacy-reviewer` en `shift-parser-check` herschreven naar die keuze.
- `task_plan.md` omgezet naar het formaat van planning-with-files (`### Phase N` met één statusregel per fase).

### Plugins

- Jonas vroeg om planning-with-files, agent-skills en claude-mem in de sessie te laden. Oorzaak en proeven staan in [findings.md](findings.md) onder "Plugins en hooks in een cloudsessie".
- `planning-with-files` en de 26 skills van agent-skills staan nu in `.claude/skills/`. claude-mem kan niet vanuit de repo.

### Phase 1: Spec en regels

- **Status:** complete
- Actions taken:
  - Spec geschreven in `docs/spec.md`.
  - Tests eerst: 134 tests faalden op ontbrekende modules, daarna de kern gebouwd in `src/kern/`.
  - 19 bewust aangebrachte fouten in de kern: de tests vingen er 16. De drie gaten zijn gedicht (wekker op de begindatum bij een shift over middernacht, geen voorstel bij een wekkertijd die niet bestaat, één overbodige controle geschrapt).
  - `test-writer` schreef 253 tests in `test/kern/randgevallen.test.ts`. Drie faalden op twee fouten in `leesConfig`: een shifttype met de naam `__proto__` ontsnapte aan de wekkercontrole, en een shifttype zonder naam verborg de fout in zijn wekker. Beide hersteld.
  - Onafhankelijke code review: geen fout in de tijdrekening of de wekkers. Wel een crash bij een nachtshift op 9999-12-31. De periode is nu begrensd tot 2000 tot en met 2099.
  - Na de review toegevoegd: een vrije code met uren wordt geweigerd, `demodata: null` wordt geweigerd, de uren van een code worden ook gecontroleerd als haar shifttype niet bestaat.
- Files created/modified:
  - `docs/spec.md`, `config/rooster.json`, `package.json`, `tsconfig.json`
  - `src/kern/tijd.ts`, `config.ts`, `planning.ts`, `types.ts`, `index.ts`
  - `test/kern/tijd.test.ts`, `config.test.ts`, `planning.test.ts`, `randgevallen.test.ts`
- Niet gedaan, met reden:
  - `privacy-reviewer` niet gedraaid: de kern raakt geen foto's, opslag, logging of kalender.
  - De echte shiftcodes staan er niet in. Jonas moet ze nog geven.
  - De review liet één punt liggen: een cel met "ß" wordt bij het opzoeken "SS". Dat raakt alleen een config met een code "SS".

## Session: 2026-12-12, de echte roosterfoto

### Phase 0: Uitzoeken met echte gegevens

- **Status:** in_progress
- Actions taken:
  - Jonas bezorgde een foto van het rooster van november 2026. Gelezen vanuit de upload van de sessie. Niets in de repo of in `private/` gezet. De tijdelijke uitsneden van Sarah's rij zijn verwijderd.
  - Formaat beschreven in [findings.md](findings.md): een maand per beeld, codes zoals V074 en D132, kleine tekst.
  - Sarah's rij gelezen en aan Jonas voorgelegd in de thread. De lezing zelf staat niet in git.
  - Kern: `legeCel` in de config ("vrij" of "onzeker"), `planWeek` hernoemd naar `planRooster`, de tests van de regels losgemaakt van `config/rooster.json` (`test/kern/demo.ts`).
- Niet gedaan, met reden:
  - `config/rooster.json` bevat nog de demodata. De uren van V074 en D132 staan niet op de foto.
  - De proef op Sarah's iPhone is niet gedaan.
- De plugins planning-with-files, agent-skills en claude-mem laden sinds de herstart van de sessie wel. De eerste twee komen nu ook van Jonas' claude.ai-account.

## Session: 2026-12-13, echte codes en de lezing

### Phase 0: Uitzoeken met echte gegevens

- **Status:** in_progress
- Jonas antwoordde: V074 is de vroege shift (07:00 tot 15:00), D132 de late (13:00 tot 21:00), F en FR zijn vrije dagen voor een gewerkte feestdag, V072 en D144 krijgt Sarah nooit, en de lezing van november klopt.
- `config/rooster.json` bevat nu de echte codes: V074, D132, F, FR en het streepje, met `legeCel: "vrij"` en `demodata: false`. De shifttypes nacht en dag zijn eruit, want Sarah's rooster heeft ze niet. Test eerst: 14 tests faalden op de oude config.
- Nog open: de proef op Sarah's iPhone en de zoektocht naar een skill voor het bouwen van opdrachten.

### Phase 2: De foto lezen

- **Status:** in_progress
- Actions taken:
  - Spec geschreven in [docs/spec-lezing.md](docs/spec-lezing.md): het antwoordformaat van het model en de controle erop.
  - Tests eerst (21 faalden, het testbestand van de lezing laadde niet), daarna gebouwd: `src/kern/kleur.ts`, `kleur` en `legeCelKleur` in de config, `twijfelReden` in `DagInvoer`, en `src/lezing/lezing.ts` met `LEZING_SCHEMA`, `LeesFout` en `lezingNaarInvoer`.
  - De kleur van een cel is een tweede signaal. Een lege cel die niet wit is, of een code met de verkeerde kleur, wordt onzeker met de kleur in de uitleg.
  - 29 bewust aangebrachte fouten in de nieuwe code: de tests vingen er 28. De overlevende wees op een echte fout: een code met een foute kleur viel weg uit de controle van de wekkers, zodat een wekker na het begin van de shift niet meer gemeld werd. Hersteld, met een test.
  - Onafhankelijke code review van de commit. Geen fout tegen de spec, wel gaten in de spec zelf. Verwerkt, telkens met de test eerst:
    - Een maand die niet bij de dagnummers past (januari gelezen onder de kop februari) werd grotendeels als zeker gepland. Nu weigert `lezingNaarInvoer` het hele antwoord met `dagen_passen_niet`.
    - Bij een kleur die de tekst tegensprak, was het voorstel toch de tekst: een gemiste shift kreeg "vrij" als voorstel. `twijfelReden` is vervangen door `conflict`: de dag is onzeker zonder voorstel en de uitleg zegt bij welke code de kleur hoort.
    - Nieuw veld `rijZeker` in het antwoord, met de foutcode `rij_onzeker`.
    - De kleur staat in het schema voor de code, zodat het model de kleur niet uit de code afleidt.
    - Kleuren in de config zijn alles of niets, zodat een code zonder kleur niet stil aan de controle ontsnapt.
    - Een streepje in een andere vorm (lang, minteken) wordt "-", een kleur met hoofdletters telt, en er is een grens van 62 cellen en 12 tekens per code.
  - Na de aanpassingen 45 bewust aangebrachte fouten in lezing, config en planning: alle 45 gevangen.
- Niet gedaan, met reden:
  - De aanroep naar Claude, de prompt en het adres van de dienst. Die wachten op de keuze van de hosting en op de API-sleutel.
  - De leesproef met het model van de dienst. Of het model de kleuren stabiel benoemt, is dus niet gemeten.
  - Uit de review, bewust niet opgelost: `isObject` en `tweeCijfers` staan in meer dan één bestand, een controle op het weeknummer in de kop (uit één foto valt niet op te maken wat dat nummer betekent), en een tweede lezing ter vergelijking (hoort bij de dienst). Wat de controles niet zien, staat in [docs/spec-lezing.md](docs/spec-lezing.md).
  - Ter beoordeling voor Jonas: de codes uit rijen van collega's (V072, D144, V, ELFC, (/), 801) staan in `findings.md` en in `test/kern/echt-rooster.test.ts`. Het zijn geen namen, wel inhoud van het echte rooster.

## Test Results

| Test | Input | Expected | Actual | Status |
|------|-------|----------|--------|--------|
| `check-complete.sh --validate` | `task_plan.md` | geldig formaat | "Plan format valid (6 phases)" | geslaagd |
| Schrijven in `private/` vanuit de cloudthread | testbestand | geblokkeerd door de hook | schrijven lukte, bestand verwijderd | hook niet actief |
| `npm test` (fase 1) | 4 testbestanden | alles slaagt | 400 van 400 geslaagd | geslaagd |
| `npm test` (na de lege cel) | 4 testbestanden | alles slaagt | 412 van 412 geslaagd | geslaagd |
| `npm run typecheck` | `src/` en `test/` | geen fouten | geen fouten | geslaagd |
| `npm test` (echte codes, 13 december) | 5 testbestanden | alles slaagt | 429 van 429 geslaagd | geslaagd |
| `npm test` (lezing, 13 december) | 7 testbestanden | alles slaagt | 568 van 568 geslaagd | geslaagd |
| `npm test` (na de review, 13 december) | 7 testbestanden | alles slaagt | 609 van 609 geslaagd | geslaagd |
| `npm run typecheck` (13 december) | `src/` en `test/` | geen fouten | geen fouten | geslaagd |

## Error Log

| Timestamp | Error | Attempt | Resolution |
|-----------|-------|---------|------------|
| 2026-12-12 | Skill `planning-with-files:planning-with-files` onbekend na `claude plugin install` | 1 | Een lopende sessie laadt geen nieuwe plugins. Skills overgenomen in `.claude/skills/`. |
| 2026-12-12 | `leesConfig` liet een wekker na het begin van de shift door bij een shifttype met de naam `__proto__` | 1 | `shifttypes` is nu een object zonder prototype, en de wekkercontrole loopt over elke gelezen wekkertijd. |
| 2026-12-13 | Een code met een foute kleur viel weg uit de controle van de wekkers | 1 | De code gaat nu altijd mee naar die controle. De config wordt geweigerd door de fout in de kleur zelf. |
