import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import Icon from './Icons';
import { BranchDot } from './Ornaments';
import { branchOf, completenessLabel, initials, isConnected, lifespanLabel, quickSearch } from '../lib/archive';

const SUGGESTIONS = ['Ashdown', '1800', 'York', 'London', 'living', 'direct line'];

export interface SearchOverlayProps {
  open: boolean;
  onClose: () => void;
  onPick: (id: number) => void;
  onSeeAll: (query: string) => void;
}

export default function SearchOverlay({ open, onClose, onPick, onSeeAll }: SearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const results = useMemo(() => quickSearch(query, 9), [query]);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setActive(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    // Remember who opened the dialog so keyboard focus can return there on close.
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      window.setTimeout(() => {
        if (previous && document.contains(previous) && typeof previous.focus === 'function') previous.focus();
      }, 0);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length) setActive((a) => (a + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length) setActive((a) => (a - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (results[active]) {
        e.preventDefault();
        onPick(results[active].id);
      } else if (query.trim()) {
        e.preventDefault();
        onSeeAll(query.trim());
      }
    } else if (e.key === 'Tab') {
      // A small focus loop keeps keyboard users inside the dialog.
      const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button, input, a[href]');
      if (!focusables || !focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <div className="search-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="search-dialog" role="dialog" aria-modal="true" aria-label="Search the archive" ref={dialogRef} onKeyDown={handleKey}>
        <div className="search-dialog__field">
          <Icon name="search" size={22} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a name, place, year or relation…"
            aria-label="Search people"
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `search-result-${results[active].id}` : undefined}
            autoComplete="off"
            spellCheck="false"
          />
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close search">
            <Icon name="close" size={19} />
          </button>
        </div>

        {!query.trim() ? (
          <div className="search-dialog__empty">
            <p className="eyebrow">Begin with a name, a place or a year</p>
            <div className="search-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="text-chip" onClick={() => setQuery(s)}>
                  {s}
                </button>
              ))}
            </div>
            <p className="search-dialog__hint">
              <kbd>↑</kbd> <kbd>↓</kbd> to move <span>·</span> <kbd>Enter</kbd> to open <span>·</span> <kbd>Esc</kbd> to close
            </p>
          </div>
        ) : results.length ? (
          <ul className="search-results" id="search-results" role="listbox" aria-label="Search results">
            {results.map((p, index) => {
              const b = branchOf(p);
              return (
                <li key={p.id} role="option" aria-selected={index === active} id={`search-result-${p.id}`}>
                  <button
                    type="button"
                    className={`search-result ${index === active ? 'is-active' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => onPick(p.id)}
                  >
                    <span className="search-result__monogram" style={{ '--accent': b.colour } as CSSProperties}>
                      {initials(p.n)}
                    </span>
                    <span className="search-result__main">
                      <strong>{p.n}</strong>
                      <small>
                        {lifespanLabel(p)}
                        {p.bp ? ` · b. ${p.bp}` : ''}
                      </small>
                    </span>
                    <span className="search-result__side">
                      <span className="search-result__branch">
                        <BranchDot branch={p.branch} size={6} />
                        {b.name}
                      </span>
                      <small>{isConnected(p) ? completenessLabel(p) : 'Wider archive'}</small>
                    </span>
                    <Icon name="arrowUpRight" size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="search-dialog__empty search-dialog__empty--none">
            <p className="eyebrow">No lives match “{query}”</p>
            <p>Try a shorter name, a town, a year such as 1850, or a relation such as “cousin”.</p>
          </div>
        )}

        <footer className="search-dialog__footer">
          <span>Search covers names, places, years, relations and family groups.</span>
          {query.trim() ? (
            <button type="button" className="text-link" onClick={() => onSeeAll(query.trim())}>
              Open all results in People <Icon name="arrowRight" size={14} />
            </button>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
