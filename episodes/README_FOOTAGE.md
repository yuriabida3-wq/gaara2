# Attaching Real Footage Clips (Safe & Transformative)

Drop **lawful** source videos (official press kits, SpaceX Flickr / company media portals, public-domain NASA footage, Creative Commons clips, or your own screen recordings) here:

```
episodes/<episode-id>/assets/sources/your-clip.mp4
```

Then either:
1. **Manual exact moments (0 API cost):** Open **Editor → Real Footage Clip** and pick `source_file`, `start_sec`, `end_sec`, `display_mode` (`spotlight_card`, `split_compare`, `punch_cutaway`, or `backdrop_scrim`), and your `callout_label`.
2. **Auto AI Director:** Leave the video in `assets/sources/` and run the GitHub workflow with `footage_mode: auto`. PySceneDetect finds clean camera cuts, Gemini picks the best 1.8–3.8s muted moments per sentence, and FFmpeg slices subject-tracked `16:9` and `9:16` sub-clips automatically.

**Safety rules enforced by the validator:**
- Keep external clips **short (~1.8–3.8s)** and **muted** (source audio triggers Content ID fastest).
- Always fill in **`source_label`** and use **`spotlight_card`** / **`split_compare`** commentary framing.
- Keep any single external source under **35%** of total episode runtime.
