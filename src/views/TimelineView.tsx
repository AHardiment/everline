import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, Dispatch, PointerEvent as ReactPointerEvent, SetStateAction } from 'react';
import Icon from '../components/Icons';
import { BranchChips, BranchDot, EraChips, SectionMark } from '../components/Ornaments';
import { useElementSize } from '../lib/hooks';
import {
  ERAS,
  PRESENT,
  YEAR_MAX,
  YEAR_MIN,
  aliveInEra,
  aliveInYear,
  branchById,
  branchOf,
  branchName,
  eraById,
  isConnected,
  lifeRange,
  lifespanLabel,
  meta,
  num,
  people,
  peopleById,
  periodLabel,
} from '../lib/archive';
import type { Person, ResolvedTheme } from '../lib/types';

const PAD = { l: 58, r: 22, t: 22, b: 38 };
const MIN_SPAN = 16;
const AGE_CANDIDATES = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const BIN_CANDIDATES = [1, 2, 5, 10, 20, 25, 50, 100];
const STACK_ORDER = ['archive', 'a', 'b', 'c', 'd'];
const QUICK_IDS = [2333, 321, 1898, 82];

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

interface TimelinePalette {
  light: boolean;
  ink: number[];
  archive: string;
  wash1: string;
  wash2: string;
  wash3: string;
  grid: string;
  tick: string;
  axis: string;
  axisLabel: string;
  caption: string;
  silhouette: string;
  hover: string;
  select: string;
  halo: string;
  markerLineOn: string;
  markerLineOff: string;
  markerOn: string;
  markerOff: string;
  markerTextOn: string;
  markerTextOff: string;
}

/* Canvas colours come from CSS custom properties so they follow the theme and accent. */
function readTimelinePalette(theme: ResolvedTheme): TimelinePalette {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string): string => cs.getPropertyValue(name).trim();
  const channels = (name: string): number[] => v(name).split(/\s+/).map((n) => Number(n) || 0);
  return {
    light: theme === 'light',
    ink: channels('--ink-rgb'),
    archive: v('--archive') || '#8e93b8',
    wash1: v('--timeline-wash-1'),
    wash2: v('--timeline-wash-2'),
    wash3: v('--timeline-wash-3'),
    grid: v('--timeline-grid'),
    tick: v('--timeline-tick'),
    axis: v('--timeline-axis'),
    axisLabel: v('--timeline-axis-label'),
    caption: v('--timeline-caption'),
    silhouette: v('--timeline-silhouette'),
    hover: v('--timeline-hover'),
    select: v('--timeline-select'),
    halo: v('--timeline-halo'),
    markerLineOn: v('--timeline-marker-line-on'),
    markerLineOff: v('--timeline-marker-line-off'),
    markerOn: v('--timeline-marker-on'),
    markerOff: v('--timeline-marker-off'),
    markerTextOn: v('--timeline-marker-text-on'),
    markerTextOff: v('--timeline-marker-text-off'),
  };
}

// On light paper, pastel branch colours need ink mixed in to stay readable as thin lines.
function threadColour(hex: string, palette: TimelinePalette): string {
  if (!palette.light || typeof hex !== 'string') return hex;
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return hex;
  const n = parseInt(match[1], 16);
  const mix = 0.42;
  const r = Math.round(((n >> 16) & 255) * (1 - mix) + palette.ink[0] * mix);
  const g = Math.round(((n >> 8) & 255) * (1 - mix) + palette.ink[1] * mix);
  const b = Math.round((n & 255) * (1 - mix) + palette.ink[2] * mix);
  return `rgb(${r}, ${g}, ${b})`;
}

function getTicks(v0: number, v1: number): { ticks: number[]; step: number } {
  const span = v1 - v0;
  const step = AGE_CANDIDATES.find((s) => span / s <= 10) || 1000;
  const first = Math.ceil(v0 / step) * step;
  const ticks: number[] = [];
  for (let y = first; y <= v1 + 1e-6; y += step) ticks.push(y);
  return { ticks, step };
}

function getBinSize(span: number): number {
  return BIN_CANDIDATES.find((b) => span / b <= 32) || 100;
}

function initialRange(era: string, year: number | null): [number, number] {
  if (year != null) {
    const half = 55;
    let a = Math.max(YEAR_MIN, year - half);
    let b = Math.min(YEAR_MAX, year + half);
    if (b - a < 60) b = Math.min(YEAR_MAX, a + 60);
    if (b - a < 60) a = Math.max(YEAR_MIN, b - 60);
    return [a, b];
  }
  if (era && era !== 'all' && eraById[era]) {
    const e = eraById[era];
    return [e.start, Math.min(YEAR_MAX, e.end)];
  }
  return [YEAR_MIN, YEAR_MAX];
}

type SelectPerson = (id: number, opts?: { openProfile?: boolean; focus?: boolean }) => void;

interface TimelineTarget {
  id: number;
  nonce: number;
}

interface TimelineViewProps {
  selectedId: number | null;
  onSelect: SelectPerson;
  branch: string;
  setBranch: (branch: string) => void;
  era: string;
  setEra: (era: string) => void;
  year: number | null;
  setYear: Dispatch<SetStateAction<number | null>>;
  timelineTarget: TimelineTarget | null;
  profileOpen: boolean;
  theme: ResolvedTheme;
}

interface TimelineLayout {
  left: number;
  plotW: number;
  top: number;
  bottom: number;
  histTop: number;
  histBottom: number;
  threadTop: number;
  threadBottom: number;
  xOf: (year: number) => number;
  v0: number;
  v1: number;
}

interface HitRow {
  id: number;
  y: number;
  x1: number;
  x2: number;
  active: boolean;
  selected: boolean;
}

interface DragState {
  x: number;
  startRange: [number, number];
  moved: boolean;
  pointerId: number;
}

interface HoverState {
  id: number;
  x: number;
  y: number;
}

interface DotOnly {
  p: Person;
  y: number;
  isActive: boolean;
  isSel: boolean;
  isHover: boolean;
  connected: boolean;
  col: string;
  x1: number;
}

interface Bin {
  start: number;
  end: number;
  counts: Record<string, number>;
  total: number;
}

export default function TimelineView({
  selectedId,
  onSelect,
  branch,
  setBranch,
  era,
  setEra,
  year,
  setYear,
  timelineTarget,
  profileOpen,
  theme,
}: TimelineViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<TimelineLayout | null>(null);
  const hitRowsRef = useRef<HitRow[]>([]);
  const viewRangeRef = useRef<[number, number]>([YEAR_MIN, YEAR_MAX]);
  const dragRef = useRef<DragState | null>(null);
  const lastTickRef = useRef(0);
  const size = useElementSize(wrapRef);
  const [docTheme, setDocTheme] = useState<ResolvedTheme>(() => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'));
  useEffect(() => {
    const onTheme = (e: Event) => {
      const detail = (e as CustomEvent<{ theme?: string }>).detail;
      setDocTheme(detail?.theme === 'light' ? 'light' : 'dark');
    };
    window.addEventListener('archive:themechange', onTheme);
    return () => window.removeEventListener('archive:themechange', onTheme);
  }, []);
  const activeTheme: ResolvedTheme = theme === 'light' || theme === 'dark' ? theme : docTheme;

  const [viewRange, setViewRange] = useState<[number, number]>(() => initialRange(era, year));
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<HoverState | null>(null);
  const hoverId = hover?.id ?? null;

  viewRangeRef.current = viewRange;

  const eraObj = eraById[era];
  const periodActive = year != null || (era && era !== 'all');
  const markerYear = year != null ? year : era && era !== 'all' && eraObj ? eraObj.anchor : 1850;

  const branchPeople = useMemo<Person[]>(() => {
    if (branch === 'all') return people;
    return people.filter((p) => p.branch === branch || p.id === selectedId);
  }, [branch, selectedId]);

  const activeIds = useMemo<Set<number>>(() => {
    const set = new Set<number>();
    for (const p of branchPeople) {
      if (branch !== 'all' && p.branch !== branch && p.id !== selectedId) continue;
      if (year != null) {
        if (aliveInYear(p, year)) set.add(p.id);
      } else if (era && era !== 'all') {
        if (aliveInEra(p, era)) set.add(p.id);
      } else {
        set.add(p.id);
      }
    }
    return set;
  }, [branchPeople, branch, era, year, selectedId]);

  const activeCount = useMemo(() => {
    if (!periodActive) return branchPeople.length;
    let n = 0;
    for (const p of branchPeople) {
      if (branch !== 'all' && p.branch !== branch && p.id !== selectedId) continue;
      if (activeIds.has(p.id)) n += 1;
    }
    return n;
  }, [activeIds, branchPeople, branch, periodActive, selectedId]);

  const datedCount = useMemo(() => branchPeople.filter((p) => p.by).length, [branchPeople]);
  const undatedCount = Math.max(0, branchPeople.length - datedCount);
  const selectedPerson = selectedId != null ? peopleById.get(selectedId) : null;

  const quickPeople = useMemo<Person[]>(() => {
    if (!meta.imported) return QUICK_IDS.map((id) => peopleById.get(id)).filter((p): p is Person => Boolean(p));
    const linked = people.filter((p) => p.by && isConnected(p));
    const dated = people.filter((p) => p.by);
    return (linked.length ? linked : dated.length ? dated : people).slice(0, 4);
  }, []);

  const sliderTicks = useMemo(() => {
    if (YEAR_MIN === 1040 && YEAR_MAX === 2026) return [1040, 1200, 1400, 1600, 1800, 2000, 2026];
    return Array.from({ length: 7 }, (_, i) => Math.round(YEAR_MIN + ((YEAR_MAX - YEAR_MIN) * i) / 6));
  }, []);

  const readout = useMemo(() => {
    if (year != null) {
      return { big: String(year), small: `Alive in ${year}`, kicker: 'A single year' };
    }
    if (era && era !== 'all' && eraObj) {
      return { big: eraObj.label, small: `${eraObj.name} · ${eraObj.range}`, kicker: 'A historical period' };
    }
    return { big: `${YEAR_MIN}—${YEAR_MAX}`, small: 'The recorded span', kicker: 'The long view' };
  }, [era, eraObj, year]);

  /* ---------- Range helpers ---------- */
  const fitAll = useCallback(() => {
    setPlaying(false);
    setViewRange([YEAR_MIN, YEAR_MAX]);
  }, []);

  const zoomAt = useCallback(
    (px: number, factor: number) => {
      const layout = layoutRef.current;
      if (!layout) return;
      const [r0, r1] = viewRangeRef.current;
      const span = r1 - r0;
      const newSpan = clamp(span * factor, MIN_SPAN, YEAR_MAX - YEAR_MIN);
      const t = clamp((px - layout.left) / layout.plotW, 0, 1);
      const anchor = r0 + t * span;
      let a = anchor - t * newSpan;
      a = clamp(a, YEAR_MIN, YEAR_MAX - newSpan);
      setViewRange([Math.round(a), Math.round(a + newSpan)]);
    },
    [],
  );

  const zoomCentre = useCallback(
    (factor: number) => {
      const layout = layoutRef.current;
      const [r0, r1] = viewRangeRef.current;
      const span = r1 - r0;
      const anchor = clamp(year != null ? year : markerYear, r0, r1);
      const t = (anchor - r0) / span;
      const newSpan = clamp(span * factor, MIN_SPAN, YEAR_MAX - YEAR_MIN);
      let a = anchor - t * newSpan;
      a = clamp(a, YEAR_MIN, YEAR_MAX - newSpan);
      setViewRange([Math.round(a), Math.round(a + newSpan)]);
      if (layout) {
        // No pan needed; viewRange state drives the redraw.
      }
    },
    [markerYear, year],
  );

  const handleEra = useCallback(
    (id: string) => {
      setPlaying(false);
      setEra(id);
      setYear(null);
      if (id === 'all') {
        setViewRange([YEAR_MIN, YEAR_MAX]);
      } else {
        const e = eraById[id];
        if (e) setViewRange([e.start, Math.min(YEAR_MAX, e.end)]);
      }
    },
    [setEra, setYear],
  );

  const handleSlider = useCallback(
    (value: string | number) => {
      setPlaying(false);
      const y = clamp(Number(value), YEAR_MIN, YEAR_MAX);
      setEra('all');
      setYear(y);
      setViewRange(([a, b]) => {
        if (y >= a && y <= b) return [a, b];
        const half = Math.max(40, Math.round((b - a) / 2));
        let na = Math.max(YEAR_MIN, y - half);
        let nb = Math.min(YEAR_MAX, na + half * 2);
        if (nb - na < 60) {
          nb = Math.min(YEAR_MAX, y + 30);
          na = Math.max(YEAR_MIN, nb - 60);
        }
        return [Math.round(na), Math.round(nb)];
      });
    },
    [setEra, setYear],
  );

  /* ---------- External request from a profile ---------- */
  useEffect(() => {
    if (!timelineTarget || !timelineTarget.nonce) return;
    const p = peopleById.get(timelineTarget.id);
    setPlaying(false);
    if (p && p.by) {
      const end = p.dy || PRESENT;
      const a = Math.max(YEAR_MIN, p.by - 10);
      let b = Math.min(YEAR_MAX, Math.max(p.by + 55, end + 10));
      if (b - a < 60) b = Math.min(YEAR_MAX, a + 60);
      setViewRange([Math.round(a), Math.round(b)]);
    } else {
      setViewRange([YEAR_MIN, YEAR_MAX]);
    }
  }, [timelineTarget]);

  /* ---------- Playback ---------- */
  const startPlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (year == null) {
      const [a] = viewRangeRef.current;
      // Start at the left edge of the current window, or at the beginning.
      setEra('all');
      setYear(a >= YEAR_MAX ? YEAR_MIN : Math.round(a));
      if (a >= YEAR_MAX) setViewRange([YEAR_MIN, YEAR_MAX]);
    }
    setPlaying(true);
  }, [playing, setEra, setYear, year]);

  useEffect(() => {
    if (!playing) return undefined;
    lastTickRef.current = 0;
    let raf = 0;
    const step = (now: number) => {
      raf = requestAnimationFrame(step);
      if (now - lastTickRef.current < 55) return;
      const [a, b] = viewRangeRef.current;
      const speed = Math.max(3.5, (b - a) / 30); // traverse the window in about 30 seconds
      const dt = lastTickRef.current ? (now - lastTickRef.current) / 1000 : 0.055;
      lastTickRef.current = now;
      setYear((current) => {
        const base = current == null ? a : current;
        const next = base + speed * dt;
        if (next >= b) {
          setPlaying(false);
          return Math.round(b);
        }
        return Math.round(next);
      });
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, setYear]);

  /* ---------- Canvas drawing ---------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 10 || size.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = size.width;
    const h = size.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const [v0, v1] = viewRange;
    const span = Math.max(1, v1 - v0);
    const left = PAD.l;
    const plotW = Math.max(10, w - PAD.l - PAD.r);
    const top = PAD.t;
    const bottom = h - PAD.b;
    const plotH = bottom - top;
    const histH = Math.round(plotH * 0.27);
    const histTop = top + 6;
    const histBottom = histTop + histH;
    const threadTop = histBottom + 26;
    const threadBottom = bottom - 2;
    const threadH = Math.max(10, threadBottom - threadTop);
    const xOf = (y: number): number => left + ((y - v0) / span) * plotW;
    layoutRef.current = { left, plotW, top, bottom, histTop, histBottom, threadTop, threadBottom, xOf, v0, v1 };
    hitRowsRef.current = [];

    const fontUI = '"Manrope", Arial, sans-serif';
    const palette = readTimelinePalette(activeTheme);

    // Very subtle plot wash so the threads have a floor.
    const wash = ctx.createLinearGradient(0, histTop, 0, bottom);
    wash.addColorStop(0, palette.wash1);
    wash.addColorStop(0.6, palette.wash2);
    wash.addColorStop(1, palette.wash3);
    ctx.fillStyle = wash;
    ctx.fillRect(left, top, plotW, plotH);

    const { ticks, step } = getTicks(v0, v1);

    // Grid and axis baseline.
    ctx.save();
    ctx.lineWidth = 1;
    ctx.font = `600 10.5px ${fontUI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const tick of ticks) {
      const x = Math.round(xOf(tick)) + 0.5;
      ctx.strokeStyle = palette.grid;
      ctx.beginPath();
      ctx.moveTo(x, histTop - 2);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.fillStyle = palette.tick;
      ctx.fillText(String(tick), x, bottom + 11);
    }
    ctx.strokeStyle = palette.axis;
    ctx.beginPath();
    ctx.moveTo(left, bottom + 0.5);
    ctx.lineTo(left + plotW, bottom + 0.5);
    ctx.stroke();
    ctx.restore();

    const axisLabel = step < 100 ? 'Years' : step === 100 ? 'Years · one tick = a century' : `Years · one tick = ${step} years`;
    ctx.save();
    ctx.font = `600 9px ${fontUI}`;
    ctx.fillStyle = palette.axisLabel;
    ctx.textAlign = 'right';
    ctx.fillText(axisLabel.toUpperCase(), left + plotW, bottom + 25);
    ctx.restore();

    // Region captions.
    ctx.save();
    ctx.font = `600 9px ${fontUI}`;
    ctx.fillStyle = palette.caption;
    ctx.textAlign = 'left';
    ctx.fillText('BIRTHS OVER TIME', left + 8, histTop + 2);
    ctx.fillText('LIVES AS THREADS · ONE RECORDED LIFESPAN PER LINE', left + 8, threadTop - 14);
    ctx.restore();

    // Stacked birth histogram.
    const binSize = getBinSize(span);
    const binStart = Math.floor(v0 / binSize) * binSize;
    const bins: Bin[] = [];
    for (let b = binStart; b < v1; b += binSize) {
      bins.push({
        start: b,
        end: b + binSize,
        counts: { archive: 0, a: 0, b: 0, c: 0, d: 0 },
        total: 0,
      });
    }
    const binIndex = (y: number): number => Math.floor((y - binStart) / binSize);
    for (const p of branchPeople) {
      if (!p.by || p.by < v0 || p.by > v1) continue;
      const i = binIndex(p.by);
      const bin = bins[i];
      if (!bin) continue;
      if (branch !== 'all' && p.branch !== branch && p.id !== selectedId) continue;
      bin.counts[p.branch] += 1;
      bin.total += 1;
    }
    const maxTotal = Math.max(1, ...bins.map((b) => b.total));
    ctx.save();
    for (const bin of bins) {
      const xa = Math.max(left, xOf(Math.max(v0, bin.start)));
      const xb = Math.min(left + plotW, xOf(Math.min(v1, bin.end)));
      const bw = Math.max(1, xb - xa - 1.2);
      let yCursor = histBottom;
      for (const bid of STACK_ORDER) {
        const count = bin.counts[bid];
        if (!count) continue;
        const bh = (count / maxTotal) * histH;
        const col = threadColour(branchById[bid]?.colour || palette.archive, palette);
        ctx.globalAlpha = palette.light ? (bid === 'archive' ? 0.4 : 0.72) : bid === 'archive' ? 0.28 : 0.56;
        ctx.fillStyle = col;
        ctx.fillRect(xa, yCursor - bh, bw, Math.max(0.8, bh - 0.5));
        yCursor -= bh;
      }
    }
    ctx.restore();
    // Top edge of the histogram silhouette.
    ctx.save();
    ctx.strokeStyle = palette.silhouette;
    ctx.lineWidth = 1;
    ctx.beginPath();
    bins.forEach((bin, i) => {
      const x = (Math.max(left, xOf(Math.max(v0, bin.start))) + Math.min(left + plotW, xOf(Math.min(v1, bin.end)))) / 2;
      const y = histBottom - (bin.total / maxTotal) * histH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    // Lifespan threads, ordered by birth year like a woven page of lives.
    const rows = branchPeople
      .filter((p) => p.by)
      .sort((a, b) => a.by - b.by || a.id - b.id);
    const n = rows.length;
    let hoverRow: HitRow | null = null;
    const dotsOnly: DotOnly[] = [];

    ctx.save();
    ctx.lineCap = 'round';
    rows.forEach((p, index) => {
      const y = threadTop + ((index + 0.5) / Math.max(1, n)) * threadH;
      const range = lifeRange(p);
      const isActive = activeIds.has(p.id);
      const isSel = p.id === selectedId;
      const isHover = hoverId != null && p.id === hoverId;
      const connected = isConnected(p);
      const col = threadColour(branchById[p.branch]?.colour || palette.archive, palette);
      const x1 = xOf(p.by);
      if (p.by > v1) return;

      if (!range) {
        // A birth year with no death year: plot the recorded birth only. No lifespan is implied.
        if (p.by >= v0) dotsOnly.push({ p, y, isActive, isSel, isHover, connected, col, x1 });
        return;
      }

      const end = range[1];
      if (end < v0) return;
      const startX = xOf(Math.max(v0, range[0]));
      const endX = xOf(Math.min(v1, end));
      if (endX < left || startX > left + plotW) return;
      let alpha;
      if (isSel || isHover) alpha = 1;
      else if (isActive) alpha = connected ? 0.78 : p.branch === 'archive' ? 0.4 : 0.64;
      else alpha = connected ? 0.14 : 0.065;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = isSel || isHover ? palette.select : col;
      ctx.lineWidth = isSel ? 2.6 : isHover ? 1.7 : isActive && connected ? 1.25 : 0.9;
      ctx.beginPath();
      ctx.moveTo(startX, y);
      ctx.lineTo(Math.max(startX + 0.7, endX), y);
      ctx.stroke();

      if (isActive || isSel || isHover) {
        ctx.globalAlpha = Math.min(1, alpha + 0.1);
        ctx.fillStyle = isSel || isHover ? palette.select : col;
        ctx.beginPath();
        ctx.arc(clamp(x1, left, left + plotW), y, isSel ? 2.2 : 1.25, 0, Math.PI * 2);
        ctx.fill();
      }

      const hit = {
        id: p.id,
        y,
        x1: Math.max(left, startX) - 4,
        x2: Math.min(left + plotW, Math.max(startX + 0.7, endX)) + 4,
        active: isActive,
        selected: isSel,
      };
      hitRowsRef.current.push(hit);
      if (isHover) hoverRow = hit;

      if (isSel) {
        // A soft halo behind the selected thread.
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = palette.halo;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(Math.max(startX + 0.7, endX), y);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Birth-only markers, drawn after lines so they remain visible.
    for (const d of dotsOnly) {
      const alpha = d.isSel || d.isHover ? 1 : d.isActive ? (d.connected ? 0.85 : 0.5) : 0.12;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.isSel || d.isHover ? palette.select : d.col;
      ctx.beginPath();
      ctx.arc(clamp(d.x1, left, left + plotW), d.y, d.isSel || d.isHover ? 2.1 : 1.15, 0, Math.PI * 2);
      ctx.fill();
      const hit = { id: d.p.id, y: d.y, x1: d.x1 - 4, x2: d.x1 + 4, active: d.isActive, selected: d.isSel };
      hitRowsRef.current.push(hit);
      if (d.isHover) hoverRow = hit;
    }
    ctx.restore();

    if (hoverRow) {
      ctx.save();
      ctx.strokeStyle = palette.hover;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(hoverRow.x1 + 2, hoverRow.y);
      ctx.lineTo(hoverRow.x2 - 2, hoverRow.y);
      ctx.stroke();
      ctx.restore();
    }

    // Focus / scrub line.
    if (markerYear >= v0 && markerYear <= v1) {
      const fx = Math.round(xOf(markerYear)) + 0.5;
      ctx.save();
      ctx.strokeStyle = periodActive ? palette.markerLineOn : palette.markerLineOff;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(fx, histTop - 4);
      ctx.lineTo(fx, bottom);
      ctx.stroke();
      ctx.fillStyle = periodActive ? palette.markerOn : palette.markerOff;
      ctx.beginPath();
      ctx.moveTo(fx - 5, histTop - 9);
      ctx.lineTo(fx + 5, histTop - 9);
      ctx.lineTo(fx, histTop - 2);
      ctx.closePath();
      ctx.fill();
      ctx.font = `600 11px ${fontUI}`;
      ctx.textBaseline = 'bottom';
      const label = String(markerYear);
      const tw = ctx.measureText(label).width;
      const lx = clamp(fx, left + tw / 2 + 8, left + plotW - tw / 2 - 8);
      ctx.fillStyle = periodActive ? palette.markerTextOn : palette.markerTextOff;
      ctx.textAlign = 'center';
      ctx.fillText(label, lx, bottom - 4);
      ctx.restore();
    }

    // If the hovered row is outside the current window, no hit data remains.
    if (hoverId != null && !hoverRow) hitRowsRef.current = hitRowsRef.current.filter((r) => r.id !== hoverId);
  }, [size.width, size.height, viewRange, branch, branchPeople, activeIds, era, year, selectedId, hoverId, markerYear, periodActive, activeTheme]);

  /* ---------- Canvas interactions ---------- */
  const hitTest = useCallback(
    (x: number, y: number): number | null => {
      let best: number | null = null;
      let bestScore = Infinity;
      for (const row of hitRowsRef.current) {
        if (x < row.x1 - 3 || x > row.x2 + 3) continue;
        const dy = Math.abs(y - row.y);
        if (dy > 6.5) continue;
        let score = dy;
        if (row.selected) score -= 3.5;
        else if (row.active) score -= 2;
        if (score < bestScore) {
          bestScore = score;
          best = row.id;
        }
      }
      return best;
    },
    [],
  );

  const localPoint = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = wrapRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button != null && e.button !== 0) return;
    const pt = localPoint(e);
    dragRef.current = { x: pt.x, startRange: viewRangeRef.current, moved: false, pointerId: e.pointerId };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture is optional */
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pt = localPoint(e);
    const drag = dragRef.current;
    if (drag) {
      const dx = pt.x - drag.x;
      if (Math.abs(dx) > 4) drag.moved = true;
      if (drag.moved) {
        const layout = layoutRef.current;
        if (layout) {
          const span = drag.startRange[1] - drag.startRange[0];
          const shift = (dx / layout.plotW) * span;
          let a = drag.startRange[0] - shift;
          a = clamp(a, YEAR_MIN, YEAR_MAX - span);
          setViewRange([Math.round(a), Math.round(a + span)]);
        }
        if (hoverId != null) setHover(null);
        return;
      }
    }
    if (e.pointerType === 'touch') return;
    const layout = layoutRef.current;
    if (!layout || pt.x < layout.left || pt.x > layout.left + layout.plotW || pt.y < layout.histBottom + 8 || pt.y > layout.bottom) {
      if (hoverId != null) setHover(null);
      return;
    }
    const id = hitTest(pt.x, pt.y);
    if (id == null) {
      if (hoverId != null) setHover(null);
      return;
    }
    setHover({ id, x: clamp(pt.x + 16, 10, Math.max(12, size.width - 270)), y: clamp(pt.y - 80, 8, Math.max(10, size.height - 112)) });
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (!drag.moved) {
      const pt = localPoint(e);
      const layout = layoutRef.current;
      if (layout && pt.x >= layout.left && pt.x <= layout.left + layout.plotW && pt.y >= layout.histBottom + 4 && pt.y <= layout.bottom) {
        const id = hitTest(pt.x, pt.y);
        if (id != null) onSelect(id, { openProfile: true });
      }
    }
  };

  const onPointerLeave = () => {
    if (!dragRef.current && hoverId != null) setHover(null);
  };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      const layout = layoutRef.current;
      if (!layout) return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < layout.left || x > layout.left + layout.plotW || y < layout.top || y > layout.bottom + 16) return;
      e.preventDefault();
      const factor = Math.exp(clamp(e.deltaY, -180, 180) * 0.0016);
      zoomAt(x, factor);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const hoverPerson = hover?.id != null ? peopleById.get(hover.id) : null;

  /* ---------- Slider & spotlight ---------- */
  const pct = ((markerYear - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * 100;
  const activePeriodText = periodLabel(era, year);

  const spotlight = useMemo<
    | { drawable: false; message: string }
    | { drawable: true; left: number; width: number; range: [number, number] | null; dotOnly: boolean }
    | null
  >(() => {
    if (!selectedPerson) return null;
    if (!selectedPerson.by) return { drawable: false, message: 'No birth year is recorded, so this life cannot be placed on the timeline.' };
    const range = lifeRange(selectedPerson);
    const [v0, v1] = viewRange;
    const span = v1 - v0;
    const s = Math.max(v0, selectedPerson.by);
    const e = Math.min(v1, range ? range[1] : selectedPerson.by);
    if (e < v0 || s > v1) return { drawable: false, message: 'This life sits outside the current time window. Zoom out or scrub the year to find it.' };
    return {
      drawable: true,
      left: clamp(((s - v0) / span) * 100, 0, 100),
      width: clamp(Math.max(0.6, ((e - s) / span) * 100), 0.6, 100),
      range,
      dotOnly: !range,
    };
  }, [selectedPerson, viewRange]);

  return (
    <main className={`view timeline-view ${profileOpen ? 'has-panel' : ''}`}>
      <div className="timeline-shell">
        <header className="timeline-head">
          <div className="view-heading timeline-heading">
            <SectionMark index="03" label="The Timeline" />
            <h1>
              {meta.imported ? (
                <>
                  A living record, <em>one thread at a time.</em>
                </>
              ) : (
                <>
                  A thousand years, <em>one thread at a time.</em>
                </>
              )}
            </h1>
            <p>
              Each line is a recorded lifespan. Scrub a year, select a century, or press play and watch the living population change. Only dated lives are
              placed in time.
            </p>
          </div>
          <div className="timeline-readout" aria-live="polite">
            <p className="eyebrow">{readout.kicker}</p>
            <strong>{readout.big}</strong>
            <span>{readout.small}</span>
            <div className="timeline-readout__count">
              <b>{num(activeCount)}</b> {periodActive ? 'lives alive in this period' : 'lives in the chosen family line'}
            </div>
          </div>
        </header>

        <section className="timeline-card" aria-label="Timeline visualisation">
          <div className="timeline-toolbar">
            <div className="timeline-toolbar__branches">
              <span className="control-label">Family line</span>
              <BranchChips value={branch} onChange={setBranch} compact counts />
            </div>
            <div className="timeline-zoom" role="group" aria-label="Timeline zoom">
              <button type="button" onClick={() => zoomCentre(1.6)} aria-label="Zoom in to a shorter time window">
                <Icon name="plus" size={16} />
              </button>
              <button type="button" onClick={() => zoomCentre(1 / 1.6)} aria-label="Zoom out to a longer time window">
                <Icon name="minus" size={16} />
              </button>
              <button type="button" className="timeline-zoom__reset" onClick={fitAll}>
                <Icon name="reset" size={14} />
                <span>All time</span>
              </button>
            </div>
          </div>

          <div
            className={`timeline-canvas-wrap ${hoverId != null ? 'is-hovering' : ''}`}
            ref={wrapRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={onPointerLeave}
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label={`Timeline from ${viewRange[0]} to ${viewRange[1]}. ${num(activeCount)} lives shown for ${activePeriodText}. ${num(undatedCount)} lives have no birth year and are not drawn.`}
            />
            <div className="timeline-legend" aria-hidden="true">
              <span>
                <i className="legend-thread legend-thread--active" /> alive in this period
              </span>
              <span>
                <i className="legend-thread legend-thread--faint" /> outside the period
              </span>
              <span>
                <i className="legend-dot" /> birth year only · no death year recorded
              </span>
            </div>
            {hover && hoverPerson ? (
              <div className="timeline-tooltip" style={{ left: hover.x, top: hover.y }} role="status">
                <span className="timeline-tooltip__branch" style={{ color: branchOf(hoverPerson).colour }}>
                  <BranchDot branch={hoverPerson.branch} size={6} />
                  {branchName(hoverPerson.branch)}
                </span>
                <strong>{hoverPerson.n}</strong>
                <span>{lifespanLabel(hoverPerson)}</span>
                <em>{lifeRange(hoverPerson) ? 'Click to open this life' : 'Birth recorded · death year not recorded · click to open'}</em>
              </div>
            ) : null}
          </div>

          <div className="timeline-scrubber">
            <button type="button" className="play-button" onClick={startPlay} aria-label={playing ? 'Pause the timeline' : 'Play the timeline'}>
              <Icon name={playing ? 'pause' : 'play'} size={18} />
            </button>
            <div className="timeline-slider">
              <label htmlFor="timeline-year" className="sr-only">
                Scrub through years
              </label>
              <input
                id="timeline-year"
                type="range"
                min={YEAR_MIN}
                max={YEAR_MAX}
                step="1"
                value={markerYear}
                onChange={(e) => handleSlider(e.target.value)}
                style={{ '--pct': `${pct}%` } as CSSProperties}
              />
              <div className="timeline-slider__ends" aria-hidden="true">
                {sliderTicks.map((tick, i) => (
                  <span key={`${tick}-${i}`}>{tick}</span>
                ))}
              </div>
            </div>
            <output htmlFor="timeline-year" className="timeline-year-output">
              {Math.round(markerYear)}
            </output>
          </div>

          <div className="timeline-bottom">
            <div>
              <span className="control-label">Or choose a period</span>
              <EraChips era={era} year={year} onEra={handleEra} onClearYear={() => handleSlider(markerYear)} eras={ERAS} compact />
            </div>
            <p className="timeline-summary">
              {periodActive ? (
                <>
                  <strong>{num(activeCount)}</strong> alive in {year != null ? year : eraObj?.range}
                </>
              ) : (
                <>
                  <strong>{num(activeCount)}</strong> lives in this line
                </>
              )}
              {undatedCount > 0 ? (
                <>
                  {' '}
                  · <strong>{num(undatedCount)}</strong> without a birth year are not drawn
                </>
              ) : null}
            </p>
          </div>
        </section>

        <section className="timeline-detail" aria-label="Selected life and notes">
          {selectedPerson ? (
            <div className="thread-spotlight">
              <div className="thread-spotlight__head">
                <span className="eyebrow">Selected thread</span>
                <button type="button" className="text-link" onClick={() => onSelect(selectedPerson.id, { openProfile: true })}>
                  Open profile <Icon name="arrowUpRight" size={14} />
                </button>
              </div>
              <h2>{selectedPerson.n}</h2>
              <p>
                {lifespanLabel(selectedPerson)} <span>·</span> {branchName(selectedPerson.branch)} <span>·</span> {selectedPerson.bp || 'Birth place not recorded'}
              </p>
              {spotlight && spotlight.drawable ? (
                <div className="thread-spotlight__bar" aria-hidden="true">
                  <span style={{ left: `${spotlight.left}%`, width: `${spotlight.width}%`, background: branchOf(selectedPerson).colour }} />
                  {!spotlight.dotOnly && markerYear >= viewRange[0] && markerYear <= viewRange[1] ? (
                    <i style={{ left: `${clamp(((markerYear - viewRange[0]) / (viewRange[1] - viewRange[0])) * 100, 0, 100)}%` }} />
                  ) : null}
                </div>
              ) : spotlight ? (
                <p className="thread-spotlight__note">{spotlight.message}</p>
              ) : null}
            </div>
          ) : (
            <div className="timeline-quick">
              <span className="eyebrow">A few threads to begin with</span>
              <div className="timeline-quick__row">
                {quickPeople.map((p) => {
                  if (!p) return null;
                  return (
                    <button key={p.id} type="button" className="quick-life" onClick={() => onSelect(p.id, { openProfile: true })}>
                      <BranchDot branch={p.branch} size={6} />
                      <span>
                        <strong>{p.n}</strong>
                        <small>{lifespanLabel(p)}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <p className="timeline-note">
            <Icon name="info" size={15} />
            <span>
              A death year is required before a lifespan is drawn. A person with only a birth year appears as a dot. {num(meta.peopleWithRecordedParent ?? 0)}{' '}
              people in the source have an explicitly recorded parent; dates are never guessed to fill the chart.
            </span>
          </p>
        </section>
      </div>
    </main>
  );
}
