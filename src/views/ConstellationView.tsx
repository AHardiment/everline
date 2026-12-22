import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icons';
import { BranchChips, BranchDot, EraChips, SectionMark } from '../components/Ornaments';
import { createConstellation } from '../lib/constellationEngine';
import type { ConstellationEngine, ConstellationPick } from '../lib/constellationEngine';
import { useMediaQuery } from '../lib/hooks';
import {
  ERAS,
  branchOf,
  isConnected,
  lifeSummary,
  lifespanLabel,
  matchesPeriod,
  meta,
  num,
  people,
  peopleById,
  periodLabel,
  relativesOf,
  branchName,
} from '../lib/archive';
import type { Person } from '../lib/types';

declare global {
  interface Window {
    __constellationEngine?: ConstellationEngine | null;
  }
}

/** A request to fly the camera to one person, tagged so repeat requests still fire. */
export interface FocusRequest {
  id: number;
  nonce: number;
}

export interface ConstellationViewProps {
  selectedId: number | null;
  onSelect: (id: number, opts?: { openProfile?: boolean; focus?: boolean }) => void;
  onOpenProfile: () => void;
  onClearSelection: () => void;
  branch: string;
  setBranch: (branch: string) => void;
  era: string;
  setEra: (era: string) => void;
  year: number | null;
  setYear: (year: number | null) => void;
  profileOpen: boolean;
  focusRequest: FocusRequest | null;
  onFocusHandled?: () => void;
}

export default function ConstellationView({
  selectedId,
  onSelect,
  onOpenProfile,
  onClearSelection,
  branch,
  setBranch,
  era,
  setEra,
  year,
  setYear,
  profileOpen,
  focusRequest,
  onFocusHandled,
}: ConstellationViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ConstellationEngine | null>(null);
  const callbacks = useRef({ onSelect });
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<ConstellationPick | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 860px)');
  // Rebuild the scene when the theme, accent or motion setting changes (the engine reads them itself).
  const [displayVersion, setDisplayVersion] = useState(0);

  callbacks.current.onSelect = onSelect;

  useEffect(() => {
    const bump = () => setDisplayVersion((n) => n + 1);
    window.addEventListener('archive:settingschange', bump);
    return () => window.removeEventListener('archive:settingschange', bump);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const reducedMotion = document.documentElement.dataset.motion === 'reduce';
    const engine = createConstellation({
      container,
      reducedMotion,
      onPick: (id) => callbacks.current.onSelect(id, { openProfile: true }),
      onHover: (h) => setHover(h),
    });
    if (!engine) {
      setFailed(true);
      return undefined;
    }
    engineRef.current = engine;
    if (import.meta.env.DEV) window.__constellationEngine = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [displayVersion]);

  useEffect(() => {
    if (engineRef.current) engineRef.current.update({ branch, era, year, selectedId });
  }, [branch, era, year, selectedId]);

  useEffect(() => {
    if (engineRef.current && focusRequest && focusRequest.nonce) {
      engineRef.current.focusPerson(focusRequest.id);
      if (onFocusHandled) onFocusHandled();
    }
  }, [focusRequest, onFocusHandled]);

  const selected: Person | null = selectedId != null ? peopleById.get(selectedId) ?? null : null;
  const relatives = useMemo(() => (selected ? relativesOf(selected.id) : null), [selected]);

  const activeCount = useMemo(
    () => people.filter((p) => (branch === 'all' || p.branch === branch) && matchesPeriod(p, era, year)).length,
    [branch, era, year],
  );

  const filtering = branch !== 'all' || year != null || (era !== '' && era !== 'all');

  const handleEra = useCallback(
    (id: string) => {
      setEra(id);
      setYear(null);
    },
    [setEra, setYear],
  );

  const hoverPerson = hover?.id != null ? peopleById.get(hover.id) ?? null : null;

  const fallbackPeople = useMemo(() => people.filter((p) => isConnected(p)).slice(0, 12), []);

  return (
    <main className={`view constellation-view ${profileOpen ? 'has-panel' : ''}`}>
      <div className="constellation-stage" ref={containerRef}>
        <div className="stage-glow" aria-hidden="true" />

        {failed ? (
          <div className="constellation-fallback" role="alert">
            <p className="eyebrow">The 3D view could not start</p>
            <h2>Your browser did not provide WebGL.</h2>
            <p>
              The archive is still fully available. Open the People directory to search every life, or use the Atlas and Timeline for a
              two-dimensional view of the same records.
            </p>
            <div className="constellation-fallback__links">
              {fallbackPeople.map((p) => (
                <button key={p.id} type="button" className="text-link" onClick={() => onSelect(p.id, { openProfile: true })}>
                  {p.n}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <header className="view-heading constellation-heading">
          <SectionMark index="01" label="The Constellation" />
          <h1>
            Every star <em>is a life.</em>
          </h1>
          <p>
            {num(meta.connectedPeople)} {meta.connectedPeople === 1 ? 'life is' : 'lives are'} joined by {num(meta.parentLinks)} recorded{' '}
            {meta.parentLinks === 1 ? 'parent link' : 'parent links'}.{' '}
            {meta.widerArchive > 0
              ? `${num(meta.widerArchive)} ${meta.widerArchive === 1 ? 'life orbits' : 'lives orbit'} around them without a recorded link.`
              : 'Every life in this tree has a recorded link.'}
          </p>
        </header>

        <aside className={`control-panel constellation-panel ${panelOpen ? 'is-open' : ''}`} aria-label="Constellation controls">
          <div className="control-panel__head">
            <div>
              <p className="eyebrow">Shape the sky</p>
              <h2>Layers</h2>
            </div>
            <button
              type="button"
              className="icon-button panel-toggle"
              onClick={() => setPanelOpen((o) => !o)}
              aria-expanded={panelOpen}
              aria-label={panelOpen ? 'Hide filters' : 'Show filters'}
            >
              <Icon name={panelOpen ? 'close' : 'filter'} size={18} />
            </button>
          </div>
          <div className="control-panel__body">
            <div className="control-group">
              <p className="control-label">Family line</p>
              <BranchChips value={branch} onChange={setBranch} compact counts />
              <p className="control-note">Colour follows the recorded direct-line side. Most lives carry no side tag.</p>
            </div>
            <div className="control-group">
              <p className="control-label">Time</p>
              <EraChips era={era} year={year} onEra={handleEra} onClearYear={() => setYear(null)} eras={ERAS} compact />
              <p className="control-note">Only dated lives can be placed in an era. Undated stars remain, softly dimmed.</p>
            </div>
            <div className="control-summary">
              <div>
                <strong>{num(activeCount)}</strong>
                <span>lives in view</span>
              </div>
              <div>
                <strong>{periodLabel(era, year)}</strong>
                <span>{filtering ? 'active filter' : 'full archive'}</span>
              </div>
            </div>
            <button
              type="button"
              className="cta cta--ghost cta--small"
              onClick={() => {
                engineRef.current?.overview();
                setPanelOpen(false);
              }}
            >
              <Icon name="reset" size={15} />
              <span>Return to overview</span>
            </button>
          </div>
        </aside>

        {!isMobile && !(selected && !profileOpen) ? (
          <div className="constellation-legend">
            <p className="eyebrow">The recorded network</p>
            <div className="legend-row">
              <span>
                <i className="legend-star legend-star--connected" aria-hidden="true" /> Joined by parent links
              </span>
              <span>
                <i className="legend-star legend-star--archive" aria-hidden="true" /> Wider archive · no link yet
              </span>
              <span>
                <i className="legend-line" aria-hidden="true" /> {num(meta.parentLinks)} documented links
              </span>
            </div>
          </div>
        ) : null}

        {selected && !profileOpen ? (
          <section className="selected-card" aria-label={`Selected life: ${selected.n}`}>
            <div className="selected-card__top">
              <span className="selected-card__branch" style={{ color: branchOf(selected).colour }}>
                <BranchDot branch={selected.branch} size={7} glow />
                {branchOf(selected).name}
              </span>
              <button type="button" className="icon-button icon-button--tiny" onClick={onClearSelection} aria-label="Clear selection">
                <Icon name="close" size={15} />
              </button>
            </div>
            <h2>{selected.n}</h2>
            <p className="selected-card__life">
              {lifespanLabel(selected)} <span>·</span> {lifeSummary(selected)}
            </p>
            {relatives && (relatives.ancestors.size || relatives.descendants.size || relatives.siblings.length || relatives.parents.length || relatives.children.length) ? (
              <div className="selected-card__stats">
                <span>
                  <strong>{relatives.ancestors.size}</strong> ancestors
                </span>
                <span>
                  <strong>{relatives.descendants.size}</strong> descendants
                </span>
                <span>
                  <strong>{relatives.siblings.length}</strong> siblings
                </span>
              </div>
            ) : (
              <p className="selected-card__unlinked">
                No recorded parent or child link yet. This life sits in the wider archive, ready for new evidence.
              </p>
            )}
            <div className="selected-card__actions">
              <button type="button" className="cta cta--primary cta--small" onClick={onOpenProfile}>
                <span>Open profile</span>
                <Icon name="arrowUpRight" size={15} />
              </button>
              <button type="button" className="cta cta--ghost cta--small" onClick={() => engineRef.current?.focusPerson(selected.id)}>
                <Icon name="locate" size={15} />
                <span>Fly closer</span>
              </button>
            </div>
          </section>
        ) : null}

        {hover && hoverPerson && !failed ? (
          <div className="node-tooltip" style={{ left: hover.x, top: hover.y }} role="status">
            <span className="node-tooltip__branch" style={{ color: branchOf(hoverPerson).colour }}>
              <BranchDot branch={hoverPerson.branch} size={6} glow />
              {branchName(hoverPerson.branch)}
            </span>
            <strong>{hoverPerson.n}</strong>
            <span>
              {lifespanLabel(hoverPerson)}
              {hoverPerson.bp ? ` · b. ${hoverPerson.bp}` : ''}
            </span>
            <em>{isConnected(hoverPerson) ? 'In the recorded network · click to open' : 'Wider archive · click to open'}</em>
          </div>
        ) : null}

        <div className="constellation-hints" aria-hidden={isMobile}>
          <span>Drag to orbit</span>
          <span>Scroll or pinch to zoom</span>
          <span>{isMobile ? 'Two fingers to pan' : 'Right-drag to pan'}</span>
          <span>Click a star</span>
        </div>
      </div>
    </main>
  );
}
