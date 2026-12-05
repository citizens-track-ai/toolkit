# Types of AI — Venn Diagram & Poster Specification

This specification provides complete, unambiguous instructions for both humans and **Gemini models** to reproduce (or localise) the A1 landscape **"Types of AI"** workshop posters in two versions:

1. **Plain workshop poster (for sticky notes / discussion):** `static/images/types-of-ai-venn-3-categories.svg`
2. **Worked-examples poster:** `static/images/types-of-ai-venn-3-categories-examples.svg`

---

## Quick Prompt for Gemini

> Read `scripts/diagrams/types-of-ai.md` and follow every measurement, colour, font, layering, and verification rule to write a Python generator script (in scratch/temp, not committed unless requested) that generates `static/images/types-of-ai-venn-3-categories.svg` and `static/images/types-of-ai-venn-3-categories-examples.svg`. Run the geometric assertions, render PNG previews of the full canvas, and visually inspect both images to confirm there is no text clipping or collision.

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
- **Heading (`#heading`):**
  - Text: `Types of AI` at `x="420.5" y="45"`, `fill="#242c36"`, `font-size="25"`, `font-weight="800"`, `text-anchor="middle"`, `dominant-baseline="alphabetic"`, `letter-spacing="-0.3"`.
  - Decorative accent dots directly below heading at `y="56.5"`, `r="2.1"`, `9 mm` apart:
    - `cx="411.5"` (`#00d8b4`), `cx="420.5"` (`#40a9ff`), `cx="429.5"` (`#ff5f6f`).
- **Top-Right Brand Logo (`#brand-logo`):**
  - Extract all `<path .../>` elements from `static/images/logos/logo-wide-positive.svg` (`viewBox="64.949 234.426 318.828 91.180"`).
  - Scale uniformly to **`48 mm` wide** (`scale = 48.0 / 318.828 ≈ 0.150551`).
  - Place inside the top-right corner of the frame (`opacity="0.86"`), with the logo's right edge at `x = 809.0` and top edge at `y = 29.0`:
    - `tx = 809.0 - (64.949 + 318.828) * scale`
    - `ty = 29.0 - 234.426 * scale`

---

## 2. Circles, Colours & Layering

Do **not** use `mix-blend-mode` or SVG filter blurs. Render elements strictly in this order:
1. Background & print frame
2. `#heading` and `#brand-logo`
3. `#venn-fills` (all 3 AI circle fills, no stroke)
4. `#venn-strokes` (all 3 AI circle outlines, `fill="none"`)
5. `#category-labels` (3 bold AI category titles)
6. `#intersection-labels` (4 small intersection titles)
7. `#not-ai` (fill, dashed stroke, and title)
8. `#science-fiction` (fill, dashed stroke, and title)
9. `#example-cards` *(examples version only)*

### A. Overlapping 3-Circle AI Venn (Point-Down Triangle)

The three AI circles are congruent (`r = 154.0`) arranged around `(vx = 306.0, vy = 294.0)` at radial offset `d = 94.0`:
- `cx = 306.0 + 94.0 * cos(angle)`, `cy = 294.0 + 94.0 * sin(angle)`

| Circle | Angle | Center `(cx, cy)` | Radius `r` | Fill (`fill-opacity`) | Stroke (`width="2.2"`) | Bold Label (`font-size="16"`, `weight="700"`) | Label `(lx, ly)` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Predicting** | `-150°` *(top-left)* | `(224.60, 247.00)` | `154.0` | `#00d8b4` (`0.15`) | `#00a88c` | `#006e5b` | `(168.0, 174.0)` |
| **Generating** | `-30°` *(top-right)* | `(387.40, 247.00)` | `154.0` | `#40a9ff` (`0.15`) | `#1b8ae8` | `#00589c` | `(444.0, 174.0)` |
| **Acting** | `+90°` *(bottom)* | `(306.00, 388.00)` | `154.0` | `#ff5f6f` (`0.15`) | `#e64556` | `#a81c2b` | `(306.0, 494.0)` |

All category labels use `text-anchor="middle"` and `dominant-baseline="central"`.

### B. Separate Non-Overlapping Dashed Circles (Right Column)

Both right-hand circles sit strictly outside the AI Venn diagram (`>= 45 mm` clear gap from every other circle) and use the same neutral styling:
- Fill: `fill="#242c36" fill-opacity="0.06"`
- Outline: `fill="none" stroke="#5a6574" stroke-width="2.2" stroke-dasharray="8 5"`

| Circle | Position | Center `(cx, cy)` | Radius `r` | Label Text | Label Styling (`#242c36`, `weight="700"`) | Label `(lx, ly)` |
| :--- | :---: | :---: | :---: | :--- | :--- | :---: |
| **Science fiction** | Top-right | `(678.00, 186.00)` | `88.0` | `Science` / `fiction` *(2 lines)* | `font-size="15"`, lines at `ly - 8.75` and `ly + 8.75` (`17.5 mm` gap) | `(678.0, 146.0)` |
| **Not AI** | Bottom-right | `(664.00, 434.00)` | `108.0` | `Not AI` *(1 line)* | `font-size="16"` | `(664.0, 368.0)` |

---

## 3. Intersection Labels (Included in Both Versions)

All four intersection labels appear in the upper portion of their respective overlap zones so the space underneath remains open for sticky notes (plain version) or example cards (examples version).

- Styling: `fill="#242c36"`, `fill-opacity="0.88"`, `font-size="8.8"`, `font-weight="600"`, `text-anchor="middle"`, `dominant-baseline="central"`.
- Two-line vertical spacing: `y - 5.2` and `y + 5.2` (`10.4 mm` between baselines).

| Intersection Region | Label Text | Center `(x, y)` |
| :--- | :--- | :---: |
| `Predicting ∩ Generating` | `Personalised` / `content` | `(306.0, 167.0)` |
| `Predicting ∩ Acting` | `Decision making` / `systems` | `(205.0, 340.0)` |
| `Generating ∩ Acting` | `Automated` / `workflows` | `(407.0, 340.0)` |
| `Predicting ∩ Generating ∩ Acting` | `Agentic AI` | `(306.0, 269.0)` |

---

## 4. Worked-Examples Layer (`types-of-ai-venn-3-categories-examples.svg` Only)

In the examples version, keep everything above identical and add `#example-cards`. **Leave the `Science fiction` circle completely empty.**

### Card Styling
For a card centered at `(cx, cy)` with width `w` and height `h`, top-left `(x = cx - w/2, y = cy - h/2)`:
1. **Print-safe drop shadow:** `<rect x="{x + 1.2}" y="{y + 1.2}" width="{w}" height="{h}" rx="5.5" fill="#242c36" fill-opacity="0.08"/>`
2. **Card pill:** `<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="5.5" fill="#FFFFFF" fill-opacity="0.96" stroke="#242c36" stroke-width="0.9"/>`
3. **Card text:** `fill="#242c36"`, `font-weight="600"`, `text-anchor="middle"`, `dominant-baseline="central"`:
   - 1 line: `font-size="8.8"` at `(cx, cy)`
   - 2 lines: `font-size="8.6"` at `(cx, cy - 5.2)` and `(cx, cy + 5.2)` (`10.4 mm` gap)

### Card Placements

| Region | Card Text | Center `(cx, cy)` | Size `(w × h)` in mm |
| :--- | :--- | :---: | :---: |
| `Predicting` *(only)* | `Spotify Playlist` | `(144.0, 223.0)` | `84.0 × 21.0` |
| `Generating` *(only)* | `Image generator` | `(468.0, 223.0)` | `86.0 × 21.0` |
| `Acting` *(only)* | `Robot vacuum` | `(306.0, 451.0)` | `78.0 × 21.0` |
| `Predicting ∩ Generating` | `Chatbot` | `(306.0, 199.0)` | `56.0 × 21.0` |
| `Predicting ∩ Acting` | `Insurance` / `application` | `(220.0, 373.0)` | `66.0 × 28.0` |
| `Generating ∩ Acting` | `Customer service` / `refund bot` | `(388.0, 373.0)` | `82.0 × 28.0` |
| `All three` *(Agentic AI)* | `Personal AI` / `assistant` | `(306.0, 307.0)` | `66.0 × 28.0` |
| `Not AI` *(card 1)* | `Spreadsheet formula` | `(664.0, 423.0)` | `106.0 × 21.0` |
| `Not AI` *(card 2)* | `Timer-based` / `traffic light` | `(664.0, 459.0)` | `74.0 × 28.0` |
| `Science fiction` | *(intentionally empty)* | — | — |

---

## 5. Verification & Localisation Checklist

When generating or adapting this diagram (especially when translating labels into another language):

1. **Frame bounds:** Verify every circle stays within `[36, 805] × [70, 562]` and `Science fiction` stays well below the top-right logo (`cy - r >= 85`).
2. **Non-overlapping separation:** Verify `Not AI` and `Science fiction` have at least `45 mm` edge-to-edge clearance from all AI circles and from each other.
3. **Containment assertions:**
   - All 4 corners of every bold category label lie strictly inside its own circle (`((x - cx)/r)^2 + ((y - cy)/r)^2 < 0.88`) and outside all other circles (`> 1.05`).
   - All 4 corners of every small intersection label lie strictly inside its intended circles (`< 1.0`) and outside all unintended circles (`> 1.0`).
   - All 4 corners of every example card expanded by `4 mm` safety padding lie strictly inside its intended circles (`< 1.0`) and outside all unintended circles (`> 1.0`).
4. **Spacing assertions:** Maintain `>= 8 mm` gap between cards and bold category labels, `>= 6 mm` gap between cards and intersection labels, and `>= 8 mm` gap between adjacent cards.
5. **Visual inspection:** Render both SVGs to PNG using a WebKit/browser renderer (Note: on macOS, `qlmanage -t` crops landscape `mm`-sized SVGs to a square unless wrapped in a square preview `viewBox`, e.g. `width="1682" height="1682" viewBox="0 -120 841 841"`) and visually confirm that no translated label overflows its circle or card.
