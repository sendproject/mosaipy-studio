// Scoreboard: two halves of the screen, one for each team. A touch on a half gives a point,
// the small button takes one back, and the sets (or games) won are counted underneath.
// For table tennis, table football, cards, volleyball in the yard. The score is kept if the
// tablet restarts. The names can be set with a message from the account:
//   {"home": "Lions", "away": "Tigers"}
import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useScreen, messages, storage } from "mosaipy";

const TEXTS: Record<string, { home: string; away: string; sets: string; reset: string; hold: string; swap: string }> = {
  en: { home: "Home", away: "Guests", sets: "Sets", reset: "New game", hold: "hold to clear", swap: "Swap sides" },
  it: { home: "Casa", away: "Ospiti", sets: "Set", reset: "Nuova partita", hold: "tieni premuto per azzerare", swap: "Cambio campo" },
  es: { home: "Local", away: "Visitante", sets: "Sets", reset: "Nuevo partido", hold: "mantén pulsado para borrar", swap: "Cambio de lado" },
  fr: { home: "Domicile", away: "Visiteurs", sets: "Sets", reset: "Nouvelle partie", hold: "appui long pour effacer", swap: "Changer de côté" },
  de: { home: "Heim", away: "Gäste", sets: "Sätze", reset: "Neues Spiel", hold: "gedrückt halten zum Löschen", swap: "Seitenwechsel" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

// points and sets: [home, away]; swapped: the home team is drawn on the right.
type Saved = { home: string; away: string; points: number[]; sets: number[]; swapped: boolean };
const START: Saved = { home: "", away: "", points: [0, 0], sets: [0, 0], swapped: false };
const KEY = "scoreboard.saved";
const COLOURS = [{ bg: "#1f5fbf", deep: "#184c99", soft: "#cfe0fb" }, { bg: "#d6453d", deep: "#b3352e", soft: "#fbd5d2" }];

export default function Scoreboard() {
  const { width, height } = useScreen();
  const [saved, setSaved] = useState<Saved>(START);
  const change = (f: (s: Saved) => Saved) => setSaved((s) => {
    const next = f(s);
    storage.set(KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      change((s) => ({
        ...s,
        home: typeof d.home === "string" ? d.home.slice(0, 24) : s.home,
        away: typeof d.away === "string" ? d.away.slice(0, 24) : s.away,
      }));
    });
  }, []);

  const bump = (field: "points" | "sets", team: number, by: number) => change((s) => {
    const list = s[field].slice();
    list[team] = Math.max(0, Math.min(999, (list[team] || 0) + by));
    return { ...s, [field]: list };
  });
  // A set won: one more set for that team and the points start again.
  const wonSet = (team: number) => change((s) => {
    const sets = s.sets.slice();
    sets[team] = Math.min(99, (sets[team] || 0) + 1);
    return { ...s, sets, points: [0, 0] };
  });

  const side = width >= height;
  const halfW = side ? width / 2 : width;
  const halfH = side ? height : height / 2;
  const u = Math.min(halfW / 50, halfH / 62);
  const order = saved.swapped ? [1, 0] : [0, 1];
  const names = [saved.home || T.home, saved.away || T.away];
  const puck = u * 11;

  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column" }]}>
      {order.map((team, place) => {
        const c = COLOURS[team];
        const points = saved.points[team] || 0;
        return (
          <TouchableOpacity key={team} activeOpacity={0.85} onPress={() => bump("points", team, 1)} style={[s.half, { backgroundColor: c.bg, paddingVertical: u * 4 }, !side && (place === 0 ? { paddingBottom: puck * 0.5 } : { paddingTop: puck * 0.5 })]}>
            <Text style={[s.name, { fontSize: u * 4.4, color: c.soft, maxWidth: halfW - u * 8 }]} numberOfLines={1}>{names[team]}</Text>
            <Text style={[s.points, { fontSize: u * (points > 99 ? 24 : 34), lineHeight: u * 38 }]}>{points}</Text>
            {/* The small buttons stay towards the outer edge: the middle of the screen is for the two below. */}
            <View style={[s.tools, side && { alignSelf: place === 0 ? "flex-start" : "flex-end", marginHorizontal: u * 3 }]}>
              <TouchableOpacity activeOpacity={0.6} onPress={() => bump("points", team, -1)} style={[s.tool, { backgroundColor: c.deep, width: u * 10, height: u * 7, borderRadius: u * 2, marginHorizontal: u }]}>
                <Text style={[s.toolText, { fontSize: u * 3.6 }]}>−1</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.6} onPress={() => wonSet(team)} onLongPress={() => bump("sets", team, -1)} style={[s.tool, { backgroundColor: c.deep, height: u * 7, borderRadius: u * 2, paddingHorizontal: u * 2.6, marginHorizontal: u, flexDirection: "row" }]}>
                <Text style={[s.setsLabel, { fontSize: u * 2.4, color: c.soft, marginRight: u * 1.6 }]}>{T.sets}</Text>
                <Text style={[s.toolText, { fontSize: u * 4 }]}>{saved.sets[team] || 0}</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        );
      })}
      <View pointerEvents="box-none" style={[s.middle, { left: width / 2 - puck * 1.5, width: puck * 3 }, side ? { bottom: u * 4 + 4 + (u * 7 - puck * 0.62) / 2 } : { top: height / 2 - puck * 0.31 }]}>
        <TouchableOpacity activeOpacity={0.7} onPress={() => change((v) => ({ ...v, swapped: !v.swapped }))} style={[s.pill, { height: puck * 0.62, borderRadius: puck * 0.31, marginHorizontal: u * 0.6 }]}>
          <Text style={[s.pillText, { fontSize: u * 2.4 }]}>⇄</Text>
        </TouchableOpacity>
        <TouchableOpacity activeOpacity={0.7} onLongPress={() => change((v) => ({ ...v, points: [0, 0], sets: [0, 0] }))} style={[s.pill, { flex: 2.4, height: puck * 0.62, borderRadius: puck * 0.31, marginHorizontal: u * 0.6 }]}>
          <Text style={[s.pillText, { fontSize: u * 1.9 }]} numberOfLines={1}>{T.reset}</Text>
          <Text style={[s.pillHint, { fontSize: u * 1.2 }]} numberOfLines={1}>{T.hold}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#101114" },
  half: { flex: 1, alignItems: "center", justifyContent: "space-between" },
  name: { fontWeight: "800", textTransform: "uppercase", letterSpacing: 2 },
  points: { color: "#ffffff", fontWeight: "900", fontVariant: ["tabular-nums"] },
  tools: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  tool: { alignItems: "center", justifyContent: "center" },
  toolText: { color: "#ffffff", fontWeight: "800", fontVariant: ["tabular-nums"] },
  setsLabel: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 1 },
  middle: { position: "absolute", flexDirection: "row", alignItems: "center" },
  pill: { flex: 1, backgroundColor: "#101114", alignItems: "center", justifyContent: "center", elevation: 4 },
  pillText: { color: "#ffffff", fontWeight: "800" },
  pillHint: { color: "#8b8f99", fontWeight: "600" },
});
