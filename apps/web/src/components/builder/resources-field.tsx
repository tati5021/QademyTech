'use client';

import { useRef, useState } from 'react';
import { extensionOf, formatBytes, isResourceType, RESOURCE_ACCEPT, RESOURCE_LIMITS, type DraftPage, type DraftResource } from '@qademy/shared';
import { apiSend } from '@/lib/api';
import { hint, iconBtn, input, label, smallBtn } from './ui';
import { TextField } from './clearable';
import { TrashIcon } from '../icons';

/**
 * Downloads (FR-LRN-005): files learners download from this page, such as PDFs, slides, code and data. Each file is
 * uploaded as soon as it is chosen and added to the page; the draft is then saved like any other change. Learners who
 * aren't enrolled get the files only on the course's free preview pages.
 */
export function ResourcesField({
  draftId,
  page,
  disabled,
  change,
}: {
  draftId: string;
  page: DraftPage;
  disabled: boolean;
  change: (fn: (p: DraftPage) => void) => void;
}) {
  const list = page.resources ?? [];
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const room = RESOURCE_LIMITS.perPage - list.length;

  async function upload(files: File[]) {
    setError(null);
    if (files.length > room) {
      setError(`A page can have at most ${RESOURCE_LIMITS.perPage} downloads, so ${room === 0 ? 'no more files fit' : `only ${room} more fit`}.`);
      return;
    }
    for (const file of files) {
      if (!isResourceType(file.name)) {
        setError(`${file.name}: learners can't be given ${extensionOf(file.name) ? `.${extensionOf(file.name)} files` : 'files without an extension'}. Upload a PDF, slides, a document, a spreadsheet, code, text, data, a ZIP or an image.`);
        return;
      }
      if (file.size > RESOURCE_LIMITS.bytes) {
        setError(`${file.name} is ${formatBytes(file.size)}; a download can be at most ${formatBytes(RESOURCE_LIMITS.bytes)}.`);
        return;
      }
      if (!file.size) {
        setError(`${file.name} is empty.`);
        return;
      }
    }
    for (const file of files) {
      setBusy(file.name);
      try {
        const body = new FormData();
        body.append('file', file);
        const added = await apiSend<DraftResource>('POST', `/studio/drafts/${encodeURIComponent(draftId)}/resources`, body);
        change((p) => void (p.resources = [...(p.resources ?? []), added]));
      } catch (err) {
        setError(`${file.name}: ${(err as Error).message}`);
        break;
      } finally {
        setBusy(null);
      }
    }
  }

  return (
    <fieldset className="rounded-lg border border-border p-3">
      <legend className={`${label} px-1`}>Downloads (optional)</legend>
      <p className={`${hint} !mt-0`}>
        Files learners download from this page: PDFs, slides, documents, code or data, up to {RESOURCE_LIMITS.perPage} files of {formatBytes(RESOURCE_LIMITS.bytes)} each.
        Learners who aren’t enrolled get them only on the free preview pages.
      </p>
      {list.length > 0 && (
        <ul className="mt-3 flex flex-col gap-2" aria-label="Downloads on this page">
          {list.map((r, i) => (
            <li key={r.id} className="flex items-center gap-2">
              <TextField
                aria-label={`Download ${i + 1}: name`}
                wrapperClassName="min-w-0 flex-1"
                className={input}
                value={r.name}
                maxLength={RESOURCE_LIMITS.name}
                disabled={disabled}
                onChange={(e) => change((p) => void (p.resources![i].name = e.target.value))}
              />
              <span className="shrink-0 whitespace-nowrap text-caption text-text-secondary">
                {extensionOf(r.file).toUpperCase()}, {formatBytes(r.size)}
              </span>
              {!disabled && (
                <button
                  type="button"
                  className={`${iconBtn} hover:!text-danger-600`}
                  title="Remove this download"
                  aria-label={`Remove download ${i + 1}`}
                  onClick={() => change((p) => void (p.resources = (p.resources ?? []).filter((_, j) => j !== i)))}
                >
                  <TrashIcon size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger-600">
          {error}
        </p>
      )}
      {!disabled && room > 0 && (
        <>
          <input
            ref={picker}
            type="file"
            multiple
            accept={RESOURCE_ACCEPT}
            className="sr-only"
            aria-label="Choose files to add as downloads"
            tabIndex={-1}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) void upload(files);
            }}
          />
          <button type="button" className={`${smallBtn} mt-3`} disabled={!!busy} onClick={() => picker.current?.click()}>
            {busy ? `Uploading ${busy}…` : '+ Add a file'}
          </button>
        </>
      )}
    </fieldset>
  );
}
