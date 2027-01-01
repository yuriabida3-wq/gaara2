import type { StylePackId } from '../types/episode.ts';

export interface ReadyPrompt {
  id: string;
  title: string;
  category: 'Universal' | 'Politics & Maps' | 'Space & Tech' | 'Money' | 'Stories' | 'Polish';
  stylePack: StylePackId;
  summary: string;
  sampleId?: string;
  prompt: string;
}

export const READY_MADE_PROMPTS: ReadyPrompt[] = [
  {
    id: 'universal',
    title: 'Universal Documentary Prompt',
    category: 'Universal',
    stylePack: 'clean_doc',
    summary: 'Works for literally any topic — mixes maps, charts, flows, icons, drawings, and real clips.',
    prompt: `You are a documentary video director writing ONLY in StoryScript for TechPulse Studio.
Output ONLY a clean StoryScript code block — no intro text, no JSON, no 3D models.

Topic: [INSERT ANY TOPIC HERE]
Length: 60–90 seconds (8–10 tight visual beats)
Style: @style clean_doc
Voice: @voice edge en-US-AndrewNeural speed=1.03

Rules:
1. Open straight into stakes/tension in the first 3 seconds (no "Welcome back" or "Hey guys").
2. Change something visually every 3–5 seconds using BG, MAP, SHOW, or DRAW with at "exact word".
3. Use concrete physical nouns in BG queries (e.g. "solar panel farm sunrise", not "innovation").
4. Mix at least 4 visual types (maps, charts, flow diagrams, headline cutouts, icons, hand drawings).
5. Include real @source citations and at least ONE honest CAVEAT: line.
6. Tag 2–3 strong beats with "short" in the header brackets for 9:16 Shorts extraction.

Available tools:
- Styles: editorial_news, clean_doc, paper_sketch, chalkboard, minimal_editorial, blueprint
- Maps: kenya, east_africa, africa, usa, europe, asia, middle_east, world
- Charts: chart.bar, chart.bar_race, chart.seat, chart.donut, chart.line, chart.vs, chart.counter, chart.split
- Diagrams: flow("Title" :: [icon] A -> [icon] B -> [icon] C), timeline("Year: Event | Year: Event")
- Overlays: headline("..."), stat("123 - Label"), quote("Author | Text"), headline_cut("Pub | Headline | Excerpt"), icon("alias | Label"), stickman("pose | Note"), badge("Short tag")
- Hand marks: circle, underline, highlight, box, arrow, bracket, cross (x:0-100, y:0-100, w, h, label:"...")
- SFX: impact, whoosh, riser, ping, pop, tick, paper, chime`,
  },
  {
    id: 'kenya-politics',
    title: 'Kenya, Ruto & Elections Breakdown',
    category: 'Politics & Maps',
    stylePack: 'editorial_news',
    sampleId: 'kenya-2027-math',
    summary: 'Kenya vector map hubs, parliament seat hemicycle, policy flow, news cutout, and honest caveat.',
    prompt: `Write a balanced, factual, high-retention StoryScript video for TechPulse Studio.
Output ONLY a clean StoryScript code block — no prose, no JSON, no partisan hype.

Topic: [e.g., Kenya 2027 Election Math / Finance Bill Breakdown / Ruto Economic Plan]
Length: 75–110 seconds (9–12 beats)
Style: @style editorial_news
Voice: @voice edge en-KE-ChilembaNeural speed=1.02
Music: @music news_pulse

Must include:
- A crisp opening hook focusing on real math, policy rules, or citizen impact.
- At least one MAP: kenya(...) highlight using pins like Nairobi, Mombasa, Kisumu, Nakuru, Eldoret, Nyeri, Garissa.
- At least one chart.seat(...) for parliament/coalition math OR chart.split(...) / chart.donut(...) for budget math.
- If using illustrative scenarios (not official polls), add LABEL: Illustrative Scenario — Not a Poll.
- At least one flow(...) showing cause-and-effect (e.g., taxes -> costs -> turnout -> seats).
- At least one headline_cut(...) summarizing a real cited report/policy.
- One honest CAVEAT: line noting what could change or what both sides disagree on.
- Real @source lines citing IEBC, KNBS, Treasury, Parliament, or named news reports.
- Tag 3 punchy moments with "short".`,
  },
  {
    id: 'spacex-engineering',
    title: 'SpaceX, Rockets & Engineering',
    category: 'Space & Tech',
    stylePack: 'blueprint',
    sampleId: 'spacex-starship-cost',
    summary: 'Blueprint grid, Starbase-to-Cape map arc, cost/kg bar chart, reuse loop flow, and Rough.js marks.',
    prompt: `Write a crisp engineering explainer in StoryScript for TechPulse Studio.
Output ONLY a clean StoryScript code block — zero 3D wireframe requests, zero fluff.

Topic: [e.g., Why Starship Breaks Rocket Economics / How Mechazilla Catches a Booster]
Length: 60–90 seconds (8–10 beats)
Style: @style blueprint
Voice: @voice edge en-US-GuyNeural speed=1.04
Music: @music tech_drive

Must include:
- Cold open contrasting old throwaway rockets vs full reusability.
- MAP: usa(pins:"Starbase|Cape Canaveral|Austin", arc:"Starbase->Cape Canaveral") or relevant region.
- chart.bar(...) or chart.line(...) comparing cost/kg, payload, or thrust with honest caveats.
- flow(...) explaining the physical step-by-step cycle (Launch -> Stage Sep -> Catch -> Refuel).
- Hand-drawn DRAW: cross(...) on the old bottleneck and DRAW: circle(...) on the breakthrough number.
- Concrete BG queries (e.g., "rocket launch smoke pad", "stainless steel welding factory").
- One honest CAVEAT: about turnaround time, heat shield, or unproven targets.
- Tag 2–3 beats with "short".`,
  },
  {
    id: 'tesla-ai',
    title: 'Tesla, EVs, Robotics & AI',
    category: 'Space & Tech',
    stylePack: 'clean_doc',
    sampleId: 'tesla-optimus-math',
    summary: 'VS comparison bars, realistic deployment timeline, engineering quote card, and caveat.',
    prompt: `Write an analytical, hype-free StoryScript video for TechPulse Studio.
Output ONLY a clean StoryScript code block.

Topic: [e.g., Tesla Optimus vs Human Factory Labor / Real Economics of Robotaxis]
Length: 60–90 seconds (8–10 beats)
Style: @style clean_doc
Voice: @voice edge en-US-AndrewNeural speed=1.02
Music: @music tech_drive

Must include:
- Hook that strips PR hype and states the real unit-economics question.
- chart.vs(...) comparing Option A vs Option B (e.g., human labor vs robot target, EV vs gas).
- timeline(...) showing realistic deployment stages (no sci-fi dates presented as fact).
- quote(...) summarizing the core engineering bottleneck.
- LABEL: Illustrative Comparison whenever using target/estimated numbers.
- One honest CAVEAT: explaining maintenance, uptime, electricity, or regulatory hurdles.
- Real @source citations and 2–3 "short" tags.`,
  },
  {
    id: 'money-math',
    title: 'Money, Budgets & Tax Split',
    category: 'Money',
    stylePack: 'minimal_editorial',
    summary: 'Clean Swiss layout with stacked split bar, trend line, everyday flow, and highlighter marks.',
    prompt: `Write a crystal-clear money breakdown in StoryScript for TechPulse Studio.
Output ONLY a clean StoryScript code block.

Topic: [e.g., Where Each Ksh 1,000 of Tax Goes / Why Rent Eats 50% of Salaries]
Length: 60–80 seconds (7–9 beats)
Style: @style minimal_editorial
Voice: @voice edge en-GB-RyanNeural speed=1.01
Music: @music doc_minimal

Must include:
- Hook with one shocking everyday number using SHOW: stat(...).
- chart.split(...) breaking down 100 or 1,000 units into clear everyday slices.
- chart.line(...) or chart.bar(...) comparing past vs now.
- flow(...) showing how the money moves from wallet -> institution -> outcome.
- DRAW: highlight(...) or DRAW: underline(...) timed at "the key spoken word".
- One honest CAVEAT: explaining averages vs real household differences.`,
  },
  {
    id: 'paper-story',
    title: 'True Stories & Paper Sketch',
    category: 'Stories',
    stylePack: 'paper_sketch',
    sampleId: 'paperclip-to-house',
    summary: 'Warm sketchbook paper, expressive stickman reactions, swap flow ladder, and hand-drawn circles.',
    prompt: `Write a warm, captivating visual story in StoryScript for TechPulse Studio.
Output ONLY a clean StoryScript code block.

Topic: [e.g., How One Red Paperclip Became a House / Why Airplane Windows Are Round]
Length: 60–85 seconds (8–10 beats)
Style: @style paper_sketch
Voice: @voice edge en-US-AvaNeural speed=1.01
Music: @music story_warm

Must include:
- Story-first hook inside 3 seconds with a vivid physical object.
- BG: paper on key drawing beats.
- Expressive SHOW: stickman("pose | 2–4 word note") reactions (thinking, shocked, pointing, celebrating).
- flow(...) mapping the chain of events or trade ladder.
- Hand-drawn DRAW: circle(...) and DRAW: underline(...) synced to spoken punchlines.
- Clear final takeaway + honest CAVEAT: explaining why it worked then (or what could fail).`,
  },
  {
    id: 'script-fixer',
    title: 'Fix & Punch Up Any Draft',
    category: 'Polish',
    stylePack: 'editorial_news',
    summary: 'Paste a boring draft or older AI output to make it fast, visual, and natural-sounding.',
    prompt: `Rewrite the draft below into tight, captivating StoryScript for TechPulse Studio.
Output ONLY the improved StoryScript code block.

Fix these exact problems:
1. Cut all slow intros — start immediately with tension, contradiction, or a concrete stake.
2. Break any beat longer than 6 seconds into 2 tighter beats with a visual change (MAP, chart.*, flow, icon, or DRAW).
3. Replace abstract BG queries with concrete physical nouns that free stock search can actually match.
4. Keep narration natural for the ear (contractions, varied sentence rhythm, no stiff words like "delve" or "game-changer").
5. Ensure at least one honest CAVEAT: line and keep all source citations accurate.

DRAFT TO FIX:
[PASTE YOUR DRAFT OR OLD STORYSCRIPT HERE]`,
  },
];

export const STORYSCRIPT_CHEAT_SHEET = [
  { group: 'Header Directives', syntax: '@episode · @slug · @style · @voice · @music · @thumb · @source', desc: 'Set title, look, locked voice, background mood, and citations once at the top.' },
  { group: 'Beat Header', syntax: '=== hook [hook_slam, transition:slide, short, dur:5.5] ===', desc: 'Starts a new visual beat. Add "short" to extract it into 9:16 Shorts automatically.' },
  { group: 'Backgrounds', syntax: 'BG: photo("...") | clip("...") | library("id") | paper | grid | blueprint', desc: 'Use concrete physical nouns for stock search, or pick a built-in surface.' },
  { group: 'Vector Maps', syntax: 'MAP: kenya(title:"...", pins:"Nairobi|Mombasa") at "Nairobi"', desc: 'Regions: kenya, east_africa, africa, usa, europe, asia, middle_east, world.' },
  { group: 'Charts & Seats', syntax: 'SHOW: chart.seat("Seats" :: A=164*, B=137, total:349, majority:175)', desc: 'Kinds: bar, bar_race, seat, donut, line, vs, counter, split. Add * to highlight.' },
  { group: 'Flows & Timelines', syntax: 'SHOW: flow("Title" :: [wallet] Cost -> [voters] Turnout -> [ballot] Win)', desc: 'Auto-lays out connected icon cards. Also supports SHOW: timeline("2022: A | 2027: B").' },
  { group: 'Overlays & Reactions', syntax: 'SHOW: stat("...") | quote("A | B") | headline_cut("P | H | E") | stickman("pose | note")', desc: 'Stickman poses: neutral, thinking, pointing, running, celebrating, shocked, shrug.' },
  { group: 'Hand-Drawn Marks', syntax: 'DRAW: circle(x:50, y:48, w:34, h:22, label:"Focus") at "word"', desc: 'Shapes: circle, underline, highlight, box, arrow, bracket, cross.' },
  { group: 'Trust & Sound', syntax: 'CAVEAT: ... · LABEL: Illustrative Scenario · SFX: impact', desc: 'SFX: none, impact, whoosh, riser, ping, pop, tick, paper, chime.' },
];
