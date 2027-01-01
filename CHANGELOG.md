# Circuits — Changelog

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

- Tapping an inventory chip now highlights it (green ring) instead of doing nothing. While highlighted: tapping/dragging the board places that part where you touch; for wires, touching the board starts a node-to-node wire drag. Dragging a chip out of the tray still works exactly as before, and highlighting clears itself once stock hits zero or on restart.
- Grabbing an installed wire's endpoint now relocates that end onto another node while the opposite end stays anchored; dropping it in empty space still returns the wire to inventory (old pull-off behaviour preserved). Duplicates are rejected: a relocation that would create a second wire between the same two terminals, or collapse the wire into itself, is ignored.
- Touching an item already on the board never removes it — unchanged; switching parts back to inventory is still by dragging off the board or onto the tray.
- Tap vs. drag now shares one 12 px travel threshold (`TAP_MOVE`), replacing the old 8 px for part moves and the removed `REMOVE_R = 34` pull-off distance. Cache bumped to `circuits-v3`.

Verified: static review only (delimiters balanced, no dead references, handler-order reasoning). Not run in a browser — see PROJECT.md verification status. Owner playtest on a phone is the gate.

## 2026-12-31 — Fix: dragging parts back to inventory

- Dragging a placed part onto the tray now returns it to inventory (count badge goes up, connected wires come back too). Previously the drop was mis-detected as still on-board because the release coordinates were measured from the board's top-left corner; the part was clamped to the bottom edge and vanished instead of returning.
- Fix: `finishPartMove` checks the raw pointer position against the board's bottom edge before converting to board coordinates; anything at or below that line counts as a tray drop. Off-board drops elsewhere still return the part, unchanged.
- Cache bumped to `circuits-v4`. Verified by static review only; owner playtest on a phone is the gate.

## 2026-12-31 — Fix: parts not actually returned to inventory on tray drop

- The previous fix made tray drops detectable, but `returnPart` never restored the part's own count — it only gave back wires attached to the part. A battery dragged to the tray was destroyed and its chip stayed at zero (the part was silently consumed).
- Fix: `returnPart` now does `inv[p.type] += 1` and refreshes that chip's badge before destroying the part. Wire refund behaviour unchanged.
- Cache bumped to `circuits-v5`. Verified by static review only; owner playtest on a phone is the gate.
