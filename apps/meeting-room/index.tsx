// Meeting room: the tablet by the door says whether the room is free or taken. Green when
// free, red while a meeting is on (with a bar that fills as it goes), amber in the ten
// minutes before the next one. Beside it, the rest of the day.
// Set it with a message from the account (up to twenty meetings):
//   {"room": "Blue room", "meetings": [
//     {"start": "09:30", "end": "10:30", "title": "Weekly meeting", "who": "Anna"},
//     {"date": "2026-12-15", "start": "14:00", "end": "15:00", "title": "Interview"}]}
// A meeting without "date" is on every day; with a date, only on that day.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

type Texts = {
  free: string; busy: string; soon: string; until: (t: string) => string; rest: string; starts: (m: number) => string;
  today: string; none: string; now: string; room: string; sample: string[]; days: string[];
};
const TEXTS: Record<string, Texts> = {
  en: { free: "Free", busy: "Busy", soon: "Starting soon", until: (t) => `until ${t}`, rest: "for the rest of the day", starts: (m) => `in ${m} min`, today: "Today", none: "No meetings today", now: "Now", room: "Meeting room", sample: ["Weekly meeting", "Call with the supplier", "Project review", "Interview"], days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] },
  it: { free: "Libera", busy: "Occupata", soon: "Inizia tra poco", until: (t) => `fino alle ${t}`, rest: "per il resto della giornata", starts: (m) => `tra ${m} min`, today: "Oggi", none: "Nessuna riunione oggi", now: "Adesso", room: "Sala riunioni", sample: ["Riunione settimanale", "Chiamata con il fornitore", "Revisione del progetto", "Colloquio"], days: ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"] },
  es: { free: "Libre", busy: "Ocupada", soon: "Empieza pronto", until: (t) => `hasta las ${t}`, rest: "el resto del día", starts: (m) => `en ${m} min`, today: "Hoy", none: "Hoy no hay reuniones", now: "Ahora", room: "Sala de reuniones", sample: ["Reunión semanal", "Llamada con el proveedor", "Revisión del proyecto", "Entrevista"], days: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] },
  fr: { free: "Libre", busy: "Occupée", soon: "Commence bientôt", until: (t) => `jusqu'à ${t}`, rest: "pour le reste de la journée", starts: (m) => `dans ${m} min`, today: "Aujourd'hui", none: "Aucune réunion aujourd'hui", now: "Maintenant", room: "Salle de réunion", sample: ["Réunion hebdomadaire", "Appel avec le fournisseur", "Revue du projet", "Entretien"], days: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"] },
  de: { free: "Frei", busy: "Belegt", soon: "Beginnt gleich", until: (t) => `bis ${t}`, rest: "für den Rest des Tages", starts: (m) => `in ${m} Min`, today: "Heute", none: "Heute keine Besprechungen", now: "Jetzt", room: "Besprechungsraum", sample: ["Wochenbesprechung", "Anruf mit dem Lieferanten", "Projektdurchsicht", "Vorstellungsgespräch"], days: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// start and end in minutes from midnight; date "" = every day.
type Meeting = { start: number; end: number; title: string; who: string; date: string };
type Saved = { room: string; meetings: Meeting[]; set: boolean };
const SAMPLE: Meeting[] = [[570, 630], [660, 720], [840, 930], [990, 1020]].map(([start, end], i) => ({ start, end, title: T.sample[i], who: "", date: "" }));
const KEY = "meeting-room.saved";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const stamp = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clock = (m: number) => `${Math.floor(m / 60)}:${two(m % 60)}`;
function minutes(x: any): number | null {
  const m = typeof x === "string" ? /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(x) : null;
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  return h <= 24 && min < 60 ? h * 60 + min : null;
}

export default function MeetingRoom() {
  const now = useNow(5000);
  const { width, height, name: screenName } = useScreen();
  const [saved, setSaved] = useState<Saved>({ room: "", meetings: [], set: false });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        let meetings = s.meetings, set = s.set;
        if (Array.isArray(d.meetings)) {
          set = true;
          meetings = [];
          for (const m of d.meetings.slice(0, 20)) {
            const start = minutes(m && m.start), end = minutes(m && m.end);
            if (start == null || end == null || end <= start) continue;
            meetings.push({
              start, end, title: typeof m.title === "string" ? m.title.slice(0, 60) : "", who: typeof m.who === "string" ? m.who.slice(0, 40) : "",
              date: typeof m.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(m.date) ? m.date : "",
            });
          }
        }
        const next = { room: typeof d.room === "string" ? d.room.slice(0, 40) : s.room, meetings, set };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);

  const min = now.getHours() * 60 + now.getMinutes();
  const today = stamp(now);
  const day = (saved.set ? saved.meetings : SAMPLE).filter((m) => !m.date || m.date === today).sort((a, b) => a.start - b.start);
  const current = day.find((m) => m.start <= min && min < m.end);
  const next = day.find((m) => m.start > min);
  const soon = !current && next && next.start - min <= 10;
  const colour = current ? "#c0392f" : soon ? "#c97a12" : "#1b8257";
  // Free until the next one starts; busy until the room is really free (meetings back to back count as one).
  let freeAt = current ? current.end : 0;
  if (current) for (const m of day) if (m.start <= freeAt && m.end > freeAt) freeAt = m.end;
  const coming = day.filter((m) => m.end > min).slice(0, 6);
  const side = width > height * 1.15;
  const u = Math.min(width / 100, height / 62) * (side ? 1 : 1.25);
  const word = current ? T.busy : soon ? T.soon : T.free;
  // The word as large as the sign allows: a bold letter is about 0.62 of its size wide.
  const wordSize = Math.min(u * 14, ((side ? width * 0.58 : width) - u * 12) / (word.length * 0.62));

  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column" }]}>
      <View style={[s.sign, { backgroundColor: colour, flex: side ? 58 : 52, padding: u * 6 }]}>
        <Text style={[s.room, { fontSize: u * 3.2 }]} numberOfLines={1}>{saved.room || screenName || T.room}</Text>
        <View>
          <Text style={[s.word, { fontSize: wordSize }]} numberOfLines={1}>{word}</Text>
          {current ? (
            <View>
              <Text style={[s.title, { fontSize: u * 4, marginTop: u }]} numberOfLines={2}>{current.title || `${clock(current.start)} – ${clock(current.end)}`}</Text>
              <Text style={[s.line, { fontSize: u * 2.8, marginTop: u * 0.6 }]} numberOfLines={1}>{[current.who, T.until(clock(freeAt))].filter(Boolean).join(" · ")}</Text>
              <View style={[s.track, { height: u * 1.2, borderRadius: u * 0.6, marginTop: u * 2.4 }]}>
                <View style={{ width: `${Math.min(100, ((min + now.getSeconds() / 60 - current.start) / (current.end - current.start)) * 100)}%`, height: u * 1.2, borderRadius: u * 0.6, backgroundColor: "#ffffff" }} />
              </View>
            </View>
          ) : (
            <View>
              <Text style={[s.title, { fontSize: u * 4, marginTop: u }]} numberOfLines={2}>{next ? (soon ? next.title || clock(next.start) : T.until(clock(next.start))) : T.rest}</Text>
              {soon && next ? <Text style={[s.line, { fontSize: u * 2.8, marginTop: u * 0.6 }]}>{`${clock(next.start)} · ${T.starts(next.start - min)}`}</Text> : null}
            </View>
          )}
        </View>
        <View />
      </View>
      <View style={[s.agenda, { flex: side ? 42 : 48, padding: u * 4.5 }]}>
        <View style={s.head}>
          <View>
            <Text style={[s.heading, { fontSize: u * 2.1 }]}>{T.today}</Text>
            <Text style={[s.date, { fontSize: u * 2.6 }]}>{T.days[now.getDay()]} {now.getDate()}</Text>
          </View>
          <Text style={[s.clock, { fontSize: u * 6.5 }]}>{clock(min)}</Text>
        </View>
        <View style={{ flex: 1, marginTop: u * 2.5 }}>
          {coming.length ? coming.map((m, i) => {
            const on = m === current;
            return (
              <View key={i} style={[s.item, { borderRadius: u * 1.6, padding: u * 1.8, marginBottom: u * 1.2, backgroundColor: on ? "#3a2422" : "#23262d", borderLeftWidth: u * 0.7, borderLeftColor: on ? "#e2574c" : "#4a505c" }]}>
                <Text style={[s.when, { fontSize: u * 2.3, width: u * 10, color: on ? "#ffb4ad" : "#9aa1ad" }]}>{on ? T.now : clock(m.start)}{"\n"}<Text style={{ fontWeight: "500" }}>{clock(m.end)}</Text></Text>
                <View style={{ flex: 1 }}>
                  <Text style={[s.what, { fontSize: u * 2.4 }]} numberOfLines={2}>{m.title || "–"}</Text>
                  {m.who ? <Text style={[s.who, { fontSize: u * 2.1 }]} numberOfLines={1}>{m.who}</Text> : null}
                </View>
              </View>
            );
          }) : <Text style={[s.none, { fontSize: u * 2.8 }]}>{T.none}</Text>}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#16181d" },
  sign: { justifyContent: "space-between" },
  room: { color: "#ffffff", opacity: 0.85, fontWeight: "700", textTransform: "uppercase", letterSpacing: 2 },
  word: { color: "#ffffff", fontWeight: "900" },
  title: { color: "#ffffff", fontWeight: "700" },
  line: { color: "#ffffff", opacity: 0.8, fontWeight: "600" },
  track: { backgroundColor: "rgba(255,255,255,0.28)", overflow: "hidden" },
  agenda: {},
  head: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  heading: { color: "#7d8492", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.6 },
  date: { color: "#e9ebef", fontWeight: "700" },
  clock: { color: "#ffffff", fontWeight: "300", fontVariant: ["tabular-nums"] },
  item: { flexDirection: "row", alignItems: "center" },
  when: { fontWeight: "800", fontVariant: ["tabular-nums"] },
  what: { color: "#f1f3f6", fontWeight: "700" },
  who: { color: "#9aa1ad", fontWeight: "500" },
  none: { color: "#7d8492", fontWeight: "600" },
});
