# Power Canvas ("Who shapes AI?") — Specification

This specification provides complete, unambiguous instructions for both humans and **Gemini models** to reproduce (or localise) the A1 landscape **Power / Stakeholder Canvas** in two versions:

1. **Issue-centered plain workshop canvas (no examples):** `static/images/power-canvas.svg`
2. **Issue-centered worked-examples canvas:** `static/images/power-canvas-examples.svg`
3. **AI development cycle plain workshop canvas:** `static/images/power-canvas-development-cycle.svg`
4. **AI development cycle worked-examples canvas:** `static/images/power-canvas-development-cycle-examples.svg`

It reproduces the structure of the original Miro export (`static/images/stakeholder-canvas.svg`) using the Citizens' Track on AI brand system, print-safe SVG markup, and corrected/cleaned labels (resolving the duplicate `Media figures` badge to `Political representatives` + `Media figures` and normalising `Co-Pilot` → `Copilot`).

---

## Quick Prompt for Gemini

> Read `scripts/diagrams/power-canvas.md` and follow every measurement, colour, font, XML-escaping, layering, and verification rule to write a Python generator script (in scratch/temp, not committed unless requested) that generates `static/images/power-canvas.svg`, `static/images/power-canvas-examples.svg`, `static/images/power-canvas-development-cycle.svg`, and `static/images/power-canvas-development-cycle-examples.svg`. Run the geometric and XML well-formedness assertions, render PNG previews of the full canvas, and visually inspect the images to confirm there is no text clipping or collision.

---

## 1. Canvas, Print Frame & Brand Assets

- **Format & Dimensions:** A1 landscape SVG, where `1` user unit = `1 mm`:
  ```xml
  <svg xmlns="http://www.w3.org/2000/svg" width="841mm" height="594mm" viewBox="0 0 841 594">
  ```
- **Background:** Pure white full-bleed rectangle (`x="0" y="0" width="841" height="594" fill="#FFFFFF"`).
- **Subtle Print Frame:** Rounded rectangle inset `16 mm` from all edges:
  - `x="16" y="16" width="809" height="562" rx="8" fill="none" stroke="#dcd9cd" stroke-width="0.9"`
- **Embedded Font:**
  - Read `static/fonts/parkinsans-latin.woff2`, base64-encode it, and embed it in `<defs><style type="text/css">`:
    ```css
    @font-face {
      font-family: 'Parkinsans';
      font-style: normal;
      font-weight: 300 800;
      src: url("data:font/woff2;base64,<BASE64>") format("woff2");
    }
    text {
      font-family: 'Parkinsans', 'Helvetica Neue', Arial, sans-serif;
    }
    ```
  - *(For non-English European translations with extended Latin characters, also embed `static/fonts/parkinsans-latin-ext.woff2`.)*
- **XML Escaping:** Escape all text node strings (`&` → `&amp;`, e.g., `Global &amp;`, `Leaders &amp;`, `Individuals &amp;`, `Government &amp; Public Sector`) and parse-check the output with `xml.etree.ElementTree.fromstring(...)`.
- **Heading (`#heading`):**
  - Text: `Who shapes AI?` at `x="420.5" y="45"`, `fill="#242c36"`, `font-size="25"`, `font-weight="800"`, `text-anchor="middle"`, `dominant-baseline="alphabetic"`, `letter-spacing="-0.3"`.
  - Decorative accent dots directly below heading at `y="56.5"`, `r="2.1"`, `9 mm` apart (one per stakeholder cluster):
    - `cx="411.5"` (`#00d8b4`), `cx="420.5"` (`#00447c`), `cx="429.5"` (`#ff5f6f`).
- **Top-Right Brand Logo (`#brand-logo`):**
  - Extract all `<path .../>` elements from `static/images/logos/logo-wide-positive.svg` (`viewBox="64.949 234.426 318.828 91.180"`).
  - Scale uniformly to **`48 mm` wide** (`scale = 48.0 / 318.828 ≈ 0.150551`).
  - Place inside the top-right corner of the frame (`opacity="0.86"`), with the logo's right edge at `x = 809.0` and top edge at `y = 29.0`:
    - `tx = 809.0 - (64.949 + 318.828) * scale`
    - `ty = 29.0 - 234.426 * scale`

---

## 2. Cluster Colours, Guide Spokes & Layering

Do **not** use `mix-blend-mode` or SVG filter blurs. Render elements strictly in this order:
1. Background & print frame
2. `#heading` and `#brand-logo`
3. `#guide-spokes` — 8 dashed radial lines (`stroke="#dcd9cd" stroke-width="1.0" stroke-dasharray="4 4"`) from `(420.5, 326.0)` to each stakeholder oval's `(cx, cy)`
4. `#center-issue` — solid `#FFFFFF` backing circle (`cx="420.5" cy="326.0" r="94.0"`), then tint/stroke circle (`fill="#242c36" fill-opacity="0.03" stroke="#242c36" stroke-width="2.4"`), then bold `Issue` label (`font-size="16" font-weight="700" fill="#242c36"`)
5. `#stakeholder-categories` — each oval renders a solid `#FFFFFF` backing `<ellipse>` (to mask the guide spokes behind it) followed by the cluster-tinted `<ellipse>` (`stroke-width="2.0"`) and bold category label
6. `#example-pills` *(examples version only)*
7. `#cluster-legend` — bottom-left legend at `y="562.0"`, `font-size="7.5" font-weight="600" fill="#5a6574"` with `r="2.8"` cluster dots (`#00a88c` `Technology` at `x=34`, `#00447c` `Government & Public Sector` at `x=90`, `#e64556` `Public Sphere` at `x=210`).

### Stakeholder Cluster Tokens

| Cluster Key | Cluster Name | Oval Fill (`fill-opacity`) | Stroke & Legend Dot | Title Text Colour |
| :--- | :--- | :---: | :---: | :---: |
| `tech` | Technology | `#00d8b4` (`0.13`) | `#00a88c` | `#006e5b` |
| `gov` | Government & Public Sector | `#00447c` (`0.10`) | `#00447c` | `#003663` |
| `public` | Public Sphere | `#ff5f6f` (`0.13`) | `#e64556` | `#a81c2b` |

---

## 3. Stakeholder Category Ovals (Both Versions)

All 8 stakeholder ovals share congruent semi-axes **`rx = 74.0`**, **`ry = 44.0`**, and bold centered labels (`font-size="11.5"`, `font-weight="700"`, `text-anchor="middle"`, `dominant-baseline="central"`; two-line labels placed at `cy - 6.75` and `cy + 6.75`, `13.5 mm` gap).

| ID | Cluster | Center `(cx, cy)` | Label Text |
| :--- | :---: | :---: | :--- |
| `frontier_ai` | `tech` | `(210.0, 178.0)` | `Frontier AI` / `Firms` |
| `tech_providers` | `tech` | `(170.0, 326.0)` | `Technology` / `providers` |
| `open_source` | `tech` | `(222.0, 466.0)` | `Open Source` / `/ Public AI` |
| `global_bodies` | `gov` | `(408.0, 130.0)` | `Global &` / `regional bodies` |
| `government` | `gov` | `(628.0, 178.0)` | `Government` |
| `leaders` | `public` | `(662.0, 326.0)` | `Leaders &` / `representatives` |
| `associations` | `public` | `(614.0, 466.0)` | `Associations` |
| `individuals` | `public` | `(420.5, 500.0)` | `Individuals &` / `communities` |

---

## 4. Worked-Examples Layer (`power-canvas-examples.svg` Only)

In `power-canvas-examples.svg`, render 13 satellite pill badges positioned cleanly along the outer rim of their parent category oval (leaving every oval's bold title unobstructed and keeping the *Individuals & communities* oval open).

### Pill Styling
For a pill centered at `(cx, cy)` with width `w` and height `h`, top-left `(x = cx - w/2, y = cy - h/2)`:
1. **Print-safe drop shadow:** `<rect x="{x + 1.1}" y="{y + 1.1}" width="{w}" height="{h}" rx="9.0" fill="#242c36" fill-opacity="0.08"/>`
2. **Pill surface:** `<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9.0" fill="#FFFFFF" fill-opacity="0.98" stroke="{parent_cluster_stroke}" stroke-width="1.2"/>`
3. **Pill text:** `fill="#242c36"`, `font-weight="600"`, `text-anchor="middle"`, `dominant-baseline="central"`:
   - 1 line: `font-size="8.0"` at `(cx, cy)`
   - 2 lines: `font-size="7.8"` at `(cx, cy - 4.75)` and `(cx, cy + 4.75)` (`9.5 mm` gap)

### Example Pill Placements

| Parent Category | Pill Text | Center `(cx, cy)` | Size `(w × h)` in mm |
| :--- | :--- | :---: | :---: |
| `frontier_ai` | `Anthropic` | `(146.0, 134.0)` | `56.0 × 18.0` |
| `frontier_ai` | `OpenAI` | `(268.0, 134.0)` | `48.0 × 18.0` |
| `tech_providers` | `Google (Gemini)` | `(106.0, 272.0)` | `80.0 × 18.0` |
| `tech_providers` | `Microsoft` / `(Copilot, Office 365)` | `(242.0, 276.0)` | `96.0 × 25.0` |
| `open_source` | `Apertus` | `(154.0, 424.0)` | `52.0 × 18.0` |
| `open_source` | `Current AI` / `PotLuck - Alpha` | `(216.0, 518.0)` | `80.0 × 25.0` |
| `global_bodies` | `United Nations` | `(502.0, 118.0)` | `78.0 × 18.0` |
| `government` | `National` / `government` | `(634.0, 126.0)` | `66.0 × 25.0` |
| `government` | `Local` / `government` | `(624.0, 232.0)` | `66.0 × 25.0` |
| `leaders` | `Political` / `representatives` | `(746.0, 286.0)` | `80.0 × 25.0` |
| `leaders` | `Media figures` | `(748.0, 368.0)` | `74.0 × 18.0` |
| `associations` | `Association of` / `Community Foundations` | `(718.0, 434.0)` | `108.0 × 25.0` |
| `associations` | `Trade Unions` | `(698.0, 508.0)` | `70.0 × 18.0` |

---

## 5. Alternative Variant: AI Development Cycle (`power-canvas-development-cycle*.svg`)

This variant replaces the central **Issue** circle with a 6-stage **AI Development Cycle** and **removes `#guide-spokes`** (the dotted radial lines between the center and the outer stakeholder ovals) so participants can draw their own influence arrows directly to specific stages.

All outer stakeholder ovals, the 13 example pills (`-examples` edition), the top-right logo, print frame, and bottom-left cluster legend remain identical to the Issue-centered version.

### Differences from the Issue-Centered Variant

- **Heading:** `Who shapes AI across the development cycle` at `x="420.5" y="44"`, `font-size="20.5"`, `font-weight="800"`, `fill="#242c36"`, `letter-spacing="-0.3"` (dots remain at `y="56.5"`).
- **Guide Spokes:** Omit `<g id="guide-spokes">` completely.
- **Central AI Development Cycle (`#center-cycle` at `cx = 420.5, cy = 315.0`):**
  - Inner soft backdrop circle: `r="46.0"`, `fill="#242c36"`, `fill-opacity="0.03"`.
  - Center hub label: `AI Development` / `Cycle` (`font-size="10.5"`, `font-weight="700"`, `fill="#242c36"`, lines at `cy - 6.25` and `cy + 6.25`).
  - Cycle track ring: `r="82.0"`, `fill="none"`, `stroke="#5a6574"`, `stroke-width="1.8"`.
  - 6 clockwise directional arrowheads (`<polygon points="4.2,0 -2.8,-3.0 -2.8,3.0" fill="#5a6574"/>`) positioned on `r="82.0"` at midpoint angles `-60°, 0°, +60°, +120°, +180°, -120°`, each rotated by `angle + 90°`.
  - 6 numbered stage pills centered on `r="82.0"` (`w="64.0"`, `h="26.0"`, `rx="13.0"`, white `#FFFFFF` fill, `stroke="#242c36"` `stroke-width="1.5"`, offset shadow `+1.0, +1.0` `#242c36` @ `0.07`; left-aligned step badge `r="5.2"` `fill="#242c36"` at `x + 10.0` with white `6.0 mm` bold number; 2-line `7.6 mm` semibold `#242c36` text centered at `x + 17.0 + (64.0 - 19.0) / 2` with `9.0 mm` line gap):

| Step | Angle | Center `(cx, cy)` | Stage Label |
| :---: | :---: | :---: | :--- |
| `1` | `-90°` *(top)* | `(420.50, 233.00)` | `Plan &` / `Design` |
| `2` | `-30°` *(top-right)* | `(491.51, 274.00)` | `Data &` / `Training` |
| `3` | `+30°` *(bottom-right)* | `(491.51, 356.00)` | `Test &` / `Evaluate` |
| `4` | `+90°` *(bottom)* | `(420.50, 397.00)` | `Deploy &` / `Integrate` |
| `5` | `+150°` *(bottom-left)* | `(349.49, 356.00)` | `Use &` / `Impact` |
| `6` | `-150°` *(top-left)* | `(349.49, 274.00)` | `Monitor &` / `Review` |

---

## 6. Verification & Localisation Checklist

When reproducing or localising this canvas (per `content/en/content/action-canvas.md`, examples should be adapted to locally relevant firms, public bodies, and community associations):

1. **Safe print bounds:** Confirm all 8 ovals and all 13 example pills stay inside `[24, 817] × [68, 550]` (clear of the top heading/logo and bottom-left legend).
2. **Clearance assertions:**
   - Every oval has `>= 14 mm` clearance from the central `Issue` circle and normalized ellipse distance `>= 1.12` from every other oval.
   - Every example pill has `>= 5 mm` gap from every other pill, `>= 4 mm` gap from every oval's bold label bounding box, and `>= 8 mm` clearance from the central `Issue` circle.
   - In the AI development cycle variant, confirm all 6 cycle stage pills have `>= 6 mm` gap from one another, `>= 18 mm` gap from all 8 stakeholder ovals, and `>= 14 mm` gap from all 13 example pills.
3. **XML check:** Parse all generated SVGs with an XML parser (`ET.fromstring`) to ensure special characters like `&` are properly escaped.
4. **Visual inspection:** Render all SVGs to PNG (on macOS, wrap in a square preview `viewBox`, e.g., `width="1682" height="1682" viewBox="0 -120 841 841"` when using `qlmanage -t`) and visually verify typography, pill spacing, and legibility.
