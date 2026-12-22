import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icons';
import SiteFooter from '../components/SiteFooter';
import { BranchDot, CTA, SectionMark } from '../components/Ornaments';
import { createConstellation } from '../lib/constellationEngine';
import { useReducedMotion } from '../lib/hooks';
import { YEAR_MAX, YEAR_MIN, branchOf, initials, isConnected, lifespanLabel, meta, num, people, stories } from '../lib/archive';
import type { Person } from '../lib/types';

// Re-render the hero sky when display settings change (the engine reads the theme and accent itself).
function useThemeVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const onTheme = () => setVersion((n) => n + 1);
    window.addEventListener('archive:settingschange', onTheme);
    return () => window.removeEventListener('archive:settingschange', onTheme);
  }, []);
  return version;
}

// The Motion setting is stored as data-motion on <html>; watch it alongside the system preference.
function useMotionSetting() {
  const [reduced, setReduced] = useState(() => document.documentElement.dataset.motion === 'reduce');
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setReduced(root.dataset.motion === 'reduce');
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['data-motion'] });
    return () => observer.disconnect();
  }, []);
  return reduced;
}

function ConstellationGlyph() {
  return (
    <svg viewBox="0 0 420 260" className="lens-glyph lens-glyph--constellation" aria-hidden="true">
      <defs>
        <radialGradient id="cg-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--gold)" stopOpacity=".35" />
          <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cg-link" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--gold)" stopOpacity=".1" />
          <stop offset="50%" stopColor="var(--gold-2)" stopOpacity=".9" />
          <stop offset="100%" stopColor="var(--blue)" stopOpacity=".15" />
        </linearGradient>
      </defs>
      <ellipse cx="210" cy="132" rx="190" ry="106" fill="url(#cg-glow)" />
      <g fill="none" stroke="var(--gold)" strokeOpacity=".16">
        <ellipse cx="210" cy="132" rx="176" ry="66" transform="rotate(-14 210 132)" />
        <ellipse cx="210" cy="132" rx="132" ry="94" transform="rotate(22 210 132)" />
        <ellipse cx="210" cy="132" rx="82" ry="112" transform="rotate(-38 210 132)" />
      </g>
      <g stroke="url(#cg-link)" strokeWidth="1.15" fill="none" strokeLinecap="round">
        <path d="M54 178 104 123 151 149 197 98 250 117 297 68 358 93" />
        <path d="M104 123 134 72 197 98 232 47 297 68 323 133 377 151" />
        <path d="M151 149 207 181 250 117 286 167 323 133" />
        <path d="M134 72 97 52M232 47 209 30M377 151 389 196M207 181 182 222" opacity=".45" />
      </g>
      <g fill="var(--ink)">
        {[
          [54, 178, 3.4],
          [104, 123, 5.2],
          [151, 149, 3.1],
          [197, 98, 5.8],
          [250, 117, 4.2],
          [297, 68, 5.6],
          [358, 93, 3.1],
          [134, 72, 2.6],
          [232, 47, 3.4],
          [323, 133, 4.4],
          [377, 151, 2.4],
          [207, 181, 3.2],
          [286, 167, 2.5],
          [97, 52, 1.9],
          [209, 30, 2.2],
          [389, 196, 2.0],
          [182, 222, 2.3],
        ].map(([cx, cy, r], i) => (
          <circle key={i} cx={cx} cy={cy} r={r} fill={['var(--gold)', 'var(--copper)', 'var(--blue)', 'var(--teal)'][i % 4]} opacity=".92" />
        ))}
      </g>
      <g fill="var(--ink)" opacity=".3">
        {Array.from({ length: 34 }, (_, i) => (
          <circle key={i} cx={(i * 83 + 17) % 410 + 5} cy={(i * 47 + 31) % 244 + 8} r={(i % 3) * 0.45 + 0.5} />
        ))}
      </g>
    </svg>
  );
}

// [x, y, colour, radius] for each settlement dot on the atlas lens glyph.
const atlasNodes: [number, number, string, number][] = [
  [164, 110, 'var(--gold)', 4.2],
  [232, 96, 'var(--copper)', 5.2],
  [320, 86, 'var(--blue)', 4],
  [346, 120, 'var(--blue)', 2.8],
  [77, 95, 'var(--teal)', 3.6],
  [62, 150, 'var(--copper)', 2.5],
  [287, 197, 'var(--gold)', 3.8],
  [360, 184, 'var(--teal)', 2.7],
  [138, 162, 'var(--copper)', 3.3],
  [250, 171, 'var(--archive)', 2.6],
];

function AtlasGlyph() {
  return (
    <svg viewBox="0 0 420 260" className="lens-glyph" aria-hidden="true">
      <defs>
        <radialGradient id="ag-glow" cx="48%" cy="45%" r="55%">
          <stop offset="0%" stopColor="var(--copper)" stopOpacity=".24" />
          <stop offset="100%" stopColor="var(--copper)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ag-route" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--copper)" stopOpacity=".1" />
          <stop offset="50%" stopColor="var(--gold-2)" />
          <stop offset="100%" stopColor="var(--blue)" stopOpacity=".3" />
        </linearGradient>
      </defs>
      <rect x="18" y="22" width="384" height="216" fill="url(#ag-glow)" />
      <g stroke="var(--gold)" strokeOpacity=".12" fill="none">
        {Array.from({ length: 7 }, (_, i) => (
          <path key={`v${i}`} d={`M${48 + i * 54} 22 C ${70 + i * 54} 90, ${20 + i * 54} 170, ${48 + i * 54} 238`} />
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <path key={`h${i}`} d={`M18 ${56 + i * 42} C 130 ${42 + i * 42}, 290 ${72 + i * 42}, 402 ${52 + i * 42}`} />
        ))}
      </g>
      <g fill="none" stroke="var(--home-land)" strokeOpacity=".5" strokeWidth="1.1">
        <path d="M132 74c14-13 39-14 50-3 7 7 23 6 24 19 1 12-13 17-15 28-2 8 5 17-3 23-11 8-22-3-34 0-13 3-21-3-26-14-6-15-11-35 4-53Z" />
        <path d="M150 154c7-2 12 4 17 10 6 9 2 22 8 33 4 8 0 20-8 17-8-3-10-17-15-28-5-12-11-27-2-32Z" />
        <path d="M266 112c17-5 33-1 45 5 16 8 29 5 39 15 6 7-4 15-15 17-15 3-23 13-39 12-14-1-32 4-42-7-8-10-6-36 12-42Z" opacity=".55" />
      </g>
      <g fill="none" stroke="url(#ag-route)" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="2 6">
        <path d="M204 163 C 232 80, 300 58, 346 120" />
        <path d="M204 163 C 156 64, 74 72, 62 150" opacity=".65" />
        <path d="M204 163 C 242 210, 320 214, 360 184" opacity=".6" />
      </g>
      <g>
        <circle cx="204" cy="163" r="17" fill="var(--gold)" opacity=".12" />
        <circle cx="204" cy="163" r="6" fill="var(--gold-2)" />
        <circle cx="204" cy="163" r="2.4" fill="var(--bg)" />
        {atlasNodes.map(([cx, cy, fill, r], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r={r * 2.2} fill={fill} opacity=".1" />
            <circle cx={cx} cy={cy} r={r} fill={fill} />
          </g>
        ))}
      </g>
    </svg>
  );
}

function TimelineGlyph() {
  const threads = Array.from({ length: 38 }, (_, i) => {
    const x = 22 + i * 9.8 + ((i * 13) % 7);
    const len = 36 + ((i * 37) % 122);
    const y = 34 + ((i * 19) % 72);
    return { x, y, len, colour: ['var(--archive)', 'var(--gold)', 'var(--copper)', 'var(--blue)', 'var(--teal)'][i % 5], op: i % 4 === 0 ? 0.95 : 0.36 };
  });
  return (
    <svg viewBox="0 0 420 260" className="lens-glyph" aria-hidden="true">
      <defs>
        <linearGradient id="tg-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--bg)" />
          <stop offset="35%" stopColor="var(--bg)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--bg)" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id="tg-glow" cx="62%" cy="55%" r="50%">
          <stop offset="0%" stopColor="var(--gold)" stopOpacity=".24" />
          <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="18" y="20" width="384" height="220" fill="url(#tg-glow)" />
      {['1040', '1300', '1500', '1700', '1800', '1900', '2026'].map((tick, i) => (
        <g key={tick}>
          <line x1={36 + i * 57} y1="38" x2={36 + i * 57} y2="226" stroke="var(--gold)" strokeOpacity=".14" strokeDasharray="2 5" />
          <text x={36 + i * 57} y="245" textAnchor="middle" className="lens-glyph__tick">
            {tick}
          </text>
        </g>
      ))}
      <g>
        {threads.map((t, i) => (
          <line key={i} x1={t.x} y1={t.y} x2={t.x + t.len} y2={t.y} stroke={t.colour} strokeWidth={t.op > 0.9 ? 2 : 1} strokeOpacity={t.op} strokeLinecap="round" />
        ))}
      </g>
      <line x1="276" y1="26" x2="276" y2="228" stroke="var(--gold-2)" strokeWidth="1.3" />
      <circle cx="276" cy="26" r="3.4" fill="var(--gold-2)" />
      <circle cx="276" cy="26" r="9" fill="var(--gold-2)" opacity=".16" />
      <rect x="18" y="20" width="384" height="220" fill="url(#tg-fade)" opacity=".3" />
    </svg>
  );
}

function StoriesGlyph() {
  return (
    <svg viewBox="0 0 420 260" className="lens-glyph" aria-hidden="true">
      <defs>
        <radialGradient id="sg-glow" cx="30%" cy="35%" r="70%">
          <stop offset="0%" stopColor="var(--gold)" stopOpacity=".2" />
          <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="18" y="20" width="384" height="220" fill="url(#sg-glow)" />
      <text x="34" y="156" className="lens-glyph__quote" fill="var(--gold)" opacity=".92">
        “
      </text>
      <g fill="var(--ink)" fontFamily="'Cormorant Garamond', Georgia, serif" fontStyle="italic">
        <text x="136" y="90" fontSize="24">He disappeared high</text>
        <text x="136" y="122" fontSize="24">on Everest in 1924.</text>
        <text x="136" y="154" fontSize="24">His body was found</text>
        <text x="136" y="186" fontSize="24">in 1999.</text>
      </g>
      <line x1="136" y1="211" x2="352" y2="211" stroke="var(--gold)" strokeOpacity=".3" />
      <text x="136" y="229" className="lens-glyph__caption">
        GEORGE LEIGH MALLORY · 1886–1924
      </text>
      <g fill="var(--gold)">
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={i} cx={376} cy={62 + i * 19} r="1.7" opacity={0.25 + (i === 4 ? 0.6 : 0)} />
        ))}
      </g>
    </svg>
  );
}

const LENSES = [
  {
    id: 'constellation',
    number: '01',
    title: 'The Constellation',
    label: 'See the network',
    copy: '',
    href: '#/constellation',
    Glyph: ConstellationGlyph,
  },
  {
    id: 'atlas',
    number: '02',
    title: 'The Atlas',
    label: 'Follow the places',
    copy: 'A dark historical atlas of births, deaths and recorded birth-to-death distance. Select a century and watch the map answer.',
    href: '#/atlas',
    Glyph: AtlasGlyph,
  },
  {
    id: 'timeline',
    number: '03',
    title: 'The Timeline',
    label: 'Move through time',
    copy: '',
    href: '#/timeline',
    Glyph: TimelineGlyph,
  },
  {
    id: 'stories',
    number: '04',
    title: 'The Stories',
    label: 'Read the narrative',
    copy: '',
    href: '#/stories',
    Glyph: StoriesGlyph,
  },
];

export interface HomeProps {
  onSearch: () => void;
  onOpenStories: (personId?: number | null) => void;
}

export default function Home({ onSearch, onOpenStories }: HomeProps) {
  const skyRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = useReducedMotion();
  const settingReduced = useMotionSetting();
  const reducedMotion = prefersReduced || settingReduced;
  const themeVersion = useThemeVersion();

  useEffect(() => {
    const container = skyRef.current;
    if (!container) return undefined;
    const engine = createConstellation({
      container,
      reducedMotion,
      ambient: true,
      onPick: null,
      onHover: null,
    });
    return () => engine?.dispose();
  }, [reducedMotion, themeVersion]);

  const stats = useMemo(() => {
    const datedLifespans = people.filter((p) => p.by && p.dy).length;
    const noBirthYear = people.filter((p) => !p.by).length;
    const noBirthPlace = people.filter((p) => !p.bp).length;
    const linked = people.filter((p) => isConnected(p)).length;
    return { datedLifespans, noBirthYear, noBirthPlace, linked };
  }, []);

  const featureStory = stories[4] || stories[0];
  const featurePerson: Person | null = featureStory?.personId != null ? people[featureStory.personId] ?? null : null;
  const imported = Boolean(meta.imported);
  const totalPeople = meta.totalPeople;
  const mappedPlaces = meta.mappedPlaces ?? 0;
  const recordedParentCount = meta.peopleWithRecordedParent ?? 0;
  // Written stories only exist in the built-in archive; uploaded trees show
  // the other views without an empty Stories lens.
  const lenses = stories.length ? LENSES : LENSES.filter((l) => l.id !== 'stories');
  const lensWord = ['Zero', 'One', 'Two', 'Three', 'Four'][lenses.length];

  const copyForLens = (id: string): string => {
    if (id === 'constellation') {
      return `${num(totalPeople)} individual ${totalPeople === 1 ? 'life' : 'lives'} suspended in three dimensions. Follow the ${num(meta.parentLinks)} recorded ${meta.parentLinks === 1 ? 'parent link' : 'parent links'}, or turn the sky to explore every life.`;
    }
    if (id === 'atlas') {
      return 'A dark historical atlas of births, deaths and recorded birth-to-death distance. Zoom to a place and watch the map answer.';
    }
    if (id === 'timeline') {
      return `Scrub from ${YEAR_MIN} to ${YEAR_MAX}. Watch the lives alive in a single year gather as threads in the same loom.`;
    }
    if (id === 'stories') {
      if (!stories.length) {
        return 'No written stories in this tree yet. The constellation, atlas, timeline and people index hold every life in the record.';
      }
      return `${stories.length} written ${stories.length === 1 ? 'portrait reaches' : 'portraits reach'} beyond the dates and places: a surveyor, a painter, a keeper, a teacher, an engineer and more.`;
    }
    return '';
  };

  return (
    <main className="view home-view">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="hero-sky" ref={skyRef} aria-hidden="true" />
        <div className="hero-veil" aria-hidden="true" />

        <div className="hero-content">
          <SectionMark index="00" label="An archive in four dimensions" />
          <h1 id="home-title" className="hero-title">
            <span>
              {num(totalPeople)} {totalPeople === 1 ? 'life' : 'lives'}.
            </span>
            <span>A family through</span>
            <span>
              the years. <em>{imported ? 'One tree.' : 'One archive.'}</em>
            </span>
          </h1>
          <p className="hero-lede">
            Not a diagram. A living record of people, places and unfinished connections, spanning from {YEAR_MIN} to {YEAR_MAX}.
          </p>
          <div className="hero-actions">
            <a className="cta cta--primary" href="#/constellation">
              <span>Enter the constellation</span>
              <Icon name="arrowRight" size={18} />
            </a>
            <button type="button" className="cta cta--ghost" onClick={onSearch}>
              <Icon name="search" size={17} />
              <span>Search the archive</span>
            </button>
          </div>
        </div>

        <aside className="hero-aside" aria-label="Archive facts">
          <div className="hero-aside__span">
            <span>Recorded span</span>
            <strong>
              {YEAR_MIN} <i>—</i> {YEAR_MAX}
            </strong>
          </div>
          <p>
            {num(stats.linked)} {stats.linked === 1 ? 'life' : 'lives'} joined by recorded links
            <br />
            {num(meta.widerArchive)} {meta.widerArchive === 1 ? 'life' : 'lives'} waiting for a recorded link
          </p>
        </aside>

        <div className="hero-rail" aria-label="Archive totals">
          <div>
            <strong>{num(meta.totalPeople)}</strong>
            <span>lives</span>
          </div>
          <div>
            <strong>{num(meta.parentLinks)}</strong>
            <span>recorded parent links</span>
          </div>
          <div>
            <strong>{num(stats.datedLifespans)}</strong>
            <span>dated lifespans</span>
          </div>
          {stories.length ? (
            <div>
              <strong>{num(stories.length)}</strong>
              <span>written stories</span>
            </div>
          ) : null}
        </div>

        <a className="hero-scroll" href="#the-idea" aria-label="Scroll to the introduction">
          <span>Scroll to explore</span>
          <i aria-hidden="true" />
        </a>
      </section>

      <section className="home-idea" id="the-idea">
        <div className="home-idea__lead">
          <SectionMark index="—" label="The idea" />
          <h2>
            A family tree is not a diagram.
            <br />
            It is a record of <em>lives.</em>
          </h2>
        </div>
        <div className="home-idea__body">
          <p>
            The archive holds {num(meta.totalPeople)} {totalPeople === 1 ? 'person' : 'people'} and {num(mappedPlaces)} mapped{' '}
            {mappedPlaces === 1 ? 'place' : 'places'}
            {stories.length ? ` and ${num(stories.length)} written ${stories.length === 1 ? 'story' : 'stories'}` : ''}. Behind every point is a name, a place, a
            date, a relation, a gap.
          </p>
          <p>
            Only {num(recordedParentCount)} people have an explicitly recorded parent. That leaves a documented network of {num(stats.linked)} lives
            and a wider archive of {num(meta.widerArchive)} whose connections are not yet known. We do not guess. We leave those stars unjoined, and make
            them a pleasure to explore.
          </p>
          <div className="home-idea__facts">
            <div>
              <strong>{num(meta.connectedPeople)}</strong>
              <span>in the recorded network</span>
            </div>
            <div>
              <strong>{num(meta.widerArchive)}</strong>
              <span>in the wider archive</span>
            </div>
            <div>
              <strong>{num(mappedPlaces)}</strong>
              <span>mapped places at town level</span>
            </div>
          </div>
        </div>
      </section>

      <section className="home-lenses" aria-labelledby="lenses-title">
        <div className="home-section-head">
          <SectionMark index="—" label={`${lensWord} ways of looking`} />
          <h2 id="lenses-title">
            One archive. <em>
              {lensWord} {lenses.length === 1 ? 'lens' : 'lenses'}.
            </em>
          </h2>
          <p>Every view shares the same selected life, family line and moment in time. Begin anywhere; the others will follow.</p>
        </div>
        <div className="lens-list">
          {lenses.map(({ id, number, title, label, href, Glyph }) => (
            <a className="lens-row" href={href} key={id} aria-label={`${title}: ${label}`}>
              <div className="lens-row__text">
                <span className="lens-row__number">{number}</span>
                <h3>{title}</h3>
                <p>{copyForLens(id)}</p>
                <span className="lens-row__link">
                  {label} <Icon name="arrowRight" size={16} />
                </span>
              </div>
              <div className="lens-row__visual">
                <Glyph />
              </div>
            </a>
          ))}
        </div>
      </section>

      <section className="home-gaps" aria-labelledby="gaps-title">
        <div className="home-gaps__copy">
          <SectionMark index="—" label="What the archive does not yet know" />
          <h2 id="gaps-title">
            The missing links are <em>part of the story.</em>
          </h2>
          <p>
            This is a living archive, not a finished family tree. Gaps are shown as gaps: undated lives stay out of the timeline, unlinked lives stay
            unjoined in the constellation, and uncertain places keep their uncertainty.
          </p>
          <a className="cta cta--ghost" href="#/people">
            <span>Explore every life</span>
            <Icon name="arrowRight" size={17} />
          </a>
        </div>
        <div className="home-gaps__numbers">
          <div>
            <strong>{num(meta.widerArchive)}</strong>
            <span>lives with no recorded parent or child link</span>
          </div>
          <div>
            <strong>{num(stats.noBirthYear)}</strong>
            <span>lives without a birth year</span>
          </div>
          <div>
            <strong>{num(stats.noBirthPlace)}</strong>
            <span>lives without a birth place</span>
          </div>
          <div>
            <strong>0</strong>
            <span>relationships guessed or invented</span>
          </div>
        </div>
      </section>

      {featureStory && featurePerson ? (
        <section className="home-story" aria-labelledby="feature-story-title">
          <div className="home-story__art" aria-hidden="true">
            <span className="home-story__index">05</span>
            <div className="home-story__rings">
              <i />
              <i />
              <i />
            </div>
            <span className="home-story__monogram">{initials(featurePerson.n)}</span>
          </div>
          <div className="home-story__copy">
            <SectionMark index="—" label="From the stories" />
            <p className="home-story__job">{featureStory.job}</p>
            <h2 id="feature-story-title">{featurePerson.n}</h2>
            <p className="home-story__life">
              {lifespanLabel(featurePerson)} <span>·</span> <BranchDot branch={featurePerson.branch} size={6} /> {branchOf(featurePerson).name}
            </p>
            <blockquote>
              <Icon name="quote" size={26} />
              <p>{featureStory.text}</p>
            </blockquote>
            <CTA variant="ghost" icon="arrowRight" onClick={() => onOpenStories(featureStory.personId)}>
              {stories.length === 8 ? 'Read all eight stories' : `Read all ${stories.length} stories`}
            </CTA>
          </div>
        </section>
      ) : null}

      <section className="home-closing">
        <p className="eyebrow">The archive is open</p>
        <h2>
          Find one life. <em>Follow the thread.</em>
        </h2>
        <div className="home-closing__actions">
          <a className="cta cta--primary" href="#/constellation">
            <span>Enter the constellation</span>
            <Icon name="arrowRight" size={18} />
          </a>
          <button type="button" className="cta cta--ghost" onClick={onSearch}>
            <Icon name="search" size={17} />
            <span>Search a name or a year</span>
          </button>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
