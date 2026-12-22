import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { geoEqualEarth, geoGraticule10, geoInterpolate, geoPath } from 'd3-geo';
import type { GeoPermissibleObjects } from 'd3-geo';
import Icon from './Icons';
import { BranchDot } from './Ornaments';
import type { GedRecord, Marriage, Person, Place, Story } from '../lib/types';
import {
  ERAS,
  PRESENT,
  YEAR_MIN,
  aliveInYear,
  branchOf,
  childrenOf,
  completenessLabel,
  connectionCount,
  descendantsOf,
  distanceKm,
  eraById,
  exactBirth,
  exactDeath,
  initials,
  isConnected,
  land,
  lifeSummary,
  lifespanLabel,
  num,
  parentsOf,
  people,
  placeById,
  relativesOf,
  siblingsOf,
  storiesByPerson,
  ancestorsOf,
} from '../lib/archive';

/* ---------- Mini relationship constellation ---------- */

type Relatives = ReturnType<typeof relativesOf>;

interface RelNode {
  key: string;
  x: number;
  y: number;
  person: Person;
  kind: string;
  angle: number;
}

function polar(cx: number, cy: number, angleDeg: number, radius: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius * 0.9];
}

function clusterAngles(count: number, start: number, end: number): number[] {
  if (count <= 0) return [];
  if (count === 1) return [(start + end) / 2];
  return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1));
}

function shortName(name: string): string {
  const base = name.replace(/\s*\(.*?\)\s*/g, ' ').replace(/"/g, '').trim();
  const parts = base.split(/\s+/);
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : base;
}

function RelConstellation({ person, relatives, onPick }: { person: Person; relatives: Relatives; onPick: (id: number) => void }) {
  const W = 420;
  const H = 236;
  const cx = 210;
  const cy = 114;

  const nodes: RelNode[] = [];
  const parentList = relatives.parents.slice(0, 2);
  clusterAngles(parentList.length, -128, -52).forEach((angle, i) => {
    const item = parentList[i];
    const [x, y] = polar(cx, cy, angle, 86);
    nodes.push({ key: `p-${item.person.id}`, x, y, person: item.person, kind: item.kind, angle });
  });
  const siblingList = relatives.siblings.slice(0, 5);
  clusterAngles(siblingList.length, 148, 212).forEach((angle, i) => {
    const item = siblingList[i];
    const [x, y] = polar(cx, cy, angle, 102);
    nodes.push({ key: `s-${item.person.id}`, x, y, person: item.person, kind: 'sibling', angle });
  });
  const childList = relatives.children.slice(0, 7);
  clusterAngles(childList.length, 36, 144).forEach((angle, i) => {
    const item = childList[i];
    const [x, y] = polar(cx, cy, angle, 88);
    nodes.push({ key: `c-${item.person.id}`, x, y, person: item.person, kind: 'child', angle });
  });

  const accent = branchOf(person).colour;
  const none = nodes.length === 0;

  return (
    <div className="rel-constellation">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Relationship constellation for ${person.n}. ${relatives.parents.length} parents, ${relatives.children.length} children, ${relatives.siblings.length} siblings recorded. Use Tab or the arrow keys to move between relatives, then Enter to open a profile.`}>
        <defs>
          <radialGradient id="rel-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={accent} stopOpacity=".22" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx={cx} cy={cy} rx="196" ry="108" fill="url(#rel-halo)" />
        <g fill="none" stroke="var(--gold)" strokeOpacity=".13">
          <ellipse cx={cx} cy={cy} rx="172" ry="98" />
          <ellipse cx={cx} cy={cy} rx="136" ry="76" strokeDasharray="2 6" />
          <ellipse cx={cx} cy={cy} rx="84" ry="44" strokeDasharray="1 8" />
        </g>

        {none ? (
          <g>
            <circle cx={cx} cy={cy} r="47" fill="none" stroke="var(--gold)" strokeOpacity=".26" strokeDasharray="3 6" />
            <text x={cx} y={cy + 76} textAnchor="middle" className="rel-svg__empty">
              No documented links to draw yet
            </text>
          </g>
        ) : null}

        {nodes.map((n) => (
          <line key={`l-${n.key}`} x1={cx} y1={cy} x2={n.x} y2={n.y} stroke="var(--gold)" strokeOpacity=".3" strokeWidth=".9" strokeDasharray={n.kind === 'sibling' ? '2 4' : undefined} />
        ))}

        {nodes.map((n) => {
          const b = branchOf(n.person);
          const isParent = n.kind === 'father' || n.kind === 'mother';
          const label = n.kind === 'father' ? 'Father' : n.kind === 'mother' ? 'Mother' : n.kind === 'child' ? 'Child' : 'Sibling';
          const fullShort = shortName(n.person.n);
          const shownName = fullShort.length > 18 ? `${fullShort.slice(0, 17)}…` : fullShort;
          return (
            <g
              key={n.key}
              className="rel-node"
              role="button"
              tabIndex={0}
              aria-label={`${initials(n.person.n)} ${shownName} ${label}, ${lifespanLabel(n.person)}. Open profile.`}
              onClick={() => onPick(n.person.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(n.person.id);
                } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                  // Arrow keys move focus between the relative nodes.
                  const all = Array.from(e.currentTarget.ownerSVGElement?.querySelectorAll<SVGGElement>('.rel-node[role="button"]') || []);
                  const index = all.indexOf(e.currentTarget);
                  if (index < 0 || !all.length) return;
                  e.preventDefault();
                  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
                  all[(index + step + all.length) % all.length].focus();
                }
              }}
            >
              <circle cx={n.x} cy={n.y} r="20" fill={b.colour} opacity=".11" />
              <circle cx={n.x} cy={n.y} r={isParent ? 13 : 11.5} fill={b.colour} stroke="var(--profile-node-ring)" strokeWidth="1.2" />
              <text x={n.x} y={n.y + 3.1} textAnchor="middle" aria-hidden="true" className="rel-svg__initials" style={{ fontSize: isParent ? '8.4px' : '7.4px' }}>
                {initials(n.person.n)}
              </text>{' '}
              <text x={n.x} y={n.y + (isParent ? 26 : 24)} textAnchor="middle" aria-hidden="true" className="rel-svg__label">
                {shownName}
              </text>{' '}
              <text x={n.x} y={n.y + (isParent ? 36 : 34)} textAnchor="middle" aria-hidden="true" className="rel-svg__kind">
                {label}
              </text>
            </g>
          );
        })}

        <g className="rel-node rel-node--centre">
          <circle cx={cx} cy={cy} r="38" fill={accent} opacity=".13" />
          <circle cx={cx} cy={cy} r="25" fill={accent} stroke="var(--highlight)" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r="31" fill="none" stroke="var(--highlight)" strokeOpacity=".38" strokeWidth=".7" strokeDasharray="2 4" />
          <text x={cx} y={cy + 4.5} textAnchor="middle" className="rel-svg__centre">
            {initials(person.n)}
          </text>
        </g>
      </svg>
    </div>
  );
}

/* ---------- Mini journey map ---------- */

interface JourneyData {
  fromPoint: [number, number] | null;
  toPoint: [number, number] | null;
  arc: string;
  countryPaths: string[];
  graticule: string | null;
  same: boolean;
}

function buildJourneyMap(from: Place | null | undefined, to: Place | null | undefined): JourneyData | null {
  const points: Place[] = [from, to].filter((p): p is Place => Boolean(p));
  if (!points.length) return null;
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const midLat = (minLat + maxLat) / 2;
  const midLon = (minLon + maxLon) / 2;
  const halfLat = Math.min(68, Math.max(1.15, ((maxLat - minLat) / 2) * 1.3));
  const halfLon = Math.min(170, Math.max(2.3, ((maxLon - minLon) / 2) * 1.24));
  const top = Math.max(-76, midLat + halfLat);
  const bottom = Math.max(-80, midLat - halfLat);
  const left = Math.max(-180, midLon - halfLon);
  const right = Math.min(180, midLon + halfLon);
  const frame = {
    type: 'Polygon',
    coordinates: [
      [
        [left, bottom],
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
      ],
    ],
  } as unknown as GeoPermissibleObjects;
  const proj = geoEqualEarth().fitExtent(
    [
      [8, 8],
      [312, 166],
    ],
    frame,
  );
  const pg = geoPath(proj);
  const countryPaths: string[] = land.features
    .map((f: unknown) => pg(f as GeoPermissibleObjects))
    .filter((d: string | null): d is string => Boolean(d));
  const graticule = pg(geoGraticule10());
  const fromPoint = from ? proj([from.lon, from.lat]) : null;
  const toPoint = to ? proj([to.lon, to.lat]) : null;
  let arc = '';
  if (from && to && from.id !== to.id) {
    const interp = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
    const coords = Array.from({ length: 32 }, (_, i) => interp(i / 31));
    arc = pg({ type: 'LineString', coordinates: coords } as unknown as GeoPermissibleObjects) || '';
  }
  return { fromPoint, toPoint, arc, countryPaths, graticule, same: Boolean(from && to && from.id === to.id) };
}

function JourneyMap({ from, to, distance, same }: { from: Place | null; to: Place | null; distance: number | null; same: boolean }) {
  const data = useMemo(() => buildJourneyMap(from, to), [from, to]);
  if (!data) return null;
  return (
    <div className="journey-map">
      <svg viewBox="0 0 320 174" role="img" aria-label={`Map comparing ${from ? `birth place ${from.name}` : 'unknown birth place'} with ${to ? `death place ${to.name}` : 'unknown death place'}`}>
        <defs>
          <radialGradient id="journey-ocean" cx="50%" cy="45%" r="70%">
            <stop offset="0%" stopColor="var(--journey-sea-a)" />
            <stop offset="100%" stopColor="var(--journey-sea-b)" />
          </radialGradient>
          <clipPath id="journey-clip">
            <rect x="1" y="1" width="318" height="172" rx="2" />
          </clipPath>
        </defs>
        <g clipPath="url(#journey-clip)">
          <rect x="1" y="1" width="318" height="172" fill="url(#journey-ocean)" />
          <path d={data.graticule ?? undefined} fill="none" stroke="var(--gold)" strokeOpacity=".08" strokeWidth=".5" />
          {data.countryPaths.map((d, i) => (
            <path key={i} d={d} fill={i % 2 ? 'var(--journey-land-a)' : 'var(--journey-land-b)'} stroke="var(--journey-coast)" strokeOpacity=".3" strokeWidth=".55" />
          ))}
          {data.arc ? <path d={data.arc} fill="none" stroke="var(--highlight)" strokeWidth="1.5" strokeDasharray="3 3.2" strokeLinecap="round" /> : null}
          {data.fromPoint ? (
            <g>
              <circle cx={data.fromPoint[0]} cy={data.fromPoint[1]} r="10" fill="var(--gold)" opacity=".16" />
              <circle cx={data.fromPoint[0]} cy={data.fromPoint[1]} r="4.6" fill="var(--journey-marker-fill)" stroke="var(--journey-marker-stroke)" strokeWidth="1.7" />
              <text x={data.fromPoint[0] + (data.fromPoint[0] > 240 ? -10 : 10)} y={data.fromPoint[1] + (data.fromPoint[1] > 130 ? -10 : 16)} textAnchor={data.fromPoint[0] > 240 ? 'end' : 'start'} className="journey-map__label">
                {data.same ? 'Birth & death' : 'Birth'}
              </text>
            </g>
          ) : null}
          {data.toPoint && !data.same ? (
            <g>
              <circle cx={data.toPoint[0]} cy={data.toPoint[1]} r="10" fill="var(--copper)" opacity=".16" />
              <circle cx={data.toPoint[0]} cy={data.toPoint[1]} r="4.6" fill="var(--highlight)" stroke="var(--journey-marker-fill)" strokeWidth="1.2" />
              <text x={data.toPoint[0] + (data.toPoint[0] > 240 ? -10 : 10)} y={data.toPoint[1] + (data.toPoint[1] > 130 ? -10 : 16)} textAnchor={data.toPoint[0] > 240 ? 'end' : 'start'} className="journey-map__label">
                Death
              </text>
            </g>
          ) : null}
        </g>
        <rect x="1" y="1" width="318" height="172" rx="2" fill="none" stroke="var(--gold)" strokeOpacity=".3" />
      </svg>
      <p className="journey-map__caption">
        {from && to ? (
          same ? (
            <>
              <strong>{from.name}</strong> is recorded as both the birth and death place.
            </>
          ) : (
            <>
              <strong>{from.name}</strong> <Icon name="arrowRight" size={13} /> <strong>{to.name}</strong>
              {distance != null ? (
                <span>
                  {' '}
                  · about {new Intl.NumberFormat('en-GB').format(distance)} km apart by straight line
                </span>
              ) : null}
            </>
          )
        ) : (
          <>Only one of the two places is mapped in the archive.</>
        )}
      </p>
    </div>
  );
}

/* ---------- Small person link ---------- */

function PersonLink({ person, relation, onPick, selectedId }: { person: Person; relation: string; onPick: (id: number) => void; selectedId: number }) {
  const b = branchOf(person);
  return (
    <li>
      <button type="button" className={`profile-person-link ${selectedId === person.id ? 'is-selected' : ''}`} onClick={() => onPick(person.id)}>
        <span className="profile-person-link__dot" style={{ background: b.colour }} aria-hidden="true" />
        <span className="profile-person-link__main">
          <strong>{person.n}</strong>
          <small>
            {relation} · {lifespanLabel(person)}
            {person.bp ? ` · b. ${person.bp}` : ''}
          </small>
        </span>
        <Icon name="chevronRight" size={14} />
      </button>
    </li>
  );
}

/* ---------- Profile panel ---------- */

export interface ProfilePanelProps {
  person: Person;
  editable?: boolean;
  onEdit: () => void;
  onClose: () => void;
  onSelectRelated: (id: number) => void;
  onLocateConstellation: () => void;
  onLocateAtlas: (placeId: string, mode?: 'births' | 'deaths') => void;
  onLocateTimeline: () => void;
  onReadStory: (story: Story) => void;
}

type Lifespan =
  | { drawable: false; message: string }
  | { drawable: true; contextStart: number; contextEnd: number; left: number; width: number; hasEnd: boolean; years: number | null; living: boolean };

export default function ProfilePanel({
  person,
  editable = false,
  onEdit,
  onClose,
  onSelectRelated,
  onLocateConstellation,
  onLocateAtlas,
  onLocateTimeline,
  onReadStory,
}: ProfilePanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const previousFocus = useRef<Element | null>(null);
  const [showAllFamily, setShowAllFamily] = useState(false);

  useEffect(() => {
    previousFocus.current = document.activeElement;
    const t = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 40);
    return () => {
      window.clearTimeout(t);
      const prev = previousFocus.current;
      if (prev instanceof HTMLElement && document.contains(prev)) {
        window.setTimeout(() => prev.focus({ preventScroll: true }), 0);
      }
    };
  }, []);

  useEffect(() => {
    setShowAllFamily(false);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [person?.id]);

  const relatives = useMemo(() => (person ? relativesOf(person.id) : null), [person]);
  const parentRows = useMemo(() => (person ? parentsOf(person.id) : []), [person]);
  const childRows = useMemo(() => (person ? childrenOf(person.id) : []), [person]);
  const siblingRows = useMemo(() => (person ? siblingsOf(person.id) : []), [person]);
  const storyRows: Story[] = person ? storiesByPerson.get(person.id) || [] : [];
  const spouseRows = useMemo(() => {
    if (!person) return [];
    const rows: (Marriage & { person: Person })[] = [];
    for (const entry of person.marriages || []) {
      const spouse = people[entry.personId];
      if (spouse) rows.push({ ...entry, person: spouse });
    }
    return rows;
  }, [person]);

  const from = person?.bplace ? placeById.get(person.bplace) ?? null : null;
  const to = person?.dplace ? placeById.get(person.dplace) ?? null : null;
  const distance = from && to ? distanceKm(from, to) : null;

  const lifespan = useMemo<Lifespan | null>(() => {
    if (!person) return null;
    if (!person.by) return { drawable: false, message: 'No birth year is recorded, so no lifespan bar can be drawn.' };
    const endYear = person.dy || (person.living ? PRESENT : null);
    if (endYear == null) {
      return { drawable: false, message: 'A birth year is recorded, but no death year is. The archive does not estimate one.' };
    }
    const a = Math.max(YEAR_MIN, person.by - 28);
    const b = Math.min(PRESENT, endYear + 28);
    const span = Math.max(1, b - a);
    return {
      drawable: true,
      contextStart: a,
      contextEnd: b,
      left: ((person.by - a) / span) * 100,
      width: ((Math.max(endYear, person.by) - person.by) / span) * 100,
      hasEnd: Boolean(person.dy || person.living),
      years: person.dy ? person.dy - person.by : person.living ? PRESENT - person.by : null,
      living: Boolean(person.living && !person.dy),
    };
  }, [person]);

  const eraContext = useMemo(() => {
    if (!person?.by) return null;
    const era = ERAS.filter((e) => e.id !== 'all' && e.id !== '2000').find((e) => person.by >= e.start && person.by <= e.end) || (person.by >= 2000 ? eraById['2000'] : eraById.pre1700);
    return era || null;
  }, [person]);

  const contemporaries = useMemo(() => {
    if (!person?.by) return null;
    return people.filter((p) => aliveInYear(p, person.by)).length;
  }, [person]);

  const familyPreviewLimit = 7;
  const hiddenFamilyCount = Math.max(0, childRows.length - familyPreviewLimit) + Math.max(0, siblingRows.length - familyPreviewLimit);
  const childrenShown = showAllFamily ? childRows : childRows.slice(0, familyPreviewLimit);
  const siblingsShown = showAllFamily ? siblingRows : siblingRows.slice(0, familyPreviewLimit);

  if (!person) return null;

  const b = branchOf(person);
  const connected = isConnected(person);
  const recordNo = String(person.id + 1).padStart(4, '0');
  const ged: GedRecord | null = person.ged && typeof person.ged === 'object' ? person.ged : null;
  const sexNames: Record<string, string> = { M: 'Male', F: 'Female' };
  const sexLabel = ged?.sex ? sexNames[ged.sex] || ged.sex : '';
  const gedRows: [string, string | undefined][] = [
    ['Given name', ged?.given],
    ['Prefix', ged?.prefix],
    ['Suffix', ged?.suffix],
    ['Known as', ged?.nickname],
    ['Also recorded as', ged?.marriedName],
    ['Sex', sexLabel],
  ];
  const gedDetails: [string, string | undefined][] = ged ? gedRows.filter(([, value]) => Boolean(value)) : [];
  const birthPlaceId = person.bplace;
  const deathPlaceId = person.dplace;

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = panelRef.current?.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])');
    if (!focusables || !focusables.length) return;
    const list = [...focusables].filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="profile-layer" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        className="profile-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-name"
        ref={panelRef}
        onKeyDown={handleKeyDown}
        tabIndex={-1}
        style={{ '--profile-accent': b.colour } as CSSProperties}
      >
        <header className="profile-chrome">
          <div className="profile-chrome__left">
            <span className="profile-chrome__branch">
              <BranchDot branch={person.branch} size={7} glow />
              {b.name}
            </span>
            <span className="profile-chrome__record">Record {recordNo}</span>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label="Close profile">
            <Icon name="close" size={19} />
          </button>
        </header>

        <div className="profile-scroll" ref={scrollRef}>
          <section className="profile-hero">
            <div className="profile-sigil" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>{initials(person.n)}</span>
            </div>
            <div className="profile-hero__copy">
              <p className="eyebrow">A life in the archive</p>
              <h2 id="profile-name">{person.n}</h2>
              <p className="profile-hero__relation">
                {person.rel || 'Relation not recorded'} <span>·</span> {person.group}
              </p>
              <div className="profile-badges">
                <span className={`badge ${person.direct ? 'badge--gold' : ''}`}>{person.direct ? 'Direct line or close family' : 'Wider family'}</span>
                <span className={`badge ${connected ? 'badge--linked' : 'badge--open'}`}>
                  <i aria-hidden="true" />
                  {connected ? completenessLabel(person) : 'No link yet'}
                </span>
                {person.living ? <span className="badge">Living</span> : person.dy ? <span className="badge">Deceased</span> : null}
              </div>
            </div>
          </section>

          <dl className="profile-facts">
            <div>
              <dt>Born</dt>
              <dd>{exactBirth(person)}</dd>
              <dd className="profile-fact__note">{person.bp || 'Birth place not recorded'}</dd>
            </div>
            <div>
              <dt>Died</dt>
              <dd>{exactDeath(person)}</dd>
              <dd className="profile-fact__note">{person.living ? 'Recorded as living' : person.dp || 'Death place not recorded'}</dd>
            </div>
            <div>
              <dt>Lifespan</dt>
              <dd>{lifespanLabel(person)}</dd>
              <dd className="profile-fact__note">{lifeSummary(person)}</dd>
            </div>
            <div>
              <dt>Recorded links</dt>
              <dd>{connectionCount(person)}</dd>
              <dd className="profile-fact__note">{connectionCount(person) ? 'Parent or child references' : 'None in the source yet'}</dd>
            </div>
          </dl>

          <section className="profile-section profile-time">
            <header className="profile-section__head">
              <h3>A life in time</h3>
              <span>{eraContext ? `${eraContext.name} · ${eraContext.range}` : 'Not placed in time'}</span>
            </header>
            {lifespan?.drawable ? (
              <>
                <div className="profile-lifebar" aria-hidden="true">
                  <span className="profile-lifebar__track" />
                  <span
                    className={`profile-lifebar__fill ${lifespan.living ? 'is-living' : ''}`}
                    style={{ left: `${lifespan.left}%`, width: `${Math.max(1.2, lifespan.width)}%` }}
                  />
                  <i style={{ left: `${lifespan.left}%` }} />
                  {lifespan.hasEnd ? <i className="is-end" style={{ left: `${Math.min(100, lifespan.left + lifespan.width)}%` }} /> : null}
                </div>
                <div className="profile-lifebar__labels">
                  <span>{lifespan.contextStart}</span>
                  <strong>
                    {person.by} <i>—</i> {person.dy ? person.dy : person.living ? 'present' : '?'}
                  </strong>
                  <span>{lifespan.contextEnd}</span>
                </div>
              </>
            ) : (
              <p className="profile-time__empty">{lifespan ? (lifespan.drawable ? '' : lifespan.message) : ''}</p>
            )}
            <p className="profile-time__context">
              {contemporaries != null ? (
                <>
                  In <strong>{person.by}</strong>, <strong>{num(contemporaries)}</strong> lives in this archive were recorded as alive. This is a
                  comparison inside the archive, not an outside historical claim.
                </>
              ) : (
                'Without a birth year, the archive cannot compare this life with a dated year.'
              )}
            </p>
          </section>

          <section className="profile-section">
            <header className="profile-section__head">
              <h3>Documented family</h3>
              <span>Only recorded links are drawn</span>
            </header>
            <RelConstellation person={person} relatives={relatives as Relatives} onPick={onSelectRelated} />
            <div className="rel-summary">
              <span>
                <strong>{parentRows.length}</strong> parents
              </span>
              <span>
                <strong>{siblingRows.length}</strong> siblings
              </span>
              <span>
                <strong>{childRows.length}</strong> children
              </span>
              <span>
                <strong>{ancestorsOf(person.id).size}</strong> ancestors
              </span>
              <span>
                <strong>{descendantsOf(person.id).size}</strong> descendants
              </span>
            </div>

            {!connected ? (
              <div className="profile-open-question">
                <Icon name="sparkle" size={18} />
                <p>
                  <strong>An open question.</strong> This life is part of the wider archive, but the source records no parent or child link for it yet.
                  No relationship has been guessed to fill the gap.
                </p>
              </div>
            ) : null}

            <div className={`profile-family-grid ${spouseRows.length ? 'profile-family-grid--spouses' : ''}`}>
              <div className="profile-family-col">
                <h4>Parents</h4>
                {parentRows.length ? (
                  <ul className="profile-person-list">
                    {parentRows.map((item) => (
                      <PersonLink key={item.person.id} person={item.person} relation={item.kind === 'father' ? 'Father' : 'Mother'} onPick={onSelectRelated} selectedId={person.id} />
                    ))}
                  </ul>
                ) : (
                  <p className="profile-family-empty">No parents recorded.</p>
                )}
              </div>

              <div className="profile-family-col">
                <h4>Children</h4>
                {childrenShown.length ? (
                  <ul className="profile-person-list">
                    {childrenShown.map((item) => (
                      <PersonLink key={item.person.id} person={item.person} relation="Child" onPick={onSelectRelated} selectedId={person.id} />
                    ))}
                  </ul>
                ) : (
                  <p className="profile-family-empty">No children recorded.</p>
                )}
              </div>

              {spouseRows.length ? (
                <div className="profile-family-col">
                  <h4>Spouses</h4>
                  <ul className="profile-person-list">
                    {spouseRows.map((item, i) => {
                      const relation = [item.relation, item.date, item.place].filter(Boolean).join(' · ');
                      return <PersonLink key={`${item.person.id}-${i}`} person={item.person} relation={relation} onPick={onSelectRelated} selectedId={person.id} />;
                    })}
                  </ul>
                </div>
              ) : null}

              <div className="profile-family-col">
                <h4>Siblings from shared parents</h4>
                {siblingsShown.length ? (
                  <ul className="profile-person-list">
                    {siblingsShown.map((item) => (
                      <PersonLink key={item.person.id} person={item.person} relation="Sibling" onPick={onSelectRelated} selectedId={person.id} />
                    ))}
                  </ul>
                ) : (
                  <p className="profile-family-empty">No siblings can be derived from recorded parents.</p>
                )}
              </div>
            </div>
            {hiddenFamilyCount > 0 ? (
              <button type="button" className="text-link profile-family-more" onClick={() => setShowAllFamily((v) => !v)}>
                {showAllFamily ? 'Show fewer relatives' : `Show ${hiddenFamilyCount} more recorded relatives`} <Icon name={showAllFamily ? 'minus' : 'plus'} size={14} />
              </button>
            ) : null}
            <p className="profile-footnote">
              Siblings are derived only from a shared recorded parent. Cousins are not inferred; spouses appear only when a GEDCOM family record names them.
            </p>
          </section>

          {ged ? (
            <section className="profile-section profile-ged">
              <header className="profile-section__head">
                <h3>From the GEDCOM record</h3>
                <span>Details in the uploaded file</span>
              </header>
              {gedDetails.length ? (
                <dl className="ged-details">
                  {gedDetails.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {ged.facts?.length ? (
                <ul className="ged-facts">
                  {ged.facts.map((fact, i) => (
                    <li key={i}>
                      <span className="ged-facts__label">{fact.label}</span>
                      <span className="ged-facts__value">
                        {fact.value ? <strong>{fact.value}</strong> : null}
                        {fact.date ? <span>{fact.date}</span> : null}
                        {fact.place ? <span>{fact.place}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {ged.notes?.length ? (
                <div className="ged-notes">
                  <h4>Notes</h4>
                  {ged.notes.map((note, i) => (
                    <p key={i}>{note}</p>
                  ))}
                </div>
              ) : null}
              {ged.sources?.length ? (
                <div className="ged-sources">
                  <h4>Sources</h4>
                  <ul>
                    {ged.sources.map((src, i) => (
                      <li key={i}>
                        <strong>{src.title || 'Unnamed source'}</strong>
                        {src.author || src.publication ? <span>{[src.author, src.publication].filter(Boolean).join(' · ')}</span> : null}
                        {src.page ? <span>Page: {src.page}</span> : null}
                        {src.text ? <em>{src.text}</em> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <p className="profile-footnote">
                These details come straight from the GEDCOM file. Blank fields stay blank; nothing is filled in from another record.
              </p>
            </section>
          ) : null}

          <section className="profile-section">
            <header className="profile-section__head">
              <h3>Birth and death places</h3>
              <span>Place-level records</span>
            </header>
            {from || to ? (
              <>
                <JourneyMap from={from} to={to} distance={distance} same={Boolean(from && to && from.id === to.id)} />
                <dl className="profile-places">
                  <div>
                    <dt>Birth place</dt>
                    <dd>{from ? person.bp || from.name : person.bp || 'Not recorded'}</dd>
                    <dd className="profile-fact__note">{from ? `${Math.abs(from.lat).toFixed(2)}°${from.lat >= 0 ? 'N' : 'S'} · ${Math.abs(from.lon).toFixed(2)}°${from.lon >= 0 ? 'E' : 'W'}${from.approximate ? ' · approximate centre' : ''}` : 'No map coordinate in the source'}</dd>
                  </div>
                  <div>
                    <dt>Death place</dt>
                    <dd>{to ? person.dp || to.name : person.living ? 'Living · not applicable' : person.dp || 'Not recorded'}</dd>
                    <dd className="profile-fact__note">{to ? `${Math.abs(to.lat).toFixed(2)}°${to.lat >= 0 ? 'N' : 'S'} · ${Math.abs(to.lon).toFixed(2)}°${to.lon >= 0 ? 'E' : 'W'}${to.approximate ? ' · approximate centre' : ''}` : 'No map coordinate in the source'}</dd>
                  </div>
                </dl>
                <p className="profile-footnote">
                  Places are shown at town, county or country level. A line between birth and death places compares two records; it does not prove a
                  journey.
                </p>
              </>
            ) : (
              <p className="profile-time__empty">No mapped birth or death place is recorded for this life.</p>
            )}
          </section>

          {storyRows.length ? (
            <section className="profile-section profile-stories">
              <header className="profile-section__head">
                <h3>Written into the archive</h3>
                <span>{storyRows.length === 1 ? 'One story' : `${storyRows.length} stories`}</span>
              </header>
              {storyRows.map((story) => (
                <article key={story.id} className="profile-story">
                  <p className="eyebrow">{story.job}</p>
                  <p className="profile-story__text">{story.text}</p>
                  <div className="profile-story__actions">
                    <button type="button" className="cta cta--ghost cta--small" onClick={() => onReadStory(story)}>
                      <Icon name="book" size={15} />
                      <span>Read in Stories</span>
                    </button>
                    {story.url ? (
                      <a className="text-link" href={story.url} target="_blank" rel="noopener noreferrer">
                        <Icon name="source" size={14} /> Source <Icon name="external" size={13} />
                      </a>
                    ) : null}
                  </div>
                </article>
              ))}
            </section>
          ) : null}

          <p className="profile-endnote">
            <Icon name="info" size={14} />{' '}
            {editable
              ? 'This exhibit is built only from the fields recorded in this tree. Empty fields stay empty, not filled with guesses.'
              : 'This exhibit is built only from the fields of the original archive. Empty fields stay empty, not filled with guesses. The original archive is read-only; upload a CSV or GEDCOM copy to edit records.'}
          </p>
        </div>

        <footer className="profile-actions">
          <button type="button" className="cta cta--primary cta--small" onClick={onLocateConstellation}>
            <Icon name="constellation" size={16} />
            <span>Locate in constellation</span>
          </button>
          {birthPlaceId ? (
            <button type="button" className="cta cta--ghost cta--small" onClick={() => onLocateAtlas(birthPlaceId, 'births')}>
              <Icon name="atlas" size={15} />
              <span>Birth place on atlas</span>
            </button>
          ) : null}
          {deathPlaceId ? (
            <button type="button" className="cta cta--ghost cta--small" onClick={() => onLocateAtlas(deathPlaceId, 'deaths')}>
              <Icon name="pin" size={15} />
              <span>Death place on atlas</span>
            </button>
          ) : null}
          <button type="button" className="cta cta--ghost cta--small" onClick={onLocateTimeline}>
            <Icon name="timeline" size={15} />
            <span>See on timeline</span>
          </button>
          {editable ? (
            <button type="button" className="cta cta--ghost cta--small" onClick={onEdit}>
              <Icon name="edit" size={15} />
              <span>Edit record</span>
            </button>
          ) : null}
        </footer>
      </aside>
    </div>
  );
}
