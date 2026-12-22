/**
 * Build the fictional demo dataset in src/data/archive.json.
 *
 * Every person, date, place and story here is invented for demonstration.
 * The world map outlines come from src/data/land.json (public geography only).
 *
 * Deterministic: the same seed always produces the same dataset.
 * Run: node scripts/build-demo-data.mjs  (or: npm run data)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const landPath = path.join(root, 'src', 'data', 'land.json');
const outPath = path.join(root, 'src', 'data', 'archive.json');
const land = JSON.parse(fs.readFileSync(landPath, 'utf8'));

const YEAR_MIN = 1700;
const YEAR_MAX = 2026;
const SPAN_END = 2026;

const COLOURS = {
  a: '#E8B56A',
  b: '#E17C5B',
  c: '#79A7FF',
  d: '#6FD1BD',
  archive: '#8E93B8',
};
const BRANCH_NAMES = {
  a: 'Ashdown',
  b: 'Briarwood',
  c: 'Calder',
  d: 'Dunmore',
  archive: 'Wider archive',
};
const BRANCH_IDS = ['a', 'b', 'c', 'd'];
const GROUPS = ['Aunts, uncles and others', 'By marriage', 'Cousins', 'Direct line and close family'];

/* ---------- Seeded random ---------- */

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(0x0d3a0d3a);
const pick = (list) => list[Math.floor(rng() * list.length)];
const between = (min, max) => min + Math.floor(rng() * (max - min + 1));
const round = (n, digits = 3) => Number(n.toFixed(digits));

/* ---------- Invented names ---------- */

const MALE = [
  'Arthur', 'Edmund', 'Walter', 'Harold', 'Henry', 'Thomas', 'Edward', 'George', 'Frederick', 'Albert',
  'Samuel', 'Joseph', 'Charles', 'William', 'James', 'Peter', 'Daniel', 'Andrew', 'Kenneth', 'Robert',
  'Richard', 'Stephen', 'Martin', 'Colin', 'Graham', 'Philip', 'Hugh', 'Simon', 'Owen', 'Nathan',
  'Elias', 'Silas', 'Isaac', 'Jacob', 'Levi', 'Miles', 'Rufus', 'Amos', 'Caleb', 'Josiah',
  'Barnaby', 'Cedric', 'Desmond', 'Edwin', 'Frank', 'Gilbert', 'Horace', 'Ivor', 'Jasper', 'Lionel',
  'Maurice', 'Norman', 'Oliver', 'Percy', 'Reginald', 'Stanley', 'Theodore', 'Victor', 'Wilfred', 'Alfred',
  'Bertram', 'Clifford', 'Douglas', 'Ernest', 'Felix', 'Gordon', 'Herbert', 'Julian', 'Leonard', 'Malcolm',
];
const FEMALE = [
  'Edith', 'Margaret', 'Ruth', 'Annie', 'Clara', 'Emily', 'Florence', 'Grace', 'Hannah', 'Ida',
  'Jane', 'Kate', 'Lucy', 'Mabel', 'Nora', 'Olive', 'Pearl', 'Rose', 'Sarah', 'Alice',
  'Beatrice', 'Cecily', 'Dorothy', 'Eleanor', 'Frances', 'Gertrude', 'Harriet', 'Iris', 'Josephine', 'Lillian',
  'Martha', 'Nellie', 'Phoebe', 'Rachel', 'Sylvia', 'Tessa', 'Vera', 'Winifred', 'Ada', 'Beryl',
  'Constance', 'Dora', 'Evelyn', 'Faye', 'Gladys', 'Hilda', 'Irene', 'Julia', 'Lydia', 'Marian',
  'Nadia', 'Opal', 'Priscilla', 'Rosalind', 'Stella', 'Violet', 'Willa', 'Zoe', 'Agnes', 'Blanche',
  'Celia', 'Daphne', 'Elsie', 'Fanny', 'Gwendolyn', 'Hetty', 'Isabel', 'Jessie', 'Kitty', 'Lorna',
];
const MIDDLE_M = ['James', 'John', 'Thomas', 'William', 'Henry', 'Edward', 'Charles', 'George', 'Arthur', 'Albert', 'Frederick', 'Peter', 'Robert', 'Richard', 'Stephen', 'Francis'];
const MIDDLE_F = ['Mary', 'Ann', 'Elizabeth', 'Rose', 'Grace', 'May', 'Louise', 'Jane', 'Ellen', 'Clara', 'Alice', 'Edith', 'Margaret', 'Ruth', 'Florence', 'Harriet'];
const SPOUSE_SURNAMES = [
  'Hart', 'Mercer', 'Shaw', 'Hollins', 'Fenwick', 'Osborne', 'Pemberton', 'Lawson', 'Whitaker', 'Ellery',
  'Marlow', 'Redfern', 'Thorne', 'Wren', 'Vale', 'Quill', 'Hollis', 'Barrow', 'Corbin', 'Dallow',
  'Easton', 'Fairweather', 'Garrick', 'Harlow', 'Ingram', 'Jarvis', 'Kelsey', 'Linden', 'Marsden', 'Norwood',
  'Oakley', 'Pellow', 'Radley', 'Selby', 'Tanner', 'Underhill', 'Vincent', 'Waverley', 'Yarrow', 'Ackroyd', 'Bramwell',
];
const WIDER_SURNAMES = [...new Set([...SPOUSE_SURNAMES, ...Object.values(BRANCH_NAMES).slice(0, 4), 'Ainsworth', 'Beckworth', 'Crowhurst', 'Denby', 'Elmsworth'])];

/* ---------- Real places (geography only) ---------- */

const PLACES = [
  { name: 'York', lat: 53.96, lon: -1.087, weight: 11 },
  { name: 'Leeds', lat: 53.801, lon: -1.549, weight: 10 },
  { name: 'Bristol', lat: 51.454, lon: -2.587, weight: 9 },
  { name: 'Norwich', lat: 52.631, lon: 1.297, weight: 9 },
  { name: 'Halifax', lat: 53.725, lon: -1.863, weight: 6 },
  { name: 'Manchester', lat: 53.481, lon: -2.243, weight: 6 },
  { name: 'Sheffield', lat: 53.381, lon: -1.47, weight: 5 },
  { name: 'Hull', lat: 53.745, lon: -0.337, weight: 5 },
  { name: 'Plymouth', lat: 50.375, lon: -4.143, weight: 5 },
  { name: 'Oxford', lat: 51.752, lon: -1.258, weight: 4 },
  { name: 'Cambridge', lat: 52.205, lon: 0.119, weight: 4 },
  { name: 'London', lat: 51.507, lon: -0.128, weight: 8 },
  { name: 'Cardiff', lat: 51.482, lon: -3.18, weight: 4 },
  { name: 'Edinburgh', lat: 55.953, lon: -3.189, weight: 4 },
  { name: 'Glasgow', lat: 55.865, lon: -4.251, weight: 3 },
  { name: 'Dublin', lat: 53.35, lon: -6.26, weight: 3 },
  { name: 'Belfast', lat: 54.598, lon: -5.93, weight: 2 },
  { name: 'Boston', lat: 42.36, lon: -71.058, weight: 3 },
  { name: 'New York', lat: 40.713, lon: -74.006, weight: 3 },
  { name: 'Toronto', lat: 43.653, lon: -79.383, weight: 2 },
  { name: 'Sydney', lat: -33.868, lon: 151.209, weight: 2 },
  { name: 'Auckland', lat: -36.848, lon: 174.763, weight: 1 },
  { name: 'Cape Town', lat: -33.925, lon: 18.424, weight: 1 },
  { name: 'Kolkata', lat: 22.573, lon: 88.364, weight: 1 },
  { name: 'Paris', lat: 48.857, lon: 2.352, weight: 1 },
];
const weighedPlaces = PLACES.flatMap((p) => Array.from({ length: p.weight }, () => p));
const HOME_TOWN = { a: PLACES[0], b: PLACES[1], c: PLACES[2], d: PLACES[3] };

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function dateLabel(year) {
  if (!year) return '';
  const month = between(0, 11);
  const day = between(1, 28);
  return `${day} ${MONTHS[month]} ${year}`;
}

/* ---------- People helpers ---------- */

const people = [];
const usedNames = new Set();
const storyJobs = new Map();

function uniqueName(sex, surname) {
  const firsts = sex === 'm' ? MALE : FEMALE;
  const middles = sex === 'm' ? MIDDLE_M : MIDDLE_F;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const first = pick(firsts);
    const middle = rng() < 0.72 ? pick(middles) : '';
    const full = [first, middle, surname].filter(Boolean).join(' ');
    if (!usedNames.has(full)) {
      usedNames.add(full);
      return full;
    }
  }
  const fallback = `${pick(firsts)} ${pick(firsts)} ${surname}`;
  usedNames.add(fallback);
  return fallback;
}

function lifeDates(born, forceLiving = null) {
  const maxAge = 94;
  const naturalDeath = born + between(52, maxAge);
  if (forceLiving === true) return { dy: 0, living: true };
  if (forceLiving === false) return { dy: Math.min(YEAR_MAX - 1, naturalDeath), living: false };
  if (naturalDeath >= YEAR_MAX - 1) {
    if (born >= 1935 && rng() < 0.72) return { dy: 0, living: true };
    return { dy: Math.min(YEAR_MAX - 1, naturalDeath), living: false };
  }
  return { dy: naturalDeath, living: false };
}

function pickPlace(branch, kind, birthPlace) {
  const roll = rng();
  if (roll < 0.05) return null; // some lives simply lack a place
  if (kind === 'death' && birthPlace && rng() < 0.62) return birthPlace;
  if (branch && branch !== 'archive' && rng() < 0.56) return HOME_TOWN[branch];
  return pick(weighedPlaces);
}

function addPerson(opts) {
  const {
    sex,
    born,
    dy,
    living,
    surname,
    branch,
    group,
    direct = false,
    f = null,
    mo = null,
    rel,
    forceLiving = null,
    placeBranch = branch,
  } = opts;
  const dates = dy != null ? { dy, living: Boolean(living) } : lifeDates(born, forceLiving);
  const bp = pickPlace(placeBranch, 'birth', null);
  const dp = dates.living ? null : pickPlace(placeBranch, 'death', bp);
  const person = {
    id: people.length,
    n: uniqueName(sex, surname),
    bs: surname,
    by: born,
    dy: dates.dy,
    bd: born ? dateLabel(born) : '',
    dd: dates.dy ? dateLabel(dates.dy) : '',
    rel: rel || '',
    living: dates.living,
    group,
    direct,
    f,
    mo,
    side: branch !== 'archive' ? branch : null,
    branch,
    bp: bp ? bp.name : '',
    dp: dp ? dp.name : '',
    bplace: bp ? bp.name : null,
    dplace: dp ? dp.name : null,
  };
  people.push(person);
  return person;
}

/* ---------- Family lines (the documented, connected network) ---------- */

const recordEdges = [];

function makeSpouse(partner, branch, surname) {
  const sex = partner.sex === 'm' ? 'f' : 'm';
  const born = Math.max(1690, partner.by + between(-4, 4));
  const spouse = addPerson({
    sex,
    born,
    surname,
    branch,
    group: partner.direct ? GROUPS[3] : GROUPS[1],
    direct: partner.direct,
    rel: 'By marriage',
    forceLiving: partner.living ? true : partner.dy && partner.dy - born >= 80 ? false : null,
  });
  spouse.sex = sex;
  return spouse;
}

function familyLine(branchId, founderBorn) {
  const surname = BRANCH_NAMES[branchId];
  const founder = addPerson({
    sex: 'm',
    born: founderBorn,
    surname,
    branch: branchId,
    group: GROUPS[3],
    direct: true,
    rel: 'Family line founder',
  });
  const founderWife = addPerson({
    sex: 'f',
    born: founderBorn - 2,
    surname: pick(SPOUSE_SURNAMES),
    branch: branchId,
    group: GROUPS[3],
    direct: true,
    rel: 'By marriage',
  });

  let couple = { father: founder, mother: founderWife, surname, born: founderBorn };
  let generation = 0;
  const stories = [];

  while (generation < 12) {
    const kidCount = between(1, 3);
    let nextCouple = null;
    for (let k = 0; k < kidCount; k += 1) {
      const childBorn = couple.born + 24 + k * 3 + between(0, 3) + (generation > 0 ? 0 : between(0, 2));
      if (childBorn > 2006) break;
      const isDirect = k === 0;
      const sex = rng() < 0.5 ? 'm' : 'f';
      const childSurname = sex === 'm' ? couple.surname : rng() < 0.35 ? pick(SPOUSE_SURNAMES) : couple.surname;
      const child = addPerson({
        sex,
        born: childBorn,
        surname: childSurname,
        branch: branchId,
        group: isDirect ? GROUPS[3] : rng() < 0.55 ? GROUPS[2] : GROUPS[0],
        direct: isDirect,
        f: couple.father.id,
        mo: couple.mother.id,
        rel: isDirect ? 'Direct line' : rng() < 0.5 ? 'Cousin' : 'Aunt or uncle',
      });
      child.sex = sex;
      recordEdges.push({ s: couple.father.id, t: child.id, kind: 'father' });
      recordEdges.push({ s: couple.mother.id, t: child.id, kind: 'mother' });

      if (isDirect) {
        const spouse = makeSpouse(child, branchId, pick(SPOUSE_SURNAMES));
        spouse.sex = sex === 'm' ? 'f' : 'm';
        const father = sex === 'm' ? child : spouse;
        const mother = sex === 'm' ? spouse : child;
        nextCouple = { father, mother, surname: father.bs, born: child.by };
        if (child.by >= 1780 && child.by <= 1955) stories.push({ person: child, generation, branch: branchId });
      }
      // A sibling sometimes carries the line too, which gives the network gentle branches.
      if (!isDirect && k === 1 && rng() < 0.4 && childBorn < 1975) {
        const spouse = makeSpouse(child, branchId, pick(SPOUSE_SURNAMES));
        spouse.sex = sex === 'm' ? 'f' : 'm';
        const father = sex === 'm' ? child : spouse;
        const mother = sex === 'm' ? spouse : child;
        for (let c = 0; c < 2; c += 1) {
          const gBorn = child.by + 25 + c * 3 + between(0, 3);
          if (gBorn > 2006) break;
          const gSex = rng() < 0.5 ? 'm' : 'f';
          const gSurname = gSex === 'm' ? father.bs : rng() < 0.4 ? pick(SPOUSE_SURNAMES) : father.bs;
          const gChild = addPerson({
            sex: gSex,
            born: gBorn,
            surname: gSurname,
            branch: branchId,
            group: GROUPS[2],
            direct: false,
            f: father.id,
            mo: mother.id,
            rel: 'Cousin',
          });
          gChild.sex = gSex;
          recordEdges.push({ s: father.id, t: gChild.id, kind: 'father' });
          recordEdges.push({ s: mother.id, t: gChild.id, kind: 'mother' });
        }
      }
    }
    if (!nextCouple) break;
    couple = nextCouple;
    generation += 1;
  }
  return stories;
}

const storyCandidates = [];
storyCandidates.push(...familyLine('a', 1700));
storyCandidates.push(...familyLine('b', 1706));
storyCandidates.push(...familyLine('c', 1714));
storyCandidates.push(...familyLine('d', 1720));

/* ---------- Wider archive (unconnected lives) ---------- */

const WIDER_RELATIONS = ['Relation not recorded', 'Cousin', 'By marriage', 'Aunt or uncle', 'Wider archive'];
const widerTarget = 250;
for (let i = 0; i < widerTarget; i += 1) {
  const born = between(1704, 2004);
  const sex = rng() < 0.5 ? 'm' : 'f';
  const branch = rng() < 0.5 ? 'archive' : pick(BRANCH_IDS);
  const surname = branch === 'archive' ? pick(WIDER_SURNAMES) : rng() < 0.6 ? BRANCH_NAMES[branch] : pick(WIDER_SURNAMES);
  const person = addPerson({
    sex,
    born,
    surname,
    branch,
    group: pick(GROUPS.slice(0, 3)),
    direct: false,
    rel: WIDER_RELATIONS[i % WIDER_RELATIONS.length],
    forceLiving: born > 1938 && rng() < 0.45 ? true : null,
  });
  if (rng() < 0.06) {
    // A few wider lives have no recorded birth year.
    person.by = 0;
    person.bd = '';
    if (!person.living) person.dy = 0;
  }
}

/* ---------- Stories (fictional) ---------- */

const STORY_TEMPLATES = [
  {
    job: 'Surveyor and mapmaker',
    gender: 'f',
    text: 'She walked the moorland edges for thirty years with a theodolite, a chain and a notebook, and her hand-drawn maps were still in use by the county survey long after her death.',
  },
  {
    job: 'Marine painter',
    gender: 'm',
    text: 'He painted the estuary at low tide and the fishing fleet in every weather. Two of his canvases hang in the town hall, and a sketchbook of the harbour is kept at the museum.',
  },
  {
    job: 'Lighthouse keeper',
    gender: 'm',
    text: 'For twenty-two years he kept the lamp at the headland, recording every ship, every storm and every quiet night in a stack of ledgers that his family still keeps.',
  },
  {
    job: 'Schoolteacher and suffragist',
    gender: 'f',
    text: 'She taught in a village school for forty years and carried the first petition for women’s suffrage in her county from door to door.',
  },
  {
    job: 'Railway engineer',
    gender: 'm',
    text: 'He helped survey the branch line that brought the market town its first railway, and wrote the first timetable out by hand.',
  },
  {
    job: 'Botanical illustrator',
    gender: 'f',
    text: 'Her watercolours of hedgerow plants were published in a county flora. A portfolio of her drawings is still kept at the herbarium.',
  },
  {
    job: 'Mathematician and codebreaker',
    gender: 'f',
    text: 'A quiet gift for puzzles took her to a crowded country house during the war, where she worked on signals intelligence and never spoke of it afterwards.',
  },
  {
    job: 'Nurse and diarist',
    gender: 'm',
    text: 'His pocket diary records the hospital trains, the long nights and the names of the men he nursed back to health.',
  },
];

// Pick one candidate per story from a different family line where possible.
const chosen = [];
for (const template of STORY_TEMPLATES) {
  let found = null;
  for (let attempt = 0; attempt < 600 && !found; attempt += 1) {
    const cand = storyCandidates[Math.floor(rng() * storyCandidates.length)];
    if (!cand || chosen.some((c) => c.person.id === cand.person.id)) continue;
    if (template.gender && cand.person.sex !== template.gender) continue;
    if (chosen.length && chosen[chosen.length - 1].branch === cand.branch && attempt < 450) continue;
    found = cand;
  }
  if (found) {
    chosen.push(found);
    storyJobs.set(found.person.id, template);
  }
}

function nameAliases(name) {
  return [name, name.replace(/\s*\(.*?\)\s*/g, '').replace(/\s+/g, ' ').trim()]
    .filter((s) => s.length >= 6)
    .map((s) => s.toLowerCase());
}

const stories = chosen.map((cand, index) => {
  const subject = cand.person;
  const template = storyJobs.get(subject.id);
  const relatives = people.filter((p) => (p.f === subject.id || p.mo === subject.id || p.id === subject.f || p.id === subject.mo) && p.id !== subject.id).slice(0, 2);
  const family = relatives.length ? ` The family names that recur in the record are ${relatives.map((r) => r.n).join(' and ')}.` : '';
  const text = `${template.text}${family}`;
  const lower = text.toLowerCase();
  const mentions = [];
  for (const p of people) {
    if (p.id === subject.id) continue;
    if (nameAliases(p.n).some((alias) => alias.length >= 7 && lower.includes(alias))) {
      mentions.push(p.id);
      if (mentions.length >= 5) break;
    }
  }
  return {
    id: `story-${index + 1}`,
    personId: subject.id,
    job: template.job,
    text,
    url: '',
    mentions,
  };
});

/* ---------- Places and counts ---------- */

const placeTotals = new Map();
for (const p of people) {
  if (p.bp) {
    const entry = placeTotals.get(p.bp) || { births: 0, deaths: 0, lat: 0, lon: 0 };
    entry.births += 1;
    placeTotals.set(p.bp, entry);
  }
  if (p.dp) {
    const entry = placeTotals.get(p.dp) || { births: 0, deaths: 0, lat: 0, lon: 0 };
    entry.deaths += 1;
    placeTotals.set(p.dp, entry);
  }
}
const placeLookup = new Map(PLACES.map((p) => [p.name, p]));
const places = [...placeTotals.entries()]
  .map(([name, counts]) => {
    const meta = placeLookup.get(name) || { lat: 0, lon: 0 };
    const total = counts.births + counts.deaths;
    return {
      name,
      label: name,
      lat: meta.lat,
      lon: meta.lon,
      approximate: true,
      births: counts.births,
      deaths: counts.deaths,
      total,
    };
  })
  .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  .map((p, index) => ({ id: `p${index + 1}`, ...p }));
const placeIdByName = new Map(places.map((p) => [p.name, p.id]));
for (const p of people) {
  p.bplace = p.bp ? placeIdByName.get(p.bp) || null : null;
  p.dplace = p.dp ? placeIdByName.get(p.dp) || null : null;
}

/* ---------- Edges and adjacency ---------- */

const edges = recordEdges
  .filter((e, i, arr) => people[e.s] && people[e.t] && arr.findIndex((x) => x.s === e.s && x.t === e.t && x.kind === e.kind) === i)
  .sort((a, b) => a.t - b.t || (a.kind === 'father' ? -1 : 1));
const adjacency = people.map(() => new Set());
for (const e of edges) {
  adjacency[e.s].add(e.t);
  adjacency[e.t].add(e.s);
}

/* ---------- Deterministic 3D constellation layout ---------- */

const X_SPAN = 120;
const MID_YEAR = (YEAR_MIN + YEAR_MAX) / 2;
const xForYear = (year) => ((year - MID_YEAR) / (YEAR_MAX - YEAR_MIN)) * X_SPAN;

const connectedPeople = people.filter((p) => adjacency[p.id].size > 0);
const connectedSet = new Set(connectedPeople.map((p) => p.id));
const position = new Map();
const yearsWithData = connectedPeople.map((p) => p.by).filter(Boolean);
const fallbackYear = yearsWithData.reduce((a, b) => a + b, 0) / Math.max(1, yearsWithData.length);

for (const p of connectedPeople) {
  const ax = xForYear(p.by || fallbackYear);
  const angle = p.id * 2.399963229728653 + rng() * 0.5;
  const radius = 2 + rng() * 13;
  position.set(p.id, { x: ax + (rng() - 0.5) * 5, y: Math.sin(angle) * radius, z: Math.cos(angle) * radius, ax });
}

const ids = connectedPeople.map((p) => p.id);
const connectedEdges = edges.filter((e) => connectedSet.has(e.s) && connectedSet.has(e.t));
for (let iter = 0; iter < 240; iter += 1) {
  const step = 1 - iter / 300;
  for (let a = 0; a < ids.length; a += 1) {
    const pa = position.get(ids[a]);
    for (let b = a + 1; b < ids.length; b += 1) {
      const pb = position.get(ids[b]);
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
  for (const e of connectedEdges) {
    const pa = position.get(e.s);
    const pb = position.get(e.t);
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
    const p = position.get(id);
    p.x += (p.ax - p.x) * 0.06 * step;
    p.y -= p.y * 0.006 * step;
    p.z -= p.z * 0.006 * step;
  }
}

const positions = new Array(people.length);
for (const id of ids) {
  const p = position.get(id);
  positions[id] = [round(p.x, 3), round(p.y, 3), round(p.z, 3)];
}

/* The wider archive forms three quiet spiral arms. No lines join them. */
for (const p of people) {
  if (positions[p.id]) continue;
  const dated = p.by > 0;
  const x = dated ? xForYear(p.by) + (rng() - 0.5) * 2.2 : (rng() - 0.5) * 92;
  const arm = p.id % 3;
  const angle = arm * ((Math.PI * 2) / 3) + (x / 60) * 1.15 + (rng() - 0.5) * 1.05;
  const radius = 17 + Math.pow(rng(), 0.62) * 31;
  const y = Math.sin(angle) * radius * 0.72 + (rng() - 0.5) * 5;
  const z = Math.cos(angle) * radius * 0.95 + (rng() - 0.5) * 5;
  positions[p.id] = [round(x, 3), round(y, 3), round(z, 3)];
}
for (const p of people) p.pos = positions[p.id];

/* ---------- Order lives newest first and remap every reference ---------- */

const order = people.map((p) => p.id).sort((a, b) => (people[b].by || 0) - (people[a].by || 0) || a - b);
const remap = new Map(order.map((oldId, newId) => [oldId, newId]));
const ordered = order.map((oldId) => ({ ...people[oldId] }));
for (const p of ordered) {
  p.f = p.f != null ? remap.get(p.f) ?? null : null;
  p.mo = p.mo != null ? remap.get(p.mo) ?? null : null;
}
people.length = 0;
people.push(...ordered);
for (let i = 0; i < people.length; i += 1) people[i].id = i;
for (const e of edges) {
  e.s = remap.get(e.s);
  e.t = remap.get(e.t);
}
for (const story of stories) {
  story.personId = remap.get(story.personId);
  story.mentions = story.mentions.map((m) => remap.get(m)).filter((m) => m != null);
}

/* ---------- Clean output fields ---------- */

for (const p of people) {
  delete p.sex;
}

/* ---------- Statistics ---------- */

const hist = (fn) =>
  people.reduce((acc, p) => {
    const k = fn(p);
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
const years = people.filter((p) => p.by).map((p) => p.by);
const deathYears = people.filter((p) => p.dy).map((p) => p.dy);
const stats = {
  yearMin: YEAR_MIN,
  yearMax: YEAR_MAX,
  spanEnd: SPAN_END,
  earliestBirth: Math.min(...years),
  latestBirth: Math.max(...years),
  latestDeath: Math.max(...deathYears),
  totalPeople: people.length,
  sourcePlaceRecords: places.length,
  mappedPlaces: places.length,
  birthPlaces: places.filter((p) => p.births > 0).length,
  deathPlaces: places.filter((p) => p.deaths > 0).length,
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
  connectedPeople: connectedPeople.length,
  widerArchive: people.length - connectedPeople.length,
  stories: stories.length,
  groups: [...new Set(people.map((p) => p.group))].sort(),
  branches: ['a', 'b', 'c', 'd', 'archive'].map((id) => ({
    id,
    name: BRANCH_NAMES[id],
    colour: COLOURS[id],
    count: people.filter((p) => p.branch === id).length,
  })),
  groupCounts: hist((p) => p.group),
};

/* ---------- Write ---------- */

const output = {
  meta: {
    title: 'Everline',
    source: 'Fictional demo dataset',
    generatedAt: new Date().toISOString().slice(0, 10),
    note: 'Fictional demo data. Names, dates, places and stories are invented for demonstration.',
    ...stats,
  },
  branches: stats.branches,
  groups: stats.groups,
  people,
  places,
  edges,
  stories,
  land,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(output));
const size = fs.statSync(outPath).size;
console.log(`Built ${path.relative(root, outPath)} (${(size / 1024 / 1024).toFixed(2)} MB)`);
console.log(
  JSON.stringify(
    {
      people: people.length,
      places: places.length,
      edges: edges.length,
      connected: connectedPeople.length,
      wider: stats.widerArchive,
      living: stats.living,
      stories: stories.length,
      years: `${stats.earliestBirth}-${stats.latestBirth}`,
      storyMentions: stories.map((s) => s.mentions.length),
      firstPerson: people[0].n,
    },
    null,
    2,
  ),
);
