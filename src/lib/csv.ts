import builtinData from '../data/archive.json';
import type { Branch, Dataset, Edge, GedRecord, Marriage, Meta, Person, Place, Story, TreeMeta } from './types';

/*
 * CSV import, matching and merge for family trees.
 *
 * No relationship is guessed. A parent link is made only when a father/mother
 * cell matches one other row, by id first and then by full name.
 */

export const MAX_ROWS = 20000;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

export interface CsvTable {
  headers: string[];
  rows: string[][];
  delimiter: string;
}

/** One spouse link read from a GEDCOM FAM record. */
export interface SpouseRef {
  ref: string;
  relation: string;
  date: string;
  place: string;
}

/** One cleaned row from a CSV or GEDCOM file, before it becomes a person. */
export interface ParsedPersonRecord {
  _row: number;
  _sid: string;
  _explicitId: boolean;
  n: string;
  bs: string;
  by: number;
  dy: number;
  bd: string;
  dd: string;
  rel: string;
  living: boolean;
  livingProvided: boolean;
  group: string;
  direct: boolean;
  directProvided: boolean;
  sideRaw: string;
  bp: string;
  dp: string;
  bLat: number | null;
  bLon: number | null;
  dLat: number | null;
  dLon: number | null;
  fatherRefs: string[];
  motherRefs: string[];
  spouseRefs?: SpouseRef[];
  ged?: GedRecord | null;
}

export interface ParsedColumns {
  hasParentColumns: boolean;
  hasPlaces: boolean;
  hasYears: boolean;
  hasLivingColumn: boolean;
}

export interface ParsedStats {
  fileRows: number;
  people: number;
  blankRows: number;
  duplicatesIgnored: number;
  families?: number;
  marriages?: number;
}

export interface ParsedPeople {
  records: ParsedPersonRecord[];
  columns: ParsedColumns;
  warnings: string[];
  stats: ParsedStats;
}

export interface MergeOptions {
  name?: string;
  fileName?: string;
  withLayout?: boolean;
}

export interface ImportEvaluationStats {
  matched: number;
  added: number;
  updated: number;
  existingCount: number;
  totalRecords: number;
  unresolvedRefs?: number;
  warnings: string[];
}

export interface MergeStats extends ImportEvaluationStats {
  unresolvedRefs: number;
  identical: boolean;
  allRowsExist: boolean;
  warnings: string[];
}

export interface MergeResult {
  dataset: Dataset;
  stats: MergeStats;
}

/** A stored tree with its loaded dataset, used when checking an upload. */
export interface TreeWithData {
  meta: TreeMeta;
  data: Dataset;
}

export interface ImportCandidate {
  meta: {
    id: string;
    name: string;
    builtin: boolean;
    updatedAt: number | null;
    peopleCount: number;
  };
  stats: {
    matched: number;
    added: number;
    updated: number;
    existingCount: number;
    totalRecords: number;
    unresolvedRefs: number;
    warnings: string[];
  };
}

export type ImportEvaluation =
  | { kind: 'identical' | 'existing' | 'match'; candidate: ImportCandidate }
  | { kind: 'new' };

export interface PersonMarriageInput {
  personId?: number | string | null;
  relation?: string;
  date?: string;
  place?: string;
}

export interface PersonGedFactInput {
  label?: string;
  value?: string;
  date?: string;
  place?: string;
}

export interface PersonGedSourceInput {
  title?: string;
  author?: string;
  publication?: string;
  page?: string;
  text?: string;
}

export interface PersonGedInput {
  given?: string;
  prefix?: string;
  suffix?: string;
  nickname?: string;
  marriedName?: string;
  sex?: string;
  facts?: PersonGedFactInput[];
  notes?: string[];
  sources?: PersonGedSourceInput[];
}

/** Manual edits submitted by the record editor. */
export interface PersonPatch {
  n?: string;
  bs?: string;
  rel?: string;
  group?: string;
  branch?: string;
  living?: boolean | string;
  direct?: boolean | string;
  by?: number | string | null;
  dy?: number | string | null;
  bd?: string;
  dd?: string;
  bp?: string;
  dp?: string;
  bLat?: number | string | null;
  bLon?: number | string | null;
  dLat?: number | string | null;
  dLon?: number | string | null;
  f?: number | string | null;
  mo?: number | string | null;
  marriages?: PersonMarriageInput[];
  ged?: PersonGedInput | null;
}

interface WorkingBranch {
  id: string;
  name: string;
  colour: string;
  count: number;
  aliases?: string[];
}

interface BranchBook {
  list: WorkingBranch[];
}

interface GazetteerEntry {
  lat: number;
  lon: number;
  approximate: boolean;
  name: string;
}

interface WorkingPlace {
  id: string;
  name: string;
  label: string;
  lat: number;
  lon: number;
  approximate: boolean;
  births: number;
  deaths: number;
}

interface PlaceContext {
  places: Map<string, WorkingPlace>;
  byCoord: Map<string, string>;
  byName: Map<string, string>;
  nextNum: number;
}

interface LayoutPoint {
  x: number;
  y: number;
  z: number;
  ax: number;
}

interface ComputeMetaInput {
  existing?: Dataset | null;
  name?: string;
  sourceFiles?: string[];
  people: Person[];
  places: Place[];
  edges: Edge[];
  branches: WorkingBranch[];
  groups: string[];
  stories: Story[];
  adjacency: Set<number>[];
}

const ARCHIVE_BRANCH = { id: 'archive', name: 'Wider archive', colour: '#8E93B8' };
const BUILTIN_SIDE_IDS = new Set(['a', 'b', 'c', 'd']);
const BUILTIN_BRANCHES = [
  { id: 'a', name: 'Ashdown', colour: '#E8B56A', aliases: ['a', 'ashdown', 'ashdown line'] },
  { id: 'b', name: 'Briarwood', colour: '#E17C5B', aliases: ['b', 'briarwood', 'briarwood line'] },
  { id: 'c', name: 'Calder', colour: '#79A7FF', aliases: ['c', 'calder', 'calder line'] },
  { id: 'd', name: 'Dunmore', colour: '#6FD1BD', aliases: ['d', 'dunmore', 'dunmore line'] },
];
const CUSTOM_COLOURS = ['#D9A6E8', '#8FC9E8', '#E6C77A', '#8FD3A8', '#E89AA6', '#C7B3FF', '#F0B07A', '#7FD6D0', '#C9D18A', '#E3A0C7'];

const CSV_COLUMNS = [
  'id',
  'name',
  'birth_surname',
  'birth_year',
  'death_year',
  'birth_date',
  'death_date',
  'birth_place',
  'death_place',
  'birth_lat',
  'birth_lon',
  'death_lat',
  'death_lon',
  'relation',
  'living',
  'group',
  'direct',
  'side',
  'father',
  'mother',
  'father_id',
  'mother_id',
];

const HEADER_ALIASES = {
  sid: ['id', 'personid', 'recordid', 'ref', 'refid', 'individualid'],
  name: ['name', 'fullname', 'personname', 'displayname', 'individual', 'n'],
  birthsurname: ['birthsurname', 'surname', 'maidenname', 'familyname', 'bs'],
  birthyear: ['birthyear', 'yearofbirth', 'bornyear', 'yob', 'by'],
  deathyear: ['deathyear', 'yearofdeath', 'diedyear', 'yod', 'dy'],
  birthdate: ['birthdate', 'dateofbirth', 'dob', 'born', 'bd'],
  deathdate: ['deathdate', 'dateofdeath', 'dod', 'died', 'dd'],
  birthplace: ['birthplace', 'placeofbirth', 'bornplace', 'birthplacename', 'bp'],
  deathplace: ['deathplace', 'placeofdeath', 'diedplace', 'deathplacename', 'dp'],
  birthlat: ['birthlat', 'birthlatitude', 'bornlat', 'latbirth', 'birthlatitudedeg', 'bdlat'],
  birthlon: ['birthlon', 'birthlng', 'birthlongitude', 'bornlon', 'lonbirth', 'bdlon'],
  deathlat: ['deathlat', 'deathlatitude', 'diedlat', 'latdeath', 'deathlatitudedeg', 'ddlat'],
  deathlon: ['deathlon', 'deathlng', 'deathlongitude', 'diedlon', 'londeath', 'ddlon'],
  relation: ['relation', 'relationship', 'rel', 'relationtoyou', 'role'],
  living: ['living', 'isliving', 'alive', 'livingstatus'],
  group: ['group', 'familygroup', 'groupname'],
  direct: ['direct', 'directline', 'isdirect', 'directancestor', 'directlineflag'],
  side: ['side', 'branch', 'familyline', 'familybranch', 'familyside', 'line'],
  father: ['father', 'fathername', 'fathersname', 'parentfather', 'dad'],
  fatherid: ['fatherid', 'fatherref', 'fatherpersonid'],
  mother: ['mother', 'mothername', 'mothersname', 'parentmother', 'mum'],
  motherid: ['motherid', 'motherref', 'motherpersonid'],
};

const DIGITS = /\d/;
const STREET_WORDS =
  /\b(street|st\.?|road|rd\.?|avenue|ave\.?|lane|drive|dr\.?|close|court|ct\.?|gardens?|place|terrace|boulevard|house|hall|rectory|manor|farm|cemetery|hospital|park|way|walk|row|mews|crescent|square)\b/i;
const ADDRESS_WORDS = /\b(street|road|avenue|lane|drive|close|court|gardens?|terrace|boulevard|mews|crescent)\b/i;
const PRIVATE_PLACE_NOTE = 'Street-level fields are not imported. Place labels are reduced to town, county or country level.';

/* ---------- Text helpers ---------- */

export const normalizeSpace = (value: unknown): string => String(value ?? '').replace(/\s+/g, ' ').trim();
const normName = (value: unknown): string => normalizeSpace(value).toLowerCase();
const round = (n: number, digits = 3): number => Number(n.toFixed(digits));

export function cleanPlace(raw: unknown): string {
  let text = normalizeSpace(raw);
  if (!text) return '';
  const segments = text.split(',').map((s) => normalizeSpace(s)).filter(Boolean);
  // Drop leading building-level or numbered segments. Keep settlement+ segments.
  while (segments.length > 1 && (DIGITS.test(segments[0]) || STREET_WORDS.test(segments[0]))) segments.shift();
  text = segments.join(', ').replace(/^of\s+/i, '');
  if (DIGITS.test(text) || ADDRESS_WORDS.test(text)) return '';
  if (text.length > 90) text = text.slice(0, 90).replace(/\s+\S*$/, '');
  return text;
}

function parseYear(value: unknown): number {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  const match = text.match(/(?:^|\D)(\d{3,4})(?:\D|$)/);
  if (!match) return 0;
  const year = Number(match[1]);
  return Number.isFinite(year) && year >= 900 && year <= 2100 ? year : 0;
}

function parseBool(value: unknown): boolean | null {
  const text = normalizeSpace(value).toLowerCase();
  if (!text) return null;
  if (['1', 'y', 'yes', 'true', 't', 'alive', 'living'].includes(text)) return true;
  if (['0', 'n', 'no', 'false', 'f', 'deceased', 'dead'].includes(text)) return false;
  return null;
}

export function parseCoordinate(value: unknown, limit: number): number | null {
  const text = normalizeSpace(value);
  if (!text) return null;
  const match = text.match(/^([-+]?\d+(?:[.,]\d+)?)\s*°?\s*([NSEW])?$/i);
  if (!match) return null;
  let number = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(number)) return null;
  if (/[SW]/i.test(match[2] || '')) number = -Math.abs(number);
  return Math.abs(number) <= limit ? number : null;
}

function titleish(value: unknown): string {
  const text = normalizeSpace(value);
  if (!text) return '';
  if (text === text.toLowerCase()) return text.replace(/\b\w/g, (c) => c.toUpperCase());
  return text;
}

/* ---------- CSV parser ---------- */

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch in counts) counts[ch] += 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] : ',';
}

export function parseCsvText(text: string): CsvTable {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(field);
      field = '';
      if (row.some((cell) => String(cell).trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some((cell) => String(cell).trim() !== '')) rows.push(row);
  }
  if (!rows.length) throw new Error('The file is empty.');
  const headers = rows[0].map((h) => normalizeSpace(h));
  return { headers, rows: rows.slice(1), delimiter };
}

function normalizeHeader(header: string): string {
  return normalizeSpace(header).toLowerCase().replace(/[^a-z0-9]/g, '');
}

const ALIAS_LOOKUP: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    for (const alias of aliases) map[normalizeHeader(alias)] = key;
  }
  return map;
})();

/* ---------- Read and clean rows ---------- */

export function parsePeopleCsv(text: string): ParsedPeople {
  const table = parseCsvText(text);
  const cols: Record<string, number[]> = {};
  for (const key of Object.keys(HEADER_ALIASES)) cols[key] = [];
  table.headers.forEach((header, index) => {
    const key = ALIAS_LOOKUP[normalizeHeader(header)];
    if (key) cols[key].push(index);
  });
  if (!cols.name.length) {
    throw new Error('No name column was found. Add a column called “name” (or “full name”) and try again.');
  }
  if (table.rows.length > MAX_ROWS) {
    throw new Error(`This file has ${table.rows.length.toLocaleString('en-GB')} rows. The limit is ${MAX_ROWS.toLocaleString('en-GB')} lives per file.`);
  }

  const has = (key: string): boolean => cols[key].length > 0;
  const get = (row: string[], key: string): string => {
    for (const index of cols[key]) {
      const value = normalizeSpace(row[index]);
      if (value !== '') return value;
    }
    return '';
  };

  const warnings: string[] = [];
  const records: ParsedPersonRecord[] = [];
  const seen = new Set<string>();
  let blankRows = 0;
  let duplicatesIgnored = 0;
  const siblingsIgnored = new Set<number>();

  for (let rowIndex = 0; rowIndex < table.rows.length; rowIndex++) {
    const row = table.rows[rowIndex];
    const name = normalizeSpace(get(row, 'name'));
    if (!name) {
      blankRows += 1;
      continue;
    }
    const idCell = get(row, 'sid');
    const explicitId = idCell !== '';
    const sid = idCell || (has('sid') ? `__row${rowIndex + 1}` : String(rowIndex + 1));
    let birthYear = parseYear(get(row, 'birthyear'));
    const birthDate = get(row, 'birthdate').slice(0, 80);
    if (!birthYear && birthDate) birthYear = parseYear(birthDate);
    let deathYear = parseYear(get(row, 'deathyear'));
    const deathDate = get(row, 'deathdate').slice(0, 80);
    if (!deathYear && deathDate) deathYear = parseYear(deathDate);
    const livingCell = get(row, 'living');
    const livingProvided = has('living') && livingCell !== '';
    const livingWanted = parseBool(livingCell) === true;
    const living = livingWanted && !deathYear;
    const directCell = get(row, 'direct');
    const directProvided = has('direct') && directCell !== '';
    const birthPlaceRaw = get(row, 'birthplace');
    const deathPlaceRaw = get(row, 'deathplace');
    const birthLat = parseCoordinate(get(row, 'birthlat'), 90);
    const birthLon = parseCoordinate(get(row, 'birthlon'), 180);
    const deathLat = parseCoordinate(get(row, 'deathlat'), 90);
    const deathLon = parseCoordinate(get(row, 'deathlon'), 180);
    const fatherRefs = [get(row, 'fatherid'), get(row, 'father')].filter((v): v is string => Boolean(v));
    const motherRefs = [get(row, 'motherid'), get(row, 'mother')].filter((v): v is string => Boolean(v));

    const record: ParsedPersonRecord = {
      _row: rowIndex + 2,
      _sid: sid,
      _explicitId: explicitId,
      n: name,
      bs: get(row, 'birthsurname'),
      by: birthYear,
      dy: deathYear,
      bd: birthDate,
      dd: deathDate,
      rel: get(row, 'relation').slice(0, 120),
      living,
      livingProvided,
      group: get(row, 'group').slice(0, 80),
      direct: parseBool(directCell) === true,
      directProvided,
      sideRaw: get(row, 'side').slice(0, 40),
      bp: cleanPlace(birthPlaceRaw),
      dp: cleanPlace(deathPlaceRaw),
      bLat: birthLat != null && birthLon != null ? birthLat : null,
      bLon: birthLat != null && birthLon != null ? birthLon : null,
      dLat: deathLat != null && deathLon != null ? deathLat : null,
      dLon: deathLat != null && deathLon != null ? deathLon : null,
      fatherRefs,
      motherRefs,
    };

    const signature = JSON.stringify([
      explicitId ? sid : '',
      record.n,
      record.bs,
      record.by,
      record.dy,
      record.bd,
      record.dd,
      record.rel,
      record.living,
      record.group,
      record.direct,
      record.sideRaw,
      record.bp,
      record.dp,
      record.bLat,
      record.bLon,
      record.dLat,
      record.dLon,
      record.fatherRefs,
      record.motherRefs,
    ]);
    if (seen.has(signature)) {
      duplicatesIgnored += 1;
      siblingsIgnored.add(record._row);
      continue;
    }
    seen.add(signature);
    records.push(record);
  }

  if (!records.length) throw new Error('No lives with a name were found in this file.');
  if (blankRows) warnings.push(`${blankRows.toLocaleString('en-GB')} row${blankRows === 1 ? '' : 's'} had no name and ${blankRows === 1 ? 'was' : 'were'} skipped.`);
  if (duplicatesIgnored) warnings.push(`${duplicatesIgnored.toLocaleString('en-GB')} exact duplicate row${duplicatesIgnored === 1 ? '' : 's'} ${duplicatesIgnored === 1 ? 'was' : 'were'} skipped.`);

  const hasParentColumns = has('father') || has('fatherid') || has('mother') || has('motherid');
  if (!hasParentColumns) warnings.push('No father or mother column was found, so every life will appear as an unlinked star.');

  const columns = {
    hasParentColumns,
    hasPlaces: records.some((r) => r.bp || r.dp),
    hasYears: records.some((r) => r.by || r.dy),
    hasLivingColumn: has('living'),
  };

  return {
    records,
    columns,
    warnings,
    stats: {
      fileRows: table.rows.length,
      people: records.length,
      blankRows,
      duplicatesIgnored,
    },
  };
}

/* ---------- Branches ---------- */

function createBranchBook(existingBranches?: Branch[] | null): BranchBook {
  const list: WorkingBranch[] = (existingBranches || []).map((b) => ({ id: b.id, name: b.name, colour: b.colour, count: b.count || 0 }));
  if (!list.some((b) => b.id === 'archive')) list.push({ ...ARCHIVE_BRANCH, count: 0 });
  return { list };
}

function nextCustomId(list: WorkingBranch[]): string {
  let max = 0;
  for (const branch of list) {
    const match = /^x(\d+)$/.exec(branch.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `x${max + 1}`;
}

function insertBeforeArchive(list: WorkingBranch[], branch: WorkingBranch): WorkingBranch {
  const index = list.findIndex((b) => b.id === 'archive');
  if (index >= 0) list.splice(index, 0, branch);
  else list.push(branch);
  return branch;
}

function branchIdForLabel(label: string, book: BranchBook): string {
  const raw = normalizeSpace(label);
  const key = raw.toLowerCase();
  if (!key || ['archive', 'wider archive', 'wider', 'other', 'unknown', 'none', 'unclassified', 'n/a'].includes(key)) return 'archive';

  const builtin = BUILTIN_BRANCHES.find((b) => b.aliases.includes(key) || b.name.toLowerCase() === key);
  if (builtin) {
    let branch = book.list.find((b) => b.id === builtin.id);
    if (!branch) branch = insertBeforeArchive(book.list, { id: builtin.id, name: builtin.name, colour: builtin.colour, count: 0 });
    return branch.id;
  }

  let branch = book.list.find((b) => b.id !== 'archive' && b.name.toLowerCase() === key);
  if (branch) return branch.id;

  const name = titleish(raw).slice(0, 28);
  const used = new Set(book.list.filter((b) => b.id !== 'archive').map((b) => b.colour.toLowerCase()));
  const colour = CUSTOM_COLOURS.find((c) => !used.has(c.toLowerCase())) || CUSTOM_COLOURS[book.list.length % CUSTOM_COLOURS.length];
  branch = insertBeforeArchive(book.list, { id: nextCustomId(book.list), name, colour, count: 0 });
  return branch.id;
}

/* ---------- Places and the local gazetteer ---------- */

const coordKey = (lat: number, lon: number): string => `${round(lat, 3).toFixed(3)},${round(lon, 3).toFixed(3)}`;

const GAZETTEER: Map<string, GazetteerEntry> = (() => {
  const map = new Map<string, GazetteerEntry>();
  for (const place of builtinData.places) {
    const entries = [place.name, place.label].filter(Boolean).map(normName);
    for (const key of entries) {
      if (key && !map.has(key)) map.set(key, { lat: place.lat, lon: place.lon, approximate: Boolean(place.approximate), name: place.name });
    }
  }
  return map;
})();

function createPlaceContext(existingPlaces?: Place[] | null): PlaceContext {
  const places = new Map<string, WorkingPlace>();
  const byCoord = new Map<string, string>();
  const byName = new Map<string, string>();
  let nextNum = 1;
  for (const source of existingPlaces || []) {
    const place: WorkingPlace = {
      id: source.id,
      name: source.name,
      label: source.label || source.name,
      lat: source.lat,
      lon: source.lon,
      approximate: Boolean(source.approximate),
      births: 0,
      deaths: 0,
    };
    places.set(place.id, place);
    const key = coordKey(place.lat, place.lon);
    if (!byCoord.has(key)) byCoord.set(key, place.id);
    for (const name of [place.name, place.label].filter(Boolean)) {
      const nk = normName(name);
      if (nk && !byName.has(nk)) byName.set(nk, place.id);
    }
    const match = /^p(\d+)$/.exec(place.id);
    if (match) nextNum = Math.max(nextNum, Number(match[1]) + 1);
  }
  return { places, byCoord, byName, nextNum };
}

function lookupGazetteer(label: string, placeCtx: PlaceContext): GazetteerEntry | null {
  const tryName = (text: string): GazetteerEntry | null => {
    const key = normName(text);
    if (!key) return null;
    if (placeCtx.byName.has(key)) {
      const place = placeCtx.places.get(placeCtx.byName.get(key) || '');
      if (!place) return null;
      return { lat: place.lat, lon: place.lon, approximate: place.approximate, name: place.name };
    }
    const found = GAZETTEER.get(key);
    return found || null;
  };
  const segments = label.split(',').map((s) => normalizeSpace(s)).filter(Boolean);
  const variants = [label, label.replace(/\(.*?\)/g, ' ').trim()];
  if (segments.length > 1) variants.push(segments[0], ...segments.slice(1));
  for (const variant of variants) {
    const hit = tryName(variant);
    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lon)) return hit;
  }
  return null;
}

function resolvePlace(placeCtx: PlaceContext, label: string, lat: number | null | undefined, lon: number | null | undefined): string | null {
  const cleanLabel = cleanPlace(label) || normalizeSpace(label);
  const hasCoords = Number.isFinite(lat) && Number.isFinite(lon);
  let finalLat: number = hasCoords ? (lat as number) : 0;
  let finalLon: number = hasCoords ? (lon as number) : 0;
  let name = cleanLabel;
  let approximate = false;
  if (!hasCoords) {
    if (!cleanLabel) return null;
    const hit = lookupGazetteer(cleanLabel, placeCtx);
    if (!hit) return null;
    finalLat = hit.lat;
    finalLon = hit.lon;
    approximate = Boolean(hit.approximate);
    name = hit.name;
  }
  const key = coordKey(finalLat, finalLon);
  const existingId = placeCtx.byCoord.get(key);
  if (existingId) return existingId;
  const id = `p${placeCtx.nextNum++}`;
  const place: WorkingPlace = {
    id,
    name: name || 'Unknown place',
    label: cleanLabel || name || 'Unknown place',
    lat: round(finalLat, 3),
    lon: round(finalLon, 3),
    approximate,
    births: 0,
    deaths: 0,
  };
  placeCtx.places.set(id, place);
  placeCtx.byCoord.set(key, id);
  const nk = normName(place.name);
  if (nk && !placeCtx.byName.has(nk)) placeCtx.byName.set(nk, id);
  return id;
}

/* ---------- Matching ---------- */

function extraScore(rec: ParsedPersonRecord, person: Person): number {
  let score = 0;
  if (rec.bp && person.bp && normName(rec.bp) === normName(person.bp)) score += 3;
  if (rec.dp && person.dp && normName(rec.dp) === normName(person.dp)) score += 3;
  if (rec.bs && person.bs && normName(rec.bs) === normName(person.bs)) score += 1;
  if (rec.group && person.group && normName(rec.group) === normName(person.group)) score += 1;
  return score;
}

function pickUnique(rec: ParsedPersonRecord, candidates: Person[]): number | null {
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0].id;
  let best: Person | null = null;
  let bestScore = -Infinity;
  let tied = false;
  for (const candidate of candidates) {
    const score = extraScore(rec, candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
      tied = false;
    } else if (score === bestScore) {
      tied = true;
    }
  }
  return tied || !best ? null : best.id;
}

/**
 * Pair each imported row with at most one existing person.
 * Strongest key: name + birth year + death year. Then name + birth year,
 * name + death year, and name alone when the row has no years. A tie is
 * broken only by matching places, surname and group; a remaining tie is left
 * unmatched rather than guessed.
 */
export function pairRecordsToExisting(records: ParsedPersonRecord[], existing?: Dataset | null): (number | null)[] {
  const pairs: (number | null)[] = new Array<number | null>(records.length).fill(null);
  if (!existing) return pairs;
  const byName = new Map<string, Person[]>();
  for (const person of existing.people) {
    const key = normName(person.n);
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key)!.push(person);
  }
  const used = new Set<number>();
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const all = (byName.get(normName(rec.n)) || []).filter((p) => !used.has(p.id));
    if (!all.length) continue;
    // A row exported from this tree carries its old id. Use it only when the
    // name and any recorded years still agree, so a foreign id cannot merge
    // two different people.
    if (rec._explicitId && /^\d+$/.test(rec._sid)) {
      const byId = existing.people[Number(rec._sid)];
      if (
        byId &&
        !used.has(byId.id) &&
        normName(byId.n) === normName(rec.n) &&
        (!rec.by || (byId.by || 0) === rec.by) &&
        (!rec.dy || (byId.dy || 0) === rec.dy)
      ) {
        pairs[i] = byId.id;
        used.add(byId.id);
        continue;
      }
    }
    let chosen = pickUnique(rec, all.filter((p) => (p.by || 0) === rec.by && (p.dy || 0) === rec.dy));
    if (chosen == null && rec.by) chosen = pickUnique(rec, all.filter((p) => (p.by || 0) === rec.by));
    if (chosen == null && rec.dy) chosen = pickUnique(rec, all.filter((p) => (p.dy || 0) === rec.dy));
    if (chosen == null && !rec.by && !rec.dy) chosen = pickUnique(rec, all);
    if (chosen != null) {
      pairs[i] = chosen;
      used.add(chosen);
    }
  }
  return pairs;
}

/* ---------- Build and merge ---------- */

function resolveParentRef(
  refs: string[],
  targetId: number,
  poolSids: Array<{ _sid: string; id: number }>,
  poolNames: Array<{ id: number; n: string }>,
): number | null {
  if (!refs || !refs.length) return null;
  for (const ref of refs) {
    const sidKey = String(ref).trim().toLowerCase();
    if (sidKey) {
      const sidMatches = [...new Set(poolSids.filter((x) => x._sid && x._sid.toLowerCase() === sidKey && x.id !== targetId).map((x) => x.id))];
      if (sidMatches.length === 1) return sidMatches[0];
    }
    const nameKey = normName(ref);
    if (nameKey) {
      const nameMatches = [...new Set(poolNames.filter((x) => normName(x.n) === nameKey && x.id !== targetId).map((x) => x.id))];
      if (nameMatches.length === 1) return nameMatches[0];
    }
  }
  return null;
}

function cloneGed(ged: GedRecord | null | undefined): GedRecord | null {
  if (!ged || typeof ged !== 'object') return null;
  const copy: GedRecord = { ...ged };
  if (Array.isArray(ged.facts)) copy.facts = ged.facts.map((f) => ({ ...f }));
  if (Array.isArray(ged.notes)) copy.notes = [...ged.notes];
  if (Array.isArray(ged.sources)) copy.sources = ged.sources.map((s) => ({ ...s }));
  return copy;
}

/** Add GEDCOM-only details (events, notes, sources, name parts, sex) to a person. */
function mergeGed(person: Person, incoming: GedRecord | null | undefined): boolean {
  if (!incoming || typeof incoming !== 'object') return false;
  const current = person.ged && typeof person.ged === 'object' ? person.ged : null;
  let changed = !current;
  const next: Record<string, unknown> = { ...(current || {}) };
  const incomingMap = incoming as Record<string, unknown>;
  for (const key of ['given', 'prefix', 'suffix', 'nickname', 'marriedName', 'sex']) {
    const value = incomingMap[key];
    if (typeof value === 'string' && value && next[key] !== value) {
      next[key] = value;
      changed = true;
    }
  }
  const mergeList = (key: 'facts' | 'notes' | 'sources', fields: string[] | null) => {
    const incomingList = incomingMap[key];
    const add: unknown[] = Array.isArray(incomingList) ? incomingList : [];
    if (!add.length) return;
    const existingList: unknown[] = Array.isArray(next[key]) ? (next[key] as unknown[]) : [];
    const seen = new Set(existingList.map((item) => JSON.stringify(item)));
    const list = [...existingList];
    for (const raw of add) {
      let item: unknown = raw;
      if (fields) {
        const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        item = Object.fromEntries(fields.map((f) => [f, source[f]]));
      }
      const sig = JSON.stringify(item);
      if (seen.has(sig)) continue;
      seen.add(sig);
      list.push(item);
      changed = true;
    }
    next[key] = list;
  };
  mergeList('facts', ['label', 'value', 'date', 'place']);
  mergeList('notes', null);
  mergeList('sources', ['title', 'author', 'publication', 'page', 'text']);
  person.ged = next as GedRecord;
  return changed;
}

function blankPerson(id: number, rec: ParsedPersonRecord, book: BranchBook, placeCtx: PlaceContext, unmapped: Set<string>): Person {
  const branch = branchIdForLabel(rec.sideRaw, book);
  const person: Person = {
    id,
    n: rec.n,
    bs: rec.bs || 'Unknown',
    by: rec.by,
    dy: rec.dy,
    bd: rec.bd,
    dd: rec.dd,
    rel: rec.rel,
    living: Boolean(rec.living && !rec.dy),
    group: rec.group || 'Unclassified',
    direct: Boolean(rec.direct),
    f: null,
    mo: null,
    side: BUILTIN_SIDE_IDS.has(branch) ? branch : null,
    branch,
    bp: rec.bp,
    dp: rec.dp,
    bplace: null,
    dplace: null,
    pos: null,
    ged: rec.ged ? cloneGed(rec.ged) : null,
    marriages: [],
  };
  if (rec.bp) {
    person.bplace = resolvePlace(placeCtx, rec.bp, rec.bLat, rec.bLon);
    if (!person.bplace) unmapped.add(rec.bp);
  }
  if (rec.dp) {
    person.dplace = resolvePlace(placeCtx, rec.dp, rec.dLat, rec.dLon);
    if (!person.dplace) unmapped.add(rec.dp);
  }
  return person;
}

function applyRecord(person: Person, rec: ParsedPersonRecord, book: BranchBook, placeCtx: PlaceContext, unmapped: Set<string>): boolean {
  let changed = false;
  const set = <K extends keyof Person>(field: K, value: Person[K]) => {
    if (person[field] !== value) {
      person[field] = value;
      changed = true;
    }
  };

  if (rec.bs && rec.bs !== 'Unknown' && rec.bs !== person.bs) set('bs', rec.bs);
  if (rec.by && rec.by !== person.by) set('by', rec.by);

  let nextDy = person.dy;
  let nextLiving = person.living;
  if (rec.dy) {
    nextDy = rec.dy;
    nextLiving = false;
  }
  if (rec.livingProvided) nextLiving = rec.living && !nextDy;
  if (nextDy !== person.dy) set('dy', nextDy);
  if (nextLiving !== person.living) set('living', nextLiving);

  if (rec.bd && rec.bd !== person.bd) set('bd', rec.bd);
  if (rec.dd && rec.dd !== person.dd) set('dd', rec.dd);

  if (rec.bp) {
    if (rec.bp !== person.bp) {
      set('bp', rec.bp);
      const target = resolvePlace(placeCtx, rec.bp, rec.bLat, rec.bLon);
      if (target !== person.bplace) set('bplace', target);
      if (!target) unmapped.add(rec.bp);
    } else if (rec.bLat != null && rec.bLon != null) {
      const target = resolvePlace(placeCtx, rec.bp, rec.bLat, rec.bLon);
      if (target !== person.bplace) set('bplace', target);
    }
  }
  if (rec.dp) {
    if (rec.dp !== person.dp) {
      set('dp', rec.dp);
      const target = resolvePlace(placeCtx, rec.dp, rec.dLat, rec.dLon);
      if (target !== person.dplace) set('dplace', target);
      if (!target) unmapped.add(rec.dp);
    } else if (rec.dLat != null && rec.dLon != null) {
      const target = resolvePlace(placeCtx, rec.dp, rec.dLat, rec.dLon);
      if (target !== person.dplace) set('dplace', target);
    }
  }

  if (rec.rel && rec.rel !== person.rel) set('rel', rec.rel);
  if (rec.group && rec.group !== person.group) set('group', rec.group);
  if (rec.directProvided && rec.direct !== person.direct) set('direct', rec.direct);

  if (rec.sideRaw) {
    const branch = branchIdForLabel(rec.sideRaw, book);
    if (branch !== person.branch) {
      person.branch = branch;
      person.side = BUILTIN_SIDE_IDS.has(branch) ? branch : null;
      changed = true;
    }
  }

  if (mergeGed(person, rec.ged)) changed = true;
  return changed;
}

/* ---------- Deterministic 3D layout ---------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildLayout(people: Person[], edges: Edge[], yearMin: number, yearMax: number): void {
  const minYear = Number.isFinite(yearMin) ? yearMin : 1040;
  const maxYear = Number.isFinite(yearMax) && yearMax > minYear ? yearMax : minYear + 20;
  const midYear = (minYear + maxYear) / 2;
  const xForYear = (year: number): number => ((year - midYear) / (maxYear - minYear)) * 120;
  const seedText = people
    .slice(0, 120)
    .map((p) => p.n)
    .join('|');
  const rng = mulberry32(hashText(seedText) ^ Math.imul(people.length, 2654435761));
  const TAU = Math.PI * 2;
  const n = people.length;
  const adjacency = Array.from({ length: n }, () => new Set<number>());
  const goodEdges: Edge[] = [];
  for (const edge of edges) {
    if (edge.s == null || edge.t == null || !people[edge.s] || !people[edge.t] || edge.s === edge.t) continue;
    goodEdges.push(edge);
    adjacency[edge.s].add(edge.t);
    adjacency[edge.t].add(edge.s);
  }
  const connected = people.filter((p) => adjacency[p.id] && adjacency[p.id].size > 0);
  const connectedSet = new Set(connected.map((p) => p.id));
  const connectedEdges = goodEdges.filter((e) => connectedSet.has(e.s) && connectedSet.has(e.t));
  const positions: Array<[number, number, number] | undefined> = new Array(n);
  const pos = new Map<number, LayoutPoint>();

  const yearsWithData = connected.map((p) => p.by).filter(Boolean);
  const fallbackYear = yearsWithData.length ? yearsWithData.reduce((a, b) => a + b, 0) / yearsWithData.length : midYear;

  for (const p of connected) {
    const ax = xForYear(p.by || fallbackYear);
    const angle = p.id * 2.399963229728653 + rng() * 0.5;
    const radius = 2 + rng() * 13;
    pos.set(p.id, { x: ax + (rng() - 0.5) * 5, y: Math.sin(angle) * radius, z: Math.cos(angle) * radius, ax });
  }

  const ids = connected.map((p) => p.id);
  const tooMany = ids.length > 460;
  const iterations = tooMany ? 45 : 170;
  const sampleStep = tooMany ? 7 : 1;
  for (let iter = 0; iter < iterations; iter++) {
    const step = 1 - iter / (iterations + 60);
    if (!tooMany) {
      for (let a = 0; a < ids.length; a++) {
        const pa = pos.get(ids[a])!;
        for (let b = a + 1; b < ids.length; b++) {
          const pb = pos.get(ids[b])!;
          let dx = pa.x - pb.x;
          let dy = pa.y - pb.y;
          let dz = pa.z - pb.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 144 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2);
          const force = (2.8 / (d2 + 0.8)) * step;
          dx /= d;
          dy /= d;
          dz /= d;
          pa.x += dx * force;
          pa.y += dy * force;
          pa.z += dz * force;
          pb.x -= dx * force;
          pb.y -= dy * force;
          pb.z -= dz * force;
        }
      }
    } else {
      // For very large linked trees, compare each star with a fixed sample of
      // neighbours instead of every other star, keeping the upload responsive.
      const limit = Math.min(20, Math.max(1, ids.length - 1));
      for (let a = 0; a < ids.length; a++) {
        const pa = pos.get(ids[a])!;
        for (let k = 1; k <= limit; k++) {
          const b = (a + k * sampleStep) % ids.length;
          if (b === a) continue;
          const pb = pos.get(ids[b])!;
          let dx = pa.x - pb.x;
          let dy = pa.y - pb.y;
          let dz = pa.z - pb.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > 144 || d2 < 1e-6) continue;
          const d = Math.sqrt(d2);
          const force = (2.2 / (d2 + 0.8)) * step;
          dx /= d;
          dy /= d;
          dz /= d;
          pa.x += dx * force;
          pa.y += dy * force;
          pa.z += dz * force;
        }
      }
    }

    for (const edge of connectedEdges) {
      const pa = pos.get(edge.s)!;
      const pb = pos.get(edge.t)!;
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      let dz = pb.z - pa.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      const target = 4.7;
      const force = ((d - target) / d) * 0.016 * step;
      dx *= force;
      dy *= force;
      dz *= force;
      pa.x += dx;
      pa.y += dy;
      pa.z += dz;
      pb.x -= dx;
      pb.y -= dy;
      pb.z -= dz;
    }

    for (const id of ids) {
      const p = pos.get(id)!;
      p.x += (p.ax - p.x) * 0.06 * step;
      p.y -= p.y * 0.006 * step;
      p.z -= p.z * 0.006 * step;
    }
  }

  for (const id of ids) {
    const p = pos.get(id)!;
    positions[id] = [round(p.x, 3), round(p.y, 3), round(p.z, 3)];
  }

  // Unlinked lives sit in three quiet spiral arms and are never joined by lines.
  for (const p of people) {
    if (positions[p.id]) continue;
    const dated = p.by > 0;
    const x = dated ? xForYear(p.by) + (rng() - 0.5) * 2.2 : (rng() - 0.5) * 92;
    const arm = p.id % 3;
    const angle = arm * (TAU / 3) + (x / 60) * 1.15 + (rng() - 0.5) * 1.05;
    const radius = 17 + Math.pow(rng(), 0.62) * 31;
    const y = Math.sin(angle) * radius * 0.72 + (rng() - 0.5) * 5;
    const z = Math.cos(angle) * radius * 0.95 + (rng() - 0.5) * 5;
    positions[p.id] = [round(x, 3), round(y, 3), round(z, 3)];
  }

  for (const p of people) p.pos = positions[p.id] ?? [0, 0, 0];
}

/* ---------- Meta ---------- */

function computeMeta({ existing, name, sourceFiles, people, places, edges, branches, groups, stories, adjacency }: ComputeMetaInput): Meta {
  const prior = existing?.meta as
    | { yearMin?: number; yearMax?: number; title?: string; sourceFiles?: string[]; sourcePlaceRecords?: number }
    | undefined;
  const births: number[] = [];
  const deaths: number[] = [];
  for (const p of people) {
    if (p.by) births.push(p.by);
    if (p.dy) deaths.push(p.dy);
  }
  const allYears = [...births, ...deaths];
  let yearMin;
  let yearMax;
  const hasLiving = people.some((p) => p.living && !p.dy);
  if (prior) {
    yearMin = Math.min(prior.yearMin ?? (allYears.length ? Math.min(...allYears) : 1040), ...(allYears.length ? allYears : [prior.yearMin ?? 1040]));
    yearMax = Math.max(prior.yearMax ?? (allYears.length ? Math.max(...allYears) : 2026), ...(allYears.length ? allYears : [prior.yearMax ?? 2026]));
    if (hasLiving) yearMax = Math.max(yearMax, 2026);
  } else {
    yearMin = allYears.length ? Math.min(...allYears) : 1900;
    yearMax = allYears.length ? Math.max(...allYears) : 2026;
    if (hasLiving) yearMax = Math.max(yearMax, 2026);
    if (yearMax - yearMin < 20) yearMax = yearMin + 20;
  }
  const earliestBirth = births.length ? Math.min(...births) : 0;
  const latestBirth = births.length ? Math.max(...births) : 0;
  const latestDeath = deaths.length ? Math.max(...deaths) : 0;
  const connectedPeople = people.filter((p) => adjacency[p.id] && adjacency[p.id].size > 0).length;
  const labels = new Set();
  for (const p of people) {
    if (p.bp) labels.add(normName(p.bp));
    if (p.dp) labels.add(normName(p.dp));
  }
  const hist = (fn: (p: Person) => string): Record<string, number> =>
    people.reduce<Record<string, number>>((acc, p) => {
      const key = fn(p);
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {});
  const branchList = branches.map((b) => ({ ...b, count: people.filter((p) => p.branch === b.id).length }));
  const sources = [...new Set([...(sourceFiles || []), ...(prior?.sourceFiles || [])].filter(Boolean))];

  return {
    title: name || prior?.title || 'Family tree',
    source: sources.length ? sources.join(', ') : 'CSV upload',
    sourceFiles: sources,
    generatedAt: new Date().toISOString().slice(0, 10),
    note: PRIVATE_PLACE_NOTE,
    imported: true,
    yearMin,
    yearMax,
    spanEnd: latestDeath || latestBirth || yearMax,
    earliestBirth,
    latestBirth,
    latestDeath,
    totalPeople: people.length,
    sourcePlaceRecords: prior?.sourcePlaceRecords ?? labels.size,
    mappedPlaces: places.length,
    birthPlaces: places.filter((p) => (p.births || 0) > 0).length,
    deathPlaces: places.filter((p) => (p.deaths || 0) > 0).length,
    peopleWithBirthCoords: people.filter((p) => p.bplace).length,
    peopleWithDeathCoords: people.filter((p) => p.dplace).length,
    peopleWithBothCoords: people.filter((p) => p.bplace && p.dplace).length,
    peopleWithSamePlace: people.filter((p) => p.bplace && p.bplace === p.dplace).length,
    datedBirthYears: people.filter((p) => p.by).length,
    datedDeathYears: people.filter((p) => p.dy).length,
    living: people.filter((p) => p.living).length,
    direct: people.filter((p) => p.direct).length,
    parentLinks: edges.length,
    peopleWithRecordedParent: people.filter((p) => p.f != null || p.mo != null).length,
    connectedPeople,
    widerArchive: people.length - connectedPeople,
    stories: stories.length,
    groups,
    branches: branchList,
    groupCounts: hist((p) => p.group),
  };
}

/**
 * Merge imported rows into an existing tree (or build a new tree when
 * existing is null). Existing details are kept when a CSV cell is blank.
 * Returns the new dataset plus a change report used for matching.
 */
export function mergeDataset(existing: Dataset | null | undefined, parsed: ParsedPeople, options: MergeOptions = {}): MergeResult {
  const { name = 'Untitled tree', fileName = '', withLayout = true } = options;
  const records = parsed.records;
  const people: Person[] = existing ? existing.people.map((p) => ({ ...p })) : [];
  const existingCount = people.length;
  const pairs: (number | null)[] = existing ? pairRecordsToExisting(records, existing) : new Array<number | null>(records.length).fill(null);
  const book = createBranchBook(existing?.branches);
  const placeCtx = createPlaceContext(existing?.places);
  const addedSet = new Set<number>();
  const updatedIds = new Set<number>();
  const recordTargetId: number[] = new Array(records.length);
  const unmapped = new Set<string>();
  const unresolved: string[] = [];
  let unresolvedCount = 0;
  let matched = 0;

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const existingId = pairs[i];
    if (existingId != null) {
      matched += 1;
      recordTargetId[i] = existingId;
      if (applyRecord(people[existingId], rec, book, placeCtx, unmapped)) updatedIds.add(existingId);
    } else {
      const id = people.length;
      recordTargetId[i] = id;
      people.push(blankPerson(id, rec, book, placeCtx, unmapped));
      addedSet.add(id);
    }
  }

  // Resolve parent links after every row has an id.
  const poolSids = records.map((rec, i) => ({ _sid: rec._sid, id: recordTargetId[i] }));
  const poolNames = people.map((p) => ({ id: p.id, n: p.n }));
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const pid = recordTargetId[i];
    const person = people[pid];
    for (const [kind, refs, field] of [
      ['father', rec.fatherRefs, 'f'],
      ['mother', rec.motherRefs, 'mo'],
    ] as Array<[string, string[], 'f' | 'mo']>) {
      if (!refs.length) continue;
      const resolved = resolveParentRef(refs, pid, poolSids, poolNames);
      if (resolved != null) {
        if (person[field] !== resolved) {
          person[field] = resolved;
          if (!addedSet.has(pid)) updatedIds.add(pid);
        }
      } else {
        unresolvedCount += 1;
        if (unresolved.length < 8) unresolved.push(`${rec.n}: recorded ${kind} “${refs[0]}” did not match another person.`);
      }
    }
  }

  // GEDCOM spouse and marriage links, resolved only from FAM records.
  const sidToId = new Map<string, number>();
  for (let i = 0; i < records.length; i++) {
    const sid = records[i]._sid;
    if (sid && !sidToId.has(sid.toLowerCase())) sidToId.set(sid.toLowerCase(), recordTargetId[i]);
  }
  const marriageKeys = new Set<string>();
  const marriageKey = (personId: number, entry: Marriage): string => `${personId}|${entry.personId}|${entry.relation}|${entry.date}|${entry.place}`;
  for (const person of people) {
    if (!Array.isArray(person.marriages)) person.marriages = [];
    for (const entry of person.marriages) marriageKeys.add(marriageKey(person.id, entry));
  }
  const addMarriage = (personId: number, entry: Marriage): boolean => {
    const person = people[personId];
    if (!person || entry.personId === personId || !people[entry.personId]) return false;
    if (!Array.isArray(person.marriages)) person.marriages = [];
    const key = marriageKey(personId, entry);
    if (marriageKeys.has(key)) return false;
    marriageKeys.add(key);
    person.marriages.push(entry);
    return true;
  };
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec.spouseRefs || !rec.spouseRefs.length) continue;
    const pid = recordTargetId[i];
    for (const ref of rec.spouseRefs) {
      const otherId = sidToId.get(String(ref.ref || '').toLowerCase());
      if (otherId == null || otherId === pid) continue;
      const base = { relation: ref.relation || 'Marriage', date: ref.date || '', place: ref.place || '' };
      if (addMarriage(pid, { personId: otherId, ...base }) && !addedSet.has(pid)) updatedIds.add(pid);
      if (addMarriage(otherId, { personId: pid, ...base }) && !addedSet.has(otherId)) updatedIds.add(otherId);
    }
  }

  // Valid branches only, with the wider archive kept as the fallback colour.
  const validBranches = new Set(book.list.map((b) => b.id));
  for (const person of people) {
    if (!validBranches.has(person.branch)) {
      person.branch = 'archive';
      person.side = null;
    }
  }
  const usedBranches = new Set(people.map((p) => p.branch));
  const branches = book.list.filter((b) => b.id === 'archive' || usedBranches.has(b.id)).map((b) => ({ ...b, count: 0 }));

  // Recompute place totals from the final people list.
  for (const place of placeCtx.places.values()) {
    place.births = 0;
    place.deaths = 0;
  }
  for (const person of people) {
    if (person.bplace) {
      const place = placeCtx.places.get(person.bplace);
      if (place) place.births += 1;
      else person.bplace = null;
    }
    if (person.dplace) {
      const place = placeCtx.places.get(person.dplace);
      if (place) place.deaths += 1;
      else person.dplace = null;
    }
  }
  const places = [...placeCtx.places.values()]
    .filter((p) => p.births + p.deaths > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      label: p.label || p.name,
      lat: p.lat,
      lon: p.lon,
      approximate: Boolean(p.approximate),
      births: p.births,
      deaths: p.deaths,
      total: p.births + p.deaths,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  // Parent-child edges from recorded references only.
  const edges: Edge[] = [];
  const adjacency = Array.from({ length: people.length }, () => new Set<number>());
  for (const person of people) {
    for (const [kind, parentId] of [
      ['father', person.f],
      ['mother', person.mo],
    ] as Array<[string, number | null]>) {
      if (parentId == null || parentId === person.id || !people[parentId]) continue;
      edges.push({ s: parentId, t: person.id, kind });
      adjacency[person.id].add(parentId);
      adjacency[parentId].add(person.id);
    }
  }

  const groups = [...new Set(people.map((p) => p.group || 'Unclassified'))].sort((a, b) => a.localeCompare(b));
  const stories = existing?.stories || [];
  const meta = computeMeta({ existing, name, sourceFiles: fileName ? [fileName] : [], people, places, edges, branches, groups, stories, adjacency });
  for (const branch of branches) branch.count = people.filter((p) => p.branch === branch.id).length;
  meta.branches = branches;

  const dataset: Dataset = {
    meta,
    branches,
    groups,
    people,
    places,
    edges,
    stories,
    land: existing?.land || builtinData.land,
  };

  if (withLayout) buildLayout(people, edges, meta.yearMin, meta.yearMax);
  else for (const p of people) if (!p.pos) p.pos = [0, 0, 0];

  const added = addedSet.size;
  const updated = updatedIds.size;
  const warnings = [...parsed.warnings];
  if (unresolvedCount) warnings.push(`${unresolvedCount} parent reference${unresolvedCount === 1 ? '' : 's'} did not match a person and ${unresolvedCount === 1 ? 'was' : 'were'} left unlinked.`);
  if (unmapped.size) warnings.push(`${unmapped.size} place label${unmapped.size === 1 ? '' : 's'} could not be located on the map. ${unmapped.size === 1 ? 'It remains' : 'They remain'} in profiles only.`);
  if (unresolved.length) warnings.push(...unresolved);

  return {
    dataset,
    stats: {
      matched,
      added,
      updated,
      unresolvedRefs: unresolvedCount,
      existingCount,
      totalRecords: records.length,
      identical: Boolean(existing) && matched === existingCount && added === 0 && updated === 0,
      allRowsExist: Boolean(existing) && matched > 0 && added === 0 && updated === 0,
      warnings,
    },
  };
}

export function buildNewDataset(parsed: ParsedPeople, { name, fileName = '' }: { name?: string; fileName?: string } = {}): MergeResult {
  return mergeDataset(null, parsed, { name, fileName, withLayout: true });
}

function candidateSummary(tree: TreeWithData, stats: ImportEvaluationStats): ImportCandidate {
  return {
    meta: {
      id: tree.meta.id,
      name: tree.meta.name,
      builtin: Boolean(tree.meta.builtin),
      updatedAt: tree.meta.updatedAt || null,
      peopleCount: tree.meta.peopleCount,
    },
    stats: {
      matched: stats.matched,
      added: stats.added,
      updated: stats.updated,
      existingCount: stats.existingCount,
      totalRecords: stats.totalRecords,
      unresolvedRefs: stats.unresolvedRefs || 0,
      warnings: stats.warnings || [],
    },
  };
}

/**
 * Compare parsed rows with every tree. Returns one of:
 *   identical - CSV is the whole of an existing tree, with no changes
 *   existing  - every CSV row already exists in a tree; nothing to update
 *   match     - CSV partly matches a tree; it can update that tree (or create
 *               a copy when the best match is the read-only original)
 *   new       - no row matches any existing tree
 */
export function evaluateImport(parsed: ParsedPeople, treesWithData: TreeWithData[]): ImportEvaluation {
  const evals: Array<{ tree: TreeWithData; stats: ImportEvaluationStats }> = [];
  for (const tree of treesWithData) {
    const quickPairs = pairRecordsToExisting(parsed.records, tree.data);
    const quickMatched = quickPairs.filter((x) => x != null).length;
    if (!quickMatched) {
      evals.push({ tree, stats: { matched: 0, added: parsed.records.length, updated: 0, existingCount: tree.data.people.length, totalRecords: parsed.records.length, warnings: [] } });
      continue;
    }
    const { stats } = mergeDataset(tree.data, parsed, { name: tree.meta.name, withLayout: false });
    evals.push({ tree, stats });
  }

  const identical = evals.find(
    (e) => e.tree.data.people.length > 0 && e.stats.matched === e.tree.data.people.length && e.stats.added === 0 && e.stats.updated === 0,
  );
  if (identical) return { kind: 'identical', candidate: candidateSummary(identical.tree, identical.stats) };

  const actionable = evals.filter((e) => e.stats.matched > 0 && (e.stats.added > 0 || e.stats.updated > 0));
  actionable.sort(
    (a, b) =>
      b.stats.matched - a.stats.matched ||
      Number(Boolean(a.tree.meta.builtin)) - Number(Boolean(b.tree.meta.builtin)) ||
      b.stats.added + b.stats.updated - (a.stats.added + a.stats.updated) ||
      (b.tree.meta.updatedAt || 0) - (a.tree.meta.updatedAt || 0),
  );
  if (actionable.length) return { kind: 'match', candidate: candidateSummary(actionable[0].tree, actionable[0].stats) };

  const unchanged = evals.filter((e) => e.stats.matched > 0 && e.stats.added === 0 && e.stats.updated === 0);
  unchanged.sort(
    (a, b) => b.stats.matched - a.stats.matched || Number(Boolean(a.tree.meta.builtin)) - Number(Boolean(b.tree.meta.builtin)),
  );
  if (unchanged.length) return { kind: 'existing', candidate: candidateSummary(unchanged[0].tree, unchanged[0].stats) };

  return { kind: 'new' };
}

/* ---------- Manual record editing ---------- */

/**
 * Apply manual edits to one person in a tree and rebuild derived data
 * (parents, edges, places, branches, groups, meta and layout).
 * Throws a plain-language error when a value is not valid.
 */
export function updatePersonRecord(dataset: Dataset, personId: number, patch: PersonPatch = {}): Dataset {
  const sourcePeople = dataset.people || [];
  const existing = sourcePeople[personId];
  if (!existing) throw new Error('That person could not be found in this tree.');

  const people: Person[] = sourcePeople.map((p) => ({
    ...p,
    marriages: Array.isArray(p.marriages) ? p.marriages.map((m) => ({ ...m })) : [],
  }));
  const person = people[personId];
  const text = (value: unknown, max = 200): string => normalizeSpace(value).slice(0, max);
  const bool = (value: unknown): boolean => value === true || value === 'true' || value === 'yes' || value === 1;

  const name = text(patch.n, 160);
  if (!name) throw new Error('A name is required.');

  const yearField = (value: unknown, label: string): number => {
    const raw = String(value ?? '').trim();
    if (!raw || raw === '0') return 0;
    const number = Number(raw);
    if (!Number.isInteger(number) || number < 900 || number > 2100) {
      throw new Error(`${label} must be a whole year between 900 and 2100, or empty.`);
    }
    return number;
  };
  const by = yearField(patch.by, 'Birth year');
  const dy = yearField(patch.dy, 'Death year');

  const coordField = (value: unknown, label: string, limit: number): number | null => {
    const raw = String(value ?? '').trim();
    if (!raw) return null;
    const number = Number(raw.replace(',', '.'));
    if (!Number.isFinite(number) || Math.abs(number) > limit) {
      throw new Error(`${label} must be a number between -${limit} and ${limit}, or empty.`);
    }
    return round(number, 4);
  };

  const parentField = (value: unknown): number | null => {
    if (value == null || value === '' || value === 'none') return null;
    const id = Number(value);
    if (!Number.isInteger(id) || !people[id] || id === personId) throw new Error('Choose a valid parent, or leave it as not recorded.');
    return id;
  };
  const father = parentField(patch.f);
  const mother = parentField(patch.mo);
  const createsLoop = (candidate: number | null): boolean => {
    const seen = new Set<number>();
    const stack: Array<number | null> = [candidate];
    while (stack.length) {
      const id = stack.pop();
      if (id == null || seen.has(id)) continue;
      seen.add(id);
      if (id === personId) return true;
      const p = people[id];
      if (p) stack.push(p.f, p.mo);
    }
    return false;
  };
  if (father != null && createsLoop(father)) throw new Error('That father is a descendant of this person and would create a loop.');
  if (mother != null && createsLoop(mother)) throw new Error('That mother is a descendant of this person and would create a loop.');

  const placeCtx = createPlaceContext(dataset.places);
  const editedPlace = (labelRaw: unknown, latRaw: unknown, lonRaw: unknown, kind: string): { label: string; id: string | null } => {
    const label = cleanPlace(labelRaw);
    const hasText = normalizeSpace(labelRaw) !== '';
    const lower = kind.toLowerCase();
    if (hasText && !label) throw new Error(`The ${lower} place must be a town, county or country. Street-level text is not stored.`);
    const lat = coordField(latRaw, `${kind} latitude`, 90);
    const lon = coordField(lonRaw, `${kind} longitude`, 180);
    if ((lat == null) !== (lon == null)) throw new Error(`Add both latitude and longitude for the ${lower} place, or leave both empty.`);
    if (!label) return { label: '', id: null };
    const id = lat == null ? resolvePlace(placeCtx, label, NaN, NaN) : resolvePlace(placeCtx, label, lat, lon);
    return { label, id };
  };
  const birthPlace = editedPlace(patch.bp, patch.bLat, patch.bLon, 'Birth');
  const deathPlace = editedPlace(patch.dp, patch.dLat, patch.dLon, 'Death');

  person.n = name;
  person.bs = text(patch.bs, 120) || 'Unknown';
  person.by = by;
  person.dy = dy;
  person.living = bool(patch.living) && !dy;
  person.rel = text(patch.rel, 120);
  person.group = text(patch.group, 80) || 'Unclassified';
  person.direct = bool(patch.direct);
  const branchIds = new Set((dataset.branches || []).map((b) => b.id));
  const branch = patch.branch && branchIds.has(patch.branch) ? patch.branch : person.branch || 'archive';
  person.branch = branch;
  person.side = BUILTIN_SIDE_IDS.has(branch) ? branch : null;
  person.f = father;
  person.mo = mother;
  person.bd = text(patch.bd, 80);
  person.dd = text(patch.dd, 80);
  person.bp = birthPlace.label;
  person.bplace = birthPlace.id;
  person.dp = deathPlace.label;
  person.dplace = deathPlace.id;

  if (patch.ged !== undefined) {
    if (patch.ged == null) {
      person.ged = null;
    } else {
      const g = patch.ged;
      const next: GedRecord = {};
      for (const [key, max] of [
        ['given', 120],
        ['prefix', 120],
        ['suffix', 120],
        ['nickname', 120],
        ['marriedName', 120],
        ['sex', 12],
      ] as Array<['given' | 'prefix' | 'suffix' | 'nickname' | 'marriedName' | 'sex', number]>) {
        const value = text(g[key], max);
        if (value) next[key] = value;
      }
      const facts = (Array.isArray(g.facts) ? g.facts : [])
        .map((f) => ({
          label: text(f?.label, 60) || 'Fact',
          value: text(f?.value, 160),
          date: text(f?.date, 80),
          place: cleanPlace(f?.place),
        }))
        .filter((f) => f.value || f.date || f.place);
      if (facts.length) next.facts = facts;
      const notes = (Array.isArray(g.notes) ? g.notes : []).map((n) => normalizeSpace(n).slice(0, 3000)).filter(Boolean);
      if (notes.length) next.notes = notes;
      const sources = (Array.isArray(g.sources) ? g.sources : [])
        .map((s) => ({
          title: text(s?.title, 400),
          author: text(s?.author, 400),
          publication: text(s?.publication, 400),
          page: text(s?.page, 400),
          text: text(s?.text, 400),
        }))
        .filter((s) => s.title || s.author || s.publication || s.page || s.text);
      if (sources.length) next.sources = sources;
      person.ged = Object.keys(next).length ? next : null;
    }
  }

  if (Array.isArray(patch.marriages)) {
    const desired: Marriage[] = [];
    const seen = new Set<string>();
    for (const raw of patch.marriages) {
      const otherId = Number(raw?.personId);
      if (!Number.isInteger(otherId) || otherId === personId || !people[otherId]) continue;
      const entry = {
        personId: otherId,
        relation: text(raw?.relation, 40) || 'Marriage',
        date: text(raw?.date, 80),
        place: cleanPlace(raw?.place),
      };
      const key = `${entry.personId}|${entry.relation}|${entry.date}|${entry.place}`;
      if (seen.has(key)) continue;
      seen.add(key);
      desired.push(entry);
    }
    // Keep marriage links symmetrical: remove old reverse links, then add both sides.
    for (const other of people) {
      if (other.id === personId) continue;
      if ((other.marriages || []).some((m) => m.personId === personId)) {
        other.marriages = (other.marriages || []).filter((m) => m.personId !== personId);
      }
    }
    person.marriages = desired.map((entry) => {
      people[entry.personId].marriages!.push({ ...entry, personId });
      return { ...entry };
    });
  }

  // Branches: keep the list, refresh counts.
  const branches: WorkingBranch[] = (dataset.branches && dataset.branches.length ? dataset.branches : [{ ...ARCHIVE_BRANCH }]).map((b) => ({ ...b, count: 0 }));
  if (!branches.some((b) => b.id === 'archive')) branches.push({ ...ARCHIVE_BRANCH, count: 0 });
  const validBranchIds = new Set(branches.map((b) => b.id));
  for (const p of people) {
    if (!validBranchIds.has(p.branch)) {
      p.branch = 'archive';
      p.side = null;
    }
  }

  // Places: refresh counts, keep places that are still used.
  for (const place of placeCtx.places.values()) {
    place.births = 0;
    place.deaths = 0;
  }
  for (const p of people) {
    if (p.bplace) {
      const place = placeCtx.places.get(p.bplace);
      if (place) place.births += 1;
      else p.bplace = null;
    }
    if (p.dplace) {
      const place = placeCtx.places.get(p.dplace);
      if (place) place.deaths += 1;
      else p.dplace = null;
    }
  }
  const places = [...placeCtx.places.values()]
    .filter((p) => p.births + p.deaths > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      label: p.label || p.name,
      lat: p.lat,
      lon: p.lon,
      approximate: Boolean(p.approximate),
      births: p.births,
      deaths: p.deaths,
      total: p.births + p.deaths,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  // Edges and adjacency from parent references only.
  const edges: Edge[] = [];
  const adjacency = Array.from({ length: people.length }, () => new Set<number>());
  for (const p of people) {
    for (const [kind, parentIdValue] of [
      ['father', p.f],
      ['mother', p.mo],
    ] as Array<[string, number | null]>) {
      if (parentIdValue == null || parentIdValue === p.id || !people[parentIdValue]) continue;
      edges.push({ s: parentIdValue, t: p.id, kind });
      adjacency[p.id].add(parentIdValue);
      adjacency[parentIdValue].add(p.id);
    }
  }

  const groups = [...new Set(people.map((p) => p.group || 'Unclassified'))].sort((a, b) => a.localeCompare(b));
  const stories = dataset.stories || [];
  const meta = computeMeta({ existing: dataset, name: dataset.meta?.title || 'Family tree', sourceFiles: [], people, places, edges, branches, groups, stories, adjacency });
  for (const b of branches) b.count = people.filter((p) => p.branch === b.id).length;
  meta.branches = branches;
  buildLayout(people, edges, meta.yearMin, meta.yearMax);

  return { ...dataset, meta, branches, groups, people, places, edges, stories, land: dataset.land || builtinData.land };
}

/* ---------- Export ---------- */

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function datasetToCsv(dataset: Dataset): string {
  const placeById = new Map<string, Place>((dataset.places || []).map((p) => [p.id, p] as [string, Place]));
  const branchById = Object.fromEntries((dataset.branches || []).map((b) => [b.id, b])) as Record<string, Branch>;
  const lines = [CSV_COLUMNS.join(',')];
  for (const person of dataset.people || []) {
    const birthPlace = person.bplace ? placeById.get(person.bplace) : null;
    const deathPlace = person.dplace ? placeById.get(person.dplace) : null;
    const father = person.f != null ? dataset.people[person.f] : null;
    const mother = person.mo != null ? dataset.people[person.mo] : null;
    const branchName = person.branch === 'archive' ? 'Wider archive' : branchById[person.branch]?.name || '';
    const row = [
      person.id,
      person.n,
      person.bs === 'Unknown' ? '' : person.bs,
      person.by || '',
      person.dy || '',
      person.bd || '',
      person.dd || '',
      person.bp || '',
      person.dp || '',
      birthPlace ? birthPlace.lat : '',
      birthPlace ? birthPlace.lon : '',
      deathPlace ? deathPlace.lat : '',
      deathPlace ? deathPlace.lon : '',
      person.rel || '',
      person.living ? 'yes' : 'no',
      person.group || '',
      person.direct ? 'yes' : 'no',
      branchName,
      father ? father.n : '',
      mother ? mother.n : '',
      father ? father.id : '',
      mother ? mother.id : '',
    ];
    lines.push(row.map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function templateCsv() {
  return `\uFEFF${CSV_COLUMNS.join(',')}\r\n`;
}

export function fileBaseToName(fileName: unknown): string {
  const base = String(fileName || '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return base || 'New family tree';
}
