import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import Icon from './Icons';
import type { Branch, GedFact, GedRecord, GedSource, Person, Place } from '../lib/types';

/*
 * Record editor for an uploaded tree.
 * Every field of a person record can be changed: name and record details,
 * life dates and places, parents, GEDCOM extras (name parts, sex, facts,
 * notes, sources) and spouses.
 */

interface MarriageForm {
  personId: string;
  relation: string;
  date: string;
  place: string;
}

interface GedForm {
  given: string;
  prefix: string;
  suffix: string;
  nickname: string;
  marriedName: string;
  sex: string;
  facts: GedFact[];
  notes: string;
  sources: GedSource[];
}

interface PersonForm {
  n: string;
  bs: string;
  rel: string;
  group: string;
  branch: string;
  living: boolean;
  direct: boolean;
  by: string;
  bd: string;
  dy: string;
  dd: string;
  bp: string;
  dp: string;
  bLat: string;
  bLon: string;
  dLat: string;
  dLon: string;
  f: string;
  mo: string;
  marriages: MarriageForm[];
  hasGed: boolean;
  ged: GedForm;
}

/** The change set that App saves through updatePersonRecord(). */
export interface PersonEditPatch {
  n: string;
  bs: string;
  rel: string;
  group: string;
  branch: string;
  living: boolean;
  direct: boolean;
  by: string;
  dy: string;
  bd: string;
  dd: string;
  bp: string;
  dp: string;
  bLat: string;
  bLon: string;
  dLat: string;
  dLon: string;
  f: number | null;
  mo: number | null;
  marriages: { personId: number | null; relation: string; date: string; place: string }[];
  ged?: {
    given: string;
    prefix: string;
    suffix: string;
    nickname: string;
    marriedName: string;
    sex: string;
    facts: GedFact[];
    notes: string[];
    sources: GedSource[];
  };
}

export interface PersonEditorProps {
  person: Person;
  people: Person[];
  branches: Branch[];
  places: Place[];
  onClose: () => void;
  onSave: (patch: PersonEditPatch) => Promise<void> | void;
}

function makeForm(person: Person): PersonForm {
  const g: GedRecord = person.ged || {};
  return {
    n: person.n || '',
    bs: person.bs && person.bs !== 'Unknown' ? person.bs : '',
    rel: person.rel || '',
    group: person.group && person.group !== 'Unclassified' ? person.group : '',
    branch: person.branch || 'archive',
    living: Boolean(person.living),
    direct: Boolean(person.direct),
    by: person.by ? String(person.by) : '',
    bd: person.bd || '',
    dy: person.dy ? String(person.dy) : '',
    dd: person.dd || '',
    bp: person.bp || '',
    dp: person.dp || '',
    bLat: '',
    bLon: '',
    dLat: '',
    dLon: '',
    f: person.f != null ? String(person.f) : '',
    mo: person.mo != null ? String(person.mo) : '',
    marriages: (person.marriages || []).map((m) => ({
      personId: String(m.personId),
      relation: m.relation || 'Marriage',
      date: m.date || '',
      place: m.place || '',
    })),
    hasGed: Boolean(person.ged),
    ged: {
      given: g.given || '',
      prefix: g.prefix || '',
      suffix: g.suffix || '',
      nickname: g.nickname || '',
      marriedName: g.marriedName || '',
      sex: g.sex || '',
      facts: (g.facts || []).map((f) => ({ label: f.label || '', value: f.value || '', date: f.date || '', place: f.place || '' })),
      notes: (g.notes || []).join('\n\n'),
      sources: (g.sources || []).map((s) => ({
        title: s.title || '',
        author: s.author || '',
        publication: s.publication || '',
        page: s.page || '',
        text: s.text || '',
      })),
    },
  };
}

function withCoords(form: PersonForm, person: Person, placesById: Map<string, Place>): PersonForm {
  if (!form.hasGed && !person) return form;
  const birth = person.bplace && placesById ? placesById.get(person.bplace) : null;
  const death = person.dplace && placesById ? placesById.get(person.dplace) : null;
  return {
    ...form,
    bLat: birth ? String(birth.lat) : '',
    bLon: birth ? String(birth.lon) : '',
    dLat: death ? String(death.lat) : '',
    dLon: death ? String(death.lon) : '',
  };
}

function Field({ label, wide, children }: { label: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`editor-field ${wide ? 'editor-field--wide' : ''}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function PersonEditor({ person, people, branches, places, onClose, onSave }: PersonEditorProps) {
  const placesById = useMemo(() => new Map((places || []).map((p) => [p.id, p])), [places]);
  const [form, setForm] = useState<PersonForm>(() => withCoords(makeForm(person), person, placesById));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const personOptions = useMemo(() => [...people].filter((p) => p.id !== person.id).sort((a, b) => a.n.localeCompare(b.n)), [people, person.id]);
  const placeOptions = useMemo(() => [...new Set((places || []).map((p) => p.name).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [places]);

  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const trapFocus = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')].filter(
      (el) => el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const set = <K extends keyof PersonForm>(key: K, value: PersonForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const setGed = <K extends keyof GedForm>(key: K, value: GedForm[K]) => setForm((prev) => ({ ...prev, ged: { ...prev.ged, [key]: value } }));
  const setGedList = (key: 'facts' | 'sources', index: number, field: string, value: string) =>
    setForm((prev) => {
      if (key === 'facts') {
        return { ...prev, ged: { ...prev.ged, facts: prev.ged.facts.map((item, i) => (i === index ? { ...item, [field]: value } : item)) } };
      }
      return { ...prev, ged: { ...prev.ged, sources: prev.ged.sources.map((item, i) => (i === index ? { ...item, [field]: value } : item)) } };
    });
  const addGedItem = (key: 'facts' | 'sources', item: GedFact | GedSource) =>
    setForm((prev) => {
      if (key === 'facts') return { ...prev, ged: { ...prev.ged, facts: [...prev.ged.facts, item as GedFact] } };
      return { ...prev, ged: { ...prev.ged, sources: [...prev.ged.sources, item as GedSource] } };
    });
  const removeGedItem = (key: 'facts' | 'sources', index: number) =>
    setForm((prev) => {
      if (key === 'facts') return { ...prev, ged: { ...prev.ged, facts: prev.ged.facts.filter((_, i) => i !== index) } };
      return { ...prev, ged: { ...prev.ged, sources: prev.ged.sources.filter((_, i) => i !== index) } };
    });

  const setMarriage = <K extends keyof MarriageForm>(index: number, field: K, value: MarriageForm[K]) =>
    setForm((prev) => ({ ...prev, marriages: prev.marriages.map((m, i) => (i === index ? { ...m, [field]: value } : m)) }));
  const addMarriage = () => {
    const taken = new Set(form.marriages.map((m) => m.personId));
    const next = personOptions.find((p) => !taken.has(String(p.id))) || personOptions[0];
    if (!next && !taken.size) return;
    setForm((prev) => ({
      ...prev,
      marriages: [...prev.marriages, { personId: next ? String(next.id) : '', relation: 'Marriage', date: '', place: '' }],
    }));
  };
  const removeMarriage = (index: number) => setForm((prev) => ({ ...prev, marriages: prev.marriages.filter((_, i) => i !== index) }));

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const patch: PersonEditPatch = {
      n: form.n,
      bs: form.bs,
      rel: form.rel,
      group: form.group,
      branch: form.branch,
      living: form.living,
      direct: form.direct,
      by: form.by,
      dy: form.dy,
      bd: form.bd,
      dd: form.dd,
      bp: form.bp,
      dp: form.dp,
      bLat: form.bLat,
      bLon: form.bLon,
      dLat: form.dLat,
      dLon: form.dLon,
      f: form.f === '' ? null : Number(form.f),
      mo: form.mo === '' ? null : Number(form.mo),
      marriages: form.marriages.map((m) => ({
        personId: m.personId === '' ? null : Number(m.personId),
        relation: m.relation,
        date: m.date,
        place: m.place,
      })),
    };
    if (form.hasGed) {
      patch.ged = {
        given: form.ged.given,
        prefix: form.ged.prefix,
        suffix: form.ged.suffix,
        nickname: form.ged.nickname,
        marriedName: form.ged.marriedName,
        sex: form.ged.sex,
        facts: form.ged.facts,
        notes: form.ged.notes.split(/\n\s*\n/).map((note) => note.trim()).filter(Boolean),
        sources: form.ged.sources,
      };
    }
    setBusy(true);
    try {
      await onSave(patch);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'The changes could not be saved.');
      setBusy(false);
    }
  };

  const sexOptions: [string, string][] = [
    ['', 'Not recorded'],
    ['M', 'Male'],
    ['F', 'Female'],
    ['X', 'Other'],
  ];
  if (form.ged.sex && !sexOptions.some(([value]) => value === form.ged.sex)) sexOptions.push([form.ged.sex, form.ged.sex]);

  return (
    <div
      className="editor-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section className="editor-dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title" ref={dialogRef} onKeyDown={trapFocus}>
        <header className="editor-dialog__head">
          <div>
            <p className="eyebrow">Edit record</p>
            <h2 id="editor-title">{person.n}</h2>
            <p className="editor-dialog__lede">Change any field. Saved changes stay in this browser with this tree.</p>
          </div>
          <button ref={closeRef} type="button" className="icon-button" aria-label="Close record editor" onClick={onClose} disabled={busy}>
            <Icon name="close" size={18} />
          </button>
        </header>

        <form className="editor-form" onSubmit={handleSubmit} noValidate>
          <div className="editor-dialog__body">
            <section className="editor-section" aria-labelledby="editor-sec-name">
              <h3 id="editor-sec-name">Name and record</h3>
              <div className="editor-grid">
                <Field label="Name (required)" wide>
                  <input type="text" value={form.n} maxLength={160} onChange={(e) => set('n', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Birth surname">
                  <input type="text" value={form.bs} maxLength={120} onChange={(e) => set('bs', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Relation">
                  <input
                    type="text"
                    value={form.rel}
                    maxLength={120}
                    placeholder="e.g. Mother, Cousin"
                    onChange={(e) => set('rel', e.target.value)}
                    autoComplete="off"
                  />
                </Field>
                <Field label="Family group">
                  <input
                    type="text"
                    value={form.group}
                    maxLength={80}
                    placeholder="e.g. Ashdown"
                    onChange={(e) => set('group', e.target.value)}
                    autoComplete="off"
                  />
                </Field>
                <Field label="Family line">
                  <select value={form.branch} onChange={(e) => set('branch', e.target.value)}>
                    {(branches || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="editor-checks">
                  <label className="editor-check">
                    <input type="checkbox" checked={form.living} onChange={(e) => set('living', e.target.checked)} />
                    <span>Living (cleared automatically when a death year is set)</span>
                  </label>
                  <label className="editor-check">
                    <input type="checkbox" checked={form.direct} onChange={(e) => set('direct', e.target.checked)} />
                    <span>Direct line or close family</span>
                  </label>
                </div>
              </div>
            </section>

            <section className="editor-section" aria-labelledby="editor-sec-life">
              <h3 id="editor-sec-life">Life dates and places</h3>
              <div className="editor-grid">
                <Field label="Birth year">
                  <input type="text" inputMode="numeric" value={form.by} maxLength={4} placeholder="e.g. 1850" onChange={(e) => set('by', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Birth date label">
                  <input type="text" value={form.bd} maxLength={80} placeholder="e.g. 12 Jan 1850" onChange={(e) => set('bd', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Death year">
                  <input type="text" inputMode="numeric" value={form.dy} maxLength={4} placeholder="e.g. 1920" onChange={(e) => set('dy', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Death date label">
                  <input type="text" value={form.dd} maxLength={80} placeholder="e.g. 3 Mar 1920" onChange={(e) => set('dd', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Birth place" wide>
                  <input
                    type="text"
                    list="editor-places"
                    value={form.bp}
                    maxLength={90}
                    placeholder="Town, county or country"
                    onChange={(e) => setForm((prev) => ({ ...prev, bp: e.target.value, bLat: '', bLon: '' }))}
                    autoComplete="off"
                  />
                </Field>
                <Field label="Birth latitude">
                  <input type="text" inputMode="decimal" value={form.bLat} placeholder="e.g. 53.32" onChange={(e) => set('bLat', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Birth longitude">
                  <input type="text" inputMode="decimal" value={form.bLon} placeholder="e.g. -2.32" onChange={(e) => set('bLon', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Death place" wide>
                  <input
                    type="text"
                    list="editor-places"
                    value={form.dp}
                    maxLength={90}
                    placeholder="Town, county or country"
                    onChange={(e) => setForm((prev) => ({ ...prev, dp: e.target.value, dLat: '', dLon: '' }))}
                    autoComplete="off"
                  />
                </Field>
                <Field label="Death latitude">
                  <input type="text" inputMode="decimal" value={form.dLat} placeholder="e.g. 53.30" onChange={(e) => set('dLat', e.target.value)} autoComplete="off" />
                </Field>
                <Field label="Death longitude">
                  <input type="text" inputMode="decimal" value={form.dLon} placeholder="e.g. -2.37" onChange={(e) => set('dLon', e.target.value)} autoComplete="off" />
                </Field>
              </div>
              <datalist id="editor-places">
                {placeOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
              <p className="editor-hint">
                Places are kept at town, county or country level. Leave latitude and longitude empty to find a known place by name; changing the place text
                clears the coordinates so they cannot point to the wrong spot.
              </p>
            </section>

            <section className="editor-section" aria-labelledby="editor-sec-parents">
              <h3 id="editor-sec-parents">Parents</h3>
              <div className="editor-grid">
                <Field label="Father">
                  <select value={form.f} onChange={(e) => set('f', e.target.value)}>
                    <option value="">Not recorded</option>
                    {personOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.n}
                        {p.by ? ` (${p.by})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Mother">
                  <select value={form.mo} onChange={(e) => set('mo', e.target.value)}>
                    <option value="">Not recorded</option>
                    {personOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.n}
                        {p.by ? ` (${p.by})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            </section>

            <section className="editor-section" aria-labelledby="editor-sec-spouses">
              <h3 id="editor-sec-spouses">Spouses</h3>
              {form.marriages.length ? (
                <div className="editor-repeat">
                  {form.marriages.map((m, index) => (
                    <div className="editor-repeat__row editor-repeat__row--spouse" key={index}>
                      <Field label="Spouse">
                        <select value={m.personId} onChange={(e) => setMarriage(index, 'personId', e.target.value)}>
                          <option value="">Choose a person…</option>
                          {personOptions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.n}
                              {p.by ? ` (${p.by})` : ''}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Event">
                        <input type="text" value={m.relation} maxLength={40} onChange={(e) => setMarriage(index, 'relation', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Date">
                        <input type="text" value={m.date} maxLength={80} onChange={(e) => setMarriage(index, 'date', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Place">
                        <input type="text" list="editor-places" value={m.place} maxLength={90} onChange={(e) => setMarriage(index, 'place', e.target.value)} autoComplete="off" />
                      </Field>
                      <button type="button" className="text-link editor-remove" onClick={() => removeMarriage(index)}>
                        Remove spouse
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="editor-hint">No spouses recorded.</p>
              )}
              <button type="button" className="cta cta--ghost cta--small editor-add" onClick={addMarriage} disabled={!personOptions.length}>
                <Icon name="plus" size={14} />
                <span>Add spouse</span>
              </button>
            </section>

            {form.hasGed ? (
              <section className="editor-section" aria-labelledby="editor-sec-ged">
                <h3 id="editor-sec-ged">GEDCOM details</h3>
                <div className="editor-grid">
                  <Field label="Given name">
                    <input type="text" value={form.ged.given} maxLength={120} onChange={(e) => setGed('given', e.target.value)} autoComplete="off" />
                  </Field>
                  <Field label="Sex">
                    <select value={form.ged.sex} onChange={(e) => setGed('sex', e.target.value)}>
                      {sexOptions.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Prefix">
                    <input type="text" value={form.ged.prefix} maxLength={120} onChange={(e) => setGed('prefix', e.target.value)} autoComplete="off" />
                  </Field>
                  <Field label="Suffix">
                    <input type="text" value={form.ged.suffix} maxLength={120} onChange={(e) => setGed('suffix', e.target.value)} autoComplete="off" />
                  </Field>
                  <Field label="Known as">
                    <input type="text" value={form.ged.nickname} maxLength={120} onChange={(e) => setGed('nickname', e.target.value)} autoComplete="off" />
                  </Field>
                  <Field label="Also recorded as (married name)">
                    <input type="text" value={form.ged.marriedName} maxLength={120} onChange={(e) => setGed('marriedName', e.target.value)} autoComplete="off" />
                  </Field>
                </div>

                <div className="editor-repeat">
                  {form.ged.facts.map((fact, index) => (
                    <div className="editor-repeat__row editor-repeat__row--fact" key={index}>
                      <Field label="Fact">
                        <input type="text" value={fact.label} maxLength={60} onChange={(e) => setGedList('facts', index, 'label', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Value">
                        <input type="text" value={fact.value} maxLength={160} onChange={(e) => setGedList('facts', index, 'value', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Date">
                        <input type="text" value={fact.date} maxLength={80} onChange={(e) => setGedList('facts', index, 'date', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Place">
                        <input type="text" value={fact.place} maxLength={90} onChange={(e) => setGedList('facts', index, 'place', e.target.value)} autoComplete="off" />
                      </Field>
                      <button type="button" className="text-link editor-remove" onClick={() => removeGedItem('facts', index)}>
                        Remove fact
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" className="cta cta--ghost cta--small editor-add" onClick={() => addGedItem('facts', { label: '', value: '', date: '', place: '' })}>
                  <Icon name="plus" size={14} />
                  <span>Add fact</span>
                </button>

                <div className="editor-grid" style={{ marginTop: '14px' }}>
                  <Field label="Notes" wide>
                    <textarea value={form.ged.notes} rows={4} onChange={(e) => setGed('notes', e.target.value)} />
                  </Field>
                </div>
                <p className="editor-hint">Separate notes with a blank line.</p>

                <div className="editor-repeat">
                  {form.ged.sources.map((source, index) => (
                    <div className="editor-repeat__row" key={index}>
                      <Field label="Source title">
                        <input type="text" value={source.title} maxLength={400} onChange={(e) => setGedList('sources', index, 'title', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Author">
                        <input type="text" value={source.author} maxLength={400} onChange={(e) => setGedList('sources', index, 'author', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Publication">
                        <input type="text" value={source.publication} maxLength={400} onChange={(e) => setGedList('sources', index, 'publication', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Page">
                        <input type="text" value={source.page} maxLength={400} onChange={(e) => setGedList('sources', index, 'page', e.target.value)} autoComplete="off" />
                      </Field>
                      <Field label="Text" wide>
                        <input type="text" value={source.text} maxLength={400} onChange={(e) => setGedList('sources', index, 'text', e.target.value)} autoComplete="off" />
                      </Field>
                      <button type="button" className="text-link editor-remove" onClick={() => removeGedItem('sources', index)}>
                        Remove source
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="cta cta--ghost cta--small editor-add"
                  onClick={() => addGedItem('sources', { title: '', author: '', publication: '', page: '', text: '' })}
                >
                  <Icon name="plus" size={14} />
                  <span>Add source</span>
                </button>
              </section>
            ) : null}

            {error ? (
              <p className="editor-error" role="alert">
                <Icon name="info" size={15} /> {error}
              </p>
            ) : null}
          </div>

          <footer className="editor-dialog__foot">
            <button type="submit" className="cta cta--primary cta--small" disabled={busy}>
              <Icon name="check" size={15} />
              <span>{busy ? 'Saving…' : 'Save changes'}</span>
            </button>
            <button type="button" className="cta cta--ghost cta--small" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
