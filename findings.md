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

- `npx skills find "apple shortcuts"` gaf op 12 december 2026 geen resultaten. Dat was een vals negatief: `skills.sh` was geblokkeerd. De zoektocht van 13 december staat onderaan onder "Gevonden skills".

## Plugins en hooks in een cloudsessie

Nagegaan op 12 december 2026 in een cloudthread van dit project.

- De plugins uit `enabledPlugins` in `.claude/settings.json` laden niet in een cloudsessie. Een marketplace uit `extraKnownMarketplaces` wordt pas toegevoegd na het vertrouwensvenster voor de map, en dat venster verschijnt in een cloudsessie niet. Bron: [plugins laden](https://code.claude.com/docs/en/plugins/loading.md) en [cloudomgevingen](https://code.claude.com/docs/en/cloud-environments.md).
- Een cloudsessie laadt wel de plugins die aan het claude.ai-account hangen ("Synced from claude.ai"). `claude plugin list` toonde bij de start alleen die.
- Skills in `.claude/skills/` van de repo laden wel, ook midden in een lopende sessie. Daarom staan `planning-with-files` en de 26 skills van agent-skills nu daar, overgenomen met `npx skills add ... --copy`. De versies staan in `skills-lock.json`.
- De hooks die de skill planning-with-files meebrengt, worden in een cloudsessie niet geregistreerd. De skill, de sjablonen en de scripts werken wel. `check-complete.sh --validate task_plan.md` meldt "Plan format valid (6 phases)".
- Met `claude plugin marketplace add` en `claude plugin install` zijn de drie plugins in de container te installeren, en `claude plugin list` toont ze dan als ingeschakeld. Een lopende sessie laadt ze niet, en de container verdwijnt na de sessie.
- claude-mem heeft geen skillvorm die het geheugen levert: het werkt met hooks, een achtergrondproces en een lokale databank. In een cloudcontainer is die databank na de sessie weg. Het projectgeheugen neemt die rol over.
- De hooks uit `.claude/settings.json` (blokkade op `.env` en `private/`, tests na een wijziging) draaien niet in een cloudthread. Proef: een testbestand schrijven in `private/` lukte. Het bestand is meteen weer verwijderd. In een lokale sessie in de map van de repo horen ze wel te draaien; dat is hier niet getest.
- Later op 12 december 2026 toonde `claude plugin list` ook `planning-with-files@synced` en `agent-skills@synced` van claude.ai, en `cmem-pro@synced`. Jonas heeft ze dus aan zijn account gehangen. De hooks van planning-with-files draaien sindsdien. De server van cmem-pro kreeg geen verbinding: de netwerkinstelling van de omgeving laat zijn adres niet toe.
- Wat alleen Jonas kan: de marketplaces toevoegen op claude.ai (Aanpassen, Plugins, Toevoegen, Marketplace toevoegen) met `OthmanAdi/planning-with-files`, `addyosmani/agent-skills` en `thedotmack/claude-mem`, en daarna een nieuwe sessie starten.

## Niet bevestigd

- Vanaf welke iOS-versie alle acties uit het ontwerp werken. Ik verwacht iOS 17 of nieuwer. We bevestigen het op Sarah's toestel in fase 0.
- Of een verwijderactie voor wekkers in een automatisering zonder bevestiging loopt nadat "Delete Always" één keer is toegestaan. De bron hierboven zegt van wel. Het alternatief is twee vaste wekkers die de opdracht aan- en uitzet.
- Of AlarmKit met een gratis persoonlijk team werkt. Ik vond geen bron die het uitsluit en ook geen die het bevestigt.
- Welke Macs macOS Sequoia halen. Uit het hoofd: ruwweg modellen vanaf 2018, de MacBook Air vanaf 2020. Na te kijken met Jonas' exacte model.
- Of een Xcode 26 op een oudere Mac nog naar een iPhone met iOS 27 kan installeren.
- Of de 10 ms rekentijd van de gratis laag van Cloudflare Workers volstaat voor een beeld van enkele MB. Voor de schermafbeelding van 80 kB verwacht ik geen probleem. Te meten na het uitrollen.
- Of het model van de dienst de tekst van ongeveer 8 pixels hoog op ware grootte juist leest. De lezing van november die Jonas bevestigde, is gemaakt op een vijf keer vergrote uitsnede.
- Of het wachtsignaal van de dienst (zie "De dienst op Cloudflare Workers") op het netwerk van Cloudflare en op een iPhone doorkomt.

## Het formaat van de roosterfoto

Bekeken op 12 december 2026 op één echte foto (het rooster van november 2026). De foto staat niet in de repo.

Wat erop staat:

- Het is een schermafbeelding van een planningsprogramma op de telefoon, doorgestuurd via WhatsApp: 945 bij 2048 pixels. Het rooster zelf beslaat daarvan ongeveer 845 bij 220 pixels. Een cel is ongeveer 25 pixels breed en de tekst ongeveer 8 pixels hoog.
- Eén beeld toont een hele maand, geen week: dag 1 tot 30, met één rij per medewerker. Er staan acht rijen op, dus ook de namen van zeven collega's.
- De kop geeft de maand en het jaar met het weeknummer ("November 2026 - W45") en daaronder de dagnummers. De datum van elke cel volgt dus uit de foto.
- Een kolom "WT" geeft de weekuren. Bij Sarah staat 38:00.
- Een cel bevat een code op een gekleurde achtergrond. Weekends hebben een rode rand.

Codes in Sarah's rij:

| Code | Kleur | Betekenis | Zekerheid |
|---|---|---|---|
| V074 | roze | vroege shift, 07:00 tot 15:00 | bevestigd door Jonas op 13 december 2026 |
| D132 | blauw | late shift, 13:00 tot 21:00 | bevestigd door Jonas op 13 december 2026 |
| F | geel | vrije dag | bevestigd door Jonas: Sarah krijgt hem omdat ze op een feestdag werkte |
| FR | geel | vrije dag | bevestigd door Jonas, zelfde reden |
| - | wit, rode rand | weekend zonder shift | afgeleid |
| leeg | wit | dag zonder shift | afgeleid |

Bij collega's staan ook V072, D144, V, ELFC, (/) en 801. Die staan niet in de config. Volgens Jonas krijgt Sarah nooit V072 of D144. Staat er toch zo'n code in haar rij, dan geeft de kern `onbekende_code` en plant hij niets.

Jonas bevestigde op 13 december 2026 ook dat de lezing van november klopt die Claude in de thread gaf. Die lezing gebeurde op een vijf keer vergroot beeld, door het model van deze sessie. Ze zegt nog niets over het model en de prompt van de dienst.

Waarom een lege cel en een streepje "vrij" zijn: in de weken 45 tot 48 heeft Sarah 19 shiften en één FR, samen 20 dagen. Vier weken van 38:00 is 152 uur, en dat is 20 dagen van 7 uur 36. De lege cellen en de streepjes tellen dus niet mee als gewerkte dag. Het blijft een afleiding uit één maand. Jonas liet de keuze aan Claude. De config heeft `legeCel: "vrij"` sinds de echte codes erin staan.

Wat dit betekent voor het ontwerp:

- De opdracht leest een maand in, geen week. De kern aanvaardt periodes tot 31 dagen.
- De tekst is klein. Na vijf keer vergroten was Sarah's rij goed te lezen, op ware grootte is de marge dun. Een schermafbeelding die niet via WhatsApp verkleind is, of een waarop Sarah eerst inzoomt, leest zekerder. Te meten in fase 2.
- De kleur is een tweede signaal: V074 is roze, D132 blauw. In fase 2 kan het model code en kleur apart teruggeven en kan de dienst een dag onzeker maken als die twee elkaar tegenspreken.
- De dienst moet weten welke rij van Sarah is. Haar naam op het rooster komt uit een geheim of uit de opdracht, niet uit git.
- Alleen Sarah's rij bijsnijden is op zo'n klein beeld onhandig. Versturen we het hele beeld, dan gaan de namen van collega's mee naar de dienst en naar de API van Anthropic. Dat is een keuze voor Jonas in fase 2.

## Waar de dienst kan draaien

Nagekeken op 13 december 2026 in de documentatie van de drie diensten waar Jonas al een koppeling mee heeft. De dienst krijgt ongeveer één aanvraag per maand en wacht dan tien tot zestig seconden op het antwoord van Claude.

| | Cloudflare Workers | Vercel Functions | Supabase Edge Functions |
|---|---|---|---|
| Gratis laag | 100.000 aanvragen per dag | Hobby-plan | 2 projecten |
| Wachten op Claude | geen limiet op de duur zolang de telefoon verbonden blijft | tot 300 seconden | tot 150 seconden |
| Rekentijd | 10 ms CPU per aanvraag, wachten telt niet mee | geen krappe limiet | geen krappe limiet |
| Blijft hij wakker | ja | ja | nee: een gratis project pauzeert na een week zonder activiteit |

Bronnen: [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [Vercel Functions limits](https://vercel.com/docs/functions/limitations), [Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

Wat dit betekent:

- Supabase valt af. Sarah leest één keer per maand een rooster in, dus het project zou gepauzeerd zijn op het moment dat ze het nodig heeft.
- Cloudflare Workers blijft het voorstel. Het enige risico is de 10 ms rekentijd: de dienst mag het beeld niet zelf omzetten of verkleinen. De opdracht stuurt het beeld daarom al als base64-tekst, en de dienst geeft die tekst door. Te meten bij het uitrollen.
- Vercel is de uitwijk als die 10 ms te krap blijkt.

Uitrollen kan niet vanuit de cloudsessie: `api.cloudflare.com` staat niet bij de toegelaten hosts. Een GitHub Action met een Cloudflare-token als geheim van de repo kan het wel, en dan staat de uitrol ook vast in de repo.

## Gevonden skills

Gezocht op skills.sh op 13 december 2026. Jonas zei op 13 december ja op `wrangler` en `cherri`, en trok Cherri drie minuten later weer in. `wrangler` staat in `.claude/skills/wrangler/` (bron `cloudflare/skills`, nagelezen voor de installatie). Cherri is verwijderd voor er iets van gecommit was. De andere twee zijn niet geïnstalleerd.

| Skill | Bron | Installaties | Sterren | Waarvoor |
|---|---|---|---|---|
| cherri | electrikmilk/cherri-skill | 2 | 3 | Opdrachten schrijven als tekst in Cherri en ze compileren. Van de maker van Cherri, eerst gezien op 25 september 2026. |
| Apple Shortcuts Integration | claude-office-skills/skills | 5.058 | 615 | Opdrachten maken en starten, algemeen. |
| wrangler | cloudflare/skills | 175.924 | niet opgehaald | De CLI waarmee een Worker uitgerold wordt. Van Cloudflare zelf. |
| workers-best-practices | cloudflare/skills | 173.248 | niet opgehaald | Regels voor code in een Worker. Van Cloudflare zelf. |

De skill `claude-api` van Anthropic (89.599 installaties) zit al in de sessie.

De eerdere zoektocht van 12 december gaf "niets gevonden" omdat `skills.sh` geblokkeerd was door de netwerkinstelling van de cloudomgeving. `npx skills find` meldt dat niet als fout. Jonas liet de host toe op 13 december. Het commando zelf geeft nog altijd niets, de zoekopdracht via `https://skills.sh/api/search?q=...` werkt wel.

## De dienst op Cloudflare Workers

Nagegaan op 13 december 2026.

- De rate limiting-binding van Workers is algemeen beschikbaar. Ze telt per locatie van Cloudflare en is bij benadering: een rem tegen misbruik, geen exacte teller. De periode is 10 of 60 seconden. Bron: [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).
- Cloudflare raadt voor nieuwe projecten zijn nieuwe `cf`-CLI aan. Die is nog een voorlopige versie: commando's, configuratie en uitvoer kunnen wijzigen voor de stabiele versie. Daarom gebruikt dit project Wrangler 4 met `wrangler.jsonc`. Overstappen kan later met `cf migrate`.
- Gebruikers melden dat de actie "Haal inhoud van URL op" in Opdrachten een aanvraag na 60 seconden afbreekt. Dat staat in de titel van een draad op Reddit; de pagina zelf kon ik niet lezen en ik heb het niet gemeten. Twee lezingen met `claude-opus-5-5` op effort high kunnen langer duren. De dienst antwoordt daarom meteen en stuurt om de tien seconden een spatie.
- Dat wachtsignaal bleef eerst hangen. Met `Accept-Encoding: gzip` pakte de lokale Workers-runtime het antwoord in en kwamen de spaties pas op het einde aan, ook met `cache-control: no-transform` en `encodeBody: "manual"`. Met `content-encoding: identity` erbij komen ze door: gemeten na 10,0 en 20,0 seconden, het antwoord na 25,0 seconden. Gemeten met `wrangler dev`, niet op het netwerk van Cloudflare.
- De kern rekent in de Workers-runtime hetzelfde als in Node. Proef met `wrangler dev`: 27 maart 2027 krijgt `+01:00`, 28 en 29 maart `+02:00`, met de wekkers op 05:10 en 09:00.
- `wrangler deploy --dry-run` bouwt de Worker: 1332 KiB, 226 KiB na gzip. Het grootste deel is de SDK van Anthropic.
- De sessie bereikt `api.anthropic.com`: een aanvraag zonder sleutel krijgt 401 in 0,06 seconden. Een leesproef vanuit een cloudsessie kan dus als er een API-sleutel is. Die kan alleen als omgevingsvariabele in de cloudomgeving, waar elke sessie en elk commando in die omgeving hem kan lezen.
- `api.cloudflare.com` is vanuit de sessie geblokkeerd, net als de telemetrie van Wrangler. Die telemetrie staat uit in `wrangler.jsonc` (`send_metrics: false`).
- De roosterfoto van november is een JPEG van 945 bij 2048 pixels en 80 kB. Het rooster zelf beslaat ongeveer 845 bij 220 pixels. Het beeld blijft onder de grens waarboven de API het verkleint (2576 pixels aan de lange zijde).

## Automations na de komst van de dienst

De automation-recommender van claude-code-setup opnieuw gedraaid op 13 december 2026, nu de dienst erbij is.

Gedaan:

- De hook `protect-files.mjs` blokkeert nu ook `.dev.vars`, het bestand waarin Wrangler lokale geheimen verwacht.
- De hook `run-tests.mjs` koos bestanden op een woord in het pad (rooster, planning, wekker). Dat werkte alleen omdat de map van de repo "werkplanning" heet. Hij draait nu na elke wijziging in `src/`, `test/` of `config/`.
- `/shift-parser-check` sprak nog van een weekrooster en van een dienst die niet bestond. De skill stuurt de foto nu naar de uitgerolde dienst.
- Een workflow die bij elke pull request de typecontrole, de tests en de bouw van de Worker draait.

Voorstel, niet gedaan omdat het een ja van Jonas vraagt:

- De nieuwe MCP-server van Cloudflare (`https://mcp.cloudflare.com/mcp`). De koppeling "Cloudflare Developer Platform" die nu aan het account hangt, noemt zichzelf verouderd en verwijst daarheen. Nuttig na de uitrol, om de Worker te bekijken zonder het dashboard.

Niet nodig: een extra subagent voor beveiliging. De `security-auditor` van agent-skills en de `privacy-reviewer` dekken de dienst.

## Leesproef met de dienst (14 december 2026)

Jonas stuurde de foto van november vanaf zijn laptop naar de uitgerolde dienst. De uitvoer is naast de lezing gelegd die hij op 13 december bevestigde. De dagen zelf staan hier niet: de repo is publiek.

| | Aantal dagen |
|---|---|
| Juiste code | 30 van 30 |
| Foute code | 0 |
| Zeker (vrij met F of streepje) | 3 |
| Onzeker, het model twijfelde (`twijfel_bij_lezen`) | 26 |
| Onzeker, de lezingen verschilden (`lezing_spreekt_zich_tegen`) | 1: de ene keer een lege cel, de andere keer een streepje |
| Kleur in tegenspraak met de code | 0 |

- Het model leest de tekst van ongeveer 8 pixels hoog op ware grootte juist. Het beeld hoeft niet vergroot te worden.
- Het model zet `zeker` op false bij bijna elke cel, ook waar beide lezingen dezelfde code zien en de kleur klopt. Zo moet Sarah elke maand bijna elke dag nakijken.
- Jonas koos op 14 december: een dag is zeker als beide lezingen dezelfde code zien en elke lezing zeker is of door de kleur gesteund wordt. Een fout naar een andere bekende code valt op door de kleur (V074 roze, D132 blauw). Een onbekende code zoals V072 blijft altijd onzeker. Met die regel en met lege cel gelijk aan streepje was november volledig zeker geweest.
- Tweede proef op 14 december, na de nieuwe uitrol (`main` op 2126cfe): alle 30 codes juist, 29 dagen zeker. Alleen de FR-dag bleef onzeker, met een kleurconflict: één lezing zag de cel wit in plaats van geel. In de eerste proef zag het model daar geen kleurconflict. De kleur van die cel wordt dus niet altijd hetzelfde gelezen. Een fout volgde er niet uit: de dag werd onzeker en kreeg geen voorstel.
- Duur: 18 seconden voor twee lezingen samen, gemeten op Jonas' laptop. Dat is ruim onder de zestig seconden waarna Opdrachten volgens gebruikers afbreekt.
- Niet gemeten: de kosten. De Usage-pagina van de Console toonde kort na de proef nog 0. Een schatting: het beeld kost ongeveer 2 600 invoertokens per lezing, het denken en het antwoord samen enkele duizenden uitvoertokens. Twee lezingen komen zo op enkele tientallen eurocent per foto. De echte kosten staan in de Anthropic Console onder Usage.

