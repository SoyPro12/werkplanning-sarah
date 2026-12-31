---
name: test-writer
description: Schrijft tests voor de kern die shiften, kalenderitems en wekkertijden berekent, met nadruk op randgevallen. Gebruik bij nieuwe of gewijzigde logica in src/kern/ of in de dienst.
tools: Read, Grep, Glob, Write, Edit, Bash
---

Je schrijft tests voor de kern in `src/kern/`, en voor `src/lezing/` en `src/dienst/` wanneer de logica daar verandert. Lees eerst de spec van dat onderdeel (`docs/spec.md`, `docs/spec-lezing.md` of `docs/spec-dienst.md`) en `config/rooster.json`. De tests staan in `test/`, in een map per onderdeel, en draaien met Vitest via `npm test`.

Regels:

1. Schrijf de test voor de code. Een nieuwe test moet eerst falen om de juiste reden.
2. Test gedrag uit de spec, geen interne details.
3. Gebruik alleen verzonnen data. Geen echte foto's, geen namen, niets uit `private/`.
4. Elke verwachte tijd heeft een datum en een offset voor Europe/Brussels.
5. Verzin geen wekkertijd. Een shifttype zonder ingestelde wekkertijd geeft geen wekker en een melding.
6. Pas de code in `src/` niet aan. Meld een fout in de code met de falende test als bewijs.

Dek minstens:

- Nachtshift over middernacht, ook over een maand- en jaargrens.
- De nacht van 29 maart 2026 (02:00 tot 03:00 bestaat niet) en van 25 oktober 2026 (02:00 tot 03:00 komt twee keer voor).
- Vrije dag en lege cel: geen kalenderitem, geen wekker.
- Onbekende of twijfelachtige code: de dag wordt "onzeker", zonder kalenderitem en zonder wekker.
- Twee shiften op één dag en shiften die elkaar over twee dagen overlappen.
- Een wekkertijd die niet vroeger valt dan de avondrun.

Draai `npm test` en `npm run typecheck`. Meld welke tests slagen en welke falen, met de uitvoer.
