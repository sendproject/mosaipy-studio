// Now serving: the queue number, large, with a short sound and a pulse when it changes. Tap
// the screen to call the next number, or send a message from the account:
//   {"next": true}     the next number
//   {"number": 42}     a given number
//   {"desk": "Desk 2"} what to show under the number
import { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, Animated } from "react-native";
import { useScreen, messages, storage, sound } from "mosaipy";

const TEXTS: Record<string, { serving: string; tap: string }> = {
  en: { serving: "Now serving", tap: "Tap the screen to call the next number" },
  it: { serving: "Stiamo servendo il numero", tap: "Tocca lo schermo per chiamare il numero successivo" },
  es: { serving: "Atendiendo al número", tap: "Toca la pantalla para llamar al siguiente número" },
  fr: { serving: "Nous servons le numéro", tap: "Touchez l'écran pour appeler le numéro suivant" },
  de: { serving: "Wir bedienen Nummer", tap: "Bildschirm antippen, um die nächste Nummer aufzurufen" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;
const KEY = "queue.state";

export default function Queue() {
  const { width, height } = useScreen();
  const [state, setState] = useState({ number: 1, desk: "" });
  const pulse = useRef(new Animated.Value(1)).current;
  const call = (next: { number: number; desk: string }) => {
    setState(next);
    storage.set(KEY, JSON.stringify(next)).catch(() => {});
    try { sound.tone("beep", 250); } catch {}
    pulse.setValue(1.12);
    Animated.spring(pulse, { toValue: 1, friction: 4, useNativeDriver: true }).start();
  };
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setState(JSON.parse(x)); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      const cur = latest.current;
      if (d?.next) call({ ...cur, number: (cur.number % 999) + 1 });
      else if (Number.isInteger(d?.number) && d.number >= 0 && d.number < 10000) call({ ...cur, number: d.number });
      if (typeof d?.desk === "string") setState((s) => { const n = { ...s, desk: d.desk.slice(0, 30) }; storage.set(KEY, JSON.stringify(n)).catch(() => {}); return n; });
    });
  }, []);
  const u = Math.min(width / 100, height / 62);
  const circle = Math.min(width, height) * 0.62;
  return (
    <Pressable style={s.screen} onPress={() => call({ ...state, number: (state.number % 999) + 1 })}>
      <View style={[s.blob, { width: u * 60, height: u * 60, borderRadius: u * 30, left: -u * 20, top: -u * 25, backgroundColor: "#ffd166" }]} />
      <View style={[s.blob, { width: u * 50, height: u * 50, borderRadius: u * 25, right: -u * 15, bottom: -u * 20, backgroundColor: "#06d6a0" }]} />
      <Text style={[s.label, { fontSize: u * 3.4, marginBottom: u * 2 }]}>{T.serving}</Text>
      <Animated.View style={[s.circle, { width: circle, height: circle, borderRadius: circle / 2, transform: [{ scale: pulse }] }]}>
        <Text style={[s.number, { fontSize: circle * (state.number > 99 ? 0.38 : 0.5) }]}>{state.number}</Text>
        {state.desk ? <Text style={[s.desk, { fontSize: u * 3.4 }]}>{state.desk}</Text> : null}
      </Animated.View>
      <Text style={[s.hint, { fontSize: u * 1.9, marginTop: u * 2.5 }]}>{T.tap}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#118ab2", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  blob: { position: "absolute", opacity: 0.35 },
  label: { color: "#ffffff", fontWeight: "700", textTransform: "uppercase", letterSpacing: 2 },
  circle: { backgroundColor: "#ffffff", alignItems: "center", justifyContent: "center", elevation: 8 },
  number: { color: "#073b4c", fontWeight: "800", fontVariant: ["tabular-nums"] },
  desk: { color: "#118ab2", fontWeight: "700", marginTop: -8 },
  hint: { color: "#d8f3ff" },
});
