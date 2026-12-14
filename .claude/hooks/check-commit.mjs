// PreToolUse op Bash: houd een `git commit` tegen als er een adres van de dienst
// of een naam klaarstaat. De repo is publiek.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const input = JSON.parse(readFileSync(0, "utf8"));
const cmd = String(input.tool_input?.command ?? "");
if (!/\bgit\b[^|;&]*\bcommit\b/.test(cmd)) process.exit(0);
const dir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
// `git commit -a` en `git add ... && git commit` zetten pas klaar tijdens het commando zelf:
// controleer dan alle bestanden in git, anders alleen wat klaarstaat.
const alles = /\bcommit\b[^|;&]*\s-[a-zA-Z]*a|\bgit\b[^|;&]*\badd\b/.test(cmd);
const args = ["scripts/controleer-geheimen.mjs", ...(alles ? [] : ["--staged"])];
const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8", timeout: 60000 });
if (r.status !== 0) {
  console.error(`Commit tegengehouden:\n${(r.stdout + r.stderr).slice(-3000)}`);
  process.exit(2);
}
