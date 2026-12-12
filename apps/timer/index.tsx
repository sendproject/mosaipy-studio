// Kitchen timer: tap a time, tap Start. A ring of sixty marks empties as the time runs, and
// at the end the tablet rings until someone touches it. Tapping a time again adds it on top
// (5 + 5 = 10 minutes). The timer goes on after a restart of the tablet.
// The six times can be changed with a message from the account (minutes):
//   {"minutes": [1, 3, 5, 10, 15, 30]}
import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage, sound } from "mosaipy";

const TEXTS: Record<string, { start: string; pause: string; reset: string; done: string; stop: string; pick: string; min: string }> = {
  en: { start: "Start", pause: "Pause", reset: "Reset", done: "Time's up!", stop: "Touch to stop", pick: "Pick a time", min: "min" },
  it: { start: "Avvia", pause: "Pausa", reset: "Azzera", done: "Tempo scaduto!", stop: "Tocca per fermare", pick: "Scegli un tempo", min: "min" },
  es: { start: "Iniciar", pause: "Pausa", reset: "Reiniciar", done: "¡Tiempo!", stop: "Toca para parar", pick: "Elige un tiempo", min: "min" },
  fr: { start: "Démarrer", pause: "Pause", reset: "Remettre à zéro", done: "C'est l'heure !", stop: "Touchez pour arrêter", pick: "Choisissez un temps", min: "min" },
  de: { start: "Start", pause: "Pause", reset: "Zurücksetzen", done: "Zeit ist um!", stop: "Zum Stoppen berühren", pick: "Zeit wählen", min: "Min" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// total: the seconds it was set to; left: seconds left while paused; end: when it ends (ms) while running.
type State = { total: number; left: number; end: number | null; minutes: number[] };
const START: State = { total: 0, left: 0, end: null, minutes: [1, 3, 5, 10, 15, 30] };
const KEY = "timer.state";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const MARKS = Array.from({ length: 60 }, (_, i) => i);

export default function Timer() {
  const now = useNow(250);
  const { width, height } = useScreen();
  const [state, setState] = useState<State>(START);
  const [ringing, setRinging] = useState(false);
  const rang = useRef<number | null>(null);
  const change = (f: (s: State) => State) => setState((s) => {
    const next = f(s);
    storage.set(KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setState((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || !Array.isArray(d.minutes)) return;
      const minutes = d.minutes.map(Number).filter((n: number) => n >= 1 && n <= 600).slice(0, 6);
      if (minutes.length) change((s) => ({ ...s, minutes }));
    });
  }, []);

  const running = state.end !== null;
  const left = running ? Math.max(0, Math.ceil((state.end! - now.getTime()) / 1000)) : state.left;
  // At zero: ring, once for this run, until the screen is touched (or for a minute).
  useEffect(() => {
    if (running && left === 0 && rang.current !== state.end) {
      rang.current = state.end;
      setRinging(true);
      change((s) => ({ ...s, end: null, left: 0, total: 0 }));
    }
  }, [running, left]);
  useEffect(() => {
    if (!ringing) return;
    sound.tone("alarm", 4000);
    const again = setInterval(() => sound.tone("alarm", 4000), 6000);
    const give = setTimeout(() => setRinging(false), 60_000);
    return () => { clearInterval(again); clearTimeout(give); sound.stop(); };
  }, [ringing]);

  const add = (minutes: number) => change((s) => {
    const more = minutes * 60;
    if (s.end !== null) return { ...s, end: s.end + more * 1000, total: s.total + more };
    return { ...s, left: s.left + more, total: s.left + more };
  });
  const toggle = () => change((s) => (s.end !== null
    ? { ...s, end: null, left: Math.max(0, Math.ceil((s.end - Date.now()) / 1000)) }
    : s.left > 0 ? { ...s, end: Date.now() + s.left * 1000 } : s));
  const reset = () => change((s) => ({ ...s, end: null, left: 0, total: 0 }));

  const side = width > height * 1.2;
  const ring = Math.min(side ? width * 0.5 : width * 0.8, height * (side ? 0.84 : 0.5));
  const u = ring / 50;
  const radius = ring / 2 - u * 2;
  const lit = state.total > 0 ? Math.ceil((left / state.total) * 60) : 0;
  const hours = Math.floor(left / 3600);
  const clock = hours ? `${hours}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}` : `${two(Math.floor(left / 60))}:${two(left % 60)}`;
  const flash = ringing && now.getTime() % 1000 < 500;
  const key = side ? Math.min((width * 0.42 - u * 8) / 3, u * 15) : (width - u * 12) / 3;

  if (ringing) {
    return (
      <TouchableOpacity activeOpacity={1} onPress={() => setRinging(false)} style={[s.screen, { backgroundColor: flash ? "#ff6b35" : "#2a1410" }]}>
        <Text style={[s.done, { fontSize: u * 9 }]}>{T.done}</Text>
        <Text style={[s.stop, { fontSize: u * 3 }]}>{T.stop}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column" }]}>
      <View style={{ width: ring, height: ring, alignItems: "center", justifyContent: "center" }}>
        {MARKS.map((i) => {
          const a = (i / 60) * Math.PI * 2;
          const on = i < lit;
          return (
            <View key={i} style={{
              position: "absolute", left: ring / 2 + Math.sin(a) * radius - u * 0.45, top: ring / 2 - Math.cos(a) * radius - u * 1.8,
              width: u * 0.9, height: u * 3.6, borderRadius: u * 0.45, backgroundColor: on ? (left <= 10 && running ? "#ff6b35" : "#ffd166") : "#3a332b",
              transform: [{ rotate: `${i * 6}deg` }],
            }} />
          );
        })}
        <Text style={[s.clock, { fontSize: hours ? u * 9 : u * 12.5, color: left > 0 ? "#fff8ec" : "#6b6157" }]}>{clock}</Text>
        <Text style={[s.hint, { fontSize: u * 2.1 }]}>{state.total > 0 ? `${Math.round(state.total / 60)} ${T.min}` : T.pick}</Text>
      </View>
      <View style={{ width: side ? width * 0.42 : width, alignItems: "center", marginTop: side ? 0 : u * 2 }}>
        <View style={[s.keys, { width: key * 3 + u * 6 }]}>
          {state.minutes.map((m, i) => (
            <TouchableOpacity key={i} activeOpacity={0.7} onPress={() => add(m)} style={[s.key, { width: key, height: key * 0.78, borderRadius: u * 2.4, margin: u }]}>
              <Text style={[s.keyNumber, { fontSize: key * 0.36 }]}>{m}</Text>
              <Text style={[s.keyUnit, { fontSize: key * 0.13 }]}>{T.min}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={[s.actions, { width: key * 3 + u * 6, marginTop: u * 1.5 }]}>
          <TouchableOpacity activeOpacity={0.7} onPress={toggle} style={[s.go, { flex: 2, height: key * 0.62, borderRadius: u * 2.4, margin: u, backgroundColor: running ? "#fff8ec" : left > 0 ? "#ffd166" : "#3a332b" }]}>
            <Text style={[s.goText, { fontSize: key * 0.24, color: left > 0 || running ? "#2a1f14" : "#6b6157" }]}>{running ? T.pause : T.start}</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.7} onPress={reset} style={[s.go, { flex: 1, height: key * 0.62, borderRadius: u * 2.4, margin: u, backgroundColor: "#2e2822" }]}>
            <Text style={[s.goText, { fontSize: key * 0.17, color: "#c9bfb2" }]} numberOfLines={1}>{T.reset}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#1c1814", alignItems: "center", justifyContent: "center" },
  clock: { fontWeight: "300", fontVariant: ["tabular-nums"] },
  hint: { color: "#8f8375", fontWeight: "600", textTransform: "uppercase", letterSpacing: 1.5 },
  keys: { flexDirection: "row", flexWrap: "wrap" },
  key: { backgroundColor: "#2e2822", alignItems: "center", justifyContent: "center" },
  keyNumber: { color: "#fff8ec", fontWeight: "700" },
  keyUnit: { color: "#8f8375", fontWeight: "600", textTransform: "uppercase", letterSpacing: 1 },
  actions: { flexDirection: "row" },
  go: { alignItems: "center", justifyContent: "center" },
  goText: { fontWeight: "800" },
  done: { color: "#fff8ec", fontWeight: "800", textAlign: "center" },
  stop: { color: "#ffd9c7", fontWeight: "600", marginTop: 16 },
});
