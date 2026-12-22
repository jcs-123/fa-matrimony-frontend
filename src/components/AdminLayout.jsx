import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api';

const TITLES = [
  ['/admin/members', 'Registrations', 'All members – sorted by registration date'],
  ['/admin/verify', 'Verify Registration', 'Check details, photos, ID proof and payment before approving'],
  ['/admin/lookups', 'Job, Parish & Education', 'Add, edit or remove Jobs, Parishes, Education & Dioceses used in dropdowns'],
  ['/admin/holds', 'Hold Requests', 'Members who asked to pause their account for a period'],
  ['/admin/married', 'Married – Delete Accounts', 'Members who reported their marriage – verify and delete'],
  ['/admin/reports', 'Monthly Reports', 'Active, inactive, on-hold, married and pending members – month by month'],
  ['/admin/moderation', 'Reports & Blocks', 'Reported users with reasons, flagged messages, and platform block list'],
  ['/admin/enquiries', 'Enquiries', 'Messages from the Contact page and success-story submissions'],
  ['/admin/edit-history', 'Profile Edit History', 'Review member detail & photo updates – approve to apply changes to their profile'],
  ['/admin/stories', 'Success Stories', 'Manage published couple stories and testimonials directly in database'],
  ['/admin', 'Dashboard', new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' • Overview']
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [sum, setSum] = useState(() => api.peekAdminSummary?.() || null);
  const [pendingEdits, setPendingEdits] = useState(0);
  const [members, setMembers] = useState(() => api.peekMembers?.({ sort: 'new' }) || null);
  const [membersLoading, setMembersLoading] = useState(() => !api.peekMembers?.({ sort: 'new' }));
  const [membersError, setMembersError] = useState(null);
  const membersReqId = useRef(0);

  const loadSum = useCallback((force = false) => {
    api.listEditHistory?.('pending', null, force)
      .then((list) => setPendingEdits(Array.isArray(list) ? list.length : 0))
      .catch(() => {});
    return api.adminSummary(force).then(setSum).catch(() => {});
  }, []);

  const loadMembers = useCallback((force = false) => {
    const reqId = ++membersReqId.current;
    setMembersLoading(true);
    setMembersError(null);
    return api.listMembers({ sort: 'new' }, force)
      .then((list) => {
        if (reqId !== membersReqId.current) return list;
        const safeList = Array.isArray(list) ? list : [];
        setMembers(safeList);
        setMembersLoading(false);
        return safeList;
      })
      .catch((err) => {
        if (reqId === membersReqId.current) {
          setMembersError(err);
          setMembersLoading(false);
        }
      });
  }, []);

  const upsertMember = useCallback((updated) => {
    if (!updated?.id) return;
    setMembers((prev) => {
      if (!Array.isArray(prev)) return prev;
      const idx = prev.findIndex((x) => x.id === updated.id);
      const next = idx >= 0
        ? prev.map((x) => (x.id === updated.id ? { ...x, ...updated } : x))
        : [updated, ...prev];
      api.syncMembersCache?.(next);
      return next;
    });
  }, []);

  const removeMember = useCallback((id) => {
    if (!id) return;
    setMembers((prev) => {
      if (!Array.isArray(prev)) return prev;
      const next = prev.filter((x) => x.id !== id);
      api.syncMembersCache?.(next);
      return next;
    });
  }, []);

  useEffect(() => {
    loadSum(false);
    loadMembers(false);
  }, [loadSum, loadMembers]);

  useEffect(() => {
    const onChanged = () => {
      loadSum(true);
      if (!api.peekMembers?.({ sort: 'new' })) {
        loadMembers(false);
      }
    };
    window.addEventListener('fa:admin-changed', onChanged);
    return () => window.removeEventListener('fa:admin-changed', onChanged);
  }, [loadSum, loadMembers]);

  const effectivePendingEdits = sum?.pendingEdits ?? pendingEdits;
  const effectiveOpenEnquiries = sum?.pendingEdits !== undefined
    ? sum.openEnquiries
    : Math.max(0, (sum?.openEnquiries || 0) - pendingEdits);

  const items = [
    ['/admin', 'fa-solid fa-gauge-high', 'Dashboard', null, true],
    ['/admin/members', 'fa-solid fa-users', 'Registrations', sum?.counts?.pending],
    ['/admin/verify', 'fa-solid fa-user-check', 'Verify Profile'],
    ['/admin/edit-history', 'fa-solid fa-clock-rotate-left', 'Edit History', effectivePendingEdits],
    ['/admin/lookups', 'fa-solid fa-list-check', 'Job, Parish & Edu'],
    ['/admin/holds', 'fa-solid fa-circle-pause', 'Hold Requests', sum?.holdRequests],
    ['/admin/married', 'fa-solid fa-ring', 'Married – Delete', sum?.marriedToDelete],
    ['/admin/reports', 'fa-solid fa-chart-column', 'Monthly Reports'],
    ['/admin/moderation', 'fa-solid fa-shield-halved', 'Reports & Blocks', sum?.reports],
    ['/admin/enquiries', 'fa-regular fa-envelope', 'Enquiries', effectiveOpenEnquiries],
    ['/admin/stories', 'fa-solid fa-heart', 'Success Stories', sum?.totalStories]
  ];
  return (
    <div className="admin">
      <div className="adm">
        <aside className="side">
          <NavLink className="brand" to="/admin"><img src="/img/logo.png" alt="Family Apostolate Matrimony Admin" /></NavLink>
          <div className="sec">MANAGE</div>
          {items.map(([to, ic, label, n, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => 'nav-i' + (isActive ? ' on' : '')}>
              <i className={ic} />{label}{n > 0 && <span className="cnt">{n}</span>}
            </NavLink>
          ))}
          <div className="sec">QUICK LINKS</div>
          <a className="nav-i" href="/" target="_blank" rel="noreferrer"><i className="fa-solid fa-globe" />View Website</a>
          <a className="nav-i" href="#logout" onClick={async (e) => { e.preventDefault(); await logout(); nav('/login?role=admin'); }}><i className="fa-solid fa-right-from-bracket" />Logout</a>
          <div className="verse">“Unless the Lord builds the house, those who build it labour in vain.”<small>PSALM 127:1</small></div>
        </aside>
        <main className="main">
          <div className="topbar">
            {(() => { const t = TITLES.find(([p]) => loc.pathname.startsWith(p)); return <div className="adm-title"><h1>{t[1]}</h1><div className="sub">{t[2]}</div></div>; })()}
            <div className="admin-chip" style={{ marginLeft: 'auto' }}>
              <span className="av">FA</span><div>{user?.name}<small>{user?.role} • Family Apostolate</small></div>
            </div>
          </div>
          <Outlet
            context={{
              summary: sum ? { ...sum, pendingEdits: effectivePendingEdits, openEnquiries: effectiveOpenEnquiries } : sum,
              pendingEdits: effectivePendingEdits,
              reloadSummary: loadSum,
              members,
              membersLoading,
              membersError,
              reloadMembers: loadMembers,
              upsertMember,
              removeMember
            }}
          />
        </main>
      </div>
    </div>
  );
}

export const adminChanged = () => window.dispatchEvent(new Event('fa:admin-changed'));
