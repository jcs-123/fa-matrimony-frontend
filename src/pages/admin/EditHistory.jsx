import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import api from '../../api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminChanged } from '../../components/AdminLayout';
import { formatDiffValue, PHOTO_SLOT_LABELS } from '../../lib/profileEdits';
import { fmt, fmtTime, handleMemberPhotoError, resolveMemberPhoto } from '../../lib/utils';
import { Empty, ErrorBox, Loading, Modal } from '../../components/ui';
import { Seg } from './parts';

const STATUS_PILL = {
  pending: { cls: 's-pending', label: 'Pending Approval' },
  approved: { cls: 's-active', label: 'Approved' },
  rejected: { cls: 's-rejected', label: 'Rejected' },
  closed: { cls: 's-expired', label: 'Closed' }
};

const PER = 5;
const PAGE_WINDOW = 5;

export default function EditHistory() {
  const { user } = useAuth();
  const toast = useToast();
  const { members, upsertMember, reloadSummary, reloadMembers } = useOutletContext();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get('status') || 'pending';
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notes, setNotes] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listEditHistory('all', members, force);
      setRows(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [members]);

  useEffect(() => {
    load(false);
  }, [load]);

  const counts = useMemo(() => {
    const out = { pending: 0, approved: 0, rejected: 0, all: 0 };
    for (const r of rows || []) {
      out.all++;
      if (out[r.status] !== undefined) out[r.status]++;
    }
    return out;
  }, [rows]);

  const visible = useMemo(() => {
    if (!rows) return null;
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!term) return true;
      return (
        String(r.memberName || '').toLowerCase().includes(term) ||
        String(r.memberId || '').toLowerCase().includes(term) ||
        String(r.memberDiocese || '').toLowerCase().includes(term) ||
        String(r.note || '').toLowerCase().includes(term) ||
        (r.changes || []).some((c) =>
          String(c.label || '').toLowerCase().includes(term) ||
          String(formatDiffValue(c.before)).toLowerCase().includes(term) ||
          String(formatDiffValue(c.after)).toLowerCase().includes(term)
        )
      );
    });
  }, [rows, filter, q]);

  useEffect(() => {
    setPage(0);
  }, [filter, q]);

  const total = visible?.length || 0;
  const pages = Math.max(1, Math.ceil(total / PER));
  const currentPage = Math.min(page, pages - 1);
  const windowStart = Math.floor(currentPage / PAGE_WINDOW) * PAGE_WINDOW;
  const windowEnd = Math.min(pages, windowStart + PAGE_WINDOW);
  const pageNumbers = Array.from({ length: windowEnd - windowStart }, (_, i) => windowStart + i);
  const shown = visible ? visible.slice(currentPage * PER, (currentPage + 1) * PER) : [];

  const goPage = (p) => {
    setPage(p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApprove = async (item) => {
    setBusyId(item.id);
    try {
      const res = await api.approveEditRequest(item, (notes[item.id] || '').trim(), user?.name || 'Admin');
      if (res?.member?.id) upsertMember?.(res.member);
      toast(`Approved! Updated profile details applied to ${item.memberName}.`, 4000);
      await load(true);
      reloadMembers?.(true);
      reloadSummary?.(true);
      adminChanged();
    } catch (err) {
      toast(err.message || 'Could not approve edit request', 4000);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (item) => {
    const note = (notes[item.id] || '').trim();
    setBusyId(item.id);
    try {
      await api.rejectEditRequest(item, note, user?.name || 'Admin');
      toast(`Edit request from ${item.memberName} rejected.`, 3500);
      await load(true);
      reloadSummary?.(true);
      adminChanged();
    } catch (err) {
      toast(err.message || 'Could not reject edit request', 4000);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="panel">
      <div className="panel-h eh-panel-h">
        <div className="eh-title-block">
          <h2><i className="fa-solid fa-clock-rotate-left" />Profile Edit History</h2>
          <small className="muted">Review member detail &amp; photo changes. Approving updates the member’s live profile.</small>
        </div>

        <Seg
          value={filter}
          onChange={(v) => setSp(v === 'pending' ? {} : { status: v })}
          options={[
            ['pending', `Pending (${counts.pending})`],
            ['approved', `Approved (${counts.approved})`],
            ['rejected', `Rejected (${counts.rejected})`],
            ['all', `All (${counts.all})`]
          ]}
        />

        <div className="tools eh-tools">
          <div className="eh-search-wrap">
            <i className="fa-solid fa-magnifying-glass" />
            <input
              className="input"
              placeholder="Search member, ID, field…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { reloadMembers?.(true); load(true); }} disabled={loading} title="Refresh">
            <i className={'fa-solid fa-rotate' + (loading ? ' fa-spin' : '')} />
          </button>
        </div>
      </div>

      {error && !rows ? (
        <ErrorBox error={error} />
      ) : loading && !rows ? (
        <Loading />
      ) : !visible?.length ? (
        <div style={{ padding: '24px 0' }}>
          <Empty
            icon="fa-solid fa-clock-rotate-left"
            title={filter === 'pending' ? 'No pending edit requests' : 'No edit history found'}
          >
            {q
              ? 'No edit records matched your search.'
              : filter === 'pending'
                ? 'All member profile & photo updates have been reviewed.'
                : 'Member profile edit submissions will appear here.'}
          </Empty>
        </div>
      ) : (
        <div className="eh-list">
          {shown.map((item) => {
            const st = STATUS_PILL[item.status] || STATUS_PILL.pending;
            const isBusy = busyId === item.id;
            const maxPhotos = Math.max(item.photosBefore?.length || 0, item.photosAfter?.length || 0);
            return (
              <article key={item.id} className="eh-card">
                <div className="eh-head">
                  <div className="who">
                    <img
                      src={resolveMemberPhoto(item.currentAvatar || item.photosAfter?.[0])}
                      onError={handleMemberPhotoError(item.currentAvatar || item.photosAfter?.[0])}
                      alt=""
                    />
                    <div>
                      <b>
                        <Link to={`/admin/verify/${item.memberId}`} className="wine">{item.memberName}</Link>
                        {' '}
                        <span className={`pill ${st.cls}`} style={{ marginLeft: 6 }}>{st.label}</span>
                      </b>
                      <small>
                        {item.memberId}
                        {item.memberGender ? ` • ${item.memberGender}` : ''}
                        {item.memberAge ? `, ${item.memberAge}` : ''}
                        {item.memberDiocese ? ` • ${item.memberDiocese}` : ''}
                        {' • '}Submitted {fmt(item.submittedAt)} {fmtTime(item.submittedAt)}
                      </small>
                    </div>
                  </div>
                  <Link className="btn btn-ghost btn-sm" to={`/admin/verify/${item.memberId}`}>
                    <i className="fa-regular fa-eye" /> Open Profile
                  </Link>
                </div>

                {item.note && (
                  <div className="reason" style={{ margin: '10px 0 0' }}>
                    <b>Member Note:</b> {item.note}
                  </div>
                )}

                {item.photosChanged && (
                  <div className="eh-section">
                    <div className="eh-sec-title"><i className="fa-solid fa-camera" /> Photo Updates</div>
                    <div className="eh-photo-compare">
                      <div>
                        <small className="muted">Previous Photos</small>
                        <div className="eh-photo-row">
                          {Array.from({ length: maxPhotos }, (_, idx) => {
                            const ph = item.photosBefore?.[idx];
                            return (
                              <div
                                key={`${idx}-${ph || 'empty'}`}
                                className="eh-ph-box"
                                style={ph ? { cursor: 'zoom-in' } : undefined}
                                onClick={() => ph && setPreviewPhoto({ file: ph, label: `Previous • ${PHOTO_SLOT_LABELS[idx] || `Photo ${idx + 1}`}` })}
                                title={ph ? 'Click to view photo' : undefined}
                              >
                                <img
                                  key={ph || `prev-empty-${idx}`}
                                  src={resolveMemberPhoto(ph)}
                                  onError={handleMemberPhotoError(ph)}
                                  alt=""
                                  style={!ph ? { opacity: 0.3, objectFit: 'contain', padding: 10 } : undefined}
                                />
                                <span>{PHOTO_SLOT_LABELS[idx] || `Photo ${idx + 1}`}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="eh-arrow"><i className="fa-solid fa-arrow-right" /></div>
                      <div>
                        <small className="wine" style={{ fontWeight: 600 }}>Requested Photos</small>
                        <div className="eh-photo-row">
                          {Array.from({ length: maxPhotos }, (_, idx) => {
                            const beforePh = item.photosBefore?.[idx] || '';
                            const afterPh = item.photosAfter?.[idx] || '';
                            const changed = beforePh !== afterPh;
                            return (
                              <div
                                key={`${idx}-${afterPh || 'empty'}`}
                                className={'eh-ph-box' + (changed ? ' changed' : '')}
                                style={afterPh ? { cursor: 'zoom-in' } : undefined}
                                onClick={() => afterPh && setPreviewPhoto({ file: afterPh, label: `Requested • ${PHOTO_SLOT_LABELS[idx] || `Photo ${idx + 1}`}` })}
                                title={afterPh ? 'Click to view photo' : undefined}
                              >
                                <img
                                  key={afterPh || `next-empty-${idx}`}
                                  src={resolveMemberPhoto(afterPh)}
                                  onError={handleMemberPhotoError(afterPh)}
                                  alt=""
                                  style={!afterPh ? { opacity: 0.3, objectFit: 'contain', padding: 10 } : undefined}
                                />
                                <span>{PHOTO_SLOT_LABELS[idx] || `Photo ${idx + 1}`}</span>
                                {changed && <em>{afterPh ? (beforePh ? 'Replaced' : 'New') : 'Removed'}</em>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {item.changes?.length > 0 && (
                  <div className="eh-section">
                    <div className="eh-sec-title"><i className="fa-solid fa-pen-to-square" /> Detail Updates ({item.changes.length})</div>
                    <div className="tbl-wrap">
                      <table className="tbl eh-diff-tbl">
                        <thead>
                          <tr>
                            <th>Field</th>
                            <th>Current / Before</th>
                            <th>Requested / After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {item.changes.map((c) => (
                            <tr key={c.key}>
                              <td>
                                <b>{c.label}</b>
                                {c.section && <small className="muted" style={{ display: 'block', fontSize: 11 }}>{c.section}</small>}
                              </td>
                              <td className="eh-val-old">{formatDiffValue(c.before)}</td>
                              <td className="eh-val-new">{formatDiffValue(c.after)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {item.status === 'pending' ? (
                  <div className="eh-actions">
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Optional admin note (or reason if rejecting)…"
                      value={notes[item.id] || ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      disabled={isBusy}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleReject(item)}
                      disabled={isBusy}
                    >
                      <i className="fa-solid fa-xmark" /> Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleApprove(item)}
                      disabled={isBusy}
                    >
                      <i className={isBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-check'} />
                      {isBusy ? 'Applying…' : 'Approve & Apply Changes'}
                    </button>
                  </div>
                ) : (
                  <div className="eh-decision-meta">
                    <i
                      className={
                        item.status === 'approved'
                          ? 'fa-solid fa-circle-check'
                          : item.status === 'rejected'
                            ? 'fa-solid fa-circle-xmark'
                            : 'fa-solid fa-circle-info'
                      }
                    />
                    <span>
                      <b style={{ textTransform: 'capitalize' }}>
                        {item.status === 'closed' ? 'Closed (no rejection recorded)' : item.status}
                      </b>
                      {item.decidedBy ? ` by ${item.decidedBy}` : ''}
                      {item.decidedAt ? ` on ${fmt(item.decidedAt)} ${fmtTime(item.decidedAt)}` : ''}
                      {item.adminNote ? ` — Note: "${item.adminNote}"` : ''}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {total > 0 && (
        <div className="tbl-foot eh-foot">
          <span>
            Showing <b>{`${currentPage * PER + 1}–${Math.min(total, (currentPage + 1) * PER)}`}</b> of <b>{total}</b> edit{total === 1 ? '' : 's'}
          </span>
          <div className="pager" style={{ margin: 0 }}>
            {pages > PAGE_WINDOW && (
              <button
                type="button"
                className="pg-wide"
                disabled={windowStart === 0}
                title="Previous 5 pages"
                onClick={() => goPage(Math.max(0, windowStart - PAGE_WINDOW))}
              >
                <i className="fa-solid fa-angles-left" /> Prev 5
              </button>
            )}
            <button
              type="button"
              disabled={currentPage === 0}
              title="Previous page"
              aria-label="Previous page"
              onClick={() => goPage(Math.max(0, currentPage - 1))}
            >
              <i className="fa-solid fa-chevron-left" />
            </button>
            {pageNumbers.map((i) => (
              <button
                key={i}
                type="button"
                className={i === currentPage ? 'on' : ''}
                onClick={() => goPage(i)}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={currentPage >= pages - 1}
              title="Next page"
              aria-label="Next page"
              onClick={() => goPage(Math.min(pages - 1, currentPage + 1))}
            >
              <i className="fa-solid fa-chevron-right" />
            </button>
            {pages > PAGE_WINDOW && (
              <button
                type="button"
                className="pg-wide"
                disabled={windowEnd >= pages}
                title="Next 5 pages"
                onClick={() => goPage(windowEnd)}
              >
                Next 5 <i className="fa-solid fa-angles-right" />
              </button>
            )}
          </div>
          <span className="eh-page-info">Page <b>{currentPage + 1}</b> of <b>{pages}</b></span>
        </div>
      )}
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
              key={previewPhoto.file}
              src={resolveMemberPhoto(previewPhoto.file)}
              onError={handleMemberPhotoError(previewPhoto.file)}
              alt={previewPhoto.label}
              style={{ maxWidth: '100%', maxHeight: '65vh', borderRadius: 12, objectFit: 'contain', background: '#f9ecea' }}
            />
          </div>
        )}
      </Modal>
    </section>
  );
}
