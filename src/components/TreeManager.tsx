import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import Icon from './Icons';
import type { Dataset, TreeMeta } from '../lib/types';
import exampleCsv from '../../examples/example-family.csv?raw';
import {
  MAX_FILE_BYTES,
  MAX_ROWS,
  buildNewDataset,
  datasetToCsv,
  evaluateImport,
  fileBaseToName,
  mergeDataset,
  parsePeopleCsv,
  templateCsv,
} from '../lib/csv';
import { decodeGedcomBytes, looksLikeGedcom, parseGedcomText } from '../lib/gedcom';
import {
  ORIGINAL_ID,
  ORIGINAL_NAME,
  deleteTree,
  getActiveTreeId,
  getBuiltinData,
  listTrees,
  loadTreeData,
  reloadWithTree,
  saveTree,
  setActiveTreeId,
  setFlash,
} from '../lib/treeStore';

function fmt(n: number | string | null | undefined) {
  return Number(n || 0).toLocaleString('en-GB');
}

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

function formatDate(ts: number | null | undefined) {
  if (!ts) return '';
  try {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ts));
  } catch {
    return '';
  }
}

function slug(text: string | null | undefined) {
  return (
    String(text || 'family-tree')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'family-tree'
  );
}

function uniqueName(base: string | null | undefined, names: string[]) {
  const clean = (base || 'Family tree').trim().slice(0, 72) || 'Family tree';
  const taken = new Set(names.map((n) => String(n).trim().toLowerCase()));
  let candidate = clean;
  let i = 2;
  while (taken.has(candidate.toLowerCase())) {
    candidate = `${clean} (${i})`;
    i += 1;
  }
  return candidate.slice(0, 80);
}

function makeTreeId() {
  return `tree-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function errorText(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

function sourceFilesOf(meta: Dataset['meta']): string[] {
  return Array.isArray(meta.sourceFiles) ? (meta.sourceFiles as string[]) : [];
}

function triggerDownload(text: string, filename: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

type ParsedImport = ReturnType<typeof parsePeopleCsv> | ReturnType<typeof parseGedcomText>;

interface ImportStats {
  matched: number;
  added: number;
  updated: number;
  existingCount: number;
  warnings?: string[];
}

interface ImportCandidate {
  meta: TreeMeta;
  stats: ImportStats;
}

/** The import review shown in the panel: evaluateImport() result plus the parsed file. */
interface ImportResult {
  kind: string;
  candidate?: ImportCandidate | null;
  parsed: ParsedImport;
  fileName: string;
  fileBaseName: string;
}

export interface TreeManagerProps {
  open: boolean;
  activeTreeId?: string;
  onClose: () => void;
}

export default function TreeManager({ open, activeTreeId, onClose }: TreeManagerProps) {
  const [trees, setTrees] = useState<TreeMeta[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [newName, setNewName] = useState('');
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshTrees = useCallback(async (): Promise<TreeMeta[]> => {
    try {
      const list = (await listTrees()) as TreeMeta[];
      if (mountedRef.current) setTrees(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    setResult(null);
    setNewName('');
    setFileError('');
    setBusy('');
    setConfirmDeleteId(null);
    setDragOver(false);
    refreshTrees();
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => window.clearTimeout(focusTimer);
  }, [open, refreshTrees]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (busy) return;
        if (confirmDeleteId) {
          setConfirmDeleteId(null);
          return;
        }
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, confirmDeleteId, onClose]);

  const trapFocus = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), summary, a[href]')].filter(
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

  const analyseFile = async (file?: File) => {
    if (!file || busy) return;
    setFileError('');
    setResult(null);
    const isGedFile = /\.(ged|gedcom)$/i.test(file.name);
    const isCsvFile = /\.csv$/i.test(file.name) || file.type === 'text/csv';
    if (!isGedFile && !isCsvFile) {
      setFileError('Choose a .csv or .ged file, or download the CSV template to start.');
      return;
    }
    if (file.size === 0) {
      setFileError('That file is empty. Choose a CSV or GEDCOM file with at least one life.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError(`“${file.name}” is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit is 8 MB per file.`);
      return;
    }
    setBusy('Reading and comparing the file…');
    try {
      const text = isGedFile ? decodeGedcomBytes(await file.arrayBuffer()) : await file.text();
      const parsed = isGedFile || looksLikeGedcom(text) ? parseGedcomText(text) : parsePeopleCsv(text);
      if (!parsed.records.length) {
        setFileError(`No people with a name were found in that file. Check that it is a valid CSV or GEDCOM file with no more than ${fmt(MAX_ROWS)} lives.`);
        setBusy('');
        return;
      }
      const metas = (await listTrees()) as TreeMeta[];
      const withData: { meta: TreeMeta; data: Dataset }[] = [];
      for (const meta of metas) {
        if (meta.builtin) {
          withData.push({ meta, data: getBuiltinData() as Dataset });
        } else {
          const data = await loadTreeData(meta.id);
          if (data) withData.push({ meta, data });
        }
      }
      const evaluated = evaluateImport(parsed as Parameters<typeof evaluateImport>[0], withData as Parameters<typeof evaluateImport>[1]);
      if (!mountedRef.current) return;
      const baseName = fileBaseToName(file.name);
      setTrees(metas);
      setResult({ ...evaluated, parsed, fileName: file.name, fileBaseName: baseName } as ImportResult);
      const taken = metas.map((m) => m.name);
      if (evaluated.kind === 'match' && evaluated.candidate && !evaluated.candidate.meta.builtin) {
        setNewName(uniqueName(`${evaluated.candidate.meta.name} — new copy`, taken));
      } else {
        setNewName(uniqueName(baseName, taken));
      }
    } catch (err) {
      if (mountedRef.current) setFileError(errorText(err, 'Could not read that file. Check that it is a valid CSV or GEDCOM file.'));
    } finally {
      if (mountedRef.current) setBusy('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const dismissResult = () => {
    if (busy) return;
    setResult(null);
    setFileError('');
  };

  const finishWithTree = (id: string, message: string) => {
    setFlash(message);
    reloadWithTree(id);
  };

  const completeImport = async (action: 'create' | 'update' | 'copy') => {
    if (!result || busy) return;
    setFileError('');
    const finalName = (newName.trim() || result.fileBaseName || 'Family tree').slice(0, 80);
    const fileName = result.fileName;
    const parsed = result.parsed;
    setBusy('Building the tree…');
    try {
      const metas = (await listTrees()) as TreeMeta[];
      if (action === 'create' || action === 'copy') {
        if (metas.some((m) => m.name.trim().toLowerCase() === finalName.toLowerCase())) {
          throw new Error(`A tree named “${finalName}” already exists. Choose a different name.`);
        }
      }
      if (action === 'create') {
        const built = buildNewDataset(parsed as Parameters<typeof buildNewDataset>[0], { name: finalName, fileName });
        const id = makeTreeId();
        const builtData = built.dataset as Dataset;
        const saved = await saveTree({ id, name: finalName, data: builtData, sourceFiles: sourceFilesOf(builtData.meta) });
        finishWithTree(id, `Created and opened “${saved.name}” with ${fmt(saved.peopleCount)} ${plural(saved.peopleCount, 'life', 'lives')}.`);
        return;
      }
      if (action === 'update') {
        const cand = result.candidate as ImportCandidate;
        const meta = metas.find((m) => m.id === cand.meta.id);
        const existingData = (cand.meta.builtin ? getBuiltinData() : await loadTreeData(cand.meta.id)) as Dataset | null;
        if (!existingData) throw new Error('That tree could not be loaded. It may have been deleted in another tab.');
        const merged = mergeDataset(existingData, parsed as Parameters<typeof mergeDataset>[1], {
          name: meta?.name || cand.meta.name,
          fileName,
          withLayout: true,
        });
        if (merged.stats.identical) {
          const list = (await listTrees()) as TreeMeta[];
          if (mountedRef.current) {
            setTrees(list);
            setBusy('');
            setResult({ ...result, kind: 'identical', candidate: { ...cand, stats: merged.stats } });
          }
          return;
        }
        const mergedData = merged.dataset as Dataset;
        const saved = await saveTree({
          id: cand.meta.id,
          name: meta?.name || cand.meta.name,
          data: mergedData,
          sourceFiles: sourceFilesOf(mergedData.meta),
          createdAt: meta?.createdAt || null,
        });
        const bits = [];
        if (merged.stats.added) bits.push(`${fmt(merged.stats.added)} new ${plural(merged.stats.added, 'life', 'lives')}`);
        if (merged.stats.updated) bits.push(`${fmt(merged.stats.updated)} updated`);
        finishWithTree(cand.meta.id, `Updated “${saved.name}”${bits.length ? `: ${bits.join(', ')}` : ''}.`);
        return;
      }
      if (action === 'copy') {
        const cand = result.candidate as ImportCandidate;
        const existingData = (cand.meta.builtin ? getBuiltinData() : await loadTreeData(cand.meta.id)) as Dataset | null;
        if (!existingData) throw new Error('That tree could not be loaded. It may have been deleted in another tab.');
        const merged = mergeDataset(existingData, parsed as Parameters<typeof mergeDataset>[1], { name: finalName, fileName, withLayout: true });
        const id = makeTreeId();
        const mergedData = merged.dataset as Dataset;
        const saved = await saveTree({ id, name: finalName, data: mergedData, sourceFiles: sourceFilesOf(mergedData.meta) });
        const verb = cand.meta.builtin ? 'Built' : 'Saved';
        finishWithTree(
          id,
          `${verb} “${saved.name}” from “${cand.meta.name}”: ${fmt(saved.peopleCount)} ${plural(saved.peopleCount, 'life', 'lives')}.`,
        );
      }
    } catch (err) {
      if (mountedRef.current) {
        setFileError(errorText(err, 'The tree could not be saved. Local storage may be full or unavailable.'));
        setBusy('');
      }
    }
  };

  const downloadTree = async (meta: TreeMeta) => {
    setFileError('');
    try {
      const data = (meta.builtin ? getBuiltinData() : await loadTreeData(meta.id)) as Dataset | null;
      if (!data) throw new Error('That tree could not be loaded.');
      triggerDownload(datasetToCsv(data), `${slug(meta.name)}.csv`);
    } catch (err) {
      if (mountedRef.current) setFileError(errorText(err, 'That CSV could not be downloaded.'));
    }
  };

  const downloadTemplate = () => {
    try {
      triggerDownload(templateCsv(), 'family-tree-template.csv');
    } catch {
      if (mountedRef.current) setFileError('The template could not be downloaded.');
    }
  };

  const downloadExample = () => {
    try {
      triggerDownload(exampleCsv, 'example-family.csv');
    } catch {
      if (mountedRef.current) setFileError('The example family could not be downloaded.');
    }
  };

  const openTree = (meta: TreeMeta) => {
    if (busy) return;
    finishWithTree(meta.builtin ? ORIGINAL_ID : meta.id, `Opened “${meta.name}”.`);
  };

  const removeTree = async (meta: TreeMeta) => {
    if (busy) return;
    setBusy('Deleting tree…');
    setFileError('');
    try {
      const wasActive = getActiveTreeId() === meta.id;
      await deleteTree(meta.id);
      setConfirmDeleteId(null);
      if (wasActive) {
        setActiveTreeId(ORIGINAL_ID);
        finishWithTree(ORIGINAL_ID, `Deleted “${meta.name}”. Returned to ${ORIGINAL_NAME}.`);
        return;
      }
      const list = await refreshTrees();
      if (mountedRef.current) {
        setTrees(list);
        setBusy('');
        if (result?.candidate?.meta?.id === meta.id) setResult(null);
      }
    } catch (err) {
      if (mountedRef.current) {
        setFileError(errorText(err, 'That tree could not be deleted.'));
        setBusy('');
      }
    }
  };

  if (!open) return null;

  const warnings: string[] = result ? (result.kind === 'new' ? result.parsed.warnings : result.candidate?.stats?.warnings || []) : [];

  const renderResult = () => {
    if (!result) return null;
    const { kind, candidate, parsed, fileName } = result;

    if ((kind === 'identical' || kind === 'existing') && candidate) {
      const isIdentical = kind === 'identical';
      return (
        <div className="tree-result tree-result--quiet" role="status">
          <p className="eyebrow">{isIdentical ? 'No changes needed' : 'Nothing new to add'}</p>
          <h4>
            {isIdentical ? (
              <>
                This file is identical to <em>“{candidate.meta.name}”.</em>
              </>
            ) : (
              <>
                Already held in <em>“{candidate.meta.name}”.</em>
              </>
            )}
          </h4>
          <p>
            {isIdentical
              ? `All ${fmt(candidate.stats.matched)} ${plural(candidate.stats.matched, 'life matches', 'lives match')} that tree exactly. It was not imported again, so nothing changed.`
              : `All ${fmt(candidate.stats.matched)} ${plural(candidate.stats.matched, 'life is', 'lives are')} already in that tree with nothing to update. The file covers only part of the ${fmt(candidate.stats.existingCount)} ${plural(candidate.stats.existingCount, 'life', 'lives')} there, so it was not imported again.`}
          </p>
          <div className="tree-result__actions">
            <button type="button" className="cta cta--ghost cta--small" onClick={dismissResult}>
              Choose another file
            </button>
          </div>
        </div>
      );
    }

    if (kind === 'match' && candidate) {
      const { matched, added, updated, existingCount } = candidate.stats;
      const unchanged = Math.max(0, matched - updated);
      const parts = [];
      if (added) parts.push(`add ${fmt(added)} new ${plural(added, 'life', 'lives')}`);
      if (updated) parts.push(`update ${fmt(updated)} matched ${plural(updated, 'life', 'lives')}`);
      const effect = parts.length
        ? `${candidate.meta.builtin ? 'Building a new tree from it will' : 'Saving will'} ${parts.join(' and ')}.`
        : '';
      const tail = unchanged
        ? `${fmt(unchanged)} matched ${plural(unchanged, 'life is', 'lives are')} unchanged.`
        : '';
      return (
        <div className="tree-result" role="region" aria-label="Import review">
          <p className="eyebrow">Partial match</p>
          <h4>
            {candidate.meta.builtin ? 'Builds on' : 'Updates'} <em>“{candidate.meta.name}”.</em>
          </h4>
          <p>
            {candidate.meta.builtin
              ? `The original archive is built in and stays read-only. This file matches ${fmt(matched)} of its ${fmt(existingCount)} lives. ${effect} ${tail} The built-in archive itself will not change.`
              : `This file matches ${fmt(matched)} of the ${fmt(existingCount)} lives in “${candidate.meta.name}”. ${effect} ${tail}`}
          </p>
          <label className="tree-name-field" htmlFor="tree-new-name">
            <span>{candidate.meta.builtin ? 'Name for the new tree' : 'Name if you save a new copy instead'}</span>
            <input
              id="tree-new-name"
              type="text"
              value={newName}
              maxLength={80}
              disabled={Boolean(busy)}
              onChange={(e) => setNewName(e.target.value)}
              autoComplete="off"
              spellCheck="false"
            />
          </label>
          <div className="tree-result__actions">
            {candidate.meta.builtin ? (
              <button type="button" className="cta cta--primary cta--small" disabled={Boolean(busy)} onClick={() => completeImport('copy')}>
                <span>Create new tree with these changes</span>
                <Icon name="arrowRight" size={15} />
              </button>
            ) : (
              <button type="button" className="cta cta--primary cta--small" disabled={Boolean(busy)} onClick={() => completeImport('update')}>
                <span>Update “{candidate.meta.name}”</span>
                <Icon name="arrowRight" size={15} />
              </button>
            )}
            {candidate.meta.builtin ? (
              <button type="button" className="cta cta--ghost cta--small" disabled={Boolean(busy)} onClick={dismissResult}>
                Cancel
              </button>
            ) : (
              <button type="button" className="cta cta--ghost cta--small" disabled={Boolean(busy)} onClick={() => completeImport('copy')}>
                <span>Save as a new tree</span>
              </button>
            )}
          </div>
          {candidate.meta.builtin ? null : (
            <button type="button" className="text-link tree-result__cancel" disabled={Boolean(busy)} onClick={dismissResult}>
              Cancel
            </button>
          )}
        </div>
      );
    }

    return (
      <div className="tree-result" role="region" aria-label="Import review">
        <p className="eyebrow">New tree</p>
        <h4>
          Start a tree from <em>“{fileName}”.</em>
        </h4>
        <p>
          {fmt(parsed.records.length)} {plural(parsed.records.length, 'life was', 'lives were')} read. No existing tree matched closely enough to update,
          so this will be saved as a tree of its own.
        </p>
        <label className="tree-name-field" htmlFor="tree-new-name">
          <span>Tree name</span>
          <input
            id="tree-new-name"
            type="text"
            value={newName}
            maxLength={80}
            disabled={Boolean(busy)}
            onChange={(e) => setNewName(e.target.value)}
            autoComplete="off"
            spellCheck="false"
          />
        </label>
        <div className="tree-result__actions">
          <button type="button" className="cta cta--primary cta--small" disabled={Boolean(busy)} onClick={() => completeImport('create')}>
            <span>Create and open tree</span>
            <Icon name="arrowRight" size={15} />
          </button>
          <button type="button" className="cta cta--ghost cta--small" disabled={Boolean(busy)} onClick={dismissResult}>
            Cancel
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="tree-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="tree-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tree-dialog-title"
        ref={dialogRef}
        onKeyDown={trapFocus}
      >
        <header className="tree-dialog__head">
          <div>
            <p className="eyebrow">Your collection</p>
            <h2 id="tree-dialog-title">Family trees</h2>
            <p className="tree-dialog__lede">
              Upload a CSV or GEDCOM file to grow a new tree. If it matches a tree you already have, it can update that tree instead.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-button"
            aria-label="Close family trees"
            onClick={onClose}
            disabled={Boolean(busy)}
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="tree-dialog__body">
          <section className="tree-upload" aria-labelledby="tree-upload-title">
            <div className="tree-upload__head">
              <h3 id="tree-upload-title">Add a CSV or GEDCOM</h3>
            </div>

            <div className="tree-start">
              <div className="tree-start__copy">
                <strong>No family file yet?</strong>
                <p>
                  Download the CSV template, add one row for each person, then upload the file here. Only <code>name</code> is required. The example
                  family shows every column filled in.
                </p>
              </div>
              <div className="tree-start__actions">
                <button type="button" className="cta cta--primary tree-start__btn" onClick={downloadTemplate} disabled={Boolean(busy)}>
                  <Icon name="download" size={15} />
                  <span>Download CSV template</span>
                </button>
                <button type="button" className="cta cta--ghost tree-start__btn" onClick={downloadExample} disabled={Boolean(busy)}>
                  <Icon name="download" size={15} />
                  <span>Example family</span>
                </button>
              </div>
            </div>

            <label htmlFor="tree-file-input" className="sr-only">
              Upload a CSV or GEDCOM family file
            </label>
            <input
              ref={fileInputRef}
              id="tree-file-input"
              className="sr-only"
              type="file"
              accept=".csv,text/csv,.ged,.gedcom,application/x-gedcom"
              tabIndex={-1}
              onChange={(e) => analyseFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className={`tree-drop ${dragOver ? 'is-over' : ''}`}
              disabled={Boolean(busy)}
              onClick={() => fileInputRef.current?.click()}
              onDragEnter={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                analyseFile(e.dataTransfer.files?.[0]);
              }}
            >
              <span className="tree-drop__icon" aria-hidden="true">
                <Icon name="upload" size={20} />
              </span>
              <span className="tree-drop__text">
                <strong>{busy || 'Choose a CSV or GEDCOM file'}</strong>
                <span>or drop it here · up to {fmt(MAX_ROWS)} lives · 8 MB</span>
              </span>
            </button>

            {fileError ? (
              <p className="tree-error" role="alert">
                <Icon name="info" size={15} /> {fileError}
              </p>
            ) : null}

            {renderResult()}
            {result ? (
              <>
                {warnings.length ? (
                  <ul className="tree-warnings" aria-label="Import notes">
                    {warnings.slice(0, 6).map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                    {warnings.length > 6 ? <li>And {warnings.length - 6} more notes.</li> : null}
                  </ul>
                ) : null}
                <p className="tree-preview">
                  <span>
                    <strong>{fmt(result.parsed.records.length)}</strong> {plural(result.parsed.records.length, 'life', 'lives')} in the file
                  </span>
                  {result.parsed.stats.duplicatesIgnored ? (
                    <span>
                      <strong>{fmt(result.parsed.stats.duplicatesIgnored)}</strong> repeated {plural(result.parsed.stats.duplicatesIgnored, 'row', 'rows')} skipped
                    </span>
                  ) : null}
                </p>
              </>
            ) : null}

            <details className="tree-help">
              <summary>CSV and GEDCOM details, and how matching works</summary>
              <div className="tree-help__body">
                <p>
                  A GEDCOM file (<code>.ged</code>) is read directly: names, sex, birth, christening, death, burial, residences, occupations, other
                  events, notes, sources, parents from family records, and spouses with marriage dates and places. These details are kept with each
                  life and shown in its profile under “From the GEDCOM record”.
                </p>
                <p>
                  Only <code>name</code> is required. Useful columns: <code>birth_year</code>, <code>death_year</code>, <code>birth_date</code>,{' '}
                  <code>death_date</code>, <code>birth_place</code>, <code>death_place</code>, <code>father</code>, <code>mother</code>,{' '}
                  <code>side</code> or <code>branch</code>, <code>living</code> (<code>yes</code>/<code>no</code>), <code>group</code>,{' '}
                  <code>relation</code>, <code>birth_surname</code>.
                </p>
                <p>
                  Parent links are made only from explicit values. In a CSV, use the parent’s name in <code>father</code>/<code>mother</code>, or their{' '}
                  <code>id</code> in <code>father_id</code>/<code>mother_id</code>. In GEDCOM, links come only from family records that name a parent and
                  a child. A value that matches no one or more than one person is left unlinked and reported.
                </p>
                <p>
                  Places are shown at town, county or country level. Known places from the built-in demo archive are found by name; add{' '}
                  <code>birth_lat</code>/<code>birth_lon</code> or <code>death_lat</code>/<code>death_lon</code> to put new places on the map. Street-level
                  text is trimmed to a town or county before import.
                </p>
                <p>
                  A branch name in <code>side</code> or <code>branch</code> creates a new family line with its own colour. Ashdown, Briarwood, Calder and
                  Dunmore reuse the built-in demo archive’s colours. Blank or “Wider archive” uses the wider-archive colour.
                </p>
                <p>
                  Matching uses name plus birth and death years first, then name plus one year, then name alone only when both years are blank. The tree
                  with the most matching people is chosen. An exact match notifies you and changes nothing. A partial match updates those lives and adds
                  new ones; blank cells never erase existing details. The original archive is read-only, so a partial match there creates a new tree.
                </p>
                <p>
                  Every uploaded tree is saved in this browser only. Download any tree as CSV before clearing browser data if you want a copy.
                </p>
              </div>
            </details>
          </section>

          <section className="tree-list" aria-labelledby="tree-list-title">
            <div className="tree-list__head">
              <h3 id="tree-list-title">In this archive</h3>
              <span>
                {trees.length} {plural(trees.length, 'tree', 'trees')}
              </span>
            </div>
            <ul className="tree-rows">
              {trees.map((meta) => {
                const isActive = meta.id === activeTreeId;
                const isConfirming = confirmDeleteId === meta.id;
                return (
                  <li key={meta.id} className={`tree-row ${isActive ? 'is-active' : ''}`}>
                    <div className="tree-row__main">
                      <div className="tree-row__title">
                        <strong>{meta.name}</strong>
                        {isActive ? <span className="tree-badge">Current</span> : null}
                        {meta.builtin ? <span className="tree-badge tree-badge--quiet">Built-in</span> : null}
                      </div>
                      <p className="tree-row__stats">
                        {fmt(meta.peopleCount)} {plural(meta.peopleCount, 'life', 'lives')} · {fmt(meta.linkedCount)} linked · {meta.yearMin}–{meta.yearMax}
                        {meta.storiesCount ? ` · ${meta.storiesCount} ${plural(meta.storiesCount, 'story', 'stories')}` : ''}
                      </p>
                      <p className="tree-row__meta" title={meta.builtin ? 'Read-only. Always available.' : (meta.sourceFiles || []).join(', ')}>
                        {meta.builtin
                          ? 'Read-only · always available'
                          : `Updated ${formatDate(meta.updatedAt)} · from ${(meta.sourceFiles || []).join(', ') || 'CSV upload'}`}
                      </p>
                    </div>
                    <div className="tree-row__actions">
                      {isActive ? null : (
                        <button type="button" className="cta cta--primary cta--small" onClick={() => openTree(meta)} disabled={Boolean(busy)}>
                          Open
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => downloadTree(meta)}
                        disabled={Boolean(busy)}
                        aria-label={`Download “${meta.name}” as CSV`}
                      >
                        <Icon name="download" size={13} /> CSV
                      </button>
                      {meta.builtin ? null : isConfirming ? (
                        <span className="tree-row__confirm">
                          <span>Delete this tree?</span>
                          <button type="button" className="text-link text-link--danger" onClick={() => removeTree(meta)} disabled={Boolean(busy)}>
                            Yes, delete
                          </button>
                          <button type="button" className="text-link" onClick={() => setConfirmDeleteId(null)} disabled={Boolean(busy)}>
                            Keep
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="text-link tree-row__delete"
                          onClick={() => setConfirmDeleteId(meta.id)}
                          disabled={Boolean(busy)}
                          aria-label={`Delete “${meta.name}”`}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="tree-list__note">
              <Icon name="info" size={14} /> Trees are stored in this browser only. Nothing is uploaded to a server.
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
