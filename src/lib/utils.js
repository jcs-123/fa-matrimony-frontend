// Small shared helpers (dates, formatting, labels)

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAY = 864e5;

export const toDate = (s) => (s ? (s instanceof Date ? s : new Date(String(s).length <= 10 ? s + 'T00:00:00' : s)) : null);
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const iso = (d) => { d = toDate(d); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
export const addMonths = (d, m) => { const x = new Date(toDate(d)); x.setMonth(x.getMonth() + m); return x; };
export const addDays = (d, n) => new Date(toDate(d).getTime() + n * DAY);
export const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);
export const ts = (s) => (s ? new Date(s).getTime() : 0);

export const fmt = (s) => { const d = toDate(s); return d ? `${String(d.getDate()).padStart(2, '0')} ${MON[d.getMonth()]} ${d.getFullYear()}` : '—'; };
export const fmtTime = (s) => { const d = toDate(s); return d ? d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : ''; };
export const fmtShort = (s) => {
  const d = toDate(s); if (!d) return '';
  const diff = (today() - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / DAY;
  return diff <= 0 ? fmtTime(s) : diff < 2 ? 'Yesterday' : `${d.getDate()} ${MON[d.getMonth()]}`;
};
export const monthLabel = (d) => toDate(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

export const age = (dob) => {
  const b = toDate(dob), t = new Date(); if (!b) return '';
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a;
};
export const ft = (cm) => { const inch = Math.round(cm / 2.54); return `${Math.floor(inch / 12)}'${inch % 12}"`; };
export const firstName = (m) => (m?.name || '').split(' ')[0];
export const uniq = (a) => [...new Set(a)].filter(Boolean).sort();
export const uniquePhotos = (m) => [...new Set(m?.photos || [])];

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

/* Extract only the file name from a path/URL (keeps data:/blob: URLs intact for legacy records) */
export const extractImageFileName = (val) => {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;
  const withoutQuery = trimmed.split(/[?#]/)[0];
  const normalized = withoutQuery.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = normalized.split('/').filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
};

export const isDummyStoryImg = (url) => {
  if (!url || typeof url !== 'string') return true;
  const v = url.trim();
  if (!v) return true;
  if (
    v.startsWith('/img/story') ||
    v.startsWith('/img/hero') ||
    v.startsWith('/img/mag') ||
    v.startsWith('/img/banner')
  ) {
    return true;
  }
  if (!v.includes('/') && !v.startsWith('data:') && !v.startsWith('blob:')) {
    if (/^(story\d+\.|hero-|mag\d+\.|banner-)/i.test(v)) return true;
  }
  return false;
};

export const storyImageCandidates = (val) => {
  if (isDummyStoryImg(val)) return [];
  const trimmed = val.trim();
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return [trimmed];
  if (trimmed.startsWith('/img/')) return [trimmed];
  const fileName = extractImageFileName(trimmed);
  const enc = fileName ? encodeURIComponent(fileName) : '';
  const list = [];
  if (enc) {
    list.push(`${API_BASE}/uploads/photos/${enc}`);
    list.push(`/uploads/photos/${enc}`);
    list.push(`${API_BASE}/uploads/${enc}`);
    list.push(`/uploads/${enc}`);
    list.push(`/img/${enc}`);
  }
  if (/^https?:\/\//i.test(trimmed)) list.unshift(trimmed);
  return [...new Set(list)];
};

export const resolveStoryImage = (val) => storyImageCandidates(val)[0] || '';

export const handleStoryImageError = (val) => (e) => {
  const candidates = storyImageCandidates(val);
  const img = e.currentTarget;
  const nextIdx = Number(img.dataset.fbIdx || '0') + 1;
  if (nextIdx < candidates.length) {
    img.dataset.fbIdx = String(nextIdx);
    img.src = candidates[nextIdx];
  } else {
    img.style.display = 'none';
  }
};

export const memberPhotoCandidates = (val) => {
  if (!val || typeof val !== 'string') return [];
  const trimmed = val.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return [trimmed];
  if (trimmed.startsWith('/img/')) return [trimmed];
  const fileName = extractImageFileName(trimmed);
  const enc = fileName ? encodeURIComponent(fileName) : '';
  const list = [];
  if (enc) {
    list.push(`${API_BASE}/uploads/photos/${enc}`);
    list.push(`/uploads/photos/${enc}`);
    list.push(`${API_BASE}/uploads/${enc}`);
    list.push(`/uploads/${enc}`);
    list.push(`/img/${enc}`);
  }
  if (/^https?:\/\//i.test(trimmed)) list.unshift(trimmed);
  return [...new Set(list)];
};

export const resolveMemberPhoto = (val, fallback = '/img/logo.png') =>
  memberPhotoCandidates(val)[0] || fallback;

export const handleMemberPhotoError = (val, fallback = '/img/logo.png') => (e) => {
  const candidates = memberPhotoCandidates(val);
  const img = e.currentTarget;
  const nextIdx = Number(img.dataset.fbIdx || '0') + 1;
  if (nextIdx < candidates.length) {
    img.dataset.fbIdx = String(nextIdx);
    img.src = candidates[nextIdx];
  } else if (!img.dataset.fbDone) {
    img.dataset.fbDone = '1';
    img.src = fallback;
  }
};

export const memberDocumentCandidates = (docObj) => {
  const raw = typeof docObj === 'string' ? docObj : (docObj?.url || docObj?.file || '');
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return [trimmed];
  const names = [
    extractImageFileName(trimmed),
    typeof docObj === 'object' && docObj?.file ? extractImageFileName(docObj.file) : ''
  ].filter(Boolean);
  const list = [];
  for (const name of [...new Set(names)]) {
    const enc = encodeURIComponent(name);
    list.push(`${API_BASE}/uploads/documents/${enc}`);
    list.push(`/uploads/documents/${enc}`);
    list.push(`${API_BASE}/uploads/photos/${enc}`);
    list.push(`/uploads/photos/${enc}`);
    list.push(`${API_BASE}/uploads/${enc}`);
    list.push(`/uploads/${enc}`);
  }
  const cleanPath = trimmed.replace(/^https?:\/\/[^/]+/i, '');
  if (cleanPath.startsWith('/uploads/')) {
    list.unshift(`${API_BASE}${cleanPath}`);
    list.push(cleanPath);
  } else if (/^https?:\/\//i.test(trimmed)) {
    list.push(trimmed);
  }
  return [...new Set(list)];
};

/* Effective member status – the backend returns this as `status` (see API.md). */
export const STATUS_LABEL = {
  pending: 'Pending', active: 'Active', expiring: 'Expiring', expired: 'Expired',
  on_hold: 'On Hold', married: 'Married', rejected: 'Rejected'
};

const compressedMeta = new WeakMap();

export const compressImageFile = (file, max = 1200, quality = 0.8) => new Promise((resolve) => {
  if (!file || !file.type?.startsWith('image/')) return resolve(file);
  const prev = compressedMeta.get(file);
  if (prev && prev.max <= max && prev.quality <= quality) return resolve(file);
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    c.toBlob(
      (blob) => {
        if (!blob) return resolve(file);
        const outName = file.name ? file.name.replace(/\.[^.]+$/, '.jpg') : 'photo.jpg';
        const out = new File([blob], outName, { type: 'image/jpeg', lastModified: Date.now() });
        compressedMeta.set(out, { max, quality });
        resolve(out);
      },
      'image/jpeg',
      quality
    );
  };
  img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
  img.src = url;
});

export const fileToDataUrl = (file, max = 800, quality = 0.78) => new Promise((res) => {
  if (!file || !file.type?.startsWith('image/')) return res(null);
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * s);
    c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    res(c.toDataURL('image/jpeg', quality));
  };
  img.onerror = () => { URL.revokeObjectURL(url); res(null); };
  img.src = url;
});

export const completionItems = (m) => {
  if (!m) return [];
  return [
    { key: 'name', label: 'Full Name', tab: 'basic', done: Boolean(m.name) },
    { key: 'dob', label: 'Date of Birth', tab: 'basic', done: Boolean(m.dob) },
    { key: 'diocese', label: 'Diocese', tab: 'basic', done: Boolean(m.diocese) },
    { key: 'parish', label: 'Parish', tab: 'basic', done: Boolean(m.parish) },
    { key: 'height', label: 'Height', tab: 'basic', done: Boolean(m.height) },
    { key: 'weight', label: 'Weight', tab: 'basic', done: Boolean(m.weight) },
    { key: 'bloodGroup', label: 'Blood Group', tab: 'basic', done: Boolean(m.bloodGroup) },
    { key: 'education', label: 'Qualification', tab: 'edu', done: Boolean(m.education) },
    { key: 'job', label: 'Profession', tab: 'edu', done: Boolean(m.job) },
    { key: 'employer', label: 'Employer', tab: 'edu', done: Boolean(m.employer) },
    { key: 'income', label: 'Annual Income', tab: 'edu', done: Boolean(m.income) },
    { key: 'location', label: 'Current Location', tab: 'basic', done: Boolean(m.location) },
    { key: 'languages', label: 'Languages', tab: 'basic', done: Boolean(m.languages) },
    { key: 'father', label: 'Father', tab: 'fam', done: Boolean(m.family?.father) },
    { key: 'mother', label: 'Mother', tab: 'fam', done: Boolean(m.family?.mother) },
    { key: 'brothers', label: 'Brothers', tab: 'fam', done: Boolean(m.family?.brothers) },
    { key: 'sisters', label: 'Sisters', tab: 'fam', done: Boolean(m.family?.sisters) },
    { key: 'interests', label: 'Interests', tab: 'pref', done: Boolean((m.interests || []).length) },
    { key: 'about', label: 'About Me', tab: null, targetId: 'pf-about', done: Boolean(m.about) },
    { key: 'quote', label: 'Profile Quote', tab: null, targetId: 'pf-quote', done: Boolean(m.quote) },
    { key: 'photos', label: 'At least 3 Photos', tab: null, targetId: 'pf-photos', done: uniquePhotos(m).length >= 3 }
  ];
};

export const completion = (m) => {
  const items = completionItems(m);
  if (!items.length) return 0;
  return Math.round((items.filter((i) => i.done).length / items.length) * 100);
};
