# Review: launch films, 2026-12-09 `[claude-code]`

The frames of all three compositions were checked at every shot (contact sheets from `npx hyperframes snapshot`), and the delivery renders were checked by freezedetect and the EBU R128 meter. `npx hyperframes check` passes in all three with no errors. Two lint warnings remain by design: `timeline_track_too_dense` and `nested_structure_needs_subcomposition`. The plates are generated into the root composition, one element per plate.

## Fixed in this pass

| Shot | Format | What was wrong | Fix |
| :--- | :--- | :--- | :--- |
| hook (frame 0, the thumbnail) | all | The view toolbar sat cut off at the top left ("…t 360° View"), and a 1 px shadow line from it showed at t = 0 | Crops start at y = 350 in the 4K take, below the toolbar. The conflict pair and the HQ stay in frame |
| hook | 9:16 | The crop reached the bottom bar ("Controls", "Drag to orbit"). The plate covered backend-mechanic | The crop sits between the toolbar and the bottom bar (950 px wide), and the plate sits low, under both agents |
| caught | all | After the 0.6 s pull-back the camera held still for 2.2 s on a near-static UI (freezedetect, 3.93-6.10 s) | A small push before the pull-back and a slow push after it, anchored top left so the Conflict banner stays whole |
| wide | 16:9 | The plate hid the HQ, the "You" pin and the Web App. The zoom buttons and the bottom bar showed at the edges | The plate moved bottom left, and the crop stays inside the 3D canvas |
| wide, claim | 4:5 | A tall crop of the desktop take showed the header, toolbar and "Controls" | Both shots now come from the portrait takes (`vwide`, `vclaim`) |
| loop | 16:9, 4:5 | The crop sliced the app header in half. The camera held still for 0.9 s before its move (freezedetect, 16.13-17.00 s) | The crop starts at the top, and a 4% push runs until the move |
| loop | 9:16 | The toolbar showed at the top | The crop starts below it |
| agents | 16:9 | Cut-off banner text at the left edge. The plate hid the backend-mechanic node | A wider crop below the banners. The graph clears the plate |
| privacy, claim, wide | 16:9 | A sliver of the zoom buttons at the right edge, and the white page margin at the left | Crops run from x = 30 to x <= 2900 |
| privacy | 4:5 | Header and toolbar pieces at the top | The crop stays inside the canvas |
| neighbours to privacy | 9:16 | The same night take restarted 0.29 s later at the same framing: a visible stutter | Privacy continues the take with no skipped time and a 26% punch-in. Neighbours no longer shows the village switcher |
| end card | 9:16 | The licence line ended at 1251 px, under the Reels and Shorts bars (limit 1240) | The card is lifted 60 px |
| sound effects | all | `data-duration="NaN"` after a build without ffprobe on PATH | Rebuilt. `build-film.mjs` now stops with an error when ffprobe is missing |

## Accepted

- **Neighbours (16:9):** the village switcher shows in the top-right corner. Cropping it would also cut the Acme Web App label at the same height.
- **Agents (4:5):** the two status banners are cut at the left. A 4:5 crop wide enough for the whole graph must include them.
- **9:16:** the 360° view keeps its own UI (minimap, compass, hint bar). That UI is what the shot shows.
- **Edges:** world labels such as "PT / Codex" are cut at the frame edge in the 9:16 hook. They belong to the scene, not to the app's chrome.
- **"Two repos?":** the line plays over three villages. The question is rhetorical.

## Renders

Rendered with HyperFrames 0.10.27: `-q delivery --max-bitrate 6M --video-frame-format png`, 4 workers.

| File | Length | Size | Video | Frozen runs (n=0.002, d=0.25) | Loudness |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ultronview-launch-16x9.mp4` | 52.0 s | 35.1 MB | H.264 1920 x 1080, 30 fps, 5.66 Mbps | None before the end card (45.85 s) | -13.1 LUFS, true peak -1.0 dBTP |
| `ultronview-launch-4x5.mp4` | 52.0 s | 35.0 MB | H.264 1080 x 1350, 30 fps, 5.65 Mbps | None before the end card (45.85 s) | -13.1 LUFS, true peak -1.0 dBTP |
| `ultronview-launch-9x16.mp4` | 45.1 s | 29.9 MB | H.264 1080 x 1920, 30 fps, 5.57 Mbps | None before the end card (38.96 s) | -13.1 LUFS, true peak -1.0 dBTP |

On the end card, the detector registers the pauses between build steps (0.3 to 1.1 s) and the final hold. Those are intended.

For comparison, the earlier 16:9 cut (47 s, in `b654a62`) has 29 frozen runs, 12.6 s in all. They include the first 2.1 s (the thumbnail) and a stutter of 0.3 to 0.5 s freezes from 34 s to 43 s.

The audio was measured, not listened to.
