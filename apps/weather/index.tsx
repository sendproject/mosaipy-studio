// Weather: the weather where the tablet is, now and for the next hours, on a background that
// follows the sky (sunny, cloudy, rain, snow, night). Forecast from Open-Meteo (no key),
// refreshed every 15 minutes. Without the tablet's location it shows Rome.
import { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNow, useLocation, useScreen } from "mosaipy";

type Forecast = {
  current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number; is_day: number };
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[]; precipitation_probability: number[] };
  daily: { temperature_2m_max: number[]; temperature_2m_min: number[] };
};

const FALLBACK = { latitude: 41.9028, longitude: 12.4964 };

const TEXTS = {
  en: { sky: ["Clear", "Partly cloudy", "Cloudy", "Fog", "Drizzle", "Rain", "Snow", "Showers", "Snow showers", "Storm"], feels: "Feels like", humidity: "Humidity", wind: "Wind", today: "Today", loading: "Looking at the sky…", unavailable: "The forecast isn't reachable right now", noLocation: "Rome · the tablet's location is off", stale: "Not updated since {t}" },
  it: { sky: ["Sereno", "Poco nuvoloso", "Nuvoloso", "Nebbia", "Pioviggine", "Pioggia", "Neve", "Rovesci", "Rovesci di neve", "Temporale"], feels: "Percepita", humidity: "Umidità", wind: "Vento", today: "Oggi", loading: "Guardo il cielo…", unavailable: "Le previsioni ora non sono raggiungibili", noLocation: "Roma · la posizione del tablet è spenta", stale: "Non aggiornato dalle {t}" },
  es: { sky: ["Despejado", "Poco nuboso", "Nublado", "Niebla", "Llovizna", "Lluvia", "Nieve", "Chubascos", "Chubascos de nieve", "Tormenta"], feels: "Sensación", humidity: "Humedad", wind: "Viento", today: "Hoy", loading: "Mirando el cielo…", unavailable: "La previsión no está disponible ahora", noLocation: "Roma · la ubicación de la tableta está desactivada", stale: "Sin actualizar desde las {t}" },
  fr: { sky: ["Dégagé", "Peu nuageux", "Nuageux", "Brouillard", "Bruine", "Pluie", "Neige", "Averses", "Averses de neige", "Orage"], feels: "Ressenti", humidity: "Humidité", wind: "Vent", today: "Aujourd'hui", loading: "Je regarde le ciel…", unavailable: "Les prévisions ne sont pas disponibles pour l'instant", noLocation: "Rome · la position de la tablette est désactivée", stale: "Pas mis à jour depuis {t}" },
  de: { sky: ["Klar", "Leicht bewölkt", "Bewölkt", "Nebel", "Nieselregen", "Regen", "Schnee", "Schauer", "Schneeschauer", "Gewitter"], feels: "Gefühlt", humidity: "Feuchte", wind: "Wind", today: "Heute", loading: "Ich schaue zum Himmel…", unavailable: "Die Vorhersage ist gerade nicht erreichbar", noLocation: "Rom · der Standort des Tablets ist aus", stale: "Nicht aktualisiert seit {t}" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})() as keyof typeof TEXTS;
const T = TEXTS[language] || TEXTS.en;

type Kind = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";
function kindOf(code: number): [Kind, string, string] {
  const c = T.sky;
  if (code === 0) return ["clear", "☀️", c[0]];
  if (code <= 2) return ["partly", "⛅", c[1]];
  if (code === 3) return ["cloudy", "☁️", c[2]];
  if (code <= 48) return ["fog", "🌫️", c[3]];
  if (code <= 57) return ["rain", "🌦️", c[4]];
  if (code <= 67) return ["rain", "🌧️", c[5]];
  if (code <= 77) return ["snow", "❄️", c[6]];
  if (code <= 82) return ["rain", "🌧️", c[7]];
  if (code <= 86) return ["snow", "🌨️", c[8]];
  return ["storm", "⛈️", c[9]];
}

// Background, card and text colours for each kind of sky; night has its own.
const THEMES: Record<Kind | "night", { bg: string; band: string; card: string; text: string; soft: string }> = {
  clear: { bg: "#ffd07a", band: "#ffb347", card: "#ffffff55", text: "#4a2a00", soft: "#7a4b10" },
  partly: { bg: "#bfe0ff", band: "#8cc4f5", card: "#ffffff66", text: "#10325c", soft: "#35608f" },
  cloudy: { bg: "#d5dde8", band: "#aebccd", card: "#ffffff66", text: "#253345", soft: "#4d5f75" },
  fog: { bg: "#e4e2dc", band: "#c9c6bd", card: "#ffffff70", text: "#3a3832", soft: "#6b675d" },
  rain: { bg: "#6f8fb8", band: "#4f6f9a", card: "#ffffff30", text: "#ffffff", soft: "#dbe6f5" },
  snow: { bg: "#eef4fb", band: "#cfe0f2", card: "#ffffffaa", text: "#24406a", soft: "#55709a" },
  storm: { bg: "#4b4f6b", band: "#33364d", card: "#ffffff22", text: "#ffffff", soft: "#c9cce0" },
  night: { bg: "#1c2754", band: "#121a3b", card: "#ffffff1c", text: "#f1f4ff", soft: "#a9b4dd" },
};

export default function Weather() {
  const now = useNow(60_000);
  const found = useLocation();
  // To Open-Meteo only a rounded position (about 1 km): enough for the weather.
  const location = found ? { latitude: Math.round(found.latitude * 100) / 100, longitude: Math.round(found.longitude * 100) / 100 } : FALLBACK;
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const { width, height } = useScreen();
  const [data, setData] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const quarter = Math.floor(now.getTime() / 900_000);

  useEffect(() => {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}` +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day" +
      "&hourly=temperature_2m,weather_code,precipitation_probability&daily=temperature_2m_max,temperature_2m_min" +
      "&timezone=auto&forecast_days=2";
    fetch(url)
      .then((r) => r.json())
      .then((d) => {
        if (!d?.current || !d?.hourly?.time) throw new Error(d?.reason || "no forecast");
        setData(d);
        setFetchedAt(new Date());
        setError(null);
      })
      .catch((e) => setError(String(e?.message || e)));
  }, [quarter, location.latitude.toFixed(2), location.longitude.toFixed(2)]);

  const u = Math.min(width / 100, height / 62);
  if (!data) {
    return (
      <View style={[s.screen, { backgroundColor: THEMES.partly.bg, alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ fontSize: u * 10 }}>⛅</Text>
        <Text style={[s.label, { color: THEMES.partly.soft, fontSize: u * 3, marginTop: u * 2 }]}>{error ? T.unavailable : T.loading}</Text>
      </View>
    );
  }

  const [kind, icon, label] = kindOf(data.current.weather_code);
  const theme = data.current.is_day === 0 && (kind === "clear" || kind === "partly") ? THEMES.night : THEMES[kind];
  const nightIcon = data.current.is_day === 0 && kind === "clear" ? "🌙" : icon;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const nowIso = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(now.getHours())}`;
  const from = Math.max(0, data.hourly.time.findIndex((t) => t.slice(0, 13) >= nowIso));
  const next = data.hourly.time.slice(from + 1, from + 7).map((t, i) => ({
    hour: t.slice(11, 16),
    temp: Math.round(data.hourly.temperature_2m[from + 1 + i]),
    icon: kindOf(data.hourly.weather_code[from + 1 + i])[1],
    rain: data.hourly.precipitation_probability[from + 1 + i],
  }));

  return (
    <View style={[s.screen, { backgroundColor: theme.bg }]}>
      <View style={[s.band, { backgroundColor: theme.band, height: height * 0.42 }]} />
      <View style={[s.circle, { width: u * 70, height: u * 70, borderRadius: u * 35, right: -u * 18, top: -u * 22, backgroundColor: theme.card }]} />
      <View style={[s.now, { paddingHorizontal: u * 6, paddingTop: u * 5 }]}>
        <Text style={{ fontSize: u * 17 }}>{nightIcon}</Text>
        <View style={{ marginLeft: u * 4 }}>
          <Text style={[s.temp, { color: theme.text, fontSize: u * 16 }]}>{Math.round(data.current.temperature_2m)}°</Text>
          <Text style={[s.label, { color: theme.text, fontSize: u * 3.6 }]}>{label}</Text>
          <Text style={[s.label, { color: theme.soft, fontSize: u * 2.4, marginTop: u * 0.6 }]}>
            {T.today} {Math.round(data.daily.temperature_2m_min[0])}° / {Math.round(data.daily.temperature_2m_max[0])}°
          </Text>
          {/* Said on the screen rather than shown as if it were the place and the present. */}
          {!found ? <Text style={[s.label, { color: theme.soft, fontSize: u * 2.1, marginTop: u * 0.4 }]}>{T.noLocation}</Text> : null}
          {error && fetchedAt ? (
            <Text style={[s.label, { color: theme.soft, fontSize: u * 2.1, marginTop: u * 0.4 }]}>
              {T.stale.replace("{t}", `${String(fetchedAt.getHours()).padStart(2, "0")}:${String(fetchedAt.getMinutes()).padStart(2, "0")}`)}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ alignItems: "flex-end" }}>
          {[[T.feels, `${Math.round(data.current.apparent_temperature)}°`], [T.humidity, `${data.current.relative_humidity_2m}%`], [T.wind, `${Math.round(data.current.wind_speed_10m)} km/h`]].map(([k, v]) => (
            <Text key={k} style={[s.label, { color: theme.soft, fontSize: u * 2.4, marginVertical: u * 0.3 }]}>
              {k} <Text style={{ color: theme.text, fontWeight: "700" }}>{v}</Text>
            </Text>
          ))}
        </View>
      </View>
      <View style={[s.hours, { paddingHorizontal: u * 4, marginTop: u * 4 }]}>
        {next.map((p) => (
          <View key={p.hour} style={[s.hour, { backgroundColor: theme.card, borderRadius: u * 3, paddingVertical: u * 2, marginHorizontal: u * 0.8 }]}>
            <Text style={[s.label, { color: theme.soft, fontSize: u * 2.3 }]}>{p.hour}</Text>
            <Text style={{ fontSize: u * 6, marginVertical: u }}>{p.icon}</Text>
            <Text style={[s.label, { color: theme.text, fontSize: u * 3.6, fontWeight: "700" }]}>{p.temp}°</Text>
            <Text style={[s.label, { color: theme.soft, fontSize: u * 2 }]}>💧 {p.rain}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden" },
  band: { position: "absolute", left: 0, right: 0, top: 0, opacity: 0.55 },
  circle: { position: "absolute" },
  now: { flexDirection: "row", alignItems: "center" },
  temp: { fontWeight: "300", letterSpacing: -2 },
  label: { fontWeight: "500" },
  hours: { flexDirection: "row", justifyContent: "center" },
  hour: { flex: 1, alignItems: "center", maxWidth: 220 },
});
