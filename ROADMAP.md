# Circuits — Roadmap

Milestones come from PROJECT.md in order; GAME_DESIGN.md holds the intent behind each. Nothing here is scheduled or guessed at a date.

## M1 — Playable core loop (draft exists)

Status: **code complete, never run.** Tray/chips/badges, drag-to-place, node-to-node wiring, wire removal by pulling an endpoint off its dot, tap-switch toggle (visual only), lit/unlit feedback, chime + soft red pulse, restart, localStorage save/load, offline cache.

Gate: owner playtests on a phone browser via the Pages URL. Until that happens no M1 claim can be treated as verified.

Out of scope here by design: short-circuit zap, levels, confetti, onward arrow — see GAME_DESIGN.md for the intended behaviour and ROADMAP's M2/M3 for when it lands.

## M2 — Switch semantics + short circuits

- Make `closed` actually gate current (currently toggling a switch changes appearance only).
- Real battery polarity and terminal direction so loops can be judged correctly.
- Short-circuit zap: spark/wobble/sound, then the offending loop's wires return to inventory; board stays editable.

## M3 — Level system + first ladder

Level data separate from logic; first handcrafted ladder (GAME_DESIGN.md “First ladder”: connect battery→bulb, add switch, two bulbs/switches in parallel); confetti win flow; big green onward arrow; progress saved locally alongside the sandbox board state.

## M4 — Richer worlds

Buttons, buzzers as goals, LEDs with polarity, fan/wind sensors, light-sensing switches, distractor parts and multi-solution levels.

## Deferred / open

- **Owner decisions (ask before acting):** confirm first-ladder order; whether ambient background music with a mute button enters playtesting.
- **Playtest questions from GAME_DESIGN.md:** zap intensity (fun vs. startling), whether children notice +/− without teaching, tray top vs. side placement on a small phone.
- Tooling: only worth revisiting if the codebase outgrows a single `game.js` — see ARCHITECTURE.md “Deliberate absences”.
