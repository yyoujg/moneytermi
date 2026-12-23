# OG 3D otter assets

The current page-specific set contains 13 new poses in [page-poses](page-poses/). Exact prompts and references are recorded in [manifest.json](page-poses/manifest.json). Run `python3 docs/design/character/og-3d/page-poses/generate.py` from the project to rebuild the transparent WebP-in-SVG runtime assets in `public/otter/poses` and the loading/splash images. Encoding remains quality 88, alpha quality 100, and 600px high.

Replace artwork only at existing mascot locations. The user's later request on 2026-11-24 explicitly adds mascots to the three pre-learning empty screens: lesson check, quiz and review. Do not add banners, sections or mascots to other empty states.

Word explanations, word feedback, per-word completion, mission lists and streak celebrations have no mascot. Keep the original streak symbol. Placement evidence is recorded in [placement-audit.md](placement-audit.md).

| Pose | Placement |
| --- | --- |
| welcome | Existing onboarding mascot, splash |
| home | Existing learning path, loading |
| quest | Existing learning path |
| league | Existing league artwork, promotion |
| lesson | Existing learning path, approved lesson-check start-before-learning screen |
| quiz | Quiz questions, lesson checks, approved quiz start-before-learning screen |
| correct | Existing quiz correct-answer feedback |
| retry | Existing quiz try-again feedback |
| review | Existing learning path, approved review start-before-learning screen |
| complete | Existing quiz completion and learning path |
| reward | Mission completion |
| streak | Source retained without an in-app placement |
| badge | Source retained without an in-app placement |

The original five expressions below remain as source references and for existing selectable profile avatars.

Generated with the built-in image generation tool on 2026-11-24. The approved references are the existing OG images in `docs/design/assets/og`. Source PNGs preserve transparency.

| Source | Reference | Use |
| --- | --- | --- |
| otter-idle.png | og-image.png | Home, onboarding, reading, loading, splash |
| otter-explain.png | og-quiz.png | Learning, quizzes, explaining |
| otter-cheer.png | og-quest.png | Completion, rewards, promotion |
| otter-defeat.png | og-image.png | Thinking again, sleepy profile |
| otter-shock.png | og-quiz.png | Surprise, learning path, profile |

Runtime assets keep the existing URLs in `public/profile`, `public/loading`, and `public/splash`. SVG files embed transparent WebP images so they also work when loaded through an HTML `img` element. Existing profile IDs and expression names remain unchanged.

WebP encoding uses quality 88 and alpha quality 100. Full poses are 600px high, small poses 220px high, profile crops 240px square, and small profiles 128px square. The loading artwork disables its motion when reduced motion is requested.

Profile crops from the source PNGs use `(x, y, width, height)`:

| Profile | Pose | Crop |
| --- | --- | --- |
| basic (small only, Dali in study chat) | idle | 300, 50, 700, 700 |
| happy | page-poses/otter-welcome | 219, 32, 724, 724 |
| confident | explain | 240, 20, 720, 720 |
| surprised | shock | 187, 20, 680, 680 |
| thinking | page-poses/otter-quiz | 212, 31, 736, 736 |
| reading | page-poses/otter-home | 189, 47, 779, 779 |
| star | page-poses/otter-reward | 212, 31, 736, 736 |

## Generation prompts

Each prompt has this prefix and uses its reference image with transparent background enabled:

> Use case: stylized-concept. Asset type: mobile app mascot replacement, reusable transparent PNG. Input image is the exact approved character identity reference.

### idle

Create a clean transparent cutout of ONLY the exact existing otter seated in the orange speech-bubble armchair holding the open navy-blue book. Preserve the original character face, warm brown short plush fur, ivory muzzle and belly, large glossy dark eyes, tiny round ears, rounded paws, full body and tail, the same premium soft 3D rendering. Preserve the orange armchair and blue book. Remove all background, text, logos, floating speech bubbles, orange dot, floor and cast ground shadow. Center the complete otter and chair with comfortable 6% transparent margins; nothing cropped. Match reference, do not redesign the character.

### explain

Make a full-body standalone learning mascot illustration of the SAME EXACT warm brown 3D otter in the reference, holding the blank cream flashcard in one paw, the other paw gesturing toward it in a friendly explaining pose. Preserve the exact face and fur rendering from reference, ivory muzzle/belly, glossy dark eyes, round ears, and tail. Friendly curious eyebrows, soft small smile. The whole body and both feet must be visible and completed naturally. Remove podium, button, giant pencil, background, text and logos. No scarf on this explaining pose. Center with 6% transparent margins. Real transparent background, no floor, no cast shadow.

### cheer

Create a clean transparent cutout of the SAME EXACT joyful 3D otter mascot from the reference, warm brown plush fur, cream muzzle and belly, big glossy eyes, orange scarf, one paw raised in a cheerful fist, holding the small orange cube in the other paw. Keep the playful lifted foot, tail and complete silhouette. Remove finish-line ribbon completely so its belly is fully visible and naturally completed, remove all confetti, podium, background, text and logos. Friendly joyful face with a slightly bigger smile. Center with 6% transparent margins. Real alpha background, no floor and no cast shadow.

### defeat

Using the exact same otter identity from the reference, create a full-body standalone 3D otter sitting quietly with paws resting together near its cream belly, a soft thoughtful mildly sleepy expression with slightly lowered eyelids and a tiny reassuring smile. This is a gentle 'let us think again' learning pose, never crying or distressed. Preserve original warm brown detailed plush fur, ivory muzzle/belly, small round ears, dark nose, rounded anatomy and long thick tail. No chair, book, scarf, props, text, logo, floor or shadows. Center the entire otter with 6% transparent margins, premium soft 3D render on real transparent background.

### shock

Using the exact same otter identity from the reference, create a full-body standalone 3D otter with a cute mild surprised expression, wide glossy dark eyes, raised eyebrows, slightly open little mouth, and both paws near its cheeks. Preserve original warm brown short plush fur, ivory muzzle/belly, small round ears, dark nose, rounded anatomy, feet and long thick tail. Gentle and friendly, never alarmed. No flashcard, pencil, podium, chair, scarf, props, text, logos, floor or shadows. Center the complete otter with 6% transparent margins, premium soft 3D render on a genuinely transparent background.
