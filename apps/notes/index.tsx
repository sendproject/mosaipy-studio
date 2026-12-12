// Notes board: coloured sticky notes on a cork board, for the family or the office. Send them
// from the account:
//   {"add": "Buy milk"}        one more note (the oldest goes after 12)
//   {"notes": ["A", "B"]}      replace them all
//   {"clear": true}            remove them all
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

// Day and month names written out: Android 5's engine has no Intl date formatting.
const NAMES: Record<string, [string[], string[]]> = {
  en: [["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"], ["January","February","March","April","May","June","July","August","September","October","November","December"]],
  it: [["domenica","lunedì","martedì","mercoledì","giovedì","venerdì","sabato"], ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"]],
  es: [["domingo","lunes","martes","miércoles","jueves","viernes","sábado"], ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"]],
  fr: [["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"], ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"]],
  de: [["Sonntag","Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag"], ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"]],
};
function longDate(d: Date, lang: string) {
  const [days, months] = NAMES[lang] || NAMES.en;
  const day = days[d.getDay()], month = months[d.getMonth()];
  if (lang === "en") return `${day}, ${month} ${d.getDate()}`;
  if (lang === "de") return `${day}, ${d.getDate()}. ${month}`;
  return `${day} ${d.getDate()} ${month}`;
}

const TEXTS: Record<string, { title: string; empty: string; sample: string[] }> = {
  en: { title: "Notes", empty: "No notes. Send one from the Mosaipy app.", sample: ["Water the plants 🌱", "Dentist on Thursday at 5", "Buy milk and bread", "Call grandma ☎️"] },
  it: { title: "Promemoria", empty: "Nessun promemoria. Mandane uno dall'app Mosaipy.", sample: ["Annaffiare le piante 🌱", "Dentista giovedì alle 17", "Comprare latte e pane", "Chiamare la nonna ☎️"] },
  es: { title: "Notas", empty: "No hay notas. Envía una desde la app Mosaipy.", sample: ["Regar las plantas 🌱", "Dentista el jueves a las 17", "Comprar leche y pan", "Llamar a la abuela ☎️"] },
  fr: { title: "Pense-bête", empty: "Aucune note. Envoyez-en une depuis l'app Mosaipy.", sample: ["Arroser les plantes 🌱", "Dentiste jeudi à 17 h", "Acheter du lait et du pain", "Appeler mamie ☎️"] },
  de: { title: "Notizen", empty: "Keine Notizen. Schick eine aus der Mosaipy-App.", sample: ["Pflanzen gießen 🌱", "Zahnarzt Donnerstag um 17 Uhr", "Milch und Brot kaufen", "Oma anrufen ☎️"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;
const KEY = "notes.list";
const PAPER = ["#fff176", "#ffab91", "#a5d6a7", "#90caf9", "#ce93d8", "#ffcc80"];

export default function Notes() {
  const now = useNow(60_000);
  const { width, height } = useScreen();
  const [notes, setNotes] = useState<string[]>(T.sample);
  const save = (n: string[]) => { setNotes(n); storage.set(KEY, JSON.stringify(n)).catch(() => {}); };
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setNotes(JSON.parse(x)); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (d?.clear) save([]);
      else if (Array.isArray(d?.notes)) save(d.notes.slice(0, 12).map((x: any) => String(x).slice(0, 120)));
      else if (typeof d?.add === "string") setNotes((cur) => { const n = [...cur, d.add.slice(0, 120)].slice(-12); storage.set(KEY, JSON.stringify(n)).catch(() => {}); return n; });
    });
  }, []);
  const u = Math.min(width / 100, height / 62);
  const cols = notes.length <= 4 ? 2 : notes.length <= 9 ? 3 : 4;
  const w = (width - u * 8) / cols - u * 3;
  const rows = Math.ceil(Math.max(notes.length, 1) / cols);
  const h = Math.min(w * 0.7, (height - u * 16) / rows - u * 3);
  const day = (() => {
    return longDate(now, language);
  })();
  return (
    <View style={s.screen}>
      <View style={[s.header, { paddingHorizontal: u * 5, paddingTop: u * 3 }]}>
        <Text style={[s.title, { fontSize: u * 4.8 }]}>{T.title}</Text>
        <Text style={[s.day, { fontSize: u * 2.4 }]}>{day}</Text>
      </View>
      {notes.length === 0 ? (
        <View style={s.center}><Text style={[s.day, { fontSize: u * 3 }]}>{T.empty}</Text></View>
      ) : (
        <View style={[s.grid, { padding: u * 4 }]}>
          {notes.map((n, i) => (
            <View key={i} style={[s.note, { width: w, height: h, margin: u * 1.5, padding: u * 2, backgroundColor: PAPER[i % PAPER.length], transform: [{ rotate: `${((i * 7) % 5) - 2}deg` }] }]}>
              <View style={[s.pin, { width: u * 2, height: u * 2, borderRadius: u, top: -u * 0.6 }]} />
              <Text style={[s.text, { fontSize: Math.max(14, Math.min(u * 3.6, h * 0.17)) }]} numberOfLines={5}>{n}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#c89b6d" },
  header: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  title: { color: "#3d2b1a", fontWeight: "800" },
  day: { color: "#5d4330", fontWeight: "600", textTransform: "capitalize" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  grid: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignContent: "center", justifyContent: "center" },
  note: { borderRadius: 4, justifyContent: "center", elevation: 4 },
  pin: { position: "absolute", alignSelf: "center", backgroundColor: "#d84343" },
  text: { color: "#33281c", fontWeight: "600", textAlign: "center" },
});
