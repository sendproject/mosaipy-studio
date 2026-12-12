// Announcements: a few full-screen notices, one after the other, each on its own colour.
// For a shop window, a waiting room, an office hall, a school corridor.
// Set them with a message from the account (up to twelve):
//   {"seconds": 10, "slides": [
//     {"title": "Closed on Monday", "text": "We are back on Tuesday at 9", "colour": "coral"},
//     {"title": "New: sourdough", "text": "Baked every morning", "colour": "forest"}]}
// colours: coral, forest, ocean, plum, sun, ink. Touching the screen goes to the next one.
import { useEffect, useRef, useState } from "react";
import { Animated, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useScreen, messages, storage } from "mosaipy";

const TEXTS: Record<string, { title: string; text: string }[]> = {
  en: [
    { title: "Your notices here", text: "Send a message from your account with the slides to show" },
    { title: "One after the other", text: "Each stays ten seconds, or as long as you choose" },
  ],
  it: [
    { title: "Qui i tuoi avvisi", text: "Manda un messaggio dal tuo account con gli avvisi da mostrare" },
    { title: "Uno dopo l'altro", text: "Ognuno resta dieci secondi, o quanto decidi tu" },
  ],
  es: [
    { title: "Aquí tus avisos", text: "Envía un mensaje desde tu cuenta con los avisos que quieres mostrar" },
    { title: "Uno tras otro", text: "Cada uno se queda diez segundos, o lo que tú decidas" },
  ],
  fr: [
    { title: "Vos annonces ici", text: "Envoyez un message depuis votre compte avec les annonces à afficher" },
    { title: "L'une après l'autre", text: "Chacune reste dix secondes, ou le temps que vous choisissez" },
  ],
  de: [
    { title: "Hier stehen deine Hinweise", text: "Schicke aus deinem Konto eine Nachricht mit den Hinweisen" },
    { title: "Einer nach dem anderen", text: "Jeder bleibt zehn Sekunden oder so lange, wie du willst" },
  ],
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();

const COLOURS: Record<string, { bg: string; deep: string; text: string; soft: string }> = {
  coral: { bg: "#ef6f5e", deep: "#d9543f", text: "#fff8f3", soft: "#ffe0d6" },
  forest: { bg: "#2f6b4f", deep: "#24553e", text: "#f3fbf5", soft: "#c9e8d6" },
  ocean: { bg: "#2c6fb3", deep: "#225a94", text: "#f2f8ff", soft: "#cfe3f7" },
  plum: { bg: "#7b3f8c", deep: "#643173", text: "#fcf4ff", soft: "#ecd3f3" },
  sun: { bg: "#f7b733", deep: "#eea31a", text: "#3a2600", soft: "#6b4a05" },
  ink: { bg: "#1f2430", deep: "#151922", text: "#f5f7fb", soft: "#b7c0d4" },
};
const ORDER = ["coral", "ocean", "forest", "sun", "plum", "ink"];

type Slide = { title: string; text: string; colour: string };
type Saved = { slides: Slide[]; seconds: number };
const KEY = "slides.saved";

export default function Slides() {
  const { width, height } = useScreen();
  const [saved, setSaved] = useState<Saved>({ slides: [], seconds: 10 });
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const bar = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        const next: Saved = {
          slides: Array.isArray(d.slides)
            ? d.slides
              .filter((x: any) => x && typeof x.title === "string" && x.title.trim())
              .slice(0, 12)
              .map((x: any) => ({ title: x.title.slice(0, 80), text: typeof x.text === "string" ? x.text.slice(0, 200) : "", colour: typeof x.colour === "string" && COLOURS[x.colour] ? x.colour : "" }))
            : s.slides,
          seconds: Number(d.seconds) >= 3 && Number(d.seconds) <= 600 ? Math.round(Number(d.seconds)) : s.seconds,
        };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
      setIndex(0);
    });
  }, []);

  const slides: Slide[] = saved.slides.length ? saved.slides : (TEXTS[language] || TEXTS.en).map((x) => ({ ...x, colour: "" }));
  const count = slides.length;
  const current = index % count;
  // The next one fades in; the bar under the dots fills while the slide is up.
  const go = (to: number) => {
    Animated.timing(fade, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => {
      setIndex(to);
      Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    });
  };
  useEffect(() => {
    bar.setValue(0);
    const run = Animated.timing(bar, { toValue: 1, duration: saved.seconds * 1000, useNativeDriver: false });
    run.start();
    const next = count > 1 ? setTimeout(() => go((current + 1) % count), saved.seconds * 1000) : null;
    return () => { run.stop(); if (next) clearTimeout(next); };
  }, [current, count, saved.seconds]);

  const slide = slides[current];
  const c = COLOURS[slide.colour] || COLOURS[ORDER[current % ORDER.length]];
  const u = Math.min(width / 100, height / 62);
  const long = slide.title.length > 28;
  const dot = u * 1.3;
  return (
    <TouchableOpacity activeOpacity={1} onPress={() => count > 1 && go((current + 1) % count)} style={[s.screen, { backgroundColor: c.bg }]}>
      <View style={{ position: "absolute", left: -u * 18, bottom: -u * 26, width: u * 70, height: u * 70, borderRadius: u * 35, backgroundColor: c.deep }} />
      <View style={{ position: "absolute", right: -u * 12, top: -u * 16, width: u * 44, height: u * 44, borderRadius: u * 22, backgroundColor: c.deep, opacity: 0.7 }} />
      <Animated.View style={[s.body, { opacity: fade, paddingHorizontal: u * 9 }]}>
        <Text style={[s.title, { color: c.text, fontSize: u * (long ? 8 : 11), lineHeight: u * (long ? 9.4 : 12.6) }]} numberOfLines={3}>{slide.title}</Text>
        {slide.text ? <Text style={[s.text, { color: c.soft, fontSize: u * 4, lineHeight: u * 5.4, marginTop: u * 2.4 }]} numberOfLines={4}>{slide.text}</Text> : null}
      </Animated.View>
      {count > 1 ? (
        <View style={[s.dots, { bottom: u * 5 }]}>
          {slides.map((_, i) => (
            <View key={i} style={{ width: i === current ? dot * 6 : dot, height: dot, borderRadius: dot / 2, marginHorizontal: dot * 0.45, backgroundColor: c.text, opacity: i === current ? 1 : 0.4, overflow: "hidden" }}>
              {i === current ? <Animated.View style={{ height: dot, backgroundColor: c.deep, opacity: 0.55, width: bar.interpolate({ inputRange: [0, 1], outputRange: [0, dot * 6] }) }} /> : null}
            </View>
          ))}
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, overflow: "hidden", justifyContent: "center" },
  body: { alignItems: "flex-start" },
  title: { fontWeight: "800" },
  text: { fontWeight: "500" },
  dots: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", alignItems: "center" },
});
