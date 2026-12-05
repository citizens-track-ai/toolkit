# Diagram & Canvas Generation Instructions

This folder contains human- and LLM-ready specifications that can be given to **Gemini models** to generate, update, or localise print-ready SVG diagrams and workshop canvases for the **Citizens' Track on AI** toolkit.

## How to Use with Gemini

1. **Reproduce or edit an existing diagram:** Point Gemini to the relevant specification file in this folder (for example, [`types-of-ai.md`](types-of-ai.md)) and ask it to write and run a Python generator script that produces the target SVG(s) in `static/images/`.
2. **Localise into another language:** Ask Gemini to follow the specification while translating the heading, category labels, intersection labels, and example cards into the target language (keeping card widths and line wraps adjusted so all geometric containment checks still pass).
3. **Create a new diagram or canvas:** Author a new `.md` specification in this folder following the same structure (canvas dimensions, brand tokens, exact geometry, typography, layering, and verification rules) so future updates remain reproducible.

## Shared Toolkit Conventions

All specifications in this folder follow the Citizens' Track on AI visual identity and print standards:

- **Print dimensions in millimetres:** Set root `<svg>` attributes in physical units (`width="<W>mm" height="<H>mm" viewBox="0 0 <W> <H>"`, e.g., `841mm × 594mm` for A1 landscape) so 1 SVG unit equals 1 mm.
- **Brand colours:** Use the palette defined in [`static/css/brand-tokens.css`](../../static/css/brand-tokens.css) (e.g., Ebony Clay `#242c36`, Reef Teal `#00d8b4`, Cerulean `#40a9ff`, Coral `#ff5f6f`, Fjord `#00447c`, Goldenrod `#ffc440`).
- **Embedded typography:** Embed [`static/fonts/parkinsans-latin.woff2`](../../static/fonts/parkinsans-latin.woff2) (and [`static/fonts/parkinsans-latin-ext.woff2`](../../static/fonts/parkinsans-latin-ext.woff2) when extended Latin diacritics are needed) as a base64 `@font-face` data URI inside `<defs><style>` so the SVG renders identically offline and in print workflows.
- **Brand attribution:** Extract the vector `<path>` elements from [`static/images/logos/logo-wide-positive.svg`](../../static/images/logos/logo-wide-positive.svg) rather than linking an external raster or SVG image.
- **Print-safe SVG features:** Keep backgrounds pure white (`#FFFFFF`) for economical large-format printing, render translucent fills in a group beneath solid outlines, and avoid `mix-blend-mode` or SVG filter blurs (`feGaussianBlur`) so plotters, PDF converters, and browsers render colours predictably.
- **Automated + visual verification:** Generate SVGs via a script that asserts geometric containment and label/card clearances, then render to PNG (e.g., via `qlmanage` or a headless browser) and inspect the full canvas visually before finishing.

## Diagram Index

| Specification | Description | Generated Output(s) |
| :--- | :--- | :--- |
| [`types-of-ai.md`](types-of-ai.md) | A1 landscape "Types of AI" 3-circle Venn diagram (*Predicting*, *Generating*, *Acting*) plus separate *Science fiction* and *Not AI* circles, in plain and worked-examples editions. | [`static/images/types-of-ai-venn-3-categories.svg`](../../static/images/types-of-ai-venn-3-categories.svg)<br>[`static/images/types-of-ai-venn-3-categories-examples.svg`](../../static/images/types-of-ai-venn-3-categories-examples.svg) |
| [`power-canvas.md`](power-canvas.md) | A1 landscape "Who shapes AI?" hub-and-spoke stakeholder / power canvas (with *Issue* center + spokes, and an alternative *AI Development Cycle* center without spokes), in plain and worked-examples editions. | [`static/images/power-canvas.svg`](../../static/images/power-canvas.svg)<br>[`static/images/power-canvas-examples.svg`](../../static/images/power-canvas-examples.svg)<br>[`static/images/power-canvas-development-cycle.svg`](../../static/images/power-canvas-development-cycle.svg)<br>[`static/images/power-canvas-development-cycle-examples.svg`](../../static/images/power-canvas-development-cycle-examples.svg) |
