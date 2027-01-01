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
