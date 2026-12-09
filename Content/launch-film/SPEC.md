# SPEC: UltronView launch film

Storyline 1 of [STORYLINES.md](STORYLINES.md), cut as the feature tour of the Antigravity reference
(the earlier `Content/ultronview-launch-*.mp4`, 47 s), which the owner asked to keep as the model. The
order of its beats stays. Measured against that reference, these change:

- **Frame 0 is the hook.** The reference opened on two dark seconds (frozen frames 0.1-2.2 s); this
  opens on the real conflict beam with the first line already on screen and being spoken.
- **No lag.** The reference's footage changes only every 0.25-0.5 s from 26 s on (about 3 fps,
  measured with `freezedetect`). Here every shot is a window of a slow-clock recording in which no
  frame is held longer than 70 ms (`tools/record/gaps.mjs`), and no shot spans a banner's layout jump.
- **No dead holds.** The reference holds for 3 s in the 4:5 and 9:16 cuts. Here the narration sets the
  pace: each shot ends as its line ends.
- **A voice.** A male voiceover tells it in the first person, as a developer who runs several agents.
- **Graphics.** The reference's dark glass caption cards, small caps labels, pill chips and glowing end
  card are replaced by the brand's sign plates and the U mark.

```text
GOAL:    a developer who runs more than one coding agent thinks "I want to see mine" and runs
         npx ultronview demo (or opens the live demo) before scrolling on.
OUTPUT:  HyperFrames 0.10.27, 30 fps, three roots:
         index.html                1920 x 1080  X and Reddit, desktop and timeline        52.0 s
         feed-4x5/index.html       1080 x 1350  X and Reddit mobile feed                  52.0 s
         vertical-9x16/index.html  1080 x 1920  Shorts, Reels, TikTok, vertical X/Reddit  45.1 s
         Length: no fixed cap from the owner (up to 60 s; up to 300 s on X and Reddit). X accounts
         without Premium take videos up to 2:20, so all three post anywhere.
VOICE:   Kokoro-82M, voice am_michael, speed 1.05, made locally (tools/voice.mjs). 14 lines in
         voiceover.json, each levelled to -16 LUFS, peaks under -1.5 dBTP. The plates carry the same
         words, so the film reads with the sound off (both feeds autoplay muted).
SOUND:   no music (no licensed source). Four effects from the Pixabay library (assets/sfx/CREDITS.md):
         whoosh-short under the pull-back from the beam (0.35), typing under the note and the export
         command (0.20-0.22), key-press on the command's Enter (0.30), impact-bass-1 as the mark's
         crimson floor lands on the end card (0.45). All sit under the voice.
LOOK:    medium = the product's own screens, untouched (no grade, no grain, no vignette): the Day theme
         for the problem half and the claim, the Night theme for the tour, as in the reference.
         Graphics = street-sign plates hung over the village:
           plate     #E8ECF1 flat, radius 8 px, shadow 0 14 px 30 px rgba(20,25,34,0.30)
           top floor a bar along the plate's top edge, the mark's top floor: 12 px crimson #C81E3A on
                     problem beats (conflict, loop, hold, claim), 10 px steel #7E8CA3 otherwise
           ink       #141922 for every word; crimson on one key word per plate
           title     Overpass 800, 80 px on 16:9 (66 on 4:5 and 9:16): the hook and the claim
           caption   Overpass 800, 58 px on 16:9 (52 on 4:5, 54 on 9:16), line-height 1.04
           second    Overpass 600, 32 px, #45526A, only for a list or the facts
           command   Overpass Mono 600, white on ink #141922, the prompt "$" in crimson
         End card: ground #E8ECF1 full frame; the U mark (the brand's own SVG geometry) builds floor by
         floor; then the Overpass 800 wordmark, then the command, then the link and the licence.
OBJECTS: robots (the real Prime units, never drawn); buildings = folders; the conflict beam (red,
         from the product); banners, burn pill, builder card, Approve / Block (all real UI); the
         terminal (typeset from the real `ultronview export` output, paths shortened to dist).
TIMING:  the voice is the clock (tools/build-film.mjs): first word at 0.12 s; 0.28 s between two
         lines in one shot; 0.36 s across a cut, which lands 0.18 s before the line it opens; never
         less than 0.30 s before a line. A plate drops in 0.12 s before its first word and stays until
         the next plate replaces it. maxDur cuts a shot before its footage reaches a jump; minDur
         holds a shot until its action is done.
MOTION:  camera on footage: moves of 0.55-0.6 s, power3.inOut; slow pushes of 2-5% across a shot.
         plate in: drops 30 px with -1.5 deg settling to 0, 0.38 s back.out(1.4); its top bar runs
         left to right 0.3 s power3.out. plate out (only when replaced inside a shot): rises 20 px and
         fades, 0.2 s power2.in. At a cut, the plate leaves with the picture. Plates never move
         while read. End card: ground rises 0.5 s; steel body grows from the base 0.42 s; crimson
         floor drops in 0.36 s back.out(1.6); wordmark wipes 0.45 s; command types at 40 ms a key.
SHOTS (16:9, seconds; 4:5 has the same beats with its own framing, its wide and claim from portrait takes):
  1  0.00-2.25  HOOK. Conflict beam close-up, a 4K crop below the view toolbar (take B 2.40-4.65). Crimson title
                plate on frame 0: "Two of my AI agents just edited the same file."
  2  2.25-6.10  CAUGHT. Pull back over 0.6 s to the whole UI with the real Conflict banner (take B
                22.25-24.80 at 0.66x). "UltronView caught it the moment it happened."
  3  6.10-9.76  WIDE. The village by day, plate bottom left (a top plate hides the HQ).
                "My repo is a village. Every folder is a building."
  4  9.76-15.58 ROBOTS. Two follow-cam shots, cut at 12.68 where the take's layout jumps. "Every agent is a robot."
                second: "Claude Code, Codex, Cursor, Antigravity, Gemini"
  5  15.58-22.51 LOOP + HOLD. 0.5 s between the two lines. The Loop banner, then a 0.55 s move onto the builder card as Needs
                approval lands (the move hides the page shifting): Waiting, Loop, Approve, Block.
                "Then my lead agent got stuck in a loop." / "It held the next call until I chose:
                Approve or Block." (both crimson)
  6  22.51-24.85 STEER. Push into the Command card as the note is typed; cut before the next banner.
                "Then I told it what to do instead."
  7  24.85-27.46 360 VIEW, night. "I can stand in the street and look around."
  8  27.46-30.48 NEIGHBOURS. Three villages at night; robots fly between them.
                "Two repos? The robots fly between them."
  9  30.48-33.46 AGENTS. The full org chart with live message links (0.72x, captured at 215 fps).
                "I see who leads, and who is talking to whom."
  10 33.46-38.94 PRIVACY. The day village at work. "It runs only on your machine."
                second: "127.0.0.1 · No account · No telemetry · MIT licence"
  11 38.94-42.84 EXPORT. Night aerial; the terminal types `npx ultronview export --out dist` and the
                real result lines. "One command turns it into a page anyone can open."
  12 42.84-45.85 CLAIM. Pull back over the day village as a new loop starts. Crimson title plate:
                "Stop guessing what your coding agents are touching."
  13 45.85-52.00 END CARD. Mark, wordmark, "$ npx ultronview demo", "Live demo, nothing to install:
                akceleratehq.com/ultronview/demo", "Free and open source (MIT) ·
                github.com/kalpeshattarde/ultronview". Voice: "Try it now. N P X, Ultron View, demo."
SHOTS (9:16): the same lines without agents and export. Wide, loop and claim come from portrait
                takes; robots, hold and steer are crops of the landscape takes (hold: the builder card
                at 1:1); 360 and neighbours are portrait takes. The hook plate sits low, under both
                agents in the conflict; privacy continues the neighbours take with no skipped time and a
                26% punch-in. Words sit inside 120-960 px across and 300-1240 px down; the end card is
                lifted 60 px clear of the Reels and Shorts bars.
BANNED:  a black or navy void; glow, bloom, lens flares, particles added on top; purple or blue
         gradients; glass cards; small monospace caps labels; pill chips; three cards in a row;
         a title over a dimmed screenshot; the logo docked in a corner; everything fading up;
         text moving while read; corner labels; frame borders; invented UI or terminal lines;
         a colour grade on the product; any held frame over 70 ms inside a shot; a layout jump inside
         a shot; a frozen first second; slow motion made by repeating frames; music under the voice
         without a licence.
QA:      frame 0 of each cut reads as a thumbnail with the line legible at phone size; freezedetect
         (n=0.002, d=0.25) finds no frozen run before the end card (only its pauses between build steps
         and its final hold); each voice line is levelled to -16 LUFS, and the rendered mix measures
         -13.1 LUFS integrated with true peaks at -1.0 dBTP (social players play at about -14); every plate is up for its whole line; nothing
         outside the 9:16 safe zone; each file under 50 MB.
```
