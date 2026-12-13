// Departures: a board with the next buses, trains or shuttles from a timetable you give it,
// in order of time, each with its line, where it goes and how many minutes are left. It
// works without the network: the times are the ones in the timetable, not live ones.
// For a hotel shuttle, the bus stop in front of the shop, the ferry, the school bus.
// Set it with a message from the account (up to twelve lines):
//   {"title": "Piazza Roma", "lines": [
//     {"line": "12", "to": "Central station", "colour": "#e4572e", "times": ["06:10", "06:40", "07:10"]},
//     {"line": "4", "to": "Hospital", "every": 15, "from": "06:00", "until": "23:00", "days": [1, 2, 3, 4, 5]}]}
// A line has either its "times" or one "every" so many minutes between "from" and "until".
// "days" are the days it runs (0 = Sunday); without it, every day.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

type Texts = { title: string; line: string; to: string; time: string; now: string; tomorrow: string; none: string; sample: string[] };
const TEXTS: Record<string, Texts> = {
  en: { title: "Departures", line: "Line", to: "To", time: "Time", now: "now", tomorrow: "tomorrow", none: "No departures in the timetable", sample: ["Central station", "Hospital", "Airport"] },
  it: { title: "Partenze", line: "Linea", to: "Per", time: "Ora", now: "ora", tomorrow: "domani", none: "Nessuna partenza in orario", sample: ["Stazione centrale", "Ospedale", "Aeroporto"] },
  es: { title: "Salidas", line: "Línea", to: "Destino", time: "Hora", now: "ahora", tomorrow: "mañana", none: "No hay salidas en el horario", sample: ["Estación central", "Hospital", "Aeropuerto"] },
  fr: { title: "Départs", line: "Ligne", to: "Vers", time: "Heure", now: "à l'instant", tomorrow: "demain", none: "Aucun départ dans l'horaire", sample: ["Gare centrale", "Hôpital", "Aéroport"] },
  de: { title: "Abfahrten", line: "Linie", to: "Nach", time: "Zeit", now: "jetzt", tomorrow: "morgen", none: "Keine Abfahrten im Fahrplan", sample: ["Hauptbahnhof", "Krankenhaus", "Flughafen"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// times: minutes from midnight, in order; days: the days it runs, empty = every day.
type Line = { line: string; to: string; colour: string; times: number[]; days: number[] };
type Saved = { title: string; lines: Line[]; set: boolean };
const KEY = "departures.saved";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const clock = (m: number) => `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;
const PALETTE = ["#e4572e", "#2e86de", "#17a673", "#a55eea", "#f0a202", "#e84393"];
function minutes(x: any): number | null {
  const m = typeof x === "string" ? /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(x) : null;
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}
const every = (step: number, from: number, until: number) => {
  const out: number[] = [];
  for (let t = from; t <= until && out.length < 400; t += step) out.push(t);
  return out;
};
const SAMPLE: Line[] = [
  { line: "12", to: T.sample[0], colour: PALETTE[0], times: every(12, 365, 1410), days: [] },
  { line: "4", to: T.sample[1], colour: PALETTE[1], times: every(20, 372, 1392), days: [] },
  { line: "A", to: T.sample[2], colour: PALETTE[2], times: every(30, 340, 1420), days: [] },
];

function read(d: any, s: Saved): Saved {
  let lines = s.lines, set = s.set;
  if (Array.isArray(d.lines)) {
    set = true;
    lines = [];
    d.lines.slice(0, 12).forEach((l: any, i: number) => {
      if (!l || typeof l !== "object") return;
      let times: number[] = [];
      if (Array.isArray(l.times)) times = l.times.map(minutes).filter((t: number | null) => t != null).slice(0, 400);
      else if (Number(l.every) >= 1) times = every(Math.round(Number(l.every)), minutes(l.from) ?? 360, minutes(l.until) ?? 1380);
      if (!times.length) return;
      lines.push({
        line: String(l.line ?? "").slice(0, 5), to: typeof l.to === "string" ? l.to.slice(0, 40) : "",
        colour: typeof l.colour === "string" && /^#[0-9a-f]{6}$/i.test(l.colour) ? l.colour : PALETTE[i % PALETTE.length],
        times: times.sort((a, b) => a - b),
        days: Array.isArray(l.days) ? l.days.map(Number).filter((n: number) => n >= 0 && n <= 6) : [],
      });
    });
  }
  return { title: typeof d.title === "string" ? d.title.slice(0, 40) : s.title, lines, set };
}

export default function Departures() {
  const now = useNow(5000);
  const { width, height, name: screenName } = useScreen();
  const [saved, setSaved] = useState<Saved>({ title: "", lines: [], set: false });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        const next = read(d, s);
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);

  const u = Math.min(width / 100, height / 62) * (width > height ? 1 : 1.3);
  const head = u * 13, labels = u * 4.5;
  const rowHeight = Math.max(u * 6.4, Math.min(u * 8.6, (height - head - labels - u * 2) / 6));
  const rows = Math.max(1, Math.min(8, Math.floor((height - head - labels - u * 2) / rowHeight)));
  const min = now.getHours() * 60 + now.getMinutes();
  // The departures left today, then tomorrow's (at + 1440) to fill the board in the evening.
  const list: { line: Line; at: number }[] = [];
  for (const line of saved.set ? saved.lines : SAMPLE) {
    for (const shift of [0, 1]) {
      const day = (now.getDay() + shift) % 7;
      if (line.days.length && !line.days.includes(day)) continue;
      let taken = 0;
      for (const t of line.times) {
        if (shift === 0 && t < min) continue;
        list.push({ line, at: t + shift * 1440 });
        if (++taken >= rows) break;
      }
    }
  }
  list.sort((a, b) => a.at - b.at);
  const shown = list.slice(0, rows);

  return (
    <View style={s.screen}>
      <View style={[s.head, { height: head, paddingHorizontal: u * 4.5 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.eyebrow, { fontSize: u * 2 }]}>{T.title}</Text>
          <Text style={[s.title, { fontSize: u * 4.6 }]} numberOfLines={1}>{saved.title || screenName || T.title}</Text>
        </View>
        <Text style={[s.clock, { fontSize: u * 7 }]}>{clock(min)}</Text>
      </View>
      <View style={[s.labels, { height: labels, paddingHorizontal: u * 4.5 }]}>
        <Text style={[s.label, { fontSize: u * 1.8, width: u * 15 }]}>{T.line}</Text>
        <Text style={[s.label, { fontSize: u * 1.8, flex: 1 }]}>{T.to}</Text>
        <Text style={[s.label, { fontSize: u * 1.8, width: u * 16, textAlign: "right" }]}>{T.time}</Text>
        <View style={{ width: u * 19 }} />
      </View>
      {shown.length ? shown.map(({ line, at }, i) => {
        const left = at - min;
        const due = left <= 0;
        return (
          <View key={i} style={[s.row, { height: rowHeight, paddingHorizontal: u * 4.5, backgroundColor: i % 2 ? "#12151b" : "#181c24" }]}>
            <View style={{ width: u * 15 }}>
              <View style={[s.badge, { backgroundColor: line.colour, minWidth: rowHeight * 0.92, height: rowHeight * 0.66, borderRadius: rowHeight * 0.16, paddingHorizontal: u * 1.2 }]}>
                <Text style={[s.badgeText, { fontSize: rowHeight * 0.4 }]} numberOfLines={1}>{line.line}</Text>
              </View>
            </View>
            <Text style={[s.to, { fontSize: rowHeight * 0.42 }]} numberOfLines={1}>{line.to}</Text>
            <Text style={[s.time, { fontSize: rowHeight * 0.42, width: u * 16 }]}>{clock(at)}</Text>
            <Text style={[s.left, { fontSize: rowHeight * (due ? 0.36 : 0.42), width: u * 19, color: due ? "#7ee2a8" : left <= 5 ? "#ffd166" : "#ffb347" }]} numberOfLines={1}>
              {due ? T.now : left < 60 ? `${left} min` : at >= 1440 ? T.tomorrow : `${Math.floor(left / 60)} h ${two(left % 60)}`}
            </Text>
          </View>
        );
      }) : <Text style={[s.none, { fontSize: u * 3, margin: u * 4.5 }]}>{T.none}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0c0e12" },
  head: { flexDirection: "row", alignItems: "center", backgroundColor: "#1d2330" },
  eyebrow: { color: "#ffb347", fontWeight: "800", textTransform: "uppercase", letterSpacing: 2.4 },
  title: { color: "#ffffff", fontWeight: "800" },
  clock: { color: "#ffb347", fontWeight: "700", fontVariant: ["tabular-nums"] },
  labels: { flexDirection: "row", alignItems: "center" },
  label: { color: "#6f7888", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.6 },
  row: { flexDirection: "row", alignItems: "center" },
  badge: { alignSelf: "flex-start", alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#ffffff", fontWeight: "900" },
  to: { flex: 1, color: "#f3f5f8", fontWeight: "700" },
  time: { color: "#c9d0db", fontWeight: "600", textAlign: "right", fontVariant: ["tabular-nums"] },
  left: { fontWeight: "800", textAlign: "right", fontVariant: ["tabular-nums"] },
  none: { color: "#6f7888", fontWeight: "600" },
});
