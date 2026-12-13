# Spec: de lezing van de foto, V1

Dit stuk zit tussen het model dat de foto leest en de kern uit [spec.md](spec.md). Het legt vast in welke vorm het model antwoordt, wat de dienst aan dat antwoord controleert en hoe het antwoord invoer voor `planRooster` wordt. Het bevat geen netwerk: de aanroep naar Claude en het adres van de dienst komen later in fase 2.

## Aannames

1. Het model krijgt de schermafbeelding en de naam van Sarah's rij, en geeft één JSON-object terug volgens het schema hieronder. De API dwingt het schema af met gestructureerde uitvoer.
2. Het antwoord van een model is onbetrouwbare invoer. Alles wat het schema niet kan afdwingen (getallen binnen een bereik, een bestaande maand) controleert deze code opnieuw.
3. De kleur van een cel is een tweede signaal naast de tekst. Op de foto van november 2026 is V074 roze, D132 blauw, F en FR geel, en een lege cel of een streepje wit.
4. Of het model de kleuren stabiel benoemt, is nog niet gemeten. De kleuren in de config zijn optioneel: zonder kleur vervalt de controle voor die code.

## Het antwoord van het model

```ts
interface FotoLezing {
  /** False als de rij met de gevraagde naam niet op de foto staat. */
  rijGevonden: boolean;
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
  /** De tekst in de cel, null bij een lege cel. Een streepje is de tekst "-". */
  code: string | null;
  /** De achtergrondkleur van de cel, zonder de rand. */
  kleur: Kleur;
  /** False als het model twijfelt aan de code. */
  zeker: boolean;
}

type Kleur =
  | "roze" | "blauw" | "geel" | "groen" | "oranje"
  | "rood" | "paars" | "grijs" | "wit" | "anders";
```

`LEZING_SCHEMA` is hetzelfde formaat als JSON-schema, klaar voor `output_config.format`. Het gebruikt alleen wat gestructureerde uitvoer ondersteunt: geen `minimum` of `maximum`, `additionalProperties: false` op elk object, en `anyOf` met `null` voor een veld dat leeg mag zijn.

## Config

Twee optionele velden in `config/rooster.json`, gelezen door `leesConfig`:

- `kleur` bij een code: de achtergrondkleur die de cel van die code heeft.
- `legeCelKleur`: de achtergrondkleur van een lege cel.

Een waarde die niet in de lijst van kleuren staat, is een fout in de config. De waarde "anders" kan niet als verwachte kleur.

## Regels

`lezingNaarInvoer(ruw, config)` geeft een `RoosterInvoer` terug of gooit een `LeesFout` met een code. Bij een `LeesFout` wordt er niets gepland.

### Het geheel

1. Is het antwoord geen object, ontbreekt een veld of heeft een veld een ander type dan het schema zegt: `LeesFout` met code `vorm`.
2. Is `rijGevonden` false: `LeesFout` met code `rij_niet_gevonden`.
3. Is `maand` of `jaar` null, is `maand` geen geheel getal van 1 tot 12 of is `jaar` geen geheel getal van 2000 tot 2099: `LeesFout` met code `kop_onleesbaar`.
4. Is `kopZeker` false: `LeesFout` met code `kop_onzeker`. Een verkeerde maand zet elke shift op een verkeerde dag, dus daar plannen we niets op. De opdracht kan Sarah dan de maand laten kiezen.
5. De controles gebeuren in deze volgorde, en de eerste die faalt, bepaalt de code. De cellen komen pas na de kop aan de beurt: een antwoord zonder Sarah's rij geeft `rij_niet_gevonden`, ook als er een foute cel in zit.
6. De periode is de hele maand: van dag 1 tot de laatste dag van die maand in dat jaar.

### Een cel

1. Een `dag` die geen geheel getal van 1 tot 31 is, een `kleur` buiten de lijst, een `code` die geen tekst en geen null is, of een `zeker` die geen true of false is: `LeesFout` met code `vorm`. Eén foute cel weigert het hele antwoord. Andere velden in een cel, zoals `bevestigd`, worden niet overgenomen.
2. De datum van een cel is jaar, maand en dag samen. Bestaat die datum niet (dag 31 in november), dan gaat hij toch naar de kern, die er `ongeldige_datum` van maakt.
3. Een dag die ontbreekt of twee keer voorkomt, gaat ongewijzigd naar de kern: die geeft `ontbreekt` of `dubbele_dag`.
4. De code gaat ongewijzigd naar de kern. Een code met alleen witruimte telt voor de kleurcontrole als een lege cel.
5. Kleurcontrole. De verwachte kleur is `legeCelKleur` bij een lege cel en de `kleur` van de code bij een code die in de config staat. Is er een verwachte kleur en heeft de cel een andere, dan wordt de dag onzeker: `zeker` gaat op false en `twijfelReden` zegt welke kleur de cel heeft en welke verwacht was.
6. Een code die niet in de config staat, krijgt geen kleurcontrole. De kern geeft `onbekende_code`.
7. De kleurcontrole maakt een dag nooit zekerder: een cel waarover het model twijfelt, blijft onzeker, ook als de kleur klopt.

De gevaarlijkste leesfout is een shift die als lege cel gelezen wordt: dan komt er geen wekker. Regel 5 vangt die op, want een cel met een shift is niet wit.

## Wat de kern ervoor kreeg

`DagInvoer` heeft een optioneel veld `twijfelReden`, een tekst. Staat het er en is de dag onzeker door `twijfel_bij_lezen`, dan begint de uitleg met die tekst. Het veld verandert niets aan wat er gepland wordt, en `bevestigd: true` heft de twijfel op. Een `twijfelReden` die geen tekst is, geeft een `InvoerFout`.

## Indeling

```
src/kern/kleur.ts     de lijst van kleuren
src/lezing/lezing.ts  FotoLezing, LEZING_SCHEMA, LeesFout, lezingNaarInvoer
src/lezing/index.ts   wat de dienst gebruikt
test/lezing/          tests met verzonnen lezingen
```

## Tests

Test-driven, zoals de kern. De tests gebruiken verzonnen lezingen en de verzonnen config uit `test/kern/demo.ts`, aangevuld met kleuren. Eén test haalt een verzonnen maand met de echte codes door `lezingNaarInvoer` en `planRooster` samen.

## Klaar als

- Elke regel hierboven heeft minstens één test.
- Een verzonnen maand met de echte codes en de juiste kleuren geeft een volledig plan.
- Dezelfde maand met één shift die als lege cel gelezen is, geeft voor die dag een onzekere dag met een voorstel "vrij" en de kleur in de uitleg.
- `npm test` en `npm run typecheck` slagen.

## Buiten V1

- De prompt en de aanroep naar Claude. Die komen met de dienst.
- De leesproef: meten of het model de codes en de kleuren op de echte foto juist en stabiel teruggeeft.
- Een controle van de maand via de weekends. Zaterdag en zondag hebben op het rooster een rode rand. Geeft het model per cel terug of die rand er is, dan kan de dienst nagaan of dat patroon bij de gelezen maand past.
- Een tweede lezing van dezelfde foto en de twee vergelijken.
