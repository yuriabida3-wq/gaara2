export interface StorySample {
  id: string;
  label: string;
  category: string;
  styleLabel: string;
  summary: string;
  script: string;
}

export const STORY_SAMPLES: StorySample[] = [
  {
    id: 'kenya-2027-math',
    label: 'Kenya 2027 Election Math',
    category: 'Politics & Maps',
    styleLabel: 'Editorial Newsroom',
    summary: 'Kenya vector map, turnout hubs, illustrative seat hemicycle, flow diagram & caveat.',
    script: `@episode Kenya 2027: The 5-Hub Election Math
@slug kenya-2027-math
@topic Kenya Elections & Turnout
@style editorial_news
@voice edge en-KE-ChilembaNeural speed=1.02
@music news_pulse
@thumb 50% + 1 MATH
@loop Which swing region decides the runoff margin?
@pov Turnout intensity in five urban and rift corridors outweighs rally crowd sizes.
@comment Which issue decides 2027 for voters first — jobs, taxes, or cost of living?
@source s1 | Constitution & Election Threshold | Reference Overview | https://www.iebc.or.ke | 2026-01-10
@source s2 | Urban Population Shifts | Kenya Census Context | https://www.knbs.or.ke | 2025-11-20

=== hook [hook_slam, transition:cut, short, dur:5.8] ===
CHAPTER: Cold Open
SOURCE: s1
VOICE: sharp, measured documentary anchor
SFX: impact
SAY: Forget rally videos for sixty seconds. Winning Kenya's presidency comes down to clearing fifty percent plus one, plus at least twenty-four counties.
BG: grid
HEADLINE: 50% + 1 Rule
SUBLINE: And 25% across at least 24 counties
SHOW: stat("50%+1 - Constitutional Threshold") at "fifty"
DRAW: circle(x:50, y:50, w:36, h:24, label:"Key rule") at "twenty-four"

=== kenya_hubs [evidence_pan, transition:slide, dur:6.8] ===
CHAPTER: Where Votes Move
SOURCE: s2
SFX: whoosh
LABEL: Map Focus
SAY: Look closely at Nairobi, Mombasa, Kisumu, Nakuru, and Eldoret. Even a four-point turnout swing across these hubs shifts hundreds of thousands of ballots.
MAP: kenya(title:"5 High-Impact Vote Hubs", highlight:"Kenya", pins:"Nairobi|Mombasa|Kisumu|Nakuru|Eldoret") at "Nairobi"
SHOW: badge("Turnout Swing Zones") at "four-point"

=== seat_math [bench_race, transition:fade, short, dur:6.4] ===
CHAPTER: Parliament Balance
SOURCE: s1
SFX: tick
LABEL: Illustrative Scenario — Not a Poll
SAY: In parliament, narrow coalitions flip fast. Just twenty swing seats decide whether bills pass smoothly or stall in committee for months.
SHOW: chart.seat("Illustrative Seat Split" :: Coalition A=164*, Coalition B=137, Independents=48, total:349, majority:175) at "twenty"
CAVEAT: Illustrative math only — real outcomes depend on alliances, registration, and actual voter turnout.

=== momentum_flow [terminal_demo, transition:slide, dur:6.2] ===
CHAPTER: The Chain Reaction
SOURCE: s2
SFX: pop
SAY: Every election cycle runs on the same chain: cost of living sets the mood, youth turnout drives registration, and alliances reshape county margins.
SHOW: flow("How Swings Happen" :: [wallet] Cost of Living -> [voters] Youth Turnout -> [ballot] Swing Counties -> [parliament] Majority) at "chain"
SHOW: icon("kenya_flag | 2027 Cycle") at "alliances"

=== news_receipt [headline_zoom, transition:fade, dur:5.6] ===
CHAPTER: The Honest Catch
SOURCE: s1
SFX: paper
SAY: Here is the catch most commentary skips: past coalitions never stay frozen. New alignments between now and voting day rewrite every map.
SHOW: headline_cut("Civic Brief | Alliances Shift Before Ballot Day | Historical turnouts show registration drives and late coalition pacts regularly outperform early polling.") at "catch"
CAVEAT: Watch voter registration totals first — rallies measure enthusiasm, not turnout.`,
  },
  {
    id: 'spacex-starship-cost',
    label: 'SpaceX Starship Cost Revolution',
    category: 'Space & Engineering',
    styleLabel: 'Engineering Blueprint',
    summary: 'US Starbase map with arc, cost-per-kg bar chart, reuse flow & blueprint grid.',
    script: `@episode Why Starship Breaks Rocket Economics
@slug spacex-starship-cost
@topic SpaceX & Launch Economics
@style blueprint
@voice edge en-US-GuyNeural speed=1.04
@music tech_drive
@thumb $100 PER KG?
@loop Can rapid reuse actually beat fuel and refurbishment costs?
@pov Catching the booster changes launch from manufacturing a plane per flight to flying one.
@comment Will orbital refueling unlock Moon missions faster than SLS?
@source s1 | SpaceX Starship Overview | SpaceX | https://www.spacex.com/vehicles/starship/ | 2026-01-12

=== hook [hook_slam, transition:zoom, short, dur:5.4] ===
CHAPTER: The Cost Shock
SOURCE: s1
VOICE: crisp energetic analyst
SFX: impact
SAY: Traditional rockets throw away a skyscraper into the ocean on every single launch. Starship was designed to catch both halves and fly again.
BG: blueprint
HEADLINE: Stop Throwing Rockets Away
SUBLINE: Full reusability changes the price floor
SHOW: icon("rocket | Full Reuse") at "Starship"
DRAW: cross(x:50, y:50, w:26, h:18, label:"Old model") at "ocean"

=== starbase_map [evidence_pan, transition:slide, dur:6.2] ===
CHAPTER: Launch Corridors
SOURCE: s1
SFX: whoosh
SAY: From Starbase on the Texas coast to Cape Canaveral in Florida, SpaceX is building two launch ecosystems designed for airline-style turnaround.
MAP: usa(title:"US Starship Corridors", highlight:"United States of America", pins:"Starbase|Cape Canaveral|Austin", arc:"Starbase->Cape Canaveral") at "Starbase"

=== cost_chart [bench_race, transition:fade, short, dur:6.5] ===
CHAPTER: Dollars Per Kilogram
SOURCE: s1
SFX: tick
LABEL: Industry Estimates & Targets
SAY: Historical space shuttle launches ran above fifty thousand dollars per kilogram. Falcon 9 pushed it near three thousand. Starship targets a radical order-of-magnitude drop.
SHOW: chart.bar("Estimated Cost / kg to Orbit" :: Space Shuttle=54500, Falcon 9=2700, Starship Target=200*) at "fifty"
CAVEAT: Starship target costs assume high flight cadence and fast heat-shield turnaround, neither fully proven yet.

=== reuse_flow [terminal_demo, transition:slide, dur:6.0] ===
CHAPTER: The Turnaround Loop
SOURCE: s1
SFX: pop
SAY: The real magic is the cycle time: launch, separate, catch the booster on the tower, refuel methane and oxygen, and roll straight back onto the pad.
SHOW: flow("Rapid Reuse Cycle" :: [rocket] Launch -> [engine] Stage Sep -> [target] Tower Catch -> [water] Refuel) at "cycle"`,
  },
  {
    id: 'tesla-optimus-math',
    label: 'Tesla Optimus Factory Math',
    category: 'Business & AI',
    styleLabel: 'Clean Documentary',
    summary: 'VS comparison bars, timeline milestones, animated counter & clear caveat.',
    script: `@episode Optimus vs Human Factory Labor
@slug tesla-optimus-math
@topic Tesla Robotics & Economics
@style clean_doc
@voice edge en-US-AndrewNeural speed=1.02
@music tech_drive
@thumb $25K VS $65K
@loop When does a robot pay back its battery, software, and maintenance bill?
@pov Hardware cost is easy to hype; 99.9 percent uptime on messy tasks is the real hurdle.
@comment Would you trust a humanoid robot inside a home before 2030?
@source s1 | Tesla Automation Reports | Public Filings | https://ir.tesla.com | 2026-01-08

=== hook [hook_slam, transition:cut, short, dur:5.5] ===
CHAPTER: The Payback Question
SOURCE: s1
SFX: impact
SAY: Ignore the demo videos for a minute. A factory robot only wins if its hourly cost beats a trained human without breaking down every shift.
BG: grid
HEADLINE: Demo vs Real Factory Uptime
SUBLINE: The hourly math behind humanoid robotics
SHOW: stat("$25k - Target Unit Price") at "factory"

=== vs_costs [vs_battle, transition:slide, short, dur:6.6] ===
CHAPTER: Annual Economics
SOURCE: s1
SFX: whoosh
LABEL: Illustrative Comparison
SAY: Compare rough annual outlays: a full-time factory role costs roughly sixty-five thousand dollars loaded, while a mass-produced robot targets under thirty thousand upfront.
SHOW: chart.vs("Cost Structure (Illustrative)" :: Human Worker=65000, Robot Target=25000*) at "sixty-five"
CAVEAT: Robot pricing excludes maintenance technicians, spare actuators, electricity, and software licensing.

=== timeline [timeline_node, transition:fade, dur:6.2] ===
CHAPTER: Realistic Rollout
SOURCE: s1
SFX: ping
SAY: Real adoption happens in boring steps: repetitive bin sorting first, controlled warehouse paths next, and unpredictable home tasks much later.
SHOW: timeline("Deployment Ladder" :: "2025: Battery & Bin Sorting | 2026: Factory Logistics | 2028+: Multi-Site Tasks | 2030+: Home Utility") at "boring"

=== verdict_quote [tweet_card, transition:fade, dur:5.2] ===
CHAPTER: The Bottom Line
SOURCE: s1
SFX: chime
SAY: The bottleneck is never the aluminum arm. It is reliable perception when something unexpected drops on the floor.
SHOW: quote("Engineering Rule | Prototypes are easy. Unsupervised 99.9% reliability across ten thousand hours is the entire business.") at "bottleneck"`,
  },
  {
    id: 'paperclip-to-house',
    label: 'One Red Paperclip to a House',
    category: 'Storytelling & Sketch',
    styleLabel: 'Paper Sketchbook',
    summary: 'Warm cream paper, hand-drawn Rough.js callouts, value-swap flow & stickman reactions.',
    script: `@episode How One Paperclip Traded Up to a House
@slug paperclip-to-house-hybrid
@topic Viral Stories & Economics
@style paper_sketch
@voice edge en-US-AvaNeural speed=1.01
@music story_warm
@thumb 14 TRADES
@loop How did a tiny piece of metal turn into real estate in one year?
@pov Nobody traded for value alone — they traded for attention and a fun story.
@comment What is the smartest trade you ever pulled off?
@source s1 | One Red Paperclip Trade Log | Historical Story | https://en.wikipedia.org/wiki/One_red_paperclip | 2025-10-01

=== hook [hook_slam, transition:wipe, short, dur:5.2] ===
CHAPTER: One Paperclip
SOURCE: s1
SFX: paper
SAY: In 2005, Kyle MacDonald started with one red paperclip worth less than a cent — and traded it fourteen times into a two-story house.
BG: paper
HEADLINE: 1 Red Paperclip → 1 House
SUBLINE: Fourteen swaps in twelve months
SHOW: icon("paperclip | Worth < $0.01") at "paperclip"
DRAW: circle(x:50, y:50, w:34, h:22, label:"14 swaps") at "fourteen"

=== swap_flow [terminal_demo, transition:slide, dur:6.5] ===
CHAPTER: The Trade Chain
SOURCE: s1
SFX: pop
SAY: Paperclip became a fish pen. Fish pen became a doorknob. Doorknob became a camp stove, a van, a recording contract, and finally a movie role.
SHOW: flow("Value Ladder" :: [paperclip] Paperclip -> [lightbulb] Fish Pen -> [deal] Van & Contract -> [house] House) at "became"

=== secret [big_stat, transition:fade, short, dur:6.0] ===
CHAPTER: The Hidden Math
SOURCE: s1
SFX: chime
SAY: Here is the real lesson: every trader was not losing money on a bad swap. They were buying a memorable story worth way more than the object.
SHOW: stickman("thinking | Story = Value") at "lesson"
SHOW: stat("14 - Total Trades") at "story"
DRAW: underline(x:50, y:62, w:46, h:5) at "memorable"
CAVEAT: This worked because viral internet attention amplified every step — repeating it quietly is far harder.`,
  },
];
