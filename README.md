# Ride the Bus

A single-device, pass-the-phone drinking game for a late-night card table —
built as an installable iPhone PWA. Add the players, hand the phone around, and
play all three phases: deal your hand, build the pyramid, ride the bus.

Full-screen and standalone once added to the Home Screen, offline after first
load, and legible at arm's length in low light.

## Run it

```bash
npm install      # install dependencies
npm run dev      # local dev server (Vite)
npm run build    # type-check + production build → dist/
npm run preview  # serve the production build
npm test         # game-logic unit tests (Vitest)
```

`npm run build` emits a static bundle in `dist/` — a service worker
(`dist/sw.js`), the web manifest, bundled fonts and icons — deployable to any
static host.

## Add it to the iPhone Home Screen

1. Open the deployed URL in **Safari** on the iPhone (the install flow is
   Safari-only).
2. Tap the **Share** button, then **Add to Home Screen**.
3. Confirm. Launch from the new icon — it opens full-screen with no browser
   chrome, respects the notch / Dynamic Island and the home indicator, and
   works offline.

## How a round works

One shared, shuffled 52-card deck per round, dealt across three phases. The
phone shows a hand-off card between players so nobody sees the next person's
deal.

### Phase One — Deal your hand

Each player takes the phone and answers four stages in turn. Every card dealt
stays in their hand — four cards each. A right call lets you **give** that many
drinks; a wrong call means you **drink** them — but you keep the card either way.

1. **Red or Black** — call the colour of the first card before it's flipped.
2. **Higher or Lower** — is the next card higher or lower than the first?
3. **Inside or Outside** — does the next card fall strictly between the first
   two, or outside them?
4. **Pick the Suit** — name the suit of the fourth card.

### Phase Two — Build the pyramid

The dealer builds a pyramid of face-down cards — five across the base, then
four, three, two, one. Rows are worth one drink at the base up to five at the
apex. Cards are flipped bottom-to-top; anyone holding a matching rank may lay it
down to hand out that row's drinks to whoever they choose. Save cards for a
higher row if you dare — the most cards left at the end loses.

### Phase Three — Ride the bus

Whoever holds the most cards rides the bus (ties break on the highest card,
then the next-highest). The dealer flips ten cards: a Jack costs the rider one
drink, a Queen two, a King three, an Ace four; number cards are safe.

### House rules (stated, so there's no argument)

- Standard 52-card deck, no jokers. **Ace is high**, 2 is low. One deck per round.
- **Higher or Lower — same rank is a drink.**
- **Inside or Outside — landing on either card is a drink. Inside means
  strictly between.**
- Every player keeps the four cards dealt to them in Phase One.
- **Open table** — in Phase Two all hands are shown on the shared screen.

## Design tokens

The whole interface derives from one token file, `src/styles/tokens.css` —
a back-room card table rendered in code.

**Materials (colour).** Six surfaces plus two working shades, no stray hexes:

| Token | Hex | Role |
| --- | --- | --- |
| `--felt` | `#1f3b2e` | worn forest-green table surface |
| `--felt-deep` | `#142a20` | vignette, shadow pooling |
| `--mahogany` | `#2a1812` | frame backing, app background |
| `--brass` | `#c9a24b` | burnished rail + primary accent |
| `--brass-dim` | `#8a6e33` | engraved, shadowed side of brass |
| `--ivory` | `#ece3cd` | aged card face, primary light text |
| `--crimson` | `#9e2b25` | red suits and the **DRINK** verdict |
| `--ink` | `#211913` | pips and text printed on ivory |

**Type.** Two faces, chosen against the grain of the usual defaults:

- **IM Fell English SC** — an antique letterpress face with real ink-grain,
  period-correct for aged ivory cards and a back-room ledger. Used large only:
  the title, stage names, and the verdict word.
- **Spectral** — a warm, screen-tuned serif for everything else; weight and
  uppercase tracking separate utility labels from prose.

Both fonts are self-hosted (bundled via `@fontsource`) so the app needs no
network at play time.

**Signature.** The card reveal: a brass-engraved house-deck back dealt on the
felt, flipped with a weighted 3D `rotateY` and a soft cast shadow. The boldness
is spent here; everything around it stays quiet — flat felt, a thin brass rail,
brass-edged ivory buttons.

**Motion.** Deliberate flips and deals via CSS 3D transforms, all collapsed to
near-zero under `prefers-reduced-motion`.

## Tech

Vite + React + TypeScript, hand-written CSS (one token sheet, global shell,
CSS Modules per component). PWA shell, offline precache, manifest and iOS
icons/splash via `vite-plugin-pwa` (Workbox). No backend — everything runs
client-side.

```
src/
  styles/      tokens.css (source of truth) + global shell
  game/        pure deck / rules / reducer + Vitest tests
  components/  Card, CardTable (the signature), StageTrack, Choice, Pyramid, Hand
  screens/     Roster, Game, Pyramid, Bus, GameOver, RulesSheet
  App.tsx      routes screens by game phase; renders the brass rail
scripts/
  generate-icons.mjs   regenerates PWA/iOS icons + splash from the source SVG
```
