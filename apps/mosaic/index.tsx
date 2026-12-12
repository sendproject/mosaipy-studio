// Mosaic: rounded tiles in warm colours that change, a few at a time, every two seconds. A
// quiet screen for when there's nothing else to show. Palettes: "sunset" (default), "sea",
// "garden"; change it with a message from the account: {"palette": "sea"}.
import { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { useScreen, messages, storage } from "mosaipy";

const PALETTES: Record<string, { bg: string; tiles: string[] }> = {
  sunset: { bg: "#2a1626", tiles: ["#ff7a59", "#ffb347", "#ffd27a", "#e8576e", "#b8467a", "#7d3f8c", "#f6a6a1"] },
  sea: { bg: "#0b2233", tiles: ["#1b98e0", "#4fc3f7", "#80deea", "#26a69a", "#0d6e8f", "#b3e5fc", "#3949ab"] },
  garden: { bg: "#1d2a17", tiles: ["#7cb342", "#aed581", "#ffd54f", "#ff8a65", "#4db6ac", "#c5e1a5", "#f06292"] },
};
const KEY = "mosaic.palette";

export default function Mosaic() {
  const { width, height } = useScreen();
  const [palette, setPalette] = useState("sunset");
  const p = PALETTES[palette] || PALETTES.sunset;
  const side = Math.max(56, Math.min(width, height) / 5);
  const cols = Math.ceil(width / side), rows = Math.ceil(height / side);
  const pick = () => p.tiles[Math.floor(Math.random() * p.tiles.length)];
  const [tiles, setTiles] = useState<string[]>(() => Array.from({ length: cols * rows }, pick));
  useEffect(() => {
    storage.get(KEY).then((x) => { if (x && PALETTES[x]) setPalette(x); }).catch(() => {});
    return messages.listen((d: any) => {
      if (typeof d?.palette === "string" && PALETTES[d.palette]) { setPalette(d.palette); storage.set(KEY, d.palette).catch(() => {}); }
    });
  }, []);
  useEffect(() => {
    setTiles(Array.from({ length: cols * rows }, pick));
    const id = setInterval(() => {
      setTiles((t) => {
        const next = t.slice();
        for (let k = 0; k < Math.max(1, Math.floor(next.length / 10)); k++) next[Math.floor(Math.random() * next.length)] = pick();
        return next;
      });
    }, 2000);
    return () => clearInterval(id);
  }, [cols, rows, palette]);
  return (
    <View style={[s.screen, { backgroundColor: p.bg }]}>
      {tiles.map((c, i) => (
        <View key={i} style={{ width: side, height: side, padding: side * 0.07 }}>
          <View style={{ flex: 1, borderRadius: side * 0.22, backgroundColor: c, opacity: 0.92 }} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, flexDirection: "row", flexWrap: "wrap", overflow: "hidden" },
});
