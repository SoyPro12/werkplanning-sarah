---
name: shift-parser-check
description: Test een nieuwe foto van Sarah's weekplanning tegen de shift-parser en leg afwijkingen vast als testgeval. Gebruik als Jonas een nieuwe planningsfoto wil controleren.
disable-model-invocation: true
---

# Planningsfoto controleren

Argument: pad naar de foto (meestal in `private/`). Echte foto's blijven in `private/` en gaan nooit in git.

1. Lees de foto met de parser van het project. Bestaat die nog niet, lees de foto dan zelf en zeg dat er nog geen parser is.
2. Vraag Jonas om de juiste shiften voor die week (dag, begin, einde, shiftcode), of laat hem jouw lezing bevestigen.
3. Zet verwacht en gevonden naast elkaar in een tabel. Markeer elke afwijking.
4. Maak per afwijking een testgeval in de testmap met **geanonimiseerde** data: alleen dag, tijden en shiftcode, geen namen, geen foto.
5. Draai de tests en meld welke falen. Repareer de parser pas na Jonas' ok.
6. Noteer terugkerende fouten (bijvoorbeeld een cel die steeds verkeerd gelezen wordt) in `findings.md` van planning-with-files.
