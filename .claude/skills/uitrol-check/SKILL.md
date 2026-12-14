---
name: uitrol-check
description: Vaste controle voor Jonas de dienst uitrolt met uitrollen.yml. Draait tests, typecontrole, bouw en de controle op adres en namen, en kijkt of specs en code nog overeenkomen.
disable-model-invocation: true
---

# Controle voor een uitrol

Deze skill rolt niets uit. Uitrollen doet Jonas zelf, via "Run workflow" op `uitrollen.yml`. Loop de stappen in volgorde af en stop bij de eerste die faalt.

1. **Stand van git.** `git fetch origin main` en vergelijk. De uitrol vertrekt van `main` op GitHub: meld de commit die uitgerold zou worden en wat er sinds de vorige uitrol bij kwam (de vorige uitrol staat in `progress.md`).
2. **Controles.** Draai ze en toon de uitvoer:
   - `npm ci`
   - `npm run typecheck`
   - `npm test`
   - `npm run bouw` (bouwt met `wrangler deploy --dry-run`, rolt niets uit). Kijk of de binding `LIMIET` in de uitvoer staat.
   - `node scripts/controleer-geheimen.mjs`
3. **Privacy.** Raakt de wijziging foto's, opslag, logging of wat de dienst terugstuurt, laat dan de `privacy-reviewer` meekijken. De dienst bewaart en logt niets.
4. **Specs.** Leg `docs/spec.md`, `docs/spec-lezing.md` en `docs/spec-dienst.md` naast wat er in `src/` veranderde. Meld elk verschil. Pas een spec niet stilzwijgend aan.
5. **Config.** Veranderde `config/rooster.json`, noem dan elke gewijzigde code, tijd of wekkertijd apart, zodat Jonas ze kan nakijken. Een fout daar betekent dat Sarah te laat komt.
6. **Geheimen.** De uitrol verwacht `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ANTHROPIC_API_KEY`, `DIENST_GEHEIM` en `RIJ_NAAM` in de omgeving `productie`. Kwam er een geheim bij in de code, zeg dan dat Jonas het daar moet zetten.
7. **Verslag.** Geef Jonas een korte lijst: wat slaagde, wat niet, en of hij kan uitrollen. Na de uitrol: de leesproef met `/shift-parser-check` vanaf zijn laptop (een cloudsessie bereikt `*.workers.dev` niet), en een regel in `progress.md`.
