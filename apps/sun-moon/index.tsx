// Sun and moon: where the sun is on its way across the sky right now, today's sunrise and
// sunset, how long the day is, and the phase of the moon. Everything is worked out on the
// tablet from its position and its clock: nothing is asked to the network.
// The sky changes colour with the hour. Without a position (permission not given yet) it
// uses Rome until the tablet knows where it is.
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, useLocation } from "mosaipy";

type Texts = {
  sunrise: string; sunset: string; daylight: string; moon: string; lit: string;
  toSunset: string; toSunrise: string; noSet: string; noRise: string; phases: string[];
};
const TEXTS: Record<string, Texts> = {
  en: { sunrise: "Sunrise", sunset: "Sunset", daylight: "Daylight", moon: "Moon", lit: "lit", toSunset: "to sunset", toSunrise: "to sunrise", noSet: "The sun doesn't set today", noRise: "The sun doesn't rise today",
    phases: ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"] },
  it: { sunrise: "Alba", sunset: "Tramonto", daylight: "Ore di luce", moon: "Luna", lit: "illuminata", toSunset: "al tramonto", toSunrise: "all'alba", noSet: "Oggi il sole non tramonta", noRise: "Oggi il sole non sorge",
    phases: ["Luna nuova", "Luna crescente", "Primo quarto", "Gibbosa crescente", "Luna piena", "Gibbosa calante", "Ultimo quarto", "Luna calante"] },
  es: { sunrise: "Amanecer", sunset: "Atardecer", daylight: "Horas de luz", moon: "Luna", lit: "iluminada", toSunset: "para el atardecer", toSunrise: "para el amanecer", noSet: "Hoy el sol no se pone", noRise: "Hoy el sol no sale",
    phases: ["Luna nueva", "Creciente", "Cuarto creciente", "Gibosa creciente", "Luna llena", "Gibosa menguante", "Cuarto menguante", "Menguante"] },
  fr: { sunrise: "Lever", sunset: "Coucher", daylight: "Durée du jour", moon: "Lune", lit: "éclairée", toSunset: "avant le coucher", toSunrise: "avant le lever", noSet: "Le soleil ne se couche pas aujourd'hui", noRise: "Le soleil ne se lève pas aujourd'hui",
    phases: ["Nouvelle lune", "Premier croissant", "Premier quartier", "Gibbeuse croissante", "Pleine lune", "Gibbeuse décroissante", "Dernier quartier", "Dernier croissant"] },
  de: { sunrise: "Sonnenaufgang", sunset: "Sonnenuntergang", daylight: "Tageslänge", moon: "Mond", lit: "beleuchtet", toSunset: "bis Sonnenuntergang", toSunrise: "bis Sonnenaufgang", noSet: "Die Sonne geht heute nicht unter", noRise: "Die Sonne geht heute nicht auf",
    phases: ["Neumond", "Zunehmende Sichel", "Erstes Viertel", "Zunehmender Mond", "Vollmond", "Abnehmender Mond", "Letztes Viertel", "Abnehmende Sichel"] },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

const RAD = Math.PI / 180;
const turn = (x: number, by: number) => ((x % by) + by) % by;
const two = (n: number) => (n < 10 ? "0" : "") + n;

/**
 * Sunrise or sunset on the local day of `day`, as a time in ms. "never": the sun stays below
 * the horizon all day; "always": it stays above. The usual almanac method, good to a minute or two.
 */
function sunEvent(day: Date, latitude: number, longitude: number, rising: boolean): number | "never" | "always" {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const n = Math.round((start.getTime() - new Date(day.getFullYear(), 0, 0).getTime()) / 86400000);
  const hourOfLongitude = longitude / 15;
  const t = n + ((rising ? 6 : 18) - hourOfLongitude) / 24;
  const anomaly = 0.9856 * t - 3.289;
  const sunLongitude = turn(anomaly + 1.916 * Math.sin(anomaly * RAD) + 0.02 * Math.sin(2 * anomaly * RAD) + 282.634, 360);
  let ascension = turn(Math.atan(0.91764 * Math.tan(sunLongitude * RAD)) / RAD, 360);
  ascension = (ascension + Math.floor(sunLongitude / 90) * 90 - Math.floor(ascension / 90) * 90) / 15;
  const sinDeclination = 0.39782 * Math.sin(sunLongitude * RAD);
  const cosDeclination = Math.cos(Math.asin(sinDeclination));
  const cosHour = (Math.cos(90.833 * RAD) - sinDeclination * Math.sin(latitude * RAD)) / (cosDeclination * Math.cos(latitude * RAD));
  if (cosHour > 1) return "never";
  if (cosHour < -1) return "always";
  const hour = (rising ? 360 - Math.acos(cosHour) / RAD : Math.acos(cosHour) / RAD) / 15;
  const universal = turn(hour + ascension - 0.06571 * t - 6.622 - hourOfLongitude, 24);
  // That hour of the day in universal time, moved to the local day asked for.
  let at = Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) + universal * 3600000;
  while (at < start.getTime()) at += 86400000;
  while (at >= start.getTime() + 86400000) at -= 86400000;
  return at;
}

/** 0 = new moon, 0.5 = full moon, then back to 1. */
function moonPhase(at: Date): number {
  const month = 29.530588853;
  return turn((at.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000, month) / month;
}

const clock = (ms: number) => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
const span = (ms: number) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${two(m % 60)} min`; };
const DOTS = Array.from({ length: 41 }, (_, i) => i / 40);

export default function SunMoon() {
  const now = useNow(30_000);
  const { width, height } = useScreen();
  const position = useLocation() || { latitude: 41.9028, longitude: 12.4964 };
  const rise = sunEvent(now, position.latitude, position.longitude, true);
  const set = sunEvent(now, position.latitude, position.longitude, false);
  const t = now.getTime();
  const known = typeof rise === "number" && typeof set === "number";
  const up = known ? t >= rise && t < set : rise === "always";
  // How far along its way the sun is, 0 at sunrise and 1 at sunset.
  const along = known ? (t - (rise as number)) / ((set as number) - (rise as number)) : 0.5;
  const low = known && up && (along < 0.12 || along > 0.88);
  const sky = up ? (low ? DUSK : DAY) : NIGHT;
  let headline = "", detail = "";
  if (rise === "always") headline = T.noSet;
  else if (rise === "never") headline = T.noRise;
  else if (known && up) { headline = span((set as number) - t); detail = T.toSunset; }
  else if (known) {
    const tomorrow = sunEvent(new Date(t + 86400000), position.latitude, position.longitude, true);
    const next = t < (rise as number) ? (rise as number) : typeof tomorrow === "number" ? tomorrow : t;
    headline = span(next - t); detail = T.toSunrise;
  }

  const phase = moonPhase(now);
  const lit = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const phaseName = T.phases[Math.round(phase * 8) % 8];

  const u = Math.min(width / 100, height / 62);
  const arcWidth = width * 0.72, arcHeight = height * 0.4;
  const left = (width - arcWidth) / 2, base = height * 0.56;
  const point = (p: number) => ({ x: left + arcWidth * p, y: base - Math.sin(p * Math.PI) * arcHeight });
  const sun = point(Math.min(1, Math.max(0, along)));
  const moonSize = u * 10;
  // The moon: a lit disc, the dark half over one side, and in the middle an ellipse that is
  // dark before the quarter and lit after it. Waxing: the lit side is on the right.
  const waxing = phase < 0.5;
  const bulge = Math.abs(Math.cos(phase * 2 * Math.PI));
  const card = (label: string, value: string) => (
    <View style={[s.card, { backgroundColor: sky.card, borderRadius: u * 2, paddingVertical: u * 1.6, paddingHorizontal: u * 2.2, marginRight: u * 1.4 }]}>
      <Text style={[s.label, { fontSize: u * 1.6, color: sky.soft }]}>{label}</Text>
      <Text style={[s.value, { fontSize: u * 3.6, color: sky.text }]}>{value}</Text>
    </View>
  );

  return (
    <View style={[s.screen, { backgroundColor: sky.bg }]}>
      <View style={{ position: "absolute", left: -width * 0.2, top: base, width: width * 1.4, height: width * 1.4, borderRadius: width * 0.7, backgroundColor: sky.ground }} />
      {!up ? STARS.map((p, i) => (
        <View key={i} style={{ position: "absolute", left: p[0] * width, top: p[1] * base, width: u * p[2], height: u * p[2], borderRadius: u, backgroundColor: "#ffffff", opacity: 0.6 }} />
      )) : null}
      {known ? DOTS.map((p, i) => {
        const at = point(p);
        const passed = up && p <= along;
        return <View key={i} style={{ position: "absolute", left: at.x - u * 0.35, top: at.y - u * 0.35, width: u * 0.7, height: u * 0.7, borderRadius: u * 0.35, backgroundColor: sky.text, opacity: passed ? 0.9 : 0.28 }} />;
      }) : null}
      {up ? (
        <View style={{ position: "absolute", left: sun.x - u * 7, top: sun.y - u * 7, width: u * 14, height: u * 14, borderRadius: u * 7, backgroundColor: sky.glow, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: u * 8, height: u * 8, borderRadius: u * 4, backgroundColor: sky.sun }} />
        </View>
      ) : null}
      <View style={[s.center, { top: base - arcHeight * 0.62 }]}>
        <Text style={[s.headline, { fontSize: headline.length > 14 ? u * 4.4 : u * 8, color: sky.text }]}>{headline}</Text>
        {detail ? <Text style={[s.detail, { fontSize: u * 2.6, color: sky.soft }]}>{detail}</Text> : null}
      </View>
      {known ? <Text style={[s.end, { left: left - u * 6, top: base + u * 1.2, width: u * 12, fontSize: u * 2.2, color: sky.soft }]}>{clock(rise as number)}</Text> : null}
      {known ? <Text style={[s.end, { left: left + arcWidth - u * 6, top: base + u * 1.2, width: u * 12, fontSize: u * 2.2, color: sky.soft }]}>{clock(set as number)}</Text> : null}

      <View style={[s.bottom, { left: u * 5, right: u * 5, bottom: u * 4 }]}>
        {known ? card(T.sunrise, clock(rise as number)) : null}
        {known ? card(T.sunset, clock(set as number)) : null}
        {known ? card(T.daylight, span((set as number) - (rise as number))) : null}
        <View style={{ flex: 1 }} />
        <View style={[s.moonCard, { backgroundColor: sky.card, borderRadius: u * 2, paddingVertical: u * 1.4, paddingLeft: u * 2.2, paddingRight: u * 1.8 }]}>
          <View style={{ marginRight: u * 2 }}>
            <Text style={[s.label, { fontSize: u * 1.6, color: sky.soft }]}>{T.moon}</Text>
            <Text style={[s.value, { fontSize: u * 2.6, color: sky.text }]}>{phaseName}</Text>
            <Text style={[s.detail, { fontSize: u * 1.7, color: sky.soft }]}>{Math.round(lit * 100)}% {T.lit}</Text>
          </View>
          <View style={{ width: moonSize, height: moonSize, borderRadius: moonSize / 2, backgroundColor: MOON_LIT, overflow: "hidden" }}>
            <View style={{ position: "absolute", left: waxing ? 0 : moonSize / 2, top: 0, width: moonSize / 2, height: moonSize, backgroundColor: MOON_DARK }} />
            <View style={{ position: "absolute", left: 0, top: 0, width: moonSize, height: moonSize, borderRadius: moonSize / 2, backgroundColor: lit < 0.5 ? MOON_DARK : MOON_LIT, transform: [{ scaleX: Math.max(0.001, bulge) }] }} />
          </View>
        </View>
      </View>
    </View>
  );
}

const MOON_LIT = "#f4f1dc", MOON_DARK = "#2a3052";
const DAY = { bg: "#7cc4f5", ground: "#5aa469", text: "#0e2a40", soft: "#234b6b", card: "#ffffff55", sun: "#ffd23f", glow: "#fff3b055" };
const DUSK = { bg: "#f39a5c", ground: "#7a4a3a", text: "#3a1a0c", soft: "#6b3518", card: "#ffffff44", sun: "#ffe08a", glow: "#fff0c055" };
const NIGHT = { bg: "#10173a", ground: "#0a0f24", text: "#f2f5ff", soft: "#a6b2e3", card: "#ffffff1a", sun: "#ffd23f", glow: "#ffffff22" };
// Stars: across and down the sky as fractions, and their size.
const STARS = [[0.06, 0.2, 0.5], [0.15, 0.6, 0.35], [0.24, 0.12, 0.4], [0.33, 0.45, 0.3], [0.44, 0.08, 0.45], [0.58, 0.16, 0.35], [0.67, 0.5, 0.3], [0.76, 0.1, 0.5], [0.85, 0.36, 0.4], [0.93, 0.7, 0.35], [0.5, 0.82, 0.3], [0.2, 0.9, 0.35]];

const s = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  center: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  headline: { fontWeight: "800", fontVariant: ["tabular-nums"], textAlign: "center" },
  detail: { fontWeight: "600" },
  end: { position: "absolute", textAlign: "center", fontWeight: "700", fontVariant: ["tabular-nums"] },
  bottom: { position: "absolute", flexDirection: "row", alignItems: "stretch" },
  card: { justifyContent: "center" },
  moonCard: { flexDirection: "row", alignItems: "center" },
  label: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.2 },
  value: { fontWeight: "800", fontVariant: ["tabular-nums"] },
});
