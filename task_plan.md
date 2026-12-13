# Task Plan: van roosterfoto naar kalender en wekker

Bronnen en nagetrokken feiten staan in [findings.md](findings.md), het logboek in [progress.md](progress.md), de regels van de kern in [docs/spec.md](docs/spec.md).

## Goal

Sarah biedt de foto van haar rooster (een maand per foto) aan op haar iPhone, ziet daarna haar shiften in de Apple-kalender en wordt op werkdagen gewekt op de ingestelde tijd (vroege shift 05:10, late shift 09:00).

Een fout in een tijd betekent dat Sarah te laat komt. Bij twijfel vraagt het systeem om bevestiging, en de regels voor tijden en wekkers zijn getest.

## Next Step

Jonas kiest waar de dienst draait en of het hele beeld of alleen Sarah's rij naar de dienst gaat (zie "Key Questions"). Daarna: de aanroep naar Claude met de prompt, het adres van de dienst en de leesproef met het model van de dienst. Los daarvan: de proef op Sarah's iPhone uit fase 0.

## Current Phase

Phase 2

## Hoe de oplossing werkt

Jonas koos op 12 december 2026 voor een opdracht in de app Opdrachten (Shortcuts) met een kleine eigen dienst erachter.

- De kern: TypeScript-functies zonder netwerk. Shiftcode naar begin- en eindtijd in Europe/Brussels, nachtshiften over middernacht, zomer- en wintertijd, de wekkertijd per shifttype, en de controle of een uitlezing volledig en geloofwaardig is. Hier zitten de tests.
- De dienst: één adres dat een foto aanneemt en de maand teruggeeft. Hij laat Claude de foto lezen met een vast antwoordformaat en haalt het resultaat door de kern. Hij bewaart en logt geen foto's. Voorstel voor de plek: Cloudflare Workers, te bevestigen in fase 2.
- De opdracht "Rooster inlezen": foto kiezen of nemen, versturen, de maand tonen met onzekere dagen gemarkeerd, na bevestiging de oude items van die maand uit de agenda "Werk" halen en de nieuwe erin zetten. De wekkertijd staat in de notitie van elk item.
- De automatisering "Wekker voor morgen": draait elke avond om 20:00, zoekt de shift van morgen in "Werk", verwijdert de wekker die ze de vorige keer zette, zet de nieuwe en toont een melding zoals "Wekker gezet op 05:10 voor je vroege shift". Is er morgen geen shift, dan meldt ze dat ook.

De wekker wordt pas de avond ervoor gezet omdat een wekker in de Klok-app een uur en eventueel weekdagen heeft, maar geen datum. Een hele week vooruit zetten kan alleen met herhalende wekkers, en die blijven de week erna afgaan als Sarah geen nieuwe foto inleest. De wekker hangt zo ook niet af van onze dienst: ligt die een dag plat, dan werken de wekkers voor weken die al in de kalender staan door.

De avondmelding is het vangnet. Blijft ze uit, dan weet Sarah dat ze zelf een wekker moet zetten.

Een wekkertijd moet vroeger op de dag vallen dan het uur van de avondrun. Een wekker voor 21:00 die om 20:00 gezet wordt, gaat dezelfde avond af. De kern weigert zo'n instelling.

Privacy: op de foto kunnen namen van collega's staan. De foto gaat naar onze dienst en van daar naar de API van Anthropic. We beperken dat door Sarah alleen haar eigen rij te laten bijsnijden, of door de tabel op het toestel te laten uitlezen en alleen haar rij als tekst te versturen (kan sinds iOS 27). De proef in fase 0 bepaalt welke van de twee het wordt. Echte foto's komen nooit in git.

## Phases

Elke fase eindigt pas als de tests gedraaid zijn en de uitvoer getoond is, en na een code review. Waar foto's, opslag, logging of kalendertoegang geraakt worden, kijkt de `privacy-reviewer` mee.

### Phase 0: Uitzoeken met echte gegevens

Wacht op Jonas. De aannames bewijzen voor de dienst en de opdracht gebouwd worden.

- [x] Jonas bezorgt een echte roosterfoto. Gelezen vanuit de upload van de sessie, niet in de repo gezet. Het formaat staat in [findings.md](findings.md).
- [x] Jonas geeft de uren van de echte shiftcodes door. Gekregen op 13 december 2026: V074 van 7 tot 15 uur, D132 van 13 tot 21 uur. Het iPhone-model is "vrij recent"; de exacte iOS-versie lezen we af bij de proef op het toestel.
- [ ] Proef op Sarah's iPhone, ongeveer een kwartier, met een wegwerpopdracht: een item in agenda "Werk" maken, een wekker maken en weer verwijderen, en een tijdsautomatisering die dat doet terwijl de telefoon vergrendeld is en in slaapfocus staat.
- [ ] Leesproef: de echte foto één keer door het model halen en naast de juiste shiften leggen (skill `/shift-parser-check`). Claude las Sarah's rij van november 2026 op 12 december in de thread en Jonas bevestigde op 13 december dat ze klopt. De proef met het model en de prompt van de dienst volgt in fase 2.
- [x] Met find-skills zoeken naar een bestaande skill voor het bouwen van opdrachten en de opties aan Jonas tonen. Gedaan op 13 december 2026, zie "Gevonden skills" in [findings.md](findings.md). De eerste zoektocht gaf niets omdat `skills.sh` geblokkeerd was. Jonas moet nog kiezen of er een geïnstalleerd wordt.
- **Status:** in_progress

Klaar als: we het fotoformaat kennen, de drie acties op haar toestel werken, en de leesproef laat zien of we de foto of de uitgelezen tekst versturen.

### Phase 1: Spec en regels

De kern, test-driven, met demodata.

- [x] Korte spec in `docs/spec.md`: invoer, uitvoer, regels, wat er bij twijfel gebeurt.
- [x] Project opzetten (TypeScript, Vitest) met `npm test` en `npm run typecheck`.
- [x] Shiftcodes, uren en wekkertijden in `config/rooster.json`, met controle bij het laden.
- [x] Functies en tests voor: code naar tijden, nacht over middernacht, de twee omschakelnachten van zomer- en wintertijd, wekkertijd per shifttype, vrije dag, onbekende code, dubbele shift op één dag, overlap tussen dagen.
- [x] `test-writer` vult de randgevallen aan.
- [x] Code review, tests draaien en de uitvoer tonen.
- **Status:** complete

Klaar als: alle tests groen zijn en de review geen open punten heeft. Gehaald op 12 december 2026 met demodata: 400 tests, zie [progress.md](progress.md). De echte codes staan sinds 13 december 2026 in `config/rooster.json`.

### Phase 2: De foto lezen

Een dienst die van een foto een gecontroleerde maand maakt.

- [x] Antwoordformaat vastleggen: wat het model per cel teruggeeft en hoe de dienst dat controleert en aan de kern geeft. Zie [docs/spec-lezing.md](docs/spec-lezing.md) en `src/lezing/`.
- [ ] De aanroep naar Claude met gestructureerde uitvoer, en de prompt. De dienst leest elke foto twee keer en vergelijkt de antwoorden cel per cel: een verschil maakt de dag onzeker.
- [ ] Leesproef met het model en de prompt van de dienst op de foto van november en, als Jonas hem bezorgt, die van december. Meten: codes, kleuren, en wat het weeknummer in de kop betekent.
- [ ] Tests met zelfgemaakte, verzonnen roosterafbeeldingen in git. Echte foto's alleen lokaal vanuit `private/`.
- [ ] Beveiliging: een gedeeld geheim tussen opdracht en dienst, een limiet op het aantal aanvragen, niets bewaren, niets van de inhoud loggen.
- [ ] Uitrollen en de kosten per foto meten.
- **Status:** in_progress

Klaar als: de echte foto's uit fase 0 juist gelezen worden en een slecht leesbare cel als onzeker terugkomt.

### Phase 3: De opdracht "Rooster inlezen"

Sarah zet zelf een week in haar kalender.

- [ ] Uitzoeken of we de opdracht als ondertekend bestand kunnen leveren (bijvoorbeeld met Cherri). Lukt dat niet, dan een bouwhandleiding in `docs/` met elke actie op volgorde.
- [ ] De opdracht bouwen en installeren op Sarah's toestel.
- [ ] Testen: nieuwe week, dezelfde week opnieuw (geen dubbels), week met een onzekere dag, geen internet, dienst geeft een fout.
- **Status:** pending

Klaar als: Sarah een foto aanbiedt en de week klopt in "Werk", twee weken na elkaar.

### Phase 4: De wekker

Elke avond de juiste wekker voor morgen.

- [ ] De automatisering bouwen, met de melding.
- [ ] Een tweede tijdstip later op de avond als herkansing. De opdracht moet twee keer na elkaar hetzelfde resultaat geven.
- [ ] Testen: vergrendeld, slaapfocus, morgen vrij, shift gewijzigd na opnieuw inlezen, shift zonder wekkertijd, de nacht van het uur verzetten.
- [ ] Beslissen wat er met nacht- en dagshiften gebeurt, volgens Jonas' antwoord.
- **Status:** pending

Klaar als: de wekker 7 dagen na elkaar klopt terwijl Sarah haar eigen wekker nog aan heeft.

### Phase 5: Proefperiode en afwerking

- [ ] Twee weken meedraaien naast Sarah's eigen wekker. Elke misser komt in `findings.md` en wordt een testgeval.
- [ ] README en een korte handleiding voor Sarah, door Humanizer gehaald.
- [ ] `CLAUDE.md` en `planning-conventies` bijwerken naar wat er echt gebouwd is.
- [ ] Beslissen over vervolg: een widget, of toch een eigen app.
- **Status:** pending

## Key Questions

Open bij Jonas:

1. Waar draait de dienst? Het voorstel is Cloudflare Workers.
2. Gaat het hele beeld naar de dienst en naar de API van Anthropic, met de namen van collega's erop, of alleen Sarah's rij?
3. Wanneer kan de proef op Sarah's iPhone (ongeveer een kwartier)?

Beantwoord op 12 december 2026: de roosterfoto is bezorgd, het toestel is een vrij recent model, Jonas heeft een Anthropic API-account, en wat een lege cel betekent mocht Claude zelf afleiden.

Beantwoord op 13 december 2026: V074 is de vroege shift, van 7 tot 15 uur. D132 is de late, van 13 tot 21 uur. F en FR zijn vrije dagen die Sarah krijgt omdat ze op een feestdag werkte. V072 en D144 krijgt ze nooit. De lezing van november 2026 klopt.

## Decisions Made

| Datum | Beslissing | Reden | Door |
|---|---|---|---|
| 2026-12-12 | Sarah gebruikt een iPhone en de Apple-kalender | Gegeven | Jonas |
| 2026-12-12 | Wekker: vroege shift 05:10, late shift 09:00, vaste tijden | Gegeven | Jonas |
| 2026-12-12 | Shiftcodes zijn demodata tot de echte bekend zijn | De echte codes zijn nog niet doorgegeven | Jonas |
| 2026-12-13 | V074 is vroeg (07:00 tot 15:00), D132 is laat (13:00 tot 21:00), F en FR zijn vrij | Gegeven | Jonas |
| 2026-12-13 | De config bevat alleen de codes uit Sarah's rij en de shifttypes vroeg en laat | Sarah krijgt nooit V072 of D144. Een andere code geeft `onbekende_code` en plant niets | Claude |
| 2026-12-12 | We bouwen een opdracht in Opdrachten met een kleine dienst | Geen Mac, geen jaarlijkse kost, en het risicovolle deel is te testen | Jonas |
| 2026-12-12 | De wekker wordt elke avond om 20:00 gezet vanuit de kalender | Een Klok-wekker heeft geen datum | Claude |
| 2026-12-12 | Een lege cel en een streepje zijn een vrije dag | Afgeleid uit de foto: 19 shiften en één FR vullen vier weken van 38:00 | Claude, op vraag van Jonas |
| 2026-12-12 | Eén foto is een maand, geen week | Zo ziet het echte rooster eruit | Gegeven |
| 2026-12-12 | planning-with-files en agent-skills staan als skills in `.claude/skills/` | Cloudsessies laden geen plugins uit de instellingen van de repo (zie findings.md) | Jonas vroeg het, Claude koos de vorm |

## De afgewogen opties

| | 1. Native iOS-app | 2. Expo-app | 3. Opdracht + kleine dienst (gekozen) | 4. Webpagina met .ics |
|---|---|---|---|---|
| Foto naar kalender | Ja, via EventKit | Ja, via expo-calendar | Ja, via de actie voor kalenderitems | Half: Sarah opent zelf een .ics-bestand |
| Echte wekker | Ja, via AlarmKit (iOS 26 of nieuwer) | Alleen met een zelfgeschreven native module rond AlarmKit | Ja, via de Klok-app | Nee |
| Nodig bij Jonas | Mac met Xcode 26 of nieuwer | Geen Mac, wel een betaald Apple-account | Niets | Niets |
| Kosten | €99 per jaar, of gratis en dan elke 7 dagen opnieuw installeren | €99 per jaar | Naar schatting minder dan €5 per jaar aan AI-gebruik | Zelfde AI-kosten |
| Testen door Claude | Regels wel, schermen alleen via Jonas' Mac | Regels en JavaScript wel, toestel alleen via builds | Regels en dienst volledig, de opdracht zelf op Sarah's toestel | Volledig |
| Grootste risico | De oudere Mac draait geen bruikbare Xcode | Veel werk voor de wekker, en toch betalen | Automatisering op een vergrendelde telefoon moet bewezen worden | Het doel met de wekker wordt niet gehaald |

Wil Jonas later toch een eigen app, dan blijven de dienst en de geteste regels bruikbaar en vervangt een app alleen de opdracht. De onderbouwing per optie staat in [findings.md](findings.md).

## Errors Encountered

| Fout | Poging | Oplossing |
|---|---|---|
| De plugins planning-with-files, agent-skills en claude-mem laadden niet in de cloudsessie | 1 | Skills van de eerste twee overgenomen in `.claude/skills/`. claude-mem kan alleen via Jonas' account. Zie findings.md. |
| De hooks uit `.claude/settings.json` draaien niet in een cloudthread | 1 | Open. Tests draai ik met de hand, `private/` bewaak ik zelf. Zie findings.md. |
