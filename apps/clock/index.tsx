// Sky clock: the time and the date over a sky that follows the hour (dawn, day, sunset,
// night), with the sun or the moon on its way across.
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen } from "mosaipy";

const LANG = (() => { try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; } })();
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

type Sky = { top: string; bottom: string; text: string; soft: string; body: string; glow: string; night: boolean };

// Colours for each part of the day. The screen is filled with the bottom colour, the top band
// with the top one: a calm gradient without a gradient library.
function skyAt(h: number): Sky {
  if (h >= 5 && h < 8) return { top: "#f6a77a", bottom: "#fcd9b8", text: "#4a2c2a", soft: "#7a4b40", body: "#fff3d6", glow: "#ffe4b5", night: false };
  if (h >= 8 && h < 17) return { top: "#6cb6f2", bottom: "#cfe9ff", text: "#0f2f5c", soft: "#2f5d8f", body: "#ffd34d", glow: "#fff1b3", night: false };
  if (h >= 17 && h < 20) return { top: "#e8657a", bottom: "#f8b38a", text: "#3b1631", soft: "#6e2f4f", body: "#ffd08a", glow: "#ffe1c2", night: false };
  return { top: "#101a3d", bottom: "#24356e", text: "#eef2ff", soft: "#aab6e6", body: "#f2f0e6", glow: "#3a4c8f", night: true };
}

// A colour between a and b (t from 0 to 1).
function mix(a: string, b: string, t: number) {
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return "#" + [0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * t).toString(16).padStart(2, "0")).join("");
}
const STRIPS = 28;

const pad = (n: number) => (n < 10 ? "0" + n : String(n));

export default function Clock() {
  const now = useNow(1000);
  const { width, height } = useScreen();
  const sky = skyAt(now.getHours());
  // Where the sun (or moon) is on its arc: left at the start of its part of the day, right at the end.
  const minutes = now.getHours() * 60 + now.getMinutes();
  const t = sky.night ? ((minutes - 20 * 60 + 1440) % 1440) / (9 * 60) : (minutes - 5 * 60) / (15 * 60);
  const x = Math.max(0.06, Math.min(0.94, t)) * width;
  const y = height * (0.42 - 0.3 * Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
  const disc = Math.min(width, height) * 0.13;
  const big = Math.min(width * 0.22, height * 0.34);
  const date = (() => {
    return longDate(now, LANG);
  })();
  return (
    <View style={[s.screen, { backgroundColor: sky.bottom }]}>
      {/* A gradient from thin strips: no gradient library on the tablet. */}
      {Array.from({ length: STRIPS }, (_, i) => (
        <View key={"g" + i} style={[s.band, { top: (i * height) / STRIPS, height: height / STRIPS + 1, backgroundColor: mix(sky.top, sky.bottom, Math.min(1, (i / (STRIPS - 1)) * 1.25)) }]} />
      ))}
      {sky.night ? [0.12, 0.27, 0.41, 0.63, 0.78, 0.9].map((p, i) => (
        <View key={i} style={[s.star, { left: p * width, top: (0.08 + ((i * 37) % 30) / 100) * height }]} />
      )) : null}
      {[2.6, 2, 1.5].map((k, i) => (
        <View key={"h" + i} style={{ position: "absolute", left: x - disc * k / 2, top: y - disc * k / 2, width: disc * k, height: disc * k, borderRadius: disc * k / 2, backgroundColor: sky.glow, opacity: 0.18 }} />
      ))}
      <View style={{ position: "absolute", left: x - disc / 2, top: y - disc / 2, width: disc, height: disc, borderRadius: disc / 2, backgroundColor: sky.body }} />
      <View style={[s.hills, { height: height * 0.16, backgroundColor: sky.top, opacity: 0.35 }]} />
      <View style={s.center}>
        <Text style={[s.time, { fontSize: big, color: sky.text }]}>
          {pad(now.getHours())}<Text style={{ opacity: now.getSeconds() % 2 ? 0.4 : 1 }}>:</Text>{pad(now.getMinutes())}
        </Text>
        <Text style={[s.date, { color: sky.soft, fontSize: Math.max(18, big * 0.17) }]}>{date}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  band: { position: "absolute", left: 0, right: 0 },
  hills: { position: "absolute", left: -40, right: -40, bottom: -20, borderTopLeftRadius: 400, borderTopRightRadius: 400 },
  star: { position: "absolute", width: 4, height: 4, borderRadius: 2, backgroundColor: "#ffffff", opacity: 0.8 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: "18%" },
  time: { fontWeight: "300", fontVariant: ["tabular-nums"], letterSpacing: -2 },
  date: { marginTop: 4, fontWeight: "500", textTransform: "capitalize" },
});
