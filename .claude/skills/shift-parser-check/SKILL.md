---
name: shift-parser-check
description: Test een nieuwe foto van Sarah's weekrooster tegen de dienst en leg afwijkingen vast als testgeval. Gebruik als Jonas een nieuwe roosterfoto wil controleren.
disable-model-invocation: true
---

# Roosterfoto controleren

Argument: het pad naar de foto, in `private/`. Echte foto's blijven daar en komen nooit in git.

1. Laat de dienst de foto lezen. Bestaat de dienst nog niet, lees de foto dan zelf en zeg dat erbij.
2. Vraag Jonas de juiste shiften voor die week (dag, shiftcode, begin, einde), of laat hem jouw lezing bevestigen. Vul zelf niets in wat je niet zeker leest.
3. Zet verwacht en gevonden naast elkaar in een tabel. Markeer elke afwijking.
4. Maak per afwijking een testgeval in `test/` met alleen dag, shiftcode en tijden. Geen namen, geen foto.
5. Draai `npm test` en meld welke tests falen, met de uitvoer. Repareer pas na het ja van Jonas.
6. Noteer cellen die steeds verkeerd gelezen worden in `findings.md` onder "Het formaat van de roosterfoto".
