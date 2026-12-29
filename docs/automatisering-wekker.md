# Bouwhandleiding: de automatisering "Wekker voor morgen"

Elke avond om 20:00 kijkt deze automatisering in de agenda "Werk" of Sarah morgen werkt. Is dat zo, dan zet ze een wekker in de Klok-app op de tijd uit de notitie van het item en toont ze een melding als "Wekker gezet op 05:10 voor je vroege shift". Werkt Sarah morgen niet, dan meldt ze dat ook. Om 22:30 doet een tweede automatisering hetzelfde nog eens, als herkansing.

De wekker hangt niet af van de dienst. De automatisering leest alleen de agenda op de telefoon. Ligt de dienst plat, dan werken de wekkers voor de maanden die al in "Werk" staan gewoon door.

> [!warning] Eerst de proef
> Bouw dit pas als test 2 en 3 van de proef ([iphone-proef.md](iphone-proef.md)) gelukt zijn: een wekker zetten en weghalen vanuit een automatisering, vergrendeld en in slaapfocus, zonder dat iemand iets moet aantikken. Stappen die nog niet op een toestel geprobeerd zijn, staan gemarkeerd met **(na te kijken)**.

## Hoe de automatisering de wekkertijd vindt

De opdracht "Rooster inlezen" zet in de notitie van elk item een regel zoals:

```
Wekker: 05:10 op 2027-02-02
Code: V074
Gezet door Rooster inlezen
```

De automatisering zoekt in de notities van morgen met dit patroon:

```
Wekker: ([0-2][0-9]:[0-5][0-9]) op ([0-9]{4}-[0-9]{2}-[0-9]{2})
```

Groep 1 is de wekkertijd, groep 2 de datum. De datum moet morgen zijn: zo zet een item dat per vergissing op de verkeerde dag staat geen verkeerde wekker. De tijd in die regel komt uit `config/rooster.json` en is door de kern nagekeken. Een test (`test/dienst/kalender.test.ts`) bewaakt dat het patroon hier gelijk blijft aan dat van de dienst.

Een shift zonder ingestelde wekkertijd krijgt de regel `Geen wekker op <datum>: ...`. Daar past het patroon niet op, en dan meldt de automatisering dat Sarah zelf een wekker moet zetten.

Alle wekkers die de automatisering zet, krijgen het label `Werk (automatisch)`. Zo haalt ze de wekker van de vorige keer weg zonder aan Sarah's eigen wekkers te komen.

## De automatisering bouwen

1. Open Opdrachten, tik op de tab Automatisering en dan op +.
2. Kies Tijdstip (Time of Day), stel `20:00` in en laat Dagelijks aanstaan.
3. Kies Voer direct uit (Run Immediately) en zet Meld bij uitvoeren (Notify When Run) uit.
4. Tik op Volgende en kies Nieuwe lege automatisering (Create New Shortcut). Zet de acties in de automatisering zelf, niet in een aparte opdracht die je met Voer opdracht uit start: in een aparte opdracht bleef de wekkeractie bij iemand hangen op een vraag (zie de proef).

Voeg dan deze acties toe, in deze volgorde.

### Deel 1: morgen bepalen

1. **Datum** (Date): Huidige datum.
2. **Pas datum aan** (Adjust Date): Tel 1 dag op. Noem het resultaat `Morgen`.
3. **Pas datum aan**: Haal begin van dag op (Get Start of Day) van `Morgen`. Noem het resultaat `Begin morgen`.
4. **Pas datum aan**: Tel 1 dag op bij `Begin morgen`. Noem het resultaat `Begin overmorgen`.
5. **Wijzig datumnotatie** (Format Date) van `Morgen`: Aangepast (Custom), notatie `yyyy-MM-dd`. Noem het resultaat `Datum morgen`. Let op de hoofdletters: `MM` is de maand, `mm` zou de minuten zijn.

### Deel 2: de oude wekker weghalen

6. **Haal alle wekkers op** (Get All Alarms) **(na te kijken)**.
7. **Herhaal met elk** (Repeat with Each) over die wekkers:
   1. **Als** (If) het Label van Herhaalonderdeel **is** `Werk (automatisch)`:
   2. **Verwijder wekker** (Delete Alarm) met Herhaalonderdeel.
   3. **Einde als**.
8. **Einde herhaling**.

Kies in Verwijder wekker niet één vaste wekker uit de lijst. Die wekker bestaat na de eerste avond niet meer, want elke avond komt er een nieuwe.

### Deel 3: de shift van morgen zoeken

9. **Zoek agenda-activiteiten** (Find Calendar Events): Agenda is `Werk` en Begindatum ligt tussen `Begin morgen` en `Begin overmorgen`. Sorteer op Begindatum, oudste eerst. Zet Limiet uit. Noem het resultaat `Activiteiten`.
10. **Tekst** (Text), leeg. **Stel variabele in** `Wekkertijd` met die lege tekst. Doe hetzelfde voor `Shiftnaam`.
11. **Herhaal met elk** over `Activiteiten`:
    1. **Haal details op van agenda-activiteiten** (Get Details of Calendar Events): Notities van Herhaalonderdeel.
    2. **Zoek naar overeenkomst in tekst** (Match Text) met het patroon hierboven, hoofdlettergevoelig aan.
    3. **Haal groep op uit gevonden tekst** (Get Group from Matched Text): groep 2. **Als** die groep **is** `Datum morgen` **en** `Wekkertijd` **heeft geen waarde**:
       1. **Haal groep op uit gevonden tekst**: groep 1. **Stel variabele in** `Wekkertijd`.
       2. **Haal details op van agenda-activiteiten**: Titel van Herhaalonderdeel. **Stel variabele in** `Shiftnaam`.
    4. **Einde als**.
12. **Einde herhaling**.

Staan er morgen twee shiften, dan wint de vroegste, want de lijst is op begin gesorteerd. De kern laat twee shiften op één dag niet toe, dus dat hoort niet voor te komen.

### Deel 4: de wekker zetten en melden

13. **Als** `Wekkertijd` **heeft een waarde** (has any value):
    1. **Maak wekker aan** (Create Alarm): Tijd `Wekkertijd`, Label `Werk (automatisch)`. Herhalen: nooit.
    2. **Toon melding** (Show Notification): `Wekker gezet op ` `Wekkertijd` ` voor je ` `Shiftnaam` `.` Een voorbeeld: "Wekker gezet op 05:10 voor je Vroege shift."
14. **Anders**:
    1. **Tel** (Count) de onderdelen in `Activiteiten`.
    2. **Als** het getal **is groter dan** 0: **Toon melding** `Morgen staat er werk in je agenda, maar ik vond geen wekkertijd. Zet zelf een wekker.`
    3. **Anders**: **Toon melding** `Morgen werk je niet. Er staat geen wekker voor je klaar.`
    4. **Einde als**.
15. **Einde als**.
16. Tik op Gereed. Kijk in de lijst van automatiseringen of de acties er echt staan. Bij iemand waren ze na het bewaren verdwenen (zie de proef).

De melding is het vangnet. Komt er om 20:00 geen melding, dan weet Sarah dat ze zelf een wekker moet zetten.

### De herkansing om 22:30

Maak een tweede automatisering met dezelfde acties, maar op `22:30`. Zo komt er toch een wekker als de telefoon om 20:00 uit stond of de eerste run om een andere reden niet liep.

De twee runs geven samen hetzelfde resultaat als één run. De tweede haalt de wekker van de eerste weg en zet dezelfde opnieuw. Zet in de tweede de meldingen eventueel stiller, bijvoorbeeld met `(herkansing)` erachter, zodat Sarah ziet welke run wat deed.

Wekkertijden moeten voor 20:00 vallen. De kern weigert een instelling met een wekker op of na het uur van de avondrun, want zo'n wekker zou dezelfde avond nog afgaan. Met de huidige wekkers (05:10 en 09:00) speelt dat niet.

## Testen

Laat tijdens de hele proefperiode Sarah's eigen wekker aanstaan. Schrijf per test op wat je zag, met datum, in `findings.md`. Elke misser wordt daar een testgeval (fase 5).

Voor de meeste tests hoef je niet tot 20:00 te wachten. Zet in een kopie van de automatisering het tijdstip vijf minuten na nu, en verwijder die kopie daarna.

| Test | Wat je doet | Goed als |
|---|---|---|
| 1. Vergrendeld | Morgen een vroege shift in "Werk", telefoon vergrendeld | Melding "Wekker gezet op 05:10 voor je Vroege shift", en in Klok één wekker `Werk (automatisch)` op 05:10 |
| 2. Slaapfocus | Test 1 met slaapfocus aan | Hetzelfde, en de wekker gaat 's ochtends af |
| 3. Twee runs | De automatisering twee keer na elkaar laten lopen | Nog altijd precies één wekker `Werk (automatisch)` |
| 4. Morgen vrij | Geen item in "Werk" voor morgen | Melding "Morgen werk je niet", en de wekker van gisteren is weg |
| 5. Late shift | Morgen een late shift | Wekker op 09:00 |
| 6. Shift gewijzigd | De maand opnieuw inlezen met een andere shift voor morgen | De wekker volgt de nieuwe shift |
| 7. Zonder wekkertijd | Een item in "Werk" voor morgen zonder wekkerregel in de notitie, bijvoorbeeld zelf gemaakt | Melding dat Sarah zelf een wekker moet zetten, en geen wekker |
| 8. Eigen wekker | Sarah's eigen wekker staat aan | Na de run staat die er nog, onveranderd |
| 9. Uur verzet | De avond voor de laatste zondag van maart en van oktober (zomer- en wintertijd), met een shift op die zondag | De wekker staat op de ingestelde tijd en gaat op dat uur af |

Fase 4 is klaar als de wekker zeven dagen na elkaar klopt terwijl Sarah haar eigen wekker nog aan heeft.

## Nacht- en dagshiften

Sarah heeft volgens Jonas alleen vroege (V074) en late shiften (D132). V072 en D144 krijgt ze nooit (13 december 2026). Er valt voor nacht- en dagshiften nu dus niets te beslissen.

Komt er toch een nieuw shifttype bij, dan geeft Jonas de wekkertijd (harde regel 6), en die moet voor 20:00 vallen. Tot dan krijgt zo'n shift in de notitie `Geen wekker op ...`, en meldt de automatisering de avond ervoor dat Sarah zelf een wekker moet zetten.
