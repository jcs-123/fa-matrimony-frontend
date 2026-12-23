/* ============================================================
   HTTP API CLIENT – talks to the real backend (see API.md).
   Same function names / return shapes as the mock API.
   Base URL comes from VITE_API_BASE_URL. Auth = Bearer token.
   ============================================================ */
import { compressImageFile, extractImageFileName } from '../lib/utils';
import {
  buildPatchFromEditRecord,
  decodeEditEnquiryMessage,
  encodeEditEnquiryDecision,
  encodeEditEnquiryMessage,
  getAdminEditDecision,
  getMemberEditMirror,
  isProfileEditEnquiry,
  matchesLiveMember,
  normalizeEditEnquiriesList,
  PROFILE_EDIT_SUBJECT,
  recordAdminEditDecision,
  saveMemberEditMirror
} from '../lib/profileEdits';

const BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
let token = null;
const profileCache = new Map();
const inFlightProfiles = new Map();
const getCache = new Map();
const inFlightGet = new Map();
const LOOKUPS_STORAGE_KEY = 'fa_lookups_cache_v1';
const ADMIN_SUMMARY_STORAGE_KEY = 'fa_admin_summary_cache_v1';
const ADMIN_MEMBERS_STORAGE_KEY = 'fa_admin_members_cache_v1';
const LOOKUPS_TTL = 5 * 60 * 1000;
const ADMIN_CACHE_TTL = 2 * 60 * 1000;
const PUBLIC_CACHE_TTL = 60 * 1000;

function readAdminSession(storageKey, maxAge = ADMIN_CACHE_TTL) {
  try {
    if (!token) return undefined;
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed?.token === token && parsed?.data !== undefined && Date.now() - (parsed.ts || 0) < maxAge) {
      return parsed;
    }
  } catch { /* ignore */ }
  return undefined;
}

function slimMemberForStorage(m) {
  if (!m || typeof m !== 'object') return m;
  const firstPhoto = Array.isArray(m.photos) && m.photos[0] ? m.photos[0] : null;
  const safePhoto = firstPhoto && (!String(firstPhoto).startsWith('data:') || String(firstPhoto).length < 40000) ? [firstPhoto] : [];
  return {
    id: m.id,
    name: m.name,
    gender: m.gender,
    age: m.age,
    regDate: m.regDate,
    approvedDate: m.approvedDate,
    expiryDate: m.expiryDate,
    daysLeft: m.daysLeft,
    diocese: m.diocese,
    parish: m.parish,
    place: m.place,
    email: m.email,
    mobile: m.mobile,
    location: m.location,
    status: m.status,
    effectiveStatus: m.effectiveStatus,
    payment: m.payment,
    hold: m.hold,
    marriage: m.marriage,
    photos: safePhoto
  };
}

function writeAdminSession(storageKey, data) {
  try {
    if (!token || data === undefined) {
      sessionStorage.removeItem(storageKey);
      return;
    }
    const payload = storageKey === ADMIN_MEMBERS_STORAGE_KEY && Array.isArray(data)
      ? data.map(slimMemberForStorage)
      : data;
    sessionStorage.setItem(storageKey, JSON.stringify({ token, data: payload, ts: Date.now() }));
  } catch {
    try { sessionStorage.removeItem(storageKey); } catch { /* ignore */ }
  }
}

export class ApiError extends Error { constructor(message, status = 400, data) { super(message); this.status = status; this.data = data; } }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildCacheKey(path, query, scope = 'auth') {
  const qs = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&')
    : '';
  const prefix = scope === 'public' ? 'public' : (token || 'anon');
  return `${prefix}:${path}${qs ? `?${qs}` : ''}`;
}

function peekCache(path, query, scope = 'auth') {
  return getCache.get(buildCacheKey(path, query, scope))?.data;
}

function setCacheEntry(path, query, data, scope = 'auth') {
  getCache.set(buildCacheKey(path, query, scope), { data, ts: Date.now() });
  return data;
}

function invalidateCache(matcher) {
  for (const key of getCache.keys()) {
    if (matcher(key)) getCache.delete(key);
  }
}

function invalidateAdminCache() {
  invalidateCache((k) => k.includes(':/admin/'));
  try {
    sessionStorage.removeItem(ADMIN_SUMMARY_STORAGE_KEY);
    sessionStorage.removeItem(ADMIN_MEMBERS_STORAGE_KEY);
  } catch { /* ignore */ }
}

function invalidateLookupsCache() {
  invalidateCache((k) => k.includes(':/lookups') || k.includes(':/jobs') || k.includes(':/parishes') || k.includes(':/educations') || k.includes(':/dioceses'));
  try { localStorage.removeItem(LOOKUPS_STORAGE_KEY); } catch { /* ignore */ }
}

function normalizeLookups(remote) {
  const jobGroups = Array.isArray(remote?.jobGroups) ? remote.jobGroups : [];
  const parishes = Array.isArray(remote?.parishes) ? remote.parishes : [];
  const eduGroups = Array.isArray(remote?.eduGroups) ? remote.eduGroups : [];
  const dioceses = Array.isArray(remote?.dioceses) ? remote.dioceses : [];
  return {
    ...(remote || {}),
    jobGroups,
    jobs: jobGroups,
    jobList: Array.isArray(remote?.jobList) ? remote.jobList : [],
    parishes,
    parishList: Array.isArray(remote?.parishList) ? remote.parishList : [],
    eduGroups,
    educationList: Array.isArray(remote?.educationList) ? remote.educationList : [],
    dioceses,
    dioceseList: Array.isArray(remote?.dioceseList) ? remote.dioceseList : [],
    settings: remote?.settings || { planFee: 500, planMonths: 6, reminderDays: 30, maxHoldMonths: 6 }
  };
}

async function request(method, path, body, { query, form } = {}) {
  const url = new URL(BASE + path, window.location.origin);
  if (query) Object.entries(query).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && url.searchParams.set(k, v));
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;                                   // multipart – browser sets the boundary
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }

  const maxAttempts = method === 'GET' ? 2 : 1;
  let res;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      res = await fetch(url, { method, headers, body: payload });
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts - 1) {
        await sleep(150 * (attempt + 1));
        continue;
      }
      break;
    } catch (e) {
      if (attempt < maxAttempts - 1) {
        await sleep(150 * (attempt + 1));
        continue;
      }
      throw new ApiError('Cannot reach the server. Please check your internet connection.', 0);
    }
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) throw new ApiError(data?.message || `Request failed (${res.status})`, res.status, data);
  return data;
}
const get = (p, query) => request('GET', p, undefined, { query });
const post = (p, b) => request('POST', p, b ?? {});
const patch = (p, b) => request('PATCH', p, b);
const del = (p) => request('DELETE', p);

function cachedGet(path, query, { ttl = ADMIN_CACHE_TTL, scope = 'auth', force = false } = {}) {
  const key = buildCacheKey(path, query, scope);
  const entry = getCache.get(key);
  if (!force && entry && Date.now() - entry.ts < ttl) {
    return Promise.resolve(entry.data);
  }
  if (!force && inFlightGet.has(key)) {
    return inFlightGet.get(key);
  }
  const p = get(path, query)
    .then((data) => {
      getCache.set(key, { data, ts: Date.now() });
      return data;
    })
    .finally(() => {
      inFlightGet.delete(key);
    });
  inFlightGet.set(key, p);
  return p;
}

/* fields → JSON part "data"; files → photos[] / idProof parts (auto-compressed in parallel) */
async function multipart(fields, files = {}) {
  const fd = new FormData();
  fd.append('data', JSON.stringify(fields));
  const rawPhotos = (files.photos || []).filter(Boolean);
  const [compPhotos, compId, compPl] = await Promise.all([
    Promise.all(rawPhotos.map((f) => compressImageFile(f, 800, 0.75))),
    files.idProof
      ? (files.idProof.type?.startsWith('image/') ? compressImageFile(files.idProof, 1000, 0.75) : Promise.resolve(files.idProof))
      : Promise.resolve(null),
    files.parishLetter
      ? (files.parishLetter.type?.startsWith('image/') ? compressImageFile(files.parishLetter, 1000, 0.75) : Promise.resolve(files.parishLetter))
      : Promise.resolve(null)
  ]);
  for (const comp of compPhotos) fd.append('photos', comp);
  if (compId) fd.append('idProof', compId);
  if (compPl) fd.append('parishLetter', compPl);
  return fd;
}

function normalizeMemberMediaPayload(b) {
  if (!b || typeof b !== 'object') return b;
  const next = { ...b };
  if (Array.isArray(next.photos)) {
    next.photos = next.photos.map((p) => extractImageFileName(p)).filter(Boolean);
  }
  if (next.idProof && typeof next.idProof === 'object') {
    const fn = extractImageFileName(next.idProof.url || next.idProof.file || '');
    next.idProof = {
      ...next.idProof,
      file: fn || extractImageFileName(next.idProof.file || ''),
      url: fn || ''
    };
  }
  if (next.parishLetter && typeof next.parishLetter === 'object') {
    const fn = extractImageFileName(next.parishLetter.url || next.parishLetter.file || '');
    next.parishLetter = {
      ...next.parishLetter,
      file: fn || extractImageFileName(next.parishLetter.file || ''),
      url: fn || ''
    };
  }
  return next;
}

async function normalizeRegisteredMemberFiles(res) {
  try {
    if (!res?.id || !token) return res;
    const member = await get(`/admin/members/${res.id}`).catch(() => null);
    if (!member) return res;
    const patchPayload = {};
    if (Array.isArray(member.photos) && member.photos.length) {
      const cleanPhotos = member.photos.map((p) => extractImageFileName(p)).filter(Boolean);
      if (cleanPhotos.some((p, i) => p !== member.photos[i])) {
        patchPayload.photos = cleanPhotos;
      }
    }
    if (member.idProof && typeof member.idProof === 'object') {
      const fn = extractImageFileName(member.idProof.url || member.idProof.file || '');
      if (fn && (member.idProof.url !== fn || member.idProof.file !== fn)) {
        patchPayload.idProof = { ...member.idProof, file: fn, url: fn };
      }
    }
    if (member.parishLetter && typeof member.parishLetter === 'object') {
      const fn = extractImageFileName(member.parishLetter.url || member.parishLetter.file || '');
      if (fn && (member.parishLetter.url !== fn || member.parishLetter.file !== fn)) {
        patchPayload.parishLetter = { ...member.parishLetter, file: fn, url: fn };
      }
    }
    if (Object.keys(patchPayload).length > 0) {
      await patch(`/admin/members/${res.id}`, patchPayload);
    }
  } catch {
    // ignore if non-admin or unavailable
  }
  return res;
}

export const httpApi = {
  setToken(t) {
    if (token !== t) {
      profileCache.clear();
      inFlightProfiles.clear();
      invalidateCache((k) => !k.startsWith('public:'));
      inFlightGet.clear();
    }
    token = t;
  },

  // auth & password reset
  login: (b) => post('/auth/login', b),
  me: () => get('/auth/me'),
  logout: () => post('/auth/logout'),
  sendPasswordResetOtp: (email) => post('/auth/forgot-password/send-otp', { email }),
  verifyPasswordResetOtp: (email, otp) => post('/auth/forgot-password/verify-otp', { email, otp }),
  resetPasswordWithOtp: (email, otp, newPassword) => post('/auth/forgot-password/reset', { email, otp, newPassword }),

  // public & master lookups strictly from MongoDB
  peekLookups: () => {
    const mem = peekCache('/lookups', undefined, 'public');
    if (mem) return mem;
    try {
      const raw = localStorage.getItem(LOOKUPS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data && Date.now() - (parsed.ts || 0) < LOOKUPS_TTL) {
          getCache.set(buildCacheKey('/lookups', undefined, 'public'), { data: parsed.data, ts: parsed.ts });
          return parsed.data;
        }
      }
    } catch { /* ignore */ }
    return undefined;
  },
  getLookups: async (force = false) => {
    const key = buildCacheKey('/lookups', undefined, 'public');
    if (!force) {
      const mem = getCache.get(key);
      if (mem && Date.now() - mem.ts < LOOKUPS_TTL) return mem.data;
      if (inFlightGet.has(key)) return inFlightGet.get(key);
    }
    const p = get('/lookups')
      .then((remote) => {
        const normalized = normalizeLookups(remote);
        const now = Date.now();
        getCache.set(key, { data: normalized, ts: now });
        try { localStorage.setItem(LOOKUPS_STORAGE_KEY, JSON.stringify({ data: normalized, ts: now })); } catch { /* ignore */ }
        return normalized;
      })
      .finally(() => {
        inFlightGet.delete(key);
      });
    inFlightGet.set(key, p);
    return p;
  },

  // Real-time MongoDB CRUD for Jobs, Parishes, Educations & Dioceses
  getJobs: () => get('/jobs'),
  createJob: async (b) => { const r = await post('/jobs', b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  updateJob: async (id, b) => { const r = await patch(`/jobs/${id}`, b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  deleteJob: async (id) => { const r = await del(`/jobs/${id}`); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },

  getParishes: () => get('/parishes'),
  createParish: async (b) => { const r = await post('/parishes', b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  updateParish: async (id, b) => { const r = await patch(`/parishes/${id}`, b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  deleteParish: async (id) => { const r = await del(`/parishes/${id}`); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },

  getEducations: () => get('/educations'),
  createEducation: async (b) => { const r = await post('/educations', b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  updateEducation: async (id, b) => { const r = await patch(`/educations/${id}`, b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  deleteEducation: async (id) => { const r = await del(`/educations/${id}`); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },

  getDioceses: () => get('/dioceses'),
  createDiocese: async (b) => { const r = await post('/dioceses', b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  updateDiocese: async (id, b) => { const r = await patch(`/dioceses/${id}`, b); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  deleteDiocese: async (id) => { const r = await del(`/dioceses/${id}`); invalidateLookupsCache(); window.dispatchEvent(new Event('fa:lookups-changed')); return r; },
  getPublicStats: () => cachedGet('/stats/public', undefined, { ttl: PUBLIC_CACHE_TTL, scope: 'public' }),
  getArticles: () => cachedGet('/articles', undefined, { ttl: PUBLIC_CACHE_TTL, scope: 'public' }),
  getArticle: (id) => cachedGet(`/articles/${id}`, undefined, { ttl: PUBLIC_CACHE_TTL, scope: 'public' }),
  getStories: () => cachedGet('/stories', undefined, { ttl: PUBLIC_CACHE_TTL, scope: 'public' }),
  submitEnquiry: async (b, photoFile) => {
    let res;
    if (photoFile) {
      const comp = await compressImageFile(photoFile, 1000, 0.78);
      const fd = new FormData();
      Object.entries(b).forEach(([k, v]) => { if (v !== undefined && v !== null) fd.append(k, v); });
      fd.append('photo', comp);
      res = await request('POST', '/enquiries', undefined, { form: fd });
    } else {
      res = await post('/enquiries', b);
    }
    invalidateAdminCache();
    return res;
  },
  uploadPhoto: async (file) => {
    const comp = await compressImageFile(file, 1000, 0.78);
    const fd = new FormData();
    fd.append('photo', comp);
    const res = await request('POST', '/upload/photo', undefined, { form: fd });
    const fileName = extractImageFileName(res?.filename || res?.file || res?.url || '');
    return {
      ...(res || {}),
      filename: fileName,
      url: res?.url || (fileName ? `/uploads/photos/${fileName}` : '')
    };
  },
  register: async (fields, files) => {
    const res = await request('POST', '/members/register', undefined, { form: await multipart(fields, files) });
    invalidateAdminCache();
    return normalizeRegisteredMemberFiles(res);
  },

  // member – own account
  getMyProfile: async () => {
    const m = await get('/me/profile');
    if (m && m.stats) {
      const totalLikedMe = m.stats.totalLikedMe ?? ((m.stats.likedMe || 0) + (m.stats.matches || 0));
      m.stats = {
        ...m.stats,
        pendingLikedMe: m.stats.likedMe || 0,
        likedMe: totalLikedMe
      };
    }
    return m;
  },
  getSummary: async () => {
    const s = await get('/me/summary');
    if (s) {
      const totalLikedMe = s.totalLikedMe ?? ((s.likedMe || 0) + (s.matches || 0));
      return {
        ...s,
        pendingLikedMe: s.likedMe || 0,
        likedMe: totalLikedMe
      };
    }
    return s;
  },
  markNotificationsRead: () => post('/me/notifications/read'),
  renew: (data) => post('/me/renew', data),
  requestHold: (b) => post('/me/hold', b),
  cancelHoldRequest: () => del('/me/hold'),
  resumeFromHold: () => post('/me/hold/resume'),
  reportMarried: (b) => post('/me/married', b),

  // member – discovery
  discover: (filters) => get('/me/discover', filters),
  getProfile: async (id) => {
    const cacheKey = `${token || 'anon'}:${id}`;
    if (profileCache.has(cacheKey)) {
      return { ...profileCache.get(cacheKey) };
    }
    if (inFlightProfiles.has(cacheKey)) {
      const data = await inFlightProfiles.get(cacheKey);
      return { ...data };
    }
    const promise = get(`/profiles/${id}`, { trackView: '1' })
      .then((data) => {
        if (data) profileCache.set(cacheKey, data);
        inFlightProfiles.delete(cacheKey);
        return data;
      })
      .catch((err) => {
        inFlightProfiles.delete(cacheKey);
        throw err;
      });
    inFlightProfiles.set(cacheKey, promise);
    const data = await promise;
    return { ...data };
  },
  decide: async (id, type) => {
    const res = await post(`/profiles/${id}/decision`, { type });
    const cacheKey = `${token || 'anon'}:${id}`;
    if (profileCache.has(cacheKey)) {
      const cached = profileCache.get(cacheKey);
      profileCache.set(cacheKey, {
        ...cached,
        relation: {
          ...(cached.relation || {}),
          myDecision: type,
          mutual: !!res?.mutual
        }
      });
    }
    return res;
  },
  reportProfile: (id, reason) => post(`/profiles/${id}/report`, { reason }),
  blockMember: (id, reason) => post(`/me/block/${id}`, { reason }),
  unblockMember: (id) => post(`/me/unblock/${id}`),
  getBlockedMembers: () => get('/me/blocked'),
  reportMessage: (id, messageId, reason) => post(`/me/messages/${id}/report`, { messageId, reason }),
  getMatches: () => get('/me/matches'),
  getLikedMe: () => get('/me/liked-me'),
  getThread: (id) => get(`/me/messages/${id}`),
  sendMessage: (id, text) => post(`/me/messages/${id}`, { text }),

  // admin
  clearAdminCache: () => invalidateAdminCache(),
  peekAdminSummary: () => {
    const mem = peekCache('/admin/summary');
    if (mem !== undefined) return mem;
    const stored = readAdminSession(ADMIN_SUMMARY_STORAGE_KEY);
    if (stored) {
      getCache.set(buildCacheKey('/admin/summary', undefined, 'auth'), { data: stored.data, ts: stored.ts });
      return stored.data;
    }
    return undefined;
  },
  adminSummary: async (force = false) => {
    const data = await cachedGet('/admin/summary', undefined, { force });
    writeAdminSession(ADMIN_SUMMARY_STORAGE_KEY, data);
    return data;
  },
  peekMembers: (q) => {
    const mem = peekCache('/admin/members', q);
    if (mem !== undefined) return mem;
    if (q && q.sort === 'new' && !q.status && !q.q) {
      const stored = readAdminSession(ADMIN_MEMBERS_STORAGE_KEY);
      if (stored) {
        return stored.data;
      }
    }
    return undefined;
  },
  listMembers: async (q, force = false) => {
    const data = await cachedGet('/admin/members', q, { force });
    if (q && q.sort === 'new' && !q.status && !q.q) {
      writeAdminSession(ADMIN_MEMBERS_STORAGE_KEY, data);
    }
    return data;
  },
  syncMembersCache: (list) => {
    if (!Array.isArray(list)) return;
    setCacheEntry('/admin/members', { sort: 'new' }, list);
    writeAdminSession(ADMIN_MEMBERS_STORAGE_KEY, list);
  },
  peekMember: (id) => peekCache(`/admin/members/${id}`),
  getMember: (id, force = false) => cachedGet(`/admin/members/${id}`, undefined, { force }),
  createMember: async (fields, files) => {
    const res = await request('POST', '/members/register', undefined, { form: await multipart(fields, files) });
    invalidateAdminCache();
    return normalizeRegisteredMemberFiles(res);
  },
  updateMember: async (id, b) => {
    const r = await patch(`/admin/members/${id}`, normalizeMemberMediaPayload(b));
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  setPayment: async (id, paid) => {
    const r = await post(`/admin/members/${id}/payment`, { paid });
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  setIdVerified: async (id, verified) => {
    const r = await post(`/admin/members/${id}/id-verified`, { verified });
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  approveMember: async (id) => {
    const r = await post(`/admin/members/${id}/approve`);
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  rejectMember: async (id, remarks) => {
    const r = await post(`/admin/members/${id}/reject`, { remarks });
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  renewMember: async (id) => {
    const r = await post(`/admin/members/${id}/renew`);
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  markMarried: async (id, info) => {
    const r = await post(`/admin/members/${id}/married`, info || {});
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  deleteMember: async (id) => {
    const r = await del(`/admin/members/${id}`);
    invalidateAdminCache();
    return r;
  },
  notifyRenewal: (ids) => post('/admin/notifications/renewal', { ids }),
  replacePhoto: async (id, index, file) => {
    const comp = await compressImageFile(file, 1000, 0.78);
    const fd = new FormData();
    fd.append('index', index);
    fd.append('photo', comp);
    let uploaded;
    try {
      uploaded = await request('POST', `/admin/members/${id}/photos`, undefined, { form: fd });
    } catch {
      const up = await httpApi.uploadPhoto(comp);
      const m = await get(`/admin/members/${id}`);
      const photos = Array.isArray(m?.photos) ? m.photos.map((p) => extractImageFileName(p)) : [];
      photos[index] = extractImageFileName(up?.filename || up?.url || '');
      const r = await patch(`/admin/members/${id}`, { photos: photos.filter(Boolean) });
      invalidateAdminCache();
      if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
      return r;
    }
    if (Array.isArray(uploaded?.photos)) {
      const cleanPhotos = uploaded.photos.map((p) => extractImageFileName(p)).filter(Boolean);
      if (cleanPhotos.some((p, i) => p !== uploaded.photos[i])) {
        const r = await patch(`/admin/members/${id}`, { photos: cleanPhotos });
        invalidateAdminCache();
        if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
        return r;
      }
    }
    invalidateAdminCache();
    if (uploaded?.id) setCacheEntry(`/admin/members/${id}`, undefined, uploaded);
    return uploaded;
  },
  replaceDocument: async (id, file, field = 'idProof') => {
    const uploadFile = file?.type?.startsWith('image/')
      ? await compressImageFile(file, 1000, 0.78)
      : file;
    let uploaded = null;
    try {
      const fd = new FormData();
      fd.append('field', field);
      fd.append(field, uploadFile);
      fd.append('document', uploadFile);
      uploaded = await request('POST', `/admin/members/${id}/documents`, undefined, { form: fd });
    } catch {
      try {
        const fd = new FormData();
        fd.append('document', uploadFile);
        uploaded = await request('POST', '/upload/document', undefined, { form: fd });
      } catch {
        const fd = new FormData();
        fd.append('photo', uploadFile);
        uploaded = await request('POST', '/upload/photo', undefined, { form: fd });
      }
    }
    const uploadedDoc = uploaded?.[field];
    const fileName = extractImageFileName(
      uploadedDoc?.url ||
      uploadedDoc?.file ||
      uploaded?.filename ||
      uploaded?.file ||
      uploaded?.url ||
      uploadFile?.name ||
      ''
    );
    const m = await get(`/admin/members/${id}`);
    const existing = m?.[field] || {};
    const r = await patch(`/admin/members/${id}`, {
      [field]: {
        ...existing,
        ...(field === 'idProof' ? { type: existing.type || 'Aadhaar / ID' } : {}),
        file: fileName || extractImageFileName(existing.file || ''),
        url: fileName
      }
    });
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  peekHolds: (status) => peekCache('/admin/holds', { status }),
  listHolds: (status) => cachedGet('/admin/holds', { status }),
  decideHold: async (id, b) => {
    const r = await post(`/admin/members/${id}/hold/decision`, b);
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  placeHold: async (id, b) => {
    const r = await post(`/admin/members/${id}/hold`, b);
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  releaseHold: async (id) => {
    const r = await del(`/admin/members/${id}/hold`);
    invalidateAdminCache();
    if (r?.id) setCacheEntry(`/admin/members/${id}`, undefined, r);
    return r;
  },
  peekMarried: () => peekCache('/admin/married'),
  listMarried: () => cachedGet('/admin/married'),
  peekMonthlyReport: (month, year) => peekCache('/admin/reports/monthly', typeof month === 'object' ? month : { month, year }),
  monthlyReport: (month, year) => cachedGet('/admin/reports/monthly', typeof month === 'object' ? month : { month, year }),
  peekTrend: (months, year) => peekCache('/admin/reports/trend', typeof months === 'object' ? months : { months, year }),
  trend: (months, year) => cachedGet('/admin/reports/trend', typeof months === 'object' ? months : { months, year }),
  peekEnquiries: (status) => peekCache('/admin/enquiries', { status }),
  listEnquiries: (status) => cachedGet('/admin/enquiries', { status }),
  updateEnquiry: async (id, b) => {
    const r = await patch(`/admin/enquiries/${id}`, b);
    invalidateAdminCache();
    return r;
  },
  peekAdminStories: () => peekCache('/admin/stories'),
  listAdminStories: () => cachedGet('/admin/stories'),
  createAdminStory: async (b) => {
    const r = await post('/admin/stories', b && 'img' in b ? { ...b, img: extractImageFileName(b.img) } : b);
    invalidateAdminCache();
    invalidateCache((k) => k.includes(':/stories'));
    return r;
  },
  updateAdminStory: async (id, b) => {
    const r = await patch(`/admin/stories/${id}`, b && 'img' in b ? { ...b, img: extractImageFileName(b.img) } : b);
    invalidateAdminCache();
    invalidateCache((k) => k.includes(':/stories'));
    return r;
  },
  deleteAdminStory: async (id) => {
    const r = await del(`/admin/stories/${id}`);
    invalidateAdminCache();
    invalidateCache((k) => k.includes(':/stories'));
    return r;
  },
  peekUserReports: (status) => peekCache('/admin/user-reports', status ? { status } : undefined),
  listUserReports: (status) => cachedGet('/admin/user-reports', status ? { status } : undefined),
  updateReportStatus: async (id, status) => {
    const r = await patch(`/admin/user-reports/${id}`, { status });
    invalidateAdminCache();
    return r;
  },
  deleteReport: async (id) => {
    const r = await del(`/admin/user-reports/${id}`);
    invalidateAdminCache();
    return r;
  },
  peekBlocks: () => peekCache('/admin/blocks'),
  listBlocks: () => cachedGet('/admin/blocks'),
  adminUnblock: async (id) => {
    const r = await del(`/admin/blocks/${id}`);
    invalidateAdminCache();
    return r;
  },

  // member & admin – profile edit requests & edit history
  submitProfileEdit: async (member, { changes, photosBefore, photosAfter, photosChanged, patchPayload, note }) => {
    const submittedAt = new Date().toISOString();
    const record = {
      memberId: member.id,
      memberName: member.name,
      memberDiocese: member.diocese || '',
      memberGender: member.gender || '',
      memberAge: member.age || '',
      changes: changes || [],
      photosBefore: photosBefore || [],
      photosAfter: photosAfter || [],
      photosChanged: Boolean(photosChanged),
      patchPayload: patchPayload || {},
      note: (note || '').trim(),
      submittedAt
    };

    try {
      const nativeRes = await post('/me/profile-edits', record);
      invalidateAdminCache();
      return nativeRes;
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 405) throw err;
    }

    const enqRes = await post('/enquiries', {
      type: 'contact',
      name: member.name,
      email: member.email,
      phone: member.mobile || '',
      memberId: member.id,
      subject: PROFILE_EDIT_SUBJECT,
      message: encodeEditEnquiryMessage(record)
    });
    const savedId = enqRes?.id || enqRes?._id || `ED-${Date.now()}`;
    const localItem = {
      id: savedId,
      ...record,
      status: 'pending'
    };
    saveMemberEditMirror(member.id, localItem);
    invalidateAdminCache();
    return localItem;
  },

  getMyProfileEdits: async (member) => {
    try {
      const nativeList = await get('/me/profile-edits');
      if (Array.isArray(nativeList)) return nativeList;
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 405) throw err;
    }
    return getMemberEditMirror(member);
  },

  listEditHistory: async (status = 'all', membersList = null, force = false) => {
    try {
      const nativeList = await cachedGet('/admin/edit-history', status && status !== 'all' ? { status } : undefined, { force });
      if (Array.isArray(nativeList)) return nativeList;
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 405) throw err;
    }
    const enquiries = await cachedGet('/admin/enquiries', { status: 'all' }, { force });
    const editEnquiries = (Array.isArray(enquiries) ? enquiries : []).filter(isProfileEditEnquiry);
    const membersById = new Map(
      (Array.isArray(membersList) ? membersList : [])
        .filter((m) => m?.id)
        .map((m) => [m.id, m])
    );

    const syncedEditDecisions = httpApi._syncedEditDecisions || (httpApi._syncedEditDecisions = new Set());
    const memberIdsToFetch = new Set();
    const pendingBackfills = [];
    for (const enq of editEnquiries) {
      const parsed = decodeEditEnquiryMessage(enq?.message) || {};
      const hasExplicitDecision =
        enq?.decision === 'approved' ||
        enq?.decision === 'rejected' ||
        enq?.status === 'approved' ||
        enq?.status === 'rejected' ||
        parsed?.decision === 'approved' ||
        parsed?.decision === 'rejected';
      if (hasExplicitDecision || enq?.status !== 'closed') continue;
      const localDecision = getAdminEditDecision(enq?.id);
      if (localDecision?.status) {
        if (!syncedEditDecisions.has(enq.id)) {
          syncedEditDecisions.add(enq.id);
          const updatedMessage = encodeEditEnquiryDecision(enq.message, {
            status: localDecision.status,
            note: localDecision.note,
            decidedBy: localDecision.decidedBy,
            decidedAt: localDecision.decidedAt
          });
          if (updatedMessage) {
            pendingBackfills.push(
              patch(`/admin/enquiries/${enq.id}`, {
                status: 'closed',
                decision: localDecision.status,
                note: localDecision.note || '',
                adminNote: localDecision.note || '',
                decidedBy: localDecision.decidedBy || '',
                decidedAt: localDecision.decidedAt || '',
                message: updatedMessage
              })
                .catch(() => patch(`/admin/enquiries/${enq.id}`, { status: 'closed', message: updatedMessage }))
                .catch(() => {})
            );
          }
        }
        continue;
      }
      const memberId = enq?.memberId || parsed.memberId || '';
      if (!memberId) continue;
      const existing = membersById.get(memberId);
      if (!existing || !matchesLiveMember(parsed, existing)) {
        memberIdsToFetch.add(memberId);
      }
    }

    if (pendingBackfills.length > 0) {
      await Promise.all(pendingBackfills);
    }

    if (memberIdsToFetch.size > 0) {
      await Promise.all(
        Array.from(memberIdsToFetch).map(async (memberId) => {
          const full = await cachedGet(`/admin/members/${memberId}`, undefined, { force }).catch(() => null);
          if (full?.id) membersById.set(full.id, full);
        })
      );
    }

    const all = normalizeEditEnquiriesList(editEnquiries, membersById);
    if (!status || status === 'all') return all;
    return all.filter((x) => x.status === status);
  },

  approveEditRequest: async (editItem, note = '', decidedBy = 'Admin') => {
    try {
      const nativeRes = await post(`/admin/edit-history/${editItem.id}/approve`, { note });
      invalidateAdminCache();
      if (nativeRes?.member?.id) setCacheEntry(`/admin/members/${nativeRes.member.id}`, undefined, nativeRes.member);
      return nativeRes;
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 405) throw err;
    }

    const decidedAt = new Date().toISOString();
    const freshMember = await get(`/admin/members/${editItem.memberId}`).catch(() => null);
    const patchPayload = buildPatchFromEditRecord(editItem, freshMember || {});
    const updatedMember = await httpApi.updateMember(editItem.memberId, patchPayload);
    const updatedMessage = encodeEditEnquiryDecision(editItem?.raw?.message, {
      status: 'approved',
      note,
      decidedBy,
      decidedAt
    });
    const fullPatch = {
      status: 'closed',
      decision: 'approved',
      note,
      adminNote: note,
      decidedBy,
      decidedAt,
      ...(updatedMessage ? { message: updatedMessage } : {})
    };
    try {
      await patch(`/admin/enquiries/${editItem.id}`, fullPatch);
    } catch {
      try {
        await patch(`/admin/enquiries/${editItem.id}`, updatedMessage ? { status: 'closed', message: updatedMessage } : { status: 'closed' });
      } catch {
        await patch(`/admin/enquiries/${editItem.id}`, { status: 'closed' });
      }
    }
    recordAdminEditDecision(editItem.id, 'approved', note, decidedBy);
    invalidateAdminCache();
    return {
      edit: { ...editItem, status: 'approved', adminNote: note, decidedBy, decidedAt },
      member: updatedMember
    };
  },

  rejectEditRequest: async (editItem, note = '', decidedBy = 'Admin') => {
    try {
      const nativeRes = await post(`/admin/edit-history/${editItem.id}/reject`, { note });
      invalidateAdminCache();
      return nativeRes;
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 405) throw err;
    }

    const decidedAt = new Date().toISOString();
    const updatedMessage = encodeEditEnquiryDecision(editItem?.raw?.message, {
      status: 'rejected',
      note,
      decidedBy,
      decidedAt
    });
    const fullPatch = {
      status: 'closed',
      decision: 'rejected',
      note,
      adminNote: note,
      decidedBy,
      decidedAt,
      ...(updatedMessage ? { message: updatedMessage } : {})
    };
    try {
      await patch(`/admin/enquiries/${editItem.id}`, fullPatch);
    } catch {
      try {
        await patch(`/admin/enquiries/${editItem.id}`, updatedMessage ? { status: 'closed', message: updatedMessage } : { status: 'closed' });
      } catch {
        await patch(`/admin/enquiries/${editItem.id}`, { status: 'closed' });
      }
    }
    recordAdminEditDecision(editItem.id, 'rejected', note, decidedBy);
    invalidateAdminCache();
    return {
      edit: { ...editItem, status: 'rejected', adminNote: note, decidedBy, decidedAt }
    };
  },

  resetDemo: () => Promise.reject(new ApiError('Reset is only available in mock mode.'))
};
