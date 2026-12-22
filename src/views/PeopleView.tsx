import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Icon from '../components/Icons';
import { BranchChips, BranchDot, SectionMark } from '../components/Ornaments';
import SiteFooter from '../components/SiteFooter';
import { useMediaQuery } from '../lib/hooks';
import {
  YEAR_MAX,
  YEAR_MIN,
  branchById,
  completenessLabel,
  connectionCount,
  groups,
  isConnected,
  lifespanLabel,
  matchesPeriod,
  meta,
  num,
  people,
  periodLabel,
  sortPeople,
} from '../lib/archive';
import type { Person } from '../lib/types';

const QUICK_SEARCHES = ['Ashdown', 'York', '1800', 'London', 'living', 'direct line'];
const PAGE = 60;

const CONNECTION_OPTIONS = [
  { id: 'all', label: 'All records' },
  { id: 'linked', label: 'Has a recorded link' },
  { id: 'unlinked', label: 'No link yet' },
  { id: 'direct', label: 'Direct line' },
];

type SelectPerson = (id: number, opts?: { openProfile?: boolean; focus?: boolean }) => void;

interface PeopleSeed {
  query: string;
  nonce: number;
}

interface PeopleViewProps {
  selectedId: number | null;
  onSelect: SelectPerson;
  branch: string;
  setBranch: (branch: string) => void;
  era: string;
  year: number | null;
  onClearPeriod: () => void;
  peopleSeed: PeopleSeed | null;
}

export default function PeopleView({
  selectedId,
  onSelect,
  branch,
  setBranch,
  era,
  year,
  onClearPeriod,
  peopleSeed,
}: PeopleViewProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  const [status, setStatus] = useState('all');
  const [connection, setConnection] = useState('all');
  const [exactYear, setExactYear] = useState('');
  const [yearScope, setYearScope] = useState('any');
  const [sort, setSort] = useState('relevance');
  const [limit, setLimit] = useState(PAGE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const isMobile = useMediaQuery('(max-width: 860px)');
  const deferredQuery = useDeferredValue(query);

  useEffect(() => {
    if (peopleSeed && peopleSeed.query != null && peopleSeed.nonce) {
      setQuery(peopleSeed.query);
      setLimit(PAGE);
    }
  }, [peopleSeed]);

  const periodActive = year != null || (era && era !== 'all');

  const basePeople = useMemo(
    () => people.filter((p) => (branch === 'all' || p.branch === branch) && matchesPeriod(p, era, year)),
    [branch, era, year],
  );

  const filtered = useMemo(() => {
    const tokens = deferredQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const yearNum = exactYear.trim() === '' ? null : Number(exactYear);
    const validYear = yearNum != null && Number.isFinite(yearNum) && Number.isInteger(yearNum) ? yearNum : null;
    const out: Person[] = [];
    for (const p of basePeople) {
      if (group !== 'all' && p.group !== group) continue;
      if (status === 'living' && !p.living) continue;
      if (status === 'deceased' && p.living) continue;
      if (connection === 'linked' && !isConnected(p)) continue;
      if (connection === 'unlinked' && isConnected(p)) continue;
      if (connection === 'direct' && !p.direct) continue;
      if (validYear != null) {
        if (yearScope === 'born' && p.by !== validYear) continue;
        if (yearScope === 'died' && p.dy !== validYear) continue;
        if (yearScope === 'any' && p.by !== validYear && p.dy !== validYear) continue;
      }
      if (tokens.length) {
        const hay = `${p.n} ${p.bs} ${p.rel} ${p.bp} ${p.dp} ${p.by || ''} ${p.dy || ''} ${p.group} ${p.living ? 'living' : 'deceased'} ${p.direct ? 'direct line' : ''}`.toLowerCase();
        if (!tokens.every((token) => hay.includes(token))) continue;
      }
      out.push(p);
    }
    return sortPeople(out, sort);
  }, [basePeople, deferredQuery, group, status, connection, exactYear, yearScope, sort]);

  const filterKey = `${deferredQuery}|${group}|${status}|${connection}|${exactYear}|${yearScope}|${sort}|${branch}|${era}|${year}`;
  useEffect(() => {
    setLimit(PAGE);
  }, [filterKey]);

  const activeFilterCount =
    (branch !== 'all' ? 1 : 0) +
    (periodActive ? 1 : 0) +
    (group !== 'all' ? 1 : 0) +
    (status !== 'all' ? 1 : 0) +
    (connection !== 'all' ? 1 : 0) +
    (exactYear.trim() !== '' ? 1 : 0);

  const clearAll = () => {
    setQuery('');
    setGroup('all');
    setStatus('all');
    setConnection('all');
    setExactYear('');
    setYearScope('any');
    setSort('relevance');
    setBranch('all');
    if (onClearPeriod) onClearPeriod();
  };

  const visible = filtered.slice(0, limit);
  const remaining = filtered.length - visible.length;

  return (
    <main className="view people-view">
      <div className="people-shell">
        <header className="people-head">
          <div className="view-heading people-heading">
            <SectionMark index="04" label="The People" />
            <h1>
              {num(meta.totalPeople)} lives, <em>one by one.</em>
            </h1>
            <p>
              Search every name, place, year and relation. This is also the accessible, conventional index to the whole archive: every life can be found
              here without entering the constellation.
            </p>
          </div>
          <div className="people-head__figures" aria-label="Archive figures">
            <div>
              <strong>{num(meta.connectedPeople)}</strong>
              <span>in the recorded network</span>
            </div>
            <div>
              <strong>{num(meta.widerArchive)}</strong>
              <span>in the wider archive</span>
            </div>
            <div>
              <strong>{num(meta.living ?? 0)}</strong>
              <span>recorded as living</span>
            </div>
          </div>
        </header>

        <section className="people-discovery" aria-label="Search and filter lives">
          <div className="people-search">
            <Icon name="search" size={22} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a name, place, year, relation or group…"
              aria-label="Search the people directory"
              autoComplete="off"
              spellCheck="false"
            />
            {query ? (
              <button type="button" className="icon-button icon-button--tiny" onClick={() => setQuery('')} aria-label="Clear search">
                <Icon name="close" size={15} />
              </button>
            ) : null}
          </div>
          <div className="people-quick-searches" aria-label="Example searches">
            <span>Try</span>
            {QUICK_SEARCHES.map((s) => (
              <button key={s} type="button" className="text-chip" onClick={() => setQuery(s)}>
                {s}
              </button>
            ))}
          </div>

          <div className="people-filter-toggle-row">
            <button
              type="button"
              className="cta cta--ghost cta--small people-filter-toggle"
              onClick={() => setFiltersOpen((o) => !o)}
              aria-expanded={filtersOpen}
              aria-controls="people-filters"
            >
              <Icon name="filter" size={15} />
              <span>
                {filtersOpen ? 'Hide filters' : 'Show filters'}
                {activeFilterCount ? ` · ${activeFilterCount}` : ''}
              </span>
            </button>
            <p className="people-result-count" aria-live="polite">
              <strong>{num(filtered.length)}</strong> {filtered.length === 1 ? 'life' : 'lives'}
              {filtered.length !== meta.totalPeople ? <span> of {num(meta.totalPeople)}</span> : null}
            </p>
          </div>

          <div className={`people-filters ${filtersOpen || !isMobile ? 'is-open' : ''}`} id="people-filters">
            <div className="people-filter-block people-filter-block--wide">
              <span className="control-label">Family line</span>
              <BranchChips value={branch} onChange={setBranch} compact counts />
            </div>

            {periodActive ? (
              <div className="people-period-banner">
                <span>
                  <Icon name="timeline" size={15} /> Showing lives alive in <strong>{periodLabel(era, year)}</strong>
                </span>
                <button type="button" className="text-link" onClick={onClearPeriod}>
                  Clear time filter
                </button>
              </div>
            ) : null}

            <div className="people-filter-grid">
              <label className="field">
                <span className="control-label">Family group</span>
                <span className="select-wrap">
                  <select value={group} onChange={(e) => setGroup(e.target.value)}>
                    <option value="all">All family groups</option>
                    {groups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevronDown" size={15} />
                </span>
              </label>

              <label className="field">
                <span className="control-label">Life status</span>
                <span className="select-wrap">
                  <select value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="all">Living or deceased</option>
                    <option value="living">Living</option>
                    <option value="deceased">Deceased</option>
                  </select>
                  <Icon name="chevronDown" size={15} />
                </span>
              </label>

              <label className="field">
                <span className="control-label">Recorded links</span>
                <span className="select-wrap">
                  <select value={connection} onChange={(e) => setConnection(e.target.value)}>
                    {CONNECTION_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevronDown" size={15} />
                </span>
              </label>

              <div className="field field--year">
                <span className="control-label">Exact year</span>
                <div className="year-fields">
                  <span className="select-wrap">
                    <select value={yearScope} onChange={(e) => setYearScope(e.target.value)} aria-label="Year field: born, died or either">
                      <option value="any">Born or died</option>
                      <option value="born">Born in</option>
                      <option value="died">Died in</option>
                    </select>
                    <Icon name="chevronDown" size={15} />
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={YEAR_MIN}
                    max={YEAR_MAX}
                    placeholder="e.g. 1850"
                    value={exactYear}
                    onChange={(e) => setExactYear(e.target.value)}
                    aria-label="Exact year"
                  />
                </div>
              </div>

              <label className="field">
                <span className="control-label">Order</span>
                <span className="select-wrap">
                  <select value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="relevance">Archive order</option>
                    <option value="oldest">Oldest first</option>
                    <option value="newest">Newest first</option>
                    <option value="name">Name A–Z</option>
                    <option value="connections">Most recorded links</option>
                  </select>
                  <Icon name="chevronDown" size={15} />
                </span>
              </label>
            </div>
          </div>

          {activeFilterCount ? (
            <div className="people-active-filters">
              <span>
                <Icon name="filter" size={14} /> {activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'} active
              </span>
              <button type="button" className="text-link" onClick={clearAll}>
                Clear all filters
              </button>
            </div>
          ) : null}
        </section>

        <section className="people-index" aria-label="People results">
          <div className="people-index__head" aria-hidden="true">
            <span>No.</span>
            <span>Life</span>
            <span>Dates</span>
            <span>Place</span>
            <span>Family line</span>
            <span>Record</span>
          </div>

          {visible.length ? (
            <ol className="people-list" start={1}>
              {visible.map((p, i) => {
                const b = branchById[p.branch] || branchById.archive;
                const linked = isConnected(p);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`person-row ${selectedId === p.id ? 'is-selected' : ''}`}
                      style={{ '--row-accent': b.colour } as CSSProperties}
                      onClick={() => onSelect(p.id, { openProfile: true })}
                      aria-label={`${p.n}. ${lifespanLabel(p)}. ${b.name}. ${linked ? completenessLabel(p) : 'No recorded parent or child link yet'}. Open profile.`}
                    >
                      <span className="person-row__number">{String(i + 1 + (limit - PAGE >= 0 ? 0 : 0)).padStart(2, '0')}</span>
                      <span className="person-row__name">
                        <strong>{p.n}</strong>
                        <small>{p.rel || p.bs}</small>
                      </span>
                      <span className="person-row__dates">
                        <strong>{lifespanLabel(p)}</strong>
                        <small>{p.living ? 'Living' : p.by && p.dy ? `${p.dy - p.by} years` : 'Dates incomplete'}</small>
                      </span>
                      <span className="person-row__place">
                        <span>{p.bp || 'Birth place not recorded'}</span>
                        {p.dp && p.dp !== p.bp ? <small>died {p.dp}</small> : null}
                      </span>
                      <span className="person-row__line">
                        <BranchDot branch={p.branch} size={7} glow={p.branch !== 'archive'} />
                        <span>
                          {b.name}
                          {connectionCount(p) > 0 ? <small>{connectionCount(p)} recorded {connectionCount(p) === 1 ? 'link' : 'links'}</small> : null}
                        </span>
                      </span>
                      <span className={`person-row__record ${linked ? 'is-linked' : ''}`}>
                        <i aria-hidden="true" />
                        <span>{linked ? 'In the network' : 'No link yet'}</span>
                      </span>
                      <Icon name="arrowUpRight" size={16} className="person-row__arrow" />
                    </button>
                  </li>
                );
              })}
            </ol>
          ) : (
            <div className="people-empty">
              <p className="eyebrow">No lives match these filters</p>
              <h2>Try a wider search.</h2>
              <p>Remove the exact year, choose “All lines”, or clear the time filter. The archive holds {num(meta.totalPeople)} lives.</p>
              <button type="button" className="cta cta--ghost" onClick={clearAll}>
                <Icon name="reset" size={16} />
                <span>Clear all filters</span>
              </button>
            </div>
          )}

          {remaining > 0 ? (
            <div className="people-more">
              <button type="button" className="cta cta--ghost" onClick={() => setLimit((l) => l + PAGE)}>
                <span>Show {Math.min(PAGE, remaining)} more</span>
                <Icon name="chevronDown" size={16} />
              </button>
              <p>
                Showing {num(visible.length)} of {num(filtered.length)} lives
              </p>
            </div>
          ) : filtered.length > 0 ? (
            <p className="people-end">End of the index · {num(filtered.length)} {filtered.length === 1 ? 'life' : 'lives'} shown</p>
          ) : null}
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
