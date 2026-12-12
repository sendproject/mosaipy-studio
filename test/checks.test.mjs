// node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { transform } from "esbuild";
import { checkCode } from "../tools/checks.mjs";

const compile = async (src) => (await transform(src, { loader: "tsx", format: "cjs", platform: "neutral", target: "es2016", jsx: "automatic", minify: true })).code;
const problems = async (body, uses = []) => {
  const src = `import React from "react";\nimport { Text } from "react-native";\nconst n1 = Date.now();\nexport default function App() {\n${body}\n  return <Text>hi</Text>;\n}\n`;
  return checkCode(src, await compile(src), uses);
};

test("a plain mini app has no problems", async () => {
  assert.deepEqual(await problems("  const [n] = React.useState(1);"), []);
});

test("the network has to be declared, however it is reached", async () => {
  for (const body of [
    '  fetch("https://example.com");',
    "  const f = fetch; f(url);",
    "  new XMLHttpRequest();",
    '  new WebSocket("ws://example.com");',
    '  new EventSource("/x");',
    '  const u = "http://example.com/a.png";',
  ]) {
    assert.ok((await problems(body)).some((p) => p.includes('add "network"')), body);
    assert.ok(!(await problems(body, ["network"])).some((p) => p.includes('add "network"')), body);
  }
});

test("names written in pieces are found in the compiled code", async () => {
  const hidden = await problems('  globalThis["fet" + "ch"]("x");');
  assert.ok(hidden.some((p) => p.includes('add "network"')));
  assert.ok(hidden.some((p) => p.includes("globalThis")));
  assert.ok((await problems('  const x = "XMLHttp" + "Request";')).some((p) => p.includes('add "network"')));
});

test("an address built from character codes is still an address", async () => {
  // "https://" from fixed numbers: the compiler works it out, and the network shows.
  const built = await problems("  const u = String.fromCharCode(104, 116, 116, 112, 115, 58, 47, 47) + 'example.com/a.png';");
  assert.ok(built.some((p) => p.includes('add "network"')), JSON.stringify(built));
});

test("code made at run time and indirect access are refused, declared or not", async () => {
  const all = ["network", "native", "install", "storage", "files"];
  for (const body of [
    '  eval("1");',
    '  (0, eval)("1");',
    '  const e = "ev" + "al"; globalThis[e]("1");',
    '  new Function("return 1")();',
    '  Function("return 1")();',
    '  (() => {}).constructor("return 1")();',
    '  (() => {})["constructor"]("return 1")();',
    '  (() => {})["con" + "structor"]("return 1")();',
    '  global["x"];',
    "  global.fetch;",
    '  window["x"];',
    '  self["x"];',
    '  Reflect.get(Object, "x");',
    "  new Proxy({}, {});",
    "  const u = String.fromCharCode(...[104, 116].map((n) => n + n1));",
    "  const u = String.fromCodePoint(104);",
    '  const u = atob("aHR0cA==");',
  ]) assert.ok((await problems(body, all)).some((p) => p.includes("not allowed")), body);
});

test("words in comments and texts are not mistaken for code", async () => {
  assert.deepEqual(await problems('  // for a shop window, global news\n  const t = "the window is open, a global view of yourself";'), []);
  assert.deepEqual(await problems("  // we don't fetch anything here, no eval, no Proxy, no XMLHttpRequest\n  /* Reflect on it */"), []);
});
