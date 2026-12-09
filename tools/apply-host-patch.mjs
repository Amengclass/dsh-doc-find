#!/usr/bin/env node
/**
 * Patch the installed dsh document-preview bundle so @aico/dsh-doc-find can
 * search rendered HTML:
 *
 * 1. Interactive HTML (`sandbox="allow-scripts"`): the generated iframe gets a
 *    small postMessage find protocol (`html-find-protocol.js`); the parent page
 *    cannot read the opaque-origin document, so the iframe searches itself.
 * 2. Static HTML (`sandbox=""`): the sandbox is relaxed to `allow-same-origin`
 *    (scripts stay disabled, CSP keeps `script-src 'none'`), so the parent can
 *    read and highlight the rendered document directly.
 * 3. The bundle sets `window.__dshHtmlFind = true`, which the plugin checks
 *    before taking Ctrl+F over an iframe preview.
 *
 * Usage:
 *   node tools/apply-host-patch.mjs [client.js path]
 *   node tools/apply-host-patch.mjs --revert [client.js path]
 *
 * dsh upgrades replace this bundle; re-run the script afterwards.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CLIENT =
  "D:/enviroment/nodejs/node_global/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-client-ui-sidebar-documentpreview/lib/client.js";

const args = process.argv.slice(2);
const revert = args.includes("--revert");
const target = args.find((value) => !value.startsWith("--")) ?? process.env.DSH_PREVIEW_CLIENT ?? DEFAULT_CLIENT;
const backup = target + ".dsh-doc-find.bak";

if (revert) {
  if (!fs.existsSync(backup)) {
    console.error(`no backup at ${backup}`);
    process.exit(1);
  }
  fs.copyFileSync(backup, target);
  console.log(`restored ${target} from ${backup}`);
  process.exit(0);
}

if (!fs.existsSync(target)) {
  console.error(`not found: ${target}`);
  process.exit(1);
}
if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);

const protocol = fs.readFileSync(path.join(HERE, "html-find-protocol.js"));
const protocolB64 = protocol.toString("base64");

let source = fs.readFileSync(target, "utf8");
const markers = {
  load: "document.open();document.write(html);document.close();",
  sandbox: 'sandbox: ""',
  create: "function createHtmlDocument(bundle) {",
  patched: "window.__dshHtmlFind",
};

// An already-patched file no longer contains the original anchors, so this
// check has to come before the anchor validation.
if (source.includes(markers.patched)) {
  console.log("already patched");
  process.exit(0);
}

for (const [name, marker] of Object.entries(markers)) {
  if (name === "patched") continue;
  const count = source.split(marker).length - 1;
  if (count !== 1) {
    console.error(`expected exactly one "${name}" anchor, found ${count}; aborting`);
    process.exit(1);
  }
}

const inject =
  markers.load +
  "\n" +
  "const findScript=document.createElement('script');" +
  "findScript.textContent=new TextDecoder().decode(Uint8Array.from(atob(\"" +
  protocolB64 +
  "\"),c=>c.charCodeAt(0)));" +
  "(document.body||document.documentElement).appendChild(findScript);";

source = source.replace(markers.load, inject);
source = source.replace(markers.sandbox, 'sandbox: "allow-same-origin"');
source = source.replace(
  markers.create,
  "window.__dshHtmlFind = true;\n\t\t" + markers.create
);

fs.writeFileSync(target, source);
console.log(`patched ${target}`);
console.log(`backup ${backup}`);
