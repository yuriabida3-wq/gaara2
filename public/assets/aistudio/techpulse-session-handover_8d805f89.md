# TechPulse Studio: Session Handover (1 January 2027)

Repo: https://github.com/yuriabida3-wq/gaara (public), branch `main`
Episode: `optimus-gen3-football`

## Instructions for the AI
- Read the current code first. These notes come from logs, screenshots and partial file copies, so check them.
- Do not print, hard-code or commit API keys. The owner uses a free Gemini plan.
- Do not run "Create New Episode" for this episode, or overwrite `episode.json` with a Gemini script.
- Keep changes small. Show the diff and say what you tested.

## Goal
A video about Tesla Optimus Gen 3 playing football (16:9 long form plus 9:16 Shorts), using the prepared script and short clips from Tesla's match video. Rendering runs on GitHub Actions. The owner works from an Android phone.

## What was set up
- `episodes/optimus-gen3-football/episode.json`: hand-written, 8 scenes, about 133 s (planned), 5 manual clips. Checked against the schema.
- `episodes/optimus-gen3-football/assets/sources/videoplayback.mp4`: the match video, 3:04 long, uploaded through the GitHub web page.
- `assets/sources/note.txt`: only there to create the folder. Safe to delete.

Manual clips (3.5 s each, muted, `spotlight_card`, `auto_track`, source file `videoplayback.mp4`):

| Scene | Start (s) |
|---|---|
| hook | 10 |
| reveal | 7 |
| body | 75 |
| catch | 27 |
| take | 107 |

Scenes `work`, `cost` and `ask` have no clip. The match video does not show the sofa or grocery moments.

## Problems and changes

### 1. Create New Episode failed
- Gemini returned 404 for `gemini-2.5-flash` and `gemini-2.5-pro` in `pipeline/00_create_episode.py`.
- Suggested change: `gemini-3.8-flash`, then `gemini-3.5-flash-lite`.
- **Status: not confirmed as applied or working. Check it.**

### 2. Run #9: voice step hung, no clips
- Cancelled at 27m 30s. The voice step alone ran 26m 12s. The cause of the wait was not proven.
- Footage step showed 404 errors for the old Gemini models and "0 sliced clips". A later copy of `02b_ingest_broll.py` already had the new model names.
- PySceneDetect found only 2 shots in the video.

### 3. Voice timeout added (Copilot, commit `ab7256c`)
- 60 s limit per scene for Gemini TTS.
- On a Gemini failure, all narrated scenes (including cached ones) switch to `edge-tts`.

### 4. Run #10: crash from that change
- `ValueError: too many values to unpack (expected 2)` in `02_audio.py`.
- No files in `out/footage_*`.

### 5. Fix (Copilot, commit `cae5054`)
- Both Gemini success paths now return two values.
- A `|| true` in the workflow had been hiding footage failures.
- `manual_only` now slices the listed clips without Gemini, and fails clearly if there are none.
- Removed an invalid header that stopped the footage script from running.
- Copilot reported 3 tests and the episode validator passed. `actionlint` was not available, so the workflow YAML was not linted. The diff was not reviewed by a second person.

### 6. Run #11: rendered, but not good enough (OPEN)
Owner's report: "the videos are not high quality and it shows like 2 sec then disappears".

Not yet diagnosed. Possible causes, all unconfirmed:
- Clips are only 3.5 s inside scenes of 9 to 30 s.
- The renderer may fade or hide the clip early (`pipeline/04_build_scene.mjs`, `templates/_core/`). This code was not reviewed.
- The source video may be low resolution and is scaled up to 1080p.
- The run may have used `preview` mode, which is a draft.
- The whole video, not just the clip, may be cutting off. Confirm which.

## Tasks, in order
1. **Find what disappears.** Run `ffprobe` on the output and the source (resolution, duration, bitrate). Pull frames from the output. Compare each clip's real on-screen time with its 3.5 s length.
2. **Fix clip display** if the renderer hides a clip before its 3.5 s ends. Check both 16:9 and 9:16, including cropping of the robots.
3. **Improve quality.** Check the source resolution first. If low, ask the owner for a 1080p copy from an official source. Note: `02b_ingest_broll.py` sets `MAX_REMOTE_BYTES` to 35 MB, and GitHub web upload stops at 25 MB. Check how `video_urls` handles bigger files.
4. **Check encoding settings** through the whole chain (slice, scene render, stitch). Avoid repeated lossy encoding.
5. **More footage on screen (owner has not decided).** Each scene holds one `footage_clip`, so this means splitting long scenes. Clip rules: 1.8 to 3.8 s, muted, credited, one source under 35% of runtime.
6. **Check the voice log** from run #11: which engine was used, any fallback, and total time.
7. **Check old model names** elsewhere: search the repo for `gemini-2.5`. In `02_audio.py`, `gemini-2.5-flash-preview-tts` is still the last fallback.

## Done when
- A `render` run finishes green.
- All 5 clips are visible for their full length in 16:9, and in the Shorts made from those scenes.
- Voice is the same engine from start to end, and captions match it.
- The log shows real clips (not 0) and the voice engine used.

## Before publishing (owner)
- Watch the whole video. Check that clip labels match what is on screen.
- The cost-per-hour numbers are an estimate (purchase price only, 2-year life), not Tesla's.
- The $20,000 to $30,000 figure is Musk's earlier target, not a price announced with this video.
- Label the AI voice on YouTube where required. Short credited clips lower copyright risk but do not remove it.
- The repo is public, so anyone can download the uploaded video.
