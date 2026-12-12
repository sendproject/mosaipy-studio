// Wall calendar: the month with today marked, and next to it today's date and what is coming
// up. Days with something on carry a dot. The week starts on Monday (on Sunday with
// "weekStart": "sunday").
// Set it with a message from the account:
//   {"events": [{"date": "2027-01-06", "title": "Dentist 5 pm"}, {"date": "2027-01-10", "title": "Anna's birthday"}]}
// Events in the past are dropped by themselves. {"events": []} clears them.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

type Texts = { months: string[]; days: string[]; long: string[]; today: string; tomorrow: string; next: string; nothing: string; inDays: (n: number) => string };
const TEXTS: Record<string, Texts> = {
  en: {
    months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    long: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    today: "Today", tomorrow: "Tomorrow", next: "Coming up", nothing: "Nothing planned", inDays: (n) => `in ${n} days`,
  },
  it: {
    months: ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"],
    days: ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"],
    long: ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"],
    today: "Oggi", tomorrow: "Domani", next: "In arrivo", nothing: "Niente in programma", inDays: (n) => `tra ${n} giorni`,
  },
  es: {
    months: ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"],
    days: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"],
    long: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"],
    today: "Hoy", tomorrow: "Mañana", next: "Próximamente", nothing: "Nada previsto", inDays: (n) => `en ${n} días`,
  },
  fr: {
    months: ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"],
    days: ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"],
    long: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
    today: "Aujourd'hui", tomorrow: "Demain", next: "À venir", nothing: "Rien de prévu", inDays: (n) => `dans ${n} jours`,
  },
  de: {
    months: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
    days: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    long: ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"],
    today: "Heute", tomorrow: "Morgen", next: "Demnächst", nothing: "Nichts geplant", inDays: (n) => `in ${n} Tagen`,
  },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

type Event = { date: string; title: string };
type Saved = { events: Event[]; sunday: boolean };
const KEY = "calendar.saved";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const stamp = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
/** Days from `a` to `b`, both "2027-01-06". */
function daysBetween(a: string, b: string): number {
  const at = (x: string) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
  return Math.round((at(b) - at(a)) / 86400000);
}

export default function Calendar() {
  const now = useNow(60_000);
  const { width, height } = useScreen();
  const [saved, setSaved] = useState<Saved>({ events: [], sunday: false });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        const next: Saved = {
          events: Array.isArray(d.events)
            ? d.events
              .filter((e: any) => e && typeof e.title === "string" && /^\d{4}-\d{2}-\d{2}/.test(String(e.date)))
              .slice(0, 60)
              .map((e: any) => ({ date: String(e.date).slice(0, 10), title: e.title.slice(0, 60) }))
            : s.events,
          sunday: typeof d.weekStart === "string" ? d.weekStart.toLowerCase() === "sunday" : s.sunday,
        };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);

  const today = stamp(now);
  const year = now.getFullYear(), month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday = 0 ... Sunday = 6, then shifted if the week starts on Sunday.
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const lead = saved.sunday ? (firstWeekday + 1) % 7 : firstWeekday;
  const names = saved.sunday ? [T.days[6]].concat(T.days.slice(0, 6)) : T.days;
  const weekend = saved.sunday ? [0, 6] : [5, 6];
  const cells: (number | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  const weeks = cells.length / 7;
  const busy: Record<string, boolean> = {};
  for (const e of saved.events) busy[e.date] = true;
  const coming = saved.events
    .filter((e) => e.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, 4);

  const side = width > height * 1.25;
  const u = Math.min(width / (side ? 100 : 64), height / (side ? 62 : 100));
  const gridWidth = side ? width * 0.6 : width;
  const cell = Math.min((gridWidth - u * 10) / 7, (height * (side ? 1 : 0.56) - u * 22) / weeks);

  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column" }]}>
      <View style={[s.month, { width: gridWidth, paddingHorizontal: u * 5, paddingVertical: u * 4 }]}>
        <Text style={[s.monthName, { fontSize: u * 5.5 }]}>{T.months[month]} <Text style={s.year}>{year}</Text></Text>
        <View style={[s.row, { marginTop: u * 2.5, marginBottom: u }]}>
          {names.map((n, i) => (
            <Text key={i} style={[s.weekday, { width: cell, fontSize: u * 2, color: weekend.indexOf(i) >= 0 ? "#e8590c" : "#868e96" }]}>{n}</Text>
          ))}
        </View>
        {Array.from({ length: weeks }).map((_, w) => (
          <View key={w} style={s.row}>
            {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
              const key = d ? `${year}-${two(month + 1)}-${two(d)}` : "";
              const isToday = key === today;
              return (
                <View key={i} style={{ width: cell, height: cell, alignItems: "center", justifyContent: "center" }}>
                  {d ? (
                    <View style={[s.day, { width: cell * 0.78, height: cell * 0.78, borderRadius: cell * 0.39 }, isToday && s.dayToday]}>
                      <Text style={[s.dayText, { fontSize: cell * 0.36, color: isToday ? "#ffffff" : weekend.indexOf(i) >= 0 ? "#e8590c" : "#212529" }, isToday && { fontWeight: "800" }]}>{d}</Text>
                      {busy[key] ? <View style={[s.dot, { width: cell * 0.09, height: cell * 0.09, borderRadius: cell * 0.05, bottom: cell * 0.07, backgroundColor: isToday ? "#ffffff" : "#e8590c" }]} /> : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <View style={[s.side, { paddingHorizontal: u * 3.6, paddingVertical: u * 3 }]}>
        <Text style={[s.todayName, { fontSize: u * 3 }]}>{T.long[(now.getDay() + 6) % 7]}</Text>
        <Text style={[s.todayNumber, { fontSize: u * 11, lineHeight: u * 11.5 }]}>{now.getDate()}</Text>
        <Text style={[s.next, { fontSize: u * 1.9, marginTop: u * 1.6, marginBottom: u * 1.2 }]}>{T.next}</Text>
        {coming.length === 0 ? <Text style={[s.nothing, { fontSize: u * 2.6 }]}>{T.nothing}</Text> : null}
        {coming.map((e, i) => {
          const n = daysBetween(today, e.date);
          return (
            <View key={i} style={[s.event, { borderRadius: u * 1.6, paddingVertical: u * 1.1, paddingHorizontal: u * 1.4, marginBottom: u }]}>
              <View style={[s.eventDate, { width: u * 5.6, height: u * 5.6, borderRadius: u * 1.3, marginRight: u * 1.5 }]}>
                <Text style={[s.eventDay, { fontSize: u * 2.6 }]}>{+e.date.slice(8, 10)}</Text>
                <Text style={[s.eventMonth, { fontSize: u * 1.15 }]}>{T.months[+e.date.slice(5, 7) - 1].slice(0, 3).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.eventTitle, { fontSize: u * 2.1, lineHeight: u * 2.6 }]} numberOfLines={2}>{e.title}</Text>
                <Text style={[s.eventWhen, { fontSize: u * 1.6 }]}>{n === 0 ? T.today : n === 1 ? T.tomorrow : T.inDays(n)}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#fffaf3" },
  month: { justifyContent: "center" },
  monthName: { color: "#212529", fontWeight: "800" },
  year: { color: "#adb5bd", fontWeight: "400" },
  row: { flexDirection: "row" },
  weekday: { textAlign: "center", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1 },
  day: { alignItems: "center", justifyContent: "center" },
  dayToday: { backgroundColor: "#e8590c", elevation: 4 },
  dayText: { fontWeight: "500", fontVariant: ["tabular-nums"] },
  dot: { position: "absolute" },
  side: { flex: 1, backgroundColor: "#2b2118", justifyContent: "center" },
  todayName: { color: "#ffc078", fontWeight: "700" },
  todayNumber: { color: "#fffaf3", fontWeight: "800" },
  next: { color: "#ffc078", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.5 },
  nothing: { color: "#a39281" },
  event: { flexDirection: "row", alignItems: "center", backgroundColor: "#3b2f24" },
  eventDate: { backgroundColor: "#e8590c", alignItems: "center", justifyContent: "center" },
  eventDay: { color: "#ffffff", fontWeight: "800" },
  eventMonth: { color: "#ffe8cc", fontWeight: "700" },
  eventTitle: { color: "#fffaf3", fontWeight: "600" },
  eventWhen: { color: "#c9b8a6" },
});
