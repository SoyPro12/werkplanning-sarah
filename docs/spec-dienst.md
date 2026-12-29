# Spec: de dienst, V1

De dienst neemt een schermafbeelding van het rooster aan, laat Claude Sarah's rij lezen en geeft de maand terug als plan van de kern. Het antwoordformaat van het model staat in [spec-lezing.md](spec-lezing.md), de regels voor tijden en wekkers in [spec.md](spec.md).

Jonas koos op 13 december 2026: de hele schermafbeelding gaat naar de dienst, en de dienst draait op Cloudflare Workers.

## Aannames

1. De opdracht op de iPhone stuurt het beeld als base64-tekst in JSON. De dienst zet het beeld niet om en verkleint het niet: een gratis Worker krijgt 10 ms rekentijd per aanvraag.
2. Het beeld is een PNG of een JPEG. Een foto in HEIC zet de opdracht eerst om.
3. Claude antwoordt in tien tot zestig seconden, soms trager. De actie "Haal inhoud van URL op" in Opdrachten breekt volgens een melding van gebruikers af na zestig seconden. Of een antwoord dat traag binnendruppelt die klok terugzet, is niet gemeten. Dat hoort bij de proef op de iPhone. Gemeten op 14 december 2026 vanaf Jonas' laptop: twee lezingen samen duurden 18 seconden.
4. Het model is `claude-opus-5-5` met inspanning `high`. Weigert het model, dan neemt de API zelf een ander model (`fallbacks: "default"`). Elke lezing gaat door dezelfde controles, welk model ze ook gaf.
5. Op de foto van november is de tekst ongeveer 8 pixels hoog. De leesproef van 14 december 2026 las alle 30 dagen juist op ware grootte, maar het model meldde bij bijna elke cel twijfel. Daarom telt de kleur mee bij het samenvoegen (zie hieronder). Het beeld wordt niet vergroot.

## Het verzoek

```
POST /rooster
Authorization: Bearer <DIENST_GEHEIM>
Content-Type: application/json

{ "beeld": "<base64 van een PNG of JPEG>" }
```

De dienst herkent het type aan het begin van de base64-tekst en vertrouwt geen type dat de afzender opgeeft. Regeleinden, spaties en tabs in de base64-tekst haalt hij weg.

## Controles voor het lezen

In deze volgorde. De eerste die faalt, bepaalt het antwoord. Elk antwoord is JSON van de vorm `{ "ok": false, "fout": "<code>", "uitleg": "<zin>" }`.

| Controle | Status | Code |
|---|---|---|
| Een ander pad dan `/rooster` | 404 | `onbekend_adres` |
| Een andere methode dan POST | 405 | `verkeerde_methode` |
| Een instelling ontbreekt, of `DIENST_GEHEIM` is korter dan 32 tekens | 500 | `niet_ingesteld` |
| Geen of een verkeerd geheim | 401 | `geen_toegang` |
| Meer aanvragen dan de limiet | 429 | `te_veel` |
| Geen `Content-Length` | 411 | `lengte_ontbreekt` |
| Het verzoek is groter dan 5.250.000 bytes | 413 | `te_groot` |
| Geen JSON, geen object, of `beeld` is geen tekst | 400 | `ongeldig_verzoek` |
| `beeld` is zonder witruimte langer dan 5.000.000 tekens | 413 | `te_groot` |
| `beeld` begint niet als een PNG of een JPEG | 415 | `beeldtype` |

Het geheim vergelijkt de dienst zonder dat de duur iets over het geheim verraadt: hij vergelijkt de SHA-256 van beide waarden, byte per byte, zonder vroeg te stoppen. Witruimte rond het geheim telt niet mee, aan geen van beide kanten: een regeleinde dat bij het instellen is meegekomen, sluit Sarah niet buiten.

De limiet is vijf aanvragen per minuut, via de rate limiting-binding van Workers. Ze dient om de kosten te begrenzen als het geheim uitlekt. De echte grens op de kosten is de uitgavenlimiet in de Anthropic-console.

De grenzen volgen uit de API: een beeld mag daar hoogstens 5 MB zijn. Vijf miljoen tekens base64 blijft daaronder, of die 5 MB nu voor de tekst of voor het beeld zelf geldt. De 250.000 bytes extra zijn ruimte voor de JSON eromheen en voor regeleinden.

## Het lezen

1. De dienst stuurt hetzelfde beeld twee keer naar Claude, tegelijk, met `LEZING_SCHEMA` als gestructureerde uitvoer.
2. Per antwoord kijkt hij eerst naar `stop_reason`. `refusal` geeft `model_geweigerd`, `max_tokens` geeft `model_afgekapt`. Een antwoord zonder tekst of met tekst die geen JSON is, geeft `model_antwoord`.
3. Lukt een van de twee aanroepen niet, dan plant de dienst niets. Bij een status in de 400 wil de API dit verzoek niet en helpt opnieuw proberen niet: `model_verzoek`. De uitleg wijst bij 401 en 403 naar de sleutel, en anders naar een te groot of beschadigd beeld. Bij 408, 409, 429, een status vanaf 500 of geen status is het `model_onbereikbaar`: later opnieuw proberen.
4. Geven beide lezingen geen bruikbaar antwoord, dan gaat een mislukte aanroep voor op een weigering of een afgekapt antwoord, in welke lezing ze ook zat. Anders telt de fout van de eerste lezing.
5. Elk antwoord gaat door `lezingNaarInvoer`. Falen beide met dezelfde code, dan is dat de fout. Faalt er maar één, of falen ze met een verschillende code, dan is de fout `lezingen_verschillen`.
6. De twee lezingen worden samengevoegd (zie hieronder) en gaan door `planRooster`.

### Twee lezingen samenvoegen

`voegLezingenSamen(a, b, config)` neemt twee keer de uitvoer van `lezingNaarInvoer` en geeft één `RoosterInvoer`.

1. Verschilt de periode, dan gooit hij een `LeesFout` met de code `lezingen_verschillen`. De twee lezingen zagen een andere maand.
2. Heeft een datum in beide lezingen precies één cel en dezelfde code (hoofdletters en witruimte tellen niet), dan blijft die cel. Ze is zeker als elke lezing zeker was of door de kleur gesteund werd (`kleurKlopt`, zie `docs/spec-lezing.md`). Twee lezingen en de kleur zijn dan drie signalen. Jonas koos die regel op 14 december 2026, na de leesproef van november. Een `conflict` uit een van de twee blijft staan. Het veld `kleurKlopt` gaat niet mee naar de kern.
   Een lege cel en een streepje tellen als dezelfde code als de config ze allebei vrij maakt (`legeCel` is `vrij` en de code `-` is een vrije code). De cel van de eerste lezing blijft staan.
3. Heeft een datum in beide lezingen precies één cel maar een andere code, dan krijgt de dag een `conflict` dat beide lezingen noemt. De kern maakt hem onzeker zonder voorstel.
4. In elk ander geval (de dag ontbreekt in één lezing, of komt in een lezing twee keer voor) blijven de cellen van de eerste lezing staan, of die van de tweede als de eerste er geen heeft, elk met een `conflict`.
5. Samenvoegen maakt een dag alleen zekerder via regel 2: dezelfde code in beide lezingen, en een kleur die de twijfel steunt.

Een verkeerde rij of een verschoven kolom geeft zelden twee keer exact dezelfde fout. Dat is de reden voor de tweede lezing. Twee lezingen die dezelfde fout maken, ziet deze controle niet.

## Het antwoord na het lezen

Zodra de controles voor het lezen geslaagd zijn, antwoordt de dienst met status 200 en begint hij te wachten op Claude. Hij stuurt meteen één spatie en daarna om de tien seconden een, zodat de verbinding niet stil ligt. Daarna volgt één JSON-object. Spaties voor JSON zijn geldig JSON.

De dienst wacht hoogstens vijf minuten. Daarna sluit hij af met `model_onbereikbaar`. De client van de API wacht zelf drie minuten per poging en probeert één keer opnieuw. Haakt de telefoon af, dan schrijft de dienst niets meer.

Breekt de Worker halverwege af, dan krijgt de opdracht alleen spaties. De opdracht eist daarom dat `ok` waar is en behandelt al het andere als een fout.

Het antwoord gaat onverpakt de deur uit: `content-encoding: identity`, `cache-control: no-store, no-transform` en `encodeBody: "manual"`. Met gzip houdt de lokale Workers-runtime de spaties vast tot het einde, en dan ligt de verbinding toch stil. Gemeten op 13 december 2026 met `wrangler dev`: met deze kopregels komen de spaties na 10 en 20 seconden aan. Op het netwerk van Cloudflare zelf en op een iPhone is dat nog niet gemeten. `identity` hoort volgens RFC 9110 eigenlijk niet in `Content-Encoding`. Weigert de iPhone het antwoord daarom, dan is de uitweg het type `application/octet-stream`, dat in dezelfde proef ook niet ingepakt werd.

Gelukt:

```json
{ "ok": true, "periode": { "van": "2027-02-01", "tot": "2027-02-28" }, "plan": { }, "kalender": { } }
```

`plan` is het `RoosterPlan` van de kern: per dag een shift met begin, einde en wekker, een vrije dag, of een onzekere dag met de redenen. `kalender` is dezelfde maand voor de opdracht, zie "Het antwoord voor de opdracht" hieronder.

Mislukt:

```json
{ "ok": false, "fout": "rij_niet_gevonden", "uitleg": "De rij van Sarah staat niet op de foto." }
```

De code is een code van `LeesFout`, of `lezingen_verschillen`, `model_geweigerd`, `model_afgekapt`, `model_antwoord`, `model_onbereikbaar`, `model_verzoek` of `interne_fout`. De status blijft 200: die is al verstuurd. De opdracht kijkt dus altijd naar `ok`.

## Het antwoord voor de opdracht

Toegevoegd op 14 december 2026, voor fase 3. Naast `plan` geeft een gelukt antwoord een veld `kalender`: dezelfde maand in een vorm die de opdracht "Rooster inlezen" zonder rekenwerk in de agenda zet. De opdracht leest alleen dit veld. `naarKalender` in `src/dienst/kalender.ts` maakt het, zonder netwerk. De bouwhandleiding staat in [opdracht-rooster-inlezen.md](opdracht-rooster-inlezen.md).

| Veld | Wat |
|---|---|
| `agenda` | De agenda uit de config: `Werk` |
| `markering` | `Gezet door Rooster inlezen`. Staat in de notitie van elk item |
| `wisVanaf`, `wisTot` | Middernacht van de eerste dag van de periode en van de dag na de laatste, met offset. De opdracht wist de items met de markering die in dit tijdvak beginnen |
| `items` | Een item per shift die zeker is: `datum`, `titel` (de naam van het shifttype), `begin`, `einde`, `wekker` (tijdstip met offset, of `""`) en `notitie` |
| `nakijken` | Een vraag per onzekere dag in de periode: `datum`, `vraag`, `uitleg` en `keuzes` |
| `samenvatting` | Een zin voor Sarah, zoals "Februari 2027: 16 shiften en 12 vrije dagen. Alles is zeker gelezen." |

Regels:

1. Een vrije dag krijgt geen item. Een onzekere dag krijgt ook geen item, alleen een vraag (harde regel 1).
2. De notitie van een shift heeft drie regels: `Wekker: HH:MM op JJJJ-MM-DD`, `Code: <code>` en de markering. Zonder wekkertijd wordt de eerste regel `Geen wekker op JJJJ-MM-DD: <uitleg>`. De automatisering "Wekker voor morgen" leest de eerste regel met `WEKKER_PATROON`. De kloktijd staat er altijd met de datum bij (harde regel 5).
3. `keuzes` is een woordenlijst van label naar keuze. De keuze is `{ "soort": "shift", "item": ... }`, `{ "soort": "vrij" }` of `{ "soort": "overslaan" }`. Wat zo gelezen is (het voorstel van de kern), staat bovenaan met "Zoals gelezen: " ervoor. Daarna elke shiftcode uit de config en één keuze "Vrije dag", en als laatste `Sla deze dag over, ik zet hem zelf`.
4. Een keuze komt er alleen als de kern ze goedkeurt: de dienst plant de dag met die code als bevestigd, samen met de dag ervoor en de dag erna, en neemt de keuze alleen op als de dag dan een shift of een vrije dag is. Een keuze die met een buur botst (overlap, wekker voor het einde van de vorige shift) of een tijd die door het verzetten van de klok niet of twee keer bestaat, valt zo weg. Een shift duurt korter dan een etmaal, dus verder dan één dag reikt een botsing niet.
5. Een dag met een conflict tussen de twee lezingen of met een onbekende code heeft geen voorstel. Sarah kiest dan zelf uit alle codes.
6. Een gelezen dag buiten de periode of met een ongeldige datum krijgt geen item en geen vraag. De samenvatting meldt hem.

Rekentijd: gemeten op 14 december 2026 in Node, niet in een Worker. Een maand zonder twijfel kost 1,2 ms, met één onzekere dag 1,5 ms. Een maand van 31 onzekere dagen kost 13 ms, boven de 10 ms van een gratis Worker. Dat komt alleen voor als het model aan elke cel twijfelt en de kleuren nergens kloppen.

## De vraag aan het model

De systeemtekst beschrijft het rooster: een maand per beeld, een rij per medewerker, de kop met maand, jaar en dagnummers, een code op een gekleurde achtergrond, weekends met een rode rand. Ze zegt waarom twijfel melden beter is dan gokken: een verkeerde lezing wordt een verkeerde wekker. De naam van de rij staat in het bericht van de gebruiker, naast het beeld.

De tekst noemt de codes uit de config niet. Een model dat weet welke codes het mag verwachten, leest ze er sneller in.

## Instellingen en geheimen

| Naam | Wat | Waar |
|---|---|---|
| `ANTHROPIC_API_KEY` | De sleutel van de Anthropic API | geheim van de Worker |
| `DIENST_GEHEIM` | Het gedeelde geheim tussen opdracht en dienst, minstens 32 tekens | geheim van de Worker |
| `RIJ_NAAM` | Sarah's naam zoals ze op het rooster staat | geheim van de Worker |
| `LIMIET` | De rate limiting-binding | `wrangler.jsonc` |

Geen van de drie geheimen staat in git. `RIJ_NAAM` is geen wachtwoord maar wel een naam, en namen horen niet in de repo.

## Privacy

- De dienst zelf bewaart niets. Het beeld en de lezing bestaan bij Cloudflare alleen tijdens de aanvraag.
- De dienst logt niets. De logboeken van de Worker staan uit (`observability.enabled: false`), en de code schrijft geen beeld, geen naam en geen antwoord van het model naar een log.
- Een foutmelding bevat nooit tekst uit het antwoord van het model en nooit de naam van de rij. Uitzondering: de codes uit Sarah's eigen rij, hoogstens 12 tekens, in het plan en in de uitleg van een onzekere dag.
- Het hele beeld gaat naar de API van Anthropic, met de namen van collega's erop. Jonas koos dat op 13 december 2026. Bij elke aanvraag gaat ook Sarah's naam mee, want het model moet weten welke rij het leest.
- Anthropic verwijdert invoer en uitvoer van de API binnen 30 dagen, met uitzonderingen: een aanvraag die als misbruik gemarkeerd wordt, kan tot 2 jaar bewaard blijven. Bron, gelezen op 13 december 2026: [How long do you store my organization's data?](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data). Dat is langer dan "alleen tijdens de aanvraag", en het hoort in de handleiding voor Sarah (fase 5).
- De foto gaat naar twee partijen: Cloudflare, waar de dienst draait, en Anthropic. GitHub krijgt de foto nooit, maar bewaart wel de geheimen voor de uitrol, dus ook Sarah's naam en de sleutels.
- De repo is publiek. Alles wat in git staat, is voor iedereen leesbaar. Daarom staan er geen namen, geen foto's en geen geheimen in.

## Indeling

```
src/lezing/vergelijk.ts   voegLezingenSamen
src/dienst/aanvraag.ts    het model, de systeemtekst, bouwAanvraag, clientOpties
src/dienst/antwoord.ts    leesAntwoord, ModelFout
src/dienst/dienst.ts      leesRooster: twee lezingen, samenvoegen, plannen
src/dienst/kalender.ts    naarKalender: het plan in de vorm voor de opdracht
src/dienst/http.ts        behandelVerzoek: de controles en het antwoord
src/dienst/worker.ts      de ingang voor Cloudflare Workers
wrangler.jsonc            de instellingen van de Worker
```

Alleen `worker.ts` praat met het netwerk. De rest krijgt de aanroep naar het model als functie mee en is zo te testen zonder netwerk.

## Uitrollen

`.github/workflows/uitrollen.yml` rolt de Worker uit met `cloudflare/wrangler-action`. De workflow start alleen met de hand ("Run workflow") en alleen vanaf `main`, draait eerst de typecontrole en de tests, en zet daarna de drie geheimen op de Worker. Een merge rolt niets uit. De drie actions zijn vastgezet op een commit, omdat deze job de geheimen krijgt.

Voor de eerste uitrol, in deze volgorde:

1. Een uitgavenlimiet bij Anthropic. Maak in de Claude Console een aparte workspace met een laag maandplafond en maak de API-sleutel in die workspace. De limiet op het aantal aanvragen in de dienst is een rem en geen plafond: ze telt per locatie van Cloudflare en bij benadering. Lekt het gedeelde geheim, dan is het maandplafond de grens.
2. De omgeving `productie` in de repo (Settings, Environments): alleen de branch `main` toelaten en Jonas als verplichte reviewer. Zonder die omgeving kan elke branch met schrijfrechten de workflow aanpassen en starten.
3. De vijf geheimen als geheim van die omgeving, niet van de repo.

| Geheim van de omgeving `productie` | Wat |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Een token van Cloudflare met het sjabloon "Edit Cloudflare Workers" |
| `CLOUDFLARE_ACCOUNT_ID` | Het account-ID van Cloudflare |
| `ANTHROPIC_API_KEY` | De sleutel van de Anthropic API |
| `DIENST_GEHEIM` | Het gedeelde geheim, minstens 32 tekens |
| `RIJ_NAAM` | Sarah's naam zoals ze op het rooster staat |

`.github/workflows/tests.yml` draait bij elke pull request de typecontrole, de tests en `npm run bouw` (`wrangler deploy --dry-run`). Die bouwt de Worker en rolt niets uit.

De client van de API probeert een mislukte aanroep één keer opnieuw: een korte storing bij Anthropic hoeft Sarah geen foutmelding te geven. Hij logt niets (`logLevel: "off"`). Beide staan in `clientOpties`.

De uitrol is op 13 december 2026 nog niet gedraaid. Bij de eerste run na te kijken in het log van de workflow: welke versie van Wrangler de action gebruikt (de repo vraagt 4.173.1), of de regel `env.LIMIET` bij de bindingen staat, en of de drie geheimen gezet zijn. Ontbreekt `LIMIET`, dan antwoordt de dienst `niet_ingesteld` en leest hij niets.

Sinds 14 december 2026 draait de uitrol met `quiet: "true"`. De repo is publiek, dus de logs van GitHub Actions zijn dat ook, en Wrangler schreef het adres van de Worker in zijn uitvoer. Het log toont nu alleen nog de versie van Wrangler en of de stap slaagde. De bindingen staan in de uitvoer van `npm run bouw` in `tests.yml`. Of de uitrol gelukt is, zie je in het dashboard van Cloudflare. De runs van voor die datum tonen het adres nog: Jonas verwijdert ze onder Actions.

## Tests

Test-driven. De tests gebruiken verzonnen lezingen en een nagemaakte aanroep naar het model. Geen test roept de echte API aan: een test die geld kost en van het netwerk afhangt, hoort niet in `npm test`. De sessie heeft ook geen API-sleutel.

## Klaar als

- Elke regel hierboven heeft minstens één test.
- Twee gelijke lezingen van een verzonnen maand met de echte codes geven een volledig plan.
- Eén cel die in de twee lezingen verschilt, geeft voor die dag een onzekere dag zonder voorstel.
- Een aanvraag zonder geheim krijgt 401 en bereikt het model niet.
- `npm test` en `npm run typecheck` slagen, en `wrangler deploy --dry-run` bouwt de Worker.

## Buiten V1

- De kosten per foto. De Usage-pagina van de Console toonde kort na de leesproef nog niets.
- Het beeld vergroten voor het naar het model gaat. Volgens de leesproef van 14 december 2026 is dat niet nodig. Komt het toch terug: de opdracht snijdt het bovenste deel uit en vergroot het, of de dienst doet het met de Images-binding van Cloudflare.
- De rekentijd van de Worker meten. Een schermafbeelding van 80 kB is geen probleem. Bij een beeld van enkele MB kan het ontleden van de JSON de 10 ms overschrijden.
- Een tweede aanvraag om een dag die Sarah verbeterd heeft opnieuw te laten plannen. Niet nodig: de keuzes in `kalender.nakijken` zijn al door de kern gepland.
