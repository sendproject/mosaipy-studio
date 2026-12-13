// Guest Wi-Fi: the name of the network, the password in large letters and a QR code that a
// phone's camera reads to join without typing. For the hall of a B&B, a waiting room, a
// café, the living room when friends come. The code is drawn on the tablet: the password
// goes nowhere else, and it is kept in the tablet's storage to be there after a restart.
// Set it with a message from the account:
//   {"name": "Casa Rossi", "ssid": "Rossi-Guests", "password": "welcome-2026", "note": "Check-out by 10:30"}
// "security": "WPA" (the default, also for WPA2 and WPA3), "WEP" or "none" for an open
// network; "showPassword": false draws the code without writing the password.
import { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, PixelRatio } from "react-native";
import { useScreen, messages, storage } from "mosaipy";

type Texts = { title: string; network: string; password: string; open: string; scan: string; setup: string; long: string };
const TEXTS: Record<string, Texts> = {
  en: { title: "Guest Wi-Fi", network: "Network", password: "Password", open: "Open network, no password", scan: "Point your phone's camera at the code to join", setup: "Send the network name and the password from your account to show them here", long: "The name and the password are too long for the code: type them by hand" },
  it: { title: "Wi-Fi ospiti", network: "Rete", password: "Password", open: "Rete aperta, senza password", scan: "Inquadra il codice con la fotocamera del telefono per collegarti", setup: "Manda dal tuo account il nome della rete e la password per mostrarli qui", long: "Il nome e la password sono troppo lunghi per il codice: vanno scritti a mano" },
  es: { title: "Wi-Fi para invitados", network: "Red", password: "Contraseña", open: "Red abierta, sin contraseña", scan: "Apunta la cámara del teléfono al código para conectarte", setup: "Envía desde tu cuenta el nombre de la red y la contraseña para mostrarlos aquí", long: "El nombre y la contraseña son demasiado largos para el código: escríbelos a mano" },
  fr: { title: "Wi-Fi invités", network: "Réseau", password: "Mot de passe", open: "Réseau ouvert, sans mot de passe", scan: "Visez le code avec l'appareil photo du téléphone pour vous connecter", setup: "Envoyez depuis votre compte le nom du réseau et le mot de passe pour les afficher ici", long: "Le nom et le mot de passe sont trop longs pour le code : saisissez-les à la main" },
  de: { title: "Gäste-WLAN", network: "Netzwerk", password: "Passwort", open: "Offenes Netzwerk, kein Passwort", scan: "Die Handykamera auf den Code richten, um sich zu verbinden", setup: "Schicke aus deinem Konto den Netzwerknamen und das Passwort, um sie hier zu zeigen", long: "Name und Passwort sind zu lang für den Code: bitte von Hand eingeben" },
};
const language = (() => {
  try { return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2); } catch { return "en"; }
})();
const T = TEXTS[language] || TEXTS.en;

type Saved = { name: string; ssid: string; password: string; security: string; note: string; show: boolean };
const START: Saved = { name: "", ssid: "", password: "", security: "WPA", note: "", show: true };
const KEY = "wifi.saved";

/** The bytes of a text in UTF-8 (TextEncoder is missing on old tablets). */
function utf8(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let c = text.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) c = 0x10000 + ((c - 0xd800) << 10) + (text.charCodeAt(++i) - 0xdc00);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
/** What a phone expects in a Wi-Fi code: WIFI:T:WPA;S:name;P:password;; with \ before ; , : " and \ */
function wifiText(s: Saved): string {
  const safe = (x: string) => x.replace(/([\\;,:"])/g, "\\$1");
  const kind = s.security === "none" || !s.password ? "nopass" : s.security === "WEP" ? "WEP" : "WPA";
  return `WIFI:T:${kind};S:${safe(s.ssid)};${kind === "nopass" ? "" : `P:${safe(s.password)};`};`;
}

// ---------------------------------------------------------------- the QR code
// A QR code of version 1 to 6 (21 to 41 modules a side), bytes, error correction M: up to
// 106 bytes. A longer text, up to 134 bytes, gets version 6 with the lighter correction L:
// that holds the longest network name with the longest password. Returns the rows,
// true = dark; null when the text is too long.

// The sizes, smallest first: version, data bytes in all, blocks they are split in,
// correction bytes per block, and the level as the format strip writes it (M = 0, L = 1).
const SIZES = [[1, 16, 1, 10, 0], [2, 28, 1, 16, 0], [3, 44, 1, 26, 0], [4, 64, 2, 18, 0], [5, 86, 2, 24, 0], [6, 108, 4, 16, 0], [6, 136, 2, 18, 1]];
/** Product of two bytes in the field the code's error correction uses. */
function times(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function qr(bytes: number[]): boolean[][] | null {
  const fit = SIZES.filter((x) => bytes.length <= x[1] - 2)[0];
  if (!fit) return null;
  const [version, total, blocks, extra, level] = fit;
  const size = 17 + 4 * version;

  // The message: "bytes" mark, length, the bytes, a short end mark, then filling up to the size.
  const bits: number[] = [];
  const put = (value: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, total * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let fill = 0xec; data.length < total; fill ^= 0xec ^ 0x11) data.push(fill);

  // Error correction (Reed-Solomon) for each block, then the blocks woven together.
  const divisor: number[] = Array.from({ length: extra }, () => 0);
  divisor[extra - 1] = 1;
  for (let i = 0, root = 1; i < extra; i++, root = times(root, 2)) {
    for (let j = 0; j < extra; j++) {
      divisor[j] = times(divisor[j], root);
      if (j + 1 < extra) divisor[j] ^= divisor[j + 1];
    }
  }
  const per = total / blocks;
  const parts: number[][] = [], checks: number[][] = [];
  for (let b = 0; b < blocks; b++) {
    const part = data.slice(b * per, (b + 1) * per);
    const rest: number[] = Array.from({ length: extra }, () => 0);
    for (const byte of part) {
      const factor = byte ^ rest.shift()!;
      rest.push(0);
      divisor.forEach((d, i) => { rest[i] ^= times(d, factor); });
    }
    parts.push(part);
    checks.push(rest);
  }
  const all: number[] = [];
  for (let i = 0; i < per; i++) parts.forEach((p) => all.push(p[i]));
  for (let i = 0; i < extra; i++) checks.forEach((c) => all.push(c[i]));

  // The fixed drawings: timing lines, the three corner squares, the small square, the format strip.
  const grid = (): boolean[][] => Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  const dark = grid(), fixed = grid();
  const set = (m: boolean[][], x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    m[y][x] = on;
    fixed[y][x] = true;
  };
  for (let i = 0; i < size; i++) { set(dark, 6, i, i % 2 === 0); set(dark, i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const far = Math.max(Math.abs(dx), Math.abs(dy));
      set(dark, cx + dx, cy + dy, far !== 2 && far !== 4);
    }
  }
  if (version > 1) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(dark, size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  // The format strip says the correction level and the mask, with its own correction bits.
  const format = (m: boolean[][], maskOnly: number) => {
    const mask = (level << 3) | maskOnly;
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const word = ((mask << 10) | rest) ^ 0x5412;
    const bit = (i: number) => ((word >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(m, 8, i, bit(i));
    set(m, 8, 7, bit(6)); set(m, 8, 8, bit(7)); set(m, 7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(m, 14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(m, size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(m, 8, size - 15 + i, bit(i));
    set(m, 8, size - 8, true);
  };
  format(dark, 0);

  // The data, two columns at a time from the right, going up and down.
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (fixed[y][x] || at >= all.length * 8) continue;
        dark[y][x] = ((all[at >>> 3] >>> (7 - (at & 7))) & 1) === 1;
        at++;
      }
    }
  }

  // Eight ways of flipping the data modules: keep the one with the fewest long runs and blocks.
  let best: boolean[][] = dark, least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const m = dark.map((row, y) => row.map((on, x) => (fixed[y][x] ? on : on !== MASKS[mask](x, y))));
    format(m, mask);
    let penalty = 0;
    for (let y = 0; y < size; y++) {
      let runX = 1, runY = 1;
      for (let x = 1; x < size; x++) {
        runX = m[y][x] === m[y][x - 1] ? runX + 1 : 1;
        runY = m[x][y] === m[x - 1][y] ? runY + 1 : 1;
        if (runX === 5) penalty += 3; else if (runX > 5) penalty++;
        if (runY === 5) penalty += 3; else if (runY > 5) penalty++;
        if (y > 0 && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) penalty += 3;
      }
    }
    if (penalty < least) { least = penalty; best = m; }
  }
  return best;
}

export default function Wifi() {
  const { width, height, name: screenName } = useScreen();
  const [saved, setSaved] = useState<Saved>(START);
  useEffect(() => {
    storage.get(KEY).then((x) => { try { if (x) setSaved((s) => ({ ...s, ...JSON.parse(x) })); } catch {} }).catch(() => {});
    return messages.listen((d: any) => {
      if (!d || typeof d !== "object") return;
      setSaved((s) => {
        const text = (x: any, old: string, most: number) => (typeof x === "string" ? x.slice(0, most) : old);
        const next: Saved = {
          name: text(d.name, s.name, 40), ssid: text(d.ssid, s.ssid, 32), password: text(d.password, s.password, 63), note: text(d.note, s.note, 120),
          security: d.security === "WEP" || d.security === "none" || d.security === "WPA" ? d.security : s.security,
          show: typeof d.showPassword === "boolean" ? d.showPassword : s.show,
        };
        storage.set(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    });
  }, []);

  const open = saved.security === "none" || !saved.password;
  const code = useMemo(() => (saved.ssid ? qr(utf8(wifiText(saved))) : null), [saved.ssid, saved.password, saved.security]);
  const side = width > height * 1.15;
  const u = Math.min(width / 100, height / 62) * (side ? 1 : 1.25);
  // Each module a whole number of the screen's real pixels (sizes here are in points, which
  // on many tablets are 1.33 or 1.5 pixels): otherwise thin white lines open between the
  // rows. Around the code, the white border of four modules the readers need.
  const room = Math.min(side ? width * 0.42 : width * 0.8, height * (side ? 0.78 : 0.44));
  const ratio = PixelRatio.get() || 1;
  const cell = code ? Math.max(2, Math.floor((room * ratio) / (code.length + 8))) / ratio : 0;
  const card = code ? cell * (code.length + 8) : room;

  // Each row drawn as its dark stretches: far fewer pieces than one for every cell.
  const pieces: { x: number; y: number; n: number }[] = [];
  if (code) code.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let n = 1;
      while (x + n < row.length && row[x + n]) n++;
      pieces.push({ x, y, n });
      x += n;
    }
  });

  return (
    <View style={[s.screen, { flexDirection: side ? "row" : "column", padding: u * 5 }]}>
      <View style={[s.codeSide, side ? { width: card + u * 4 } : { height: card + u * 4 }]}>
        <View style={[s.card, { width: card, height: card, borderRadius: u * 2.4 }]}>
          {code ? pieces.map((p, i) => (
            <View key={i} style={{ position: "absolute", left: (p.x + 4) * cell, top: (p.y + 4) * cell, width: p.n * cell, height: cell, backgroundColor: "#0b1730" }} />
          )) : (
            <View style={s.empty}>
              {[0.5, 0.34, 0.18].map((r, i) => <View key={i} style={{ position: "absolute", width: card * r * 2, height: card * r * 2, borderRadius: card * r, borderWidth: card * 0.035, borderColor: i === 2 ? "#0b1730" : "#d5dbe8", top: card * (0.62 - r) }} />)}
            </View>
          )}
        </View>
      </View>
      <View style={[s.texts, side ? { paddingLeft: u * 5 } : { paddingTop: u * 3, alignItems: "center" }]}>
        <Text style={[s.eyebrow, { fontSize: u * 2.3 }]}>{T.title}</Text>
        <Text style={[s.name, { fontSize: u * 5.6, marginBottom: u * 3, textAlign: side ? "left" : "center" }]} numberOfLines={2}>{saved.name || screenName || T.title}</Text>
        {saved.ssid ? (
          <View style={{ alignItems: side ? "flex-start" : "center" }}>
            <Text style={[s.label, { fontSize: u * 1.9 }]}>{T.network}</Text>
            <Text style={[s.value, { fontSize: u * (saved.ssid.length > 22 ? 2.8 : saved.ssid.length > 14 ? 3.4 : 4.4), marginBottom: u * 2.2 }]} numberOfLines={1}>{saved.ssid}</Text>
            {open ? <Text style={[s.hint, { fontSize: u * 2.6 }]}>{T.open}</Text> : saved.show ? (
              <View style={{ alignItems: side ? "flex-start" : "center" }}>
                <Text style={[s.label, { fontSize: u * 1.9 }]}>{T.password}</Text>
                <View style={[s.secret, { borderRadius: u * 1.6, paddingHorizontal: u * 2.4, paddingVertical: u * 1.2, marginTop: u * 0.6 }]}>
                  <Text style={[s.secretText, { fontSize: u * (saved.password.length > 22 ? 2.6 : saved.password.length > 14 ? 3.4 : 4.4) }]} selectable={false}>{saved.password}</Text>
                </View>
              </View>
            ) : null}
            <Text style={[s.hint, { fontSize: u * 2.4, marginTop: u * 3, textAlign: side ? "left" : "center" }]}>{code ? T.scan : T.long}</Text>
          </View>
        ) : <Text style={[s.hint, { fontSize: u * 2.8, textAlign: side ? "left" : "center" }]}>{T.setup}</Text>}
        {saved.note ? <Text style={[s.note, { fontSize: u * 2.4, marginTop: u * 3, paddingTop: u * 2.4, textAlign: side ? "left" : "center" }]} numberOfLines={3}>{saved.note}</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0b1730", alignItems: "center", justifyContent: "center" },
  codeSide: { alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: "#ffffff", overflow: "hidden", elevation: 6 },
  empty: { flex: 1, alignItems: "center", overflow: "hidden" },
  texts: { flex: 1, justifyContent: "center" },
  eyebrow: { color: "#6fb1ff", fontWeight: "800", textTransform: "uppercase", letterSpacing: 2.4 },
  name: { color: "#ffffff", fontWeight: "800" },
  label: { color: "#8394b5", fontWeight: "700", textTransform: "uppercase", letterSpacing: 1.6 },
  value: { color: "#ffffff", fontWeight: "700" },
  secret: { backgroundColor: "#16264a", alignSelf: "flex-start" },
  secretText: { color: "#ffe08a", fontWeight: "700", letterSpacing: 1 },
  hint: { color: "#a9b6d1", fontWeight: "500" },
  note: { color: "#dbe3f3", fontWeight: "600", borderTopWidth: 1, borderTopColor: "#22355f" },
});
