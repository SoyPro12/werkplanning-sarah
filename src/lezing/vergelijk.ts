import { normaliseerCode } from "../kern/config.js";
import type { DagInvoer, RoosterConfig, RoosterInvoer } from "../kern/types.js";
import { LeesFout } from "./lezing.js";
import type { GelezenDag, GelezenRooster } from "./lezing.js";

const NIET_OVEREEN = "De foto is twee keer gelezen en de lezingen komen voor deze dag niet overeen.";

/** De code zoals de kern haar vergelijkt. Een lege cel en lege tekst zijn hetzelfde. */
function sleutel(code: string | null): string {
  return code === null ? "" : normaliseerCode(code);
}

/**
 * Of een lege cel en een streepje voor de kern hetzelfde betekenen: allebei
 * een vrije dag. Dan maakt het niet uit welk van de twee een lezing zag.
 */
function streepjeIsLeeg(config: RoosterConfig | undefined): boolean {
  if (config === undefined || config.legeCel !== "vrij") return false;
  return Object.hasOwn(config.codes, "-") && config.codes["-"]?.soort === "vrij";
}

/**
 * Een lezing staat sterk als het model niet twijfelde, of als de kleur van
 * de cel de code steunt waaraan het twijfelde.
 */
function staatSterk(dag: GelezenDag): boolean {
  return dag.zeker || dag.kleurKlopt === true;
}

function naam(code: string | null): string {
  const tekst = sleutel(code);
  return tekst === "" ? "een lege cel" : tekst;
}

function perDatum(dagen: GelezenDag[]): Map<string, GelezenDag[]> {
  const groepen = new Map<string, GelezenDag[]>();
  for (const dag of dagen) {
    const groep = groepen.get(dag.datum);
    if (groep === undefined) groepen.set(dag.datum, [dag]);
    else groep.push(dag);
  }
  return groepen;
}

/**
 * Eén dag die in beide lezingen precies één keer voorkomt. Zien beide
 * lezingen dezelfde code, dan is de dag zeker als elke lezing sterk staat:
 * twee lezingen en de kleur zijn drie signalen (keuze van Jonas, 14 december
 * 2026). Een conflict uit een lezing blijft staan.
 */
function voegDagSamen(a: GelezenDag, b: GelezenDag, leegIsStreepje: boolean): DagInvoer {
  const gelijk = (code: string | null): string => {
    const tekst = sleutel(code);
    return leegIsStreepje && tekst === "-" ? "" : tekst;
  };
  if (gelijk(a.code) !== gelijk(b.code)) {
    return {
      datum: a.datum,
      code: a.code,
      zeker: false,
      conflict: `De foto is twee keer gelezen en de lezingen verschillen: de ene keer ${naam(a.code)}, de andere keer ${naam(b.code)}.`,
    };
  }
  const dag: DagInvoer = { datum: a.datum, code: a.code, zeker: staatSterk(a) && staatSterk(b) };
  const conflict = a.conflict ?? b.conflict;
  if (conflict !== undefined) dag.conflict = conflict;
  return dag;
}

/**
 * Legt twee lezingen van dezelfde foto naast elkaar. Waar ze het eens zijn,
 * blijft de dag staan, zeker als elke lezing zeker is of door de kleur
 * gesteund wordt. Waar ze verschillen, krijgt de dag een conflict en maakt
 * de kern hem onzeker zonder voorstel. Met de config telt een lege cel gelijk
 * aan een streepje als beide een vrije dag zijn. Gooit een LeesFout als de
 * lezingen een andere maand zagen.
 */
export function voegLezingenSamen(
  a: GelezenRooster,
  b: GelezenRooster,
  config?: RoosterConfig,
): RoosterInvoer {
  if (a.periode.van !== b.periode.van || a.periode.tot !== b.periode.tot) {
    throw new LeesFout(
      "lezingen_verschillen",
      "De foto is twee keer gelezen en de lezingen zagen een andere maand.",
    );
  }
  const vanA = perDatum(a.dagen);
  const vanB = perDatum(b.dagen);
  const datums = [...new Set([...vanA.keys(), ...vanB.keys()])].sort();

  const dagen: DagInvoer[] = [];
  for (const datum of datums) {
    const links = vanA.get(datum) ?? [];
    const rechts = vanB.get(datum) ?? [];
    const [eneLinks] = links;
    const [eneRechts] = rechts;
    if (links.length === 1 && rechts.length === 1 && eneLinks !== undefined && eneRechts !== undefined) {
      dagen.push(voegDagSamen(eneLinks, eneRechts, streepjeIsLeeg(config)));
      continue;
    }
    // De dag ontbreekt in een lezing of staat er twee keer in.
    for (const cel of links.length > 0 ? links : rechts) {
      dagen.push({ datum: cel.datum, code: cel.code, zeker: false, conflict: NIET_OVEREEN });
    }
  }
  return { periode: { ...a.periode }, dagen };
}
