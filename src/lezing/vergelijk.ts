import { normaliseerCode } from "../kern/config.js";
import type { DagInvoer, RoosterInvoer } from "../kern/types.js";
import { LeesFout } from "./lezing.js";

const NIET_OVEREEN = "De foto is twee keer gelezen en de lezingen komen voor deze dag niet overeen.";

/** De code zoals de kern haar vergelijkt. Een lege cel en lege tekst zijn hetzelfde. */
function sleutel(code: string | null): string {
  return code === null ? "" : normaliseerCode(code);
}

function naam(code: string | null): string {
  const tekst = sleutel(code);
  return tekst === "" ? "een lege cel" : tekst;
}

function perDatum(dagen: DagInvoer[]): Map<string, DagInvoer[]> {
  const groepen = new Map<string, DagInvoer[]>();
  for (const dag of dagen) {
    const groep = groepen.get(dag.datum);
    if (groep === undefined) groepen.set(dag.datum, [dag]);
    else groep.push(dag);
  }
  return groepen;
}

/** Eén dag die in beide lezingen precies één keer voorkomt. */
function voegDagSamen(a: DagInvoer, b: DagInvoer): DagInvoer {
  if (sleutel(a.code) !== sleutel(b.code)) {
    return {
      datum: a.datum,
      code: a.code,
      zeker: false,
      conflict: `De foto is twee keer gelezen en de lezingen verschillen: de ene keer ${naam(a.code)}, de andere keer ${naam(b.code)}.`,
    };
  }
  const dag: DagInvoer = { datum: a.datum, code: a.code, zeker: a.zeker && b.zeker };
  const conflict = a.conflict ?? b.conflict;
  if (conflict !== undefined) dag.conflict = conflict;
  return dag;
}

/**
 * Legt twee lezingen van dezelfde foto naast elkaar. Waar ze het eens zijn,
 * blijft de dag staan. Waar ze verschillen, krijgt de dag een conflict en
 * maakt de kern hem onzeker zonder voorstel. Samenvoegen maakt een dag nooit
 * zekerder. Gooit een LeesFout als de lezingen een andere maand zagen.
 */
export function voegLezingenSamen(a: RoosterInvoer, b: RoosterInvoer): RoosterInvoer {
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
      dagen.push(voegDagSamen(eneLinks, eneRechts));
      continue;
    }
    // De dag ontbreekt in een lezing of staat er twee keer in.
    for (const cel of links.length > 0 ? links : rechts) {
      dagen.push({ datum: cel.datum, code: cel.code, zeker: false, conflict: NIET_OVEREEN });
    }
  }
  return { periode: { ...a.periode }, dagen };
}
