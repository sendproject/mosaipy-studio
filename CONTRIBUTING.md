# Contributing a mini app

Thank you for sharing one. Every pull request is read by a person before it's merged: a
mini app runs with the full rights of the Mosaipy app on other people's tablets.

## The folder

Create `apps/<your-app>/` (lowercase letters, digits and dashes) with:

- **`index.tsx`**: one file, a React Native component as the default export. Imports allowed:
  `react`, `react-native`, `mosaipy`, `mosaipy/native`, `expo-location`, `expo-battery`,
  `expo-device`, `react-native-webview`. The API is in
  [mosaipy.d.ts](https://mosaipy.com/mosaipy.d.ts). It must run on Android 5 too: no
  `TextEncoder`, `structuredClone` or other recent runtime APIs.
- **`studio.json`**: see below.
- **`screenshots/`**: at least one PNG of the mini app running, landscape, 1280 × 800 (the
  first one is the cover). Real screenshots, not mock-ups.

## studio.json

```json
{
  "name": { "en": "Menu of the day", "it": "Menù del giorno" },
  "description": { "en": "Today's dishes and prices, for a café or a canteen.", "it": "I piatti e i prezzi di oggi, per un bar o una mensa." },
  "category": "shop",
  "author": { "name": "Your Name", "github": "your-username" },
  "version": 1,
  "uses": ["messages"],
  "settings": { "en": "Send a message with {\"title\": ..., \"items\": [...]}.", "it": "Manda un messaggio con {\"title\": ..., \"items\": [...]}." }
}
```

- `name`, `description`: English is required; Italian, Spanish, French and German are welcome.
  Plain sentences, no marketing.
- `category`: one of `clock`, `weather`, `shop`, `office`, `home`, `cameras`, `signage`, `fun`.
- `uses`: everything the mini app touches beyond drawing on the screen, from this list:
  `network` (and the hosts, in the description), `location`, `camera`, `microphone`, `files`,
  `storage`, `messages`, `sound`, `bluetooth`, `native` (Java through mosaipy/native),
  `install` (installs APKs). Reviewers check it against the code.
- `settings` (optional): how to configure it, if it can be.

## What gets a mini app refused

- Code that does something its description and `uses` don't say.
- Network calls to hosts that aren't named, tracking, analytics, ads.
- Minified or obfuscated code, code fetched at run time (`eval`, loading scripts or dex from
  the network).
- `install` or `native` without a clear reason.
- Reaching things without writing their name: `globalThis`, `global.`, `window.`, `self.`,
  `x.constructor`, `Reflect`, `Proxy`. Call what you use by its name (`fetch`, `setTimeout`).
- Text built from character codes or base64 (`String.fromCharCode`, `atob`): addresses and
  names are written as plain text, where a reviewer can read them.

## Before opening the pull request

```bash
node tools/build.mjs            # checks every app and builds dist/
```

It must end without errors. Then open the pull request with the template.

## For reviewers

The automatic check compares `uses` with what the code shows and refuses the patterns above.
It is a help, not the review: code written to hide what it does can get past any list of
patterns. Before merging, read the whole `index.tsx` and be able to say what every network
call, file, message and native call is for. If a part is hard to follow, ask for it to be
rewritten plainly; don't merge what you haven't understood. The checks have their own tests:
`node --test test/*.test.mjs`.
