# Circuits — Architecture

Plain ES5-ish JavaScript, no modules, no build step. Three files: `index.html` (markup + all CSS in one `<style>`), `game.js` (all logic), `sw.js` (offline cache shell).

## Layer boundaries

| Concern | Lives in | Notes |
|---|---|---|
| Layout, look, glow/pulse states | `index.html` CSS classes on elements JS creates | JS toggles classes (`lit`, `open`, `pulse`, `candidate`, `highlight`) and inline positions; it never writes style values except transform for the drag ghost |
| Circuit model | `game.js`: `computeLit`, `reachFrom`, `evaluate` | Dumb graph reachability over part terminals. No voltage/current math. Button switch participates like a closed switch while pressed |
| Part geometry | `game.js`: `PART_GEOM`, `SNAP_R`, `TAP_MOVE`, `TOTAL_INV` | Single source of truth for size, terminal offsets, tap/drag travel threshold, clamp radius, inventory counts (wire can be Infinity) |
| Rendering | `partMarkup`, `layoutPart`, `drawWires`, `buildTray`, `updateBadge` | Parts are absolutely positioned DOM nodes; wires are SVG lines in two `<g>` layers (committed wires + ghost) |
| Input | `startChipDrag`, `finishChip`, `startWireDrag`, `wireMove`, `finishWire`, `startRelocate`/`relocateFinish` (move one wire end), `startTapPlace`/`finishTapPlace` (tap-to-place), `onBoardDown`, `onMove`, `onUp`, gesture state machine, `releaseButton` | One global `gesture` object describes the active touch: chip, partmove, wire, relocate or tapplace; `selectedType` holds a highlighted tray chip between touches. Tap vs. drag is decided by 12 px finger travel plus "released over the tray". Button switch uses press-and-hold via `pressedButtonPart`. Pointer events only (`touch-action: none` in CSS) |
| Audio | `audioCtx`, `chime`, `buzz` | Web Audio synthesis; no audio files, works offline |
| Persistence | `save`, `load`, `SAVE_KEY` | One localStorage key, versioned payload; wires referencing missing parts are filtered on load |

## Conventions

- **Coordinates:** board-relative pixels. Parts and terminals are positioned by their centre (CSS `transform: translate(-50%,-50%)`). `boardRect`/`clientToBoard` converts pointer client coords.
- **Wire identity:** `{a:{p,n}, b:{p,n}}` — part id + terminal index. Removing a wire means dragging an endpoint off its dot by more than `REMOVE_R`.
- **Terminal lookup:** `termKey` / `nearestTerm` / `dotCenter`; snapping uses `SNAP_R` (46 px) for connecting, `REMOVE_R` (34 px) for disconnecting.
- **State is serialisable:** everything in `parts`, `wires`, `inv`, `pidSeq` is JSON-safe except DOM handles (`el`, `dotEls`, `symEls`), which are recreated by `createPart`/`load`. Adding a new part type means adding to `PART_GEOM` and `TOTAL_INV`, not touching the solver. Wire inventory can be Infinity or a finite number; save/load preserves both.
- **Feedback:** `pulseBoard` triggers the CSS soft-pulse; correctness is decided by `evaluate`, so new goals plug into the existing signal.
- **Offline:** service worker registration is guarded on `location.protocol` matching `http:`/`https:`, so local `file://` runs without caching. Bump `CACHE_NAME` in `sw.js` when shipped files change, or deployed phones keep stale assets.

## Deliberate absences

No bundler, no dependencies, no asset folder, no separate logic/renderer split beyond the CSS-class boundary above. If Milestone 2+ grows past a single `game.js`, split by level data and progression first — those are the seams named in PROJECT.md.
