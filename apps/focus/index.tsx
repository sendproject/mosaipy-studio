// Focus: work in rounds, with a pause after each one and a longer pause at the end of the
// set (the tomato method: 25 minutes of work, 5 of pause, four rounds). The screen fills
// with colour as the time goes, two beeps mark every change, and the next part starts by
// itself. It goes on after a restart of the tablet.
// The lengths can be changed with a message from the account (minutes):
//   {"focus": 25, "break": 5, "long": 15, "rounds": 4}
import { useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage, sound } from "mosaipy";

type Phase = "focus" | "break" | "long";
type Texts = { focus: string; break: string; long: string; start: string; pause: string; skip: string; reset: string; round: (n: number, of: number) => string };
const TEXTS: Record<string, Texts> = {
  en: { focus: "Focus", break: "Break", long: "Long break", start: "Start", pause: "Pause", skip: "Skip", reset: "Start over", round: (n, of) => `Round ${n} of ${of}` },
  it: { focus: "Concentrazione", break: "Pausa", long: "Pausa lunga", start: "Avvia", pause: "Ferma", skip: "Salta", reset: "Da capo", round: (n, of) => `Giro ${n} di ${of}` },
  es: { focus: "Concentración", break: "Descanso", long: "Descanso largo", start: "Iniciar", pause: "Pausar", skip: "Saltar", reset: "Desde el principio", round: (n, of) => `Ronda ${n} de ${of}` },
  fr: { focus: "Concentration", break: "Pause", long: "Longue pause", start: "Démarrer", pause: "Arrêter", skip: "Passer", reset: "Recommencer", round: (n, of) => `Tour ${n} sur ${of}` },
  de: { focus: "Konzentration", break: "Pause", long: "Lange Pause", start: "Start", pause: "Anhalten", skip: "Überspringen", reset: "Von vorn", round: (n, of) => `Runde ${n} von ${of}` },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// left: seconds left while stopped; end: when the part ends (ms) while running; total: the
// seconds the part in course was started with; lengths in minutes.
type State = { phase: Phase; round: number; left: number; total: number; end: number | null; focus: number; break: number; long: number; rounds: number };
const START: State = { phase: "focus", round: 1, left: 25 * 60, total: 25 * 60, end: null, focus: 25, break: 5, long: 15, rounds: 4 };
const KEY = "focus.state";
const COLOURS: Record<Phase, { bg: string; fill: string; soft: string }> = {
  focus: { bg: "#3a1614", fill: "#c8402f", soft: "#ffd3cb" },
  break: { bg: "#0f2f2c", fill: "#1f8f83", soft: "#c5f1ea" },
  long: { bg: "#15233f", fill: "#3568c9", soft: "#d2e0fb" },
};
const two = (n: number) => (n < 10 ? "0" : "") + n;
const length = (s: State, phase: Phase) => s[phase] * 60;
/** The part that comes after the one of `s`, stopped at its start. */
function following(s: State): State {
  if (s.phase !== "focus") return { ...s, phase: "focus", round: s.phase === "long" ? 1 : s.round + 1, left: length(s, "focus"), total: length(s, "focus"), end: null };
  const phase: Phase = s.round >= s.rounds ? "long" : "break";
  return { ...s, phase, left: length(s, phase), total: length(s, phase), end: null };
}

export default function Focus() {
  const now = useNow(250);
  const { width, height } = useScreen();
  const [state, setState] = useState<State>(START);
  const handled = useRef<number | null>(null);
  const change = (f: (s: State) => State) => setState((s) => {
    const next = f(s);
    storage.set(KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setState((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      const minutes = (x: any, old: number, most: number) => (Number(x) >= 1 && Number(x) <= most ? Math.round(Number(x)) : old);
      change((s) => {
        const next = { ...s, focus: minutes(d.focus, s.focus, 180), break: minutes(d.break, s.break, 60), long: minutes(d.long, s.long, 120), rounds: minutes(d.rounds, s.rounds, 12) };
        // New lengths apply at once to a part that isn't running; a running one ends as it was started.
        return next.end === null ? { ...next, round: Math.min(next.round, next.rounds), left: length(next, next.phase), total: length(next, next.phase) } : next;
      });
    });
  }, []);

  const running = state.end !== null;
  const left = running ? Math.max(0, Math.ceil((state.end! - now.getTime()) / 1000)) : state.left;
  // At zero: two beeps and the next part starts by itself. If the tablet was off and the
  // time ran out long ago, the next part waits for a touch instead.
  useEffect(() => {
    if (!running || left > 0 || handled.current === state.end) return;
    handled.current = state.end;
    const late = Date.now() - state.end! > 60_000;
    if (!late) sound.tone("alert", 1500);
    change((s) => {
      const next = following(s);
      return late ? next : { ...next, end: Date.now() + next.left * 1000 };
    });
  }, [running, left]);

  const toggle = () => change((s) => (s.end !== null
    ? { ...s, end: null, left: Math.max(1, Math.ceil((s.end - Date.now()) / 1000)) }
    : { ...s, end: Date.now() + s.left * 1000 }));
  const skip = () => change((s) => following(s));
  const reset = () => change((s) => ({ ...s, phase: "focus", round: 1, left: length(s, "focus"), total: length(s, "focus"), end: null }));

  const c = COLOURS[state.phase];
  const total = Math.max(state.total || length(state, state.phase), left);
  const done = total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0;
  const u = Math.min(width / 100, height / 62) * (width > height ? 1 : 1.3);
  const label = T[state.phase];

  return (
    <View style={[s.screen, { backgroundColor: c.bg }]}>
      {/* The colour rises from the bottom as the part goes on. */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: height * done, backgroundColor: c.fill }} />
      <View style={s.centre}>
        <Text style={[s.phase, { fontSize: u * (label.length > 11 ? 3.6 : 4.4), color: c.soft }]}>{label}</Text>
        <Text style={[s.time, { fontSize: u * 24, lineHeight: u * 27 }]}>{two(Math.floor(left / 60))}:{two(left % 60)}</Text>
        <View style={[s.dots, { marginTop: u * 0.5 }]}>
          {Array.from({ length: state.rounds }, (_, i) => {
            const past = i + 1 < state.round || (i + 1 === state.round && state.phase !== "focus");
            const on = i + 1 === state.round && state.phase === "focus";
            return <View key={i} style={{ width: u * (on ? 5 : 2.2), height: u * 2.2, borderRadius: u * 1.1, marginHorizontal: u * 0.7, backgroundColor: past || on ? "#ffffff" : "rgba(255,255,255,0.28)" }} />;
          })}
        </View>
        <Text style={[s.round, { fontSize: u * 2.3, marginTop: u * 1.4, color: c.soft }]}>{T.round(state.round, state.rounds)}</Text>
        <View style={[s.actions, { marginTop: u * 4 }]}>
          <TouchableOpacity activeOpacity={0.7} onPress={reset} style={[s.small, { height: u * 8, borderRadius: u * 4, paddingHorizontal: u * 3.4, marginHorizontal: u }]}>
            <Text style={[s.smallText, { fontSize: u * 2.3 }]} numberOfLines={1}>{T.reset}</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.7} onPress={toggle} style={[s.go, { height: u * 10, borderRadius: u * 5, minWidth: u * 30, paddingHorizontal: u * 4, marginHorizontal: u }]}>
            <Text style={[s.goText, { fontSize: u * 3.4, color: c.bg }]} numberOfLines={1}>{running ? T.pause : T.start}</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.7} onPress={skip} style={[s.small, { height: u * 8, borderRadius: u * 4, paddingHorizontal: u * 3.4, marginHorizontal: u }]}>
            <Text style={[s.smallText, { fontSize: u * 2.3 }]} numberOfLines={1}>{T.skip}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  centre: { flex: 1, alignItems: "center", justifyContent: "center" },
  phase: { fontWeight: "800", textTransform: "uppercase", letterSpacing: 3 },
  time: { color: "#ffffff", fontWeight: "200", fontVariant: ["tabular-nums"] },
  dots: { flexDirection: "row", alignItems: "center" },
  round: { fontWeight: "600" },
  actions: { flexDirection: "row", alignItems: "center" },
  go: { backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", elevation: 3 },
  goText: { fontWeight: "800" },
  small: { backgroundColor: "rgba(0,0,0,0.28)", alignItems: "center", justifyContent: "center" },
  smallText: { color: "#ffffff", fontWeight: "700" },
});
