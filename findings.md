# Bevindingen

Nagetrokken op 12 december 2026. Bij elk punt staat de bron. Wat ik niet kon bevestigen staat apart onderaan.

## Opdrachten (Shortcuts) op de iPhone

- De Klok-acties "Create Alarm", "Toggle Alarm" en "Get All Alarms" bestaan, en werken intussen ook op macOS. Bron: [What's new in Shortcuts (Apple)](https://support.apple.com/en-us/101583).
- Een opdracht kan wekkers die ze zelf maakte op label terugvinden en verwijderen, en elke nacht nieuwe zetten vanuit de kalender. Iemand gebruikt dat patroon sinds 2024 met een tijdsautomatisering op "Run Immediately". Bij de eerste keer vraagt iOS toestemming voor verwijderen ("Delete Always"). Bron: [Loud Calendar via iOS Shortcuts](https://willkrouse.com/Time_Blindness_Loud_Calendar_via_iOS_shortcuts).
- Sinds iOS 26 is er een automatisering "When my alarm is stopped". Bron: [What's new in Shortcuts for iOS 26 (Apple)](https://support.apple.com/en-us/125148).
- iOS 27 bracht drie dingen die ons helpen. Automatiseringen zitten nu in de opdracht zelf en gaan mee als je de opdracht deelt. "Extract Text From Image" kan tabellen en lijsten uit een afbeelding halen. Er zijn opslagacties om gegevens tussen twee runs te bewaren. Bron: [New in iOS 27 (Apple, 26 oktober 2026)](https://support.apple.com/en-us/149045).
- De actie "Use Model" laat een opdracht een AI-model gebruiken (op het toestel, Private Cloud Compute of ChatGPT) en kan foto's als invoer krijgen. Ze werkt alleen op toestellen met Apple Intelligence: iPhone 15 Pro, 15 Pro Max, of iPhone 16 en nieuwer. De cloudmodellen hebben daglimieten. Bron: [Use Apple Intelligence in Shortcuts (Apple)](https://support.apple.com/en-is/guide/shortcuts/tpg3vrvwmclv/ios) en de voetnoot in de iOS 27-pagina hierboven.
- Tijdsautomatiseringen draaien meestal ook op een vergrendelde telefoon, als "Run immediately" aanstaat en de opdracht toegang heeft tot de nodige apps. Er zijn meldingen van opdrachten die 's nachts in slaapfocus mislukken zonder duidelijke oorzaak, en niemand heeft een lijst van acties die vergrendeld niet werken. Dit moeten we zelf testen op Sarah's toestel. Bron: [Automators Talk, juni 2025](https://talk.automators.fm/t/why-do-some-time-triggered-shortcuts-run-on-a-locked-iphone-and-others-fail/18608).
- Een opdracht die buiten de app Opdrachten gemaakt is, moet ondertekend zijn om hem te kunnen importeren. Dat ondertekenen gebeurt normaal op macOS (`shortcuts sign`). Cherri is een taal die naar een opdracht compileert en buiten macOS een ondertekendienst (HubSign) gebruikt. Bron: [Cherri: Signing Shortcuts](https://cherrilang.org/compiler/signing.html).
- Een wekker in de Klok-app heeft een uur en eventueel weekdagen, geen datum. Dat is algemene kennis van de app en de reden voor het ontwerp met één wekker per avond.

## AlarmKit en een eigen app

- AlarmKit plant eenmalige en wekelijks herhalende wekkers en timers. Een AlarmKit-wekker gaat door focus en stille modus heen. De app heeft de sleutel `NSAlarmKitUsageDescription` in `Info.plist` nodig en vraagt de gebruiker om toestemming. Bron: [Scheduling an alarm with AlarmKit (Apple)](https://developer.apple.com/documentation/alarmkit/scheduling-an-alarm-with-alarmkit).
- AlarmKit kwam met iOS 26. Bron: [Wake up to the AlarmKit API, WWDC25](https://developer.apple.com/videos/play/wwdc2025/230/).
- Xcode 27 vraagt macOS Tahoe 26.6 of nieuwer en installeert alleen op Macs met Apple silicon. Bron: [Xcode 27 Release Notes (Apple)](https://developer.apple.com/documentation/xcode-release-notes/xcode-27-release-notes) en [SDK and system requirements (Apple)](https://developer.apple.com/xcode/system-requirements/).
- Xcode 26.0 tot 26.3 draait nog op macOS Sequoia 15.6, Xcode 26.4 en later vraagt Tahoe 26.2. Bron: [macyou.co](https://macyou.co/xcode-system-requirements), een overzichtssite. Na te kijken op Apple's eigen tabel zodra we het Mac-model kennen.
- Gratis ondertekenen met een persoonlijk team: de app verloopt na 7 dagen, hoogstens 3 apps per toestel, alleen eigen toestellen. Met het betaalde programma ($99 per jaar) blijven builds tot een jaar geldig en kan TestFlight. Bron: [Expo: Apple Developer Program explained, 2 november 2026](https://expo.dev/blog/apple-developer-program-explained-free-vs-paid).

## Expo

- Het gratis plan van EAS geeft 15 iOS-builds per maand in een wachtrij met lage prioriteit. Bron: [cadrant.ai over EAS Build 2026](https://cadrant.ai/blog/eas-build), een overzichtssite.
- Zonder Mac kan Expo de app in de cloud bouwen, maar om die build op een echte iPhone te zetten is het betaalde Apple-programma nodig. Bron: de Expo-blog hierboven.
- Expo Go bevat geen eigen native code, dus een AlarmKit-module kan er niet in getest worden. Bron: dezelfde blog.

## AI voor het lezen van de foto

- Voorstel: Claude via de API met de foto als invoer en gestructureerde uitvoer (`output_config.format`). Het standaardmodel is `claude-opus-5-5` aan $4 per miljoen invoertokens en $20 per miljoen uitvoertokens. Bron: de `claude-api` skill, prijstabel van 3 november 2026.
- Schatting, geen meting: één foto plus een antwoord van ongeveer duizend tokens, met wat denkwerk van het model erbij, komt onder de $0,10 per foto. Bij één foto per week is dat minder dan €5 per jaar. We meten het echt in fase 2.
- Bij dit model kan denken niet uitgezet worden en een afgedwongen toolkeuze geeft een fout. Gestructureerde uitvoer is dus de weg voor een vast antwoordformaat. Bron: dezelfde skill.

## Skills

- `npx skills find "apple shortcuts"` gaf op 12 december 2026 geen resultaten. In fase 0 zoeken we breder (Shortcuts, Cherri, EventKit, AlarmKit) en tonen we Jonas de opties.

## Plugins en hooks in een cloudsessie

Nagegaan op 12 december 2026 in een cloudthread van dit project.

- De plugins uit `enabledPlugins` in `.claude/settings.json` laden niet in een cloudsessie. Een marketplace uit `extraKnownMarketplaces` wordt pas toegevoegd na het vertrouwensvenster voor de map, en dat venster verschijnt in een cloudsessie niet. Bron: [plugins laden](https://code.claude.com/docs/en/plugins/loading.md) en [cloudomgevingen](https://code.claude.com/docs/en/cloud-environments.md).
- Een cloudsessie laadt wel de plugins die aan het claude.ai-account hangen ("Synced from claude.ai"). `claude plugin list` toonde bij de start alleen die.
- Skills in `.claude/skills/` van de repo laden wel, ook midden in een lopende sessie. Daarom staan `planning-with-files` en de 26 skills van agent-skills nu daar, overgenomen met `npx skills add ... --copy`. De versies staan in `skills-lock.json`.
- De hooks die de skill planning-with-files meebrengt, worden in een cloudsessie niet geregistreerd. De skill, de sjablonen en de scripts werken wel. `check-complete.sh --validate task_plan.md` meldt "Plan format valid (6 phases)".
- Met `claude plugin marketplace add` en `claude plugin install` zijn de drie plugins in de container te installeren, en `claude plugin list` toont ze dan als ingeschakeld. Een lopende sessie laadt ze niet, en de container verdwijnt na de sessie.
- claude-mem heeft geen skillvorm die het geheugen levert: het werkt met hooks, een achtergrondproces en een lokale databank. In een cloudcontainer is die databank na de sessie weg. Het projectgeheugen neemt die rol over.
- De hooks uit `.claude/settings.json` (blokkade op `.env` en `private/`, tests na een wijziging) draaien niet in een cloudthread. Proef: een testbestand schrijven in `private/` lukte. Het bestand is meteen weer verwijderd. In een lokale sessie in de map van de repo horen ze wel te draaien; dat is hier niet getest.
- Wat alleen Jonas kan: de marketplaces toevoegen op claude.ai (Aanpassen, Plugins, Toevoegen, Marketplace toevoegen) met `OthmanAdi/planning-with-files`, `addyosmani/agent-skills` en `thedotmack/claude-mem`, en daarna een nieuwe sessie starten.

## Niet bevestigd

- Vanaf welke iOS-versie alle acties uit het ontwerp werken. Ik verwacht iOS 17 of nieuwer. We bevestigen het op Sarah's toestel in fase 0.
- Of een verwijderactie voor wekkers in een automatisering zonder bevestiging loopt nadat "Delete Always" één keer is toegestaan. De bron hierboven zegt van wel. Het alternatief is twee vaste wekkers die de opdracht aan- en uitzet.
- Of AlarmKit met een gratis persoonlijk team werkt. Ik vond geen bron die het uitsluit en ook geen die het bevestigt.
- Welke Macs macOS Sequoia halen. Uit het hoofd: ruwweg modellen vanaf 2018, de MacBook Air vanaf 2020. Na te kijken met Jonas' exacte model.
- Of een Xcode 26 op een oudere Mac nog naar een iPhone met iOS 27 kan installeren.
- De gratis limieten van Cloudflare Workers voor dit gebruik. Te bevestigen in fase 2.

## Het formaat van de roosterfoto

Nog onbekend. Vul dit aan na fase 0: tabel of lijst, gedrukt of handgeschreven, codes of uren, waar de datums staan, en welke cellen vaak verkeerd gelezen worden.
