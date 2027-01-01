# StoryScript Guide — Write Videos in Plain English

**StoryScript** is TechPulse Studio's compact, human-readable video language. Any free AI (ChatGPT, Claude, Gemini, DeepSeek) can write it cleanly without breaking brackets or JSON syntax, and you can edit it directly in **Director** or **Timeline**.

---

## 1. Episode Header (`@directives`)

Put these lines once at the top of your script:

```text
@episode Kenya 2027: The 5-Hub Election Math
@slug kenya-2027-math
@topic Kenya Elections & Turnout
@format long
@style editorial_news
@voice edge en-KE-ChilembaNeural speed=1.02
@music news_pulse
@thumb 50% + 1 MATH
@loop Which swing region decides the runoff margin?
@pov Turnout intensity in five key corridors outweighs rally crowd sizes.
@comment Which issue decides 2027 first — jobs, taxes, or cost of living?
@source s1 | Constitution & Threshold | Official Overview | https://www.iebc.or.ke | 2026-01-10
```

| Directive | Purpose | Example Values |
|---|---|---|
| `@episode` | Full video title | Any clear title |
| `@slug` | Folder / file ID | `kenya-2027-math` |
| `@format` | Main aspect/focus | `long` (`16:9` + extracted `9:16` Shorts) or `short` |
| `@style` | Visual Style Pack | `editorial_news`, `clean_doc`, `paper_sketch`, `chalkboard`, `minimal_editorial`, `blueprint` |
| `@voice` | Locked voice engine & ID | `edge en-US-AndrewNeural speed=1.03`, `edge en-KE-ChilembaNeural`, `kokoro am_michael` |
| `@music` | Background mood | `none`, `news_pulse`, `doc_minimal`, `tension`, `tech_drive`, `story_warm`, `hopeful` |
| `@source` | Fact citation | `id | Label | Publisher | https://... | YYYY-MM-DD` |
| `@thumb` | Short thumbnail text | Up to 4 punchy words |

---

## 2. Beats (`=== beat_id [options] ===`)

Each beat is one visual moment (aim for **3 to 7 seconds** per beat so the viewer always sees something fresh):

```text
=== hook [hook_slam, transition:cut, short, dur:5.5] ===
CHAPTER: Cold Open
SOURCE: s1
VOICE: sharp, curious news anchor
SFX: impact
SAY: Forget rally crowds for sixty seconds. Winning comes down to five numbers.
BG: photo("Nairobi skyline sunrise")
HEADLINE: 5 Numbers Decide It
SUBLINE: Why turnout beats rallies
SHOW: stat("50%+1 - Required Threshold") at "five"
DRAW: circle(x:50, y:50, w:34, h:22, label:"Key rule") at "five"
```

**Optional bracket flags**:
- Scene type: `hook_slam`, `evidence_pan`, `bench_race`, `vs_battle`, `big_stat`, `terminal_demo`, `timeline_node`, `headline_zoom`, `tweet_card`, `chapter_bumper`
- Transitions: `transition:cut`, `transition:fade`, `transition:slide`, `transition:zoom`, `transition:wipe`
- Camera motion: `camera:ken_burns_in`, `camera:ken_burns_out`, `camera:pan_left`, `camera:pan_right`, `camera:static`
- Shorts extraction: add `short` to automatically include the beat in `9:16` Shorts output
- Explicit length: `dur:6.0` (otherwise calculated automatically from narration word count)

---

## 3. Syncing Visuals to Spoken Words (`at "word"`)

Add `at "exact word"` to the end of `MAP`, `SHOW`, or `DRAW` lines so the visual pops in right when the narrator speaks that word:

```text
MAP: kenya(title:"Key Hubs", pins:"Nairobi|Mombasa|Kisumu") at "Nairobi"
SHOW: stat("$25k - Target Price") at "factory"
DRAW: underline(x:50, y:62, w:46, h:5) at "catch"
```

---

## 4. Visual Commands Cheat Sheet

### Backgrounds (`BG:`)
- `BG: photo("concrete physical nouns")` — stock photo with Ken Burns motion & contrast scrim
- `BG: clip("rocket launch pad smoke")` — looping video clip
- `BG: library("my-upload-id")` — your own file uploaded inside **Library → My Uploads**
- `BG: paper` / `BG: grid` / `BG: blueprint` / `BG: slate` / `BG: style` — clean built-in surfaces

### Vector Maps (`MAP:`)
Offline Natural Earth vector maps (zero API keys):
- **Regions**: `kenya`, `east_africa`, `africa`, `usa`, `europe`, `asia`, `middle_east`, `world`
- **Built-in pins**: `nairobi`, `mombasa`, `kisumu`, `nakuru`, `eldoret`, `nyeri`, `garissa`, `kampala`, `dar es salaam`, `kigali`, `addis ababa`, `starbase`, `austin`, `cape canaveral`, `silicon valley`, `washington dc`, `new york`, `london`, `berlin`, `paris`, `shanghai`, `tokyo`, `taipei`, `dubai`
- **Arcs**: `arc:"Starbase->Cape Canaveral"`

```text
MAP: usa(title:"Launch Corridors", highlight:"United States of America", pins:"Starbase|Cape Canaveral|Austin", arc:"Starbase->Cape Canaveral") at "Starbase"
```

### Animated Charts (`SHOW: chart.*`)
Add `*` after a number to highlight the winner or key bar:
- `chart.bar("Cost / kg" :: Space Shuttle=54500, Falcon 9=2700, Starship Target=200*)`
- `chart.bar_race("Turnout Leaders" :: Hub A=74*, Hub B=68, Hub C=61)`
- `chart.seat("Parliament Balance" :: Coalition A=164*, Coalition B=137, Independents=48, total:349, majority:175)`
- `chart.donut("Budget Share" :: Debt=38*, Salaries=27, Development=21, Other=14)`
- `chart.line("Battery Cost $/kWh" :: 2015=380, 2020=140, 2025=95*)`
- `chart.vs("Annual Cost" :: Human Worker=65000, Robot Target=25000*)`
- `chart.counter("$420M - Total Spend")`
- `chart.split("Where Ksh 1,000 Goes" :: Debt=380*, Education=220, Roads=180, Health=120, Other=100)`

### Flows, Timelines, Quotes & News
- **Flow diagram**: `SHOW: flow("How It Works" :: [wallet] Cost Pressures -> [voters] Turnout -> [ballot] Swing Counties -> [parliament] Majority)`
- **Timeline**: `SHOW: timeline("2022: Baseline | 2025: Shift | 2027: Election")`
- **Quote card**: `SHOW: quote("Author Name | Short punchy quote.")`
- **Headline cutout**: `SHOW: headline_cut("Publication | Short Headline | Highlighted excerpt sentence.")`
- **Big number**: `SHOW: stat("50%+1 - Constitutional Threshold")`
- **Icon / Flag**: `SHOW: icon("kenya_flag | 2027 Cycle")` or `SHOW: icon("rocket | Full Reuse")`
- **Stickman reaction**: `SHOW: stickman("thinking | Wait a second")` *(poses: `neutral`, `thinking`, `pointing`, `running`, `celebrating`, `shocked`, `shrug`)*
- **Badge**: `SHOW: badge("Turnout Swing Zones")`

### Hand-Drawn Rough.js Marks (`DRAW:`)
Coordinates use `0`–`100` percentages across the frame:
- `circle`, `underline`, `highlight`, `box`, `arrow`, `bracket`, `cross`

```text
DRAW: circle(x:50, y:48, w:34, h:22, label:"Watch this") at "five"
DRAW: cross(x:50, y:50, w:26, h:18, label:"Old model") at "throw"
```

### Trust & Honesty Lines
- `CAVEAT: Explain what could change, risks, or missing context.`
- `LABEL: Illustrative Scenario — Not a Poll` (automatically shows a subtle corner disclosure badge)

### Sound Cues (`SFX:`)
`none`, `impact`, `whoosh`, `riser`, `ping`, `pop`, `tick`, `paper`, `chime`

---

## 5. Golden Rules for High-Retention Videos

1. Open with tension or a clear stakes number inside the first **3 seconds**. Never write "Hey guys" or "Welcome back".
2. Change the visual every **3–5 seconds** (`BG`, `MAP`, `SHOW`, or `DRAW`).
3. Use concrete physical nouns in `BG: photo(...)` / `BG: clip(...)` queries — avoid abstract words like "strategy" or "future".
4. Include at least one honest `CAVEAT:` line and cite real sources with `@source`.
5. Lock your chosen stock clips in **Library → Free Stock Search → Lock to Beat** so browser preview and GitHub Actions MP4 match identically.
