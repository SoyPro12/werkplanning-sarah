# De proef op de iPhone

Reken op een kwartier tot twintig minuten. Doe de proef liefst op Sarah's iPhone, want het gaat om haar iOS-versie en haar slaapfocus. Een eerste keer op je eigen iPhone kan ook.

Na de proef weten we vier dingen:

1. of een opdracht een item in de agenda "Werk" kan zetten;
2. of een automatisering een wekker kan zetten terwijl de telefoon vergrendeld is en in slaapfocus staat, zonder dat iemand iets moet aantikken;
3. of een oude wekker zonder vraag weggehaald kan worden;
4. of de dienst vanaf de iPhone antwoordt, en hoe lang dat duurt.

Pas daarna bouwen we de echte opdracht "Rooster inlezen" en de automatisering "Wekker voor morgen".

De namen van knoppen en acties staan hier in het Nederlands, met de Engelse naam erachter. Vind je een actie niet, typ dan een deel van de naam in het zoekveld onderaan de editor, bijvoorbeeld "wekker" of "activiteit".

## Voorbereiding (2 minuten)

1. Open Instellingen, dan Algemeen, dan Info. Schrijf de iOS-versie op.
2. Open de app Agenda en tik onderaan op Agenda's. Staat er nog geen agenda "Werk", tik dan op Voeg agenda toe en maak er een met de naam `Werk`, bij iCloud.
3. Open de app Opdrachten (Shortcuts). Staat hij niet op het toestel, haal hem dan gratis uit de App Store.

## Test 1: een item in de agenda "Werk" (3 minuten)

1. Tik in Opdrachten op de tab Opdrachten en dan rechtsboven op +.
2. Tik bovenaan op de naam en noem de opdracht `Proef agenda`.
3. Voeg de actie Voeg nieuwe activiteit toe (Add New Event) toe.
4. Tik in die actie op Toon meer en vul in:
   - titel: `Proef vroege shift`
   - agenda: `Werk`
   - begin: morgen om 07:00
   - einde: morgen om 15:00
   - notities: `wekker 05:10`
5. Tik op het afspeelknopje onderaan. Vraagt de iPhone toegang tot Agenda, kies dan Sta toe.
6. Open de app Agenda en ga naar morgen.

Goed als het item er staat, van 07:00 tot 15:00, in de agenda "Werk", met de notitie.

Haal het item daarna weg: tik erop en kies Verwijder activiteit.

## Test 2: een wekker vanuit een automatisering, vergrendeld en in slaapfocus (8 minuten)

Zet de acties in de automatisering zelf, niet in een aparte opdracht die je met Voer opdracht uit (Run Shortcut) start. Iemand meldde in november 2026 dat de wekkeractie in dat laatste geval blijft hangen op de vraag "Voor welk tijdstip?" en dan geen wekker zet. Binnen de automatisering zelf werkte het wel. Die proef willen we op dit toestel herhalen.

1. Tik in Opdrachten op de tab Automatisering en dan op +.
2. Kies Tijdstip (Time of Day).
3. Zet het tijdstip vijf minuten na nu, bijvoorbeeld 14:05 als het nu 14:00 is. Laat Dagelijks aanstaan.
4. Kies onderaan Voer direct uit (Run Immediately). Zet Meld bij uitvoeren (Notify When Run) uit.
5. Tik op Volgende en kies Nieuwe lege automatisering (Create New Shortcut). Kies dus geen bestaande opdracht.
6. Voeg drie acties toe, in deze volgorde:
   1. Datum (Date), met Huidige datum.
   2. Pas datum aan (Adjust Date): tel 2 minuten op bij de datum uit de vorige actie.
   3. Maak wekker aan (Create Alarm): tijd is de aangepaste datum, label `Proef wekker`.
7. Voeg als laatste actie Toon melding (Show Notification) toe, met de tekst `Proefwekker gezet`.
8. Tik op Gereed. Kijk in de lijst van automatiseringen of de acties er echt staan. Iemand zag dat ze na het bewaren verdwenen waren en dat de lijst "Geen acties" toonde. Bouw ze dan opnieuw.
9. Zet de slaapfocus aan: open het Bedieningspaneel, houd Focus ingedrukt en kies Slaap.
10. Vergrendel de telefoon en leg hem weg tot na het tijdstip.

Goed als:
- op het tijdstip de melding "Proefwekker gezet" verschijnt, of later in het meldingencentrum staat;
- twee minuten later de wekker afgaat, ook in slaapfocus;
- in de app Klok een wekker "Proef wekker" staat;
- de telefoon niets vroeg wat iemand moest aantikken.

Schrijf op wat er misliep. Bijvoorbeeld: niets gebeurd, de melding wel maar geen wekker, een vraag op het scherm, of de wekker wel maar geen geluid.

## Test 3: de oude wekker weghalen (4 minuten)

1. Zet de wekker uit als hij nog afgaat, maar laat hem in de app Klok staan.
2. Tik in Opdrachten op de automatisering uit test 2.
3. Voeg bovenaan, voor Datum, deze acties toe. Kies in Verwijder wekker niet één vaste wekker: de automatisering van fase 4 zet elke avond een nieuwe, en een vaste keuze wijst na de eerste avond naar een wekker die niet meer bestaat.
   1. Haal alle wekkers op (Get All Alarms).
   2. Herhaal met elk (Repeat with Each) over die wekkers.
   3. Daarbinnen: Als (If) het Label van Herhaalonderdeel is `Proef wekker`, dan Verwijder wekker (Delete Alarm) met Herhaalonderdeel.
4. Zet het tijdstip weer vijf minuten na nu en tik op Gereed.
5. Zet de slaapfocus aan, vergrendel de telefoon en wacht.

Goed als:
- na het tijdstip in de app Klok precies één wekker "Proef wekker" staat (de oude is weg en er is een nieuwe);
- de iPhone niet vroeg of je zeker bent dat je de wekker wilt verwijderen.

Vraagt de iPhone wel om bevestiging, dan moet de automatisering van fase 4 het anders aanpakken. Schrijf dan op wat er precies op het scherm stond.

Bestaat Haal alle wekkers op niet, of kun je in Als niet op het label kiezen, schrijf dat dan ook op. De bouwhandleiding van fase 4 ([automatisering-wekker.md](automatisering-wekker.md)) rekent op beide.

## Test 4: de dienst vanaf de iPhone (4 minuten)

Hiervoor heb je de roosterfoto van november in Foto's nodig, en het adres en het geheim van de dienst. Dat zijn dezelfde twee als in je PowerShell-aanvraag. Het geheim tik je alleen in de opdracht op de iPhone in. Plak het nergens anders.

1. Maak een nieuwe opdracht `Proef dienst` met deze acties:
   1. Selecteer foto's (Select Photos).
   2. Zet afbeelding om (Convert Image), naar JPEG.
   3. Codeer met Base64 (Base64 Encode). Tik op Toon meer en zet Regeleinden op Geen.
   4. Haal inhoud van URL op (Get Contents of URL), met:
      - URL: het adres van de dienst, eindigend op `/rooster`
      - methode: POST
      - kopregels: één kopregel met sleutel `Authorization` en waarde `Bearer ` gevolgd door het geheim (met een spatie na Bearer)
      - aanvraaglichaam: JSON, met één veld: sleutel `beeld`, type tekst, waarde de Base64-uitvoer van de vorige actie
   5. Toon resultaat (Show Result).
2. Start de opdracht, kies de foto van november en wacht.

Goed als na ongeveer twintig seconden een tekst verschijnt die begint met een paar spaties en daarna `{"ok":true` bevat.

Schrijf op hoeveel seconden het duurde en wat er op het scherm stond. Een foutmelding van Opdrachten is ook een uitkomst: schrijf ze letterlijk over.

## Opruimen (1 minuut)

1. Verwijder in Opdrachten de automatisering en de opdrachten `Proef agenda` en `Proef dienst`.
2. Verwijder in Klok de wekker "Proef wekker".
3. Zet de slaapfocus weer zoals hij stond.

## Wat je terugstuurt

- de iOS-versie
- per test: goed, of wat er gebeurde
- bij test 4: de duur in seconden

Stuur geen schermafbeelding van het rooster, de dienst of de opdracht met het geheim erin.
