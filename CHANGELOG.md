# Circuits — Changelog

## 2027-01-01 — Sandbox mode implementation

- **New persistent sandbox flag:** Default ON per owner instruction. Stored in localStorage under `MODE_KEY`. Toggle button added top-left of board (symbol-only: ∞ for sandbox, ↑ for puzzle/ladder).
- **Effective totals helper:** `effectiveTotals()` returns Infinity for all types when sandbox is ON; uses TOTAL_INV defaults otherwise. All inventory init/reset paths now use this instead of raw TOTAL_INV.
- **Save/load updated:** Save file bumped from v1→v2, includes `sandbox` boolean. Load respects saved mode and grants unlimited parts in sandbox mode regardless of old finite counts.
- **Badges hidden in sandbox:** `updateBadge()` hides badge display entirely when sandbox is ON (owner decision). Empty-chip class never fires; selected-type clearing remains as-is (harmless dead path).
- **Mode toggle behavior:** Switching modes saves current board into outgoing slot, loads incoming slot (blank for now; puzzle mode will use ladder progress once shipped). Inventory refills based on new mode.
- **Restart respects mode:** Restart now calls `resetInventory()` which uses effective totals — sandbox refills everything to Infinity; puzzle returns to level limits.
- **Cache bumped v8→v9.** Committed locally; not pushed.

## 2027-01-01 — Short-circuit zap (Milestone-2 behavior)

- `evaluate()` now runs a short-circuit detector: it walks wires and closed switches/buttons from the battery's + pole, tracking which edge reached each terminal. If the − pole is reachable without passing a load, it's a bare-loop short, and the path back identifies exactly which wires and parts are involved.
- The old board-wide soft red pulse is gone. Constructive-but-incomplete placements (no bulb lit, no short) are now silent — only real shorts trigger feedback, matching GAME_DESIGN.md.
- On a short: `shortpulse` CSS animation fires on the involved parts only (red glow ring), offending wire lines flash red (`wirezap` keyframe + `.wire-line.short-wire`), and a buzz plays.
- After 800 ms the most recently placed offending wire pops back into the tray automatically (count refunded if wires are ever limited). Removing any one edge of a bare loop breaks the loop, so it self-heals.
- `sw.js` cache bumped circuits-v7 → v8. Committed locally; not pushed.

## 2027-01-01 — Button switch, unlimited wires, two-row tray

**New part type:** Button switch (circular orange cap, press-and-hold behavior). The button is active only while the user's finger is actively pressing it; releasing turns it off. Visual: darkens when pressed, brightens on release.

**Wire inventory:** Now unlimited by default (Infinity). Badge displays an infinity symbol instead of a number. Future levels may impose limits via level data overriding TOTAL_INV.wire.

**Tray layout:** Expanded to two horizontal rows. Row 1: wire, battery, bulb. Row 2: switch, button. This accommodates the new button chip without overcrowding narrow screens.

**Circuit solver:** Button switch participates in reachability like a closed switch — current flows through it only while pressed.

**Save/load:** Wire count persists as either Infinity or a finite number depending on level constraints.

Cache version bumped to circuits-v6.

---

## 2026-12-31 — Documentation pass (no code changes)

- PROJECT.md now states the real file layout, the implemented vs. unimplemented scope of the Milestone 1 draft, and an explicit verification status; added the environment-limitations section (headless Edge cannot write files in the sandbox, no Node/npm/curl so no automation harness is installable, writes outside the project folder are denied) and the GitHub Pages publishing procedure.
- Added ARCHITECTURE.md (layer boundaries, coordinate/serialisation conventions, deliberate absences), ROADMAP.md (M1 gate through M4 with deferred owner decisions), SESSION_HANDOFF.md.
- Recorded that nothing was published and the game was never run; no game files were modified.

## 2026-12-31 — Milestone 1 build, unverified in-browser (draft committed)

- Playable core loop exists: tray with wire/battery/bulb/switch chips and count
  badges, drag-to-place parts, node-to-node wiring, pull-a-wire-end-off-to-return,
  tap-switch to toggle, lit/unlit bulb feedback, chime on success / soft red pulse +
  gentle buzz on incomplete constructive attempts, restart button, save/load via
  localStorage, offline caching via service worker (http/https only).
- Static code review completed: no incomplete implementations or errors found.
  NOT verified by actually running the game — see PROJECT.md "Unverified" list.
- Scratch/test files from earlier interrupted sessions removed; screenshots kept.

## 2026-12-31 — Audio session request (ringer-mute workaround attempt)

- game.js calls navigator.audioSession.setType("playback") whenever the audio context is
  created or resumed, guarded by feature detection + try/catch.
- Intent: keep chime/buzz audible regardless of the ring/silent switch (WebKit bug
  237322: Web Audio defaults to iOS's ringer channel). The API ships on Safari/iOS 17+
  and Chrome Android, so an iPhone on iOS 16 or older will still be muted — that is a
  platform limit, not a defect in this build. Set synchronously on pointerdown as well,
  since setting it after the context starts is unreliable. Cache bumped to circuits-v2.

## 2026-12-31 — Placement gestures: tap-to-select, wire-end relocation

- Tapping an inventory chip highlights it (green ring) for tap-to-place on the board.
- Dragging one end of an installed wire relocates that end while the other stays anchored.
- Dragging parts back off the board or onto the tray returns them to inventory.
- Cache bumped to circuits-v5.

## 2026-12-31 — Return-part fix (owner could not replicate)

- returnPart now restores the part's own count via inv[p.type] += 1; previously it only
  refunded attached wires, so a dragged-back battery was destroyed and its chip stayed at zero.
- Cache bumped to circuits-v5.

## 2026-12-31 — Tray return fix (raw pointer Y vs board bottom edge)

- finishPartMove compares raw pointer Y against board's bottom edge before converting to
  board coordinates; previously the release was measured from the board's top-left corner
  and always counted as on-board, so the part was clamped to the bottom edge and vanished
  instead of returning.
- Cache bumped to circuits-v5.

## 2026-12-31 — Initial Milestone 1 draft (unverified in-browser)

- First playable build: tray with wire/battery/bulb/switch, drag-to-place, node-to-node
  wiring, switch tap toggle (visual only), lit/unlit feedback, chime/buzz audio synthesis,
  restart button, localStorage save/load, service worker offline cache.
- Static review completed; no browser execution performed. See PROJECT.md verification status.
