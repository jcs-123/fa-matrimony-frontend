import { useEffect, useMemo, useState } from 'react';
import api from '../api';
import { useAsync } from '../lib/useAsync';
import { useToast } from '../context/ToastContext';
import {
  BLOOD_GROUPS,
  COMMUNITIES,
  computeProfileEditDiff,
  FAMILY_TYPES,
  INCOME_OPTIONS,
  INTEREST_OPTIONS,
  MARITAL_STATUSES,
  memberToEditForm,
  MOTHER_TONGUES,
  normalizePhotosList,
  PHOTO_SLOT_LABELS,
  PREF_LOCATIONS
} from '../lib/profileEdits';
import { compressImageFile, extractImageFileName, handleMemberPhotoError, resolveMemberPhoto } from '../lib/utils';
import { Modal, Notice } from './ui';

const EDIT_TABS = [
  ['photos', 'fa-solid fa-camera', 'Photos'],
  ['basic', 'fa-solid fa-user', 'Basic & Contact'],
  ['edu', 'fa-solid fa-graduation-cap', 'Education & Career'],
  ['fam', 'fa-solid fa-people-roof', 'Family Details'],
  ['pref', 'fa-regular fa-heart', 'Preferences & About']
];

function buildSlots(photos) {
  const clean = normalizePhotosList(photos);
  return [0, 1, 2, 3].map((i) => clean[i] || '');
}

export default function EditProfileModal({ open, onClose, member, initialTab = 'basic', onSubmitted }) {
  const toast = useToast();
  const { data: look } = useAsync(() => api.getLookups(), [], { initialData: () => api.peekLookups?.() });
  const [tab, setTab] = useState(initialTab);
  const [form, setForm] = useState(() => memberToEditForm(member));
  const [photoSlots, setPhotoSlots] = useState(() => buildSlots(member?.photos));
  const [localPreviews, setLocalPreviews] = useState({});
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !member) return;
    setTab(EDIT_TABS.some(([k]) => k === initialTab) ? initialTab : 'basic');
    setForm(memberToEditForm(member));
    setPhotoSlots(buildSlots(member.photos));
    setLocalPreviews((prev) => {
      Object.values(prev).forEach((u) => u && URL.revokeObjectURL(u));
      return {};
    });
    setPreviewPhoto(null);
    setNote('');
    setUploadingSlot(null);
  }, [open, member, initialTab]);

  useEffect(() => () => {
    Object.values(localPreviews).forEach((u) => u && URL.revokeObjectURL(u));
  }, [localPreviews]);

  const cleanDraftPhotos = useMemo(() => photoSlots.map((p) => extractImageFileName(p)).filter(Boolean), [photoSlots]);
  const diff = useMemo(() => computeProfileEditDiff(member, form, cleanDraftPhotos), [member, form, cleanDraftPhotos]);

  const filteredParishes = useMemo(() => {
    const pList = look?.parishList || [];
    if (pList.length > 0) {
      return (form.diocese
        ? pList.filter((x) => !x.diocese || x.diocese.toLowerCase() === form.diocese.toLowerCase())
        : pList
      ).map((x) => x.name);
    }
    return look?.parishes || [];
  }, [look?.parishList, look?.parishes, form.diocese]);

  const withCurrent = (opts, cur) => {
    const list = Array.isArray(opts) ? opts : [];
    return cur && !list.includes(cur) ? [cur, ...list] : list;
  };

  const setField = (k) => (e) => {
    const val = e.target.value;
    if (k === 'diocese') setForm((prev) => ({ ...prev, diocese: val, parish: '' }));
    else setForm((prev) => ({ ...prev, [k]: val }));
  };

  const handlePhotoUpload = async (idx, file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/')) {
      toast('Please select an image file (JPG, PNG, WebP).');
      return;
    }
    setUploadingSlot(idx);
    let tempUrl = '';
    try {
      const comp = await compressImageFile(file, 1000, 0.78);
      tempUrl = URL.createObjectURL(comp);
      setLocalPreviews((prev) => {
        if (prev[idx]) URL.revokeObjectURL(prev[idx]);
        return { ...prev, [idx]: tempUrl };
      });
      const res = await api.uploadPhoto(comp);
      const fileName = extractImageFileName(res?.filename || res?.url || '');
      if (!fileName) throw new Error('Upload failed. Please try again.');
      setPhotoSlots((prev) => prev.map((v, i) => (i === idx ? fileName : v)));
      toast(`${PHOTO_SLOT_LABELS[idx]} uploaded – submit changes for admin approval`, 3200);
    } catch (err) {
      if (tempUrl) {
        URL.revokeObjectURL(tempUrl);
        setLocalPreviews((prev) => {
          const next = { ...prev };
          if (next[idx] === tempUrl) delete next[idx];
          return next;
        });
      }
      toast(err.message || 'Could not upload photo', 4000);
    } finally {
      setUploadingSlot(null);
    }
  };

  const removePhotoSlot = (idx) => {
    if (cleanDraftPhotos.length <= 1) {
      toast('At least one profile photo is required.');
      return;
    }
    setLocalPreviews((prev) => {
      if (prev[idx]) URL.revokeObjectURL(prev[idx]);
      const next = { ...prev };
      delete next[idx];
      return next;
    });
    setPhotoSlots((prev) => prev.map((v, i) => (i === idx ? '' : v)));
  };

  const toggleInterest = (item, checked) => {
    const cur = Array.isArray(form.interests) ? form.interests : [];
    setForm((prev) => ({
      ...prev,
      interests: checked ? [...new Set([...cur, item])] : cur.filter((x) => x !== item)
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (uploadingSlot !== null) {
      toast('Please wait for the photo upload to finish.');
      return;
    }
    if (!String(form.name || '').trim()) return toast('Full Name is required');
    if (!String(form.email || '').trim() || !/^\S+@\S+\.\S+$/.test(form.email.trim())) return toast('Valid email address is required');
    if (!diff.hasChanges) return toast('No changes detected. Update a detail or photo before submitting.');

    setBusy(true);
    try {
      await api.submitProfileEdit(member, { ...diff, note });
      toast('Changes submitted! They will appear on your profile once approved by Admin.', 5000);
      onSubmitted?.();
      onClose?.();
    } catch (err) {
      toast(err.message || 'Could not submit profile changes', 4000);
    } finally {
      setBusy(false);
    }
  };

  const allInterests = [...new Set([...INTEREST_OPTIONS, ...(form.interests || [])])];

  const renderInput = (k, label, type = 'text', placeholder = '') => (
    <div className="field" key={k}>
      <label>{label}</label>
      <input className="input" type={type} value={form[k] ?? ''} onChange={setField(k)} placeholder={placeholder} />
    </div>
  );

  const renderSelect = (k, label, opts) => {
    const finalOpts = withCurrent(opts, form[k]);
    return (
      <div className="field" key={k}>
        <label>{label}</label>
        <select className="select" value={form[k] ?? ''} onChange={setField(k)}>
          <option value="">Select {label}</option>
          {finalOpts.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>
    );
  };

  return (
    <Modal open={open} onClose={onClose} width={860}>
      <form className="edit-modal" onSubmit={submit}>
        <div className="edit-modal-head">
          <div>
            <h3><i className="fa-solid fa-user-pen" /> Edit Profile &amp; Photos</h3>
            <p className="muted" style={{ fontSize: 13, margin: '2px 0 0' }}>
              Update your profile details or upload new photos. Changes take effect after Admin approval.
            </p>
          </div>
          <button type="button" className="notif-m-close" onClick={onClose} aria-label="Close">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <Notice icon="fa-solid fa-shield-heart" style={{ margin: '10px 0 12px', fontSize: 13 }}>
          For member safety, every detail &amp; photo update is reviewed by the Family Apostolate office in <b>Edit History</b> before updating your live profile.
        </Notice>

        <div className="tabs edit-modal-tabs">
          {EDIT_TABS.map(([id, ic, label]) => (
            <button
              key={id}
              type="button"
              className={'tab' + (tab === id ? ' active' : '')}
              onClick={() => setTab(id)}
            >
              <i className={ic} /> {label}
            </button>
          ))}
        </div>

        <div className="edit-modal-body">
          {tab === 'photos' && (
            <div>
              <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
                Upload or replace any photo below. Your current live photos remain visible until Admin approves the update.
              </p>
              <div className="edit-photo-grid">
                {PHOTO_SLOT_LABELS.map((lbl, idx) => {
                  const file = photoSlots[idx];
                  const previewSrc = localPreviews[idx] || (file ? resolveMemberPhoto(file) : '/img/logo.png');
                  const orig = normalizePhotosList(member?.photos)[idx] || '';
                  const isUpdated = file !== orig;
                  const isBusy = uploadingSlot === idx;
                  const hasPhoto = Boolean(localPreviews[idx] || file);
                  return (
                    <div key={idx} className={'edit-photo-card' + (isUpdated ? ' changed' : '')}>
                      <div
                        className="edit-photo-thumb"
                        style={hasPhoto ? { cursor: 'zoom-in' } : undefined}
                        onClick={() => hasPhoto && setPreviewPhoto({ src: previewSrc, label: lbl, file })}
                        title={hasPhoto ? 'Click to view larger photo' : undefined}
                      >
                        <img
                          key={`${idx}-${localPreviews[idx] || file || 'empty'}`}
                          src={previewSrc}
                          onError={localPreviews[idx] ? undefined : handleMemberPhotoError(file)}
                          alt={lbl}
                          style={!hasPhoto ? { objectFit: 'contain', padding: 24, opacity: 0.45 } : undefined}
                        />
                        {isUpdated && (
                          <span className="edit-photo-badge">{file ? 'Updated' : 'Removed'}</span>
                        )}
                        {hasPhoto && (
                          <span className="edit-photo-view-hint"><i className="fa-solid fa-magnifying-glass-plus" /> View</span>
                        )}
                      </div>
                      <div className="edit-photo-meta">
                        <b>{lbl}</b>
                        <div className="edit-photo-acts">
                          <label className="btn btn-outline btn-sm" style={{ cursor: isBusy ? 'wait' : 'pointer', flex: 1, justifyContent: 'center' }}>
                            <i className={isBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-camera'} />
                            {isBusy ? 'Uploading…' : file ? 'Change' : 'Upload'}
                            <input
                              type="file"
                              accept="image/*"
                              hidden
                              disabled={isBusy}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (f) handlePhotoUpload(idx, f);
                              }}
                            />
                          </label>
                          {hasPhoto && (
                            <button
                              type="button"
                              className="ibtn"
                              title="View photo"
                              onClick={() => setPreviewPhoto({ src: previewSrc, label: lbl, file })}
                            >
                              <i className="fa-regular fa-eye" />
                            </button>
                          )}
                          {file && (idx === 3 || cleanDraftPhotos.length > 3) && (
                            <button
                              type="button"
                              className="ibtn del"
                              title="Remove photo"
                              onClick={() => removePhotoSlot(idx)}
                            >
                              <i className="fa-regular fa-trash-can" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'basic' && (
            <div className="grid g3">
              {renderInput('name', 'Full Name *')}
              {renderSelect('gender', 'Gender', ['Male', 'Female'])}
              {renderInput('dob', 'Date of Birth', 'date')}
              {renderSelect('diocese', 'Diocese', look?.dioceses || [])}
              {renderSelect('parish', 'Parish', filteredParishes)}
              {renderInput('place', 'Place / Native Town')}
              {renderInput('mobile', 'Mobile Number', 'tel')}
              {renderInput('email', 'Email Address *', 'email')}
              {renderInput('location', 'Current Location', 'text', 'City, State / Country')}
              {renderInput('height', 'Height (cm)', 'number')}
              {renderInput('weight', 'Weight (kg)', 'number')}
              {renderSelect('bloodGroup', 'Blood Group', BLOOD_GROUPS)}
              {renderSelect('community', 'Rite / Community', COMMUNITIES)}
              {renderSelect('maritalStatus', 'Marital Status', MARITAL_STATUSES)}
              {renderSelect('motherTongue', 'Mother Tongue', MOTHER_TONGUES)}
              {renderInput('languages', 'Languages Known', 'text', 'e.g. Malayalam, English')}
            </div>
          )}

          {tab === 'edu' && (
            <div className="grid g2">
              {renderSelect('education', 'Highest Qualification', look?.eduGroups || [])}
              {renderSelect('job', 'Profession / Job', look?.jobGroups || [])}
              {renderInput('employer', 'Employer / Place of Work', 'text', 'Company / Hospital / Institution')}
              {renderSelect('income', 'Annual Income', INCOME_OPTIONS)}
            </div>
          )}

          {tab === 'fam' && (
            <div className="grid g2">
              {renderInput('father', "Father's Name & Occupation")}
              {renderInput('mother', "Mother's Name & Occupation")}
              {renderSelect('familyType', 'Family Type', FAMILY_TYPES)}
              {renderInput('brothers', 'Brothers (Married / Unmarried)')}
              {renderInput('sisters', 'Sisters (Married / Unmarried)')}
              {renderInput('familyPhone', 'Family Contact Number', 'tel')}
              {renderInput('native', 'Native Place')}
            </div>
          )}

          {tab === 'pref' && (
            <>
              <div className="grid g3">
                {renderInput('prefAgeMin', 'Preferred Min Age', 'number')}
                {renderInput('prefAgeMax', 'Preferred Max Age', 'number')}
                {renderInput('prefHeightMin', 'Preferred Min Height (cm)', 'number')}
                {renderInput('prefHeightMax', 'Preferred Max Height (cm)', 'number')}
                {renderSelect('prefEdu', 'Preferred Qualification', ['Any', ...(look?.eduGroups || [])])}
                {renderSelect('prefLoc', 'Preferred Location', PREF_LOCATIONS)}
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label>Interests &amp; Hobbies</label>
                <div className="chips-select">
                  {allInterests.map((item) => (
                    <label key={item}>
                      <input
                        type="checkbox"
                        checked={(form.interests || []).includes(item)}
                        onChange={(e) => toggleInterest(item, e.target.checked)}
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label>Profile Quote</label>
                <input className="input" type="text" value={form.quote ?? ''} onChange={setField('quote')} placeholder="A short line about your faith or values" />
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label>About Me</label>
                <textarea className="input" rows="3" value={form.about ?? ''} onChange={setField('about')} placeholder="Tell prospective matches about yourself and your family…" />
              </div>
            </>
          )}
        </div>

        <div className="edit-modal-foot">
          <div className="field" style={{ flex: 1, minWidth: 220 }}>
            <input
              className="input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note for Admin (e.g. Updated job & new passport photo)"
            />
          </div>
          <div className="edit-diff-summary">
            {diff.hasChanges ? (
              <span className="pill s-pending">
                {diff.changes.length > 0 && `${diff.changes.length} detail${diff.changes.length > 1 ? 's' : ''}`}
                {diff.changes.length > 0 && diff.photosChanged ? ' + ' : ''}
                {diff.photosChanged ? 'Photos updated' : ''}
              </span>
            ) : (
              <span className="muted" style={{ fontSize: 12.5 }}>No changes yet</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy || !diff.hasChanges || uploadingSlot !== null}>
              <i className="fa-solid fa-paper-plane" /> {busy ? 'Submitting…' : 'Submit for Approval'}
            </button>
          </div>
        </div>
      </form>
      <Modal open={!!previewPhoto} onClose={() => setPreviewPhoto(null)} width={520}>
        {previewPhoto && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>{previewPhoto.label}</h3>
              <button type="button" className="notif-m-close" onClick={() => setPreviewPhoto(null)} aria-label="Close">
                <i className="fa-solid fa-xmark" />
              </button>
            </div>
            <img
              src={previewPhoto.src}
              onError={previewPhoto.file ? handleMemberPhotoError(previewPhoto.file) : undefined}
              alt={previewPhoto.label}
              style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 12, objectFit: 'contain', background: '#f9ecea' }}
            />
          </div>
        )}
      </Modal>
    </Modal>
  );
}
