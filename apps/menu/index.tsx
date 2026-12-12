// Menu of the day: today's dishes and prices on a chalkboard, for a café, a restaurant or a
// canteen. Set it with a message from the account:
//   {"title": "Today's menu", "items": [{"name": "Lasagne", "note": "with ragù", "price": "9.50"}], "footer": "Ask us about allergens"}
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

type Item = { name: string; note?: string; price?: string };
type Menu = { title: string; items: Item[]; footer: string };

const SAMPLE: Record<string, Menu> = {
  en: { title: "Today's menu", footer: "Ask us about allergens", items: [{ name: "Tomato soup", note: "with basil and croutons", price: "6.50" }, { name: "Lasagne", note: "with ragù and béchamel", price: "9.50" }, { name: "Grilled vegetables", note: "with herbs and olive oil", price: "7.00" }, { name: "Apple pie", note: "made this morning", price: "4.00" }] },
  it: { title: "Il menù di oggi", footer: "Chiedici degli allergeni", items: [{ name: "Vellutata di pomodoro", note: "con basilico e crostini", price: "6,50" }, { name: "Lasagne", note: "al ragù e besciamella", price: "9,50" }, { name: "Verdure grigliate", note: "con erbe e olio d'oliva", price: "7,00" }, { name: "Torta di mele", note: "fatta stamattina", price: "4,00" }] },
  es: { title: "El menú de hoy", footer: "Pregúntanos por los alérgenos", items: [{ name: "Crema de tomate", note: "con albahaca y picatostes", price: "6,50" }, { name: "Lasaña", note: "con ragú y bechamel", price: "9,50" }, { name: "Verduras a la parrilla", note: "con hierbas y aceite de oliva", price: "7,00" }, { name: "Tarta de manzana", note: "hecha esta mañana", price: "4,00" }] },
  fr: { title: "Le menu du jour", footer: "Demandez-nous les allergènes", items: [{ name: "Velouté de tomate", note: "au basilic et croûtons", price: "6,50" }, { name: "Lasagnes", note: "au ragù et béchamel", price: "9,50" }, { name: "Légumes grillés", note: "aux herbes et huile d'olive", price: "7,00" }, { name: "Tarte aux pommes", note: "faite ce matin", price: "4,00" }] },
  de: { title: "Heute auf der Karte", footer: "Fragen Sie uns nach Allergenen", items: [{ name: "Tomatensuppe", note: "mit Basilikum und Croûtons", price: "6,50" }, { name: "Lasagne", note: "mit Ragù und Béchamel", price: "9,50" }, { name: "Gegrilltes Gemüse", note: "mit Kräutern und Olivenöl", price: "7,00" }, { name: "Apfelkuchen", note: "heute Morgen gebacken", price: "4,00" }] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const KEY = "menu.board";

export default function MenuBoard() {
  const now = useNow(60_000);
  const { width, height } = useScreen();
  const [menu, setMenu] = useState<Menu>(SAMPLE[language] || SAMPLE.en);
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setMenu(JSON.parse(x)); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || !Array.isArray(d.items)) return;
      const next: Menu = {
        title: String(d.title || "").slice(0, 50) || (SAMPLE[language] || SAMPLE.en).title,
        footer: String(d.footer || "").slice(0, 100),
        items: d.items.slice(0, 10).map((i: any) => ({ name: String(i?.name || "").slice(0, 50), note: i?.note ? String(i.note).slice(0, 80) : "", price: i?.price != null ? String(i.price).slice(0, 12) : "" })),
      };
      setMenu(next);
      storage.set(KEY, JSON.stringify(next)).catch(() => {});
    });
  }, []);
  const u = Math.min(width / 100, height / 62);
  const rows = Math.max(menu.items.length, 1);
  // What's left of the board after the date, title and footer, shared among the dishes: one
  // dish (name, note, space around) is about three times its font size tall.
  const rowSize = Math.max(12, Math.min(u * 4.4, (height - u * 30) / rows / 3));
  const date = (() => {
    return longDate(now, language);
  })();
  return (
    <View style={s.screen}>
      <View style={[s.board, { margin: u * 3, borderRadius: u * 2.5, borderWidth: u * 1.4, paddingHorizontal: u * 6, paddingVertical: u * 3.5 }]}>
        <Text style={[s.date, { fontSize: u * 2.2 }]}>{date}</Text>
        <Text style={[s.title, { fontSize: u * 6.2 }]}>{menu.title}</Text>
        <View style={[s.rule, { marginVertical: u * 2 }]} />
        {menu.items.map((i, k) => (
          <View key={k} style={[s.item, { marginVertical: rowSize * 0.35 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[s.name, { fontSize: rowSize }]} numberOfLines={1}>{i.name}</Text>
              {i.note ? <Text style={[s.note, { fontSize: rowSize * 0.62 }]} numberOfLines={1}>{i.note}</Text> : null}
            </View>
            {i.price ? <Text style={[s.price, { fontSize: rowSize * 1.05 }]}>{i.price}</Text> : null}
          </View>
        ))}
        <View style={{ flex: 1 }} />
        {menu.footer ? <Text style={[s.note, { fontSize: u * 2.3, textAlign: "center" }]}>{menu.footer}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#8a5a35" },
  board: { flex: 1, backgroundColor: "#2e3b32", borderColor: "#b07a48" },
  date: { color: "#c9d3b8", textAlign: "center", textTransform: "capitalize", letterSpacing: 1 },
  title: { color: "#fdf6e3", fontWeight: "700", textAlign: "center", fontStyle: "italic" },
  rule: { height: 2, backgroundColor: "#fdf6e344", marginHorizontal: "20%" },
  item: { flexDirection: "row", alignItems: "center" },
  name: { color: "#fdf6e3", fontWeight: "700" },
  note: { color: "#c9d3b8", fontStyle: "italic" },
  price: { color: "#ffd88a", fontWeight: "700", marginLeft: 16, fontVariant: ["tabular-nums"] },
});
