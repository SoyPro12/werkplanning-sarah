# Spec: de kern, V1

De kern zet een uitgelezen rooster om in een plan: per dag een shift met begin, einde en wekker, een vrije dag, of een onzekere dag met de reden. De dienst (fase 2) geeft hem de uitlezing van de foto, de opdracht op de iPhone (fase 3) maakt van het plan kalenderitems.

Een fout hier betekent dat Sarah te laat komt. De kern gokt daarom nooit: wat hij niet zeker weet, geeft hij terug als "onzeker".

## Aannames

1. Eén foto toont een maand: per dag één cel in Sarah's rij. De kop van het rooster geeft de maand, het jaar en de dagnummers, dus de dienst kent de periode voor hij de kern aanroept.
2. Een cel bevat één shiftcode (bijvoorbeeld "V074"), een streepje, of niets.
3. Sarah werkt hoogstens één shift per dag.
4. `config/rooster.json` bevat de echte codes uit Sarah's rij met de uren die Jonas op 13 december 2026 gaf. De verzonnen codes V, L, N, D en X bestaan alleen nog in `test/kern/demo.ts`.

## Techniek

- TypeScript 7, Node 22, ESM. Geen afhankelijkheden tijdens het draaien.
- Tijdzones via `Intl.DateTimeFormat` van het platform, zodat dezelfde code in Node en in een Worker loopt.
- Tests met Vitest 5.

## Commando's

- `npm test`: alle tests, één keer.
- `npm run typecheck`: `tsc --noEmit`.

## Indeling

```
config/rooster.json   shiftcodes, uren, kleuren, wekkertijden, uur van de avondrun
src/kern/tijd.ts      lokale datum en tijd naar een tijdstip met offset
src/kern/kleur.ts     de kleuren waarin een cel benoemd wordt
src/kern/config.ts    de config controleren en inlezen
src/kern/planning.ts  een uitlezing omzetten in een plan
src/kern/types.ts     de vorm van config, invoer en uitvoer
src/kern/index.ts     wat de dienst mag gebruiken
test/kern/            tests, één bestand per onderdeel
```

De kern leest geen bestanden en doet geen netwerkaanroepen. Wie hem gebruikt, geeft de config als waarde mee.

## Invoer

```ts
interface RoosterInvoer {
  periode: { van: string; tot: string }; // "2026-12-14", beide dagen inbegrepen
  dagen: DagInvoer[];
}

interface DagInvoer {
  datum: string;        // "2026-12-14"
  code: string | null;  // de tekst uit de cel, null bij een lege cel
  zeker: boolean;       // false als het model twijfelt aan zijn lezing
  bevestigd?: boolean;  // true als Sarah of Jonas deze dag heeft nagekeken
  conflict?: string;    // waarom de lezing zichzelf tegenspreekt, in een zin voor Sarah
}
```

## Uitvoer

```ts
interface RoosterPlan {
  tijdzone: "Europe/Brussels";
  dagen: DagPlan[];     // op datum gesorteerd, één per dag van de periode
                        // plus elke lezing met een datum buiten de periode of een ongeldige datum
  volledig: boolean;    // true als geen enkele dag onzeker is
  meldingen: string[];  // tekst voor Sarah, bijvoorbeeld een shift zonder wekkertijd
}

type DagPlan = ShiftDag | VrijeDag | OnzekereDag;

interface ShiftDag {
  status: "shift";
  datum: string;
  code: string;
  type: string;         // "vroeg", "laat", ...
  naam: string;         // "Vroege shift"
  begin: string;        // "2026-12-14T07:00:00+01:00"
  einde: string;        // "2026-12-14T15:00:00+01:00"
  duurMinuten: number;  // echte duur, ook in een nacht waarin het uur verzet wordt
  wekker:
    | { soort: "wekker"; tijdstip: string }  // "2026-12-14T05:10:00+01:00"
    | { soort: "geen"; uitleg: string };     // geen wekkertijd ingesteld voor dit shifttype
}

interface VrijeDag { status: "vrij"; datum: string; code: string }

interface OnzekereDag {
  status: "onzeker";
  datum: string | null; // null als de datum zelf ongeldig is
  invoer: { datum: string; code: string | null }[]; // leeg als de dag ontbreekt, meer dan één bij een dubbele dag
  redenen: { code: RedenCode; uitleg: string }[];
  voorstel?: ShiftDag | VrijeDag; // alleen als twijfel van het model de enige reden is
}
```

Elk tijdstip in de uitvoer heeft een datum en een offset. Een losse "07:00" komt nergens voor.

## Regels

### Config

1. De tijdzone is `Europe/Brussels`. Een andere waarde is een fout.
2. Een code verwijst naar een bestaand shifttype of naar `vrij`. Codes zijn niet hoofdlettergevoelig en uniek. Een code voor `vrij` heeft geen begin of einde.
3. Een shift heeft een begin en een einde als `HH:MM`. Ligt het einde niet later op de dag dan het begin, dan eindigt de shift de volgende dag. Begin en einde zijn nooit gelijk.
4. Een shifttype heeft een wekkertijd of `null`. `null` betekent: nog niet beslist, geen wekker.
5. `legeCel` zegt wat een lege cel betekent: `"vrij"` of `"onzeker"`. Ontbreekt het veld, dan is een lege cel onzeker.
6. Een wekkertijd ligt vroeger op de dag dan het begin van elke shift van dat type, en vroeger dan de avondrun. De avondrun zet de wekker voor morgen, dus een latere wekker zou dezelfde avond afgaan.
7. Een code kan een `kleur` hebben en de config een `legeCelKleur`: de achtergrondkleur van de cel op het rooster, uit de lijst in `src/kern/kleur.ts` zonder "anders". Kleuren zijn alles of niets: staat er één, dan heeft elke code er een en is `legeCelKleur` ingevuld. De kern plant er niets mee. De lezing gebruikt ze, zie [spec-lezing.md](spec-lezing.md).
8. Een ongeldige config wordt geweigerd met alle fouten in één melding. De kern werkt nooit met een half geldige config.

### Een dag

1. De code wordt bijgesneden (witruimte vooraan en achteraan, ook tabs en harde spaties) en zonder hoofdlettergevoeligheid opgezocht.
2. Code van een shift: begin op de datum van de dag, einde op dezelfde of de volgende dag, wekker op de datum van het begin.
3. Code voor vrij: een vrije dag, zonder wekker.
4. Shifttype zonder wekkertijd: de shift krijgt zijn tijden, de wekker is `geen` met uitleg, en de week krijgt een melding. De kern verzint geen tijd.
5. De dag is onzeker bij: een datum die niet bestaat (`ongeldige_datum`, de dag staat dan achteraan in het plan zonder datum), een lege cel (`lege_cel`), een onbekende code (`onbekende_code`), een lezing waar het model aan twijfelt (`twijfel_bij_lezen`), en een begin, einde of wekker op een tijd die die dag niet bestaat (`tijd_bestaat_niet`) of twee keer voorkomt (`tijd_dubbelzinnig`).
6. `bevestigd: true` heft alleen `twijfel_bij_lezen` op. Bij die reden zit het plan dat na bevestiging geldt in `voorstel`.
7. Een lege cel volgt `legeCel` uit de config. Bij `"onzeker"` is de dag onzeker met alleen `lege_cel`, ook als het model twijfelt. Bij `"vrij"` is het een vrije dag met een lege code. Twijfelt het model aan die lege cel, dan is de dag onzeker met `twijfel_bij_lezen` en "vrij" als voorstel.
8. Een dag die Sarah verbetert (een andere code, of een code voor een lege cel) gaat opnieuw door de kern. Alleen een voorstel mag de opdracht rechtstreeks overnemen.
9. `conflict` zegt dat de lezing zichzelf tegenspreekt, bijvoorbeeld een lege cel met de kleur van een shift. De dag is dan onzeker met alleen de reden `lezing_spreekt_zich_tegen`, zonder voorstel, en `bevestigd: true` heft dat niet op: Sarah kiest zelf wat er staat. Zo'n dag telt niet mee bij de controle van opeenvolgende shiften. Een `conflict` dat geen tekst is of leeg is, geeft een `InvoerFout`.

### De periode

1. De periode is geldig, loopt vooruit, telt hoogstens 31 dagen en ligt tussen 2000-01-01 en 2099-12-31. Anders weigert de kern de hele invoer met een `InvoerFout`. Dat doet hij ook als een dag niet de vorm van `DagInvoer` heeft, bijvoorbeeld zonder het veld `zeker`.
2. Elke dag van de periode komt één keer in het plan. Een dag die in de invoer ontbreekt, is onzeker (`ontbreekt`). Zo wordt een overgeslagen cel nooit een vrije dag.
3. Een datum die twee keer voorkomt, maakt die dag onzeker (`dubbele_dag`). Een datum buiten de periode is onzeker (`buiten_periode`), ook als hij twee keer voorkomt.
4. Begint een shift voor de vorige shift eindigt, dan zijn beide dagen onzeker (`overlap`).
5. Valt de wekker van een shift voor het einde van de vorige shift, dan zijn beide dagen onzeker (`wekker_voor_einde_vorige_shift`). Bij een overlap meldt de kern alleen `overlap`.
6. De controles uit 4 en 5 rekenen een voorstel mee als shift. Botst een voorstel met een buur, dan vervalt het voorstel en zijn beide dagen onzeker. Zo kan de opdracht een voorstel na bevestiging overnemen zonder de kern opnieuw te vragen.
7. De redenen uit 3, 4 en 5 zijn niet weg te bevestigen. Sarah lost ze op door de dag te verbeteren of zelf in te plannen.

### Zomer- en wintertijd

- Op 29 maart 2026 bestaat 02:00 tot 03:00 niet. Op 25 oktober 2026 komt 02:00 tot 03:00 twee keer voor.
- Een nachtshift van 21:00 tot 07:00 over zo'n nacht houdt zijn kloktijden. Alleen de duur verandert: 9 uur in maart, 11 uur in oktober.

## Stijl

Namen in het Nederlands, types voor alles wat de kern in- of uitgaat, geen `any`. Wat er aan een dag niet klopt, is een waarde in het plan. Een uitzondering is er alleen voor een ongeldige config (`ConfigFout`) en voor invoer die de afgesproken vorm niet heeft of een ongeldige periode (`InvoerFout`).

```ts
export function planRooster(invoer: RoosterInvoer, config: RoosterConfig): RoosterPlan
```

## Tests

- Elke regel hierboven heeft minstens één test. Eerst de falende test, dan de code.
- Verwachte tijden staan voluit in de test, met datum en offset.
- De tests gebruiken verzonnen data en lezen niets uit `private/`.
- De tests van de regels gebruiken de verzonnen config uit `test/kern/demo.ts`. Alleen `config.test.ts` en `echt-rooster.test.ts` laden de echte `config/rooster.json`, zodat een fout in dat bestand de suite breekt en de echte codes kunnen veranderen zonder de andere tests te raken. `echt-rooster.test.ts` plant een verzonnen week met de echte codes.

## Grenzen

- Altijd: tests en typecheck draaien voor een commit, en de uitvoer tonen.
- Eerst vragen: een wekkertijd voor een shifttype zonder ingestelde tijd, een nieuwe afhankelijkheid.
- Nooit: een dag gokken, een losse tijd doorgeven, echte roosters of namen in tests.

## Klaar als

- `npm test` en `npm run typecheck` slagen.
- De demoweek V, L, N, D, X uit `test/kern/demo.ts` geeft de verwachte tijden, met wekker 05:10 en 09:00 en zonder wekker voor nacht en dag.
- Elke onzekere reden uit de regels komt in een test voor.

## Buiten V1

- Twee shiften op één dag. Nu is dat een onzekere dag.
- Uren in de cel in plaats van een code.
- Een shift die kort na middernacht begint, met de wekker op de avond ervoor.
- De tekst van het kalenderitem en de notitie waaruit de automatisering de wekker leest. Dat hoort bij fase 3.
- Een controle op te weinig rust tussen twee shiften.
- De laatste shift van de vorige periode. De kern ziet alleen de periode die hij krijgt. Een nachtshift op de laatste dag van vorige week en een vroege shift op de eerste dag van deze week botsen dus zonder melding.
- Een botsing met een dag die zelf onzeker is zonder voorstel (dubbele dag, onbekende code). De buur wordt gewoon gepland. De botsing komt aan het licht als de verbeterde dag opnieuw door de kern gaat.

## Open vragen

Geen. Jonas antwoordde op 13 december 2026: V074 is de vroege shift van 07:00 tot 15:00, D132 de late van 13:00 tot 21:00, F en FR zijn vrije dagen, en V072 en D144 krijgt Sarah nooit.
