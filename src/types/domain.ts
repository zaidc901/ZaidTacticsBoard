export type BoardFormat = 'portrait' | 'landscape';
export type ExportRegion = 'full' | 'top' | 'bottom' | 'left' | 'right';
export type Tool = 'select' | 'pass' | 'dashed-line' | 'long-pass' | 'run' | 'zone' | 'circle-zone' | 'text' | 'goal-big' | 'goal-small' | 'cone-small' | 'cone-big' | 'mannequin' | 'mannequin-three' | 'freehand';
export type ThemeName = 'portfolio-light' | 'broadcast' | 'minimal' | 'dark' | 'whiteboard' | 'matchday' | 'editorial' | 'neon' | 'classic';
export type BallDesign = 'classic' | 'jabulani' | 'brazuca' | 'telstar18' | 'al-rihla' | 'trionda26' | 'premier-league' | 'laliga';
export type FillPattern = 'diagonal' | 'hazard' | 'question' | 'sad-face' | 'none' | 'vertical' | 'horizontal';
export type DockPosition = 'bottom' | 'right' | 'hidden';
export type DockTab = 'page' | 'style' | 'squad' | 'presets' | 'edit' | 'scenes' | 'export';

export interface ToolStyle {
  color: string;
  fill: string;
  stripeColor: string;
  strokeWidth: number;
  opacity: number;
  dashed: boolean;
  fillPattern: FillPattern;
}

/** Stats a user pasted in for a board player (Squad → Stats). Live PL stats come from the Stats Analysis snapshot instead. */
export interface BoardPlayerStats {
  season?: string;
  age?: number;
  nationality?: string;
  apps?: number;
  starts?: number;
  minutes?: number;
  goals?: number;
  assists?: number;
  xg?: number;
  xa?: number;
  cleanSheets?: number;
  saves?: number;
  yellowCards?: number;
  redCards?: number;
  rating?: number;
}

export interface Player {
  id: string;
  teamId: string;
  fullName: string;
  displayName: string;
  number: number;
  position: string;
  x: number;
  y: number;
  color: string;
  secondaryColor: string;
  outline: string;
  opacity: number;
  size?: number;
  nameBackground?: string;
  labelPosition: 'bottom' | 'top' | 'left' | 'right';
  markerStyle: 'circle' | 'number' | 'shirt' | 'initials';
  flag?: string;
  showNumber?: boolean;
  starter: boolean;
  locked: boolean;
  hidden: boolean;
  zIndex: number;
  notes?: string;
  /** Lineup role from the preset starting XI, e.g. "RW" or "CDM". */
  role?: string;
  stats?: BoardPlayerStats;
  /** PitchAPI player id when the player came from a real match lineup. Used for exact stats matching. */
  statsId?: string;
}

/** Where a team loaded from a real match came from, so stats can be loaded for the right club and season. */
export interface TeamMatchSource {
  provider: 'pl-snapshot' | 'pitchapi';
  /** PitchAPI team id. */
  teamId: string;
  teamName: string;
  season: string;
  leagueId?: string;
  leagueName?: string;
  matchId: string;
  matchLabel: string;
  mode: 'starting' | 'average';
}

export type KitVariant = 'home' | 'away';

export interface KitColors {
  primaryColor: string;
  secondaryColor: string;
  goalkeeperColor: string;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  goalkeeperColor: string;
  badge?: string;
  showBadge?: boolean;
  showNumbers?: boolean;
  showNames?: boolean;
  preset?: string;
  kitVariant?: KitVariant;
  homeKit?: KitColors;
  awayKit?: KitColors;
  formation: string;
  squad: Player[];
  matchSource?: TeamMatchSource;
}

export interface Ball {
  x: number;
  y: number;
  size: number;
  design: BallDesign;
  locked: boolean;
  attachedPlayerId?: string;
}

export interface Drawing {
  id: string;
  type: 'arrow' | 'pass-link' | 'long-pass' | 'curve' | 'zone' | 'circle-zone' | 'polygon-zone' | 'line' | 'circle' | 'rect' | 'text' | 'goal-big' | 'goal-small' | 'cone-small' | 'cone-big' | 'mannequin' | 'mannequin-three' | 'freehand';
  points: number[];
  text?: string;
  color: string;
  fill?: string;
  stripeColor?: string;
  strokeWidth: number;
  opacity: number;
  dashed: boolean;
  locked: boolean;
  hidden: boolean;
  zIndex: number;
  linkedPlayerIds?: string[];
  followPlayers?: boolean;
  fillPattern?: FillPattern;
  rotation?: 0 | 90 | 180 | 270;
}

export interface PlaybackDrawing extends Drawing {
  transitionFromFillPattern?: FillPattern;
  fillPatternTransition?: number;
  transitionVisibility?: number;
}

export interface Scene {
  id: string;
  name: string;
  duration: number;
  transition: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
  playerPositions: Record<string, { x: number; y: number }>;
  ball: Ball;
  drawings: Drawing[];
  camera: { x: number; y: number; zoom: number };
}

export interface BoardSettings {
  format: BoardFormat;
  width: number;
  height: number;
  customWidth: number;
  customHeight: number;
  grassColor: string;
  lineColor: string;
  lineThickness: number;
  stripeIntensity: number;
  backgroundColor: string;
  border: boolean;
  pitchScaleX: number;
  pitchScaleY: number;
  grid: 'none' | 'thirds' | 'five-lanes' | 'fifteen' | 'custom';
  crop: 'full' | 'custom';
  flipDirection: boolean;
  pepZones: boolean;
  linkedAreasFollowPlayers: boolean;
  selectionColor: string;
  /** Player info card on marker hover. Optional for older saved projects. */
  hoverCards?: boolean;
  /** Passing links loaded from a match. Optional for older saved projects; shown unless false. */
  passLinks?: boolean;
  theme: ThemeName;
  accentColor: string;
}

export interface Project {
  id: string;
  name: string;
  teams: Team[];
  ball: Ball;
  drawings: Drawing[];
  scenes: Scene[];
  settings: BoardSettings;
  updatedAt: string;
}

export interface PlaybackFrame {
  playerPositions: Record<string, { x: number; y: number }>;
  ball: Ball;
  drawings: PlaybackDrawing[];
}
