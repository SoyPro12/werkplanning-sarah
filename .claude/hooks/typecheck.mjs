// PostToolUse: draai de typecontrole na een wijziging aan een TypeScript-bestand.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
const input = JSON.parse(readFileSync(0, "utf8"));
const p = String(input.tool_input?.file_path ?? "").replace(/\\/g, "/");
if (!/\.m?ts$/.test(p) || /(^|\/)(node_modules|\.claude)\//.test(p)) process.exit(0);
const dir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const r = spawnSync("npm run typecheck --silent", { cwd: dir, shell: true, encoding: "utf8", timeout: 120000 });
if (r.status !== 0) {
  console.error(`Typecontrole faalt na wijziging aan ${p}:\n${(r.stdout + r.stderr).slice(-3000)}`);
  process.exit(2);
}
