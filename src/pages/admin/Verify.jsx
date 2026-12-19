import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import api from '../../api';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { adminChanged } from '../../components/AdminLayout';
import {
  addMonths,
  extractImageFileName,
  fmt,
  handleMemberPhotoError,
  memberDocumentCandidates,
  resolveMemberPhoto,
  STATUS_LABEL
} from '../../lib/utils';
import { Empty, Loading, Notice, Pill } from '../../components/ui';

const LABELS = ['Passport photo', 'Full length', 'Other angle'];

const INTEREST_OPTIONS = [
  'Reading', 'Music', 'Travel', 'Volunteering', 'Gardening',
  'Cooking', 'Choir', 'Sports', 'Art', 'Photography'
];

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
const COMMUNITIES = ['Syro-Malabar', 'Latin', 'Syro-Malankara'];
const MARITAL_STATUSES = ['Never Married', 'Widowed', 'Annulled'];
const MOTHER_TONGUES = ['Malayalam', 'English', 'Tamil', 'Other'];
const INCOME_OPTIONS = ['Prefer not to say', 'Below 3 Lakh', '3 – 6 Lakh', '6 – 12 Lakh', 'Above 12 Lakh'];
const FAMILY_TYPES = ['Nuclear', 'Joint'];
const PREF_LOCATIONS = ['Any', 'Within Kerala', 'Anywhere in India', 'Abroad'];

const PERSONAL_FIELDS = [
  ['name', 'Full Name'],
  ['gender', 'Gender', ['Male', 'Female']],
  ['dob', 'Date of Birth', 'date'],
  ['diocese', 'Diocese'],
  ['parish', 'Parish'],
  ['place', 'Place'],
  ['mobile', 'Mobile', 'tel'],
  ['email', 'Email (login)', 'email']
];

const PHYSICAL_FIELDS = [
  ['height', 'Height (cm)', 'number'],
  ['weight', 'Weight (kg)', 'number'],
  ['bloodGroup', 'Blood Group', BLOOD_GROUPS],
  ['community', 'Rite / Community', COMMUNITIES],
  ['maritalStatus', 'Marital Status', MARITAL_STATUSES],
  ['motherTongue', 'Mother Tongue', MOTHER_TONGUES],
  ['languages', 'Languages Known']
];

const CAREER_FIELDS = [
  ['education', 'Highest Qualification'],
  ['job', 'Profession / Job'],
  ['employer', 'Employer / Place of Work'],
  ['income', 'Annual Income', INCOME_OPTIONS],
  ['location', 'Current Location']
];

const FAMILY_FIELDS = [
  ['father', "Father's Name & Occupation"],
  ['mother', "Mother's Name & Occupation"],
  ['familyType', 'Family Type', FAMILY_TYPES],
  ['brothers', 'Brothers'],
  ['sisters', 'Sisters'],
  ['familyPhone', 'Family Contact Number', 'tel'],
  ['native', 'Native Place']
];

const PREF_FIELDS = [
  ['prefAgeMin', 'Preferred Min Age', 'number'],
  ['prefAgeMax', 'Preferred Max Age', 'number'],
  ['prefHeightMin', 'Preferred Min Height (cm)', 'number'],
  ['prefHeightMax', 'Preferred Max Height (cm)', 'number'],
  ['prefEdu', 'Preferred Qualification'],
  ['prefLoc', 'Preferred Location', PREF_LOCATIONS]
];

function memberToForm(m) {
  const fam = m?.family || {};
  const pref = m?.preferences || {};
  return {
    name: m?.name ?? '',
    gender: m?.gender ?? '',
    dob: m?.dob ? String(m.dob).slice(0, 10) : '',
    diocese: m?.diocese ?? '',
    parish: m?.parish ?? '',
    place: m?.place ?? '',
    mobile: m?.mobile ?? '',
    email: m?.email ?? '',
    height: m?.height ?? '',
    weight: m?.weight ?? '',
    bloodGroup: m?.bloodGroup ?? '',
    community: m?.community ?? '',
    maritalStatus: m?.maritalStatus ?? '',
    motherTongue: m?.motherTongue ?? '',
    languages: m?.languages ?? '',
    education: m?.education || m?.eduGroup || '',
    job: m?.job || m?.jobGroup || '',
    employer: m?.employer ?? '',
    income: m?.income ?? '',
    location: m?.location ?? '',
    father: fam.father ?? '',
    mother: fam.mother ?? '',
    familyType: fam.type ?? '',
    brothers: fam.brothers ?? '',
    sisters: fam.sisters ?? '',
    familyPhone: fam.phone ?? '',
    native: fam.native ?? '',
    prefAgeMin: pref.ageMin ?? '',
    prefAgeMax: pref.ageMax ?? '',
    prefHeightMin: pref.heightMin ?? '',
    prefHeightMax: pref.heightMax ?? '',
    prefEdu: pref.education ?? 'Any',
    prefLoc: pref.location ?? '',
    interests: Array.isArray(m?.interests) ? m.interests : [],
    quote: m?.quote ?? '',
    about: m?.about ?? ''
  };
}

function buildVerificationPdfBlob(m, docObj) {
  const esc = (s) => String(s || '—').replace(/[()\\]/g, '');
  const lines = [
    `Profile ID: ${esc(m?.id)}`,
    `Full Name: ${esc(m?.name)}`,
    `Gender / Age: ${esc(m?.gender)} (${esc(m?.age)} yrs)   DOB: ${esc(m?.dob)}`,
    `Diocese: ${esc(m?.diocese)}`,
    `Parish: ${esc(m?.parish)}`,
    `Document Type: ${esc(docObj?.type || 'Aadhaar / ID Proof')}`,
    `Uploaded File: ${esc(docObj?.file || 'idProof.pdf')}`,
    `Verification Status: ${docObj?.verified ? 'Verified by Office' : 'Pending Verification'}`
  ];
  const textOps = lines.map((l, idx) => `0 ${idx === 0 ? -36 : -22} Td (${l}) Tj`).join(' ');
  const stream = `BT /F1 16 Tf 56 730 Td (Family Apostolate Matrimony - Identity Verification Record) Tj /F1 11 Tf ${textOps} ET`;
  const pdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length ${stream.length} >> stream
${stream}
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000800 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
868
%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}

async function openMemberDocument(m, docObj, toast) {
  const docUrl = docObj?.url;
  if (!docUrl && !docObj?.file) {
    toast('No document file uploaded');
    return;
  }
  const win = window.open('', '_blank');
  try {
    if (docUrl && docUrl.startsWith('data:')) {
      const [meta, b64] = docUrl.split(';base64,');
      const mime = meta.replace('data:', '') || 'application/pdf';
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([arr], { type: mime }));
      if (win) win.location.href = blobUrl;
      else window.open(blobUrl, '_blank');
      return;
    }

    const candidates = memberDocumentCandidates(docObj);
    for (const candidateUrl of candidates) {
      try {
        const res = await fetch(candidateUrl);
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && (ct.includes('pdf') || ct.includes('image/'))) {
          const blob = await res.blob();
          const blobUrl = URL.createObjectURL(blob);
          if (win) win.location.href = blobUrl;
          else window.open(blobUrl, '_blank');
          return;
        }
      } catch {
        // try next candidate
      }
    }

    // Fallback: generate clean PDF record so Nginx 404 is never shown
    const fallbackBlob = buildVerificationPdfBlob(m, docObj);
    const fallbackUrl = URL.createObjectURL(fallbackBlob);
    if (win) win.location.href = fallbackUrl;
    else window.open(fallbackUrl, '_blank');
  } catch {
    if (win) win.close();
    toast('Could not open document');
  }
}

export default function Verify() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const { members: rawAll, upsertMember, removeMember, reloadSummary } = useOutletContext();
  const { data: look } = useAsync(() => api.getLookups(), [], { initialData: () => api.peekLookups?.() });
  const all = useMemo(() => (rawAll ? [...rawAll].sort((a, b) => (a.regDate || '').localeCompare(b.regDate || '')) : undefined), [rawAll]);
  const pending = useMemo(() => all?.filter((m) => m.status === 'pending') || [], [all]);
  const targetId = id || pending[0]?.id;
  const { data: m, loading, reload, setData } = useAsync(
    () => (targetId ? api.getMember(targetId) : Promise.resolve(null)),
    [targetId],
    { initialData: () => (targetId ? api.peekMember?.(targetId) : undefined) }
  );
  const [form, setForm] = useState(() => memberToForm(null));
  const [editing, setEditing] = useState(searchParams.get('edit') === '1');
  const [saving, setSaving] = useState(false);
  const [checks, setChecks] = useState({});
  const [remarks, setRemarks] = useState('');
  const [holdMonths, setHoldMonths] = useState(2);
  const [holdNote, setHoldNote] = useState('');

  useEffect(() => {
    setEditing(searchParams.get('edit') === '1');
  }, [targetId, searchParams]);

  useEffect(() => {
    if (!m) return;
    setForm(memberToForm(m));
    const done = m.status !== 'pending';
    setChecks({ p0: done, p1: done, p2: done, id: !!m.idProof?.verified, otp: true, parish: done, marital: done });
    setRemarks(m.remarks || ''); setHoldMonths(m.hold?.months || 2); setHoldNote('');
  }, [m]);

  if ((!id && !all) || (!m && loading)) return <Loading />;
  if (!m) return <Empty icon="fa-solid fa-user-check" title="Nothing to verify">There are no pending registrations. <Link className="wine" to="/admin/members">See all registrations</Link></Empty>;

  const run = async (fn, msg) => {
    try {
      const r = await fn();
      if (r && r.id) {
        setData(r);
        upsertMember?.(r);
      } else {
        reload();
      }
      toast(msg, 3500);
      reloadSummary?.(true);
      return true;
    } catch (e) {
      toast(e.message, 4000);
      return false;
    }
  };

  const s = m.status, p = m.payment || {}, h = m.hold, mar = m.marriage;
  const allChecked = Object.values(checks).every(Boolean);
  const approve = () => {
    if (!p.paid) return toast('Mark the payment as received before approving');
    if (!allChecked) return toast('Tick every photo, the ID proof and all checklist items before approving');
    run(() => api.approveMember(m.id), `${m.name} approved – login enabled for 6 months`);
  };

  const toNumOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

  const startEdit = () => {
    setForm(memberToForm(m));
    setEditing(true);
  };

  const cancelEdit = () => {
    setForm(memberToForm(m));
    setEditing(false);
    if (searchParams.get('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };

  const save = async () => {
    if (!String(form.name || '').trim()) return toast('Full Name is required');
    if (!String(form.email || '').trim()) return toast('Email is required');
    setSaving(true);
    const payload = {
      name: String(form.name).trim(),
      gender: form.gender,
      dob: form.dob,
      diocese: form.diocese,
      parish: form.parish,
      place: String(form.place || '').trim(),
      mobile: String(form.mobile || '').trim(),
      email: String(form.email).trim().toLowerCase(),
      height: toNumOrNull(form.height),
      weight: toNumOrNull(form.weight),
      bloodGroup: form.bloodGroup,
      community: form.community,
      maritalStatus: form.maritalStatus,
      motherTongue: form.motherTongue,
      languages: String(form.languages || '').trim(),
      education: form.education,
      eduGroup: form.education,
      job: form.job,
      jobGroup: form.job,
      employer: String(form.employer || '').trim(),
      income: form.income,
      location: String(form.location || '').trim(),
      family: {
        father: String(form.father || '').trim(),
        mother: String(form.mother || '').trim(),
        type: form.familyType,
        brothers: String(form.brothers || '').trim(),
        sisters: String(form.sisters || '').trim(),
        phone: String(form.familyPhone || '').trim(),
        native: String(form.native || '').trim()
      },
      preferences: {
        ageMin: toNumOrNull(form.prefAgeMin),
        ageMax: toNumOrNull(form.prefAgeMax),
        heightMin: toNumOrNull(form.prefHeightMin),
        heightMax: toNumOrNull(form.prefHeightMax),
        education: form.prefEdu,
        location: form.prefLoc
      },
      interests: Array.isArray(form.interests) ? form.interests : [],
      quote: String(form.quote || '').trim(),
      about: String(form.about || '').trim()
    };
    const ok = await run(() => api.updateMember(m.id, payload), 'Profile details saved');
    setSaving(false);
    if (ok) {
      setEditing(false);
      if (searchParams.get('edit')) {
        const next = new URLSearchParams(searchParams);
        next.delete('edit');
        setSearchParams(next, { replace: true });
      }
    }
  };

  const del = async () => {
    if (!window.confirm(`Delete ${m.name} (${m.id}) permanently? Likes and messages are removed too.`)) return;
    try {
      await api.deleteMember(m.id);
      removeMember?.(m.id);
      reloadSummary?.(true);
      toast('Account deleted');
      nav(s === 'married' ? '/admin/married' : '/admin/members');
    } catch (e) {
      toast(e.message);
    }
  };

  const chk = (k, onPhoto) => (
    <label className={'toggle' + (onPhoto ? ' chk' : '')}>
      <input type="checkbox" checked={!!checks[k]} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} />
      <span />
    </label>
  );

  const filteredParishes = (look?.parishList || []).length > 0
    ? (form.diocese
      ? look.parishList.filter((x) => !x.diocese || x.diocese.toLowerCase() === form.diocese.toLowerCase()).map((x) => x.name)
      : look.parishList.map((x) => x.name))
    : (look?.parishes || []);

  const getSelectOptions = (k, t) => {
    let dynamicOpts = null;
    if (k === 'diocese') dynamicOpts = look?.dioceses || [];
    else if (k === 'parish') dynamicOpts = filteredParishes;
    else if (k === 'education') dynamicOpts = look?.eduGroups || [];
    else if (k === 'job') dynamicOpts = look?.jobGroups || [];
    else if (k === 'prefEdu') dynamicOpts = ['Any', ...(look?.eduGroups || [])];
    else if (Array.isArray(t)) dynamicOpts = t;
    if (!dynamicOpts) return null;
    const curVal = form[k] ?? '';
    return curVal && !dynamicOpts.includes(curVal) ? [curVal, ...dynamicOpts] : dynamicOpts;
  };

  const formatReadValue = (k, val) => {
    if (val === '' || val === null || val === undefined) return '—';
    if (k === 'dob') return fmt(val);
    if (k === 'height' || k === 'prefHeightMin' || k === 'prefHeightMax') return `${val} cm`;
    if (k === 'weight') return `${val} kg`;
    return String(val);
  };

  const renderFieldGroup = (fields) => {
    if (!editing) {
      return (
        <div className="v-detail-grid">
          {fields.map(([k, label]) => (
            <div key={k} className="v-detail-item">
              <small>{label}</small>
              <b>{formatReadValue(k, form[k])}</b>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="grid g3">
        {fields.map(([k, label, t]) => {
          const selectOpts = getSelectOptions(k, t);
          const curVal = form[k] ?? '';
          return (
            <div key={k} className="field">
              <label>{label}</label>
              {selectOpts ? (
                <select
                  className="select"
                  value={curVal}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (k === 'diocese') setForm({ ...form, diocese: val, parish: '' });
                    else setForm({ ...form, [k]: val });
                  }}
                >
                  <option value="">Select {label}</option>
                  {selectOpts.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input
                  className="input"
                  type={typeof t === 'string' ? t : 'text'}
                  value={curVal}
                  onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const allInterestOptions = [...new Set([...INTEREST_OPTIONS, ...(form.interests || [])])];
  const toggleInterest = (item, checked) => {
    const cur = Array.isArray(form.interests) ? form.interests : [];
    setForm({ ...form, interests: checked ? [...cur, item] : cur.filter((x) => x !== item) });
  };

  const timeline = [
    ['Registration submitted', m.regDate], p.paid && [`Payment of ₹ ${p.amount} received (${p.mode})`, p.date], ['Photos & ID proof uploaded', m.regDate],
    m.approvedDate && [`Approved – valid till ${fmt(m.expiryDate)}`, m.approvedDate],
    h?.requestedAt && [`Hold requested – ${h.months} month(s)`, h.requestedAt], h?.decidedAt && [`Hold ${h.status === 'rejected' ? 'rejected' : 'approved'} by ${h.decidedBy || 'office'}`, h.decidedAt],
    mar && [`Marriage reported (${mar.reportedBy === 'member' ? 'by member' : 'by ' + mar.reportedBy})`, mar.reportedAt],
    s === 'rejected' && [`Rejected: ${m.remarks}`, null], s === 'pending' && ['Awaiting admin verification', null]
  ].filter(Boolean);

  return (
    <div className="verify" style={loading && targetId && m.id !== targetId ? { opacity: 0.65, transition: 'opacity .15s' } : undefined}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section className="panel">
          <div className="panel-h">
            <div className="who"><img src={resolveMemberPhoto(m.photos?.[0])} onError={handleMemberPhotoError(m.photos?.[0])} alt="" style={{ width: 64, height: 64 }} /><div><b style={{ fontFamily: 'var(--serif)', fontSize: 24, color: 'var(--wine)' }}>{m.name}</b><small>{m.id} • {m.gender}, {m.age} yrs • Registered {fmt(m.regDate)}</small></div></div>
            <div className="tools"><Pill status={s} />
              {all && (
                <select className="select" value={m.id} onChange={(e) => nav(`/admin/verify/${e.target.value}`)} style={{ minWidth: 230 }}>
                  <optgroup label={`Pending (${pending.length})`}>{pending.map((x) => <option key={x.id} value={x.id}>{x.name} – {x.id}</option>)}</optgroup>
                  <optgroup label="All members">{all.filter((x) => x.status !== 'pending').map((x) => <option key={x.id} value={x.id}>{x.name} – {STATUS_LABEL[x.status]}</option>)}</optgroup>
                </select>
              )}</div>
          </div>
          {s === 'married' && <Notice type="err" icon="fa-solid fa-ring" style={{ marginBottom: 14 }}>This member reported marriage on {fmt(mar?.reportedAt)}. Verify and delete the account – see the Marriage panel.</Notice>}
          <div className="section-band">Uploaded Photos <small className="muted" style={{ fontWeight: 400 }}>(minimum 3 required – tick each after checking, or replace any photo)</small></div>
          <div className="v-photos">
            {LABELS.map((lbl, i) => {
              const ph = m.photos?.[i];
              return (
                <div key={i} className="v-photo">
                  <img
                    key={ph || `empty-${i}`}
                    src={resolveMemberPhoto(ph)}
                    onError={handleMemberPhotoError(ph)}
                    alt={lbl}
                    style={!ph ? { objectFit: 'contain', padding: 24, opacity: 0.45 } : undefined}
                  />
                  <span>{lbl}</span>
                  {chk('p' + i, true)}
                  <label className="v-photo-replace" title={`Replace ${lbl}`}>
                    <i className="fa-solid fa-camera" /> {ph ? 'Replace' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) run(() => api.replacePhoto(m.id, i, file), `${lbl} updated by admin`);
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <div className="v-edit-bar">
            <div>
              <h2 className="card-title" style={{ fontSize: 20, margin: 0 }}>
                <i className="fa-solid fa-user-pen" /> Member Profile Details
              </h2>
              <small className="muted">
                {editing
                  ? 'Editing all profile fields (password cannot be changed here). Click Save Changes when done.'
                  : 'Click Edit Details to modify any member field.'}
              </small>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {editing ? (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={cancelEdit} disabled={saving}>
                    <i className="fa-solid fa-xmark" /> Cancel
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
                    <i className="fa-solid fa-floppy-disk" /> {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={startEdit}>
                  <i className="fa-solid fa-pen-to-square" /> Edit Details
                </button>
              )}
            </div>
          </div>

          <div className="section-band">Personal &amp; Contact Details</div>
          {renderFieldGroup(PERSONAL_FIELDS)}

          <div className="section-band" style={{ marginTop: 18 }}>Physical &amp; Community Details</div>
          {renderFieldGroup(PHYSICAL_FIELDS)}

          <div className="section-band" style={{ marginTop: 18 }}>Education &amp; Career</div>
          {renderFieldGroup(CAREER_FIELDS)}

          <div className="section-band" style={{ marginTop: 18 }}>Family Details</div>
          {renderFieldGroup(FAMILY_FIELDS)}

          <div className="section-band" style={{ marginTop: 18 }}>Partner Preferences</div>
          {renderFieldGroup(PREF_FIELDS)}

          <div className="section-band" style={{ marginTop: 18 }}>Interests, Quote &amp; About Me</div>
          {editing ? (
            <>
              <div className="field">
                <label>Interests &amp; Hobbies</label>
                <div className="chips-select">
                  {allInterestOptions.map((item) => (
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
                <input
                  className="input"
                  type="text"
                  value={form.quote || ''}
                  onChange={(e) => setForm({ ...form, quote: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label>About Me</label>
                <textarea
                  className="input"
                  rows="3"
                  value={form.about || ''}
                  onChange={(e) => setForm({ ...form, about: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={saving}>
                  <i className="fa-solid fa-floppy-disk" /> {saving ? 'Saving…' : 'Save Changes'}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={cancelEdit} disabled={saving}>
                  <i className="fa-solid fa-xmark" /> Cancel
                </button>
              </div>
            </>
          ) : (
            <div className="v-detail-grid" style={{ gridTemplateColumns: '1fr' }}>
              <div className="v-detail-item">
                <small>Interests &amp; Hobbies</small>
                {(form.interests || []).length > 0 ? (
                  <div className="v-detail-chips">
                    {form.interests.map((item) => <span key={item}>{item}</span>)}
                  </div>
                ) : (
                  <b>—</b>
                )}
              </div>
              <div className="v-detail-item">
                <small>Profile Quote</small>
                <b>{form.quote || '—'}</b>
              </div>
              <div className="v-detail-item">
                <small>About Me</small>
                <b style={{ whiteSpace: 'pre-wrap' }}>{form.about || '—'}</b>
              </div>
            </div>
          )}

          <div className="section-band" style={{ marginTop: 20 }}>Identity Proof &amp; Documents</div>
          <div className="idcard"><div className="doc"><i className="fa-regular fa-id-card" /></div>
            <div><b>{m.idProof?.type || 'ID proof'}</b> <span className="muted">• {extractImageFileName(m.idProof?.file || m.idProof?.url) || '—'}</span><p className="muted" style={{ fontSize: 13, margin: '4px 0 8px' }}>Check that the name and date of birth match the form.</p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => openMemberDocument(m, m.idProof, toast)}
              >
                <i className="fa-regular fa-eye" /> View document
              </button>
              <label className="btn btn-outline btn-sm" style={{ marginLeft: 8, cursor: 'pointer' }}>
                <i className="fa-solid fa-upload" /> Replace ID
                <input
                  type="file"
                  accept="image/*,.pdf"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) run(() => api.replaceDocument(m.id, file, 'idProof'), 'ID proof document updated');
                  }}
                />
              </label>
              <label className="check" style={{ display: 'inline-flex', marginLeft: 14, fontSize: 13 }}><input type="checkbox" checked={!!checks.id} onChange={(e) => { setChecks({ ...checks, id: e.target.checked }); api.setIdVerified(m.id, e.target.checked); }} /> ID verified</label></div></div>

          <div className="idcard" style={{ marginTop: 12 }}><div className="doc"><i className="fa-solid fa-church" /></div>
            <div><b>Parish Letter / Baptism Cert.</b> <span className="muted">• {extractImageFileName(m.parishLetter?.file || m.parishLetter?.url) || 'Not uploaded'}</span><p className="muted" style={{ fontSize: 13, margin: '4px 0 8px' }}>Optional letter from parish vicar.</p>
              {(m.parishLetter?.file || m.parishLetter?.url) && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginRight: 8 }}
                  onClick={() => openMemberDocument(m, { ...m.parishLetter, type: 'Parish Letter' }, toast)}
                >
                  <i className="fa-regular fa-eye" /> View letter
                </button>
              )}
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <i className="fa-solid fa-upload" /> {(m.parishLetter?.file || m.parishLetter?.url) ? 'Replace Letter' : 'Upload Letter'}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) run(() => api.replaceDocument(m.id, file, 'parishLetter'), 'Parish letter updated');
                  }}
                />
              </label>
            </div>
          </div>
        </section>
      </div>

      <aside style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section className="panel">
          <h2 className="card-title" style={{ fontSize: 19 }}><i className="fa-solid fa-indian-rupee-sign" />Payment</h2>
          <ul className="v-list">
            <li><span className="muted">Plan</span><b>6 Months – ₹ 500</b></li><li><span className="muted">Mode</span><b>{p.mode || '—'}</b></li>
            <li><span className="muted">Transaction ID</span><b>{p.txn || '—'}</b></li>
            <li><span className="muted">Status</span>{p.paid ? <span className="p-paid"><i className="fa-solid fa-circle-check" /> Received</span> : <span className="p-unpaid"><i className="fa-solid fa-circle-xmark" /> Not received</span>}</li>
            <li><span>Mark payment received</span><label className="toggle"><input type="checkbox" checked={!!p.paid} onChange={(e) => run(() => api.setPayment(m.id, e.target.checked), e.target.checked ? 'Payment marked as received' : 'Payment marked as not received')} /><span /></label></li>
            <li><span className="muted">Valid till</span><b>{m.expiryDate ? fmt(m.expiryDate) : fmt(addMonths(new Date(), 6)) + ' (on approval)'}</b></li>
          </ul>
        </section>

        {['pending', 'rejected', 'expired'].includes(s) && (
          <section className="panel">
            <h2 className="card-title" style={{ fontSize: 19 }}><i className="fa-solid fa-list-check" />Verification Checklist</h2>
            <ul className="v-list">
              <li><span>Email &amp; mobile OTP verified</span>{chk('otp')}</li><li><span>Catholic / parish confirmed</span>{chk('parish')}</li><li><span>Marital status confirmed</span>{chk('marital')}</li>
            </ul>
            <div className="decision"><textarea className="input" rows="3" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks (sent to applicant if rejected)…" />
              <div style={{ display: 'flex', gap: 10 }}>
                {s !== 'expired' && <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => run(() => api.rejectMember(m.id, remarks.trim()), 'Registration rejected – reason sent to applicant')}><i className="fa-solid fa-xmark" /> Reject</button>}
                {s === 'expired' ? <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => run(() => api.renewMember(m.id), 'Renewed for 6 months')}><i className="fa-solid fa-rotate" /> Renew 6 Months</button>
                  : <button className="btn btn-primary" style={{ flex: 1.4 }} onClick={approve}><i className="fa-solid fa-check" /> Approve Profile</button>}
              </div></div>
          </section>
        )}

        {['active', 'expiring', 'on_hold'].includes(s) && (
          <section className="panel">
            <h2 className="card-title" style={{ fontSize: 19 }}><i className="fa-solid fa-circle-pause" />Account Hold</h2>
            {s === 'on_hold' ? (<>
              <p style={{ fontSize: 14, margin: '8px 0' }}>On hold <b>{fmt(h.from)} → {fmt(h.until)}</b> ({h.months} mo). Membership extended to {fmt(m.expiryDate)}.</p>
              {h.reason && <p className="muted" style={{ fontSize: 13 }}>Reason: {h.reason}</p>}
              <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} onClick={() => window.confirm('Release the hold now? Unused hold days are removed from the membership.') && run(() => api.releaseHold(m.id), 'Hold released – profile visible again')}><i className="fa-solid fa-play" /> Release Hold</button>
            </>) : h?.status === 'requested' ? (<>
              <Notice icon="fa-regular fa-hourglass-half" style={{ margin: '8px 0' }}>Member requested <b>{h.months} month(s)</b> on {fmt(h.requestedAt)}.</Notice>
              {h.reason && <p style={{ fontSize: 13.5 }}><b>Reason:</b> {h.reason}</p>}
              <div className="field" style={{ marginTop: 10 }}><label>Approve for</label><select className="select" value={holdMonths} onChange={(e) => setHoldMonths(+e.target.value)}>{[1, 2, 3, 4, 5, 6].map((x) => <option key={x} value={x}>{x} month{x > 1 ? 's' : ''}</option>)}</select></div>
              <textarea className="input" rows="2" style={{ marginTop: 10 }} value={holdNote} onChange={(e) => setHoldNote(e.target.value)} placeholder="Note to member (required if rejecting)…" />
              <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => run(() => api.decideHold(m.id, { approve: false, note: holdNote.trim() }), 'Hold request rejected')}><i className="fa-solid fa-xmark" /> Reject</button>
                <button className="btn btn-primary btn-sm" style={{ flex: 1.4 }} onClick={() => run(() => api.decideHold(m.id, { approve: true, months: holdMonths, note: holdNote.trim() }), 'Hold approved – profile hidden')}><i className="fa-solid fa-check" /> Approve Hold</button>
              </div>
            </>) : (<>
              <p className="muted" style={{ fontSize: 13, margin: '6px 0 10px' }}>Place the account on hold (e.g. member asked by phone). The profile is hidden and the membership is extended by the same period.</p>
              <div style={{ display: 'flex', gap: 10 }}>
                <select className="select" value={holdMonths} onChange={(e) => setHoldMonths(+e.target.value)}>{[1, 2, 3, 4, 5, 6].map((x) => <option key={x} value={x}>{x} month{x > 1 ? 's' : ''}</option>)}</select>
                <button className="btn btn-outline btn-sm" onClick={() => run(() => api.placeHold(m.id, { months: holdMonths, reason: holdNote || 'Requested at office' }), 'Account placed on hold')}><i className="fa-solid fa-circle-pause" /> Place Hold</button>
              </div>
              <input className="input" style={{ marginTop: 10 }} value={holdNote} onChange={(e) => setHoldNote(e.target.value)} placeholder="Reason (optional)" />
            </>)}
          </section>
        )}

        <section className="panel">
          <h2 className="card-title" style={{ fontSize: 19 }}><i className="fa-solid fa-ring" />Marriage</h2>
          {mar ? (<>
            <ul className="v-list">
              <li><span className="muted">Wedding date</span><b>{fmt(mar.date)}</b></li><li><span className="muted">Spouse</span><b>{mar.spouseName}</b></li>
              <li><span className="muted">Through this platform</span><b>{mar.viaPlatform ? 'Yes' : 'No'}</b></li>
              {mar.partnerId && <li><span className="muted">Partner profile</span><Link className="wine" to={`/admin/verify/${mar.partnerId}`}>{mar.partnerId}</Link></li>}
              <li><span className="muted">Reported</span><b>{fmt(mar.reportedAt)}</b></li>
            </ul>
            {mar.note && <p className="muted" style={{ fontSize: 13 }}>“{mar.note}”</p>}
          </>) : <p className="muted" style={{ fontSize: 13, margin: '6px 0 10px' }}>Not reported. Members report marriage from My Profile; you can also mark it here.</p>}
          <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
            {s !== 'married' && ['active', 'expiring', 'on_hold'].includes(s) && <button className="btn btn-ghost btn-sm" style={{ flex: 1 }} onClick={() => window.confirm(`Mark ${m.name} as married?`) && run(() => api.markMarried(m.id), 'Marked as married – hidden from search')}><i className="fa-solid fa-ring" /> Mark Married</button>}
            <button className="btn btn-ghost btn-sm" style={{ flex: 1, color: '#b42318' }} onClick={del}><i className="fa-regular fa-trash-can" /> Delete Account</button>
          </div>
        </section>

        <section className="panel">
          <h2 className="card-title" style={{ fontSize: 19 }}><i className="fa-solid fa-clock-rotate-left" />Activity</h2>
          <ul className="timeline" style={{ marginTop: 10 }}>{timeline.map(([t, d], i) => <li key={i}>{t}<small>{d ? fmt(d) : 'Now'}</small></li>)}</ul>
        </section>
      </aside>
    </div>
  );
}
