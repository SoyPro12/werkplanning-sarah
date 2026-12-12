---
name: planning-conventies
description: Achtergrondkennis over Sarah's shiften, tijdzone en wekkerregels. Lees dit bij elk werk aan het uitlezen van planningen, de kalender of de wekker.
user-invocable: false
---

# Planningsconventies

- **Tijdzone**: Europe/Brussels. Sla tijden op met tijdzone, nooit als losse "08:00". Let op de overgang naar zomer- en wintertijd.
- **Nachtshiften** lopen over middernacht. Een shift van 22:00 tot 06:00 begint op dag D en eindigt op dag D+1.
- **Shiftcodes (DEMODATA)**: deze codes zijn verzonnen om mee te bouwen en te testen. Vervang ze door de echte codes van de planningsfoto zodra die bekend zijn, en hou de code configureerbaar.

  | Code | Shift | Begin | Einde |
  |------|-------|-------|-------|
  | V | Vroeg | 07:00 | 15:00 |
  | L | Laat | 13:00 | 21:00 |
  | N | Nacht | 21:00 | 07:00 (volgende dag) |
  | D | Dag | 09:00 | 17:00 |
  | X | Vrij | - | - |

- **Wekker**: vaste tijden per shifttype, geen marge berekend vanaf het begin van de shift.
  - Vroege shift: wekker om **05:10**.
  - Late shift: wekker om **09:00**.
  - Andere shifttypes (nacht, dag): nog niet bepaald. Zet geen automatische wekker en vraag Jonas wat het moet zijn.
  - Geen wekker op vrije dagen, tenzij Sarah dat zelf instelt.
- **Bij twijfel bij het uitlezen**: nooit gokken. Markeer de shift als "onzeker" en laat Sarah of Jonas bevestigen voor er een kalenderitem of wekker van komt.
- **Platform**: iOS. Kalenderitems gaan naar de Apple-kalender via EventKit; vraag alleen schrijftoegang (write-only, iOS 17+) tenzij lezen echt nodig is. Zet ze in een eigen agenda (bijvoorbeeld "Werk") zodat ze makkelijk terug te vinden en te verwijderen zijn. Voor wekkers is AlarmKit (iOS 26+) een kandidaat; de keuze is nog niet gemaakt.
- **Privacy**: echte roosterfoto's en namen van collega's blijven in `private/` en komen niet in git, logs of testdata.
