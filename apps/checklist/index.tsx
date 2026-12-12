// Today's list: the things to do today, each with a large box to tick with a finger. The
// bar at the top fills as they get done, and at midnight every box clears for the new day.
// For the morning routine at home, the opening or closing jobs of a shop, a cleaning round.
// Set it with a message from the account (up to twelve):
//   {"title": "Before opening", "tasks": ["Lights on", "Coffee machine", "Check the till", "Tables outside"]}
import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

type Texts = { title: string; tasks: string[]; of: (done: number, all: number) => string; all: string; long: string[] };
const TEXTS: Record<string, Texts> = {
  en: { title: "Today", tasks: ["Make the bed", "Water the plants", "Take out the rubbish", "Feed the cat"], of: (d, a) => `${d} of ${a} done`, all: "All done for today", long: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] },
  it: { title: "Oggi", tasks: ["Rifare il letto", "Annaffiare le piante", "Portare fuori la spazzatura", "Dare da mangiare al gatto"], of: (d, a) => `${d} su ${a} fatte`, all: "Per oggi è tutto fatto", long: ["Domenica", "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato"] },
  es: { title: "Hoy", tasks: ["Hacer la cama", "Regar las plantas", "Sacar la basura", "Dar de comer al gato"], of: (d, a) => `${d} de ${a} hechas`, all: "Todo hecho por hoy", long: ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] },
  fr: { title: "Aujourd'hui", tasks: ["Faire le lit", "Arroser les plantes", "Sortir la poubelle", "Nourrir le chat"], of: (d, a) => `${d} sur ${a} faites`, all: "Tout est fait pour aujourd'hui", long: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"] },
  de: { title: "Heute", tasks: ["Bett machen", "Pflanzen gießen", "Müll rausbringen", "Katze füttern"], of: (d, a) => `${d} von ${a} erledigt`, all: "Für heute ist alles erledigt", long: ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// done: which tasks are ticked, by position; day: the day they were ticked on.
type Saved = { title: string; tasks: string[]; done: boolean[]; day: string };
const KEY = "checklist.saved";
const two = (n: number) => (n < 10 ? "0" : "") + n;
const stamp = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

export default function Checklist() {
  const now = useNow(30_000);
  const { width, height } = useScreen();
  const [saved, setSaved] = useState<Saved>({ title: "", tasks: [], done: [], day: "" });
  const change = (f: (s: Saved) => Saved) => setSaved((s) => {
    const next = f(s);
    storage.set(KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      change((s) => {
        const tasks = Array.isArray(d.tasks) ? d.tasks.filter((t: any) => typeof t === "string" && t.trim()).slice(0, 12).map((t: string) => t.slice(0, 48)) : s.tasks;
        return { title: typeof d.title === "string" ? d.title.slice(0, 40) : s.title, tasks, done: Array.isArray(d.tasks) ? [] : s.done, day: s.day };
      });
    });
  }, []);

  const today = stamp(now);
  const tasks = saved.tasks.length ? saved.tasks : T.tasks;
  // Ticks from another day don't count: the list starts again every morning.
  const done = saved.day === today ? saved.done : [];
  const count = tasks.filter((_, i) => done[i]).length;
  const all = count === tasks.length;
  const toggle = (i: number) => change((s) => {
    const base = s.day === today ? s.done.slice() : [];
    base[i] = !base[i];
    return { ...s, done: base, day: today };
  });

  const columns = tasks.length > 5 && width > height ? 2 : 1;
  const rows = Math.ceil(tasks.length / columns);
  const u = Math.min(width / 100, height / 62);
  const head = u * 17;
  const rowHeight = Math.min((height - head - u * 6) / rows, u * 11);
  const box = rowHeight * 0.58;

  return (
    <View style={[s.screen, { backgroundColor: all ? "#e6f6ea" : "#f6f3ec" }]}>
      <View style={{ height: head, paddingHorizontal: u * 6, justifyContent: "flex-end" }}>
        <View style={s.headRow}>
          <Text style={[s.title, { fontSize: u * 5.4 }]} numberOfLines={1}>{saved.title || T.title}</Text>
          <Text style={[s.date, { fontSize: u * 2.4 }]}>{T.long[now.getDay()]} {now.getDate()}</Text>
        </View>
        <View style={[s.track, { height: u * 1.4, borderRadius: u * 0.7, marginTop: u * 1.6 }]}>
          <View style={{ width: `${tasks.length ? (count / tasks.length) * 100 : 0}%`, height: u * 1.4, borderRadius: u * 0.7, backgroundColor: "#2f9e5b" }} />
        </View>
        <Text style={[s.count, { fontSize: u * 2.2, marginTop: u, color: all ? "#2f9e5b" : "#8a8271" }]}>{all ? `${T.all} ✓` : T.of(count, tasks.length)}</Text>
      </View>
      <View style={[s.list, { paddingHorizontal: u * 5, paddingTop: u * 2 }]}>
        {tasks.map((task, i) => {
          const on = !!done[i];
          return (
            <TouchableOpacity key={i} activeOpacity={0.6} onPress={() => toggle(i)} style={{ width: `${100 / columns}%`, height: rowHeight, padding: u * 0.6 }}>
              <View style={[s.row, { borderRadius: u * 1.8, paddingHorizontal: u * 2.2, backgroundColor: on ? "#d5efdc" : "#ffffff" }]}>
                <View style={[s.box, { width: box, height: box, borderRadius: box * 0.28, borderWidth: Math.max(2, box * 0.07), marginRight: u * 2.2 }, on && s.boxOn]}>
                  {/* A tick drawn with two borders: the same on every tablet. */}
                  {on ? <View style={{ width: box * 0.26, height: box * 0.5, borderRightWidth: box * 0.11, borderBottomWidth: box * 0.11, borderColor: "#ffffff", transform: [{ rotate: "45deg" }], marginTop: -box * 0.08 }} /> : null}
                </View>
                <Text style={[s.task, { fontSize: Math.min(rowHeight * 0.32, u * 3.4), color: on ? "#6b9b78" : "#2b2a26" }, on && s.taskOn]} numberOfLines={1}>{task}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  headRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  title: { color: "#2b2a26", fontWeight: "800", flex: 1 },
  date: { color: "#8a8271", fontWeight: "600" },
  track: { backgroundColor: "#e2ddd0", overflow: "hidden" },
  count: { fontWeight: "700" },
  list: { flexDirection: "row", flexWrap: "wrap" },
  row: { flex: 1, flexDirection: "row", alignItems: "center", elevation: 1 },
  box: { borderColor: "#c9c2b0", alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: "#2f9e5b", borderColor: "#2f9e5b" },
  task: { flex: 1, fontWeight: "600" },
  taskOn: { textDecorationLine: "line-through" },
});
