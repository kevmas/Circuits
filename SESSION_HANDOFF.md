# Circuits — Session Handoff

Date: 2026-12-31. Working build: Milestone 1 draft plus audio-session and placement-gesture work on branch `main`, committed locally (nothing pushed).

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
