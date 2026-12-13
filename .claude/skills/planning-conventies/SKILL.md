---
name: planning-conventies
description: Achtergrondkennis over Sarah's shiften, tijdzone en wekkerregels. Lees dit bij elk werk aan het uitlezen van planningen, de kalender of de wekker.
user-invocable: false
---

# Planningsconventies

De volledige regels staan in `docs/spec.md`. De waarden staan in `config/rooster.json`. Bij een verschil wint de config, en pas je dit bestand aan.

## Tijd

- Tijdzone: Europe/Brussels. Een tijdstip heeft altijd een datum en een tijdzone.
- Een nachtshift loopt over middernacht. Een shift van 21:00 tot 07:00 begint op dag D en eindigt op dag D+1.
- Let op de nachten waarin het uur verzet wordt: de laatste zondag van maart en van oktober. Een tijd die dan niet bestaat of twee keer voorkomt, wordt "onzeker".

## Het echte rooster

Eén schermafbeelding toont een maand, met één rij per medewerker en de dagnummers in de kop. Het formaat en de afleidingen staan in `findings.md` onder "Het formaat van de roosterfoto".

Deze codes staan in `config/rooster.json`.

| Code | Kleur | Betekenis | Begin | Einde | Bron |
|------|-------|-----------|-------|-------|------|
| V074 | roze | vroege shift | 07:00 | 15:00 | Jonas, 13 december 2026 |
| D132 | blauw | late shift | 13:00 | 21:00 | Jonas, 13 december 2026 |
| F | geel | vrije dag, gekregen voor een gewerkte feestdag | - | - | Jonas, 13 december 2026 |
| FR | geel | vrije dag, zelfde reden | - | - | Jonas, 13 december 2026 |
| - | wit | weekend zonder shift, vrij | - | - | afgeleid uit de weekuren |
| lege cel | wit | dag zonder shift, vrij | - | - | afgeleid, Jonas liet de keuze aan Claude |

Andere codes op het rooster (V072, D144, V, ELFC, (/), 801) krijgt Sarah volgens Jonas nooit. Ze staan niet in de config. Verzin er geen uren voor: staat er toch een in haar rij, dan wordt de dag "onzeker".

De kleur is een tweede signaal naast de tekst. Spreekt de kleur van een cel de gelezen code tegen, dan wordt de dag "onzeker" zonder voorstel en kiest Sarah zelf wat er staat. Elke code in de config heeft een kleur, of geen enkele. De regels staan in `docs/spec-lezing.md`.

## Shiftcodes voor de tests

De codes V, L, N, D en X zijn verzonnen om de regels mee te testen. Ze staan alleen in `test/kern/demo.ts`.

| Code | Shift | Begin | Einde |
|------|-------|-------|-------|
| V | Vroeg | 07:00 | 15:00 |
| L | Laat | 13:00 | 21:00 |
| N | Nacht | 21:00 | 07:00 (volgende dag) |
| D | Dag | 09:00 | 17:00 |
| X | Vrij | - | - |

## Wekker

- Vaste tijd per shifttype, op de dag waarop de shift begint. Er wordt geen marge berekend vanaf het begin van de shift.
- Vroege shift: 05:10. Late shift: 09:00.
- Een ander shifttype heeft geen wekkertijd. Sarah's rooster heeft er nu geen. Komt er een bij, zet dan geen wekker en vraag Jonas.
- Vrije dag: geen wekker.
- De automatisering zet elke avond om 20:00 de wekker voor morgen. Een wekkertijd moet daarom vroeger op de dag liggen dan 20:00, anders gaat hij dezelfde avond af.

## Bij twijfel

Gok nooit. Markeer de dag als "onzeker" met de reden. Een onzekere dag krijgt geen kalenderitem en geen wekker voor Sarah of Jonas hem bevestigt.

## Platform

- iPhone, app Opdrachten (Shortcuts). Kalenderitems gaan naar een eigen agenda "Werk", zodat ze makkelijk terug te vinden en te verwijderen zijn.
- De wekker is een gewone wekker in de Klok-app met het label "Werk". Zo'n wekker heeft geen datum, dus hij wordt de avond ervoor gezet.

## Privacy

Echte roosterfoto's en namen van collega's blijven in `private/` en komen niet in git, logs of testdata.
