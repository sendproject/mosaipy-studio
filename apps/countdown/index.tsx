// Countdown: days, hours, minutes and seconds to an event, on bright cards with confetti.
// Without settings it counts to the next New Year. Set it with a message from the account:
//   {"title": "Summer sale", "date": "2027-06-01T09:00"}
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

const TEXTS: Record<string, { newYear: string; units: [string, string, string, string]; done: string; to: string }> = {
  en: { newYear: "New Year", units: ["days", "hours", "minutes", "seconds"], done: "It's today!", to: "Countdown to" },
  it: { newYear: "Capodanno", units: ["giorni", "ore", "minuti", "secondi"], done: "È oggi!", to: "Mancano a" },
  es: { newYear: "Año Nuevo", units: ["días", "horas", "minutos", "segundos"], done: "¡Es hoy!", to: "Cuenta atrás para" },
  fr: { newYear: "Nouvel An", units: ["jours", "heures", "minutes", "secondes"], done: "C'est aujourd'hui !", to: "Compte à rebours :" },
  de: { newYear: "Neujahr", units: ["Tage", "Stunden", "Minuten", "Sekunden"], done: "Heute ist es so weit!", to: "Noch bis" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;
const KEY = "countdown.target";
const CARDS = ["#ff7a59", "#ffb020", "#3ec28f", "#5b8def"];
const CONFETTI = ["#ff7a59", "#ffb020", "#3ec28f", "#5b8def", "#c86bfa", "#ff5c8a"];

/** "2027-06-01" or "2027-06-01T09:00", read as local time. */
function parseLocal(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(s);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() : NaN;
}

export default function Countdown() {
  const now = useNow(1000);
  const { width, height } = useScreen();
  const [target, setTarget] = useState<{ at: number; title: string } | null>(null);
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setTarget(JSON.parse(x)); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      const at = typeof d?.date === "string" ? parseLocal(d.date) : NaN;
      const next = Number.isFinite(at) ? { at, title: String(d?.title || "").slice(0, 60) } : null;
      setTarget(next);
      storage.set(KEY, next ? JSON.stringify(next) : "").catch(() => {});
    });
  }, []);
  const newYear = new Date(now.getFullYear() + 1, 0, 1).getTime();
  // A chosen date counts until the end of its own day ("It's today!" that day only), then
  // the screen goes back to the New Year.
  const endOfDay = target ? new Date(new Date(target.at).setHours(23, 59, 59, 999)).getTime() : 0;
  const custom = target && now.getTime() <= endOfDay;
  const at = custom ? target!.at : newYear;
  const title = custom ? target!.title : T.newYear;
  const left = Math.max(0, Math.floor((at - now.getTime()) / 1000));
  const parts = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
  const u = Math.min(width / 100, height / 62);
  const card = Math.min(u * 19, (width - u * 16) / 4);
  return (
    <View style={s.screen}>
      {CONFETTI.concat(CONFETTI).map((c, i) => (
        <View key={i} style={{ position: "absolute", left: ((i * 37) % 97) / 100 * width, top: ((i * 53) % 89) / 100 * height, width: u * 1.6, height: u * (i % 2 ? 1.6 : 3.2), borderRadius: u * 0.6, backgroundColor: c, opacity: 0.8, transform: [{ rotate: `${(i * 47) % 180}deg` }] }} />
      ))}
      <Text style={[s.to, { fontSize: u * 3 }]}>{T.to}</Text>
      <Text style={[s.title, { fontSize: u * 7 }]} numberOfLines={1}>{title}</Text>
      {left === 0 ? (
        <Text style={[s.title, { fontSize: u * 10, marginTop: u * 4 }]}>{T.done} 🎉</Text>
      ) : (
        <View style={[s.row, { marginTop: u * 5 }]}>
          {parts.map((n, i) => (
            <View key={i} style={[s.card, { width: card, height: card * 1.05, borderRadius: u * 3.5, marginHorizontal: u * 1.4, backgroundColor: CARDS[i] }]}>
              <Text style={[s.number, { fontSize: card * 0.42 }]}>{i === 0 ? n : (n < 10 ? "0" : "") + n}</Text>
              <Text style={[s.unit, { fontSize: Math.max(12, card * 0.1) }]}>{T.units[i]}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fff7ec", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  to: { color: "#9a7b5a", fontWeight: "600", textTransform: "uppercase", letterSpacing: 2 },
  title: { color: "#3a2a1a", fontWeight: "800", textAlign: "center", paddingHorizontal: 24 },
  row: { flexDirection: "row" },
  card: { alignItems: "center", justifyContent: "center", elevation: 3 },
  number: { color: "#ffffff", fontWeight: "800", fontVariant: ["tabular-nums"] },
  unit: { color: "#ffffffdd", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1 },
});
