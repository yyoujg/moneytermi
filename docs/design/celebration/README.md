# Celebration media

The existing mission, streak, league promotion and badge celebration screens keep their layout and artwork locations. No pages or character sections are added.

- Mission completion, promotion and quiz results use 2-second transparent animation loops with 16 articulated poses. The otter bends its knees, raises and lowers the star or trophy, and blinks/nods. Runtime files are animated WebP; GIF copies are in `previews/`.
- Achievement scenes add two independently drifting cloud layers over the existing two-color OG backgrounds. The existing content and share/confirm buttons stay usable throughout the animation. Clouds and floating motion stop under reduced motion, and the character falls back to the static SVG.
- Badge celebrations animate the existing earned badge. Streak celebrations animate the original flame symbol. Neither adds an otter.
- Reduced motion selects the existing static SVG and disables the symbol animations.
- `celebration-bgm.mp3` is an original 8-second, 120 BPM melody with synthesized mallet, chord and bass tones. It contains no samples or vocals.
- Music follows the existing background music preference. It replaces study music while the celebration is open, pauses when the app is hidden and restores study music when closed.

Run `python3 docs/design/celebration/generate.py` to rebuild the assets. Runtime WebP frames (640x720) are cut directly from `action-frames/*-sheet.png`; the normalized PNG sequences in `action-frames/reward/` and `action-frames/league/` only set the position and feed the GIF previews. The script uses Python's standard library plus installed FFmpeg and WebP tools. It verifies duration, transparency, loop metadata, frame counts and runtime file sizes. The original character references remain in `docs/design/character/og-3d/page-poses/`. New generated sheets, exact generation prompts, source bounds and pose-motion checks are recorded in `action-frames/`.
