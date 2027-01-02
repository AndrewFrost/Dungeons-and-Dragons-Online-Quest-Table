/** Canonical shared TypeScript contracts for DDO Quest Table. */

export interface QuestNode {
  id: string;
  type: string;
  label?: string;
  detail?: string;
  cell?: number;
  u?: number;
  v?: number;
  z?: number;
  order?: number;
  interact_Sec?: number;
  combat_Sec?: number;
  requires?: string[];
  unlocks?: string[];
  edge_Block?: [number, number];
  edge_Blocks?: Array<[number, number]>;
  ends_Quest?: boolean;
  end_Chest?: boolean;
  recall_On_Complete?: boolean;
  maze_Solver?: string;
  door_Kind?: string;
  maze_Valve_Gate?: boolean;
  [key: string]: unknown;
}

export interface QuestTeleportLink {
  id: string;
  from_Cell: number;
  to_Cell: number;
  from_U?: number;
  from_V?: number;
  to_U?: number;
  to_V?: number;
  label?: string;
  short_Tag?: string;
  cost_Sec?: number;
  one_Way?: boolean;
  [key: string]: unknown;
}

export interface QuestEdgeModifier {
  id: string;
  tag: string;
  trigger_Node_Id?: string;
  current_Tier_Before?: number;
  current_Tier_After?: number;
  cells: number[];
  flow_Chains?: number[][];
  [key: string]: unknown;
}

export interface QuestVariantOption {
  id: string;
  label: string;
  note?: string;
  extra_Travel_Sec?: number;
  include_Nodes?: string[];
  skip_Nodes?: string[];
}

export interface QuestVariantSelector {
  id: string;
  label: string;
  default: string;
  options: QuestVariantOption[];
}

export interface QuestGraph {
  name?: string;
  nodes: QuestNode[];
  teleport_Links?: QuestTeleportLink[];
  edge_Modifiers?: QuestEdgeModifier[];
  variant_Selectors?: QuestVariantSelector[];
  recall_On_Complete?: boolean;
  archetype?: string;
  [key: string]: unknown;
}

export type NavMeshPoly = [number, number, number, number, number, number, number?, number?];
export type NavMeshEdge = number[];
export type NavMeshLink = [number, number, number, number, number, number, number, number, number, number];

export interface NavMesh {
  v: number;
  cs: number;
  ox: number;
  oy: number;
  z0: number;
  pockets: number[][];
  doors: string[];
  polys: NavMeshPoly[];
  edges: NavMeshEdge[];
  links: NavMeshLink[];
}

export interface QuestGeometry {
  image: string;
  width: number;
  height: number;
  scale: number;
  z_Min: number;
  z_Max: number;
  cells: Array<[number, number, number, number, number, number, number[], number?]>;
  navMesh?: NavMesh;
  [key: string]: unknown;
}

export interface StealthLegInfo {
  step_Num: number;
  active: boolean;
  viable: boolean;
  recommended: boolean;
  has_Swim: boolean;
  stealth_Sec: number;
  combat_Sec: number;
  zerg_Sec: number;
  saved_Sec: number;
  eff_DC: number;
  detect_Pct: number;
  has_TS: boolean;
  has_All_See: boolean;
  nearby_Cnt: number;
  backstab_Safe: boolean;
  note: string;
}

export interface StealthSummary {
  enabled: boolean;
  preview_Only: boolean;
  suppressed_Reason: string;
  stealth_Legs: number;
  total_Saved_Sec: number;
  skill?: number;
  speed_Mode?: string;
  party_Mode?: string;
  leg_Map?: Map<number, StealthLegInfo>;
}

export interface RouteStep {
  node?: QuestNode;
  cell?: number;
  path_Cells?: number[];
  leg_Cells?: number[];
  travel_Sec?: number;
  interact_Sec?: number;
  combat_Sec?: number;
  stealth_Info?: StealthLegInfo;
  [key: string]: unknown;
}

export interface RouteSolutionSummary {
  total_Sec: number;
  travel_Sec?: number;
  interact_Sec?: number;
  combat_Sec?: number;
  recall_On_Complete?: boolean;
  [key: string]: unknown;
}

export interface RouteSolution {
  steps: RouteStep[];
  summary?: RouteSolutionSummary;
  total_Sec?: number;
  maze_Solution?: CrucibleMazeSolution | null;
  stealth_Summary?: StealthSummary | null;
  [key: string]: unknown;
}

export interface ItemWeaponProfile {
  wt?: string;
  dice?: string;
  wMod?: number;
  cMin?: number;
  cMult?: number;
  mat?: string;
  flags?: string[];
  sent?: number;
}

export interface ItemArmorProfile {
  aType?: string;
  ac: number;
  mdb: number;
  acp?: number;
  asf: number;
}

export interface ItemProfile {
  name?: string;
  legacy?: boolean;
  pool?: string;
  pack?: string;
  raid?: boolean;
  ml?: number;
  slot?: string;
  bind?: string;
  eff?: string[];
  st?: Array<[string, string, number]>;
  augs?: string[];
  sets?: string[];
  w?: ItemWeaponProfile;
  a?: ItemArmorProfile;
  [key: string]: unknown;
}

export interface SetBonusTier {
  p: number;
  d: string;
  s: Array<[string, string, number]>;
}

export interface SetBonusRecord {
  name: string;
  tiers: SetBonusTier[];
}

export interface CannithCurve {
  b: number;
  m: number;
  dat: number;
  v: Array<number | null>;
}

export interface CannithBaseline {
  power_By_ML: Array<number | null>;
  curves: Record<string, CannithCurve>;
}

export type CrucibleCrestType = "bat" | "snake" | "scorpion";
export type CrucibleCrestSpot = "se" | "north" | "west";
export type CruciblePartyMode = "auto" | "solo_hireling" | "solo_no_hireling" | "organized_group";
export type CrucibleGlitchMode = "through_wall" | "clean";

export interface CrucibleCrestPermutation {
  id: string;
  label: string;
  se: CrucibleCrestType;
  north: CrucibleCrestType;
  west: CrucibleCrestType;
}

export interface CrucibleMazeOptions {
  party_Size?: number;
  party_Mode?: CruciblePartyMode;
  glitch_Mode?: CrucibleGlitchMode;
  strategy?: string;
  move_Speed_Mps?: number;
  interact_Sec?: number;
  use_Fast_Door_Escape?: boolean;
}

export interface CrucibleMazeStep {
  actor: "player" | "hireling" | "group_a" | "group_b";
  kind: "move" | "valve" | "pickup" | "socket" | "wall_socket" | "horn" | "exit" | "hireling_cmd" | "note";
  cell: number;
  sec: number;
  text: string;
}

export type CrucibleValveId = "K" | "I" | "H";

export interface CrucibleValveState {
  K: 0 | 1;
  I: 0 | 1;
  H: 0 | 1;
}

export interface CruciblePivotDoor {
  id: string;
  door_Node_Id: string;
  valve: CrucibleValveId;
  pivot: [number, number];
  tip0: [number, number];
  tip1: [number, number];
  zMin: number;
  zMax: number;
}

export interface CrucibleBlockedSegment {
  id: string;
  valve: CrucibleValveId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  zMin: number;
  zMax: number;
}

export interface CrucibleMazeWaypoint {
  node_Id: string;
  step_Id?: string;
  cell: number;
  label: string;
  detail: string;
  interact_Sec: number;
  valve_State?: CrucibleValveState;
}

export interface CrucibleMazeSolution {
  config_Id: string;
  config_Label: string;
  permutation: CrucibleCrestPermutation | null;
  party_Mode_Resolved: Exclude<CruciblePartyMode, "auto">;
  glitch_Mode: CrucibleGlitchMode;
  recommend_Hireling: boolean;
  hireling_Tip: string;
  wall_Socket_Used: boolean;
  valves_Turned: Array<"I" | "H" | "K" | "J">;
  crests_Collected: CrucibleCrestType[];
  sockets_Filled: CrucibleCrestType[];
  horn_Claimed: boolean;
  exit_Cell: number;
  exit_Valve_State?: CrucibleValveState;
  steps: string[];
  step_Details: CrucibleMazeStep[];
  route_Waypoints?: CrucibleMazeWaypoint[];
  decision_Branches: string[];
  travel_Sec: number;
  interact_Sec: number;
  total_Sec: number;
  clean_Total_Sec: number;
  saved_Vs_Clean_Sec: number;
  adaptive_Min_Sec?: number;
  adaptive_Max_Sec?: number;
  party_Callout: string;
  summary_Text: string;
}

declare global {
  var DDO_CANNITH_BASELINE: CannithBaseline | undefined;
  var DDO_SET_BONUSES: Record<string, SetBonusRecord> | undefined;
  var DAT_ITEM_PROFILES: Record<string, ItemProfile> | undefined;
  var DAT_LEGACY_ITEM_PROFILES: Record<string, ItemProfile> | undefined;
  var CRUCIBLE_MAZE_PIVOT_DOORS: CruciblePivotDoor[] | undefined;
  var get_Crucible_Maze_Blocked_Segments:
    | ((valveState?: CrucibleValveState) => CrucibleBlockedSegment[])
    | undefined;
  var solve_Crucible_Maze_State_Space:
    | ((configId?: string, opts?: CrucibleMazeOptions) => CrucibleMazeSolution)
    | undefined;
  var build_Crucible_Maze_Party_Callout:
    | ((sol: CrucibleMazeSolution) => string)
    | undefined;
}
