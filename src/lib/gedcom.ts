import { MAX_ROWS, cleanPlace, normalizeSpace, parseCoordinate } from './csv';
import type { ParsedPeople, ParsedPersonRecord, SpouseRef } from './csv';
import type { GedFact, GedRecord } from './types';

/*
 * GEDCOM import for family trees.
 *
 * Reads GEDCOM 5.5 / 5.5.1 files into the same record shape as the CSV reader,
 * so matching, merging and layout work the same way. No relationship is guessed:
 * a parent link is made only from HUSB/WIFE to CHIL inside a FAM record.
 *
 * GEDCOM holds more than a CSV: name parts, sex, christening, burial,
 * residences, occupations, notes, sources and marriages. Those details are
 * kept on each person under `ged` (and `spouseRefs`) and shown in profiles.
 */

interface GedcomLine {
  level: number;
  xref: string | null;
  tag: string;
  value: string;
}

interface GedcomNode {
  tag: string;
  xref: string | null;
  value: string;
  children: GedcomNode[];
}

const MONTHS = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/g;

const SKIP_TAGS = new Set([
  'NAME', 'SEX', 'BIRT', 'DEAT', 'FAMC', 'FAMS', 'NOTE', 'SOUR', 'OBJE', 'REFN', 'RIN', 'CHAN',
  '_UID', 'ALIA', 'ANCI', 'DESI', 'SUBM', 'AFN', 'RESN', 'CREA', 'UPDT', '_STAT', '_PHOTO',
]);

const FACT_LABELS: Record<string, string> = {
  CHR: 'Christening',
  BAPM: 'Baptism',
  BARM: 'Bar Mitzvah',
  BASM: 'Bat Mitzvah',
  BLES: 'Blessing',
  CONF: 'Confirmation',
  ADOP: 'Adoption',
  BURI: 'Burial',
  CREM: 'Cremation',
  RESI: 'Residence',
  OCCU: 'Occupation',
  EDUC: 'Education',
  RELI: 'Religion',
  PROP: 'Property',
  CENS: 'Census',
  EMIG: 'Emigration',
  IMMI: 'Immigration',
  GRAD: 'Graduation',
  RETI: 'Retirement',
  WILL: 'Will',
  PROB: 'Probate',
  NATI: 'Nationality',
  TITL: 'Title',
  ORDN: 'Ordination',
  CAST: 'Caste',
  DSCR: 'Description',
  IDNO: 'ID number',
  NCHI: 'Number of children',
  NMR: 'Number of marriages',
  SSN: 'Social Security number',
  MILI: 'Military service',
  _MILT: 'Military service',
  EVEN: 'Event',
  FACT: 'Fact',
};

const MAX_FACTS = 60;
const MAX_NOTES = 20;
const MAX_SOURCES = 30;
const LIMITS = { notes: 3000, sources: 400, place: 90, value: 160, date: 80 };

/* ---------- Text decoding ---------- */

export function decodeGedcomBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  // UTF-16 without a byte order mark: ASCII characters have a zero high byte.
  if (bytes.length >= 4 && bytes[0] !== 0 && bytes[1] === 0 && bytes[2] !== 0 && bytes[3] === 0) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function looksLikeGedcom(text: unknown): boolean {
  const source = String(text || '').replace(/^\uFEFF/, '').slice(0, 4000);
  return /^\s*0\s+(@[^@\r\n]+@\s+)?(HEAD|INDI|FAM|TRLR)\b/m.test(source);
}

/* ---------- Line tree ---------- */

function parseGedcomLines(text: string): { lines: GedcomLine[]; malformed: number } {
  const source = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines: GedcomLine[] = [];
  let malformed = 0;
  for (const raw of source.split('\n')) {
    if (!raw.trim()) continue;
    const match = /^\s*(\d+)\s+(?:(@[^@\s]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/.exec(raw);
    if (!match) {
      malformed += 1;
      continue;
    }
    const level = Number(match[1]);
    const tag = match[3].toUpperCase();
    const value = (match[4] ?? '').trim();
    if ((tag === 'CONT' || tag === 'CONC') && lines.length) {
      const prev = lines[lines.length - 1];
      if (tag === 'CONT') prev.value = `${prev.value}${prev.value ? ' ' : ''}${value}`;
      else prev.value = `${prev.value}${value}`;
      continue;
    }
    lines.push({ level, xref: match[2] || null, tag, value });
  }
  return { lines, malformed };
}

function buildNodes(lines: GedcomLine[], start: number, parentLevel: number): { nodes: GedcomNode[]; next: number } {
  const nodes: GedcomNode[] = [];
  let i = start;
  while (i < lines.length && lines[i].level > parentLevel) {
    const line = lines[i];
    const node: GedcomNode = { tag: line.tag, xref: line.xref, value: line.value, children: [] };
    const sub = buildNodes(lines, i + 1, line.level);
    node.children = sub.nodes;
    nodes.push(node);
    i = sub.next;
  }
  return { nodes, next: i };
}

const findChild = (node: GedcomNode | null | undefined, tag: string): GedcomNode | null =>
  node ? node.children.find((c) => c.tag === tag) || null : null;
const findChildren = (node: GedcomNode | null | undefined, tag: string): GedcomNode[] =>
  node ? node.children.filter((c) => c.tag === tag) : [];
function findDescendant(node: GedcomNode, tag: string): GedcomNode | null {
  for (const child of node.children) {
    if (child.tag === tag) return child;
    const deeper = findDescendant(child, tag);
    if (deeper) return deeper;
  }
  return null;
}

/* ---------- Field parsers ---------- */

interface ParsedName {
  name: string;
  given: string;
  surname: string;
  prefix: string;
  suffix: string;
  nickname: string;
}

function parseNameNode(node: GedcomNode | null): ParsedName {
  if (!node) return { name: '', given: '', surname: '', prefix: '', suffix: '', nickname: '' };
  const raw = normalizeSpace(node.value || '');
  const givn = normalizeSpace(findChild(node, 'GIVN')?.value || '');
  const surn = normalizeSpace(findChild(node, 'SURN')?.value || '');
  const prefix = normalizeSpace(findChild(node, 'NPFX')?.value || '');
  const suffix = normalizeSpace(findChild(node, 'NSFX')?.value || '');
  const nickname = normalizeSpace(findChild(node, 'NICK')?.value || '').replace(/^["'“”]+|["'“”]+$/g, '');

  if (/\/[^/]*\//.test(raw)) {
    const surnames: string[] = [];
    const others: string[] = [];
    raw.split('/').forEach((part, index) => {
      const text = normalizeSpace(part);
      if (!text) return;
      if (index % 2 === 1) surnames.push(text);
      else others.push(text);
    });
    const given = others.join(' ') || givn;
    const surname = surnames.join(' ') || surn;
    return { name: normalizeSpace(`${given} ${surname}`), given, surname, prefix, suffix, nickname };
  }

  const name = raw || normalizeSpace(`${givn} ${surn}`);
  return { name, given: raw ? raw : givn, surname: surn, prefix, suffix, nickname };
}

function parseGedcomDate(raw: unknown): { year: number; date: string } {
  const text = normalizeSpace(raw);
  if (!text) return { year: 0, date: '' };
  const cleaned = text
    .replace(/^(?:ABT|ABOUT|EST|ESTIMATED|CAL|CALCULATED|INT)\s+/i, '')
    .replace(/^(?:BET|BETWEEN)\s+/i, '')
    .replace(/\s+(?:AND|TO)\s+.*$/i, '')
    .replace(/^FROM\s+/i, '')
    .replace(/^TO\s+/i, '')
    .trim();
  const match = cleaned.match(/(?:^|\D)(\d{3,4})(?:\D|$)/);
  let year = 0;
  if (match) {
    const value = Number(match[1]);
    if (value >= 900 && value <= 2100) year = value;
  }
  const display = text.replace(MONTHS, (m) => m[0] + m.slice(1).toLowerCase()).slice(0, LIMITS.date);
  return { year, date: display };
}

function parseGedcomCoord(raw: unknown, limit: number): number | null {
  const compact = normalizeSpace(raw).replace(/\s+/g, '');
  if (!compact) return null;
  const lead = /^([NSEW])([-+]?\d+(?:[.,]\d+)?)$/i.exec(compact);
  const text = lead ? `${lead[2]}${lead[1]}` : compact;
  return parseCoordinate(text, limit);
}

interface GedcomEvent {
  date: { year: number; date: string };
  place: string;
  lat: number | null;
  lon: number | null;
}

function readEvent(node: GedcomNode | null): GedcomEvent | null {
  if (!node) return null;
  const date = parseGedcomDate(findChild(node, 'DATE')?.value || '');

  let placeRaw = findChild(node, 'PLAC')?.value || '';
  const addr = findChild(node, 'ADDR');
  if (!normalizeSpace(placeRaw) && addr) {
    const parts = ['CITY', 'STAE', 'CTRY']
      .map((t) => findChild(addr, t)?.value)
      .map((v) => normalizeSpace(v))
      .filter(Boolean);
    placeRaw = parts.length ? parts.join(', ') : addr.value;
  }

  const lat = parseGedcomCoord(findDescendant(node, 'LATI')?.value, 90);
  const lon = parseGedcomCoord(findDescendant(node, 'LONG')?.value, 180);
  const hasCoords = lat != null && lon != null;

  return {
    date,
    place: cleanPlace(placeRaw),
    lat: hasCoords ? lat : null,
    lon: hasCoords ? lon : null,
  };
}

const humanTag = (tag: string): string => {
  const label = FACT_LABELS[tag];
  if (label) return label;
  const text = tag.replace(/^_/, '').replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/* ---------- Main parser ---------- */

export function parseGedcomText(text: string): ParsedPeople {
  const source = String(text || '').replace(/^\uFEFF/, '');
  if (!/\S/.test(source)) throw new Error('The file is empty.');

  const { lines, malformed } = parseGedcomLines(source);
  if (!lines.length) throw new Error('No GEDCOM lines were found. Check that this is a GEDCOM file.');

  const top = buildNodes(lines, 0, -1).nodes;
  const indis = top.filter((n) => n.tag === 'INDI');
  const fams = top.filter((n) => n.tag === 'FAM');
  if (!indis.length) throw new Error('No people (INDI records) were found in this GEDCOM file.');
  if (indis.length > MAX_ROWS) {
    throw new Error(`This file has ${indis.length.toLocaleString('en-GB')} people. The limit is ${MAX_ROWS.toLocaleString('en-GB')} lives per file.`);
  }

  // Shared NOTE and SOUR records live at the top level.
  const noteStore = new Map<string, string>();
  const sourceStore = new Map<string, { title: string; author: string; publication: string }>();
  for (const node of top) {
    const xref = node.xref ? node.xref.replace(/@/g, '') : '';
    if (!xref) continue;
    if (node.tag === 'NOTE') noteStore.set(xref, normalizeSpace(node.value));
    if (node.tag === 'SOUR') {
      sourceStore.set(xref, {
        title: normalizeSpace(findChild(node, 'TITL')?.value || node.value).slice(0, LIMITS.sources),
        author: normalizeSpace(findChild(node, 'AUTH')?.value || '').slice(0, LIMITS.sources),
        publication: normalizeSpace(findChild(node, 'PUBL')?.value || '').slice(0, LIMITS.sources),
      });
    }
  }

  const records: ParsedPersonRecord[] = [];
  const byXref = new Map<string, ParsedPersonRecord>();
  let unnamed = 0;
  const currentYear = new Date().getFullYear();

  for (let i = 0; i < indis.length; i++) {
    const indi = indis[i];
    const xref = indi.xref ? indi.xref.replace(/@/g, '') : '';

    // Use the first NAME node, preferring one that is not marked as a married name.
    const nameNodes = findChildren(indi, 'NAME');
    const primaryName = nameNodes.find((n) => (findChild(n, 'TYPE')?.value || '').toLowerCase() !== 'married') || nameNodes[0] || null;
    const marriedNameNode = nameNodes.find((n) => (findChild(n, 'TYPE')?.value || '').toLowerCase() === 'married') || null;
    const nameInfo = parseNameNode(primaryName);
    if (!nameInfo.name) {
      unnamed += 1;
      continue;
    }
    const marriedName = marriedNameNode ? parseNameNode(marriedNameNode).name : '';

    const birthNode = findChild(indi, 'BIRT') || findChild(indi, 'CHR');
    const birth = readEvent(birthNode);
    const deathNode = findChild(indi, 'DEAT');
    const death = readEvent(deathNode);
    const hasDeath = Boolean(deathNode || findChild(indi, 'BURI'));
    const birthYear = birth?.date.year || 0;
    const deathYear = death?.date.year || 0;
    // GEDCOM leaves DEAT out for living people. Treat a missing death as
    // "living" only when the person has no old birth year.
    const living = !hasDeath && (!birthYear || birthYear >= currentYear - 110);
    const livingProvided = hasDeath || living;

    const sex = normalizeSpace(findChild(indi, 'SEX')?.value || '').toUpperCase().slice(0, 12);

    // Everything else recorded on the person: events and attributes.
    const facts: GedFact[] = [];
    const factKeys = new Set<string>();
    const addFact = (fact: { label?: unknown; value?: unknown; date?: unknown; place?: unknown }): void => {
      if (facts.length >= MAX_FACTS) return;
      const clean: GedFact = {
        label: normalizeSpace(fact.label).slice(0, 60),
        value: normalizeSpace(fact.value || '').slice(0, LIMITS.value),
        date: normalizeSpace(fact.date || '').slice(0, LIMITS.date),
        place: cleanPlace(fact.place || '').slice(0, LIMITS.place),
      };
      if (!clean.value && !clean.date && !clean.place) return;
      const key = JSON.stringify(clean);
      if (factKeys.has(key)) return;
      factKeys.add(key);
      facts.push(clean);
    };

    if (deathNode) {
      const cause = normalizeSpace(findChild(deathNode, 'CAUS')?.value || '');
      const age = normalizeSpace(findChild(deathNode, 'AGE')?.value || '');
      if (cause) addFact({ label: 'Cause of death', value: cause });
      if (age) addFact({ label: 'Age at death', value: age });
    }

    for (const child of indi.children) {
      if (SKIP_TAGS.has(child.tag)) continue;
      let label = humanTag(child.tag);
      if (child.tag === 'EVEN' || child.tag === 'FACT') {
        const type = normalizeSpace(findChild(child, 'TYPE')?.value || '');
        if (type) label = type;
      }
      const event = readEvent(child);
      addFact({
        label,
        value: child.value,
        date: event?.date.date || '',
        place: event?.place || '',
      });
    }

    // Notes, including links to shared NOTE records.
    const notes = [];
    const noteKeys = new Set();
    for (const noteNode of findChildren(indi, 'NOTE')) {
      const rawValue = normalizeSpace(noteNode.value || '');
      const isPointer = /^@[^@]+@$/.test(rawValue);
      const ref = rawValue.replace(/@/g, '').trim();
      const text = isPointer ? noteStore.get(ref) || '' : rawValue || noteStore.get(ref) || '';
      const clean = text.slice(0, LIMITS.notes);
      if (clean && !noteKeys.has(clean)) {
        noteKeys.add(clean);
        notes.push(clean);
      }
      if (notes.length >= MAX_NOTES) break;
    }

    // Sources and citations, including links to shared SOUR records.
    const sources = [];
    const sourceKeys = new Set();
    for (const sourceNode of findChildren(indi, 'SOUR')) {
      const raw = normalizeSpace(sourceNode.value || '');
      const ref = raw.replace(/@/g, '').trim();
      const shared = /^@.*@$/.test(raw) ? sourceStore.get(ref) : null;
      const entry = {
        title: (shared?.title || (!/^@.*@$/.test(raw) ? raw : '') || ref).slice(0, LIMITS.sources),
        author: (shared?.author || '').slice(0, LIMITS.sources),
        publication: (shared?.publication || '').slice(0, LIMITS.sources),
        page: normalizeSpace(findChild(sourceNode, 'PAGE')?.value || '').slice(0, LIMITS.sources),
        text: normalizeSpace(findDescendant(sourceNode, 'TEXT')?.value || '').slice(0, LIMITS.sources),
      };
      const key = JSON.stringify(entry);
      if (sourceKeys.has(key)) continue;
      sourceKeys.add(key);
      sources.push(entry);
      if (sources.length >= MAX_SOURCES) break;
    }

    const gebDetails: GedRecord = {};
    if (nameInfo.given && nameInfo.given !== nameInfo.name) gebDetails.given = nameInfo.given.slice(0, LIMITS.value);
    if (nameInfo.prefix) gebDetails.prefix = nameInfo.prefix.slice(0, LIMITS.value);
    if (nameInfo.suffix) gebDetails.suffix = nameInfo.suffix.slice(0, LIMITS.value);
    if (nameInfo.nickname) gebDetails.nickname = nameInfo.nickname.slice(0, LIMITS.value);
    if (marriedName) gebDetails.marriedName = marriedName.slice(0, LIMITS.value);
    if (sex) gebDetails.sex = sex;
    if (facts.length) gebDetails.facts = facts;
    if (notes.length) gebDetails.notes = notes;
    if (sources.length) gebDetails.sources = sources;

    const record: ParsedPersonRecord = {
      _row: i + 1,
      _sid: xref || `__indi${i + 1}`,
      _explicitId: Boolean(xref),
      n: nameInfo.name,
      bs: nameInfo.surname,
      by: birthYear,
      dy: deathYear,
      bd: birth?.date.date || '',
      dd: death?.date.date || '',
      rel: '',
      living,
      livingProvided,
      group: '',
      direct: false,
      directProvided: false,
      sideRaw: '',
      bp: birth?.place || '',
      dp: death?.place || '',
      bLat: birth?.lat ?? null,
      bLon: birth?.lon ?? null,
      dLat: death?.lat ?? null,
      dLon: death?.lon ?? null,
      fatherRefs: [],
      motherRefs: [],
      spouseRefs: [],
      ged: Object.keys(gebDetails).length ? gebDetails : null,
    };
    records.push(record);
    if (xref && !byXref.has(xref)) byXref.set(xref, record);
  }

  const refOf = (node: GedcomNode | null): string => (node?.value || '').replace(/@/g, '').trim();
  const marriageEvents = (fam: GedcomNode): Array<{ relation: string; date: string; place: string }> => {
    const events: Array<{ relation: string; date: string; place: string }> = [];
    const marr = findChild(fam, 'MARR');
    if (marr) {
      const ev = readEvent(marr);
      if (ev) events.push({ relation: 'Marriage', date: ev.date.date, place: ev.place });
    }
    const marriageTags: Array<[string, string]> = [
      ['DIV', 'Divorce'],
      ['DIVF', 'Divorce filed'],
      ['ENGA', 'Engagement'],
      ['MARB', 'Marriage banns'],
      ['MARC', 'Marriage contract'],
    ];
    for (const [tag, relation] of marriageTags) {
      const node = findChild(fam, tag);
      if (!node) continue;
      const ev = readEvent(node);
      if (ev) events.push({ relation, date: ev.date.date, place: ev.place });
    }
    if (!marr && !events.length) events.push({ relation: 'Marriage', date: '', place: '' });
    return events;
  };

  let familyLinks = 0;
  let marriageCount = 0;
  for (const fam of fams) {
    const father = refOf(findChild(fam, 'HUSB'));
    const mother = refOf(findChild(fam, 'WIFE'));
    for (const childNode of findChildren(fam, 'CHIL')) {
      const childRef = refOf(childNode);
      const child = byXref.get(childRef);
      if (!child) continue;
      if (father && father !== childRef && byXref.has(father) && !child.fatherRefs.includes(father)) {
        child.fatherRefs.push(father);
        familyLinks += 1;
      }
      if (mother && mother !== childRef && byXref.has(mother) && !child.motherRefs.includes(mother)) {
        child.motherRefs.push(mother);
        familyLinks += 1;
      }
    }
    const husband = byXref.get(father);
    const wife = byXref.get(mother);
    if (husband && wife && father !== mother) {
      const husbandSpouses: SpouseRef[] = husband.spouseRefs ?? [];
      const wifeSpouses: SpouseRef[] = wife.spouseRefs ?? [];
      for (const event of marriageEvents(fam)) {
        const key = `${event.relation}|${event.date}|${event.place}`;
        if (!husbandSpouses.some((s) => s.ref === mother && `${s.relation}|${s.date}|${s.place}` === key)) {
          husbandSpouses.push({ ref: mother, ...event });
          marriageCount += 1;
        }
        if (!wifeSpouses.some((s) => s.ref === father && `${s.relation}|${s.date}|${s.place}` === key)) {
          wifeSpouses.push({ ref: father, ...event });
          marriageCount += 1;
        }
      }
    }
  }

  const warnings: string[] = [];
  if (unnamed) warnings.push(`${unnamed.toLocaleString('en-GB')} person record${unnamed === 1 ? '' : 's'} had no name and ${unnamed === 1 ? 'was' : 'were'} skipped.`);
  if (malformed) warnings.push(`${malformed.toLocaleString('en-GB')} line${malformed === 1 ? '' : 's'} could not be read and ${malformed === 1 ? 'was' : 'were'} skipped.`);
  if (familyLinks === 0) warnings.push('No family links (FAM records with parents and children) were found, so every life will appear as an unlinked star.');
  warnings.push('GEDCOM files do not hold family-line branches, so lives start in the Wider archive. Use a CSV to assign branches.');
  if (/^\s*1\s+CHAR\s+ANSEL\b/im.test(source)) warnings.push('This file uses the old ANSEL character set. Some accented letters may not show correctly.');

  return {
    records,
    columns: {
      hasParentColumns: familyLinks > 0,
      hasPlaces: records.some((r) => r.bp || r.dp),
      hasYears: records.some((r) => r.by || r.dy),
      hasLivingColumn: false,
    },
    warnings,
    stats: {
      fileRows: indis.length,
      people: records.length,
      blankRows: unnamed,
      duplicatesIgnored: 0,
      families: fams.length,
      marriages: marriageCount,
    },
  };
}
