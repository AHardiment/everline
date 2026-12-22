/*
 * Shared data types for Everline.
 *
 * The built-in archive, uploaded CSV/GEDCOM trees, IndexedDB storage and the
 * editor all use these shapes. Keep this file as the single description of the
 * data model.
 */

export type ThemeId = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type AccentId = 'gold' | 'rose' | 'violet' | 'sage';
export type MotionId = 'system' | 'full' | 'reduced';

export interface Settings {
  theme: ThemeId;
  accent: AccentId;
  motion: MotionId;
}

export interface SelectOption<T extends string> {
  id: T;
  name: string;
  note?: string;
  colour?: string;
}

export interface Branch {
  id: string;
  name: string;
  colour: string;
  count?: number;
  aliases?: string[];
}

export interface Place {
  id: string;
  name: string;
  label: string;
  lat: number;
  lon: number;
  approximate?: boolean;
  births?: number;
  deaths?: number;
  total?: number;
}

/** A parent link from s (parent) to t (child). */
export interface Edge {
  s: number;
  t: number;
  kind: string;
}

export interface Story {
  id: string;
  personId?: number | null;
  job: string;
  text: string;
  url?: string;
  mentions?: number[];
}

export interface GedFact {
  label: string;
  value: string;
  date: string;
  place: string;
}

export interface GedSource {
  title: string;
  author: string;
  publication: string;
  page: string;
  text: string;
}

/** Extra details kept from an imported GEDCOM record. */
export interface GedRecord {
  given?: string;
  surname?: string;
  prefix?: string;
  suffix?: string;
  nickname?: string;
  marriedName?: string;
  sex?: string;
  facts?: GedFact[];
  notes?: string[];
  sources?: GedSource[];
}

export interface Marriage {
  personId: number;
  relation: string;
  date: string;
  place: string;
}

export interface Person {
  id: number;
  /** Display name. */
  n: string;
  /** Birth surname. */
  bs: string;
  by: number;
  dy: number;
  bd: string;
  dd: string;
  rel: string;
  living: boolean;
  group: string;
  direct: boolean;
  /** Father id, or null. */
  f: number | null;
  /** Mother id, or null. */
  mo: number | null;
  side: string | null;
  branch: string;
  bp: string;
  dp: string;
  bplace: string | null;
  dplace: string | null;
  /** Position in the 3D constellation: [x, y, z]. */
  pos: [number, number, number] | null;
  ged?: GedRecord | null;
  marriages?: Marriage[];
  /** Set by personStoryMeta(): the person plus its first story. */
  story?: Story;
}

export interface Meta {
  title: string;
  source?: string;
  generatedAt?: string;
  note?: string;
  yearMin: number;
  yearMax: number;
  totalPeople: number;
  connectedPeople: number;
  parentLinks: number;
  widerArchive: number;
  direct?: number;
  living?: number;
  stories: number;
  groups?: string[];
  branches?: Branch[];
  groupCounts?: Record<string, number>;
  spanEnd?: number;
  earliestBirth?: number;
  latestBirth?: number;
  latestDeath?: number;
  mappedPlaces?: number;
  sourcePlaceRecords?: number;
  birthPlaces?: number;
  deathPlaces?: number;
  peopleWithBirthCoords?: number;
  peopleWithDeathCoords?: number;
  peopleWithBothCoords?: number;
  peopleWithSamePlace?: number;
  datedBirthYears?: number;
  datedDeathYears?: number;
  peopleWithRecordedParent?: number;
  imported?: boolean;
  importedAt?: number;
  updatedAt?: number;
  [key: string]: unknown;
}

/** World map outlines loaded from land.json (a GeoJSON FeatureCollection). */
export type Land = any;

export interface Dataset {
  meta: Meta;
  branches: Branch[];
  groups: string[];
  people: Person[];
  places: Place[];
  edges: Edge[];
  stories: Story[];
  land?: Land;
}

export interface TreeMeta {
  id: string;
  name: string;
  builtin: boolean;
  createdAt: number | null;
  updatedAt: number | null;
  sourceFiles: string[];
  peopleCount: number;
  linkedCount: number;
  storiesCount: number;
  yearMin: number;
  yearMax: number;
}

export interface ActiveTree {
  meta: TreeMeta;
  data: Dataset;
}

/** The small active-tree summary passed from main.tsx to App. */
export interface ActiveTreeRef {
  id: string;
  name: string;
  builtin: boolean;
}

export interface Era {
  id: string;
  label: string;
  range: string;
  name: string;
  start: number;
  end: number;
  anchor: number;
}

/** A parent, child or sibling link with the kind of relation. */
export interface RelativeLink {
  person: Person;
  kind: 'father' | 'mother' | 'child' | 'sibling';
}

/** Everything relativesOf() returns for one person. */
export interface RelativesResult {
  parents: RelativeLink[];
  children: RelativeLink[];
  siblings: RelativeLink[];
  /** Depth of each ancestor (person id -> generations away). */
  ancestors: Map<number, number>;
  /** Depth of each descendant (person id -> generations away). */
  descendants: Map<number, number>;
  /** The selected person and every relative, for fading the rest of the sky. */
  focusIds: Set<number>;
  edges?: Edge[];
  highlightEdges: Edge[];
}

/** Any latitude/longitude point, such as a Place or a route end. */
export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface SearchFilters {
  query?: string;
  branch?: string;
  group?: string;
  status?: string;
  direct?: string;
  year?: string;
  yearScope?: string;
  era?: string;
}
