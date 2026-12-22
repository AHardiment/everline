import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import Icon from '../components/Icons';
import SiteFooter from '../components/SiteFooter';
import { BranchDot, CTA, SectionMark } from '../components/Ornaments';
import { useReducedMotion } from '../lib/hooks';
import {
  branchOf,
  initials,
  lifespanLabel,
  mentionPeople,
  meta,
  num,
  peopleById,
  stories,
} from '../lib/archive';
import type { Branch, Person, Story } from '../lib/types';

type SelectPerson = (id: number, opts?: { openProfile?: boolean; focus?: boolean }) => void;

interface StoryTarget {
  storyId?: string;
  personId?: number | null;
  nonce?: number;
}

interface StoriesViewProps {
  onSelect: SelectPerson;
  storyTarget: StoryTarget | null;
}

interface StoryRow {
  story: Story;
  person: Person;
  index: number;
  branch: Branch;
}

export default function StoriesView({ onSelect, storyTarget }: StoriesViewProps) {
  const reducedMotion = useReducedMotion();
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const highlightTimer = useRef(0);

  const storyRows = useMemo<StoryRow[]>(() => {
    const rows: StoryRow[] = [];
    stories.forEach((story, index) => {
      const person = story.personId != null ? peopleById.get(story.personId) : null;
      // A story without a person cannot be shown; skip it instead of crashing.
      if (!person) return;
      rows.push({ story, person, index, branch: branchOf(person) });
    });
    return rows;
  }, []);

  useEffect(() => {
    if (!storyTarget || !storyTarget.nonce) return undefined;
    const match = storyRows.find(
      (row) => (storyTarget.storyId && row.story.id === storyTarget.storyId) || (storyTarget.personId != null && row.person && row.person.id === storyTarget.personId),
    );
    if (!match) return undefined;
    setHighlightId(match.story.id);
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightId(null), 3000);
    const t = window.setTimeout(() => {
      document.getElementById(match.story.id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [storyTarget, storyRows, reducedMotion]);

  useEffect(() => () => window.clearTimeout(highlightTimer.current), []);

  const feature = storyRows[0];

  if (!feature) {
    return (
      <main className="view stories-view">
        <div className="stories-shell">
          <header className="stories-head">
            <SectionMark index="05" label="The Stories" />
            <div className="stories-head__grid">
              <h1>
                No written stories <em>in this tree yet.</em>
              </h1>
              <div className="stories-head__copy">
                <p>
                  This tree holds names, dates and places from your CSV or GEDCOM. Written stories belong to the original archive and are not copied into uploaded
                  trees.
                </p>
                <p className="stories-head__caveat">
                  <Icon name="info" size={15} />
                  <span>Open the Trees menu and switch back to The original archive to read its eight stories.</span>
                </p>
              </div>
            </div>
          </header>

          <section className="stories-closing">
            <p className="eyebrow">The record continues in the data</p>
            <h2>
              Every life still has a place, a date <em>and a constellation.</em>
            </h2>
            <div className="stories-closing__actions">
              <a className="cta cta--primary" href="#/constellation">
                <span>Find them in the constellation</span>
                <Icon name="arrowRight" size={17} />
              </a>
              <a className="cta cta--ghost" href="#/people">
                <span>
                  Browse all {num(meta.totalPeople)} {meta.totalPeople === 1 ? 'life' : 'lives'}
                </span>
                <Icon name="arrowRight" size={17} />
              </a>
            </div>
          </section>
        </div>
        <SiteFooter />
      </main>
    );
  }

  return (
    <main className="view stories-view">
      <div className="stories-shell">
        <header className="stories-head">
          <SectionMark index="05" label="The Stories" />
          <div className="stories-head__grid">
            <h1>
              {storyRows.length === 8 ? 'Eight lives' : `${num(storyRows.length)} ${storyRows.length === 1 ? 'life' : 'lives'}`} that{' '}
              <em>reach beyond the record.</em>
            </h1>
            <div className="stories-head__copy">
              <p>
                The data gives us names, dates and places. These stories add a different kind of light: a surveyor on the moor, a lighthouse ledger, a
                village schoolroom, a watercolour portfolio, a branch railway and a wartime diary.
              </p>
              <p className="stories-head__caveat">
                <Icon name="info" size={15} />
                <span>
                  This is a fictional demo archive. The people, dates and stories are invented for demonstration, and no outside sources are linked. Upload
                  your own CSV or GEDCOM tree to bring your own records into this archive.
                </span>
              </p>
            </div>
          </div>
        </header>

        <section className={`stories-feature ${highlightId === feature.story.id ? 'is-highlighted' : ''}`} id={feature.story.id} aria-labelledby={`${feature.story.id}-title`}>
          <div className="story-art story-art--feature" style={{ '--story-accent': feature.branch.colour } as CSSProperties} aria-hidden="true">
            <span className="story-art__index">01</span>
            <div className="story-art__orbits">
              <i />
              <i />
              <i />
              <i />
            </div>
            <span className="story-art__monogram">{initials(feature.person.n)}</span>
            <span className="story-art__tag">{feature.story.job.split(',')[0]}</span>
          </div>
          <div className="story-copy story-copy--feature">
            <p className="story-copy__job">{feature.story.job}</p>
            <h2 id={`${feature.story.id}-title`}>{feature.person.n}</h2>
            <p className="story-copy__life">
              {lifespanLabel(feature.person)} <span>·</span>{' '}
              <span style={{ '--branch-ink': feature.branch.colour } as CSSProperties}>
                <BranchDot branch={feature.person.branch} size={6} glow /> {feature.branch.name}
              </span>
              {feature.person.rel ? (
                <>
                  {' '}
                  <span>·</span> {feature.person.rel}
                </>
              ) : null}
            </p>
            <p className="story-copy__text story-copy__text--lead">{feature.story.text}</p>
            <div className="story-copy__actions">
              <CTA variant="primary" icon="arrowUpRight" onClick={() => onSelect(feature.person.id, { openProfile: true })}>
                Meet {feature.person.n.split(' ').slice(0, 2).join(' ')}
              </CTA>
              {feature.story.url ? (
                <a className="cta cta--ghost" href={feature.story.url} target="_blank" rel="noopener noreferrer">
                  <Icon name="source" size={16} />
                  <span>Read the source</span>
                  <Icon name="external" size={14} />
                </a>
              ) : (
                <span className="story-copy__no-source">No source link recorded in the archive</span>
              )}
            </div>
            {mentionPeople(feature.story).length ? (
              <div className="story-copy__mentions">
                <span>People named in this story</span>
                {mentionPeople(feature.story).map((p) => (
                  <button key={p.id} type="button" className="text-chip" onClick={() => onSelect(p.id, { openProfile: true })}>
                    {p.n}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        <div className="stories-divider" aria-hidden="true">
          <span />
          <p>
            <strong>{num(meta.stories)}</strong> stories · <strong>{num(storyRows.length - 1)}</strong> more to read
          </p>
          <span />
        </div>

        <section className="stories-list" aria-label="More family stories">
          {storyRows.slice(1).map(({ story, person, index, branch }) => {
            const mentioned = mentionPeople(story);
            const isHighlighted = highlightId === story.id;
            return (
              <article key={story.id} id={story.id} className={`story-row ${index % 2 === 0 ? 'story-row--reverse' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}>
                <div className="story-row__art" style={{ '--story-accent': branch.colour } as CSSProperties} aria-hidden="true">
                  <span className="story-row__number">{String(index + 1).padStart(2, '0')}</span>
                  <div className="story-row__sigil">
                    <i />
                    <i />
                    <span>{initials(person.n)}</span>
                  </div>
                  <span className="story-row__line" />
                  <span className="story-row__years">{lifespanLabel(person)}</span>
                </div>
                <div className="story-row__copy">
                  <p className="story-copy__job">{story.job}</p>
                  <h2>{person.n}</h2>
                  <p className="story-copy__life">
                    <span style={{ '--branch-ink': branch.colour } as CSSProperties}>
                      <BranchDot branch={person.branch} size={6} glow /> {branch.name}
                    </span>
                    {person.rel ? (
                      <>
                        {' '}
                        <span>·</span> {person.rel}
                      </>
                    ) : null}
                    {person.bp ? (
                      <>
                        {' '}
                        <span>·</span> b. {person.bp}
                      </>
                    ) : null}
                  </p>
                  <p className="story-copy__text">{story.text}</p>
                  <div className="story-copy__actions">
                    <CTA variant="ghost" icon="arrowUpRight" onClick={() => onSelect(person.id, { openProfile: true })}>
                      Open {person.n.split(' ')[0]}’s profile
                    </CTA>
                    {story.url ? (
                      <a className="text-link" href={story.url} target="_blank" rel="noopener noreferrer">
                        <Icon name="source" size={15} /> Source <Icon name="external" size={13} />
                      </a>
                    ) : (
                      <span className="story-copy__no-source">No source link recorded</span>
                    )}
                  </div>
                  {mentioned.length ? (
                    <div className="story-copy__mentions">
                      <span>People named in this story</span>
                      {mentioned.map((p) => (
                        <button key={p.id} type="button" className="text-chip" onClick={() => onSelect(p.id, { openProfile: true })}>
                          {p.n}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>

        <section className="stories-closing">
          <p className="eyebrow">The narrative continues in the data</p>
          <h2>
            Every story has a place, a date <em>and a constellation.</em>
          </h2>
          <div className="stories-closing__actions">
            <a className="cta cta--primary" href="#/constellation">
              <span>Find them in the constellation</span>
              <Icon name="arrowRight" size={17} />
            </a>
            <a className="cta cta--ghost" href="#/people">
              <span>Browse all {num(meta.totalPeople)} lives</span>
              <Icon name="arrowRight" size={17} />
            </a>
          </div>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
