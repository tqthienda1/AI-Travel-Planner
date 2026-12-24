import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { protocol } from "./study.mjs";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const cases = JSON.parse(read("requests.json"));
const inline = (file) => read(file).replace(/^export /gm, "");
const html = read("runner.html")
  .replace("/* STUDY */", () => inline("study.mjs"))
  .replace("/* REQUESTS */[]", () => JSON.stringify(cases).replaceAll("<", "\\u003c"))
  .replace(
    "/* RUNNER */",
    () => `${inline("runner.mjs")}\nmount(cases,{analyze,report,launch,median});`,
  );
const out = resolve(process.argv[2] ?? "out/pa5");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "PA5-Runner.html"), html);
writeFileSync(join(out, "protocol.md"), `${protocol(cases)}\n`);
writeFileSync(join(out, "README.md"), read("README.md"));
console.log("Open", join(out, "PA5-Runner.html"));
