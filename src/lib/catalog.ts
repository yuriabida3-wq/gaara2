import type { AnnotationShape, ChartKind, MapRegionPreset, MusicMood, SfxCue } from '../types/episode.ts';

export interface CatalogIcon {
  id: string; // Iconify name e.g. 'tabler:rocket'
  alias: string; // short StoryScript alias e.g. 'rocket'
  label: string;
  category: IconCategory;
  tags: string[];
}

export type IconCategory =
  | 'kenya_politics'
  | 'space_ev'
  | 'money_econ'
  | 'tech_ai'
  | 'news_media'
  | 'energy_sci'
  | 'people_story';

export const ICON_CATEGORY_LABELS: Record<IconCategory, string> = {
  kenya_politics: 'Kenya, Elections & Law',
  space_ev: 'SpaceX, Tesla & Transport',
  money_econ: 'Money & Economics',
  tech_ai: 'Tech & AI',
  news_media: 'News & Evidence',
  energy_sci: 'Energy & Science',
  people_story: 'People & Storytelling',
};

export const ICON_CATALOG: CatalogIcon[] = [
  // Kenya, Politics & Elections
  { id: 'twemoji:flag-kenya', alias: 'kenya_flag', label: 'Kenya Flag', category: 'kenya_politics', tags: ['kenya', 'ruto', 'nairobi', 'africa', 'country'] },
  { id: 'tabler:building-bank', alias: 'parliament', label: 'Parliament / State House', category: 'kenya_politics', tags: ['government', 'election', 'ruto', 'senate', 'bank'] },
  { id: 'tabler:checkbox', alias: 'ballot', label: 'Ballot / Vote', category: 'kenya_politics', tags: ['vote', 'election', 'iebc', 'poll', 'choice'] },
  { id: 'tabler:scale', alias: 'scale', label: 'Justice / Court', category: 'kenya_politics', tags: ['law', 'court', 'constitution', 'balance', 'fairness'] },
  { id: 'tabler:gavel', alias: 'gavel', label: 'Bill / Ruling', category: 'kenya_politics', tags: ['law', 'bill', 'finance', 'court', 'verdict'] },
  { id: 'tabler:users-group', alias: 'voters', label: 'Voters / Crowd', category: 'kenya_politics', tags: ['people', 'crowd', 'protest', 'voters', 'youth', 'genz'] },
  { id: 'tabler:flag', alias: 'coalition', label: 'Coalition / Party', category: 'kenya_politics', tags: ['party', 'flag', 'rally', 'campaign'] },
  { id: 'tabler:map-pin', alias: 'pin', label: 'Location / County', category: 'kenya_politics', tags: ['county', 'city', 'map', 'nairobi', 'mombasa'] },
  { id: 'tabler:shield-check', alias: 'shield', label: 'Oversight / Security', category: 'kenya_politics', tags: ['security', 'verified', 'trust', 'police'] },
  { id: 'tabler:speakerphone', alias: 'rally', label: 'Campaign / Protest', category: 'kenya_politics', tags: ['speech', 'campaign', 'rally', 'announcement'] },
  { id: 'tabler:world', alias: 'world', label: 'Global / Diplomacy', category: 'kenya_politics', tags: ['africa', 'global', 'imf', 'un', 'world'] },
  { id: 'twemoji:flag-united-states', alias: 'us_flag', label: 'US Flag', category: 'kenya_politics', tags: ['usa', 'america', 'election', 'texas'] },

  // SpaceX, Tesla & Transport
  { id: 'tabler:rocket', alias: 'rocket', label: 'Rocket / Starship', category: 'space_ev', tags: ['spacex', 'starship', 'launch', 'mars', 'nasa'] },
  { id: 'tabler:satellite', alias: 'satellite', label: 'Satellite / Starlink', category: 'space_ev', tags: ['starlink', 'orbit', 'space', 'internet'] },
  { id: 'tabler:planet', alias: 'mars', label: 'Planet / Mars', category: 'space_ev', tags: ['mars', 'moon', 'orbit', 'space'] },
  { id: 'tabler:car', alias: 'ev_car', label: 'Electric Vehicle', category: 'space_ev', tags: ['tesla', 'ev', 'car', 'auto', 'cybertruck'] },
  { id: 'tabler:battery-charging', alias: 'battery', label: 'Battery / Pack', category: 'space_ev', tags: ['battery', 'tesla', 'charge', 'kwh', 'range'] },
  { id: 'tabler:charging-pile', alias: 'supercharger', label: 'Charger Station', category: 'space_ev', tags: ['charging', 'tesla', 'grid', 'plug'] },
  { id: 'tabler:building-factory-2', alias: 'factory', label: 'Gigafactory', category: 'space_ev', tags: ['factory', 'manufacturing', 'production', 'tesla'] },
  { id: 'tabler:robot', alias: 'robot', label: 'Humanoid / Optimus', category: 'space_ev', tags: ['robot', 'optimus', 'automation', 'ai'] },
  { id: 'tabler:flame', alias: 'engine', label: 'Engine / Thrust', category: 'space_ev', tags: ['raptor', 'fire', 'thrust', 'booster'] },
  { id: 'tabler:plane', alias: 'flight', label: 'Aviation / Transit', category: 'space_ev', tags: ['airport', 'travel', 'cargo', 'delivery'] },
  { id: 'tabler:road', alias: 'road', label: 'Autopilot / Road', category: 'space_ev', tags: ['fsd', 'highway', 'infrastructure', 'route'] },
  { id: 'tabler:compass', alias: 'navigation', label: 'Trajectory / Route', category: 'space_ev', tags: ['orbit', 'route', 'target', 'direction'] },

  // Money & Economics
  { id: 'tabler:coin', alias: 'coin', label: 'Money / Currency', category: 'money_econ', tags: ['money', 'cash', 'cost', 'dollar', 'shilling'] },
  { id: 'tabler:cash-banknote', alias: 'cash', label: 'Cash / Budget', category: 'money_econ', tags: ['budget', 'debt', 'spending', 'billions'] },
  { id: 'tabler:receipt-tax', alias: 'tax', label: 'Tax / Bill', category: 'money_econ', tags: ['tax', 'finance', 'invoice', 'cost', 'fee'] },
  { id: 'tabler:trending-up', alias: 'chart_up', label: 'Growth / Surge', category: 'money_econ', tags: ['growth', 'profit', 'up', 'inflation', 'rally'] },
  { id: 'tabler:trending-down', alias: 'chart_down', label: 'Drop / Crash', category: 'money_econ', tags: ['drop', 'loss', 'down', 'decline', 'cut'] },
  { id: 'tabler:chart-pie', alias: 'split', label: 'Share / Allocation', category: 'money_econ', tags: ['pie', 'share', 'percent', 'budget'] },
  { id: 'tabler:wallet', alias: 'wallet', label: 'Consumer Cost', category: 'money_econ', tags: ['household', 'salary', 'wage', 'saving'] },
  { id: 'tabler:credit-card', alias: 'debt', label: 'Debt / Loan', category: 'money_econ', tags: ['loan', 'imf', 'debt', 'bond', 'credit'] },
  { id: 'tabler:home', alias: 'house', label: 'House / Property', category: 'money_econ', tags: ['house', 'rent', 'paperclip', 'real estate'] },
  { id: 'tabler:paperclip', alias: 'paperclip', label: 'Paperclip / Swap', category: 'money_econ', tags: ['trade', 'swap', 'story', 'paperclip'] },
  { id: 'tabler:briefcase', alias: 'jobs', label: 'Jobs / Labor', category: 'money_econ', tags: ['work', 'wage', 'unemployment', 'business'] },
  { id: 'tabler:percentage', alias: 'percent', label: 'Rate / Percentage', category: 'money_econ', tags: ['rate', 'interest', 'percent', 'turnout'] },

  // Tech & AI
  { id: 'tabler:brain', alias: 'brain', label: 'AI / Reasoning', category: 'tech_ai', tags: ['ai', 'brain', 'model', 'intelligence'] },
  { id: 'tabler:cpu', alias: 'chip', label: 'Chip / GPU', category: 'tech_ai', tags: ['gpu', 'nvidia', 'chip', 'hardware', 'compute'] },
  { id: 'tabler:server', alias: 'datacenter', label: 'Server / Data Center', category: 'tech_ai', tags: ['cloud', 'server', 'data', 'compute'] },
  { id: 'tabler:code', alias: 'code', label: 'Software / Code', category: 'tech_ai', tags: ['code', 'app', 'dev', 'software'] },
  { id: 'tabler:device-mobile', alias: 'phone', label: 'Phone / M-Pesa', category: 'tech_ai', tags: ['mobile', 'mpesa', 'app', 'social'] },
  { id: 'tabler:wifi', alias: 'internet', label: 'Connectivity / Signal', category: 'tech_ai', tags: ['wifi', 'network', 'starlink', '5g'] },
  { id: 'tabler:lock', alias: 'lock', label: 'Security / Lock', category: 'tech_ai', tags: ['privacy', 'lock', 'encryption', 'safe'] },
  { id: 'tabler:sparkles', alias: 'spark', label: 'Breakthrough', category: 'tech_ai', tags: ['new', 'ai', 'innovation', 'magic'] },

  // News & Evidence
  { id: 'tabler:news', alias: 'news', label: 'Headline / Press', category: 'news_media', tags: ['news', 'article', 'paper', 'report'] },
  { id: 'tabler:file-text', alias: 'document', label: 'Report / Bill PDF', category: 'news_media', tags: ['doc', 'evidence', 'filing', 'bill'] },
  { id: 'tabler:quote', alias: 'quote', label: 'Quote / Statement', category: 'news_media', tags: ['quote', 'said', 'tweet', 'interview'] },
  { id: 'tabler:microphone', alias: 'mic', label: 'Speech / Podcast', category: 'news_media', tags: ['voice', 'interview', 'press', 'audio'] },
  { id: 'tabler:search', alias: 'search', label: 'Investigation', category: 'news_media', tags: ['find', 'audit', 'research', 'check'] },
  { id: 'tabler:alert-triangle', alias: 'warning', label: 'Warning / Catch', category: 'news_media', tags: ['risk', 'catch', 'danger', 'caveat'] },
  { id: 'tabler:circle-check', alias: 'check', label: 'Confirmed / Win', category: 'news_media', tags: ['yes', 'pass', 'confirmed', 'true'] },
  { id: 'tabler:circle-x', alias: 'cross', label: 'Failed / Myth', category: 'news_media', tags: ['no', 'fail', 'false', 'reject'] },

  // Energy & Science
  { id: 'tabler:bolt', alias: 'bolt', label: 'Power / Electricity', category: 'energy_sci', tags: ['energy', 'power', 'grid', 'kwh', 'volt'] },
  { id: 'tabler:sun', alias: 'solar', label: 'Solar Energy', category: 'energy_sci', tags: ['solar', 'clean', 'sun', 'climate'] },
  { id: 'tabler:wind', alias: 'wind', label: 'Wind / Geothermal', category: 'energy_sci', tags: ['renewable', 'turbine', 'grid', 'kenya'] },
  { id: 'tabler:droplet', alias: 'water', label: 'Water / Fuel', category: 'energy_sci', tags: ['fuel', 'oil', 'methane', 'water', 'rain'] },
  { id: 'tabler:flask', alias: 'science', label: 'Lab / Research', category: 'energy_sci', tags: ['test', 'lab', 'chemistry', 'study'] },
  { id: 'tabler:atom', alias: 'nuclear', label: 'Nuclear / Physics', category: 'energy_sci', tags: ['physics', 'atom', 'nuclear', 'fusion'] },

  // People & Storytelling
  { id: 'tabler:bulb', alias: 'lightbulb', label: 'Idea / Insight', category: 'people_story', tags: ['idea', 'insight', 'why', 'secret'] },
  { id: 'tabler:clock', alias: 'clock', label: 'Time / Deadline', category: 'people_story', tags: ['time', 'deadline', '2027', 'years', 'speed'] },
  { id: 'tabler:target', alias: 'target', label: 'Goal / Target', category: 'people_story', tags: ['goal', 'aim', 'plan', 'target'] },
  { id: 'tabler:trophy', alias: 'trophy', label: 'Winner / Record', category: 'people_story', tags: ['win', 'best', 'record', 'first'] },
  { id: 'tabler:heart-handshake', alias: 'deal', label: 'Deal / Pact', category: 'people_story', tags: ['deal', 'agreement', 'alliance', 'swap'] },
  { id: 'tabler:arrow-right', alias: 'arrow', label: 'Next / Leads To', category: 'people_story', tags: ['then', 'next', 'cause', 'effect'] },
  { id: 'tabler:eye', alias: 'eye', label: 'Watch / Attention', category: 'people_story', tags: ['look', 'focus', 'notice', 'reveal'] },
  { id: 'tabler:ball-football', alias: 'soccer', label: 'Sports / Football', category: 'people_story', tags: ['sport', 'goal', 'football', 'match'] },
];

export function resolveIconId(name?: string): string {
  if (!name || name === 'none' || name === 'auto') return 'tabler:bulb';
  const clean = name.trim();
  if (clean.includes(':')) return clean;
  const hit = ICON_CATALOG.find((ic) => ic.alias === clean || ic.label.toLowerCase() === clean.toLowerCase());
  return hit ? hit.id : `tabler:${clean.replace(/_/g, '-')}`;
}

export interface MapPresetInfo {
  id: MapRegionPreset;
  label: string;
  desc: string;
  defaultCountries: string[];
  center: [number, number]; // [lon, lat]
  scale: number;
  suggestedPins: Array<{ name: string; lat: number; lon: number; label: string }>;
}

export const MAP_PRESETS: Record<MapRegionPreset, MapPresetInfo> = {
  kenya: {
    id: 'kenya',
    label: 'Kenya',
    desc: 'Close-up of Kenya with major counties & cities',
    defaultCountries: ['Kenya'],
    center: [37.9, 0.25],
    scale: 2150,
    suggestedPins: [
      { name: 'Nairobi', lat: -1.2864, lon: 36.8172, label: 'Nairobi' },
      { name: 'Mombasa', lat: -4.0435, lon: 39.6682, label: 'Mombasa' },
      { name: 'Kisumu', lat: -0.0917, lon: 34.768, label: 'Kisumu' },
      { name: 'Nakuru', lat: -0.3031, lon: 36.08, label: 'Nakuru' },
      { name: 'Eldoret', lat: 0.5143, lon: 35.2698, label: 'Eldoret' },
      { name: 'Garissa', lat: -0.4532, lon: 39.6461, label: 'Garissa' },
      { name: 'Nyeri', lat: -0.4167, lon: 36.95, label: 'Nyeri' },
    ],
  },
  east_africa: {
    id: 'east_africa',
    label: 'East Africa',
    desc: 'Kenya, Tanzania, Uganda, Ethiopia, Rwanda & Somalia',
    defaultCountries: ['Kenya', 'Tanzania', 'Uganda', 'Ethiopia', 'Rwanda'],
    center: [37.5, 2.0],
    scale: 880,
    suggestedPins: [
      { name: 'Nairobi', lat: -1.2864, lon: 36.8172, label: 'Nairobi' },
      { name: 'Kampala', lat: 0.3476, lon: 32.5825, label: 'Kampala' },
      { name: 'Dar es Salaam', lat: -6.7924, lon: 39.2083, label: 'Dar es Salaam' },
      { name: 'Addis Ababa', lat: 9.03, lon: 38.74, label: 'Addis Ababa' },
      { name: 'Kigali', lat: -1.9441, lon: 30.0619, label: 'Kigali' },
    ],
  },
  africa: {
    id: 'africa',
    label: 'Africa',
    desc: 'Full African continent for macro & trade stories',
    defaultCountries: ['Kenya', 'Nigeria', 'South Africa', 'Egypt', 'Ethiopia'],
    center: [18.0, 2.0],
    scale: 390,
    suggestedPins: [
      { name: 'Nairobi', lat: -1.2864, lon: 36.8172, label: 'Nairobi' },
      { name: 'Lagos', lat: 6.5244, lon: 3.3792, label: 'Lagos' },
      { name: 'Cairo', lat: 30.0444, lon: 31.2357, label: 'Cairo' },
      { name: 'Johannesburg', lat: -26.2041, lon: 28.0473, label: 'Johannesburg' },
    ],
  },
  usa: {
    id: 'usa',
    label: 'United States',
    desc: 'Continental US for SpaceX, Tesla, tech & election maps',
    defaultCountries: ['United States of America'],
    center: [-96.5, 38.5],
    scale: 660,
    suggestedPins: [
      { name: 'Starbase', lat: 25.9972, lon: -97.156, label: 'Starbase, TX' },
      { name: 'Austin', lat: 30.2672, lon: -97.7431, label: 'Austin HQ' },
      { name: 'Cape Canaveral', lat: 28.3922, lon: -80.6077, label: 'Cape Canaveral' },
      { name: 'Silicon Valley', lat: 37.3875, lon: -122.0575, label: 'Silicon Valley' },
      { name: 'Washington DC', lat: 38.9072, lon: -77.0369, label: 'Washington DC' },
      { name: 'New York', lat: 40.7128, lon: -74.006, label: 'New York' },
    ],
  },
  europe: {
    id: 'europe',
    label: 'Europe',
    desc: 'European continent for policy, EV & global affairs',
    defaultCountries: ['Germany', 'France', 'United Kingdom'],
    center: [12.0, 52.0],
    scale: 680,
    suggestedPins: [
      { name: 'Berlin', lat: 52.52, lon: 13.405, label: 'Berlin' },
      { name: 'London', lat: 51.5072, lon: -0.1276, label: 'London' },
      { name: 'Paris', lat: 48.8566, lon: 2.3522, label: 'Paris' },
      { name: 'Brussels', lat: 50.8503, lon: 4.3517, label: 'Brussels' },
    ],
  },
  asia: {
    id: 'asia',
    label: 'Asia',
    desc: 'Manufacturing, chips, China, India & Pacific routes',
    defaultCountries: ['China', 'India', 'Japan'],
    center: [98.0, 28.0],
    scale: 380,
    suggestedPins: [
      { name: 'Shanghai', lat: 31.2304, lon: 121.4737, label: 'Shanghai' },
      { name: 'Tokyo', lat: 35.6762, lon: 139.6503, label: 'Tokyo' },
      { name: 'Taipei', lat: 25.033, lon: 121.5654, label: 'Taipei' },
      { name: 'New Delhi', lat: 28.6139, lon: 77.209, label: 'New Delhi' },
    ],
  },
  middle_east: {
    id: 'middle_east',
    label: 'Middle East',
    desc: 'Energy corridors, trade routes & geopolitics',
    defaultCountries: ['Saudi Arabia', 'United Arab Emirates', 'Egypt'],
    center: [45.0, 25.0],
    scale: 780,
    suggestedPins: [
      { name: 'Dubai', lat: 25.2048, lon: 55.2708, label: 'Dubai' },
      { name: 'Riyadh', lat: 24.7136, lon: 46.6753, label: 'Riyadh' },
      { name: 'Cairo', lat: 30.0444, lon: 31.2357, label: 'Cairo' },
    ],
  },
  world: {
    id: 'world',
    label: 'World',
    desc: 'Global Natural Earth map with highlight countries & arcs',
    defaultCountries: ['Kenya', 'United States of America'],
    center: [12.0, 14.0],
    scale: 165,
    suggestedPins: [
      { name: 'Nairobi', lat: -1.2864, lon: 36.8172, label: 'Nairobi' },
      { name: 'Starbase', lat: 25.9972, lon: -97.156, label: 'Starbase' },
      { name: 'London', lat: 51.5072, lon: -0.1276, label: 'London' },
      { name: 'Shanghai', lat: 31.2304, lon: 121.4737, label: 'Shanghai' },
    ],
  },
};

export const KNOWN_CITIES: Record<string, { lat: number; lon: number; label: string }> = {
  nairobi: { lat: -1.2864, lon: 36.8172, label: 'Nairobi' },
  mombasa: { lat: -4.0435, lon: 39.6682, label: 'Mombasa' },
  kisumu: { lat: -0.0917, lon: 34.768, label: 'Kisumu' },
  nakuru: { lat: -0.3031, lon: 36.08, label: 'Nakuru' },
  eldoret: { lat: 0.5143, lon: 35.2698, label: 'Eldoret' },
  nyeri: { lat: -0.4167, lon: 36.95, label: 'Nyeri' },
  garissa: { lat: -0.4532, lon: 39.6461, label: 'Garissa' },
  kampala: { lat: 0.3476, lon: 32.5825, label: 'Kampala' },
  'dar es salaam': { lat: -6.7924, lon: 39.2083, label: 'Dar es Salaam' },
  kigali: { lat: -1.9441, lon: 30.0619, label: 'Kigali' },
  'addis ababa': { lat: 9.03, lon: 38.74, label: 'Addis Ababa' },
  starbase: { lat: 25.9972, lon: -97.156, label: 'Starbase, TX' },
  'boca chica': { lat: 25.9972, lon: -97.156, label: 'Boca Chica' },
  austin: { lat: 30.2672, lon: -97.7431, label: 'Austin, TX' },
  'cape canaveral': { lat: 28.3922, lon: -80.6077, label: 'Cape Canaveral' },
  'washington dc': { lat: 38.9072, lon: -77.0369, label: 'Washington DC' },
  'new york': { lat: 40.7128, lon: -74.006, label: 'New York' },
  'silicon valley': { lat: 37.3875, lon: -122.0575, label: 'Silicon Valley' },
  london: { lat: 51.5072, lon: -0.1276, label: 'London' },
  berlin: { lat: 52.52, lon: 13.405, label: 'Berlin' },
  paris: { lat: 48.8566, lon: 2.3522, label: 'Paris' },
  shanghai: { lat: 31.2304, lon: 121.4737, label: 'Shanghai' },
  tokyo: { lat: 35.6762, lon: 139.6503, label: 'Tokyo' },
  taipei: { lat: 25.033, lon: 121.5654, label: 'Taipei' },
  dubai: { lat: 25.2048, lon: 55.2708, label: 'Dubai' },
  riyadh: { lat: 24.7136, lon: 46.6753, label: 'Riyadh' },
  jeddah: { lat: 21.4858, lon: 39.1925, label: 'Jeddah' },
  khartoum: { lat: 15.5007, lon: 32.5599, label: 'Khartoum' },
  kabul: { lat: 34.5553, lon: 69.2075, label: 'Kabul' },
  jalalabad: { lat: 34.4341, lon: 70.4477, label: 'Jalalabad' },
  peshawar: { lat: 34.0151, lon: 71.5249, label: 'Peshawar' },
  islamabad: { lat: 33.6844, lon: 73.0479, label: 'Islamabad' },
  abbottabad: { lat: 34.1688, lon: 73.2215, label: 'Abbottabad' },
  mars: { lat: 0, lon: 0, label: 'Mars' },
};

export const CHART_TEMPLATES: Array<{
  kind: ChartKind;
  label: string;
  desc: string;
  bestFor: string;
}> = [
  { kind: 'bar', label: 'Ranked Bars', desc: 'Clean horizontal bars with animated fill', bestFor: 'Cost comparisons, budgets, rankings' },
  { kind: 'bar_race', label: 'Bar Race', desc: 'Dynamic spotlight bar comparison with deltas', bestFor: 'Votes, market share, growth leaders' },
  { kind: 'seat', label: 'Seat Hemicycle', desc: 'Parliament/election arc with majority line', bestFor: 'Kenya Parliament, coalitions, Senate' },
  { kind: 'donut', label: 'Share Donut', desc: 'Proportional ring with center headline metric', bestFor: 'Budget splits, voter share, percentages' },
  { kind: 'line', label: 'Trend Line', desc: 'Animated SVG path showing trajectory over time', bestFor: 'Cost drops, inflation, revenue, turnout' },
  { kind: 'vs', label: 'VS Split Bars', desc: 'Side-by-side head-to-head contender cards', bestFor: 'Starship vs SLS, Optimus vs Labor' },
  { kind: 'counter', label: 'Animated Counter', desc: 'Large rolling number with delta label', bestFor: 'Shock hooks, total debt, payload cost' },
  { kind: 'split', label: 'Money Split Strip', desc: 'Stacked allocation bar with callout legend', bestFor: 'Where each $100 or Ksh 1,000 goes' },
];

export const ANNOTATION_STAMPS: Array<{
  shape: AnnotationShape;
  label: string;
  desc: string;
}> = [
  { shape: 'circle', label: 'Hand Circle', desc: 'Draw attention to a number or region' },
  { shape: 'underline', label: 'Marker Underline', desc: 'Emphasize a key claim or headline word' },
  { shape: 'highlight', label: 'Highlighter Sweep', desc: 'Semi-transparent marker behind key text' },
  { shape: 'box', label: 'Callout Box', desc: 'Sketchy frame around an insight or caveat' },
  { shape: 'arrow', label: 'Pointer Arrow', desc: 'Connect cause to effect or point at a pin' },
  { shape: 'bracket', label: 'Bracket', desc: 'Group related items or compare spans' },
  { shape: 'cross', label: 'Cross-Out', desc: 'Reject hype, myths, or old assumptions' },
];

export const SFX_OPTIONS: Array<{ id: SfxCue; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'impact', label: 'Deep Impact' },
  { id: 'whoosh', label: 'Soft Whoosh' },
  { id: 'riser', label: 'Tension Riser' },
  { id: 'ping', label: 'Clean Ping' },
  { id: 'pop', label: 'Callout Pop' },
  { id: 'tick', label: 'Counter Tick' },
  { id: 'paper', label: 'Paper Flip' },
  { id: 'chime', label: 'Verdict Chime' },
];

export const MUSIC_MOODS: Array<{ id: MusicMood; label: string; desc: string }> = [
  { id: 'none', label: 'No Music', desc: 'Dry voice & subtle SFX only' },
  { id: 'news_pulse', label: 'News Pulse', desc: 'Subtle rhythmic bed for politics & current events' },
  { id: 'doc_minimal', label: 'Doc Minimal', desc: 'Ambient piano/synth bed for explainers' },
  { id: 'tension', label: 'Investigative', desc: 'Low pulse for high-stakes revelations' },
  { id: 'tech_drive', label: 'Tech Drive', desc: 'Forward motion for SpaceX, Tesla & AI' },
  { id: 'story_warm', label: 'Warm Story', desc: 'Gentle acoustic/pluck for narrative pieces' },
  { id: 'hopeful', label: 'Hopeful Rise', desc: 'Uplifting resolution for future outlooks' },
];
