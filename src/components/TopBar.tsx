import Icon, { type IconName } from './Icons';
import { Wordmark } from './Ornaments';
import { periodLabel, stories } from '../lib/archive';
import type { ActiveTreeRef } from '../lib/types';

export interface NavItem {
  id: string;
  label: string;
  icon: IconName;
  href: string;
}

export const VIEWS: NavItem[] = [
  { id: 'constellation', label: 'Constellation', icon: 'constellation', href: '#/constellation' },
  { id: 'atlas', label: 'Atlas', icon: 'atlas', href: '#/atlas' },
  { id: 'timeline', label: 'Timeline', icon: 'timeline', href: '#/timeline' },
  { id: 'people', label: 'People', icon: 'people', href: '#/people' },
  { id: 'stories', label: 'Stories', icon: 'book', href: '#/stories' },
];

export interface TopBarProps {
  view: string;
  era: string;
  year: number | null;
  onSearch: () => void;
  onClearPeriod: () => void;
  activeTree?: ActiveTreeRef | null;
  onOpenTrees: () => void;
  onOpenSettings: () => void;
  settingsOpen?: boolean;
}

export default function TopBar({
  view,
  era,
  year,
  onSearch,
  onClearPeriod,
  activeTree,
  onOpenTrees,
  onOpenSettings,
  settingsOpen = false,
}: TopBarProps) {
  const periodActive = year != null || (era && era !== 'all');
  // Stories belong to the built-in archive. Uploaded trees have none, so the
  // Stories tab is hidden for them instead of opening an empty page.
  const views = stories.length ? VIEWS : VIEWS.filter((v) => v.id !== 'stories');
  const mobileNav: NavItem[] = [{ id: 'home', label: 'Home', icon: 'home', href: '#/' }, ...views];
  const customTree = Boolean(activeTree && !activeTree.builtin);
  return (
    <>
      <header className={`topbar ${view === 'home' ? 'topbar--home' : ''}`}>
        <a className="topbar__brand" href="#/" aria-label="Everline — home">
          <Wordmark compact={view !== 'home'} />
        </a>
        <nav className="primary-nav" aria-label="Primary">
          {views.map((v) => (
            <a key={v.id} href={v.href} className={view === v.id ? 'is-active' : ''} aria-current={view === v.id ? 'page' : undefined}>
              <span>{v.label}</span>
            </a>
          ))}
        </nav>
        <div className="topbar__actions">
          {periodActive ? (
            <button type="button" className="context-pill" onClick={onClearPeriod} title="Clear the time filter">
              <span className="context-pill__dot" aria-hidden="true" />
              <span>{periodLabel(era, year)}</span>
              <Icon name="closeSmall" size={12} />
            </button>
          ) : null}
          <button
            type="button"
            className={`tree-trigger ${customTree ? 'has-custom' : ''}`}
            onClick={onOpenTrees}
            aria-label={`Family trees. Current tree: ${activeTree?.name || 'The original archive'}`}
            title={`Family trees · current: ${activeTree?.name || 'The original archive'}`}
          >
            <Icon name="tree" size={17} />
            <span className="tree-trigger__label">{customTree && activeTree ? activeTree.name : 'Trees'}</span>
          </button>
          <button
            type="button"
            className={`icon-button settings-trigger ${settingsOpen ? 'is-active' : ''}`}
            onClick={onOpenSettings}
            aria-label="Appearance settings"
            aria-haspopup="dialog"
            title="Appearance settings"
          >
            <Icon name="settings" size={17} />
          </button>
          <button type="button" className="search-trigger" onClick={onSearch} aria-label="Search the archive">
            <Icon name="search" size={17} />
            <span>Search</span>
            <kbd>/</kbd>
          </button>
        </div>
      </header>
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {mobileNav.map((v) => (
          <a key={v.id} href={v.href} className={view === v.id ? 'is-active' : ''} aria-current={view === v.id ? 'page' : undefined}>
            <Icon name={v.icon} size={19} />
            <span>{v.label}</span>
          </a>
        ))}
      </nav>
    </>
  );
}
