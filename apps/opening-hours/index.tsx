// Opening hours: a sign that says Open or Closed by itself, from the hours of the week.
// It tells when the shop closes or opens next, turns amber in the last half hour, and
// lists the week with today marked. Hours past midnight work ("18:00-02:00").
// Set it with a message from the account:
//   {"name": "Bakery Rossi", "note": "Closed for holidays from 10 to 20 August",
//    "hours": {"mon": "08:00-13:00, 15:30-19:30", "tue": "08:00-13:00, 15:30-19:30", "sat": "08:00-13:00", "sun": ""},
//    "closed": ["2026-12-25", "2027-01-01"]}
// A day left out keeps the hours it had; an empty one is a closing day.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

type Texts = {
  open: string; closed: string; closes: (t: string) => string; today: (t: string) => string; tomorrow: (t: string) => string;
  on: (day: string, t: string) => string; within: (d: string) => string; soon: string; shut: string; hours: string; days: string[];
};
const TEXTS: Record<string, Texts> = {
  en: { open: "Open", closed: "Closed", closes: (t) => `Closes at ${t}`, today: (t) => `Opens today at ${t}`, tomorrow: (t) => `Opens tomorrow at ${t}`, on: (d, t) => `Opens on ${d} at ${t}`, within: (d) => `in ${d}`, soon: "Closing soon", shut: "Closed", hours: "Opening hours", days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] },
  it: { open: "Aperto", closed: "Chiuso", closes: (t) => `Chiude alle ${t}`, today: (t) => `Apre oggi alle ${t}`, tomorrow: (t) => `Apre domani alle ${t}`, on: (d, t) => `Apre ${d.toLowerCase()} alle ${t}`, within: (d) => `tra ${d}`, soon: "Chiude tra poco", shut: "Chiuso", hours: "Orari di apertura", days: ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"] },
  es: { open: "Abierto", closed: "Cerrado", closes: (t) => `Cierra a las ${t}`, today: (t) => `Abre hoy a las ${t}`, tomorrow: (t) => `Abre mañana a las ${t}`, on: (d, t) => `Abre el ${d.toLowerCase()} a las ${t}`, within: (d) => `en ${d}`, soon: "Cierra pronto", shut: "Cerrado", hours: "Horario", days: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] },
  fr: { open: "Ouvert", closed: "Fermé", closes: (t) => `Ferme à ${t}`, today: (t) => `Ouvre aujourd'hui à ${t}`, tomorrow: (t) => `Ouvre demain à ${t}`, on: (d, t) => `Ouvre ${d.toLowerCase()} à ${t}`, within: (d) => `dans ${d}`, soon: "Ferme bientôt", shut: "Fermé", hours: "Horaires d'ouverture", days: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"] },
  de: { open: "Geöffnet", closed: "Geschlossen", closes: (t) => `Schließt um ${t}`, today: (t) => `Öffnet heute um ${t}`, tomorrow: (t) => `Öffnet morgen um ${t}`, on: (d, t) => `Öffnet am ${d} um ${t}`, within: (d) => `in ${d}`, soon: "Schließt bald", shut: "Geschlossen", hours: "Öffnungszeiten", days: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// A range is [from, to] in minutes from midnight; "to" goes past 1440 when it closes after midnight.
type Range = [number, number];
type Saved = { name: string; note: string; week: Range[][]; closed: string[] };
const KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const WORK: Range[] = [[540, 780], [900, 1140]];
const START: Saved = { name: "", note: "", week: [[], WORK, WORK, WORK, WORK, WORK, [[540, 780]]], closed: [] };
const KEY = "opening-hours.saved";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const stamp = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clock = (m: number) => `${Math.floor(m / 60) % 24}:${two(m % 60)}`;
const lasting = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 60)} h`);

function minutes(x: string): number | null {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*$/.exec(x);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2] || 0);
  return h <= 24 && min < 60 ? h * 60 + min : null;
}
/** "08:00-13:00, 15:30-19:30" (or a list of them) as ranges, in order. */
function ranges(x: any): Range[] {
  const parts: any[] = Array.isArray(x) ? x : typeof x === "string" ? x.split(",") : [];
  const out: Range[] = [];
  for (const p of parts) {
    if (typeof p !== "string") continue;
    const [a, b] = p.split("-").map(minutes);
    if (a == null || b == null) continue;
    out.push([a, b <= a ? b + 1440 : b]);
  }
  return out.sort((p, q) => p[0] - q[0]).slice(0, 3);
}

type Status = { open: true; until: number; left: number } | { open: false; at: number | null; days: number; weekday: number; left: number };
function status(saved: Saved, now: Date): Status {
  const min = now.getHours() * 60 + now.getMinutes();
  const day = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
  const of = (d: Date): Range[] => (saved.closed.includes(stamp(d)) ? [] : saved.week[d.getDay()] || []);
  // Still open from last night (18:00-02:00, and it is 01:00)?
  for (const [a, b] of of(day(-1))) if (min + 1440 >= a && min + 1440 < b) return { open: true, until: b, left: b - 1440 - min };
  for (const [a, b] of of(now)) if (min >= a && min < b) return { open: true, until: b, left: b - min };
  for (let i = 0; i < 8; i++) {
    const d = day(i);
    for (const [a] of of(d)) if (i > 0 || a > min) return { open: false, at: a, days: i, weekday: d.getDay(), left: i * 1440 + a - min };
  }
  return { open: false, at: null, days: 0, weekday: 0, left: 0 };
}

export default function OpeningHours() {
  const now = useNow(10_000);
  const { width, height, name: screenName } = useScreen();
  const [saved, setSaved] = useState<Saved>(START);
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        const week = s.week.slice();
        if (d.hours && typeof d.hours === "object") KEYS.forEach((k, i) => { if (d.hours[k] !== undefined) week[i] = ranges(d.hours[k]); });
        const next: Saved = {
          name: typeof d.name === "string" ? d.name.slice(0, 40) : s.name,
          note: typeof d.note === "string" ? d.note.slice(0, 120) : s.note,
          week,
          closed: Array.isArray(d.closed) ? d.closed.filter((c: any) => typeof c === "string").slice(0, 60) : s.closed,
        };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);

  const st = status(saved, now);
  const soon = st.open && st.left <= 30;
  const colour = st.open ? (soon ? "#c97a12" : "#1b8257") : "#2a2c33";
  const side = width > height * 1.15;
  const u = Math.min(width / 100, height / 62) * (side ? 1 : 1.25);
  const line = st.open
    ? T.closes(clock(st.until))
    : st.at == null ? "" : st.days === 0 ? T.today(clock(st.at)) : st.days === 1 ? T.tomorrow(clock(st.at)) : T.on(T.days[st.weekday], clock(st.at));
  const within = st.open || (st.at != null && st.left < 1440) ? T.within(lasting(st.left)) : "";
  const today = now.getDay();
  const word = st.open ? T.open : T.closed;
  // The word as large as the sign allows: a bold letter is about 0.62 of its size wide.
  const wordSize = Math.min(u * 13, ((side ? width * 0.58 : width) - u * 17.4) / (word.length * 0.62));
  const shutToday = saved.closed.includes(stamp(now));

  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column" }]}>
      <View style={[s.sign, { backgroundColor: colour, flex: side ? 58 : 50, padding: u * 6 }]}>
        <Text style={[s.name, { fontSize: u * 3.2 }]} numberOfLines={1}>{saved.name || screenName || T.hours}</Text>
        <View>
          <View style={s.wordRow}>
            <View style={{ width: u * 3, height: u * 3, borderRadius: u * 1.5, marginRight: u * 2.4, backgroundColor: st.open ? "#b9f5cf" : "#f0555a" }} />
            <Text style={[s.word, { fontSize: wordSize }]} numberOfLines={1}>{word}</Text>
          </View>
          <Text style={[s.line, { fontSize: u * 4.2, marginTop: u * 1.5 }]}>{soon ? T.soon : line}</Text>
          {within ? <Text style={[s.within, { fontSize: u * 2.8, marginTop: u * 0.6 }]}>{soon ? `${line} · ${within}` : within}</Text> : null}
        </View>
        <Text style={[s.note, { fontSize: u * 2.5 }]} numberOfLines={3}>{saved.note}</Text>
      </View>
      <View style={[s.week, { flex: side ? 42 : 50, paddingHorizontal: u * 4.5, paddingVertical: u * 4 }]}>
        <Text style={[s.heading, { fontSize: u * 2.1, marginBottom: u * 1.6 }]}>{T.hours}</Text>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const list = d === today && shutToday ? [] : saved.week[d] || [];
          const on = d === today;
          return (
            <View key={d} style={[s.row, { borderRadius: u * 1.4, paddingHorizontal: u * 2, backgroundColor: on ? "#ffffff" : "transparent" }, on && s.rowOn]}>
              <Text style={[s.day, { fontSize: u * 2.4, marginRight: u * 1.5, color: on ? "#1c1d21" : "#5c5a55", fontWeight: on ? "800" : "600" }]} numberOfLines={1}>{T.days[d]}</Text>
              <View style={s.times}>
                {list.length ? list.map(([a, b], i) => (
                  <Text key={i} style={[s.time, { fontSize: u * (list.length > 1 ? 2.1 : 2.4), color: on ? "#1c1d21" : "#5c5a55", fontWeight: on ? "700" : "500" }]} numberOfLines={1}>{`${clock(a)} – ${clock(b)}`}</Text>
                )) : <Text style={[s.time, { fontSize: u * 2.4, color: "#b0463f", fontWeight: "600" }]}>{T.shut}</Text>}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f4f1ea" },
  sign: { justifyContent: "space-between" },
  name: { color: "#ffffff", opacity: 0.85, fontWeight: "700", textTransform: "uppercase", letterSpacing: 2 },
  wordRow: { flexDirection: "row", alignItems: "center" },
  word: { color: "#ffffff", fontWeight: "900", flexShrink: 1 },
  line: { color: "#ffffff", fontWeight: "700" },
  within: { color: "#ffffff", opacity: 0.75, fontWeight: "600" },
  note: { color: "#ffffff", opacity: 0.8, fontWeight: "500" },
  week: { justifyContent: "center" },
  heading: { color: "#8c887f", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.6 },
  row: { flex: 1, maxHeight: 96, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowOn: { elevation: 2 },
  day: { flex: 1 },
  times: { alignItems: "flex-end" },
  time: { fontVariant: ["tabular-nums"] },
});
