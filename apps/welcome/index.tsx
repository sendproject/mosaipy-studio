// Welcome sign: the name of the place, a greeting that follows the time of day, and today's
// opening hours with "open" or "closed". For a shop window, a reception desk, an entrance.
// Set it with a message from the account:
//   {"name": "Bakery Rossi", "line": "Fresh bread since 1962", "hours": "7:00-13:00, 16:00-19:30", "colour": "terracotta"}
// colours: terracotta, olive, ocean, plum, sand.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

const TEXTS: Record<string, { greet: [string, string, string]; welcome: string; open: string; closed: string; today: string }> = {
  en: { greet: ["Good morning", "Good afternoon", "Good evening"], welcome: "Welcome", open: "Open", closed: "Closed", today: "Today" },
  it: { greet: ["Buongiorno", "Buon pomeriggio", "Buonasera"], welcome: "Benvenuti", open: "Aperto", closed: "Chiuso", today: "Oggi" },
  es: { greet: ["Buenos días", "Buenas tardes", "Buenas noches"], welcome: "Bienvenidos", open: "Abierto", closed: "Cerrado", today: "Hoy" },
  fr: { greet: ["Bonjour", "Bon après-midi", "Bonsoir"], welcome: "Bienvenue", open: "Ouvert", closed: "Fermé", today: "Aujourd'hui" },
  de: { greet: ["Guten Morgen", "Guten Tag", "Guten Abend"], welcome: "Willkommen", open: "Geöffnet", closed: "Geschlossen", today: "Heute" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

const COLOURS: Record<string, { bg: string; deep: string; text: string; soft: string; dot: string }> = {
  terracotta: { bg: "#c8664a", deep: "#a84f37", text: "#fff8f0", soft: "#ffd9c7", dot: "#ffb48f" },
  olive: { bg: "#7a8a4a", deep: "#5f6d36", text: "#fbfbef", soft: "#e2e8c6", dot: "#c8d48e" },
  ocean: { bg: "#2f6f8f", deep: "#235571", text: "#f2f9ff", soft: "#c4e2f2", dot: "#8cc8e6" },
  plum: { bg: "#7d4a72", deep: "#623859", text: "#fff5fb", soft: "#ebcde2", dot: "#d69ac4" },
  sand: { bg: "#e9d5b3", deep: "#d8bd8f", text: "#4a3720", soft: "#7a6040", dot: "#c79d5c" },
};

type Sign = { name: string; line: string; hours: string; colour: string };
const KEY = "welcome.sign";

/** "7:00-13:00, 16:00-19:30" -> is `now` inside one of the ranges? null if there are none. */
function openNow(hours: string, now: Date): boolean | null {
  // An exec loop rather than matchAll: Hermes on Android 5 may not have it.
  const re = /(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})/g;
  const ranges: RegExpExecArray[] = [];
  for (let r = re.exec(hours); r; r = re.exec(hours)) ranges.push(r);
  if (!ranges.length) return null;
  const m = now.getHours() * 60 + now.getMinutes();
  return ranges.some((r) => m >= +r[1] * 60 + +r[2] && m < +r[3] * 60 + +r[4]);
}

export default function Welcome() {
  const now = useNow(30_000);
  const { width, height } = useScreen();
  const [sign, setSign] = useState<Sign>({ name: "", line: "", hours: "", colour: "terracotta" });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSign((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSign((s) => {
        const next = {
          name: typeof d.name === "string" ? d.name.slice(0, 60) : s.name,
          line: typeof d.line === "string" ? d.line.slice(0, 120) : s.line,
          hours: typeof d.hours === "string" ? d.hours.slice(0, 80) : s.hours,
          colour: typeof d.colour === "string" && COLOURS[d.colour] ? d.colour : s.colour,
        };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);
  const c = COLOURS[sign.colour] || COLOURS.terracotta;
  const h = now.getHours();
  const greeting = h >= 5 && h < 12 ? T.greet[0] : h >= 12 && h < 18 ? T.greet[1] : T.greet[2];
  const open = sign.hours ? openNow(sign.hours, now) : null;
  const u = Math.min(width / 100, height / 62);
  return (
    <View style={[s.screen, { backgroundColor: c.bg }]}>
      <View style={[s.blob, { width: u * 80, height: u * 80, borderRadius: u * 40, left: -u * 25, bottom: -u * 35, backgroundColor: c.deep }]} />
      <View style={[s.blob, { width: u * 46, height: u * 46, borderRadius: u * 23, right: -u * 10, top: -u * 14, backgroundColor: c.deep }]} />
      <View style={[s.blob, { width: u * 5, height: u * 5, borderRadius: u * 2.5, right: u * 30, top: u * 14, backgroundColor: c.dot }]} />
      <View style={[s.blob, { width: u * 3, height: u * 3, borderRadius: u * 1.5, left: u * 16, top: u * 10, backgroundColor: c.dot }]} />
      <View style={s.center}>
        <Text style={[s.small, { color: c.soft, fontSize: u * 3.4 }]}>{greeting}</Text>
        <Text style={[s.big, { color: c.text, fontSize: u * (sign.name.length > 18 ? 8 : 11) }]} numberOfLines={2}>
          {sign.name || T.welcome}
        </Text>
        {sign.line ? <Text style={[s.small, { color: c.soft, fontSize: u * 3.2, marginTop: u }]}>{sign.line}</Text> : null}
        {sign.hours ? (
          <View style={[s.pill, { backgroundColor: c.deep, paddingVertical: u * 1.4, paddingHorizontal: u * 3.6, marginTop: u * 4, borderRadius: u * 5 }]}>
            {open !== null ? <View style={{ width: u * 1.8, height: u * 1.8, borderRadius: u, backgroundColor: open ? "#7ee08a" : "#ff8f8f", marginRight: u * 1.4 }} /> : null}
            <Text style={[s.small, { color: c.text, fontSize: u * 2.8 }]}>
              {open === null ? "" : `${open ? T.open : T.closed} · `}{T.today} {sign.hours}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  blob: { position: "absolute", opacity: 0.55 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40 },
  big: { fontWeight: "800", textAlign: "center", letterSpacing: -1 },
  small: { fontWeight: "600", textAlign: "center" },
  pill: { flexDirection: "row", alignItems: "center" },
});
