# Circuits — Project Guide

A text-free circuit puzzle game for ages 5–7, played on a phone (touch-first, small screen), hosted as a web app on GitHub Pages so the latest version is always one URL away from the player's phone. The creative director plays without reading code; all design decisions live in GAME_DESIGN.md.

## Technical constraints

- **Phone-first:** touch controls sized for small fingers; portrait-friendly layout; tray on side or top of screen.
- **No words anywhere** — symbols, colors, and sounds carry everything. Players may read letters, digits, + and −.
- **Static web app on GitHub Pages:** plain HTML/CSS/JS with no build step to start; must work offline after first load (cache via a service worker or equivalent).
- **Offline-capable iteration:** updates arrive by git push → GitHub Pages redeploys; progress/saves live in localStorage.

## Suggested structure (simple)

```
index.html      — single page, loads the game
src/            — small JS modules: board, parts, levels, audio, storage
assets/         — icons, sounds
GAME_DESIGN.md  — design decisions (authoritative)
PROJECT.md      — this guide
```

Parts interact via a tiny circuit model: parts placed on nodes form edges; a solver checks whether the goal (e.g., "bulb lit") is satisfied by the graph. Keep the model dumb and visual rules in the renderer.

## Milestones, in order

1. **Playable core loop** — tray with battery + bulb, drag to place, drag node-to-node for wires; closed circuit lights the bulb; green/red feedback with chime/buzz. One level handcrafted.
2. **Switch + short circuits** — switch part toggles flow; bypass loops trigger zap and wire return.
3. **Level system** — first ladder of levels (see GAME_DESIGN.md), confetti win flow, big green arrow onward, progress saved locally.
4. **Richer worlds** — buttons, buzzers-as-goals, LEDs with polarity, sensors; distractor parts and multi-solution levels.

Split work into specialties only where useful; for this project the natural seams are (a) circuit logic + rendering, (b) level data + progression, (c) sound + feel.

## Current status (2026-12-31)

**Build:** Milestone 1 draft in this folder (`index.html` + `game.js` + `sw.js`). Published to GitHub Pages at the repo's main branch; playtest via the Pages URL on a phone browser.

**Launch/test:** Open the Pages URL (or `index.html` locally as a file — save/load may not persist under file://). Play loop: drag battery and bulb from the tray onto the board, drag wire chip from terminal dot to terminal dot until both ends connected; bulb lights with green glow + chime. Tap a switch to flip it open/closed. Drag a wire's endpoint off its dot to remove the wire. Restart button (top-right) clears the board.

**Unverified — needs manual playtest:**
- The game has never been run in a browser; headless attempts all failed for environment reasons. All of the above is from code review only.
- Unlikely-but-untested areas: touch gesture feel on real phones, chip/badge sizing on narrow screens, drag-to-wire snapping radius (46px), save/load round-trip, switch tap-vs-drag threshold.

## Important choices, plainly

- Static web app over a native app: instant play from any device, no install friction, easiest iteration cadence.
- No build tooling at first: fewer moving parts for a solo dev loop; add bundling later only if the codebase grows past it.