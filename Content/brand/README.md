# UltronView brand (`Content/brand/`)

The mark, logo, icons, banners and colours used in the launch film and on the project's pages. Like the rest of `Content/`, nothing here ships to npm. The app's own favicon is a copy of `favicon.svg` at `public/favicon.svg`.

---

## Files

| File | Size | Use it for |
| :--- | :--- | :--- |
| `ultronview-mark.svg` | 154.56 x 216 | The mark on light grounds (`#E8ECF1` or white) |
| `ultronview-mark-on-dark.svg` | 154.56 x 216 | The mark on dark grounds (`#141922`) |
| `ultronview-logo.svg` | 616.69 x 144 | Mark + wordmark on light grounds. The wordmark is outlined, so no font is needed |
| `ultronview-logo-on-dark.svg` | 616.69 x 144 | Mark + wordmark on dark grounds |
| `ultronview-icon.svg` | 512 x 512 | App icon: the on-dark mark on an ink tile with 22% rounded corners |
| `ultronview-icon-512.png`, `ultronview-icon-180.png` | 512, 180 | Avatars (GitHub, X, Reddit, npm) and the Apple touch icon |
| `favicon.svg` | 64 x 64 | Browser tab icon (same file as `public/favicon.svg`) |
| `favicon.ico` | 16, 32, 48 | Old browsers and tools that only read `.ico` |
| `banner-1280x640.png` | 1280 x 640 | GitHub social preview (Settings > General > Social preview) and Open Graph images |
| `banner-1500x500.png` | 1500 x 500 | X (Twitter) profile header |
| `banner-frame.jpg` | 2560 x 1280 | The banners' background: a real 4K frame of the demo village as two agents edit the same file, cropped to 2:1 |
| `palette.json` | | The colours below, by name |

`node Content/brand/build-brand.mjs` renders the PNG and ICO files from the SVGs and `banner-frame.jpg` with headless Chrome (set `CHROME` if Chrome is not in its default place). No other tools or packages are needed. Run it again after changing a source.

---

## The mark

An isometric **U** built from blocks, like the buildings in the village: a steel body (three faces of one grey) and one **crimson top floor** on the right arm. Every building in the village is a folder of your repo; the crimson floor is the one alert UltronView raises when two agents touch the same file or one gets stuck in a loop.

- **Clear space:** keep one block's height (the height of the crimson floor) free on every side.
- **Smallest size:** the full mark down to 24 px tall. Below that, use `favicon.svg`, which drops the four groove lines.
- **Grounds:** light versions on `#E8ECF1` or white; on-dark versions on `#141922`. On footage, put the mark on a plate (below), never straight on the picture.
- **Do not:** recolour it, swap the crimson floor to another block, rotate or skew it, outline it, add a glow, gradient, bevel or drop shadow, or dock it in a corner of a video as a watermark. The one exception is the owner's name badge on the launch films (the mark and the name on a ground plate, see `Content/README.md`).

---

## Colour

| Name | Hex | Use |
| :--- | :--- | :--- |
| ink | `#141922` | Text, dark grounds, the icon tile |
| ground | `#E8ECF1` | Light grounds, sign plates, the film's end card |
| crimson front | `#C81E3A` | The alert colour: the crimson floor, the one key word on a plate, the `$` prompt. Use it for one thing per frame |
| crimson top / side | `#E5536B` / `#8C1427` | Only inside the mark's crimson floor |
| steel front | `#7E8CA3` | The mark's body; the top bar of a calm plate |
| steel top / side | `#C3CCD9` / `#45526A` | The mark's top and side faces; `#45526A` is also the secondary text colour |
| on-dark steel | `#DCE3EC` / `#929FB4` / `#56647D` | The mark's faces on dark grounds |
| groove | `#6C7A92` (`#7F8CA2` on dark) | The mark's floor lines |

The product's own screens are shown as they are, with no colour grade on top.

---

## Type

- **Overpass 800** for headlines and the wordmark, **Overpass 600** for second lines, **Overpass Mono 600** for commands. All three are under the SIL Open Font License 1.1 (`Content/launch-film/assets/fonts/OFL-overpass.txt`); the `.woff2` files are in the same folder.
- Sentence case. One crimson word at most.
- Commands are set as typed: `npx ultronview demo`, with a crimson `$` prompt.

---

## Sign plates (the film's graphics)

Words in the film hang over the village on flat plates, like street signs:

- Plate `#E8ECF1`, 8 px radius, shadow `0 14px 30px rgba(20, 25, 34, 0.3)`.
- A top bar along the plate's top edge, the mark's top floor: 12 px **crimson** on a problem (conflict, loop, held call), 10-12 px **steel** `#7E8CA3` otherwise.
- Ink text in Overpass 800, one key word in crimson.
- A plate drops in from above and settles (0.38 s, `back.out(1.4)`), stays still while it is read, and lifts out when the next one arrives.
- Never: glass cards, glows, gradients, pill chips, small monospace capitals, or text over a dimmed screenshot.

The film's full spec is in [`Content/launch-film/SPEC.md`](../launch-film/SPEC.md).
