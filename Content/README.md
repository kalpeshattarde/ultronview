# UltronView Content (`Content/`)

Launch media for UltronView, plus the guide Claude Code follows when it improves the project.

Nothing in this folder is part of the app. npm leaves it out, because `package.json` `files` lists only `bin/`, `src/`, `public/`, three `examples/` files, `LICENSE`, `README.md` and `PROMPTS.md`. Prettier skips it too: `*.md` is in `.prettierignore`, and the format globs do not cover `Content/`.

---

## Files

| File | Aspect | Size (px) | Length | File size | Where to use it |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ultronview-launch-16x9.mp4` | 16:9 landscape | 1920 x 1080 | 52 s | 31.3 MB | X and Reddit posts, YouTube, LinkedIn, the project page hero, GitHub release notes |
| `ultronview-launch-4x5.mp4` | 4:5 portrait | 1080 x 1350 | 52 s | 25.2 MB | X and Reddit mobile feeds, Instagram and LinkedIn feed posts |
| `ultronview-launch-9x16.mp4` | 9:16 vertical | 1080 x 1920 | 45 s | 24.1 MB | YouTube Shorts, Instagram Reels, TikTok, Stories |
| `brand/` | | | | | The U mark, logo, icon, favicon, banners and palette, with usage rules (`brand/README.md`) |
| `launch-film/` | | | | | The HyperFrames source of the three videos: recorder, voiceover script, compositions (`launch-film/README.md`) |
| `CLAUDE-ENHANCEMENT-GUIDE.md` | | | | | How Claude Code sessions should improve UltronView: boundaries, a ranked backlog, the workflow and ready prompts |

The three videos have a male voiceover and burned-in captions, so they read with the sound off. They replace the 47-second set, and all fit X's 2:20 limit for accounts without Premium. The project page (`https://www.akceleratehq.com/ultronview`) still shows the earlier 25-second video.

**Finishing pass (2026-12-10) `[claude-code]`:** after the HyperFrames render, FFmpeg added a small UltronView name badge (the mark and the name on a ground plate) to every shot but the end card, top right on 16:9 and 4:5 and top left on 9:16, clear of the Reels and TikTok top bar. In the 16:9 cut it also replaced the zoomed-out "caught" shot (2.27 to 6.10 s), where the whole app window read as a tiny screen, with two crops: the village under the hook plate, then the Conflict banner and the village, each with its plate laid back on top. A new HyperFrames render does not include this pass. Audio is unchanged.

---

## Rules for This Folder

- **Size:** GitHub rejects files over 100 MB and warns above 50 MB. Keep each video under 50 MB. Re-encode a new cut before you commit it rather than reaching for Git LFS.
- **Not in the README:** link a video from the README or the project page with a hosted URL (YouTube, the website repository). A video in the README would not ship to npm, and a relative link to it would break on npmjs.com.
- **Wording:** captions, titles and post copy follow `AGENTS.md` rule 6: say "UltronView" and "Prime unit", and use no Marvel or comic-book references.
- **Claims:** post copy describes UltronView as it is: local only (`127.0.0.1`), MIT, for solo developers, with opt-in hooks and an opt-in usage proxy. Do not promise team features, logins or cloud sync (`AGENTS.md` rule 7).
- **Naming:** `ultronview-<what>-<aspect>.mp4`, with the aspect as `16x9`, `4x5` or `9x16`. Add each new file to the table above.
- **Scratch files:** keep raw recordings, WhatsApp exports and drafts out of the repository.
