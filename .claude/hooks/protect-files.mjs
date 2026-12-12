// PreToolUse: blokkeer bewerken van .env-bestanden en echte roosterfoto's in private/.
import { readFileSync } from "node:fs";
const input = JSON.parse(readFileSync(0, "utf8"));
const p = String(input.tool_input?.file_path ?? input.tool_input?.notebook_path ?? "").replace(/\\/g, "/");
const name = p.split("/").pop() ?? "";
const isEnv = /^\.env(\..+)?$/.test(name) && name !== ".env.example";
const isPrivate = /(^|\/)private\//.test(p);
if (isEnv || isPrivate) {
  console.error(`Geblokkeerd: ${p} is beschermd (${isEnv ? "geheimen in .env" : "echte roosters in private/"}). Vraag Jonas om dit zelf aan te passen.`);
  process.exit(2);
}
