# Plan: van roosterfoto naar kalender en wekker

Status op 12 december 2026: het plan ligt klaar, Jonas moet nog kiezen welke weg we nemen. Er is nog niets gebouwd.

Bronnen en nagetrokken feiten staan in [findings.md](findings.md), het logboek in [progress.md](progress.md).

## Doel

Sarah krijgt haar weekrooster als foto. Ze wil die foto op haar iPhone aanbieden en daarna:

1. haar shiften van die week in de Apple-kalender zien staan;
2. op werkdagen automatisch gewekt worden: vroege shift om 05:10, late shift om 09:00.

Een fout in een tijd betekent dat Sarah te laat komt. Daarom geldt overal: bij twijfel vraagt de app om bevestiging en gokt hij niet, en de regels voor tijden en wekkers zijn getest.

## Wat we nog niet weten

Deze punten bepalen details van elke oplossing. Ze staan als vragen onderaan.

- Hoe de roosterfoto eruitziet: een tabel met alle collega's of alleen Sarah, gedrukt of handgeschreven, codes of uren, en of de datums erop staan.
- Welke iPhone en welke iOS-versie Sarah heeft.
- De echte shiftcodes en uren. De codes in `planning-conventies` zijn demodata.
- De wekkertijd voor nacht- en dagshiften.
- Welk Mac-model Jonas heeft en welke macOS erop draait. Dat telt alleen als we een echte app bouwen.

## De opties naast elkaar

| | 1. Native iOS-app | 2. Expo-app | 3. Opdracht + kleine dienst | 4. Webpagina met .ics |
|---|---|---|---|---|
| Foto naar kalender | Ja, via EventKit | Ja, via expo-calendar | Ja, via de actie voor kalenderitems | Half: Sarah opent zelf een .ics-bestand |
| Echte wekker | Ja, via AlarmKit (iOS 26 of nieuwer) | Alleen met een zelfgeschreven native module rond AlarmKit | Ja, via de Klok-app | Nee |
| Nodig bij Jonas | Mac met Xcode 26 of nieuwer | Geen Mac, wel een betaald Apple-account | Niets | Niets |
| Kosten | €99 per jaar, of gratis en dan elke 7 dagen opnieuw installeren | €99 per jaar | Naar schatting minder dan €5 per jaar aan AI-gebruik | Zelfde AI-kosten |
| Testen door Claude | Regels wel, schermen alleen via Jonas' Mac | Regels en JavaScript wel, toestel alleen via builds | Regels en dienst volledig, de opdracht zelf op Sarah's toestel | Volledig |
| Grootste risico | De oudere Mac draait geen bruikbare Xcode | Veel werk voor de wekker, en toch betalen | Automatisering op een vergrendelde telefoon moet bewezen worden | Het doel met de wekker wordt niet gehaald |

### 1. Native iOS-app

Dit geeft het mooiste resultaat: een eigen app met een weekoverzicht, kalenderitems via EventKit en wekkers via AlarmKit. AlarmKit-wekkers gaan door stille modus en focus heen. Volgens Apple's voorbeeldcode is daarvoor een tekst in `Info.plist` nodig en de toestemming van Sarah bij de eerste wekker.

De drempel ligt bij het bouwen. AlarmKit zit in de SDK van iOS 26, dus er is Xcode 26 of nieuwer nodig. Xcode 26.0 tot 26.3 draait op macOS Sequoia 15.6, en Xcode 27 installeert alleen nog op Macs met Apple silicon. Een Mac die Sequoia niet haalt, valt dus af. Zonder betaald account verloopt de app na 7 dagen en moet Jonas hem elke week opnieuw vanaf de Mac installeren, wat voor een wekker-app een slecht idee is. Met het betaalde account (€99 per jaar) kan het via TestFlight.

Ik kan in deze cloudomgeving geen Xcode of simulator draaien. De rekenregels kan ik testen, maar elk scherm en elke wekker moet via Jonas' Mac gebouwd en bekeken worden. Dat maakt het traject traag.

### 2. Expo-app

Expo bouwt de app in de cloud, dus een Mac is niet nodig. Om zo'n build op een echte iPhone te zetten is wel het betaalde Apple-account nodig; Expo schrijft dat zelf in zijn uitleg van november 2026. Het gratis plan geeft 15 iOS-builds per maand. De kalender lukt met `expo-calendar`. Een kant-en-klare Expo-module voor AlarmKit heb ik niet gevonden of nagetrokken, dus reken erop dat we de wekker zelf in Swift schrijven. We betalen dan evenveel als bij optie 1 en hebben meer werk aan de wekker.

### 3. Opdracht op de iPhone met een kleine eigen dienst (aanbevolen)

Sarah krijgt een opdracht in de app Opdrachten (Shortcuts). Ze kiest de foto, de opdracht stuurt hem naar een kleine dienst van ons, en die geeft de shiften terug als gestructureerde gegevens. De opdracht toont de week ter controle en zet de items in een agenda "Werk". Een tweede, automatische opdracht kijkt elke avond in die agenda en zet de wekker voor de volgende ochtend in de Klok-app.

Hiervoor is geen Mac, geen Xcode en geen ontwikkelaarsaccount nodig. De wekker is een gewone iPhone-wekker, dus luid en betrouwbaar zodra hij gezet is. Het moeilijke werk (de foto lezen, codes omzetten naar uren, wekkertijden bepalen) zit in de dienst, en die kan ik volledig testen. De opdracht zelf blijft dun: foto versturen, antwoord tonen, items en wekker aanmaken.

De nadelen: de opdracht heeft geen eigen scherm zoals een app, het overzicht is de kalender zelf. De opdracht moet op een iPhone in elkaar gezet worden (of als ondertekend bestand geleverd, wat we in fase 3 uitzoeken). En automatiseringen op een vergrendelde telefoon werken meestal, maar er zijn meldingen van uitzonderingen, dus dat testen we eerst op Sarah's toestel.

Er bestaat een variant zonder dienst, waarbij de opdracht de foto door Apple Intelligence laat lezen. Die vraagt een iPhone 15 Pro of nieuwer, heeft daglimieten, en de logica zit dan in de opdracht waar ik hem niet kan testen. Ik raad die variant af zolang we Sarah's toestel niet kennen.

### 4. Webpagina met .ics

Een webpagina kan de foto laten lezen en een kalenderbestand teruggeven. Een webpagina kan op iOS geen wekker zetten, en een kalendermelding is geen wekker: die valt weg in stille modus en in een slaapfocus. Het halve doel blijft dus liggen. Wie de wekker er toch bij wil, komt vanzelf bij optie 3 uit.

## Aanbeveling

Optie 3. Ze levert als enige alles wat gevraagd is zonder Mac, zonder jaarlijkse kost en zonder wekelijks herinstalleren, en het risicovolle deel is te testen. De keuze sluit ook niets af: als later een echte app gewenst is, blijven de dienst en de geteste regels bruikbaar en vervangen we alleen de opdracht door een app.

## Hoe de aanbevolen oplossing werkt

Onderdelen:

- De kern: gewone TypeScript-functies zonder netwerk. Shiftcode naar begin- en eindtijd in Europe/Brussels, nachtshiften over middernacht, zomer- en wintertijd, de wekkertijd per shifttype, en de controle of een uitlezing volledig en geloofwaardig is. Hier zitten de tests.
- De dienst: één adres dat een foto aanneemt en de week teruggeeft. Hij laat Claude de foto lezen met een vast antwoordformaat en haalt het resultaat door de kern. Hij bewaart en logt geen foto's. Voorstel voor de plek: Cloudflare Workers, te bevestigen in fase 2.
- De opdracht "Rooster inlezen": foto kiezen of nemen, versturen, de week tonen met onzekere dagen gemarkeerd, na bevestiging de oude items van die week uit "Werk" halen en de nieuwe erin zetten. De wekkertijd staat in de notitie van elk item.
- De automatisering "Wekker voor morgen": draait elke avond, zoekt de shift van morgen in "Werk", verwijdert de wekker die ze de vorige keer zette, zet de nieuwe en toont een melding zoals "Wekker gezet op 05:10 voor je vroege shift". Is er morgen geen shift, dan meldt ze dat ook.

Waarom de wekker pas de avond ervoor gezet wordt: een wekker in de Klok-app heeft een uur en eventueel weekdagen, maar geen datum. Een hele week vooruit zetten kan alleen met herhalende wekkers, en die blijven de week erna afgaan als Sarah geen nieuwe foto inleest. Elke avond één wekker zetten vanuit de kalender heeft dat probleem niet. Het heeft nog een voordeel: de wekker hangt niet af van onze dienst. Als die een dag plat ligt, werken de wekkers voor weken die al in de kalender staan gewoon door.

De avondmelding is het vangnet. Sarah ziet elke avond wat er gezet is. Blijft de melding uit, dan weet ze dat ze zelf een wekker moet zetten.

Privacy: op de foto kunnen namen van collega's staan. De foto gaat naar onze dienst en van daar naar de API van Anthropic. We beperken dat door Sarah alleen haar eigen rij te laten bijsnijden, of door de tabel op het toestel te laten uitlezen en alleen haar rij als tekst te versturen (kan sinds iOS 27). Welke van de twee het wordt, hangt af van de proef in fase 0. Echte foto's komen nooit in git.

## Fasen voor de aanbevolen weg

Elke fase eindigt pas als de tests gedraaid zijn en de uitvoer getoond is, en na een code review. Waar foto's, opslag, logging of kalendertoegang geraakt worden, kijkt de `privacy-reviewer` mee.

### Fase 0: uitzoeken met echte gegevens

Doel: de aannames bewijzen voor er code komt.

- [ ] Jonas bezorgt een echte roosterfoto (namen van collega's afgedekt als dat makkelijk gaat). Die komt in `private/` en niet in git.
- [ ] Jonas geeft Sarah's iPhone-model en iOS-versie door, de echte shiftcodes met uren, en de wekkertijd voor nacht- en dagshift.
- [ ] Proef op Sarah's iPhone, ongeveer een kwartier, met een wegwerpopdracht: een item in agenda "Werk" maken, een wekker maken en weer verwijderen, en een tijdsautomatisering die dat doet terwijl de telefoon vergrendeld is en in slaapfocus staat.
- [ ] Leesproef: de echte foto één keer door het model halen en naast de juiste shiften leggen (skill `/shift-parser-check`).
- [ ] Met find-skills zoeken naar een bestaande skill voor het bouwen van opdrachten en de opties aan Jonas tonen. Een eerste zoektocht op "apple shortcuts" gaf niets.

Klaar als: we het fotoformaat kennen, de drie acties op haar toestel werken, en de leesproef laat zien of we de foto of de uitgelezen tekst versturen.

### Fase 1: spec en regels

Doel: de kern, test-driven.

- [ ] Korte spec in `docs/spec.md`: invoer, uitvoer, regels, wat er bij twijfel gebeurt.
- [ ] Project opzetten (TypeScript, Vitest) zodat de bestaande hook de tests na elke wijziging draait.
- [ ] Shiftcodes als instelbaar bestand, met de echte codes uit fase 0.
- [ ] Functies en tests voor: code naar tijden, nacht over middernacht, de twee omschakelnachten van zomer- en wintertijd, wekkertijd per shifttype, vrije dag, onbekende code, dubbele shift op één dag.
- [ ] `test-writer` laat de randgevallen aanvullen.

Klaar als: alle tests groen zijn en de review geen open punten heeft.

### Fase 2: de foto lezen

Doel: een dienst die van een foto een gecontroleerde week maakt.

- [ ] Antwoordformaat vastleggen: per dag de code, de tijden, de wekkertijd en een veld "onzeker" met reden.
- [ ] De aanroep naar Claude met gestructureerde uitvoer, en de prompt.
- [ ] Tests met zelfgemaakte, verzonnen roosterafbeeldingen in git. Echte foto's alleen lokaal vanuit `private/`.
- [ ] Beveiliging: een gedeeld geheim tussen opdracht en dienst, een limiet op het aantal aanvragen, niets bewaren, niets van de inhoud loggen.
- [ ] Uitrollen en de kosten per foto meten.

Klaar als: de echte foto's uit fase 0 juist gelezen worden en een slecht leesbare cel als onzeker terugkomt.

### Fase 3: de opdracht "Rooster inlezen"

Doel: Sarah zet zelf een week in haar kalender.

- [ ] Uitzoeken of we de opdracht als ondertekend bestand kunnen leveren (bijvoorbeeld met Cherri). Lukt dat niet, dan een bouwhandleiding in `docs/` met elke actie op volgorde.
- [ ] De opdracht bouwen en installeren op Sarah's toestel.
- [ ] Testen: nieuwe week, dezelfde week opnieuw (geen dubbels), week met een onzekere dag, geen internet, dienst geeft een fout.

Klaar als: Sarah een foto aanbiedt en de week klopt in "Werk", twee weken na elkaar.

### Fase 4: de wekker

Doel: elke avond de juiste wekker voor morgen.

- [ ] De automatisering bouwen, met de melding.
- [ ] Een tweede tijdstip later op de avond als herkansing. De opdracht moet twee keer na elkaar hetzelfde resultaat geven.
- [ ] Testen: vergrendeld, slaapfocus, morgen vrij, shift gewijzigd na opnieuw inlezen, shift zonder wekkertijd, de nacht van het uur verzetten.
- [ ] Beslissen wat er met nacht- en dagshiften gebeurt, volgens Jonas' antwoord.

Klaar als: de wekker 7 dagen na elkaar klopt terwijl Sarah haar eigen wekker nog aan heeft.

### Fase 5: proefperiode en afwerking

- [ ] Twee weken meedraaien naast Sarah's eigen wekker. Elke misser komt in `findings.md` en wordt een testgeval.
- [ ] README en een korte handleiding voor Sarah, door Humanizer gehaald.
- [ ] `CLAUDE.md` en `planning-conventies` bijwerken naar wat er echt gebouwd is.
- [ ] Beslissen over vervolg: een widget, of toch een eigen app.

## Wat er verandert bij een andere keuze

- Native iOS-app: fase 0 krijgt er een controle van de Mac bij en de beslissing over het betaalde account. De regels uit fase 1 blijven, in Swift of achter dezelfde dienst. Fase 3 en 4 worden een SwiftUI-app met EventKit en AlarmKit, gebouwd en bekeken via Jonas' Mac.
- Expo-app: zoals native, met React Native voor de schermen en een eigen Swift-module voor de wekker.
- Webpagina: fase 1 en 2 blijven, fase 3 wordt een pagina die een .ics geeft, fase 4 vervalt.

Fase 1 en het grootste deel van fase 2 zijn dus bij elke keuze nodig.

## Beslissingen

| Datum | Beslissing | Door |
|---|---|---|
| 2026-12-12 | Sarah gebruikt een iPhone en de Apple-kalender | Jonas |
| 2026-12-12 | Wekker: vroege shift 05:10, late shift 09:00, vaste tijden | Jonas |
| 2026-12-12 | Shiftcodes zijn demodata tot de echte bekend zijn | Jonas |
| open | Welke van de vier opties we bouwen | Jonas |

## Vragen voor Jonas

1. Welke optie kies je? Mijn voorstel is optie 3.
2. Welke iPhone heeft Sarah, en welke iOS-versie staat erop?
3. Kun je een echte roosterfoto bezorgen, liefst met de namen van collega's afgedekt?
4. Wat zijn de echte shiftcodes en uren, en hoe laat moet de wekker bij een nacht- en een dagshift?
5. Voor optie 3: heb je een Anthropic API-account (Console) met wat tegoed? Dat staat los van een claude.ai-abonnement.
6. Alleen voor optie 1: welk Mac-model heb je en welke macOS draait erop?
