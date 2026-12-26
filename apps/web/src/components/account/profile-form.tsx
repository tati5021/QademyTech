'use client';

import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';
import { initialsOf, normalizeInterests, PHOTO_TYPES, PROFILE_LIMITS, profileErrors, type Profile, type ProfileUpdate } from '@qademy/shared';
import { ApiError, apiSend } from '@/lib/api';
import { CloseIcon } from '../icons';
import { ErrorText, inputBase, primaryButton, StatusNote } from '../auth/form-parts';
import { useT } from '@/components/language';
import { rich } from '@/lib/rich';

type Field = keyof ProfileUpdate;
const secondaryButton = 'inline-flex h-10 items-center rounded-md border border-border-strong px-4 text-button text-text hover:bg-bg-subtle disabled:cursor-wait disabled:opacity-60';
const errorMessage = (err: unknown) => (err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.');

/** Edit the public profile: photo, name, headline, bio and interests (FR-ACC-005). */
export function ProfileForm({ profile, email, suggestions }: { profile: Profile; email: string; suggestions: string[] }) {
  const t = useT();
  const uid = useId();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(profile.avatarUrl);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [form, setForm] = useState<ProfileUpdate>({ name: profile.name, headline: profile.headline ?? '', bio: profile.bio ?? '', interests: profile.interests });
  const [draft, setDraft] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const set = <K extends Field>(k: K, v: ProfileUpdate[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setSaved(false);
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const addInterest = (raw: string) => {
    const v = raw.trim();
    if (!v) return;
    const next = normalizeInterests([...form.interests, v]);
    if (next.length > PROFILE_LIMITS.interests) return setErrors((e) => ({ ...e, interests: `Choose at most ${PROFILE_LIMITS.interests} interests.` }));
    if (v.length > PROFILE_LIMITS.interest) return setErrors((e) => ({ ...e, interests: `Keep each interest to ${PROFILE_LIMITS.interest} characters.` }));
    set('interests', next);
    setDraft('');
  };
  const chosen = new Set(form.interests.map((i) => i.toLowerCase()));
  const offered = suggestions.filter((s) => !chosen.has(s.toLowerCase()));

  const uploadPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return setPhotoError('Choose a JPEG, PNG or WebP image.');
    if (file.size > PROFILE_LIMITS.photoBytes) return setPhotoError('Choose a photo of at most 5 MB.');
    setPhotoBusy(true);
    try {
      const body = new FormData();
      body.append('photo', file);
      const res = await apiSend<Profile>('POST', '/account/photo', body);
      setPhoto(res.avatarUrl);
      router.refresh(); // the header shows the new photo
    } catch (err) {
      setPhotoError(errorMessage(err));
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const removePhoto = async () => {
    setPhotoError(null);
    setPhotoBusy(true);
    try {
      await apiSend<Profile>('DELETE', '/account/photo');
      setPhoto(null);
      router.refresh();
    } catch (err) {
      setPhotoError(errorMessage(err));
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const pending = draft.trim() ? normalizeInterests([...form.interests, draft]) : form.interests;
    const update = { ...form, interests: pending };
    const found = profileErrors(update);
    setErrors(found);
    setSaved(false);
    setSaveError(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const res = await apiSend<Profile>('PATCH', '/account/profile', update);
      setForm({ name: res.name, headline: res.headline ?? '', bio: res.bio ?? '', interests: res.interests });
      setDraft('');
      setSaved(true);
      router.refresh();
    } catch (err) {
      setSaveError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const describedBy = (k: Field, hint?: string) => [hint, errors[k] ? `${uid}-${k}-error` : null].filter(Boolean).join(' ') || undefined;
  const count = (n: number, max: number) => (
    <span className={`text-body-sm ${n > max ? 'text-danger-600' : 'text-text-secondary'}`}>
      {n}/{max}
    </span>
  );

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-wrap items-center gap-5">
        <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-full bg-text font-display text-h2 text-bg">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a small square photo already sized by the API
            <img src={photo} alt={t('Your profile photo')} width={96} height={96} className="size-full object-cover" />
          ) : (
            <span role="img" aria-label={t('No photo yet: your initials are shown')}>{initialsOf(form.name || profile.name, email)}</span>
          )}
        </span>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              id={`${uid}-photo`}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              aria-label={t('Choose a profile photo')}
              tabIndex={-1}
              className="sr-only"
              onChange={(e) => void uploadPhoto(e.target.files?.[0])}
            />
            <button type="button" className={secondaryButton} disabled={photoBusy} onClick={() => fileInput.current?.click()}>
              {photoBusy ? t('Saving photo…') : photo ? t('Change photo') : t('Upload photo')}
            </button>
            {photo && (
              <button type="button" className={secondaryButton} disabled={photoBusy} onClick={() => void removePhoto()}>
                {t('Remove photo')}
              </button>
            )}
          </div>
          <p className="text-body-sm text-text-secondary">{t('JPEG, PNG or WebP, up to 5 MB. It is cropped square; location and camera details are removed.')}</p>
          {photoError && <ErrorText id={`${uid}-photo-error`}>{photoError}</ErrorText>}
        </div>
      </div>

      <form onSubmit={(e) => void save(e)} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-name`} className="text-label">
            {t('Name')}
          </label>
          <input
            id={`${uid}-name`}
            value={form.name}
            autoComplete="name"
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
            className={`${inputBase} ${errors.name ? 'border-danger-600' : 'border-border-strong'}`}
          />
          {errors.name && <ErrorText id={`${uid}-name-error`}>{errors.name}</ErrorText>}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor={`${uid}-headline`} className="text-label">
              {rich(t, 'Headline {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
            </label>
            {count(form.headline.trim().length, PROFILE_LIMITS.headline)}
          </div>
          <input
            id={`${uid}-headline`}
            value={form.headline}
            placeholder={t('For example: Data analyst learning machine learning')}
            onChange={(e) => set('headline', e.target.value)}
            aria-invalid={!!errors.headline}
            aria-describedby={describedBy('headline')}
            className={`${inputBase} ${errors.headline ? 'border-danger-600' : 'border-border-strong'}`}
          />
          {errors.headline && <ErrorText id={`${uid}-headline-error`}>{errors.headline}</ErrorText>}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor={`${uid}-bio`} className="text-label">
              {rich(t, 'Bio {span}', { span: <span className="font-normal text-text-secondary">{t('(optional)')}</span> })}
            </label>
            {count(form.bio.trim().length, PROFILE_LIMITS.bio)}
          </div>
          <textarea
            id={`${uid}-bio`}
            value={form.bio}
            rows={5}
            placeholder={t('A few lines about you: what you do and what you want to learn. If you teach, learners see this on your course pages.')}
            onChange={(e) => set('bio', e.target.value)}
            aria-invalid={!!errors.bio}
            aria-describedby={describedBy('bio')}
            className={`${inputBase} h-auto py-2 ${errors.bio ? 'border-danger-600' : 'border-border-strong'}`}
          />
          {errors.bio && <ErrorText id={`${uid}-bio-error`}>{errors.bio}</ErrorText>}
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-label">
            {rich(t, 'Interests {span}', { span: <span className="font-normal text-text-secondary">{t('(up to {interests})', { interests: PROFILE_LIMITS.interests })}</span> })}
          </legend>
          {form.interests.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label={t('Your interests')}>
              {form.interests.map((i) => (
                <li key={i} className="inline-flex h-8 items-center gap-1 rounded-full bg-primary-subtle pr-1 pl-3 text-body-sm text-primary">
                  {i}
                  <button
                    type="button"
                    onClick={() => set('interests', form.interests.filter((x) => x !== i))}
                    aria-label={t('Remove {i}', { i })}
                    className="grid size-6 place-items-center rounded-full hover:bg-primary/10"
                  >
                    <CloseIcon size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <label htmlFor={`${uid}-interest`} className="sr-only">
              {t('Add an interest')}
            </label>
            <input
              id={`${uid}-interest`}
              value={draft}
              list={`${uid}-suggestions`}
              placeholder={t('Type an interest, then press Enter')}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addInterest(draft);
                }
              }}
              aria-describedby={describedBy('interests')}
              className={`${inputBase} ${errors.interests ? 'border-danger-600' : 'border-border-strong'}`}
            />
            <button type="button" className={`${secondaryButton} h-11`} onClick={() => addInterest(draft)}>
              {t('Add')}
            </button>
            <datalist id={`${uid}-suggestions`}>
              {offered.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>
          {offered.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-body-sm text-text-secondary">{t('Suggestions:')}</span>
              {offered.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => addInterest(s)}
                  className="h-8 rounded-full border border-border-strong px-3 text-body-sm hover:border-primary hover:text-primary"
                >
                  + {s}
                </button>
              ))}
            </div>
          )}
          {errors.interests && <ErrorText id={`${uid}-interests-error`}>{errors.interests}</ErrorText>}
        </fieldset>

        {saveError && <ErrorText id={`${uid}-save-error`}>{saveError}</ErrorText>}
        {saved && <StatusNote tone="success">{t('Profile saved.')}</StatusNote>}
        <button type="submit" disabled={busy} className={`${primaryButton} w-fit disabled:cursor-wait disabled:opacity-60`}>
          {busy ? t('Saving…') : t('Save profile')}
        </button>
      </form>
    </div>
  );
}
