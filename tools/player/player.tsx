// The Studio player: runs a catalog mini app in the browser, for the live preview on
// studio.mosaipy.com (/play/<id>). React Native becomes react-native-web; the "mosaipy"
// module is imitated: real time and screen size, Rome as the location, storage kept in the
// page, sounds and hardware doing nothing. The mini app's compiled code (the same bundle the
// tablets get) is in the page as JSON, under <script id="bundle">.

import * as React from "react";
import * as JsxRuntime from "react/jsx-runtime";
import { createRoot } from "react-dom/client";
import * as RNW from "react-native-web";

const { useEffect, useState, useSyncExternalStore } = React;

// ---------------------------------------------------------------- the stage size

let stage = { width: 1280, height: 800 };
const stageWatchers = new Set<() => void>();
function setStage(w: number, h: number) {
  if (w === stage.width && h === stage.height) return;
  stage = { width: w, height: h };
  stageWatchers.forEach((f) => f());
}
const useStage = () => useSyncExternalStore((f) => (stageWatchers.add(f), () => stageWatchers.delete(f)), () => stage);

// ---------------------------------------------------------------- mosaipy, imitated

function useNow(everyMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), Math.max(250, everyMs));
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
function useScreen() {
  const s = useStage();
  return { width: s.width, height: s.height, landscape: s.width > s.height, name: "Studio", code: "DEMO-0000" };
}
const useLocation = () => ({ latitude: 41.9028, longitude: 12.4964 });
const useBattery = () => ({ level: 1, charging: true, batteryLevel: 1 });

const memory = new Map<string, string>();
const storage = {
  list: async (prefix = "") => [...memory.keys()].filter((k) => k.startsWith(prefix)),
  get: async (key: string) => (memory.has(key) ? memory.get(key)! : null),
  set: async (key: string, value: string) => void memory.set(key, String(value)),
  remove: async (key: string) => void memory.delete(key),
};

const listeners = new Set<(d: any) => void>();
const messages = {
  listen: (fn: (d: any) => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  publish: () => {},
};
/** From the page's message box (and from the window, for the detail page). */
function deliver(text: string) {
  let data: any = text;
  try { data = JSON.parse(text); } catch {}
  listeners.forEach((f) => { try { f(data); } catch {} });
}

// Anything else: functions that do nothing and answer null, at any depth.
function nothing(): any {
  const f: any = () => Promise.resolve(null);
  return new Proxy(f, {
    get: (_t, key) => (key === "then" ? undefined : key === Symbol.toPrimitive ? () => "" : nothing()),
    apply: () => Promise.resolve(null),
  });
}
const Blank = () => null;
const network = new Proxy({ fetch: (...a: any[]) => (fetch as any)(...a), WebSocket: (globalThis as any).WebSocket }, { get: (t: any, k) => (k in t ? t[k] : nothing()) });
const sound = new Proxy({}, { get: () => () => true });

const mosaipy: any = new Proxy(
  {
    useNow, useScreen, useLocation, useBattery, storage, messages, network, sound,
    Video: Blank, video: nothing(), NativeView: Blank,
    base64: { encode: (s: string) => btoa(s), decode: (s: string) => atob(s) },
    cameraUrl: () => null,
  },
  { get: (t: any, k) => (k in t ? t[k] : nothing()) },
);

const MODULES: Record<string, unknown> = {
  react: React,
  "react/jsx-runtime": JsxRuntime,
  "react-native": RNW,
  mosaipy,
  "mosaipy/native": nothing(),
  "expo-device": { deviceName: "Studio", modelName: "Browser", manufacturer: "Mosaipy" },
  "expo-location": nothing(),
  "expo-battery": nothing(),
  "react-native-webview": { default: Blank, WebView: Blank },
};

// ---------------------------------------------------------------- running it

function load(): React.ComponentType | null {
  const code = JSON.parse(document.getElementById("bundle")!.textContent || '""');
  const module = { exports: {} as any };
  const require = (name: string) => {
    if (name in MODULES) return MODULES[name];
    throw new Error(`module not available in the preview: ${name}`);
  };
  // The reviewed catalog code, in a sandboxed frame of its own (see studio-site.mjs).
  new Function("module", "exports", "require", code)(module, module.exports, require);
  const x = module.exports;
  return x?.default || (typeof x === "function" ? x : null);
}

class Catch extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: any) { return { error: String(e?.message || e) }; }
  render() {
    if (this.state.error) return React.createElement("div", { className: "err" }, this.state.error);
    return this.props.children;
  }
}

function Stage({ App }: { App: React.ComponentType }) {
  // 16:10, as large as the window allows.
  const fit = () => {
    const w = Math.min(window.innerWidth, (window.innerHeight - 64) * 1.6);
    setStage(Math.round(w), Math.round(w / 1.6));
  };
  useEffect(() => {
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const s = useStage();
  return React.createElement(
    "div",
    { className: "stage", style: { width: s.width, height: s.height } },
    React.createElement(RNW.View, { style: { flex: 1, overflow: "hidden" } }, React.createElement(Catch, null, React.createElement(App))),
  );
}

try {
  const App = load();
  if (!App) throw new Error("no default export");
  createRoot(document.getElementById("root")!).render(React.createElement(Stage, { App }));
} catch (e: any) {
  document.getElementById("root")!.innerHTML = `<div class="err">${String(e?.message || e).replace(/[<&]/g, "")}</div>`;
}

const form = document.getElementById("send") as HTMLFormElement | null;
form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const input = form.querySelector("input")!;
  if (input.value.trim()) deliver(input.value.trim());
});
window.addEventListener("message", (e) => { if (typeof e.data?.mosaipyMessage === "string") deliver(e.data.mosaipyMessage); });
