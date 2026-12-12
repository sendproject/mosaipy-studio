// The automatic checks on a mini app's code. They are a help for the person who reviews it,
// not a wall: code written to hide what it does can get past any list of patterns. What
// decides is the reading of every pull request (CONTRIBUTING.md).
//
// The patterns are tried on the compiled code: there the compiler has joined strings written
// in pieces ("fet" + "ch") and removed the comments, so a word in a comment refuses nobody.

// What the code shows it uses, to compare with what studio.json declares.
export const DETECT = {
  network: /\bfetch\b|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bnetwork\.|react-native-webview|https?:\/\//,
  location: /useLocation|expo-location/,
  camera: /camera:\/\/|\bcamera\./,
  microphone: /microphone|\brecord\(/,
  files: /\bfiles\./,
  storage: /\bstorage\./,
  messages: /\bmessages\./,
  sound: /\bsound\./,
  bluetooth: /bluetooth/i,
  native: /mosaipy\/native/,
  install: /installApk|apk\.install/,
};

// Refused whatever studio.json says: running code made at run time, and the ways of reaching
// something without writing its name (which is how a check by name is dodged).
export const REFUSED = [
  [/\beval\b|\bFunction\s*\(|new\s+Function\b|loadDex/, "eval, new Function and loading code at run time are not allowed"],
  [/\bglobalThis\b|\b(?:global|window|self)\s*(?:\?\.)?\s*[.[]/, "globalThis, global, window and self are not allowed: call what you use by its name (fetch, setTimeout, ...)"],
  [/[.[]\s*["'`]?constructor\b/, "reaching a constructor through an object (x.constructor) is not allowed"],
  [/\bReflect\b|\bProxy\b/, "Reflect and Proxy are not allowed"],
  [/\bfromCharCode\b|\bfromCodePoint\b|\batob\b|\bunescape\b/, "building text from character codes or base64 (fromCharCode, fromCodePoint, atob, unescape) is not allowed: write addresses and names as plain text"],
];

/** The problems found in a mini app's code: a list of sentences, empty when there are none. */
export function checkCode(src, compiled, uses) {
  const problems = [];
  // Without a compiled form (the build stops earlier when it doesn't compile) the source is read.
  const code = compiled || src;
  for (const [use, re] of Object.entries(DETECT)) {
    if (re.test(code) && Array.isArray(uses) && !uses.includes(use)) problems.push(`the code uses ${use}: add "${use}" to uses`);
  }
  for (const [re, msg] of REFUSED) if (re.test(code)) problems.push(msg);
  return problems;
}
