// PostToolUse: draai de tests na een wijziging aan code of tests in src/, test/ of config/.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
const input = JSON.parse(readFileSync(0, "utf8"));
const p = String(input.tool_input?.file_path ?? "").replace(/\\/g, "/");
const dir = (process.env.CLAUDE_PROJECT_DIR ?? process.cwd()).replace(/\\/g, "/");
const rel = p.startsWith(dir + "/") ? p.slice(dir.length + 1) : p;
if (!/^(src|test|config)\//.test(rel)) process.exit(0);
if (!/\.(m?[jt]sx?|json)$/.test(rel)) process.exit(0);
let cmd = null;
const pkg = join(dir, "package.json");
if (existsSync(pkg) && JSON.parse(readFileSync(pkg, "utf8")).scripts?.test) cmd = "npm test --silent";
else if (existsSync(join(dir, "Package.swift"))) cmd = "swift test";
else if (existsSync(join(dir, "pyproject.toml")) || existsSync(join(dir, "pytest.ini"))) cmd = "python -m pytest -q";
if (!cmd) process.exit(0); // nog geen testsuite
const r = spawnSync(cmd, { cwd: dir, shell: true, encoding: "utf8", timeout: 120000 });
if (r.status !== 0) {
  console.error(`Tests falen na wijziging aan ${p}:\n${(r.stdout + r.stderr).slice(-3000)}`);
  process.exit(2);
}
