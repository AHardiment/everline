import { APP_STAGE, APP_VERSION } from '../lib/version';

export default function AccessibilityView() {
  return (
    <main className="view a11y-view">
      <div className="a11y-shell">
        <header className="a11y-head">
          <p className="eyebrow">Accessibility statement</p>
          <h1>
            Everline is built to be <em>usable by everyone.</em>
          </h1>
          <p className="a11y-lede">
            This statement describes how accessible Everline is today, what has been tested, and what still needs work. It covers the web app and the
            desktop app (version {APP_VERSION}
            {APP_STAGE ? ` ${APP_STAGE}` : ''}).
          </p>
        </header>

        <section className="a11y-section" aria-labelledby="a11y-commitment">
          <h2 id="a11y-commitment">Our commitment</h2>
          <p>
            Everline is a family history record. It should work for people with different abilities, devices and ways of using a computer: keyboard-only
            users, screen reader users, people who need larger text or high zoom, and people who turn motion off. Accessibility is part of how features
            are built here, not a step added at the end.
          </p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-standard">
          <h2 id="a11y-standard">Standards we aim for</h2>
          <p>
            The target is <strong>WCAG 2.2 Level AA</strong> (Web Content Accessibility Guidelines), with WAI-ARIA 1.2 used only where native HTML cannot
            express the state, and semantic HTML used first. Everline is a private project. It is not a public-sector website, so public-sector
            accessibility regulations do not apply; the standards above are still the design target.
          </p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-status">
          <h2 id="a11y-status">Current status</h2>
          <p>
            <strong>Partially compliant.</strong> Automated axe-core checks and keyboard checks have been run on the main views and panels (see below),
            but screen reader testing with real assistive technology has not yet been done, and some visual-only elements need manual review.
          </p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-tested">
          <h2 id="a11y-tested">What has been tested</h2>
          <ul>
            <li>
              <strong>Automated checks:</strong> axe-core 4.14 against WCAG 2.0, 2.1 and 2.2 A and AA rules in headless Google Chrome on macOS at 1440 ×
              1000 pixels (22 December 2026). Views checked: Welcome dialog, Home, Constellation, Atlas, Timeline, People, Stories, Accessibility
              statement, the profile panel, Family trees, Appearance and Search, in the dark theme; Home, People, Stories and Family trees were also
              checked in the light theme. After the fixes made on that date, these checks reported no serious or critical WCAG A/AA violations in those
              states.
            </li>
            <li>
              <strong>Reflow check:</strong> at a 320 CSS pixel wide viewport, all seven views showed no horizontal page scrolling (headless Chrome, 22
              December 2026).
            </li>
            <li>
              <strong>Keyboard features in place:</strong> skip link, visible focus outlines, native buttons and links, Escape to close dialogs, focus
              trapped and returned to the trigger, search with arrow keys and Enter, atlas markers and relationship nodes as focusable buttons with
              arrow-key movement and Enter to open. In the automated run, Escape closed the profile dialog. A full manual keyboard-only walkthrough
              of every view has not yet been done.
            </li>
            <li>
              <strong>Design checks in code:</strong> reduced motion follows the system setting and the in-app Appearance setting; the constellation and
              timeline animations stop when motion is reduced; all form fields have labels; icon-only buttons have accessible names.
            </li>
          </ul>
          <p>Not yet tested: NVDA, JAWS, VoiceOver or TalkBack; Firefox; Safari; Windows and mobile devices; 400% browser zoom.</p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-issues">
          <h2 id="a11y-issues">Known accessibility issues</h2>
          <ul>
            <li>
              <strong>Screen reader testing has not been done.</strong> Names, roles and live regions are written for assistive technology, but no real
              screen reader session has been recorded for this version. Impact: some spoken output may be awkward or miss context.
            </li>
            <li>
              <strong>A full manual keyboard-only walkthrough is still pending.</strong> Automated checks confirm focusable controls and Escape handling,
              but every view has not yet been stepped through with Tab and arrow keys by hand.
            </li>
            <li>
              <strong>The constellation, timeline and atlas are visual views.</strong> Each has a text alternative: every life can be found in People or
              Search, a life can be stepped through on the timeline with the keyboard and the year controls, and atlas markers can be reached with
              arrow keys. Hover tooltips are visual only; the same facts appear in the profile. Impact: mouse hover gives quick details that keyboard
              users see only after opening the profile card.
            </li>
            <li>
              <strong>The constellation and timeline canvases are visual.</strong> They expose summary labels and keyboard controls (play, step, zoom,
              year controls) plus the People list as a text alternative, but the drawn shapes themselves cannot be read by a screen reader.
            </li>
            <li>
              <strong>Contrast over gradients and translucent layers</strong> cannot be fully checked by automated tools. Text colours meet contrast
              targets on solid backgrounds, but some small labels sit on translucent glass panels over the constellation or map. These need a manual
              check.
            </li>
            <li>
              <strong>Browser and assistive technology coverage is limited</strong> to headless Chrome on macOS. Other browsers and devices may behave
              differently.
            </li>
            <li>
              <strong>Large files and very large trees</strong> use dense lists and canvases. They remain usable by keyboard, but scanning them may be
              slow for people with cognitive disabilities; filters and search are the recommended route.
            </li>
          </ul>
          <p>These limitations are tracked and will be reduced in later versions. No critical accessibility defect is known to be open in the tested flows.</p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-tech">
          <h2 id="a11y-tech">Browsers and assistive technology</h2>
          <p>
            Everline is tested in Google Chrome on macOS. The app is built on semantic HTML, native buttons, links, form controls and dialogs patched with
            standard keyboard behaviour, so it is expected to work with screen readers such as VoiceOver, NVDA, JAWS and TalkBack. That expectation has not
            yet been confirmed by direct testing.
          </p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-feedback">
          <h2 id="a11y-feedback">Feedback and contact</h2>
          <p>
            To report an accessibility problem, ask a question, or request help using Everline, open an issue on the public repository:{' '}
            <a href="https://github.com/AHardiment/everline/issues" target="_blank" rel="noopener noreferrer">
              github.com/AHardiment/everline/issues
            </a>
            . Please say which page you were on, what you tried to do, and which browser or assistive technology you use.
          </p>
          <p>No email address or phone number is published for this project. GitHub issues are the monitored contact route.</p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-enforcement">
          <h2 id="a11y-enforcement">Enforcement</h2>
          <p>
            Everline is an independent, private project and is not a public-sector body. There is no statutory accessibility enforcement procedure that
            applies to it. If a reply through GitHub issues does not resolve your problem, you can say so in the same issue thread.
          </p>
        </section>

        <section className="a11y-section" aria-labelledby="a11y-meta">
          <h2 id="a11y-meta">About this statement</h2>
          <dl className="a11y-meta">
            <div>
              <dt>First published</dt>
              <dd>22 December 2026</dd>
            </div>
            <div>
              <dt>Last reviewed</dt>
              <dd>22 December 2026</dd>
            </div>
            <div>
              <dt>Most recent accessibility assessment</dt>
              <dd>22 December 2026 (automated axe-core audit and keyboard checks in headless Chrome)</dd>
            </div>
          </dl>
          <p>
            This statement is updated when a known issue is fixed, when a new feature changes accessibility, or when a new assessment is completed.
          </p>
          <p>
            <a href="#/">Back to Everline</a>
          </p>
        </section>
      </div>
    </main>
  );
}
