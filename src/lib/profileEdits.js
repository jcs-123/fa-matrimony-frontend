import { extractImageFileName } from './utils';

export const PROFILE_EDIT_SUBJECT = 'Profile Edit Request';
export const EDIT_MARKER_START = '[FA_EDIT_JSON]';
export const EDIT_MARKER_END = '[/FA_EDIT_JSON]';

const MEMBER_EDITS_KEY = 'fa_member_edit_requests_v1';
const ADMIN_DECISIONS_KEY = 'fa_admin_edit_decisions_v1';

export const PHOTO_SLOT_LABELS = [
  'Passport Photo',
  'Full-Length Photo',
  'Other Angle Photo',
  'Additional Photo'
];

export const INTEREST_OPTIONS = [
  'Reading', 'Music', 'Travel', 'Volunteering', 'Gardening',
  'Cooking', 'Choir', 'Sports', 'Art', 'Photography'
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
export const COMMUNITIES = ['Syro-Malabar', 'Latin', 'Syro-Malankara'];
export const MARITAL_STATUSES = ['Never Married', 'Widowed', 'Annulled'];
export const MOTHER_TONGUES = ['Malayalam', 'English', 'Tamil', 'Other'];
export const INCOME_OPTIONS = ['Prefer not to say', 'Below 3 Lakh', '3 – 6 Lakh', '6 – 12 Lakh', 'Above 12 Lakh'];
export const FAMILY_TYPES = ['Nuclear', 'Joint'];
export const PREF_LOCATIONS = ['Any', 'Within Kerala', 'Anywhere in India', 'Abroad'];

export const FIELD_META = [
  // Basic & Contact
  { key: 'name', label: 'Full Name', section: 'Basic & Contact', path: 'name' },
  { key: 'gender', label: 'Gender', section: 'Basic & Contact', path: 'gender' },
  { key: 'dob', label: 'Date of Birth', section: 'Basic & Contact', path: 'dob', type: 'date' },
  { key: 'diocese', label: 'Diocese', section: 'Basic & Contact', path: 'diocese' },
  { key: 'parish', label: 'Parish', section: 'Basic & Contact', path: 'parish' },
  { key: 'place', label: 'Place', section: 'Basic & Contact', path: 'place' },
  { key: 'mobile', label: 'Mobile Number', section: 'Basic & Contact', path: 'mobile' },
  { key: 'email', label: 'Email Address', section: 'Basic & Contact', path: 'email' },
  { key: 'location', label: 'Current Location', section: 'Basic & Contact', path: 'location' },
  { key: 'height', label: 'Height (cm)', section: 'Physical & Community', path: 'height', type: 'number' },
  { key: 'weight', label: 'Weight (kg)', section: 'Physical & Community', path: 'weight', type: 'number' },
  { key: 'bloodGroup', label: 'Blood Group', section: 'Physical & Community', path: 'bloodGroup' },
  { key: 'community', label: 'Rite / Community', section: 'Physical & Community', path: 'community' },
  { key: 'maritalStatus', label: 'Marital Status', section: 'Physical & Community', path: 'maritalStatus' },
  { key: 'motherTongue', label: 'Mother Tongue', section: 'Physical & Community', path: 'motherTongue' },
  { key: 'languages', label: 'Languages Known', section: 'Physical & Community', path: 'languages' },
  // Education & Career
  { key: 'education', label: 'Qualification', section: 'Education & Career', path: 'education' },
  { key: 'job', label: 'Profession / Job', section: 'Education & Career', path: 'job' },
  { key: 'employer', label: 'Employer / Work Place', section: 'Education & Career', path: 'employer' },
  { key: 'income', label: 'Annual Income', section: 'Education & Career', path: 'income' },
  // Family
  { key: 'father', label: "Father's Details", section: 'Family Details', path: 'family.father' },
  { key: 'mother', label: "Mother's Details", section: 'Family Details', path: 'family.mother' },
  { key: 'familyType', label: 'Family Type', section: 'Family Details', path: 'family.type' },
  { key: 'brothers', label: 'Brothers', section: 'Family Details', path: 'family.brothers' },
  { key: 'sisters', label: 'Sisters', section: 'Family Details', path: 'family.sisters' },
  { key: 'familyPhone', label: 'Family Contact', section: 'Family Details', path: 'family.phone' },
  { key: 'native', label: 'Native Place', section: 'Family Details', path: 'family.native' },
  // Preferences & About
  { key: 'prefAgeMin', label: 'Preferred Min Age', section: 'Preferences', path: 'preferences.ageMin', type: 'number' },
  { key: 'prefAgeMax', label: 'Preferred Max Age', section: 'Preferences', path: 'preferences.ageMax', type: 'number' },
  { key: 'prefHeightMin', label: 'Preferred Min Height', section: 'Preferences', path: 'preferences.heightMin', type: 'number' },
  { key: 'prefHeightMax', label: 'Preferred Max Height', section: 'Preferences', path: 'preferences.heightMax', type: 'number' },
  { key: 'prefEdu', label: 'Preferred Qualification', section: 'Preferences', path: 'preferences.education' },
  { key: 'prefLoc', label: 'Preferred Location', section: 'Preferences', path: 'preferences.location' },
  { key: 'interests', label: 'Interests & Hobbies', section: 'About & Interests', path: 'interests', type: 'array' },
  { key: 'quote', label: 'Profile Quote', section: 'About & Interests', path: 'quote' },
  { key: 'about', label: 'About Me', section: 'About & Interests', path: 'about' }
];

const cleanStr = (v) => (v === null || v === undefined ? '' : String(v).trim());
const toNumOrNull = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function memberToEditForm(m) {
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
    location: m?.location ?? '',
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
    interests: Array.isArray(m?.interests) ? [...m.interests] : [],
    quote: m?.quote ?? '',
    about: m?.about ?? ''
  };
}

export function normalizePhotosList(photos) {
  return (Array.isArray(photos) ? photos : [])
    .map((p) => extractImageFileName(p))
    .filter(Boolean);
}

function normalizeVal(val, type) {
  if (type === 'number') return toNumOrNull(val);
  if (type === 'array') return Array.isArray(val) ? val.map((x) => cleanStr(x)).filter(Boolean) : [];
  if (type === 'date') return val ? String(val).slice(0, 10) : '';
  return cleanStr(val);
}

function valuesEqual(a, b, type) {
  if (type === 'array') {
    const aa = [...normalizeVal(a, 'array')].sort();
    const bb = [...normalizeVal(b, 'array')].sort();
    if (aa.length !== bb.length) return false;
    return aa.every((v, i) => v === bb[i]);
  }
  return normalizeVal(a, type) === normalizeVal(b, type);
}

export function getMemberPathValue(m, path) {
  if (!m || !path) return undefined;
  const parts = path.split('.');
  let cur = m;
  for (const part of parts) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function computeProfileEditDiff(currentMember, nextForm, nextPhotoSlots) {
  const baseForm = memberToEditForm(currentMember);
  const changes = [];
  const afterFields = {};

  for (const meta of FIELD_META) {
    const beforeVal = normalizeVal(baseForm[meta.key], meta.type);
    const afterVal = normalizeVal(nextForm[meta.key], meta.type);
    if (!valuesEqual(beforeVal, afterVal, meta.type)) {
      const normalizedAfter = meta.key === 'email' ? cleanStr(afterVal).toLowerCase() : afterVal;
      changes.push({
        key: meta.key,
        path: meta.path,
        label: meta.label,
        section: meta.section,
        type: meta.type || 'text',
        before: beforeVal,
        after: normalizedAfter
      });
      afterFields[meta.key] = normalizedAfter;
    }
  }

  const photosBefore = normalizePhotosList(currentMember?.photos);
  const photosAfter = normalizePhotosList(nextPhotoSlots);
  const photosChanged =
    photosBefore.length !== photosAfter.length ||
    photosBefore.some((p, idx) => p !== photosAfter[idx]);

  const patchPayload = buildPatchFromChanges(currentMember, changes, photosChanged ? photosAfter : null);

  return {
    changes,
    afterFields,
    photosBefore,
    photosAfter,
    photosChanged,
    patchPayload,
    hasChanges: changes.length > 0 || photosChanged
  };
}

export function buildPatchFromChanges(currentMember, changes = [], nextPhotos = null) {
  const payload = {};
  const fam = { ...(currentMember?.family || {}) };
  const pref = { ...(currentMember?.preferences || {}) };
  let famDirty = false;
  let prefDirty = false;

  for (const ch of changes) {
    const path = ch.path || FIELD_META.find((f) => f.key === ch.key)?.path || ch.key;
    if (path.startsWith('family.')) {
      const subKey = path.slice('family.'.length);
      fam[subKey] = ch.after;
      famDirty = true;
    } else if (path.startsWith('preferences.')) {
      const subKey = path.slice('preferences.'.length);
      pref[subKey] = ch.after;
      prefDirty = true;
    } else if (path === 'education') {
      payload.education = ch.after;
      payload.eduGroup = ch.after;
    } else if (path === 'job') {
      payload.job = ch.after;
      payload.jobGroup = ch.after;
    } else {
      payload[path] = ch.after;
    }
  }

  if (famDirty) payload.family = fam;
  if (prefDirty) payload.preferences = pref;
  if (Array.isArray(nextPhotos)) {
    payload.photos = normalizePhotosList(nextPhotos);
  }
  return payload;
}

export function buildPatchFromEditRecord(record, currentMember) {
  const changes = Array.isArray(record?.changes) ? record.changes : [];
  const nextPhotos = record?.photosChanged ? record.photosAfter : null;
  return buildPatchFromChanges(currentMember, changes, nextPhotos);
}

export function formatDiffValue(val) {
  if (Array.isArray(val)) return val.length ? val.join(', ') : '—';
  if (val === null || val === undefined || val === '') return '—';
  return String(val);
}

export function isProfileEditEnquiry(e) {
  if (!e) return false;
  if (e.type === 'profile_edit') return true;
  if (e.subject === PROFILE_EDIT_SUBJECT) return true;
  return typeof e.message === 'string' && e.message.includes(EDIT_MARKER_START);
}

export function encodeEditEnquiryMessage(payload) {
  const summaryLines = [];
  if (payload.changes?.length) {
    summaryLines.push(`Details updated (${payload.changes.length}): ${payload.changes.map((c) => c.label).join(', ')}`);
  }
  if (payload.photosChanged) {
    summaryLines.push(`Photos updated (${payload.photosAfter?.length || 0} photos)`);
  }
  if (payload.note) {
    summaryLines.push(`Note: ${payload.note}`);
  }
  return `${summaryLines.join(' | ')}\n${EDIT_MARKER_START}${JSON.stringify(payload)}${EDIT_MARKER_END}`;
}

export function encodeEditEnquiryDecision(rawMessage, decisionInfo) {
  const parsed = decodeEditEnquiryMessage(rawMessage);
  if (!parsed) return null;
  return encodeEditEnquiryMessage({
    ...parsed,
    decision: decisionInfo.status,
    adminNote: decisionInfo.note || '',
    decidedBy: decisionInfo.decidedBy || '',
    decidedAt: decisionInfo.decidedAt || new Date().toISOString()
  });
}

export function decodeEditEnquiryMessage(msg) {
  if (typeof msg !== 'string') return null;
  const s = msg.indexOf(EDIT_MARKER_START);
  const e = msg.indexOf(EDIT_MARKER_END);
  if (s === -1 || e === -1 || e <= s) return null;
  try {
    return JSON.parse(msg.slice(s + EDIT_MARKER_START.length, e));
  } catch {
    return null;
  }
}

/* ---------- Client-side persistence mirrors ---------- */

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

export function recordAdminEditDecision(editId, decision, note = '', decidedBy = 'Admin') {
  if (!editId) return;
  const map = readStore(ADMIN_DECISIONS_KEY, {});
  map[editId] = {
    status: decision,
    note,
    decidedBy,
    decidedAt: new Date().toISOString()
  };
  writeStore(ADMIN_DECISIONS_KEY, map);
}

export function getAdminEditDecision(editId) {
  if (!editId) return null;
  const map = readStore(ADMIN_DECISIONS_KEY, {});
  return map[editId] || null;
}

export function saveMemberEditMirror(memberId, editItem) {
  if (!memberId || !editItem) return;
  const all = readStore(MEMBER_EDITS_KEY, {});
  const list = Array.isArray(all[memberId]) ? all[memberId] : [];
  const next = [editItem, ...list.filter((x) => x.id !== editItem.id)].slice(0, 20);
  all[memberId] = next;
  writeStore(MEMBER_EDITS_KEY, all);
}

function fieldMatchesValue(ch, actualVal) {
  if (ch.key === 'email') {
    return cleanStr(actualVal).toLowerCase() === cleanStr(ch.after).toLowerCase();
  }
  return valuesEqual(actualVal, ch.after, ch.type);
}

function fieldMatchesMember(ch, member) {
  if (!ch || !member) return false;
  const path = ch.path || FIELD_META.find((f) => f.key === ch.key)?.path || ch.key;
  if (path === 'education') {
    return fieldMatchesValue(ch, member.education) || fieldMatchesValue(ch, member.eduGroup);
  }
  if (path === 'job') {
    return fieldMatchesValue(ch, member.job) || fieldMatchesValue(ch, member.jobGroup);
  }
  return fieldMatchesValue(ch, getMemberPathValue(member, path));
}

function photosMatchList(photosA, photosB) {
  const a = normalizePhotosList(photosA);
  const b = normalizePhotosList(photosB);
  if (a.length !== b.length) return false;
  return a.every((p, idx) => p === b[idx]);
}

export function matchesLiveMember(record, member) {
  if (!record || !member) return false;
  const changes = Array.isArray(record.changes) ? record.changes : [];
  const detailsMatch = changes.every((ch) => fieldMatchesMember(ch, member));
  if (!detailsMatch) return false;
  if (record.photosChanged) {
    return photosMatchList(member.photos, record.photosAfter);
  }
  return true;
}

function matchesLiveMemberOrChain(record, member, laterRecordsForMember = []) {
  if (!record || !member) return false;
  const changes = Array.isArray(record.changes) ? record.changes : [];
  for (const ch of changes) {
    let laterChange = null;
    for (const later of laterRecordsForMember) {
      const match = (later.changes || []).find((c) => c.key === ch.key || (c.path && c.path === ch.path));
      if (match) {
        laterChange = match;
        break;
      }
    }
    const ok = laterChange
      ? fieldMatchesValue(ch, laterChange.before)
      : fieldMatchesMember(ch, member);
    if (!ok) return false;
  }
  if (record.photosChanged) {
    const laterPhotoEdit = laterRecordsForMember.find((later) => later.photosChanged);
    return laterPhotoEdit
      ? photosMatchList(laterPhotoEdit.photosBefore, record.photosAfter)
      : photosMatchList(member.photos, record.photosAfter);
  }
  return true;
}

export function getMemberEditMirror(member) {
  if (!member?.id) return [];
  const all = readStore(MEMBER_EDITS_KEY, {});
  const list = Array.isArray(all[member.id]) ? all[member.id] : [];
  let changed = false;
  const updated = list.map((item) => {
    const adminDecision = getAdminEditDecision(item.id);
    if (adminDecision && item.status !== adminDecision.status) {
      changed = true;
      return { ...item, ...adminDecision };
    }
    if (item.status === 'pending' && matchesLiveMember(item, member)) {
      changed = true;
      return { ...item, status: 'approved', decidedAt: item.decidedAt || new Date().toISOString() };
    }
    return item;
  });
  if (changed) {
    all[member.id] = updated;
    writeStore(MEMBER_EDITS_KEY, all);
  }
  return updated;
}

export function normalizeEnquiryToEditItem(enq, membersById = null, laterRecordsForMember = []) {
  const parsed = decodeEditEnquiryMessage(enq?.message) || {};
  const memberId = enq?.memberId || parsed.memberId || '';
  const member = membersById && memberId ? membersById.get(memberId) : null;
  const cachedDecision = getAdminEditDecision(enq?.id);

  const explicitDecision =
    enq?.decision === 'approved' || enq?.decision === 'rejected'
      ? enq.decision
      : enq?.status === 'approved' || enq?.status === 'rejected'
        ? enq.status
        : parsed?.decision === 'approved' || parsed?.decision === 'rejected'
          ? parsed.decision
          : '';

  let status = 'pending';
  if (explicitDecision) {
    status = explicitDecision;
  } else if (enq?.status === 'closed') {
    if (cachedDecision?.status) status = cachedDecision.status;
    else if (member && matchesLiveMemberOrChain(parsed, member, laterRecordsForMember)) status = 'approved';
    else status = 'closed';
  } else if (cachedDecision?.status) {
    status = cachedDecision.status;
  }

  return {
    id: enq.id,
    memberId,
    memberName: enq.name || parsed.memberName || member?.name || 'Member',
    memberEmail: enq.email || member?.email || '',
    memberMobile: enq.phone || member?.mobile || '',
    memberDiocese: parsed.memberDiocese || member?.diocese || '',
    memberGender: parsed.memberGender || member?.gender || '',
    memberAge: parsed.memberAge || member?.age || '',
    currentAvatar: member?.photos?.[0] || parsed.photosBefore?.[0] || '',
    changes: Array.isArray(parsed.changes) ? parsed.changes : [],
    photosBefore: Array.isArray(parsed.photosBefore) ? parsed.photosBefore : [],
    photosAfter: Array.isArray(parsed.photosAfter) ? parsed.photosAfter : [],
    photosChanged: Boolean(parsed.photosChanged),
    note: parsed.note || '',
    submittedAt: parsed.submittedAt || enq.at,
    status,
    adminNote: enq.adminNote || enq.note || parsed.adminNote || cachedDecision?.note || '',
    decidedBy: enq.decidedBy || parsed.decidedBy || cachedDecision?.decidedBy || '',
    decidedAt: enq.decidedAt || parsed.decidedAt || cachedDecision?.decidedAt || '',
    raw: enq
  };
}

export function normalizeEditEnquiriesList(enquiries, membersById = null) {
  const entries = (Array.isArray(enquiries) ? enquiries : []).map((enq) => {
    const parsed = decodeEditEnquiryMessage(enq?.message) || {};
    const memberId = enq?.memberId || parsed.memberId || '';
    const submittedAt = parsed.submittedAt || enq?.at || '';
    return { enq, parsed, memberId, submittedAt };
  });

  entries.sort((a, b) => String(a.submittedAt).localeCompare(String(b.submittedAt)));

  const byMember = new Map();
  for (const entry of entries) {
    if (!entry.memberId) continue;
    const list = byMember.get(entry.memberId) || [];
    list.push(entry);
    byMember.set(entry.memberId, list);
  }

  return entries
    .map((entry) => {
      const sameMember = entry.memberId ? byMember.get(entry.memberId) || [] : [];
      const idx = sameMember.indexOf(entry);
      const laterRecords = idx >= 0 ? sameMember.slice(idx + 1).map((x) => x.parsed) : [];
      return normalizeEnquiryToEditItem(entry.enq, membersById, laterRecords);
    })
    .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
}
