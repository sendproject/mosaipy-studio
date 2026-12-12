// World clocks: the time in up to six cities side by side, each card light by day and dark
// by night, with how many hours it is ahead of or behind the tablet.
// Without settings: London, New York, Tokyo, Sydney. Set it with a message from the account:
//   {"cities": [{"name": "Milan", "zone": "Europe/Rome"}, {"name": "Dubai", "zone": "Asia/Dubai"}]}
// "zone" is a time zone name (Europe/Rome, America/New_York...). Summer time follows by itself.
// On Android 5 and 6 a zone the mini app doesn't list needs its hours from universal time too:
//   {"name": "Kathmandu", "zone": "Asia/Kathmandu", "offset": 5.75}
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useScreen, messages, storage } from "mosaipy";

const TEXTS: Record<string, { same: string; ahead: string; behind: string; tomorrow: string; yesterday: string; here: string }> = {
  en: { same: "same time", ahead: "ahead", behind: "behind", tomorrow: "tomorrow", yesterday: "yesterday", here: "Here" },
  it: { same: "stessa ora", ahead: "avanti", behind: "indietro", tomorrow: "domani", yesterday: "ieri", here: "Qui" },
  es: { same: "misma hora", ahead: "más", behind: "menos", tomorrow: "mañana", yesterday: "ayer", here: "Aquí" },
  fr: { same: "même heure", ahead: "d'avance", behind: "de retard", tomorrow: "demain", yesterday: "hier", here: "Ici" },
  de: { same: "gleiche Zeit", ahead: "voraus", behind: "zurück", tomorrow: "morgen", yesterday: "gestern", here: "Hier" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

type City = { name: string; zone: string; offset?: number };
const DEFAULT: City[] = [
  { name: "London", zone: "Europe/London" },
  { name: "New York", zone: "America/New_York" },
  { name: "Tokyo", zone: "Asia/Tokyo" },
  { name: "Sydney", zone: "Australia/Sydney" },
];
const KEY = "world-clock.cities";

// Old tablets (Android 5 and 6) don't know time zones. For them, the common zones are
// written here: minutes from universal time, and which summer-time rule they follow.
// "eu": last Sunday of March to last Sunday of October. "us": second Sunday of March to first
// Sunday of November. "au", "nz", "cl": the southern ones, from spring to autumn across the
// new year. A zone that isn't here can carry its own "offset" (hours) in the message.
const ZONES: Record<string, [number, string]> = {
  "UTC": [0, ""], "Europe/London": [0, "eu"], "Europe/Dublin": [0, "eu"], "Europe/Lisbon": [0, "eu"], "Atlantic/Reykjavik": [0, ""],
  "Europe/Madrid": [60, "eu"], "Europe/Paris": [60, "eu"], "Europe/Rome": [60, "eu"], "Europe/Berlin": [60, "eu"], "Europe/Amsterdam": [60, "eu"],
  "Europe/Brussels": [60, "eu"], "Europe/Vienna": [60, "eu"], "Europe/Zurich": [60, "eu"], "Europe/Stockholm": [60, "eu"], "Europe/Oslo": [60, "eu"],
  "Europe/Copenhagen": [60, "eu"], "Europe/Prague": [60, "eu"], "Europe/Warsaw": [60, "eu"], "Europe/Budapest": [60, "eu"],
  "Europe/Athens": [120, "eu"], "Europe/Helsinki": [120, "eu"], "Europe/Kyiv": [120, "eu"], "Europe/Kiev": [120, "eu"], "Europe/Bucharest": [120, "eu"], "Europe/Sofia": [120, "eu"],
  "Europe/Istanbul": [180, ""], "Europe/Moscow": [180, ""],
  "America/New_York": [-300, "us"], "America/Toronto": [-300, "us"], "America/Chicago": [-360, "us"], "America/Denver": [-420, "us"], "America/Phoenix": [-420, ""],
  "America/Los_Angeles": [-480, "us"], "America/Vancouver": [-480, "us"], "America/Anchorage": [-540, "us"], "Pacific/Honolulu": [-600, ""],
  "America/Mexico_City": [-360, ""], "America/Bogota": [-300, ""], "America/Lima": [-300, ""], "America/Sao_Paulo": [-180, ""], "America/Argentina/Buenos_Aires": [-180, ""], "America/Santiago": [-240, "cl"],
  "Africa/Lagos": [60, ""], "Africa/Johannesburg": [120, ""], "Africa/Nairobi": [180, ""],
  "Asia/Riyadh": [180, ""], "Asia/Dubai": [240, ""], "Asia/Karachi": [300, ""], "Asia/Kolkata": [330, ""], "Asia/Dhaka": [360, ""], "Asia/Bangkok": [420, ""],
  "Asia/Jakarta": [420, ""], "Asia/Ho_Chi_Minh": [420, ""], "Asia/Shanghai": [480, ""], "Asia/Hong_Kong": [480, ""], "Asia/Singapore": [480, ""], "Asia/Manila": [480, ""],
  "Asia/Taipei": [480, ""], "Asia/Tokyo": [540, ""], "Asia/Seoul": [540, ""],
  "Australia/Perth": [480, ""], "Australia/Adelaide": [570, "au"], "Australia/Brisbane": [600, ""], "Australia/Sydney": [600, "au"], "Australia/Melbourne": [600, "au"], "Pacific/Auckland": [720, "nz"],
};
/** The n-th Sunday of a month (n = 0: the last one), as a universal-time day in ms. */
function sunday(year: number, month: number, n: number): number {
  if (n === 0) {
    const last = new Date(Date.UTC(year, month + 1, 0));
    return last.getTime() - last.getUTCDay() * 86400000;
  }
  const first = new Date(Date.UTC(year, month, 1));
  return first.getTime() + (((7 - first.getUTCDay()) % 7) + (n - 1) * 7) * 86400000;
}
const HOUR = 3600000;
/** Is summer time on at `t` (ms) for a zone `standard` minutes from universal time? */
function summer(rule: string, standard: number, t: number): boolean {
  const y = new Date(t).getUTCFullYear();
  const local = (day: number, hour: number, minutes: number) => day + hour * HOUR - minutes * 60000;
  if (rule === "eu") return t >= sunday(y, 2, 0) + HOUR && t < sunday(y, 9, 0) + HOUR;
  if (rule === "us") return t >= local(sunday(y, 2, 2), 2, standard) && t < local(sunday(y, 10, 1), 2, standard + 60);
  // South of the equator summer runs over the new year: on from spring, off in autumn.
  if (rule === "au") return t >= local(sunday(y, 9, 1), 2, standard) || t < local(sunday(y, 3, 1), 3, standard + 60);
  if (rule === "nz") return t >= local(sunday(y, 8, 0), 2, standard) || t < local(sunday(y, 3, 1), 3, standard + 60);
  if (rule === "cl") return t >= local(sunday(y, 8, 1), 0, standard) || t < local(sunday(y, 3, 1), 0, standard + 60);
  return false;
}
/** Minutes from universal time in `zone` at `at`, from the table above; null if it isn't there. */
function tableOffset(zone: string, at: Date): number | null {
  const z = ZONES[zone];
  if (!z) return null;
  return z[0] + (summer(z[1], z[0], at.getTime()) ? 60 : 0);
}

/**
 * The wall time in `zone` as minutes since a fixed day. The tablet's own knowledge of time
 * zones first; then the table; then the hours given with the city; null if none of them.
 */
function wallMinutes(at: Date, zone: string, hours?: number): number | null {
  try {
    const text = new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hour12: false }).format(at);
    const m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+)/.exec(text);
    // A tablet that ignores the zone answers with its own time: only an answer for a known
    // zone that agrees with the table within a few hours is taken, or one the table can't check.
    if (m) {
      const wall = Date.UTC(+m[3], +m[1] - 1, +m[2], +m[4] % 24, +m[5]) / 60000;
      const expected = tableOffset(zone, at);
      if (expected === null || Math.abs(wall - Math.floor(at.getTime() / 60000) - expected) <= 90) return wall;
    }
  } catch {}
  const offset = tableOffset(zone, at);
  const minutes = offset !== null ? offset : typeof hours === "number" ? Math.round(hours * 60) : null;
  return minutes === null ? null : Math.floor(at.getTime() / 60000) + minutes;
}
const two = (n: number) => (n < 10 ? "0" : "") + n;

export default function WorldClock() {
  const now = useNow(1000);
  const { width, height } = useScreen();
  const [cities, setCities] = useState<City[]>(DEFAULT);
  useEffect(() => {
    storage.get(KEY).then((x) => { try { const c = x && JSON.parse(x); if (Array.isArray(c) && c.length) setCities(c); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || !Array.isArray(d.cities)) return;
      const next: City[] = d.cities
        .filter((c: any) => c && typeof c.name === "string" && typeof c.zone === "string")
        .slice(0, 6)
        .map((c: any) => ({ name: c.name.slice(0, 24), zone: c.zone.slice(0, 40), offset: typeof c.offset === "number" && Math.abs(c.offset) <= 14 ? c.offset : undefined }));
      setCities(next.length ? next : DEFAULT);
      storage.set(KEY, next.length ? JSON.stringify(next) : "").catch(() => {});
    });
  }, []);

  const local = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()) / 60000;
  const today = Math.floor(local / 1440);
  const n = cities.length;
  const columns = n <= 3 ? n : n === 4 ? 2 : 3;
  const rows = Math.ceil(n / columns);
  const gap = Math.min(width, height) * 0.03;
  const cardWidth = (width - gap * (columns + 1)) / columns;
  const cardHeight = (height - gap * (rows + 1)) / rows;
  const u = Math.min(cardWidth / 46, cardHeight / 30);

  return (
    <View style={[s.screen, { padding: gap / 2 }]}>
      {cities.map((c, i) => {
        const wall = wallMinutes(now, c.zone, c.offset);
        const minutes = wall === null ? null : ((wall % 1440) + 1440) % 1440;
        const hour = minutes === null ? 12 : Math.floor(minutes / 60);
        const night = hour < 6 || hour >= 20;
        const dusk = !night && (hour < 8 || hour >= 18);
        const colours = night ? NIGHT : dusk ? DUSK : DAY;
        const diff = wall === null ? 0 : Math.round((wall - local) / 15) / 4;
        const day = wall === null ? 0 : Math.floor(wall / 1440) - today;
        // A zone the tablet doesn't know: its name with a question mark, so the typo is easy to find.
        const offset = wall === null ? `${c.zone} ?` : diff === 0 ? T.same : `${Math.abs(diff)} h ${diff > 0 ? T.ahead : T.behind}`;
        return (
          <View key={i} style={{ width: cardWidth + gap, height: cardHeight + gap, padding: gap / 2 }}>
            <View style={[s.card, { borderRadius: u * 3, backgroundColor: colours.bg, padding: u * 3.2 }]}>
              {/* The sun or the moon, large and half out of the card. */}
              <View style={{ position: "absolute", right: -u * 5, top: -u * 5, width: u * 20, height: u * 20, borderRadius: u * 10, backgroundColor: colours.disc }} />
              {night ? <View style={{ position: "absolute", right: -u * 1, top: -u * 7.5, width: u * 17, height: u * 17, borderRadius: u * 8.5, backgroundColor: colours.bg }} /> : null}
              {night ? STARS.map((p, k) => (
                <View key={k} style={{ position: "absolute", left: `${p[0]}%`, top: `${p[1]}%`, width: u * p[2], height: u * p[2], borderRadius: u, backgroundColor: "#ffffff", opacity: 0.5 }} />
              )) : null}
              <Text style={[s.name, { fontSize: u * 3.6, color: colours.soft }]} numberOfLines={1}>{c.name}</Text>
              <Text style={[s.time, { fontSize: u * 13.5, color: colours.text, lineHeight: u * 15.5 }]} numberOfLines={1}>
                {minutes === null ? "--:--" : `${two(hour)}:${two(minutes % 60)}`}
              </Text>
              <View style={[s.pill, { backgroundColor: colours.pill, borderRadius: u * 3, paddingVertical: u * 0.7, paddingHorizontal: u * 1.8 }]}>
                <Text style={[s.offset, { fontSize: u * 2.4, color: colours.text }]} numberOfLines={1}>
                  {offset}{day > 0 ? ` · ${T.tomorrow}` : day < 0 ? ` · ${T.yesterday}` : ""}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const DAY = { bg: "#8fd0ff", disc: "#ffd45c", text: "#0d2b45", soft: "#1f4f78", pill: "#ffffff66" };
const DUSK = { bg: "#f6a66b", disc: "#ffe08a", text: "#3f1d0f", soft: "#6b3418", pill: "#ffffff55" };
const NIGHT = { bg: "#141b3a", disc: "#f2f0d8", text: "#f4f6ff", soft: "#a9b4e6", pill: "#ffffff22" };
// Where the stars are, in percent of the card, and their size.
const STARS = [[30, 8, 0.5], [47, 13, 0.35], [61, 6, 0.4], [79, 58, 0.45], [91, 76, 0.5], [73, 88, 0.35], [95, 44, 0.3]];

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0a0f1f", flexDirection: "row", flexWrap: "wrap", alignContent: "center", justifyContent: "center" },
  card: { flex: 1, overflow: "hidden", justifyContent: "flex-end" },
  name: { fontWeight: "700", letterSpacing: 0.5 },
  time: { fontWeight: "300", fontVariant: ["tabular-nums"] },
  pill: { alignSelf: "flex-start" },
  offset: { fontWeight: "600" },
});
