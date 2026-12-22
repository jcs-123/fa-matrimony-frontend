import { useMemo } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import api from '../../api';
import { useAsync } from '../../lib/useAsync';
import { useToast } from '../../context/ToastContext';
import { fmt, handleMemberPhotoError, resolveMemberPhoto } from '../../lib/utils';
import { Loading, Pill } from '../../components/ui';
import { Legend, TrendBars } from './parts';

function buildSummaryFromMembers(list) {
  if (!Array.isArray(list)) return null;
  const counts = { active: 0, pending: 0, on_hold: 0, expired: 0, expiring: 0, married: 0, rejected: 0 };
  const ym = new Date().toISOString().slice(0, 7);
  let newThisMonth = 0;
  let holdRequests = 0;
  let marriedToDelete = 0;
  for (const m of list) {
    const st = m.effectiveStatus || m.status || 'pending';
    counts[st] = (counts[st] || 0) + 1;
    if ((m.regDate || '').startsWith(ym)) newThisMonth++;
    if (m.hold?.status === 'requested') holdRequests++;
    if (m.status === 'married' || st === 'married') marriedToDelete++;
  }
  return { total: list.length, counts, newThisMonth, holdRequests, marriedToDelete, openEnquiries: 0, totalStories: 0 };
}

function buildTrendFromMembers(list, months = 7) {
  if (!Array.isArray(list)) return null;
  const now = new Date();
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
    const cut = end > now ? now : end;
    let active = 0, newReg = 0, onHold = 0, inactive = 0;
    for (const m of list) {
      const reg = m.regDate ? new Date(m.regDate) : null;
      if (!reg || isNaN(reg.getTime()) || reg > cut) continue;
      if ((m.regDate || '').startsWith(ym)) newReg++;
      const appr = m.approvedDate ? new Date(m.approvedDate) : null;
      const exp = m.expiryDate ? new Date(m.expiryDate) : null;
      if (m.status === 'rejected') inactive++;
      else if (!appr || appr > cut) { /* pending */ }
      else if (m.status === 'married') { /* married */ }
      else if (m.status === 'on_hold') onHold++;
      else if (exp && exp < cut) inactive++;
      else active++;
    }
    out.push({ month: ym, active, newReg, onHold, inactive });
  }
  return out;
}

export default function Dashboard() {
  const { summary: apiSummary, pendingEdits, reloadSummary, members: recent, reloadMembers } = useOutletContext();
  const toast = useToast();
  const { data: apiTrend } = useAsync(() => api.trend(7).catch(() => null), [], { initialData: () => api.peekTrend?.(7) });
  const s = useMemo(() => apiSummary || buildSummaryFromMembers(recent), [apiSummary, recent]);
  const trend = useMemo(() => {
    if (Array.isArray(apiTrend) && apiTrend.length > 0) return apiTrend;
    return buildTrendFromMembers(recent, 7);
  }, [apiTrend, recent]);
  const expiring = useMemo(() => {
    if (!recent) return undefined;
    return recent
      .filter((m) => ['expiring', 'expired'].includes(m.effectiveStatus || m.status))
      .sort((a, b) => (a?.expiryDate || '').localeCompare(b?.expiryDate || ''));
  }, [recent]);
  const c = s?.counts || {};
  const notify = async (ids) => {
    try {
      const r = await api.notifyRenewal(ids);
      toast(`Renewal reminder sent to ${r.sent} member${r.sent === 1 ? '' : 's'} (portal, email & SMS)`);
      api.clearAdminCache?.();
      reloadMembers?.(true);
      reloadSummary?.(true);
    } catch (err) {
      toast(err?.message || 'Failed to send notification', 4000);
    }
  };
  const K = [
    ['/admin/members', 'fa-solid fa-users', '', s ? s.total : '—', 'Total Registrations', s ? `+${s.newThisMonth} this month` : null],
    ['/admin/members?status=pending', 'fa-solid fa-hourglass-half', 'k-amber', s ? (c.pending || 0) : '—', 'Pending Approval'],
    ['/admin/members?status=active', 'fa-solid fa-user-check', 'k-green', s ? ((c.active || 0) + (c.expiring || 0)) : '—', 'Active Members'],
    ['/admin/members?status=expiring', 'fa-solid fa-bell', 'k-gold', s ? (c.expiring || 0) : '—', 'Expiring ≤ 15 days'],
    ['/admin/holds?status=active', 'fa-solid fa-circle-pause', 'k-blue', s ? (c.on_hold || 0) : '—', 'On Hold'],
    ['/admin/members?status=expired', 'fa-solid fa-user-slash', 'k-gray', s ? ((c.expired || 0) + (c.rejected || 0)) : '—', 'Inactive (Expired / Rejected)'],
    ['/admin/married', 'fa-solid fa-ring', '', s ? (c.married || 0) : '—', 'Married – to delete']
  ];
  return (
    <>
      <div className="kpis k7">
        {K.map(([to, ic, cls, n, label, em]) => <Link key={label} to={to} className={'kpi ' + cls}><span className="ico"><i className={ic} /></span><b>{n}</b><span>{label}</span>{em && <em className="up">{em}</em>}</Link>)}
      </div>

      <section className="panel" style={{ marginBottom: 18 }}>
        <div className="panel-h">
          <h2><i className="fa-solid fa-list-check" />Needs Your Attention</h2>
          <div className="tools">
            <Link className="btn btn-outline btn-sm" to="/admin/stories">
              <i className="fa-solid fa-heart wine" /> Success Stories ({s?.totalStories || 0})
            </Link>
          </div>
        </div>
        <div className="queue-links q5">
          <Link to="/admin/members?status=pending"><span className="ico"><i className="fa-solid fa-user-check" /></span><div><b>{s ? (c.pending || 0) : '—'}</b><span className="t">Registrations to verify</span></div></Link>
          <Link to="/admin/edit-history"><span className="ico"><i className="fa-solid fa-clock-rotate-left" /></span><div><b>{s ? (s.pendingEdits ?? pendingEdits ?? 0) : (pendingEdits ?? '—')}</b><span className="t">Profile edits to approve</span></div></Link>
          <Link to="/admin/holds"><span className="ico"><i className="fa-solid fa-circle-pause" /></span><div><b>{s ? (s.holdRequests ?? 0) : '—'}</b><span className="t">Hold requests</span></div></Link>
          <Link to="/admin/married"><span className="ico"><i className="fa-solid fa-ring" /></span><div><b>{s ? (s.marriedToDelete ?? 0) : '—'}</b><span className="t">Married – delete accounts</span></div></Link>
          <Link to="/admin/enquiries"><span className="ico"><i className="fa-regular fa-envelope" /></span><div><b>{s ? (s.openEnquiries ?? 0) : '—'}</b><span className="t">Open enquiries</span></div></Link>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-h"><h2><i className="fa-solid fa-chart-column" />Membership – Last 7 Months</h2><div className="tools"><Legend /><Link className="btn btn-outline btn-sm" to="/admin/reports">Full Report <i className="fa-solid fa-arrow-right" /></Link></div></div>
          {trend ? <TrendBars data={trend} height={280} /> : <Loading />}
        </section>
        <section className="panel">
          <div className="panel-h"><h2><i className="fa-regular fa-bell" />Renewals Due</h2><div className="tools"><button className="btn btn-primary btn-sm" disabled={!expiring?.length} onClick={() => notify((expiring || []).map((m) => m.id))}><i className="fa-regular fa-paper-plane" /> Notify All {expiring?.length ? `(${expiring.length})` : ''}</button></div></div>
          {!expiring ? <Loading /> : expiring.length === 0 ? <p className="muted" style={{ padding: '20px 0' }}>No subscriptions expiring in the next 15 days.</p> : expiring.slice(0, 7).map((m) => (
            <div key={m.id} className="exp-item"><img src={resolveMemberPhoto(m.photos?.[0])} onError={handleMemberPhotoError(m.photos?.[0])} alt="" /><div><b>{m.name}</b><small>{m.daysLeft < 0 ? 'Expired' : 'Expires'} {fmt(m.expiryDate)}</small></div>
              <div className="days" style={m.daysLeft < 0 ? { color: '#6b5e61' } : {}}>{m.daysLeft < 0 ? 'Expired' : m.daysLeft + ' days'}<br /><button className="btn btn-outline btn-sm" style={{ marginTop: 4, padding: '4px 10px' }} onClick={() => notify([m.id])}><i className="fa-regular fa-bell" /> Notify</button></div></div>
          ))}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="panel-h"><h2><i className="fa-solid fa-clock-rotate-left" />Latest Registrations</h2><div className="tools"><Link className="btn btn-outline btn-sm" to="/admin/members">All Registrations <i className="fa-solid fa-arrow-right" /></Link></div></div>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Member</th><th>Registered</th><th>Diocese</th><th>Payment</th><th>Status</th><th /></tr></thead>
          <tbody>{(recent || []).slice(0, 6).map((m) => (
            <tr key={m.id}><td><div className="who"><img src={resolveMemberPhoto(m.photos?.[0])} onError={handleMemberPhotoError(m.photos?.[0])} alt="" /><div><b>{m.name}</b><small>{m.id} • {m.gender}, {m.age}</small></div></div></td><td>{fmt(m.regDate)}</td><td>{m.diocese}</td>
              <td>{m.payment?.paid ? <span className="p-paid"><i className="fa-solid fa-circle-check" /> ₹{m.payment.amount}</span> : <span className="p-unpaid"><i className="fa-solid fa-circle-xmark" /> Unpaid</span>}</td>
              <td><Pill status={m.status} /></td><td><Link className="ibtn" to={`/admin/verify/${m.id}`} title="Open"><i className="fa-regular fa-eye" /></Link></td></tr>))}</tbody></table></div>
      </section>
    </>
  );
}
