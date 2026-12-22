import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { geoEqualEarth, geoGraticule10, geoInterpolate, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import type { D3ZoomEvent, ZoomBehavior, ZoomTransform } from 'd3-zoom';
import type { GeoPermissibleObjects } from 'd3-geo';
import Icon from '../components/Icons';
import { BranchChips, BranchDot, EraChips, SectionMark } from '../components/Ornaments';
import { useMediaQuery } from '../lib/hooks';
import {
  ERAS,
  YEAR_MAX,
  YEAR_MIN,
  branchById,
  branchName,
  distanceKm,
  land,
  lifespanLabel,
  matchesPeriod,
  meta,
  num,
  people,
  peopleById,
  periodLabel,
  placeById,
} from '../lib/archive';
import type { Person, Place } from '../lib/types';

/* Fixed 1000 × 560 map space. The SVG uses "slice" so the atlas fills any
 * viewport; d3-zoom works in this same coordinate space. */
const MAP_W = 1000;
const MAP_H = 560;
const MAP_CENTER = [476, 286] as const;
const UK_CENTER: [number, number] = [-3.2, 54.2];
const K_UK = 8.6;
const K_WORLD = 1.08;

const projection = geoEqualEarth().fitExtent(
  [
    [14, 14],
    [MAP_W - 14, MAP_H - 14],
  ],
  { type: 'Sphere' },
);
const pathGen = geoPath(projection);
/** SVG path text for a GeoJSON object (empty string when nothing is drawn). */
function renderPath(object: GeoPermissibleObjects): string {
  return pathGen(object) ?? '';
}
/** Projected [x, y] point for a [longitude, latitude] pair. */
function projectPoint(lonlat: [number, number]): [number, number] {
  return projection(lonlat) ?? [0, 0];
}
const spherePath = renderPath({ type: 'Sphere' });
const graticulePath = renderPath(geoGraticule10());
interface CountryFeature {
  properties?: { name?: string } | null;
}
const countryPaths = ((land.features || []) as CountryFeature[]).map((feature, index) => ({
  d: renderPath(feature as GeoPermissibleObjects),
  name: feature.properties?.name || '',
  index,
}));
const WORLD_LABELS: [string, [number, number]][] = [
  ['NORTH AMERICA', [-102, 45]],
  ['SOUTH AMERICA', [-58, -16]],
  ['EUROPE', [14, 51]],
  ['AFRICA', [20, 5]],
  ['ASIA', [92, 45]],
  ['AUSTRALIA', [134, -25]],
  ['NEW ZEALAND', [172, -41]],
];
const worldLabels: { label: string; point: [number, number] }[] = WORLD_LABELS.map(([label, lonlat]) => ({ label, point: projectPoint(lonlat) }));
const UK_LABEL: { label: string; point: [number, number] } = { label: 'BRITAIN & IRELAND', point: projectPoint([-5.2, 55.6]) };

const LENSES = [
  { id: 'births', label: 'Births', icon: 'sparkle', blurb: 'Where lives began' },
  { id: 'deaths', label: 'Deaths', icon: 'pin', blurb: 'Where lives ended' },
  { id: 'journeys', label: 'Journeys', icon: 'route', blurb: 'Birth to death, compared' },
] as const;
type LensId = (typeof LENSES)[number]['id'];

function centreTransform(lonlat: [number, number], k: number): ZoomTransform {
  const [px, py] = projectPoint(lonlat);
  return zoomIdentity.translate(MAP_CENTER[0] - k * px, MAP_CENTER[1] - k * py).scale(k);
}

function dominantBranch(byBranch: Record<string, number>): string {
  let best = 'archive';
  let bestCount = -1;
  for (const id of ['a', 'b', 'c', 'd', 'archive']) {
    const c = byBranch[id] || 0;
    if (c > bestCount) {
      best = id;
      bestCount = c;
    }
  }
  return best;
}

function timeWord(era: string, year: number | null): string {
  if (year != null) return String(year);
  const e = ERAS.find((x) => x.id === era);
  return e && e.id !== 'all' ? e.range : `${YEAR_MIN}—${YEAR_MAX}`;
}

type SelectPerson = (id: number, opts?: { openProfile?: boolean; focus?: boolean }) => void;

interface AtlasTarget {
  placeId: string;
  mode: string;
  personId?: number | null;
  nonce: number;
}

interface AtlasViewProps {
  selectedId: number | null;
  onSelect: SelectPerson;
  branch: string;
  setBranch: (branch: string) => void;
  era: string;
  setEra: (era: string) => void;
  year: number | null;
  setYear: (year: number | null) => void;
  atlasTarget: AtlasTarget | null;
  profileOpen: boolean;
}

interface PlaceMetric {
  id: string;
  place: Place | undefined;
  births: number;
  deaths: number;
  unique: Set<number>;
  byBranch: Record<string, number>;
}

interface PlaceMarker {
  id: string;
  place: Place;
  count: number;
  births: number;
  deaths: number;
  unique: number;
  branch: string;
  px: number;
  py: number;
}

interface ScreenPlace extends PlaceMarker {
  kind: 'place';
  x: number;
  y: number;
  r: number;
  isSelected: boolean;
}

interface ClusterDraft {
  kind: 'cluster';
  key: string;
  ids: string[];
  places: Place[];
  count: number;
  births: number;
  deaths: number;
  sx: number;
  sy: number;
  weight: number;
  branch: string;
  x: number;
  y: number;
}

interface ScreenCluster extends ClusterDraft {
  r: number;
  isSelected: boolean;
  singlePlaceId: string | null;
}

type ScreenMarker = ScreenPlace | ScreenCluster;

interface Route {
  key: string;
  from: Place;
  to: Place;
  count: number;
  byBranch?: Record<string, number>;
  distance: number;
  branch: string;
  d: string;
}

interface SelectedRoute {
  key: string;
  d: string;
  distance: number;
  from: Place;
  to: Place;
}

export default function AtlasView({
  selectedId,
  onSelect,
  branch,
  setBranch,
  era,
  setEra,
  year,
  setYear,
  atlasTarget,
  profileOpen,
}: AtlasViewProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const worldRef = useRef<SVGGElement | null>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const rafRef = useRef(0);
  const pendingRef = useRef<ZoomTransform | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(() => centreTransform(UK_CENTER, K_UK));
  const [lens, setLens] = useState<LensId>('births');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [hoverMarker, setHoverMarker] = useState<ScreenMarker | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [showAllPeople, setShowAllPeople] = useState(false);
  const isMobile = useMediaQuery('(max-width: 860px)');

  /* ---------- d3 zoom ---------- */
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const selection = select<SVGSVGElement, unknown>(svg);
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 90])
      .extent(
        [
          [0, 0],
          [MAP_W, MAP_H],
        ],
      )
      .translateExtent(
        [
          [-120, -90],
          [MAP_W + 120, MAP_H + 90],
        ],
      )
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        if (worldRef.current) worldRef.current.setAttribute('transform', event.transform.toString());
        pendingRef.current = event.transform;
        if (!rafRef.current) {
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = 0;
            if (pendingRef.current) setTransform(pendingRef.current);
          });
        }
      });
    zoomRef.current = z;
    selection.call(z).on('dblclick.zoom', null);
    z.transform(selection, centreTransform(UK_CENTER, K_UK));
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      selection.on('.zoom', null);
      zoomRef.current = null;
    };
  }, []);

  const applyTransform = useCallback((t: ZoomTransform) => {
    const svg = svgRef.current;
    const z = zoomRef.current;
    if (svg && z) select<SVGSVGElement, unknown>(svg).call(z.transform, t);
  }, []);

  const framePlace = useCallback(
    (place: Place | null | undefined, k = 6.4) => {
      if (!place) return;
      applyTransform(centreTransform([place.lon, place.lat], k));
    },
    [applyTransform],
  );

  const frameUK = useCallback(() => applyTransform(centreTransform(UK_CENTER, K_UK)), [applyTransform]);
  const frameWorld = useCallback(() => applyTransform(zoomIdentity.translate(0, 0).scale(K_WORLD)), [applyTransform]);
  const zoomBy = useCallback((factor: number) => {
    const svg = svgRef.current;
    const z = zoomRef.current;
    if (svg && z) select<SVGSVGElement, unknown>(svg).call(z.scaleBy, factor);
  }, []);

  const handleEra = useCallback(
    (id: string) => {
      setEra(id);
      setYear(null);
    },
    [setEra, setYear],
  );

  /* ---------- Shared filtered lives ---------- */
  const activePeople = useMemo<Person[]>(
    () => people.filter((p) => (branch === 'all' || p.branch === branch) && matchesPeriod(p, era, year)),
    [branch, era, year],
  );

  /* ---------- Place metrics for the current lens ---------- */
  const metrics = useMemo(() => {
    const placeMap = new Map<string, PlaceMetric>();
    const ensure = (id: string): PlaceMetric => {
      let m = placeMap.get(id);
      if (!m) {
        m = { id, place: placeById.get(id), births: 0, deaths: 0, unique: new Set<number>(), byBranch: { a: 0, b: 0, c: 0, d: 0, archive: 0 } };
        placeMap.set(id, m);
      }
      return m;
    };
    for (const p of activePeople) {
      if (lens === 'births' && p.bplace) {
        const m = ensure(p.bplace);
        m.births += 1;
        m.unique.add(p.id);
        m.byBranch[p.branch] += 1;
      } else if (lens === 'deaths' && p.dplace) {
        const m = ensure(p.dplace);
        m.deaths += 1;
        m.unique.add(p.id);
        m.byBranch[p.branch] += 1;
      } else if (lens === 'journeys') {
        const ids = new Set([p.bplace, p.dplace].filter((x): x is string => Boolean(x)));
        for (const id of ids) {
          const m = ensure(id);
          if (p.bplace === id) m.births += 1;
          if (p.dplace === id) m.deaths += 1;
          m.unique.add(p.id);
          m.byBranch[p.branch] += 1;
        }
      }
    }
    return placeMap;
  }, [activePeople, lens]);

  const markers = useMemo<PlaceMarker[]>(() => {
    const list: PlaceMarker[] = [];
    for (const m of metrics.values()) {
      const count = lens === 'births' ? m.births : lens === 'deaths' ? m.deaths : m.unique.size;
      if (!count || !m.place) continue;
      const [px, py] = projectPoint([m.place.lon, m.place.lat]);
      list.push({
        id: m.id,
        place: m.place,
        count,
        births: m.births,
        deaths: m.deaths,
        unique: m.unique.size,
        branch: dominantBranch(m.byBranch),
        px,
        py,
      });
    }
    list.sort((a, b) => b.count - a.count || a.place.name.localeCompare(b.place.name));
    return list;
  }, [metrics, lens]);

  /* ---------- Route arcs for the journey lens ---------- */
  const routeData = useMemo<{ routes: Route[]; both: number; different: number; same: number }>(() => {
    if (lens !== 'journeys') return { routes: [], both: 0, different: 0, same: 0 };
    const map = new Map<string, { key: string; from: Place; to: Place; count: number; byBranch: Record<string, number> }>();
    let both = 0;
    let same = 0;
    for (const p of activePeople) {
      if (!p.bplace || !p.dplace) continue;
      both += 1;
      if (p.bplace === p.dplace) {
        same += 1;
        continue;
      }
      const from = placeById.get(p.bplace);
      const to = placeById.get(p.dplace);
      if (!from || !to) continue;
      const key = `${p.bplace}>${p.dplace}`;
      let r = map.get(key);
      if (!r) {
        r = { key, from, to, count: 0, byBranch: { a: 0, b: 0, c: 0, d: 0, archive: 0 } };
        map.set(key, r);
      }
      r.count += 1;
      r.byBranch[p.branch] += 1;
    }
    const routes: Route[] = [...map.values()]
      .map((r) => {
        const fromLonLat: [number, number] = [r.from.lon, r.from.lat];
        const toLonLat: [number, number] = [r.to.lon, r.to.lat];
        const interp = geoInterpolate(fromLonLat, toLonLat);
        const coords = Array.from({ length: 25 }, (_, i) => interp(i / 24));
        const distance = distanceKm(r.from, r.to) ?? 0;
        return {
          ...r,
          distance,
          branch: dominantBranch(r.byBranch),
          d: renderPath({ type: 'LineString', coordinates: coords }),
        };
      })
      .filter((r) => r.d)
      .sort((a, b) => b.count - a.count || b.distance - a.distance);
    return { routes, both, different: both - same, same };
  }, [activePeople, lens]);

  const selectedPerson = selectedId != null ? peopleById.get(selectedId) : null;

  const selectedRoute = useMemo<SelectedRoute | null>(() => {
    if (lens !== 'journeys' || !selectedPerson?.bplace || !selectedPerson?.dplace || selectedPerson.bplace === selectedPerson.dplace) return null;
    const from = placeById.get(selectedPerson.bplace);
    const to = placeById.get(selectedPerson.dplace);
    if (!from || !to) return null;
    const interp = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
    const coords = Array.from({ length: 25 }, (_, i) => interp(i / 24));
    return { key: `sel>${selectedPerson.id}`, d: renderPath({ type: 'LineString', coordinates: coords }), distance: distanceKm(from, to) ?? 0, from, to };
  }, [lens, selectedPerson]);

  const visibleRoutes = useMemo<Route[]>(() => {
    const top = routeData.routes.slice(0, 95);
    if (selectedRoute && !top.some((r) => r.from.id === selectedRoute.from.id && r.to.id === selectedRoute.to.id)) top.push({ ...selectedRoute, count: 1, branch: selectedPerson?.branch || 'archive' });
    return top;
  }, [routeData, selectedRoute, selectedPerson]);

  /* ---------- Apply an atlas request from a profile ---------- */
  useEffect(() => {
    if (!atlasTarget || !atlasTarget.placeId) return;
    const place = placeById.get(atlasTarget.placeId);
    if (!place) return;
    setLens(atlasTarget.mode === 'deaths' ? 'deaths' : 'births');
    setSelectedPlaceId(place.id);
    setShowAllPeople(false);
    setPanelOpen(false);
    // Let the lens change commit before framing; framing is independent of it.
    const id = requestAnimationFrame(() => framePlace(place, 6.2));
    return () => cancelAnimationFrame(id);
  }, [atlasTarget, framePlace]);

  useEffect(() => {
    setShowAllPeople(false);
  }, [selectedPlaceId, lens, branch, era, year]);

  /* ---------- Screen-space markers and clusters ---------- */
  const screen = useMemo<{ list: ScreenMarker[]; labelIds: Set<string> }>(() => {
    const { k, x: tx, y: ty } = transform;
    const visible: (PlaceMarker & { x: number; y: number })[] = [];
    for (const m of markers) {
      const x = tx + k * m.px;
      const y = ty + k * m.py;
      if (x < -40 || x > MAP_W + 40 || y < -40 || y > MAP_H + 40) continue;
      visible.push({ ...m, x, y });
    }
    if (k >= 2.25) {
      const list: ScreenPlace[] = visible.map((m) => ({ ...m, kind: 'place', r: Math.min(10.8, 2.5 + Math.sqrt(m.count) * 0.98), isSelected: m.id === selectedPlaceId }));
      // Thin the labels: at country scale only the busiest places get a name,
      // and each new label must clear the ones already placed.
      const labelIds = new Set<string>();
      if (!isMobile) {
        const minCount = k >= 14 ? 12 : k >= 6 ? 22 : 16;
        const maxLabels = k >= 14 ? 26 : k >= 6 ? 11 : 7;
        const placed: { x: number; y: number; w: number }[] = [];
        const ranked = list
          .filter((m) => m.count >= minCount && !m.isSelected)
          .sort((a, b) => b.count - a.count || a.place.name.localeCompare(b.place.name));
        for (const m of ranked) {
          const w = Math.min(96, Math.max(36, m.place.name.length * 5.2));
          const clash = placed.some((p) => Math.abs(p.y - m.y) < 13 && Math.abs(p.x - m.x) < (p.w + w) * 0.42);
          if (clash) continue;
          placed.push({ x: m.x, y: m.y, w });
          labelIds.add(m.id);
          if (labelIds.size >= maxLabels) break;
        }
      }
      return { list, labelIds };
    }
    // At world scale, merge nearby places into legible clusters.
    const clusters: ClusterDraft[] = [];
    for (const m of visible) {
      let target: ClusterDraft | null = null;
      for (const c of clusters) {
        if (Math.hypot(c.x - m.x, c.y - m.y) < 30) {
          target = c;
          break;
        }
      }
      if (!target) {
        target = { kind: 'cluster', key: m.id, ids: [], places: [], count: 0, births: 0, deaths: 0, sx: 0, sy: 0, weight: 0, branch: m.branch, x: m.x, y: m.y };
        clusters.push(target);
      }
      target.ids.push(m.id);
      target.places.push(m.place);
      target.count += m.count;
      target.births += m.births;
      target.deaths += m.deaths;
      target.weight += m.count;
      target.sx += m.x * m.count;
      target.sy += m.y * m.count;
    }
    const clusterList: ScreenCluster[] = clusters.map((c) => {
      const x = c.weight ? c.sx / c.weight : c.x;
      const y = c.weight ? c.sy / c.weight : c.y;
      return {
        ...c,
        x,
        y,
        r: Math.min(15, 4 + Math.sqrt(c.count) * 0.72),
        isSelected: selectedPlaceId != null && c.ids.includes(selectedPlaceId),
        singlePlaceId: c.ids.length === 1 ? c.ids[0] : null,
        branch: dominantBranch(
          c.ids.reduce(
            (acc, id) => {
              const b = metrics.get(id)?.byBranch;
              if (b) for (const key of Object.keys(acc)) acc[key] += b[key] || 0;
              return acc;
            },
            { a: 0, b: 0, c: 0, d: 0, archive: 0 } as Record<string, number>,
          ),
        ),
      };
    });
    return { list: clusterList, labelIds: new Set<string>() };
  }, [markers, transform, selectedPlaceId, metrics, isMobile]);

  const selectedMarker = useMemo<(PlaceMarker & { x: number; y: number }) | null>(() => {
    // Use the selected marker from clusters too, so a selected place can anchor the tooltip.
    if (!selectedPlaceId) return null;
    const raw = markers.find((m) => m.id === selectedPlaceId);
    if (!raw) return null;
    return { ...raw, x: transform.x + transform.k * raw.px, y: transform.y + transform.k * raw.py };
  }, [markers, selectedPlaceId, transform]);

  /* ---------- Place card data ---------- */
  const placeCard = useMemo(() => {
    if (!selectedPlaceId) return null;
    const place = placeById.get(selectedPlaceId);
    if (!place) return null;
    const list = activePeople.filter((p) => {
      if (lens === 'births') return p.bplace === selectedPlaceId;
      if (lens === 'deaths') return p.dplace === selectedPlaceId;
      return p.bplace === selectedPlaceId || p.dplace === selectedPlaceId;
    });
    list.sort((a, b) => (a.by || 99999) - (b.by || 99999) || a.n.localeCompare(b.n));
    // Count both places across everyone active, not only the current lens list,
    // so "born here" and "died here" stay true in every lens.
    let births = 0;
    let deaths = 0;
    const byBranch: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, archive: 0 };
    for (const p of activePeople) {
      const born = p.bplace === selectedPlaceId;
      const died = p.dplace === selectedPlaceId;
      if (born) births += 1;
      if (died) deaths += 1;
      if (born || died) byBranch[p.branch] += 1;
    }
    return { place, list, byBranch, births, deaths };
  }, [selectedPlaceId, activePeople, lens]);

  const placedBirths = useMemo(() => activePeople.filter((p) => p.bplace).length, [activePeople]);
  const placedDeaths = useMemo(() => activePeople.filter((p) => p.dplace).length, [activePeople]);

  const handleMarkerClick = useCallback(
    (m: ScreenMarker) => {
      if (m.kind === 'cluster' && m.ids.length > 1) {
        // Zoom to the weighted screen centre, converted back to map space.
        const wx = (m.x - transform.x) / transform.k;
        const wy = (m.y - transform.y) / transform.k;
        const target = centreTransformPoints(wx, wy, Math.min(32, Math.max(transform.k * 2.5, 4)));
        applyTransform(target);
        setSelectedPlaceId(null);
      } else {
        setSelectedPlaceId(m.kind === 'cluster' ? m.singlePlaceId : m.id);
      }
    },
    [applyTransform, transform.x, transform.y, transform.k],
  );

  const k = transform.k;
  const initialPlaceLimit = isMobile ? 40 : 9;
  const showWorldLabels = k < 2.8;
  const lensInfo = LENSES.find((l) => l.id === lens) ?? LENSES[0];
  const regionLabels: { label: string; point: [number, number] }[] = showWorldLabels ? (k > 4.2 ? [...worldLabels, UK_LABEL] : worldLabels) : [];

  return (
    <main className={`view atlas-view ${profileOpen ? 'has-panel' : ''}`}>
      <div className="atlas-stage" ref={stageRef}>
        <svg
          ref={svgRef}
          className="atlas-svg"
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          preserveAspectRatio="xMidYMid slice"
          role="group"
          aria-label={`World atlas showing ${lensInfo.label.toLowerCase()} of family members. Each marker is a button: press Enter to open a place or move closer.`}
          onKeyDown={(e) => {
            // Arrow keys move focus between place markers so the map can be explored from the keyboard.
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            const markers = Array.from(e.currentTarget.querySelectorAll<SVGGElement>('.atlas-marker'));
            const index = markers.indexOf(document.activeElement as SVGGElement);
            if (index < 0 || !markers.length) return;
            e.preventDefault();
            const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
            markers[(index + step + markers.length) % markers.length].focus();
          }}
        >
          <defs>
            <radialGradient id="atlas-ocean" cx="50%" cy="42%" r="72%">
              <stop offset="0%" stopColor="var(--atlas-sea-0)" />
              <stop offset="55%" stopColor="var(--atlas-sea-1)" />
              <stop offset="100%" stopColor="var(--atlas-sea-2)" />
            </radialGradient>
            <radialGradient id="atlas-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--atlas-halo-color)" stopOpacity="var(--atlas-halo-opacity)" />
              <stop offset="100%" stopColor="var(--atlas-halo-color)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="atlas-land" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--atlas-land-0)" />
              <stop offset="100%" stopColor="var(--atlas-land-1)" />
            </linearGradient>
            <pattern id="atlas-grain" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r=".55" fill="var(--gold)" opacity=".2" />
              <circle cx="17" cy="12" r=".4" fill="var(--atlas-grain-cool)" opacity=".16" />
              <circle cx="8" cy="25" r=".35" fill="var(--gold)" opacity=".14" />
            </pattern>
            <clipPath id="atlas-globe-clip">
              <path d={spherePath} />
            </clipPath>
          </defs>

          <rect width={MAP_W} height={MAP_H} fill="var(--atlas-sea-2)" />
          <ellipse cx={MAP_W * 0.5} cy={MAP_H * 0.48} rx={MAP_W * 0.52} ry={MAP_H * 0.6} fill="url(#atlas-halo)" />

          <g ref={worldRef}>
            <path d={spherePath} fill="url(#atlas-ocean)" stroke="var(--gold)" strokeOpacity=".3" strokeWidth=".7" vectorEffect="non-scaling-stroke" />
            <path d={graticulePath} fill="none" stroke="var(--atlas-graticule)" strokeOpacity="var(--atlas-graticule-opacity)" strokeWidth=".5" vectorEffect="non-scaling-stroke" />
            <g clipPath="url(#atlas-globe-clip)">
              {countryPaths.map((c) => (
                <path
                  key={c.index}
                  d={c.d}
                  fill={c.index % 3 === 0 ? 'url(#atlas-land)' : c.index % 3 === 1 ? 'var(--atlas-land-a)' : 'var(--atlas-land-b)'}
                  stroke="var(--atlas-coast)"
                  strokeOpacity="var(--atlas-coast-opacity)"
                  strokeWidth=".62"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path d={spherePath} fill="url(#atlas-grain)" opacity="var(--atlas-grain-opacity)" />
              <path d={graticulePath} fill="none" stroke="var(--gold)" strokeOpacity="var(--atlas-graticule-fine-opacity)" strokeWidth=".35" vectorEffect="non-scaling-stroke" />

              {lens === 'journeys'
                ? visibleRoutes.map((r) => {
                    const isSel = selectedRoute && r.from.id === selectedRoute.from.id && r.to.id === selectedRoute.to.id;
                    const col = branchById[r.branch]?.colour || 'var(--gold)';
                    return (
                      <path
                        key={r.key}
                        d={r.d}
                        className={`journey-path ${isSel ? 'journey-path--selected' : ''}`}
                        fill="none"
                        stroke={isSel ? 'var(--highlight)' : col}
                        strokeOpacity={isSel ? 1 : Math.min(0.55, 0.22 + r.count * 0.045)}
                        strokeWidth={isSel ? 0.85 : 0.36 + Math.min(0.5, r.count * 0.05)}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })
                : null}

              {regionLabels.map((l) => (
                <text
                  key={l.label}
                  x={l.point[0]}
                  y={l.point[1]}
                  textAnchor="middle"
                  className="atlas-region-label"
                  style={{ fontSize: `${10.5 / k}px`, letterSpacing: `${1.8 / k}px` }}
                >
                  {l.label}
                </text>
              ))}
            </g>
          </g>

          <g clipPath="url(#atlas-globe-clip)">
            {[...screen.list]
              .sort((a, b) => Number(a.isSelected) - Number(b.isSelected) || a.count - b.count)
              .map((m) => {
              const col = branchById[m.branch]?.colour || 'var(--archive)';
              const countLabel = `${num(m.count)} ${lens === 'births' ? 'born here' : lens === 'deaths' ? 'died here' : 'lives connected'}`;
              const label =
                m.kind === 'cluster'
                  ? `${num(m.count)} lives across ${m.ids.length} ${m.ids.length === 1 ? 'place' : 'places'}`
                  : `${m.place.name}: ${countLabel}. Open place record`;
              const showText = m.kind === 'place' && (m.isSelected || screen.labelIds.has(m.id));
              return (
                <g
                  key={m.kind === 'cluster' ? `c-${m.ids[0]}-${m.ids.length}` : m.id}
                  className={`atlas-marker ${m.isSelected ? 'is-selected' : ''} ${m.kind === 'cluster' ? 'atlas-marker--cluster' : ''}`}
                  transform={`translate(${m.x.toFixed(2)} ${m.y.toFixed(2)})`}
                  role="button"
                  tabIndex={0}
                  aria-label={label}
                  onMouseEnter={() => setHoverMarker(m)}
                  onMouseLeave={() => setHoverMarker(null)}
                  onFocus={() => setHoverMarker(m)}
                  onBlur={() => setHoverMarker(null)}
                  onClick={() => handleMarkerClick(m)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleMarkerClick(m);
                    }
                  }}
                >
                  <circle r={m.r * 2.3} fill={col} opacity={m.isSelected ? 0.2 : 0.1} />
                  {m.isSelected ? <circle className="atlas-marker__pulse" r={m.r + 4.2} fill="none" stroke="var(--highlight)" strokeWidth=".75" /> : null}
                  <circle r={m.r} fill={col} fillOpacity={m.kind === 'cluster' ? 0.9 : 0.88} stroke="var(--atlas-marker-stroke)" strokeWidth=".55" />
                  <circle r={Math.max(0.8, m.r * 0.26)} fill="var(--atlas-marker-core)" opacity="var(--atlas-marker-core-opacity)" />
                  {m.kind === 'cluster' && m.ids.length > 1 ? (
                    <text y=".45" textAnchor="middle" className="atlas-cluster-label">
                      {num(m.count)}
                    </text>
                  ) : null}
                  {m.isSelected && m.kind === 'place' && !showText ? (
                    <text y={-m.r - 5} textAnchor="middle" className="atlas-marker__label">
                      {m.place.name}
                    </text>
                  ) : null}
                  {showText ? (
                    <text y={m.r + 10.5} textAnchor="middle" className="atlas-marker__label atlas-marker__label--small">
                      {m.place.name.length > 19 ? `${m.place.name.slice(0, 18)}…` : m.place.name}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {hoverMarker ? (
              <g
                className="atlas-tooltip"
                transform={`translate(${Math.min(MAP_W - 130, Math.max(130, hoverMarker.x))} ${hoverMarker.y - hoverMarker.r - (hoverMarker.y < 95 ? -hoverMarker.r * 2 - 58 : 44)})`}
                pointerEvents="none"
              >
                <rect x="-122" y="-32" width="244" height={hoverMarker.kind === 'cluster' ? 62 : 56} rx="2" />
                <text y="-11" textAnchor="middle" className="atlas-tooltip__title">
                  {hoverMarker.kind === 'cluster'
                    ? hoverMarker.ids.length === 1
                      ? hoverMarker.places[0].name
                      : `${hoverMarker.ids.length} places cluster`
                    : hoverMarker.place.name}
                </text>
                <text y="8" textAnchor="middle" className="atlas-tooltip__line">
                  {hoverMarker.kind === 'cluster'
                    ? `${num(hoverMarker.count)} ${lens === 'births' ? 'births' : lens === 'deaths' ? 'deaths' : 'lives'} in view`
                    : `${num(hoverMarker.count)} ${lens === 'births' ? 'born here' : lens === 'deaths' ? 'died here' : 'lives connected'}`}
                </text>
                <text y={hoverMarker.kind === 'cluster' ? 23 : 22} textAnchor="middle" className="atlas-tooltip__hint">
                  {hoverMarker.kind === 'cluster' && hoverMarker.ids.length > 1 ? 'Click to move closer' : 'Click for the names'}
                </text>
              </g>
            ) : null}
          </g>
        </svg>

        <header className="view-heading atlas-heading">
          <SectionMark index="02" label="The Family Atlas" />
          <h1>
            Where their lives <em>took place.</em>
          </h1>
          <p>Births, deaths and the distance between them, drawn from {num(meta.mappedPlaces ?? 0)} mapped places at town, county and country level.</p>
        </header>

        <aside className={`control-panel atlas-panel ${panelOpen ? 'is-open' : ''}`} aria-label="Atlas controls">
          <div className="control-panel__head">
            <div>
              <p className="eyebrow">Read the map</p>
              <h2>{lensInfo.label}</h2>
            </div>
            <button
              type="button"
              className="icon-button panel-toggle"
              onClick={() => setPanelOpen((o) => !o)}
              aria-expanded={panelOpen}
              aria-label={panelOpen ? 'Hide atlas controls' : 'Show atlas controls'}
            >
              <Icon name={panelOpen ? 'close' : 'filter'} size={18} />
            </button>
          </div>
          <div className="control-panel__body">
            <div className="lens-tabs" role="group" aria-label="Map lens">
              {LENSES.map((l) => (
                <button key={l.id} type="button" className={lens === l.id ? 'is-active' : ''} aria-pressed={lens === l.id} onClick={() => setLens(l.id)}>
                  <Icon name={l.icon} size={15} />
                  <span>{l.label}</span>
                </button>
              ))}
            </div>
            <p className="control-note control-note--first">{lensInfo.blurb}. Markers grow with the number of lives at that place.</p>

            <div className="control-group">
              <p className="control-label">Family line</p>
              <BranchChips value={branch} onChange={setBranch} compact counts />
            </div>
            <div className="control-group">
              <p className="control-label">Period</p>
              <EraChips era={era} year={year} onEra={handleEra} onClearYear={() => setYear(null)} eras={ERAS} compact />
            </div>

            <div className="control-summary atlas-summary">
              <div>
                <strong>{num(activePeople.length)}</strong>
                <span>{periodLabel(era, year)}</span>
              </div>
              <div>
                {lens === 'journeys' ? (
                  <>
                    <strong>{num(routeData.different)}</strong>
                    <span>birth-to-death comparisons</span>
                  </>
                ) : lens === 'births' ? (
                  <>
                    <strong>{num(placedBirths)}</strong>
                    <span>birth places mapped</span>
                  </>
                ) : (
                  <>
                    <strong>{num(placedDeaths)}</strong>
                    <span>death places mapped</span>
                  </>
                )}
              </div>
            </div>

            <div className="atlas-frame-buttons">
              <button type="button" className="cta cta--ghost cta--small" onClick={frameUK}>
                <Icon name="locate" size={15} />
                <span>Britain &amp; Ireland</span>
              </button>
              <button type="button" className="cta cta--ghost cta--small" onClick={frameWorld}>
                <Icon name="atlas" size={15} />
                <span>Whole world</span>
              </button>
            </div>
            {selectedMarker ? (
              <button type="button" className="cta cta--ghost cta--small" onClick={() => framePlace(selectedMarker.place, 6.2)}>
                <Icon name="locate" size={15} />
                <span>Centre on {selectedMarker.place.name}</span>
              </button>
            ) : null}
          </div>
        </aside>

        <div className="map-tools" role="group" aria-label="Map zoom controls">
          <button type="button" onClick={() => zoomBy(1.45)} aria-label="Zoom in">
            <Icon name="plus" size={18} />
          </button>
          <button type="button" onClick={() => zoomBy(1 / 1.45)} aria-label="Zoom out">
            <Icon name="minus" size={18} />
          </button>
          <button type="button" onClick={() => (selectedPlaceId ? framePlace(placeById.get(selectedPlaceId), 6.2) : frameUK())} aria-label="Recentre map">
            <Icon name="locate" size={17} />
          </button>
        </div>

        {placeCard ? (
          <section className="place-card" aria-label={`Place: ${placeCard.place.name}`}>
            <header className="place-card__head">
              <div>
                <p className="eyebrow">Place record</p>
                <h2>{placeCard.place.name}</h2>
                <p className="place-card__coords">
                  {Math.abs(placeCard.place.lat).toFixed(2)}°{placeCard.place.lat >= 0 ? 'N' : 'S'} · {Math.abs(placeCard.place.lon).toFixed(2)}°
                  {placeCard.place.lon >= 0 ? 'E' : 'W'}
                  {placeCard.place.approximate ? ' · approximate centre' : ''}
                </p>
              </div>
              <button type="button" className="icon-button" onClick={() => setSelectedPlaceId(null)} aria-label="Close place record">
                <Icon name="close" size={17} />
              </button>
            </header>

            <div className="place-card__counts">
              <div>
                <strong>{num(placeCard.births)}</strong>
                <span>{lens === 'journeys' ? 'recorded births here' : 'born here'}</span>
              </div>
              <div>
                <strong>{num(placeCard.deaths)}</strong>
                <span>{lens === 'journeys' ? 'recorded deaths here' : 'died here'}</span>
              </div>
            </div>

            <div className="place-card__breakdown" aria-label="Family lines represented">
              {Object.entries(placeCard.byBranch)
                .filter(([, c]) => c > 0)
                .sort((a, b) => b[1] - a[1])
                .map(([id, c]) => (
                  <span key={id} style={{ '--bar': branchById[id].colour } as CSSProperties}>
                    <BranchDot branch={id} size={6} />
                    {branchName(id)} <em>{c}</em>
                  </span>
                ))}
            </div>

            {lens === 'journeys' && placeCard.list.some((p) => p.bplace && p.dplace && p.bplace !== p.dplace) ? (
              <p className="place-card__note">
                Lines compare the recorded birth place with the recorded death place. They do not prove a journey.
              </p>
            ) : null}

            {placeCard.list.length ? (
              <>
                <ul className="place-card__people">
                  {placeCard.list.slice(0, showAllPeople ? 80 : initialPlaceLimit).map((p) => {
                    const counterpart =
                      lens === 'births'
                        ? p.dplace && p.bplace === selectedPlaceId
                          ? placeById.get(p.dplace)
                          : null
                        : lens === 'deaths'
                          ? p.bplace
                            ? placeById.get(p.bplace)
                            : null
                          : null;
                    const counterpartId = lens === 'journeys' ? (p.bplace === selectedPlaceId ? p.dplace : p.bplace) : null;
                    const other = counterpart || (counterpartId ? placeById.get(counterpartId) : null);
                    return (
                      <li key={p.id}>
                        <button type="button" className={`place-person ${p.id === selectedId ? 'is-selected' : ''}`} onClick={() => onSelect(p.id, { openProfile: true })}>
                          <BranchDot branch={p.branch} size={6} />
                          <span className="place-person__main">
                            <strong>{p.n}</strong>
                            <small>
                              {lifespanLabel(p)}
                              {other ? ` · ${lens === 'births' ? 'died' : 'born'} ${other.name}${p.bplace && p.dplace && p.bplace !== p.dplace && (lens === 'journeys' || lens === 'births' || lens === 'deaths') ? '' : ''}` : ''}
                              {other && p.bplace !== p.dplace && lens === 'journeys' ? '' : ''}
                            </small>
                          </span>
                          <Icon name="chevronRight" size={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {placeCard.list.length > initialPlaceLimit ? (
                  <button type="button" className="text-link place-card__more" onClick={() => setShowAllPeople((v) => !v)}>
                    {showAllPeople ? 'Show fewer' : `Show ${Math.min(80, placeCard.list.length) - initialPlaceLimit} more`} <Icon name="chevronDown" size={14} />
                  </button>
                ) : null}
              </>
            ) : (
              <p className="place-card__empty">No lives match the current line and period at this place. Clear a filter or choose another place.</p>
            )}
          </section>
        ) : null}

        <div className="atlas-footnote">
          {lens === 'journeys' ? (
            <>
              <strong>{num(routeData.both)}</strong> lives have both places recorded. <strong>{num(routeData.different)}</strong> compare different places;{' '}
              <strong>{num(routeData.same)}</strong> share the same place. Lines do not prove a journey.
            </>
          ) : (
            <>
              A living atlas for <strong>{timeWord(era, year)}</strong> · <strong>{num(activePeople.length)}</strong> lives in view · place names are shown at
              town, county or country level. Street addresses are left out.
            </>
          )}
        </div>

        <div className="atlas-zoom-hint" aria-hidden="true">
          <span>Scroll or pinch to zoom</span>
          <span>Drag to pan</span>
          <span>Select a marker</span>
        </div>
      </div>
    </main>
  );
}

function centreTransformPoints(x: number, y: number, k: number): ZoomTransform {
  return zoomIdentity.translate(MAP_CENTER[0] - k * x, MAP_CENTER[1] - k * y).scale(k);
}
