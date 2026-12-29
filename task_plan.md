# Task Plan: van roosterfoto naar kalender en wekker

Bronnen en nagetrokken feiten staan in [findings.md](findings.md), het logboek in [progress.md](progress.md), de regels in [docs/spec.md](docs/spec.md) (kern), [docs/spec-lezing.md](docs/spec-lezing.md) (lezing) en [docs/spec-dienst.md](docs/spec-dienst.md) (dienst).

## Goal

Sarah biedt de foto van haar rooster (een maand per foto) aan op haar iPhone, ziet daarna haar shiften in de Apple-kalender en wordt op werkdagen gewekt op de ingestelde tijd (vroege shift 05:10, late shift 09:00).

Een fout in een tijd betekent dat Sarah te laat komt. Bij twijfel vraagt het systeem om bevestiging, en de regels voor tijden en wekkers zijn getest.

## Next Step

De dienst draait sinds 14 december 2026 met de regel dat twee gelijke lezingen met een passende kleur zeker zijn. De tweede leesproef van november: 30 van 30 juist, 29 zeker, in 18 seconden. Nog te meten: de kosten per foto (Console, Usage). De verplichte reviewer in `productie` werkt: de tweede uitrol wachtte op Jonas. Los daarvan: de proef op Sarah's iPhone uit fase 0 en de foto van december.

Sinds 14 december 2026 staan de bouwhandleidingen voor fase 3 ([docs/opdracht-rooster-inlezen.md](docs/opdracht-rooster-inlezen.md)) en fase 4 ([docs/automatisering-wekker.md](docs/automatisering-wekker.md)) klaar, en geeft de dienst de maand ook in de vorm die de opdracht leest (`kalender`). Die dienst moet nog uitgerold worden (Jonas start `uitrollen.yml`). Daarna bouwt Jonas de opdracht en de automatisering op het toestel, na de proef.

## Current Phase

Phase 2

## Hoe de oplossing werkt

Jonas koos op 12 december 2026 voor een opdracht in de app Opdrachten (Shortcuts) met een kleine eigen dienst erachter.

- De kern: TypeScript-functies zonder netwerk. Shiftcode naar begin- en eindtijd in Europe/Brussels, nachtshiften over middernacht, zomer- en wintertijd, de wekkertijd per shifttype, en de controle of een uitlezing volledig en geloofwaardig is. Hier zitten de tests.
- De dienst: één adres dat een foto aanneemt en de maand teruggeeft. Hij laat Claude de foto lezen met een vast antwoordformaat en haalt het resultaat door de kern. Hij bewaart en logt geen foto's. Hij draait op Cloudflare Workers (keuze van Jonas, 13 december 2026) en leest elke foto twee keer: een dag waarover de twee lezingen het oneens zijn, wordt onzeker.
- De opdracht "Rooster inlezen": foto kiezen of nemen, versturen, de maand tonen met onzekere dagen gemarkeerd, na bevestiging de oude items van die maand uit de agenda "Werk" halen en de nieuwe erin zetten. De wekkertijd staat in de notitie van elk item.
- De automatisering "Wekker voor morgen": draait elke avond om 20:00, zoekt de shift van morgen in "Werk", verwijdert de wekker die ze de vorige keer zette, zet de nieuwe en toont een melding zoals "Wekker gezet op 05:10 voor je vroege shift". Is er morgen geen shift, dan meldt ze dat ook.

De wekker wordt pas de avond ervoor gezet omdat een wekker in de Klok-app een uur en eventueel weekdagen heeft, maar geen datum. Een hele week vooruit zetten kan alleen met herhalende wekkers, en die blijven de week erna afgaan als Sarah geen nieuwe foto inleest. De wekker hangt zo ook niet af van onze dienst: ligt die een dag plat, dan werken de wekkers voor weken die al in de kalender staan door.

De avondmelding is het vangnet. Blijft ze uit, dan weet Sarah dat ze zelf een wekker moet zetten.

Een wekkertijd moet vroeger op de dag vallen dan het uur van de avondrun. Een wekker voor 21:00 die om 20:00 gezet wordt, gaat dezelfde avond af. De kern weigert zo'n instelling.

Privacy: op de foto kunnen namen van collega's staan. De foto gaat naar onze dienst en van daar naar de API van Anthropic. Jonas koos op 13 december 2026 om de hele schermafbeelding te versturen: Sarah's rij bijsnijden is op zo'n klein beeld onhandig. De dienst bewaart en logt het beeld niet, en er is geen andere derde partij dan Cloudflare en Anthropic. Echte foto's komen nooit in git.

## Phases

Elke fase eindigt pas als de tests gedraaid zijn en de uitvoer getoond is, en na een code review. Waar foto's, opslag, logging of kalendertoegang geraakt worden, kijkt de `privacy-reviewer` mee.

### Phase 0: Uitzoeken met echte gegevens

Wacht op Jonas. De aannames bewijzen voor de dienst en de opdracht gebouwd worden.

- [x] Jonas bezorgt een echte roosterfoto. Gelezen vanuit de upload van de sessie, niet in de repo gezet. Het formaat staat in [findings.md](findings.md).
- [x] Jonas geeft de uren van de echte shiftcodes door. Gekregen op 13 december 2026: V074 van 7 tot 15 uur, D132 van 13 tot 21 uur. Het iPhone-model is "vrij recent"; de exacte iOS-versie lezen we af bij de proef op het toestel.
- [ ] Proef op Sarah's iPhone, ongeveer een kwartier, met een wegwerpopdracht: een item in agenda "Werk" maken, een wekker maken en weer verwijderen, en een tijdsautomatisering die dat doet terwijl de telefoon vergrendeld is en in slaapfocus staat. Stappenplan voor Jonas: [docs/iphone-proef.md](docs/iphone-proef.md) (14 december 2026), met als vierde test de dienst vanaf de iPhone.
- [x] Leesproef: de echte foto door het model halen en naast de juiste shiften leggen. Claude las Sarah's rij van november 2026 op 12 december in de thread en Jonas bevestigde op 13 december dat ze klopt. Op 14 december las de uitgerolde dienst dezelfde foto: alle 30 codes juist, zie "Leesproef met de dienst" in [findings.md](findings.md).
- [x] Met find-skills zoeken naar een bestaande skill voor het bouwen van opdrachten en de opties aan Jonas tonen. Gedaan op 13 december 2026, zie "Gevonden skills" in [findings.md](findings.md). De eerste zoektocht gaf niets omdat `skills.sh` geblokkeerd was. Jonas koos op 13 december: `wrangler` wel, Cherri niet.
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
- [x] De aanroep naar Claude met gestructureerde uitvoer, en de prompt. De dienst leest elke foto twee keer en vergelijkt de antwoorden cel per cel: een verschil maakt de dag onzeker. Zie [docs/spec-dienst.md](docs/spec-dienst.md) en `src/dienst/`.
- [x] Leesproef met het model en de prompt van de dienst op de foto van november (14 december 2026): de tekst van 8 pixels hoog wordt op ware grootte juist gelezen, het beeld hoeft niet vergroot te worden. Het model twijfelde wel bij 27 van de 30 dagen. Daarom telt nu de kleur mee bij het samenvoegen (keuze van Jonas).
- [x] Leesproef herhalen na de nieuwe uitrol (14 december 2026): 30 van 30 juist, 29 zeker, 18 seconden.
- [ ] Leesproef op de foto van december, als Jonas hem bezorgt.
- [ ] Tests met zelfgemaakte, verzonnen roosterafbeeldingen in git. Echte foto's alleen lokaal vanuit `private/`. De tests van nu gebruiken verzonnen lezingen en een nagemaakte aanroep naar het model, nog geen afbeeldingen.
- [x] Beveiliging: een gedeeld geheim tussen opdracht en dienst, een limiet op het aantal aanvragen (5 per minuut), niets bewaren, niets van de inhoud loggen.
- [x] De uitrol klaarzetten: `wrangler.jsonc` en een workflow die alleen met de hand start.
- [x] Uitrollen. Gedaan op 14 december 2026 met de workflow vanaf `main`: Wrangler 4.173.1, binding `LIMIET` aanwezig, drie geheimen gezet.
- [x] De duur per foto meten: 18 seconden voor twee lezingen (14 december 2026).
- [ ] De kosten per foto meten.
- **Status:** in_progress

Klaar als: de echte foto's uit fase 0 juist gelezen worden en een slecht leesbare cel als onzeker terugkomt.

### Phase 3: De opdracht "Rooster inlezen"

Sarah zet zelf een week in haar kalender.

- [x] Een bouwhandleiding in `docs/` met elke actie op volgorde. Jonas wil geen Cherri (13 december 2026), dus de opdracht wordt met de hand gebouwd in de app Opdrachten. Klaar op 14 december 2026: [docs/opdracht-rooster-inlezen.md](docs/opdracht-rooster-inlezen.md). Stappen die nog niet op een toestel geprobeerd zijn, staan gemarkeerd.
- [x] De dienst geeft de maand ook als `kalender`: items voor de agenda, en per onzekere dag een vraag met keuzes die de kern al gepland heeft (14 december 2026, `src/dienst/kalender.ts`). Nog uit te rollen.
- [ ] De opdracht stuurt het beeld als PNG of JPEG in base64 (`{ "beeld": "..." }`), met het geheim in de kopregel `Authorization`, en gaat alleen verder als `ok` in het antwoord waar is. Een antwoord met alleen spaties of zonder `ok` is een fout.
- [ ] De opdracht bouwen en installeren op Sarah's toestel.
- [ ] Testen: nieuwe maand, dezelfde maand opnieuw (geen dubbels), maand met een onzekere dag, geen internet, dienst geeft een fout. De volledige lijst staat in de handleiding.
- **Status:** in_progress

Klaar als: Sarah een foto aanbiedt en de week klopt in "Werk", twee weken na elkaar.

### Phase 4: De wekker

Elke avond de juiste wekker voor morgen.

- [x] Een bouwhandleiding: [docs/automatisering-wekker.md](docs/automatisering-wekker.md) (14 december 2026). De automatisering leest de wekkertijd met `WEKKER_PATROON` uit de notitie, en een test houdt het patroon in de handleiding gelijk aan dat van de dienst.
- [ ] De automatisering bouwen, met de melding.
- [x] Een tweede tijdstip later op de avond als herkansing (22:30), in de handleiding. Twee runs geven hetzelfde resultaat: de tweede haalt de wekker met het label `Werk (automatisch)` weg en zet dezelfde opnieuw. Nog te testen op het toestel.
- [ ] Testen: vergrendeld, slaapfocus, morgen vrij, shift gewijzigd na opnieuw inlezen, shift zonder wekkertijd, de nacht van het uur verzetten.
- [x] Beslissen wat er met nacht- en dagshiften gebeurt, volgens Jonas' antwoord. Sarah heeft alleen V074 en D132 (13 december 2026), dus er valt niets te beslissen. Een nieuw shifttype krijgt een wekkertijd van Jonas.
- **Status:** in_progress

Klaar als: de wekker 7 dagen na elkaar klopt terwijl Sarah haar eigen wekker nog aan heeft.

### Phase 5: Proefperiode en afwerking

- [ ] Twee weken meedraaien naast Sarah's eigen wekker. Elke misser komt in `findings.md` en wordt een testgeval.
- [ ] README en een korte handleiding voor Sarah, door Humanizer gehaald.
- [ ] `CLAUDE.md` en `planning-conventies` bijwerken naar wat er echt gebouwd is.
- [ ] Beslissen over vervolg: een widget, of toch een eigen app.
- **Status:** pending

## Key Questions

Open bij Jonas:

1. Wanneer kan de proef op Sarah's iPhone (ongeveer een kwartier)? Zijn antwoord op 13 december 2026: later.
2. De roosterfoto van december. Zijn antwoord: later.
3. De kosten van de leesproef van 14 december, zodra de Usage-pagina van de Console ze toont.

Beantwoord op 12 december 2026: de roosterfoto is bezorgd, het toestel is een vrij recent model, Jonas heeft een Anthropic API-account, en wat een lege cel betekent mocht Claude zelf afleiden.

Beantwoord op 14 december 2026: de leesproef van november liep twee keer vanaf Jonas' laptop (30 van 30 juist, de tweede keer 29 zeker, 18 seconden). De verplichte reviewer in `productie` staat aan. Een dag is zeker als beide lezingen dezelfde code zien en de kleur de twijfel van het model steunt.

Beantwoord op 13 december 2026: V074 is de vroege shift, van 7 tot 15 uur. D132 is de late, van 13 tot 21 uur. F en FR zijn vrije dagen die Sarah krijgt omdat ze op een feestdag werkte. V072 en D144 krijgt ze nooit. De lezing van november 2026 klopt. De dienst draait op Cloudflare Workers en krijgt de hele schermafbeelding. De skill `wrangler` mag geïnstalleerd worden, Cherri niet. De repo blijft publiek zoals hij is, met de codes uit rijen van collega's erin.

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
| 2026-12-13 | De dienst draait op Cloudflare Workers | Gratis laag, blijft wakker, geen limiet op het wachten op Claude | Jonas |
| 2026-12-13 | De hele schermafbeelding gaat naar de dienst en naar Anthropic | Sarah's rij bijsnijden is op zo'n klein beeld onhandig | Jonas |
| 2026-12-13 | De skill `wrangler` is geïnstalleerd, Cherri niet | Jonas zei eerst ja op beide en trok Cherri daarna in | Jonas |
| 2026-12-13 | De repo blijft publiek, en de codes uit rijen van collega's (geen namen) blijven staan | Keuze op de kaart van 13 december. Namen, foto's en geheimen komen er nooit in | Jonas |
| 2026-12-13 | Wrangler met `wrangler.jsonc`, niet de nieuwe `cf`-CLI | `cf` is nog een voorlopige versie waarvan de commando's kunnen wijzigen | Claude |
| 2026-12-13 | Elke foto wordt twee keer gelezen, een verschil maakt de dag onzeker | Een verkeerde rij of verschoven kolom geeft zelden twee keer dezelfde fout | Claude |
| 2026-12-13 | De dienst antwoordt meteen met 200 en stuurt om de tien seconden een spatie | Gebruikers melden dat Opdrachten een aanvraag na 60 seconden afbreekt. Niet zelf gemeten | Claude |
| 2026-12-13 | Uitrollen gebeurt alleen via een workflow die Jonas met de hand start | De cloudsessie kan Cloudflare niet bereiken, en een uitrol naar productie is Jonas' beslissing | Claude |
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
