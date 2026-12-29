# Bouwhandleiding: de opdracht "Rooster inlezen"

Met deze opdracht zet Sarah een maand uit haar rooster in de agenda "Werk". Ze kiest de schermafbeelding, de dienst leest ze, en de opdracht toont wat er gelezen is. Na haar ja haalt de opdracht de items van die maand die ze eerder zelf zette weg en zet ze de nieuwe erin. Dagen waaraan getwijfeld wordt, vraagt ze eerst na.

Jonas bouwt de opdracht met de hand in de app Opdrachten (Shortcuts). Cherri gebruiken we niet (keuze van Jonas, 13 december 2026). Reken op een half uur voor het bouwen en een kwartier voor de tests.

> [!warning] Eerst de proef
> Bouw dit pas na de proef op de iPhone ([iphone-proef.md](iphone-proef.md)). Die laat zien of de dienst vanaf de telefoon antwoordt en of een item in "Werk" lukt. Een paar stappen hieronder zijn nog niet op een toestel geprobeerd. Ze staan gemarkeerd met **(na te kijken)**.

De namen van acties staan in het Nederlands, met de Engelse naam erachter. Vind je een actie niet, typ dan een deel van de naam in het zoekveld onderaan de editor.

## Wat je nodig hebt

- Het adres van de dienst, eindigend op `/rooster`. Het staat niet in de repo, want de repo is publiek. Jonas vindt het in het dashboard van Cloudflare, bij de Worker.
- Het gedeelde geheim (`DIENST_GEHEIM`), hetzelfde als in de omgeving `productie` op GitHub.
- De agenda `Werk` in de app Agenda, bij iCloud.

Het geheim komt in de opdracht zelf te staan. Deel de opdracht daarom niet via een iCloud-link: wie de link heeft, heeft het geheim.

## Waar de foto naartoe gaat

De opdracht stuurt de hele schermafbeelding, met de rijen van de collega's erop (keuze van Jonas, 13 december 2026). Ze gaat van de iPhone naar de dienst op Cloudflare Workers, en van daar twee keer naar de API van Anthropic, die ze leest. De dienst bewaart en logt de foto niet. Anthropic verwijdert invoer en uitvoer van de API binnen 30 dagen, met uitzonderingen (zie [spec-dienst.md](spec-dienst.md), onder Privacy). Andere partijen krijgen de foto niet.

## Wat de dienst teruggeeft

De opdracht gebruikt alleen het veld `kalender` uit het antwoord. De rest (`plan`) is voor de tests en voor later. De regels staan in [spec-dienst.md](spec-dienst.md), onder "Het antwoord voor de opdracht".

```json
{
  "ok": true,
  "kalender": {
    "agenda": "Werk",
    "markering": "Gezet door Rooster inlezen",
    "wisVanaf": "2027-02-01T00:00:00+01:00",
    "wisTot": "2027-03-01T00:00:00+01:00",
    "samenvatting": "Februari 2027: 15 shiften en 12 vrije dagen. 1 dag moet je nakijken.",
    "items": [
      {
        "datum": "2027-02-02",
        "titel": "Vroege shift",
        "begin": "2027-02-02T07:00:00+01:00",
        "einde": "2027-02-02T15:00:00+01:00",
        "wekker": "2027-02-02T05:10:00+01:00",
        "notitie": "Wekker: 05:10 op 2027-02-02\nCode: V074\nGezet door Rooster inlezen"
      }
    ],
    "nakijken": [
      {
        "datum": "2027-02-01",
        "vraag": "Wat staat er op maandag 1 februari?",
        "uitleg": "De lezing voor 2027-02-01 is niet zeker. Kijk na of ze klopt.",
        "keuzes": {
          "Zoals gelezen: V074, vroege shift van 07:00 tot 15:00, wekker 05:10": { "soort": "shift", "item": { "...": "..." } },
          "D132, late shift van 13:00 tot 21:00, wekker 09:00": { "soort": "shift", "item": { "...": "..." } },
          "Vrije dag": { "soort": "vrij" },
          "Sla deze dag over, ik zet hem zelf": { "soort": "overslaan" }
        }
      }
    ]
  }
}
```

Vrije dagen krijgen geen item. Een dag om na te kijken krijgt pas een item als Sarah een shift kiest.

## De opdracht bouwen

Maak een nieuwe opdracht met de naam `Rooster inlezen`. Voeg de acties hieronder toe in deze volgorde. Waar staat "noem het resultaat X", tik je op de uitvoer van de actie en kies je Wijzig naam (Rename). Zo vind je het later terug.

### Deel 1: de foto versturen

1. **Selecteer foto's** (Select Photos). Laat Selecteer meerdere uit.
2. **Zet afbeelding om** (Convert Image) naar PNG. Zet Bewaar metagegevens (Preserve Metadata) uit, dan gaan locatie en tijdstip van de foto niet mee. PNG en geen JPEG: de tekst op het rooster is maar 8 pixels hoog, en JPEG maakt die vager. Een schermafbeelding is meestal al een PNG. Is een foto als PNG groter dan 5 MB, dan antwoordt de dienst `te_groot`: neem dan een schermafbeelding in plaats van een foto van het scherm.
3. **Codeer met Base64** (Base64 Encode), met Regeleinden (Line Breaks) op Geen (None).
4. **Haal inhoud van URL op** (Get Contents of URL). Tik op Toon meer en vul in:
   - URL: het adres van de dienst, eindigend op `/rooster`;
   - Methode (Method): POST;
   - Kopregels (Headers): sleutel `Authorization`, waarde `Bearer ` gevolgd door het geheim (met een spatie na `Bearer`);
   - Hoofdtekst (Request Body): JSON, met één veld van het type Tekst: sleutel `beeld`, waarde het resultaat van stap 3.
   Noem het resultaat `Antwoord`.

De dienst stuurt eerst om de tien seconden een spatie en daarna pas het antwoord. Zo houdt de telefoon de verbinding open terwijl Claude de foto twee keer leest, wat ongeveer twintig seconden duurt.

### Deel 2: het antwoord nakijken

5. **Haal woordenlijst op uit invoer** (Get Dictionary from Input), met `Antwoord` als invoer. Noem het resultaat `Uitkomst`.
6. **Haal woordenlijstwaarde op** (Get Dictionary Value): Waarde voor sleutel `ok` in `Uitkomst`.
7. **Als** (If): de waarde van stap 6 **is** waar **(na te kijken)**. Toont Opdrachten bij een ja-nee-waarde geen keuze "waar", vergelijk dan met het getal `1`.
8. In het deel **Anders** (Otherwise) van die Als:
   1. **Haal woordenlijstwaarde op**: Waarde voor sleutel `uitleg` in `Uitkomst`.
   2. **Als** die waarde **heeft geen waarde** (does not have any value): **Tekst** `De dienst gaf geen bruikbaar antwoord. Probeer het later opnieuw. Lukt het dan nog niet, zeg het tegen Jonas.` Anders: de waarde van stap 8.1. Zo krijgt Sarah ook een zin als het antwoord alleen spaties was of de telefoon geen internet had.
   3. **Toon waarschuwing** (Show Alert) met die tekst, titel `Rooster niet ingelezen`, zonder knop Annuleer.
   4. **Stop deze opdracht** (Stop This Shortcut).
9. Na **Einde als** (End If): **Haal woordenlijstwaarde op**: Waarde voor sleutel `kalender` in `Uitkomst`. Noem het resultaat `Kalender`.
10. **Haal woordenlijstwaarde op**: `items` in `Kalender`. Stel daarmee de variabele `Items` in met **Stel variabele in** (Set Variable).

### Deel 3: twijfel laten kiezen

11. **Haal woordenlijstwaarde op**: `nakijken` in `Kalender`.
12. **Herhaal met elk** (Repeat with Each) over die lijst. Binnen de herhaling:
    1. **Haal woordenlijstwaarde op**: `vraag` in Herhaalonderdeel (Repeat Item).
    2. **Haal woordenlijstwaarde op**: `uitleg` in Herhaalonderdeel.
    3. **Haal woordenlijstwaarde op**: `keuzes` in Herhaalonderdeel.
    4. **Kies uit lijst** (Choose from List) met de keuzes van stap 12.3. Prompt: de vraag van stap 12.1, een regeleinde, en de uitleg van stap 12.2. Bij een woordenlijst toont deze actie de labels en geeft ze de waarde van het gekozen label terug **(na te kijken)**. Of de labels in dezelfde volgorde staan als in het antwoord, is niet zeker. Wat zo gelezen is, begint daarom altijd met "Zoals gelezen:", en de laatste keuze is altijd `Sla deze dag over, ik zet hem zelf`.
    5. **Haal woordenlijstwaarde op**: `soort` in de gekozen waarde.
    6. **Als** `soort` **is** `shift`:
       1. **Haal woordenlijstwaarde op**: `item` in de gekozen waarde.
       2. **Voeg toe aan variabele** (Add to Variable) `Items`.
    7. **Einde als**. Bij `vrij` en `overslaan` gebeurt niets: een vrije dag krijgt geen item, en een overgeslagen dag zet Sarah zelf.

### Deel 4: bevestigen en in de agenda zetten

13. **Haal woordenlijstwaarde op**: `samenvatting` in `Kalender`.
14. **Toon waarschuwing** (Show Alert): titel `Rooster inlezen`, bericht de samenvatting met daarachter `Zet ik dit in je agenda Werk? De items die deze opdracht eerder voor deze maand zette, worden vervangen.` Laat Toon Annuleer (Show Cancel Button) aan. Tikt Sarah op Annuleer, dan stopt de opdracht en verandert er niets.
15. **Haal woordenlijstwaarde op**: `wisVanaf` in `Kalender`, en daarna **Haal datums op uit invoer** (Get Dates from Input). Noem het resultaat `Vanaf`.
16. Hetzelfde voor `wisTot`. Noem het resultaat `Tot`.
17. **Zoek agenda-activiteiten** (Find Calendar Events) met deze filters, alle drie (Alle van de volgende zijn waar):
    - Agenda is `Werk`;
    - Begindatum (Start Date) ligt tussen `Vanaf` en `Tot`;
    - Notities (Notes) bevat `Gezet door Rooster inlezen`.
    Zet Limiet (Limit) uit.
18. **Verwijder activiteiten** (Remove Events) met het resultaat van stap 17. Zo verdwijnen alleen items die deze opdracht eerder zette. Wat Sarah zelf in "Werk" zette, blijft staan. Vraagt de iPhone hier om bevestiging, dan tikt Sarah op Verwijder **(na te kijken)**.
19. **Herhaal met elk** over `Items`. Binnen de herhaling:
    1. **Haal woordenlijstwaarde op**: `begin` in Herhaalonderdeel, dan **Haal datums op uit invoer**. Noem het resultaat `Begin`.
    2. Hetzelfde voor `einde`. Noem het resultaat `Einde`.
    3. **Haal woordenlijstwaarde op**: `titel` en daarna `notitie` in Herhaalonderdeel.
    4. **Voeg nieuwe activiteit toe** (Add New Event): titel `titel`, agenda `Werk`, begin `Begin`, einde `Einde`, notities `notitie`. Zet Hele dag (All Day) uit en voeg geen waarschuwing (Alert) toe: de wekker komt uit de Klok, niet uit de agenda.
20. Na **Einde herhaling**: **Tel** (Count) de onderdelen in `Items`.
21. **Toon melding** (Show Notification): `Klaar: ` gevolgd door het getal van stap 20 en ` shiften staan in je agenda Werk.`

Of **Haal datums op uit invoer** een tekst als `2027-02-02T07:00:00+01:00` juist leest, met het uur in Belgische tijd, is nog niet op een toestel geprobeerd **(na te kijken)**. Kijk het na bij de eerste test hieronder: het eerste item moet om 07:00 beginnen, niet om 06:00 of 08:00. Lukt dat niet, meld het dan. De dienst kan dan een tweede veld met een andere schrijfwijze meegeven.

## Op Sarah's toestel zetten

1. Bouw de opdracht op Sarah's iPhone zelf, of op je eigen iPhone en stuur hem via AirDrop. Een iCloud-link niet: zie het geheim hierboven. Bouw je hem op je eigen iPhone, vul het geheim dan pas op Sarah's toestel in, of verwijder de opdracht na het doorsturen bij jou. Anders staat het geheim via iCloud ook op al je eigen toestellen.
2. Voer hem één keer uit en sta toegang tot Foto's en Agenda toe.
3. Zet hem op het beginscherm of in het deelmenu van Foto's als Sarah dat handiger vindt.

## Testen

Gebruik een verzonnen rooster of een echte schermafbeelding op het toestel zelf. Een echte foto komt nooit in de repo. Schrijf per test op wat je zag, met datum, in `findings.md` (zonder namen en zonder de inhoud van de foto).

| Test | Wat je doet | Goed als |
|---|---|---|
| 1. Nieuwe maand | De foto van een maand die nog niet in "Werk" staat | De samenvatting klopt, elke shift staat erin met het juiste begin en einde, en in de notitie staat de juiste wekkertijd |
| 2. Dezelfde maand opnieuw | Test 1 nog eens | Geen dubbele items: elk item staat er één keer |
| 3. Eigen item blijft | Zet zelf een item in "Werk" in die maand en doe test 2 | Het eigen item staat er nog |
| 4. Dag om na te kijken | Maak in Foto's een kopie van de schermafbeelding en kras met de markeerstift één cel van Sarah's rij half door | De opdracht vraagt die dag na. Kies je een shift, dan komt hij erin. Kies je overslaan, dan niet |
| 5. Geen internet | Vliegtuigmodus aan, opdracht starten | Een melding dat er geen bruikbaar antwoord was, en niets veranderd in "Werk" |
| 6. Fout van de dienst | Een verkeerd geheim in de kopregel | De melding van de dienst (geen toegang), en niets veranderd in "Werk" |
| 7. Annuleren | Op Annuleer tikken bij de vraag van stap 14 | Niets veranderd in "Werk" |
| 8. Twee maanden | Een maand inlezen, dan de volgende | Beide maanden staan in "Werk", de eerste is niet gewist |

Fase 3 is klaar als Sarah een foto aanbiedt en de maand klopt in "Werk", twee maanden na elkaar.
