import { Wordmark } from './Ornaments';
import { YEAR_MAX, YEAR_MIN, meta, num, stories } from '../lib/archive';
import { APP_STAGE, APP_VERSION } from '../lib/version';

export default function SiteFooter() {
  const imported = Boolean(meta.imported);
  return (
    <footer className="site-footer">
      <div className="site-footer__brand">
        <a href="#/">
          <Wordmark />
        </a>
        {imported ? (
          <p>
            {num(meta.totalPeople)} {meta.totalPeople === 1 ? 'life' : 'lives'} from your own CSV or GEDCOM. Saved in this browser and shown across the constellation,
            atlas, timeline and people index.
          </p>
        ) : (
          <p>
            A fictional demo family of {num(meta.totalPeople)} lives across {YEAR_MIN}–{YEAR_MAX}, built as one connected experience across the
            constellation, atlas, timeline, people index and stories. Upload your own CSV or GEDCOM tree to add your own records.
          </p>
        )}
      </div>
      <nav className="site-footer__nav" aria-label="Footer">
        <a href="#/constellation">Constellation</a>
        <a href="#/atlas">Atlas</a>
        <a href="#/timeline">Timeline</a>
        <a href="#/people">People</a>
        {stories.length ? <a href="#/stories">Stories</a> : null}
        <a href="#/accessibility">Accessibility statement</a>
      </nav>
      <div className="site-footer__notes">
        <p>Places are shown at town, county and country level. Street addresses from the source are not exposed.</p>
        <p>
          {imported
            ? 'No parentage or relationship is guessed. Only explicit parent references from your CSV or GEDCOM become links.'
            : 'No parentage or relationship is guessed. The original source file is preserved unchanged.'}
        </p>
        <p className="site-footer__colophon">
          Everline · v{APP_VERSION}
          {APP_STAGE ? ` ${APP_STAGE}` : ''} · an interactive record · {YEAR_MIN}–{YEAR_MAX}
        </p>
      </div>
    </footer>
  );
}
