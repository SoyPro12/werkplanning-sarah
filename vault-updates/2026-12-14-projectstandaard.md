# Vault-update Werkplanning Sarah: projectstandaard (2026-12-14)

Gemaakt in een cloud-sessie zonder toegang tot de vault. De eerstvolgende sessie op Jonas' laptop zet dit in `C:\Users\jonas\Obsidian Vault\Obsidian Vault\Werkplanning Sarah\` (volgens "Obsidian-vault bijhouden" in `CLAUDE.md`) en verwijdert dit bestand daarna.

> [!warning] Zet hier geen namen van collega's, geen inhoud van een roosterfoto en niet het adres van de dienst.

## Maak aan als het nog niet bestaat

### `Werkplanning Sarah.md` (hub)

```markdown
---
type: project
project: Werkplanning Sarah
status: actief
repo: https://github.com/SoyPro12/werkplanning-sarah
bijgewerkt: 2026-12-14
---
# Werkplanning Sarah

**Doel**: Zet een foto van Sarah's maandrooster om in items in haar Apple-kalender en zet elke avond haar wekker voor de volgende shift.

**Stack**: Opdracht in de app Opdrachten (Shortcuts) op de iPhone, met een dienst op Cloudflare Workers die de foto twee keer door Claude laat lezen. Kern en lezing in TypeScript zonder netwerk.

**Status**: Dienst uitgerold sinds 14 december 2026 (fase 2). Nog open: kosten per foto meten, proef op Sarah's iPhone, opdracht (fase 3) en wekker-automatisering (fase 4). Zie `task_plan.md`.

## Open punten
- Zie de to-do-lijst in [[Logboek]] van 2026-12-14.

## Notities
- [[Beslissingen]]
- [[Logboek]]
- [[Architectuur]]
```

### `Beslissingen.md`, `Logboek.md`, `Architectuur.md`

Zelfde properties (`type` respectievelijk `beslissingen`, `logboek`, `architectuur`). `Architectuur.md` vul je uit de code en `CLAUDE.md`, met het archify-diagram zodra dat er is.

## Ingang voor `Logboek.md`

```markdown
## 2026-12-14 · Projectstandaard
- `CLAUDE.md` kreeg de secties "Werkinstructies (Fable 5.2)" en "Obsidian-vault bijhouden", volgens de standaard in skills-library (superprompt.md).
- PR: zie de PR "Projectstandaard: Fable-instructies en Obsidian-vault" in SoyPro12/werkplanning-sarah.

## 2026-12-22 · Vaultpad verbeterd
- `CLAUDE.md` wees naar een map `Projecten/` die niet bestaat. Het pad is nu `C:\Users\jonas\Obsidian Vault\Obsidian Vault\Werkplanning Sarah\`.
```

## Ingang voor `Beslissingen.md`

```markdown
## 2026-12-14 · Vault bijhouden per project
- **Wat**: elk project houdt zijn eigen map bij, rechtstreeks in de ene vault, met hub, beslissingen, logboek en architectuur. Cloud-sessies schrijven naar `vault-updates/` in de repo.
- **Waarom**: één plek waar de stand van elk project staat, ook voor sessies zonder context.
- **Afgevallen**: een aparte vault per project; notities alleen in de repo.
```
