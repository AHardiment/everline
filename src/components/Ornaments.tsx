import type { CSSProperties, HTMLAttributes, MouseEventHandler, ReactNode } from 'react';
import Icon, { type IconName } from './Icons';
import { YEAR_MIN, branches } from '../lib/archive';
import type { Branch, Era } from '../lib/types';

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`wordmark ${compact ? 'wordmark--compact' : ''}`}>
      <span className="wordmark__spark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="28" height="28" fill="none">
          <circle cx="16" cy="16" r="2.1" fill="currentColor" />
          <path d="M16 2.5c.8 7 3.6 9.8 10.6 10.6C19.6 14 16.8 16.8 16 23.8 15.2 16.8 12.4 14 5.4 13.1 12.4 12.3 15.2 9.5 16 2.5Z" fill="currentColor" opacity=".9" />
          <circle cx="27" cy="25" r="1.2" fill="currentColor" opacity=".6" />
          <circle cx="5.5" cy="24.5" r=".9" fill="currentColor" opacity=".5" />
          <path d="M16 23.8 27 25M16 23.8 5.5 24.5" stroke="currentColor" strokeWidth=".7" opacity=".35" />
        </svg>
      </span>
      <span className="wordmark__text">
        <strong>Everline</strong>
        {!compact ? <small>A living family constellation · since {YEAR_MIN}</small> : null}
      </span>
    </span>
  );
}

export function SectionMark({ index, label, className = '' }: { index: string; label: string; className?: string }) {
  return (
    <p className={`section-mark ${className}`}>
      <span className="section-mark__index">{index}</span>
      <span className="section-mark__rule" aria-hidden="true" />
      <span>{label}</span>
    </p>
  );
}

export function BranchDot({ branch, size = 8, glow = false }: { branch: string; size?: number; glow?: boolean }) {
  const b: Branch = branches.find((x) => x.id === branch) || branches[branches.length - 1];
  return (
    <span
      className={`branch-dot ${glow ? 'branch-dot--glow' : ''}`}
      style={{ '--dot': b.colour, width: size, height: size } as CSSProperties}
      aria-hidden="true"
    />
  );
}

export function BranchLegend({ compact = false, counts = false }: { compact?: boolean; counts?: boolean }) {
  return (
    <ul className={`branch-legend ${compact ? 'branch-legend--compact' : ''}`} aria-label="Family branch colours">
      {branches.map((b) => (
        <li key={b.id}>
          <BranchDot branch={b.id} size={compact ? 6 : 8} />
          <span>{b.name}</span>
          {counts ? <em>{(b.count ?? 0).toLocaleString('en-GB')}</em> : null}
        </li>
      ))}
    </ul>
  );
}

interface ChipBranch {
  id: string;
  name: string;
  colour: string;
  count?: number | null;
}

export interface BranchChipsProps {
  value: string;
  onChange: (id: string) => void;
  includeAll?: boolean;
  counts?: boolean;
  compact?: boolean;
  label?: string;
}

export function BranchChips({ value, onChange, includeAll = true, counts = true, compact = false, label = 'Filter by family branch' }: BranchChipsProps) {
  const list: ChipBranch[] = includeAll ? [{ id: 'all', name: 'All lines', colour: 'var(--ivory-dim)', count: null }] : [];
  return (
    <div className={`chip-row ${compact ? 'chip-row--compact' : ''}`} role="group" aria-label={label}>
      {list.concat(branches).map((b) => (
        <button
          key={b.id}
          type="button"
          className={`chip ${value === b.id ? 'is-active' : ''}`}
          aria-pressed={value === b.id}
          onClick={() => onChange(b.id)}
          style={value === b.id && b.id !== 'all' ? ({ '--chip-accent': b.colour } as CSSProperties) : undefined}
        >
          {b.id !== 'all' ? <span className="chip__dot" style={{ background: b.colour }} aria-hidden="true" /> : null}
          <span>{b.name}</span>
          {counts && b.count != null ? <em>{b.count.toLocaleString('en-GB')}</em> : null}
        </button>
      ))}
    </div>
  );
}

export interface EraChipsProps {
  era: string;
  year: number | null;
  onEra: (id: string) => void;
  onClearYear: () => void;
  eras: Era[];
  compact?: boolean;
  label?: string;
}

export function EraChips({ era, year, onEra, onClearYear, eras, compact = false, label = 'Filter by historical period' }: EraChipsProps) {
  return (
    <div className={`chip-row ${compact ? 'chip-row--compact' : ''}`} role="group" aria-label={label}>
      {eras.map((e) => {
        const active = year == null && era === e.id;
        return (
          <button
            key={e.id}
            type="button"
            className={`chip chip--era ${active ? 'is-active' : ''}`}
            aria-pressed={active}
            title={e.range}
            onClick={() => onEra(e.id)}
          >
            <span>{e.label}</span>
          </button>
        );
      })}
      {year != null ? (
        <button type="button" className="chip chip--year is-active" onClick={onClearYear} aria-label={`Clear year ${year}`}>
          <span>Alive in {year}</span>
          <Icon name="closeSmall" size={12} />
        </button>
      ) : null}
    </div>
  );
}

export function MetaRow({ items }: { items: ReadonlyArray<[string, ReactNode]> }) {
  return (
    <dl className="meta-row">
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface CTAProps extends Omit<HTMLAttributes<HTMLElement>, 'onClick' | 'className' | 'children'> {
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLElement>;
  href?: string;
  variant?: 'primary' | 'ghost';
  icon?: IconName | null;
  className?: string;
}

export function CTA({ children, onClick, href, variant = 'primary', icon = 'arrowRight', className = '', ...rest }: CTAProps) {
  const cls = `cta cta--${variant} ${className}`;
  const content = (
    <>
      <span>{children}</span>
      {icon ? <Icon name={icon} size={17} /> : null}
    </>
  );
  if (href) {
    return (
      <a className={cls} href={href} onClick={onClick} {...rest}>
        {content}
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick} {...rest}>
      {content}
    </button>
  );
}
