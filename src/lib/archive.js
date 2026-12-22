import builtinData from '../data/archive.json';

/*
 * The active archive is loaded before the app renders (see main.jsx), so every
 * view can treat these as ordinary module values. hydrateArchive() replaces
 * them in place when the visitor switches to another tree.
 */
export let meta;
export let people;
export let places;
export let edges;
export let stories;
export let branches;
export let groups;
export let land;

export let YEAR_MIN;
export let YEAR_MAX;
export let PRESENT;

export let branchById;
export let peopleById;
export let placeById;

export let ERAS;
export let eraById;
export let childrenByParent;
export let rawChildrenByParent;
export let siblingsByPerson;
export let storiesByPerson;

export const ARCHIVE_BRANCH = { id: 'archive', name: 'Wider archive', colour: '#8E93B8' };

function makeEras(yearMin, yearMax) {
  const eras = [
    {
      id: 'all',
      label: 'All time',
      range: `${yearMin}–${yearMax}`,
      name: 'All time',
      start: yearMin,
      end: yearMax,
      anchor: Math.min(Math.max(1850, yearMin), yearMax),
    },
  ];
  const add = (id, label, name, start, end, anchor) => {
    if (Math.min(end, yearMax) < Math.max(start, yearMin)) return;
    eras.push({ id, label, range: `${Math.max(start, yearMin)}–${Math.min(end, yearMax)}`, name, start, end, anchor: Math.min(Math.max(anchor, start), Math.min(end, yearMax)) });
  };
  add('pre1700', 'Before 1700', 'Before 1700', yearMin, 1699, 1600);
  add('1700', '1700s', '18th century', 1700, 1799, 1750);
  add('1800', '1800s', '19th century', 1800, 1899, 1850);
  add('1900', '1900s', '20th century', 1900, 1999, 1950);
  add('2000', '2000s', '21st century', 2000, yearMax, 2010);
  return eras;
}

export function hydrateArchive(data) {
  meta = data.meta;
  people = data.people || [];
  places = data.places || [];
  edges = (data.edges || []).filter((e) => people[e.s] && people[e.t]);
  stories = data.stories || [];
  branches = data.branches && data.branches.length ? [...data.branches] : [{ ...ARCHIVE_BRANCH }];
  if (!branches.some((b) => b.id === 'archive')) branches.push({ ...ARCHIVE_BRANCH, count: 0 });
  groups = data.groups || [];
  land = data.land || builtinData.land;

  YEAR_MIN = Number.isFinite(meta.yearMin) ? meta.yearMin : 1040;
  YEAR_MAX = Number.isFinite(meta.yearMax) ? meta.yearMax : 2026;
  PRESENT = YEAR_MAX;

  branchById = Object.fromEntries(branches.map((b) => [b.id, b]));
  peopleById = new Map(people.map((p) => [p.id, p]));
  placeById = new Map(places.map((p) => [p.id, p]));

  ERAS = makeEras(YEAR_MIN, YEAR_MAX);
  eraById = Object.fromEntries(ERAS.map((e) => [e.id, e]));

  childrenByParent = new Map();
  for (const edge of edges) {
    if (!childrenByParent.has(edge.s)) childrenByParent.set(edge.s, []);
    childrenByParent.get(edge.s).push(edge.t);
  }

  rawChildrenByParent = new Map();
  for (const p of people) {
    for (const key of ['f', 'mo']) {
      if (p[key] == null) continue;
      if (!rawChildrenByParent.has(p[key])) rawChildrenByParent.set(p[key], []);
      rawChildrenByParent.get(p[key]).push(p.id);
    }
  }

  siblingsByPerson = new Map();
  for (const p of people) {
    if (p.f == null && p.mo == null) continue;
    const set = new Set();
    for (const parentId of [p.f, p.mo]) {
      if (parentId == null) continue;
      for (const childId of rawChildrenByParent.get(parentId) || []) {
        if (childId !== p.id) set.add(childId);
      }
    }
    if (set.size) siblingsByPerson.set(p.id, [...set].sort((a, b) => (people[a].by || 9999) - (people[b].by || 9999)));
  }

  storiesByPerson = new Map();
  for (const story of stories) {
    if (story.personId == null) continue;
    if (!storiesByPerson.has(story.personId)) storiesByPerson.set(story.personId, []);
    storiesByPerson.get(story.personId).push(story);
  }

  return data;
}

hydrateArchive(builtinData);

/* ---------- Time helpers ---------- */

export function isLivingNow(p) {
  return Boolean(p.living && !p.dy);
}

export function deathYearFor(p) {
  if (p.dy > 0) return p.dy;
  if (p.living) return YEAR_MAX;
  return null;
}

/** True only when the recorded dates support the person being alive in the year. */
export function aliveInYear(p, year) {
  if (!p.by || p.by > year) return false;
  const end = deathYearFor(p);
  if (end == null) return false;
  return end >= year;
}

export function aliveInEra(p, eraId) {
  if (eraId === 'all') return true;
  const era = eraById[eraId];
  if (!era || !p.by || p.by > era.end) return false;
  const end = deathYearFor(p);
  if (end == null) return false;
  return end >= era.start;
}

/** The shared temporal filter. A specific year takes priority over an era. */
export function matchesPeriod(p, eraId, year) {
  if (year != null) return aliveInYear(p, year);
  if (eraId && eraId !== 'all') return aliveInEra(p, eraId);
  return true;
}

export function periodLabel(eraId, year) {
  if (year != null) return `Alive in ${year}`;
  const era = eraById[eraId];
  return !era || era.id === 'all' ? 'All time' : `${era.label} · ${era.range}`;
}

export function periodRange(eraId, year) {
  if (year != null) return [year, year];
  const era = eraById[eraId];
  return !era || era.id === 'all' ? [YEAR_MIN, YEAR_MAX] : [era.start, era.end];
}

/** A range of years for which a lifespan line is truthful, or null. */
export function lifeRange(p) {
  if (!p.by) return null;
  const end = deathYearFor(p);
  if (end == null || end < p.by) return null;
  return [p.by, end];
}

export function lifespanLabel(p) {
  if (p.by && p.dy) return `${p.by}–${p.dy}`;
  if (p.by && p.living) return `b. ${p.by}`;
  if (p.by) return `b. ${p.by}`;
  if (p.dy) return `d. ${p.dy}`;
  return 'Dates unknown';
}

export function lifeSummary(p) {
  if (p.by && p.dy) {
    const years = p.dy - p.by;
    if (years <= 0) return 'Lived less than a year';
    return `Lived ${years} ${years === 1 ? 'year' : 'years'}`;
  }
  if (p.by && p.living) return 'Living';
  if (p.by) return 'Death year not recorded';
  if (p.living) return 'Living · birth year not recorded';
  return 'Dates not recorded';
}

export function exactBirth(p) {
  return p.bd || (p.by ? String(p.by) : 'Not recorded');
}

export function exactDeath(p) {
  if (p.dd) return p.dd;
  if (p.dy) return String(p.dy);
  return p.living ? 'Living' : 'Not recorded';
}

export function generationOf(p, targetYear = null) {
  if (!p.by) return null;
  const around = targetYear == null ? 1900 : targetYear;
  return Math.max(1, Math.floor((around - p.by) / 28) + 1);
}

/* ---------- Relationship helpers ---------- */

export function parentsOf(id) {
  const p = peopleById.get(id);
  if (!p) return [];
  const out = [];
  if (p.f != null && peopleById.has(p.f)) out.push({ person: peopleById.get(p.f), kind: 'father' });
  if (p.mo != null && peopleById.has(p.mo)) out.push({ person: peopleById.get(p.mo), kind: 'mother' });
  return out;
}

export function childrenOf(id) {
  const ids = new Set([...(childrenByParent.get(id) || []), ...(rawChildrenByParent.get(id) || [])]);
  return [...ids].sort((a, b) => (people[a].by || 9999) - (people[b].by || 9999)).map((childId) => ({ person: people[childId], kind: 'child' }));
}

export function siblingsOf(id) {
  return (siblingsByPerson.get(id) || []).map((sid) => ({ person: people[sid], kind: 'sibling' }));
}

function walk(id, next) {
  const seen = new Set();
  const out = new Map();
  let frontier = [id];
  let depth = 0;
  while (frontier.length && depth < 40) {
    depth += 1;
    const nextFrontier = [];
    for (const current of frontier) {
      for (const nxt of next(current)) {
        if (nxt === id || seen.has(nxt)) continue;
        seen.add(nxt);
        out.set(nxt, depth);
        nextFrontier.push(nxt);
      }
    }
    frontier = nextFrontier;
  }
  return out;
}

export function ancestorsOf(id) {
  return walk(id, (current) => {
    const p = peopleById.get(current);
    return p ? [p.f, p.mo].filter((x) => x != null) : [];
  });
}

export function descendantsOf(id) {
  return walk(id, (current) => rawChildrenByParent.get(current) || []);
}

export function relativesOf(id) {
  const p = peopleById.get(id);
  if (!p) return { parents: [], children: [], siblings: [], ancestors: [], descendants: [], focusIds: new Set([id]), edges: [] };
  const parents = parentsOf(id);
  const children = childrenOf(id);
  const siblings = siblingsOf(id);
  const ancestors = ancestorsOf(id);
  const descendants = descendantsOf(id);
  const focusIds = new Set([id]);
  for (const item of [...parents, ...children, ...siblings]) focusIds.add(item.person.id);
  for (const anc of ancestors.keys()) focusIds.add(anc);
  for (const desc of descendants.keys()) focusIds.add(desc);
  const highlightEdges = [];
  for (const edge of edges) {
    if (!focusIds.has(edge.s) || !focusIds.has(edge.t)) continue;
    // Keep the selected person's own links plus the ancestor/descendant chains
    // and sibling-to-parent links. This avoids lighting unrelated cousin branches.
    const touchesSelected = edge.s === id || edge.t === id;
    const ancestorLink = ancestors.has(edge.s) && ancestors.has(edge.t);
    const descendantLink = descendants.has(edge.s) && descendants.has(edge.t);
    const siblingLink = siblings.some((s) => s.person.id === edge.t) || siblings.some((s) => s.person.id === edge.s);
    if (touchesSelected || ancestorLink || descendantLink || siblingLink) highlightEdges.push(edge);
  }
  return { parents, children, siblings, ancestors, descendants, focusIds, highlightEdges };
}

export function connectionCount(p) {
  return (rawChildrenByParent.get(p.id)?.length || 0) + (p.f != null ? 1 : 0) + (p.mo != null ? 1 : 0);
}

export function isConnected(p) {
  return rawChildrenByParent.has(p.id) || p.f != null || p.mo != null;
}

export function completenessLabel(p) {
  if (isConnected(p)) {
    if (p.f != null || p.mo != null) return 'Parent link recorded';
    return 'Linked through a recorded child';
  }
  return 'No recorded parent or child link yet';
}

/* ---------- Formatting ---------- */

export function num(n) {
  return Number(n).toLocaleString('en-GB');
}

export function branchOf(p) {
  return branchById[p.branch] || branchById.archive;
}

export function branchName(id) {
  return (branchById[id] || branchById.archive).name;
}

export function initials(name) {
  return String(name || '?')
    .replace(/\(.*?\)/g, ' ')
    .replace(/"/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(born|of|the)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export function firstStoryFor(p) {
  return storiesByPerson.get(p.id)?.[0] || null;
}

export function personStoryMeta(story) {
  const p = story.personId != null ? peopleById.get(story.personId) : null;
  return p ? { ...p, story } : null;
}

/* ---------- Search ---------- */

function searchableText(p) {
  const ged = p.ged
    ? [
        p.ged.given,
        p.ged.nickname,
        p.ged.marriedName,
        ...(p.ged.facts || []).flatMap((f) => [f.label, f.value, f.date, f.place]),
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  return `${p.n} ${p.bs} ${p.rel} ${p.bp} ${p.dp} ${p.by || ''} ${p.dy || ''} ${p.group} ${ged}`.toLowerCase();
}

export function quickSearch(query, limit = 8) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  const scored = [];
  for (const p of people) {
    const hay = searchableText(p);
    if (!tokens.every((token) => hay.includes(token))) continue;
    const name = p.n.toLowerCase();
    let score = 0;
    if (name === q) score += 120;
    else if (name.startsWith(q)) score += 80;
    else if (name.includes(q)) score += 50;
    if (p.rel.toLowerCase().includes(q)) score += 14;
    if (p.bp.toLowerCase().includes(q) || p.dp.toLowerCase().includes(q)) score += 10;
    if (String(p.by) === q || String(p.dy) === q) score += 12;
    if (p.direct) score += 6;
    if (isConnected(p)) score += 4;
    if (p.by) score -= Math.max(0, (2026 - p.by) / 5000);
    scored.push([score, p]);
  }
  scored.sort((a, b) => b[0] - a[0] || (a[1].by || 9999) - (b[1].by || 9999));
  return scored.slice(0, limit).map(([, p]) => p);
}

export function filterPeople({ query = '', branch = 'all', group = 'all', status = 'all', direct = 'all', year = '', yearScope = 'any', era = 'all' }) {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const yearNum = year.trim() === '' ? null : Number(year);
  const validYear = yearNum != null && Number.isFinite(yearNum) ? yearNum : null;
  const out = [];
  for (const p of people) {
    if (branch !== 'all' && p.branch !== branch) continue;
    if (group !== 'all' && p.group !== group) continue;
    if (status === 'living' && !p.living) continue;
    if (status === 'deceased' && p.living) continue;
    if (direct === 'direct' && !p.direct) continue;
    if (direct === 'wider' && p.direct) continue;
    if (direct === 'connected' && !isConnected(p)) continue;
    if (direct === 'unlinked' && isConnected(p)) continue;
    if (validYear != null) {
      if (yearScope === 'born' && p.by !== validYear) continue;
      if (yearScope === 'died' && p.dy !== validYear) continue;
      if (yearScope === 'any' && p.by !== validYear && p.dy !== validYear) continue;
    }
    if (era !== 'all' && !aliveInEra(p, era)) continue;
    if (tokens.length) {
      const hay = searchableText(p);
      if (!tokens.every((t) => hay.includes(t))) continue;
    }
    out.push(p);
  }
  return out;
}

export function sortPeople(list, sort = 'relevance') {
  const copy = [...list];
  if (sort === 'oldest') copy.sort((a, b) => (a.by || 99999) - (b.by || 99999) || a.n.localeCompare(b.n));
  else if (sort === 'newest') copy.sort((a, b) => (b.by || -1) - (a.by || -1) || a.n.localeCompare(b.n));
  else if (sort === 'name') copy.sort((a, b) => a.n.localeCompare(b.n));
  else if (sort === 'connections') copy.sort((a, b) => connectionCount(b) - connectionCount(a) || (a.by || 99999) - (b.by || 99999));
  return copy;
}

/* ---------- Distance ---------- */

export function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/* ---------- Story mentions ---------- */

export function mentionPeople(story) {
  return (story.mentions || []).map((id) => peopleById.get(id)).filter(Boolean);
}
