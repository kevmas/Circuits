# Circuits — Game Design

A calm, text-free circuit puzzle game for young children (5–7), built to play alongside a parent. Inspired by The Incredible Machine and Widget Workshop: tinker with parts until things click — literally.

## Core activity

The player drags parts from an inventory tray (side/top of screen) onto connection nodes on a clean flat plane, then drags between nodes to lay wires. Puzzle goals are met by closing circuits that make something happen (a bulb lights). Circuits have no single right answer — multiple valid solutions are encouraged and equally celebrated.

## Feedback rules (agreed)

- Correct: green glow / affirmative symbol + happy chime.
- Incorrect or incomplete: soft red pulse, gentle buzz, or a duller tone — information without scolding.
- Never block progress with punishment; the board is always editable.

## Key mechanics

- **Short circuits:** wiring around the bulb in a bare loop triggers a playful zap (sparks, wobble, "zap" sound), then the offending loop's wires pop back into the tray. No dead-end states; board returns clean and editable.
- **Polarity is real:** batteries show big + and − terminals; parts like LEDs only work one way around (marked clearly). A reversed LED stays dark with gentle feedback. The pre-reader can read letters, + and −, but no words — so all labels are symbols.
- **Color language (agreed):** color-coding only where it teaches something — wires stay neutral (they install either direction), terminals carry big +/− symbols with the + subtly tinted red; polarized parts get their markings shown clearly.
- **Win flow:** goal met → confetti + chime celebration → board stays live for free tinkering → big green arrow (top-right) leads onward when ready.

## Inventory and manipulation mechanics (agreed)

- **Sandbox mode exception:** When sandbox is ON (default), all component types are always available at unlimited count; badges are hidden entirely. This overrides inventory scarcity for experimentation only — puzzle/ladder design intent remains unchanged.
- Inventory is finite: each part shows a count badge (×2, ×5…) — numbers up to 20 are readable. Limited wire counts are deliberately part of later puzzle design.
- Wire: select from inventory, drag node-to-node to connect. To remove, drag either end off its node — the wire snaps back to the inventory. Tapping or dragging along a wire's length does nothing. No loose wires sit in the work area; wires exist only as connections.
- Wire relocation (agreed 2026-12-31): grabbing an installed wire's end and dragging it onto another node moves that end, leaving the opposite end anchored where it was. Dropped in empty space instead, the wire still pulls back to inventory as before.
- Other parts: draggable into and out of the inventory freely (the tray acts as both shelf and storage).
- Two ways to place an item (agreed 2026-12-31): drag it out of the tray, or tap its chip in the tray so it highlights, then touch the board — for parts that drops the part where you touched; for wires you drag between two nodes. A highlighted chip stays ready until its stock runs out.
- Touching an item already on the board never removes it (a switch still only flips). Items come back to inventory by dragging them off the board or back onto the tray.
- These interaction styles will need playtesting experimentation to feel natural together.

## First ladder (agreed for now — may revisit later)

1. Battery and bulb in fixed spots; connect with wires. "A path makes things work."
2. Add a switch in the loop; flip closed to light, flip back off. Switches control flow.
3. Second bulb + second switch: light both at once or choose one. Parallel paths intuitively.
4. Levels 4–5: extra (distractor) parts appear — exploration and multiple valid solutions.

Later versions: buttons, buzzers-as-goals, LEDs with polarity rules, fan/wind sensors, light-sensing switches, current-overload echoes (burnt-LED stories).

## Scope — version one

Battery, wire, switch, bulb. Drag-to-place and drag-between-nodes wiring, green/red feedback, short-circuit zap, first handcrafted levels, confetti win flow. Web app hosted on GitHub Pages: playable instantly from a phone browser, no install.

## Open

- First-ladder order above needs the creative director's final confirmation.
- Ambient background music (with mute): candidate for playtesting feel.


## Try during playtesting

- Zap animation intensity — fun, not startling?
- Whether a child notices +/− labels without being taught them.
- Tray placement (top vs. side) on a small phone screen.