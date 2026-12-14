# Spec: de lezing van de foto, V1

Dit stuk zit tussen het model dat de foto leest en de kern uit [spec.md](spec.md). Het legt vast in welke vorm het model antwoordt, wat de dienst aan dat antwoord controleert en hoe het antwoord invoer voor `planRooster` wordt. Het bevat geen netwerk: de aanroep naar Claude en het adres van de dienst komen later in fase 2.

## Aannames

1. Het model krijgt de schermafbeelding en de naam van Sarah's rij, en geeft één JSON-object terug volgens het schema hieronder. De API dwingt het schema af met gestructureerde uitvoer.
2. Het antwoord van een model is onbetrouwbare invoer. Alles wat het schema niet kan afdwingen (getallen binnen een bereik, een bestaande maand) controleert deze code opnieuw.
3. De kleur van een cel is een tweede signaal naast de tekst. Op de foto van november 2026 is V074 roze, D132 blauw, F en FR geel, en een lege cel of een streepje wit.
4. Gemeten in de leesproef van 14 december 2026: het model benoemt de kleuren meestal goed, maar niet altijd hetzelfde. In twee proeven met dezelfde foto werd de FR-cel één keer wit gelezen in plaats van geel. De kleurcontrole maakte die dag onzeker.

## Het antwoord van het model

```ts
interface FotoLezing {
  /** False als de rij met de gevraagde naam niet op de foto staat. */
  rijGevonden: boolean;
  /** False als het model twijfelt of het de juiste rij volgt. */
  rijZeker: boolean;
  /** Maand (1 tot 12) en jaar uit de kop, null als de kop niet te lezen is. */
  maand: number | null;
  jaar: number | null;
  /** False als het model twijfelt aan de maand of het jaar. */
  kopZeker: boolean;
  /** Eén cel per dag uit de kop. */
  cellen: CelLezing[];
}

interface CelLezing {
  /** Het dagnummer uit de kop boven de cel. */
  dag: number;
  /** De achtergrondkleur van de cel, zonder de rand. */
  kleur: Kleur;
  /** De tekst in de cel, null bij een lege cel. Een streepje is de tekst "-". */
  code: string | null;
  /** False als het model twijfelt aan de code. */
  zeker: boolean;
}

type Kleur =
  | "roze" | "blauw" | "geel" | "groen" | "oranje"
  | "rood" | "paars" | "grijs" | "wit" | "anders";
```

`LEZING_SCHEMA` is hetzelfde formaat als JSON-schema, voor `output_config.format.schema`. Het gebruikt alleen wat gestructureerde uitvoer ondersteunt: geen `minimum` of `maximum`, `additionalProperties: false` op elk object, en `anyOf` met `null` voor een veld dat leeg mag zijn.

Het model schrijft de velden in de volgorde van het schema. De kleur staat daarom voor de code: zo benoemt het model de kleur voor het de tekst gelezen heeft, en kan het de kleur niet afleiden uit de code die het net schreef.

## Config

Twee velden in `config/rooster.json`, gelezen door `leesConfig`:

- `kleur` bij een code: de achtergrondkleur die de cel van die code heeft.
- `legeCelKleur`: de achtergrondkleur van een lege cel.

Kleuren zijn alles of niets. Staat er één kleur in de config, dan heeft elke code er een en is `legeCelKleur` ingevuld. Anders zou een code zonder kleur stil aan de controle ontsnappen. Een waarde die niet in de lijst van kleuren staat, is een fout in de config. De waarde "anders" kan niet als verwachte kleur. Een config zonder kleuren blijft geldig: dan is er geen kleurcontrole.

## Regels

`lezingNaarInvoer(ruw, config)` geeft een `RoosterInvoer` terug of gooit een `LeesFout` met een code. Bij een `LeesFout` wordt er niets gepland. De meldingen herhalen nooit tekst uit het antwoord van het model.

### Het geheel

De controles gebeuren in deze volgorde, en de eerste die faalt, bepaalt de code.

1. Is het antwoord geen object, ontbreekt een veld bovenaan, is `rijGevonden`, `rijZeker` of `kopZeker` geen true of false, is `maand` of `jaar` geen getal en geen null, is `cellen` geen lijst of telt de lijst meer dan 62 cellen: `vorm`.
2. Is `rijGevonden` false: `rij_niet_gevonden`.
3. Is `rijZeker` false: `rij_onzeker`. Wie de rij erboven of eronder leest, krijgt codes en kleuren die onderling kloppen, dus de dagen zelf verraden die fout niet.
4. Is `maand` of `jaar` null, is `maand` geen geheel getal van 1 tot 12 of is `jaar` geen geheel getal van 2000 tot 2099: `kop_onleesbaar`.
5. Is `kopZeker` false: `kop_onzeker`. Een verkeerde maand zet elke shift op een verkeerde dag.
6. Is een cel fout van vorm (zie "Een cel", regel 1): `vorm`. Eén foute cel weigert het hele antwoord.
7. Is het hoogste dagnummer niet de laatste dag van de gelezen maand: `dagen_passen_niet`. Dag 31 onder een kop die november zegt, of 28 cellen onder januari, betekent dat de kop of de kolommen verkeerd gelezen zijn. Dan klopt geen enkele datum meer. Een antwoord zonder cellen valt hier ook onder.
8. De periode is de hele maand: van dag 1 tot de laatste dag van die maand in dat jaar.

### Een cel

1. De vorm: `dag` is een geheel getal van 1 tot 31, `kleur` staat in de lijst (hoofdletters tellen niet), `code` is tekst van hoogstens 12 tekens of null, en `zeker` is true of false. Andere velden in een cel, zoals `bevestigd`, worden niet overgenomen.
2. De datum van een cel is jaar, maand en dag samen.
3. Een dag die in het midden van de maand ontbreekt of twee keer voorkomt, gaat naar de kern: die geeft `ontbreekt` of `dubbele_dag`.
4. De code gaat ongewijzigd naar de kern, op één geval na: een cel met alleen een streepje, in welke vorm ook (kort, lang, minteken), wordt de code "-".
5. `zeker` gaat ongewijzigd naar de kern. Twijfelt het model (`zeker` is false) en heeft de cel precies de kleur die de config voor die code of voor een lege cel verwacht, dan krijgt de dag `kleurKlopt: true`. Bij een zekere cel, een kleur die de code tegenspreekt, een code die niet in de config staat of een config zonder kleuren staat het veld er niet. Alleen `voegLezingenSamen` gebruikt het.
6. Kleurcontrole. De verwachte kleur is `legeCelKleur` bij een lege cel (ook een code met alleen witruimte) en de `kleur` van de code bij een code die in de config staat. Heeft de cel een andere kleur, dan krijgt de dag een `conflict`: een zin die zegt welke kleur de cel heeft, welke verwacht was en bij welke codes de gelezen kleur wel hoort.
7. Een code die niet in de config staat, krijgt geen kleurcontrole. De kern geeft `onbekende_code`.
8. De kleurcontrole maakt een dag in één lezing nooit zekerder. Pas als twee lezingen dezelfde code zien, telt `kleurKlopt` mee (zie `docs/spec-dienst.md`).

De gevaarlijkste leesfout is een shift die als lege cel, als streepje of als vrije code gelezen wordt: dan komt er geen wekker. Regel 6 vangt die op, want een cel met een shift is niet wit en niet geel.

## Wat de kern ervoor kreeg

`DagInvoer` heeft een optioneel veld `conflict`, een tekst. Staat het er, dan is de dag onzeker met de reden `lezing_spreekt_zich_tegen` en zonder voorstel. Er is dan geen lezing om te bevestigen: de tekst zegt het ene en de kleur het andere, dus Sarah kiest zelf wat er staat. `bevestigd: true` heft een conflict niet op. De dag die Sarah kiest, gaat als nieuwe invoer zonder `conflict` door de kern.

## Indeling

```
src/kern/kleur.ts     de lijst van kleuren
src/lezing/lezing.ts  FotoLezing, LEZING_SCHEMA, LeesFout, lezingNaarInvoer
src/lezing/index.ts   wat de dienst gebruikt
test/lezing/          tests met verzonnen lezingen
```

## Tests

Test-driven, zoals de kern. De tests gebruiken verzonnen lezingen en de verzonnen config uit `test/kern/demo.ts`, aangevuld met kleuren. Een reeks tests haalt een verzonnen maand met de echte codes door `lezingNaarInvoer` en `planRooster` samen.

## Klaar als

- Elke regel hierboven heeft minstens één test.
- Een verzonnen maand met de echte codes en de juiste kleuren geeft een volledig plan.
- Dezelfde maand met één shift die als lege cel, streepje of vrije code gelezen is, geeft voor die dag een onzekere dag zonder voorstel, met de kleur in de uitleg.
- Een januari onder de kop februari, en omgekeerd, plant niets.
- `npm test` en `npm run typecheck` slagen.

## Wat deze controles niet zien

- Een verkeerde maand met evenveel dagen, zoals december gelezen als januari. De opdracht toont Sarah de maand voor ze bevestigt.
- Een verschuiving van één kolom midden in de maand waarbij het aantal cellen blijft kloppen.
- Een verkeerde rij waarover het model niet twijfelt.

## Buiten V1

De prompt, de aanroep naar Claude en de tweede lezing van dezelfde foto staan sinds 13 december 2026 in [spec-dienst.md](spec-dienst.md).

- Of onzichtbare tekens in een code weggehaald moeten worden. In de leesproef van november kwamen ze niet voor.
- Een controle van de maand via de weekends. Zaterdag en zondag hebben op het rooster een rode rand. Geeft het model per cel terug of die rand er is, dan kan de dienst nagaan of dat patroon bij de gelezen maand past.
- Een controle via het weeknummer in de kop ("November 2026 - W45"). Uit één foto valt niet op te maken of dat de eerste volle week van de getoonde maand is of de week waarin de schermafbeelding gemaakt is. Een tweede foto beslist dat.
- Sarah zelf de maand laten kiezen na `kop_onzeker`. Daar is nu geen ingang voor.
