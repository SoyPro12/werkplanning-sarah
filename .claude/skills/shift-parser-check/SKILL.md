---
name: shift-parser-check
description: Test een nieuwe foto van Sarah's maandrooster tegen de dienst en leg afwijkingen vast als testgeval. Gebruik als Jonas een nieuwe roosterfoto wil controleren.
disable-model-invocation: true
---

# Roosterfoto controleren

Argument: het pad naar de foto, in `private/`. Echte foto's blijven daar en komen nooit in git.

1. Laat de uitgerolde dienst de foto lezen: `POST /rooster` met het beeld in base64 en het gedeelde geheim, zoals in `docs/spec-dienst.md`. Het adres en het geheim staan in `.env`. Lees ze uit de omgeving en zet ze niet in een commando dat in een log belandt. Een cloudsessie bereikt `*.workers.dev` niet: laat Jonas de aanvraag dan op zijn laptop doen en de uitvoer plakken (een `POST /rooster` zoals in `docs/spec-dienst.md`; vraag er ook bij hoeveel seconden het antwoord duurde). Is de dienst niet bereikbaar, lees de foto dan zelf en zeg erbij dat dit niet de lezing van de dienst is.
2. Vraag Jonas de juiste shiften voor die maand (dag en shiftcode), of laat hem de lezing bevestigen. Vul zelf niets in wat je niet zeker leest.
3. Zet verwacht en gevonden naast elkaar in een tabel. Markeer elke afwijking, en tel apart de dagen die de dienst onzeker noemde. Een onzekere dag is geen fout, een verkeerde zekere dag wel.
4. Maak per afwijking een testgeval in `test/` met alleen dag, shiftcode en tijden. Geen namen, geen foto.
5. Draai `npm test` en meld welke tests falen, met de uitvoer. Repareer pas na het ja van Jonas.
6. Noteer cellen die steeds verkeerd gelezen worden in `findings.md` onder "Het formaat van de roosterfoto".
