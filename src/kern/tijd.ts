export const TIJDZONE = "Europe/Brussels";

const MS_PER_MINUUT = 60_000;
const MS_PER_DAG = 86_400_000;

/** Een tijdstip met datum en offset, nooit een losse kloktijd. */
export interface Tijdstip {
  /** Bijvoorbeeld "2026-12-14T07:00:00+01:00". */
  iso: string;
  epochMs: number;
}

export type TijdResultaat =
  | { ok: true; tijdstip: Tijdstip }
  | { ok: false; fout: "bestaat_niet" | "dubbelzinnig" };

const DATUM = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIJD = /^([01]\d|2[0-3]):([0-5]\d)$/;

interface DatumDelen {
  jaar: number;
  maand: number;
  dag: number;
}

function leesDatum(datum: string): DatumDelen | null {
  const delen = DATUM.exec(datum);
  if (!delen) return null;
  const jaar = Number(delen[1]);
  const maand = Number(delen[2]);
  const dag = Number(delen[3]);
  const controle = new Date(Date.UTC(jaar, maand - 1, dag));
  const bestaat =
    controle.getUTCFullYear() === jaar &&
    controle.getUTCMonth() === maand - 1 &&
    controle.getUTCDate() === dag;
  return bestaat ? { jaar, maand, dag } : null;
}

function eisDatum(datum: string): DatumDelen {
  const delen = leesDatum(datum);
  if (!delen) throw new RangeError(`Ongeldige datum: "${datum}"`);
  return delen;
}

function tweeCijfers(getal: number): string {
  return String(getal).padStart(2, "0");
}

function datumTekst(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getUTCFullYear()}-${tweeCijfers(d.getUTCMonth() + 1)}-${tweeCijfers(d.getUTCDate())}`;
}

export function isGeldigeDatum(datum: string): boolean {
  return leesDatum(datum) !== null;
}

export function isGeldigeTijd(tijd: string): boolean {
  return TIJD.test(tijd);
}

export function minutenVanDag(tijd: string): number {
  const delen = TIJD.exec(tijd);
  if (!delen) throw new RangeError(`Ongeldige tijd: "${tijd}"`);
  return Number(delen[1]) * 60 + Number(delen[2]);
}

export function volgendeDag(datum: string): string {
  const { jaar, maand, dag } = eisDatum(datum);
  return datumTekst(Date.UTC(jaar, maand - 1, dag) + MS_PER_DAG);
}

/** Het aantal dagen van `van` tot en met `tot`. Nul of minder als `tot` voor `van` ligt. */
export function aantalDagen(van: string, tot: string): number {
  const begin = eisDatum(van);
  const einde = eisDatum(tot);
  const verschil =
    Date.UTC(einde.jaar, einde.maand - 1, einde.dag) - Date.UTC(begin.jaar, begin.maand - 1, begin.dag);
  return Math.round(verschil / MS_PER_DAG) + 1;
}

/** Elke dag van `van` tot en met `tot`. Leeg als `tot` voor `van` ligt. */
export function dagenTussen(van: string, tot: string): string[] {
  const begin = eisDatum(van);
  const einde = eisDatum(tot);
  const eindeMs = Date.UTC(einde.jaar, einde.maand - 1, einde.dag);
  const dagen: string[] = [];
  for (let ms = Date.UTC(begin.jaar, begin.maand - 1, begin.dag); ms <= eindeMs; ms += MS_PER_DAG) {
    dagen.push(datumTekst(ms));
  }
  return dagen;
}

const klok = new Intl.DateTimeFormat("en-US", {
  timeZone: TIJDZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** De kloktijd in Europe/Brussels op een tijdstip, uitgedrukt alsof het UTC was. */
function kloktijdAlsUtc(epochMs: number): number {
  const delen: Record<string, number> = {};
  for (const deel of klok.formatToParts(new Date(epochMs))) {
    if (deel.type !== "literal") delen[deel.type] = Number(deel.value);
  }
  return Date.UTC(
    delen["year"] ?? NaN,
    (delen["month"] ?? NaN) - 1,
    delen["day"] ?? NaN,
    delen["hour"] ?? NaN,
    delen["minute"] ?? NaN,
    delen["second"] ?? NaN,
  );
}

function offsetMinuten(epochMs: number): number {
  return Math.round((kloktijdAlsUtc(epochMs) - epochMs) / MS_PER_MINUUT);
}

function offsetTekst(minuten: number): string {
  const teken = minuten < 0 ? "-" : "+";
  const absoluut = Math.abs(minuten);
  return `${teken}${tweeCijfers(Math.floor(absoluut / 60))}:${tweeCijfers(absoluut % 60)}`;
}

/**
 * Zet een lokale datum en kloktijd in Europe/Brussels om naar een tijdstip.
 * In een nacht waarin het uur verzet wordt, bestaat een kloktijd soms niet
 * of komt hij twee keer voor. Dan kiest deze functie niet zelf.
 */
export function lokaalNaarTijdstip(datum: string, tijd: string): TijdResultaat {
  const { jaar, maand, dag } = eisDatum(datum);
  const minuten = minutenVanDag(tijd);
  const gewenst = Date.UTC(jaar, maand - 1, dag, 0, minuten);

  // De offset een dag eerder en een dag later dekt elke overgang rond dit moment.
  const offsets = new Set([offsetMinuten(gewenst - MS_PER_DAG), offsetMinuten(gewenst + MS_PER_DAG)]);
  const kandidaten = [...offsets]
    .map((offset) => ({ offset, epochMs: gewenst - offset * MS_PER_MINUUT }))
    .filter((kandidaat) => kloktijdAlsUtc(kandidaat.epochMs) === gewenst);

  if (kandidaten.length === 0) return { ok: false, fout: "bestaat_niet" };
  if (kandidaten.length > 1) return { ok: false, fout: "dubbelzinnig" };

  const [enige] = kandidaten;
  if (!enige) return { ok: false, fout: "bestaat_niet" };
  return {
    ok: true,
    tijdstip: {
      iso: `${datum}T${tijd}:00${offsetTekst(enige.offset)}`,
      epochMs: enige.epochMs,
    },
  };
}
