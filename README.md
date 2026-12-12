# Mosaipy Studio

The library of mini apps for [Mosaipy](https://mosaipy.com) screens, browsable at
[studio.mosaipy.com](https://studio.mosaipy.com) and from the Mosaipy app for iPhone and
Android. Pick one, look at its screenshots, add it to your account and put it on a screen.

Every mini app here is reviewed before it's published, and what reaches the tablets is
compiled from the source in this repository. A mini app runs with the full rights of the
Mosaipy app on the tablet, so nothing gets in without someone reading it first.

## What's inside

```
apps/
  clock/
    index.tsx         the mini app (a React Native component, default export)
    studio.json       name, description, category, author, what it uses
    screenshots/      at least one PNG, landscape, 1280 × 800
tools/
  build.mjs           checks every app and builds the catalog (catalog.json, bundles)
```

## Try one on your own screen

```bash
git clone https://github.com/sendproject/mosaipy-studio && cd mosaipy-studio
node path/to/mosaipy/tools/mosaipy.mjs upload apps/clock
node path/to/mosaipy/tools/mosaipy.mjs show <screen> clock
```

## Add yours

Read [CONTRIBUTING.md](CONTRIBUTING.md), then open a pull request. Ideas, questions and
requests for new mini apps go in [Discussions](https://github.com/sendproject/mosaipy-studio/discussions).

## License

Every mini app in this repository is MIT licensed, like the rest of the repository
(see [LICENSE](LICENSE)). "Mosaipy" is a name of the project and is not licensed for forks.
