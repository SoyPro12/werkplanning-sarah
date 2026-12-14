import type { Beeld, Beeldtype } from "./aanvraag.js";
import type { Uitkomst } from "./dienst.js";

/** De rate limiting-binding van Workers, voor zover de dienst ze gebruikt. */
export interface Limiet {
  limit(opties: { key: string }): Promise<{ success: boolean }>;
}

/** De geheimen en bindingen van de Worker. Alles kan ontbreken tot Jonas het instelt. */
export interface Omgeving {
  ANTHROPIC_API_KEY?: string;
  DIENST_GEHEIM?: string;
  RIJ_NAAM?: string;
  LIMIET?: Limiet;
}

/** Leest het beeld en geeft de uitkomst. In de Worker is dat leesRooster met het echte model. */
export type Lees = (beeld: Beeld) => Promise<Uitkomst>;

// De API aanvaardt een beeld tot 5 MB. Vijf miljoen tekens base64 blijft daar
// onder, of die grens nu voor de tekst of voor het beeld zelf geldt.
export const MAX_BEELD_TEKENS = 5_000_000;
// De rest is ruimte voor de JSON eromheen en voor regeleinden om de 76 tekens.
export const MAX_BYTES = 5_250_000;
// Opdrachten breekt een aanvraag af die zestig seconden stil ligt.
export const HARTSLAG_MS = 10_000;
// Langer wacht de dienst niet op Claude, wat de SDK ook doet.
export const MAX_WACHT_MS = 300_000;
const MIN_GEHEIM_LENGTE = 32;

/** Het begin van een PNG en van een JPEG in base64. */
const BEGIN: readonly (readonly [string, Beeldtype])[] = [
  ["iVBORw0KGgo", "image/png"],
  ["/9j/", "image/jpeg"],
];

const INTERNE_FOUT: Uitkomst = {
  ok: false,
  fout: "interne_fout",
  uitleg: "Er ging iets mis in de dienst. Probeer het later opnieuw.",
};

const TE_LANG: Uitkomst = {
  ok: false,
  fout: "model_onbereikbaar",
  uitleg: "Claude deed er langer dan vijf minuten over. Probeer het later opnieuw.",
};

function weiger(status: number, fout: string, uitleg: string, extra: Record<string, string> = {}): Response {
  return Response.json(
    { ok: false, fout, uitleg },
    { status, headers: { "cache-control": "no-store", ...extra } },
  );
}

function ontbrekend(omgeving: Omgeving): string[] {
  const namen: string[] = [];
  if ((omgeving.ANTHROPIC_API_KEY ?? "").trim() === "") namen.push("ANTHROPIC_API_KEY");
  if ((omgeving.DIENST_GEHEIM ?? "").trim().length < MIN_GEHEIM_LENGTE) namen.push("DIENST_GEHEIM");
  if ((omgeving.RIJ_NAAM ?? "").trim() === "") namen.push("RIJ_NAAM");
  if (omgeving.LIMIET === undefined) namen.push("LIMIET");
  return namen;
}

async function sha256(tekst: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tekst)));
}

/**
 * Vergelijkt de SHA-256 van beide waarden, byte per byte, zonder vroeg te
 * stoppen. Zo zegt de duur niets over hoeveel tekens juist waren.
 */
async function zelfdeGeheim(gegeven: string, verwacht: string): Promise<boolean> {
  const [a, b] = await Promise.all([sha256(gegeven), sha256(verwacht)]);
  let verschil = 0;
  for (let i = 0; i < a.length; i += 1) verschil |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return verschil === 0;
}

function teGroot(): Response {
  return weiger(413, "te_groot", "Het beeld is te groot.");
}

function geheimUit(request: Request): string | null {
  const kop = request.headers.get("authorization");
  return kop === null ? null : (/^Bearer (.+)$/i.exec(kop)?.[1] ?? null);
}

/** Het beeld uit de inhoud van het verzoek, of het antwoord dat het verzoek weigert. */
function beeldUit(tekst: string): Beeld | Response {
  let inhoud: unknown;
  try {
    inhoud = JSON.parse(tekst);
  } catch {
    return weiger(400, "ongeldig_verzoek", "Het verzoek is geen JSON.");
  }
  const ruw =
    typeof inhoud === "object" && inhoud !== null && "beeld" in inhoud ? inhoud.beeld : undefined;
  if (typeof ruw !== "string") {
    return weiger(400, "ongeldig_verzoek", 'Het verzoek heeft geen veld "beeld" met tekst.');
  }
  // Opdrachten breekt base64 standaard af op 76 tekens. De API wil één regel.
  const base64 = /\s/.test(ruw) ? ruw.replace(/\s/g, "") : ruw;
  if (base64.length > MAX_BEELD_TEKENS) return teGroot();
  const type = BEGIN.find(([begin]) => base64.startsWith(begin))?.[1];
  if (type === undefined) {
    return weiger(415, "beeldtype", "Het beeld is geen PNG en geen JPEG.");
  }
  return { type, base64 };
}

function alsJson(uitkomst: Uitkomst): string {
  try {
    return JSON.stringify(uitkomst);
  } catch {
    return JSON.stringify(INTERNE_FOUT);
  }
}

/**
 * Het antwoord na de controles: status 200, meteen een spatie en daarna om de
 * tien seconden een zolang de lezing loopt, dan de uitkomst als JSON. Spaties
 * voor JSON zijn geldig JSON. Na vijf minuten sluit het antwoord af, klaar of
 * niet. Haakt de telefoon af, dan schrijft de dienst niets meer.
 */
function wachtOp(werk: Promise<Uitkomst>): Response {
  const encoder = new TextEncoder();
  let klok: ReturnType<typeof setInterval> | undefined;
  let grens: ReturnType<typeof setTimeout> | undefined;
  let open = true;
  const stop = (): void => {
    open = false;
    clearInterval(klok);
    clearTimeout(grens);
  };
  const stroom = new ReadableStream<Uint8Array>({
    start(controller) {
      const spatie = (): void => controller.enqueue(encoder.encode(" "));
      const sluit = (uitkomst: Uitkomst): void => {
        if (!open) return;
        stop();
        controller.enqueue(encoder.encode(alsJson(uitkomst)));
        controller.close();
      };
      spatie();
      klok = setInterval(spatie, HARTSLAG_MS);
      grens = setTimeout(() => sluit(TE_LANG), MAX_WACHT_MS);
      werk.then(sluit, () => sluit(INTERNE_FOUT));
    },
    cancel: stop,
  });
  // Samenpersen houdt de spaties vast tot het antwoord klaar is. Drie dingen
  // houden het tegen: no-transform voor het netwerk van Cloudflare, en
  // encodeBody "manual" met een eigen Content-Encoding voor de runtime van
  // Workers. Gemeten in de lokale runtime: zonder die laatste twee komt de
  // tweede spatie pas aan met het antwoord. Andere runtimes negeren encodeBody.
  const opties: ResponseInit & { encodeBody: "manual" } = {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, no-transform",
      "content-encoding": "identity",
    },
    encodeBody: "manual",
  };
  return new Response(stroom, opties);
}

/**
 * Eén adres: POST /rooster met het gedeelde geheim en het beeld als base64.
 * De controles staan in docs/spec-dienst.md, in dezelfde volgorde. Schrijft
 * niets naar een log en bewaart niets.
 */
export async function behandelVerzoek(request: Request, omgeving: Omgeving, lees: Lees): Promise<Response> {
  try {
    if (new URL(request.url).pathname !== "/rooster") {
      return weiger(404, "onbekend_adres", "Dit adres bestaat niet.");
    }
    if (request.method !== "POST") {
      return weiger(405, "verkeerde_methode", "Stuur het beeld met POST.", { allow: "POST" });
    }
    const namen = ontbrekend(omgeving);
    if (namen.length > 0) {
      return weiger(500, "niet_ingesteld", `De dienst is niet volledig ingesteld: ${namen.join(", ")}.`);
    }
    const geheim = geheimUit(request);
    if (geheim === null || !(await zelfdeGeheim(geheim.trim(), (omgeving.DIENST_GEHEIM ?? "").trim()))) {
      return weiger(401, "geen_toegang", "Het geheim ontbreekt of klopt niet.");
    }
    const { success } = (await omgeving.LIMIET?.limit({ key: "rooster" })) ?? { success: false };
    if (!success) {
      return weiger(429, "te_veel", "Te veel aanvragen. Wacht een minuut en probeer opnieuw.");
    }
    const lengte = request.headers.get("content-length") ?? "";
    if (!/^\d+$/.test(lengte)) {
      return weiger(411, "lengte_ontbreekt", "Het verzoek zegt niet hoe groot het is.");
    }
    if (Number(lengte) > MAX_BYTES) return teGroot();
    const tekst = await request.text();
    // Een teken is minstens één byte, dus meer tekens dan de grens is zeker te groot.
    if (tekst.length > MAX_BYTES) return teGroot();

    const beeld = beeldUit(tekst);
    if (beeld instanceof Response) return beeld;

    let werk: Promise<Uitkomst>;
    try {
      werk = lees(beeld);
    } catch {
      werk = Promise.resolve(INTERNE_FOUT);
    }
    return wachtOp(werk);
  } catch {
    return weiger(500, "interne_fout", "Er ging iets mis in de dienst. Probeer het later opnieuw.");
  }
}
