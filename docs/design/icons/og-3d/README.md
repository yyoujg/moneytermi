# Moneytermi generated 3D icons

This is the current icon source set. The illustrations use the same built-in image generation workflow, transparent background, orange/navy/cream palette, soft lighting and tactile 3D object style as the page-specific otter poses.

The 24 base PNGs and exact prompts are recorded in `manifest.json`. Badge mappings and nine additional generated objects are recorded in `badges/manifest.json`. The otter references establish object materials and lighting; the icons contain no mascot characters.

Run `python3 docs/design/icons/og-3d/generate.py` from the project root to rebuild the app assets. The script requires the already installed `cwebp` executable. Images are encoded at quality 88 and alpha quality 100, at 320px high for standard icons and 160px for small badge variants, then embedded into self-contained SVG files.

The generated set supplies 98 runtime variants across navigation, learning statistics, learning nodes, league stages, badges and attendance. Existing asset URLs, badge IDs and stage ordering are preserved. Inactive and locked versions derive their blue-gray appearance from the same source objects. Small numeric labels and action controls remain crisp UI glyphs.

Course nodes use standalone book, checkmark, padlock and review-card objects without coin backplates. The checkmark was generated using the OG image and book icon as references. Word-progress rings and node interaction remain in the app UI.

The earlier vector prototype generator in `../og-style/` is retained as a design reference; use this generator for the current image-based icons.

Each of the 19 achievement badges uses a different object silhouette, including its locked and small variants. Run `python3 docs/design/icons/og-3d/badges/generate.py` to rebuild only the 57 badge assets without changing navigation, statistics or league artwork. Existing badge URLs and achievement requirements are preserved.
