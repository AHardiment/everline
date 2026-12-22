import { useCallback, useEffect, useRef, useState } from 'react';
import TopBar from './components/TopBar';
import SearchOverlay from './components/SearchOverlay';
import ProfilePanel from './components/ProfilePanel';
import PersonEditor from './components/PersonEditor';
import TreeManager from './components/TreeManager';
import SettingsPanel from './components/SettingsPanel';
import { loadSettings, resolveTheme, saveSettings } from './lib/settings';
import Home from './views/Home';
import ConstellationView from './views/ConstellationView';
import AtlasView from './views/AtlasView';
import TimelineView from './views/TimelineView';
import PeopleView from './views/PeopleView';
import StoriesView from './views/StoriesView';
import AccessibilityView from './views/AccessibilityView';
import { branches, people, peopleById, placeById, stories } from './lib/archive';
import { updatePersonRecord } from './lib/csv';
import WelcomeDialog, { markWelcomeSeen, shouldShowWelcome } from './components/WelcomeDialog';
import {
  ORIGINAL_ID,
  getActiveTreeId,
  listTrees,
  loadTreeData,
  reloadWithTree,
  saveTree,
  setFlash as setSessionFlash,
} from './lib/treeStore';
import type { ActiveTreeRef, Settings, Story } from './lib/types';

const VIEW_IDS = ['home', 'constellation', 'atlas', 'timeline', 'people', 'stories', 'accessibility'] as const;
type ViewId = (typeof VIEW_IDS)[number];

function readView(): ViewId {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
  return (VIEW_IDS as readonly string[]).includes(raw) ? (raw as ViewId) : 'home';
}

interface AppProps {
  activeTree: ActiveTreeRef;
  initialFlash?: string;
}

interface SelectOptions {
  openProfile?: boolean;
  focus?: boolean;
}

interface FocusRequest {
  id: number;
  nonce: number;
}

interface AtlasTarget {
  placeId: string;
  mode: string;
  personId: number | null;
  nonce: number;
}

interface TimelineTarget {
  id: number;
  nonce: number;
}

interface StoryTarget {
  storyId?: string;
  personId?: number | null;
  nonce: number;
}

interface PeopleSeed {
  query: string;
  nonce: number;
}

type PersonPatch = Parameters<typeof updatePersonRecord>[2];

export default function App({ activeTree, initialFlash = '' }: AppProps) {
  const [view, setView] = useState<ViewId>(readView);
  const [treeOpen, setTreeOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const theme = resolveTheme(settings.theme);
  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettings(saveSettings({ ...settings, ...patch }));
    },
    [settings],
  );
  const [flash, setFlash] = useState(initialFlash || '');
  const [welcomeOpen, setWelcomeOpen] = useState(shouldShowWelcome);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [branch, setBranch] = useState('all');
  const [era, setEra] = useState('all');
  const [year, setYear] = useState<number | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [atlasTarget, setAtlasTarget] = useState<AtlasTarget | null>(null);
  const [timelineTarget, setTimelineTarget] = useState<TimelineTarget | null>(null);
  const [storyTarget, setStoryTarget] = useState<StoryTarget | null>(null);
  const [peopleSeed, setPeopleSeed] = useState<PeopleSeed | null>(null);
  const nonceRef = useRef(0);
  const nextNonce = () => {
    nonceRef.current += 1;
    return nonceRef.current;
  };

  const selectedPerson = selectedId != null ? peopleById.get(selectedId) || null : null;

  useEffect(() => {
    const onHash = () => setView(readView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [view]);

  useEffect(() => {
    if (!profileOpen && !searchOpen && !treeOpen && !settingsOpen && !editOpen && !welcomeOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [profileOpen, searchOpen, treeOpen, settingsOpen, editOpen, welcomeOpen]);

  useEffect(() => {
    if (!flash) return undefined;
    const timer = window.setTimeout(() => setFlash(''), 7000);
    return () => window.clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (e.key === '/' && !typing && !searchOpen && !profileOpen && !treeOpen && !settingsOpen && !welcomeOpen) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [searchOpen, profileOpen, treeOpen, settingsOpen, welcomeOpen]);

  const navigate = useCallback((next: ViewId) => {
    if (!VIEW_IDS.includes(next)) return;
    // Uploaded trees have no written stories. Send the Stories route to People.
    const dest: ViewId = next === 'stories' && !stories.length ? 'people' : next;
    const target = dest === 'home' ? '#/' : `#/${dest}`;
    if (window.location.hash !== target) window.location.hash = target;
    setView(dest);
  }, []);

  useEffect(() => {
    if (view === 'stories' && !stories.length) navigate('people');
  }, [view, navigate]);

  const selectPerson = useCallback((id: number | null | undefined, opts: SelectOptions = {}) => {
    if (id == null || !peopleById.has(id)) return;
    setSelectedId(id);
    if (opts.openProfile !== false) setProfileOpen(true);
    if (opts.focus) setFocusRequest({ id, nonce: nextNonce() });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedId(null);
    setProfileOpen(false);
    setEditOpen(false);
  }, []);

  const clearPeriod = useCallback(() => {
    setEra('all');
    setYear(null);
  }, []);

  const searchPick = useCallback(
    (id: number) => {
      if (!peopleById.has(id)) return;
      setSearchOpen(false);
      setBranch('all');
      setEra('all');
      setYear(null);
      setSelectedId(id);
      setProfileOpen(true);
      setFocusRequest({ id, nonce: nextNonce() });
      navigate('constellation');
    },
    [navigate],
  );

  const searchSeeAll = useCallback(
    (query: string) => {
      setSearchOpen(false);
      setPeopleSeed({ query, nonce: nextNonce() });
      navigate('people');
    },
    [navigate],
  );

  const locateInConstellation = useCallback(() => {
    if (selectedId == null) return;
    setProfileOpen(false);
    setFocusRequest({ id: selectedId, nonce: nextNonce() });
    navigate('constellation');
  }, [navigate, selectedId]);

  const locateInAtlas = useCallback(
    (placeId: string | null | undefined, mode = 'births') => {
      if (!placeId) return;
      setProfileOpen(false);
      setAtlasTarget({ placeId, mode, personId: selectedId, nonce: nextNonce() });
      navigate('atlas');
    },
    [navigate, selectedId],
  );

  const locateInTimeline = useCallback(() => {
    if (!selectedPerson) return;
    setProfileOpen(false);
    setTimelineTarget({ id: selectedPerson.id, nonce: nextNonce() });
    if (selectedPerson.by) {
      setEra('all');
      const end = selectedPerson.dy && selectedPerson.dy > selectedPerson.by ? selectedPerson.dy : selectedPerson.by;
      setYear(Math.round((selectedPerson.by + end) / 2));
    }
    navigate('timeline');
  }, [navigate, selectedPerson]);

  const readStory = useCallback(
    (story: Story) => {
      setProfileOpen(false);
      setStoryTarget({ storyId: story.id, personId: story.personId, nonce: nextNonce() });
      navigate('stories');
    },
    [navigate],
  );

  const openStories = useCallback(
    (personId?: number | null) => {
      setStoryTarget({ personId: personId ?? null, nonce: nextNonce() });
      navigate('stories');
    },
    [navigate],
  );

  const editableTree = !activeTree?.builtin;

  const savePersonEdit = useCallback(async (personId: number, patch: PersonPatch) => {
    const treeId = getActiveTreeId();
    if (treeId === ORIGINAL_ID) throw new Error('The original archive is read-only. Upload a tree to edit its records.');
    const metas = await listTrees();
    const meta = metas.find((m) => m.id === treeId && !m.builtin);
    if (!meta) throw new Error('That tree could not be found in this browser.');
    const data = await loadTreeData(treeId);
    if (!data) throw new Error('That tree could not be loaded. It may have been deleted in another tab.');
    const updated = updatePersonRecord(data, personId, patch);
    await saveTree({ id: treeId, name: meta.name, data: updated, sourceFiles: meta.sourceFiles || [], createdAt: meta.createdAt || null });
    setSessionFlash(`Saved changes to “${updated.people[personId].n}”.`);
    reloadWithTree(treeId);
  }, []);

  const closeWelcome = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
  }, []);

  const welcomeUpload = useCallback(() => {
    markWelcomeSeen();
    setWelcomeOpen(false);
    setTreeOpen(true);
  }, []);

  return (
    <div className={`app app--${view}`}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <TopBar
        view={view}
        era={era}
        year={year}
        onSearch={() => setSearchOpen(true)}
        onClearPeriod={clearPeriod}
        activeTree={activeTree}
        settingsOpen={settingsOpen}
        onOpenTrees={() => {
          setSearchOpen(false);
          setProfileOpen(false);
          setEditOpen(false);
          setSettingsOpen(false);
          setTreeOpen(true);
        }}
        onOpenSettings={() => {
          setSearchOpen(false);
          setProfileOpen(false);
          setEditOpen(false);
          setTreeOpen(false);
          setSettingsOpen(true);
        }}
      />

      <div id="main-content" tabIndex={-1}>
        {view === 'home' ? <Home onSearch={() => setSearchOpen(true)} onOpenStories={openStories} /> : null}

        {view === 'constellation' ? (
          <ConstellationView
            selectedId={selectedId}
            onSelect={selectPerson}
            onOpenProfile={() => setProfileOpen(true)}
            onClearSelection={clearSelection}
            branch={branch}
            setBranch={setBranch}
            era={era}
            setEra={setEra}
            year={year}
            setYear={setYear}
            profileOpen={profileOpen}
            focusRequest={focusRequest}
            onFocusHandled={() => setFocusRequest(null)}
          />
        ) : null}

        {view === 'atlas' ? (
          <AtlasView
            selectedId={selectedId}
            onSelect={selectPerson}
            branch={branch}
            setBranch={setBranch}
            era={era}
            setEra={setEra}
            year={year}
            setYear={setYear}
            atlasTarget={atlasTarget}
            profileOpen={profileOpen}
          />
        ) : null}

        {view === 'timeline' ? (
          <TimelineView
            selectedId={selectedId}
            onSelect={selectPerson}
            branch={branch}
            setBranch={setBranch}
            era={era}
            setEra={setEra}
            year={year}
            setYear={setYear}
            timelineTarget={timelineTarget}
            profileOpen={profileOpen}
            theme={theme}
          />
        ) : null}

        {view === 'people' ? (
          <PeopleView
            selectedId={selectedId}
            onSelect={selectPerson}
            branch={branch}
            setBranch={setBranch}
            era={era}
            year={year}
            onClearPeriod={clearPeriod}
            peopleSeed={peopleSeed}
          />
        ) : null}

        {view === 'stories' ? <StoriesView onSelect={selectPerson} storyTarget={storyTarget} /> : null}

        {view === 'accessibility' ? <AccessibilityView /> : null}
      </div>

      {welcomeOpen ? <WelcomeDialog onClose={closeWelcome} onUpload={welcomeUpload} /> : null}

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} onPick={searchPick} onSeeAll={searchSeeAll} />

      <TreeManager open={treeOpen} activeTreeId={activeTree?.id} onClose={() => setTreeOpen(false)} />

      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        onChange={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {flash ? (
        <div className="flash-toast" role="status" aria-live="polite">
          {flash}
        </div>
      ) : null}

      {profileOpen && selectedPerson ? (
        <ProfilePanel
          person={selectedPerson}
          editable={editableTree}
          onClose={() => {
            setProfileOpen(false);
            setEditOpen(false);
          }}
          onEdit={() => setEditOpen(true)}
          onSelectRelated={(id: number) => {
            setEditOpen(false);
            selectPerson(id, { openProfile: true });
          }}
          onLocateConstellation={locateInConstellation}
          onLocateAtlas={locateInAtlas}
          onLocateTimeline={locateInTimeline}
          onReadStory={readStory}
        />
      ) : null}

      {editOpen && editableTree && selectedPerson ? (
        <PersonEditor
          key={selectedPerson.id}
          person={selectedPerson}
          people={people}
          branches={branches}
          places={[...placeById.values()]}
          onClose={() => setEditOpen(false)}
          onSave={(patch) => savePersonEdit(selectedPerson.id, patch)}
        />
      ) : null}
    </div>
  );
}
