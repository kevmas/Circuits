# Circuits — Session Handoff

Date: 2027-01-01. Working build: Sandbox mode implemented (persistent flag, effective totals, badge hiding, mode toggle) on top of button switch + short-circuit zap; cache bumped to v9; committed locally (nothing pushed).

## Latest session — Sandbox mode implementation

- **game.js:** Added persistent `sandbox` flag (localStorage key `MODE_KEY`, default ON per owner instruction). New `effectiveTotals()` helper returns Infinity for all types when sandbox is ON; uses TOTAL_INV defaults otherwise. All inventory init/reset paths now use this instead of raw TOTAL_INV. Save/load bumped from v1→v2 and includes `sandbox` boolean; load respects saved mode and grants unlimited parts in sandbox regardless of old finite counts. `updateBadge()` hides badge display entirely when sandbox is ON (owner decision). Restart calls `resetInventory()` which uses effective totals — sandbox refills everything to Infinity; puzzle returns to level limits. Mode toggle button added top-left of board (symbol-only: ∞ for sandbox, ↑ for puzzle/ladder); switching modes saves outgoing board into slot, loads incoming slot (blank for now; puzzle mode will use ladder progress once shipped).
- **index.html:** Added `#mode-toggle` CSS (top-left position matching restart button style).
- **sw.js:** Cache bumped circuits-v8 → v9.
- Verification: static review only (no stale references; balanced delimiters; no browser run — see PROJECT.md "Verification status"). Untested on a phone: toggle button legibility, badge hiding behavior in sandbox mode, save/load round-trip with mode switching, restart refill behavior per mode.

## Previous session — Short-circuit zap (Milestone-2 behavior)

- `game.js`: new `findShort()` walks wires/closed switches/buttons from the battery + pole with predecessor tracking; reaching − without a load yields the exact offending wires and parts. `evaluate('constructive')` now only reacts to shorts (`zapShort`): `shortpulse` glow on involved parts, red `wirezap` flash on offending wire lines, buzz, then auto-removal of the most recently placed offending wire after 800 ms (count refunded if limited). Board-wide pulse removed entirely; incomplete constructive placements are silent. `load()` strips transient `_s` flags off wires; `restart()` clears the removal timer.
- `index.html`: added `shortpulse` keyframe + `.part.short-pulse, .dot.short-pulse`; added `wirezap` + `.wire-line.short-wire`. Old `#board.pulse` rules deleted (softpulse keyframe kept, now unreferenced).
- `sw.js`: cache circuits-v7 → v8.
- Verification: static review only (no stale references; balanced delimiters; no browser run — see PROJECT.md "Verification status"). Untested on a phone: pulse legibility of the red glow ring over wire color, 800 ms removal timing feel, and whether tap-to-place next to an existing short behaves sensibly.

## What changed this session

**New part type:** Button switch (circular orange cap). Press-and-hold behavior: active only while finger is actively pressing; releasing turns it off. Visual darkens when pressed, brightens on release.

**Wire inventory:** Now unlimited by default (Infinity). Badge displays ∞ symbol instead of a number. Future levels may impose limits via level data overriding TOTAL_INV.wire.

**Tray layout:** Expanded to two horizontal rows. Row 1: wire, battery, bulb. Row 2: switch, button. This accommodates the new button chip without overcrowding narrow screens.

**Circuit solver:** Button switch participates in reachability like a closed switch — current flows through it only while pressed.

**Save/load:** Wire count persists as either Infinity or a finite number depending on level constraints.

Cache version bumped to circuits-v6. Committed locally, not pushed.

## Files that matter

`game.js` (button logic, wire infinity handling, two-row tray), `index.html` (button CSS, tray rows), `sw.js` (cache v6). Docs: CHANGELOG.md, PROJECT.md, ARCHITECTURE.md updated.

## Verification performed

Static review of game.js, index.html, sw.js: balanced delimiters, no dead references. No browser execution, no synthetic gameplay tests — see PROJECT.md "Verification status".

## Outstanding

1. **Manual playtest is the only gate.** Owner plays on a phone via the Pages URL. Untested: button press-and-hold feel on real finger (tap vs. hold discrimination), two-row tray sizing on narrow screens, wire ∞ badge legibility, save/load round-trip with Infinity wire count.
2. **Owner decisions pending:** first-ladder order confirmation; ambient music with mute in playtesting? Also worth asking: should button switch be included in M1 or deferred to M4 (richer worlds)?
3. **Before publishing:** `CACHE_NAME` is circuits-v6; stage tracked files explicitly (no `git add -A`); push to `origin/main` only with explicit authorization.

## Next action for a new session

Read PROJECT.md and this file, then take owner playtest feedback on button switch behavior or ask the pending design questions. Do not restart browser-automation troubleshooting — see PROJECT.md "Environment limitations".

## What changed this session

Placement gestures in `game.js` + `.chip.selected` styling in `index.html`; cache bumped to `circuits-v3`. No browser run, nothing published.

Follow-up fixes (same day): dragging a part onto the tray now returns it to inventory. First fix: `finishPartMove` in `game.js` compares the raw pointer Y against the board's bottom edge before converting to board coordinates — previously the release was measured from the board's top-left corner and always counted as on-board, so the part was clamped to the bottom edge and vanished instead of returning. Second fix (owner could not replicate): `returnPart` never restored the part's own count — it only refunded attached wires, so a dragged-back battery was destroyed and its chip stayed at zero. Now does `inv[p.type] += 1` and refreshes that badge. Cache bumped to `circuits-v5`; committed locally, then pushed to `origin/main` with owner authorization.

- PROJECT.md: replaced the speculative structure with the real one; split “current status” into build/scope/verification/env limits/publishing procedure.
- New ARCHITECTURE.md (layer boundaries, coordinate and save-state conventions), ROADMAP.md (M1 gate through M4, deferred owner decisions), this handoff.
- CHANGELOG.md entry for the docs pass.

## Files that matter

`index.html` (markup + CSS), `game.js` (all logic), `sw.js` (offline cache). Docs: GAME_DESIGN.md is authoritative intent; PROJECT.md status/env/publishing; ARCHITECTURE.md interfaces; ROADMAP.md milestones. Untracked and deliberately not committed: `circ_shot1.png`, `crop_top.png`, `crop_tray.png`, `shot.png`, `err.txt`.

## Verification performed

Static review of `game.js`, `index.html`, `sw.js`: balanced delimiters, no dead references (`REMOVE_R`/`removeCheck` fully removed), and handler-order reasoning for the new board listener. No browser execution, no synthetic gameplay tests — see PROJECT.md “Verification status”.

## Outstanding

1. **Manual playtest is the only gate.** Owner plays on a phone via the Pages URL. Untested: gesture feel (tap vs. drag at 12 px travel, wire-end relocation, tap-to-place landing), narrow-screen sizing, 46 px snap radius, save/load round-trip, switch tap-vs-drag, that the Pages URL serves at all.
2. **Owner decisions pending:** first-ladder order confirmation; ambient music with mute in playtesting? Also worth asking: should a highlighted wire stay selected after use while stock remains (current behaviour), and is relocating onto a terminal already occupied by another wire's end understandable?
3. **Before publishing:** `CACHE_NAME` is already at `circuits-v3`; stage tracked files explicitly (no `git add -A`); push to `origin/main` only with explicit authorization.

## Next action for a new session

Read PROJECT.md and this file, then take owner playtest feedback on the new placement gestures or ask the pending design questions. Do not restart browser-automation troubleshooting — see PROJECT.md “Environment limitations”.
