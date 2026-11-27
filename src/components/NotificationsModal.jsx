import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { fmtShort } from '../lib/utils';
import { Modal } from './ui';

const NOTE_ICON = {
  approved: 'fa-solid fa-circle-check',
  hold: 'fa-solid fa-circle-pause',
  renewal: 'fa-regular fa-bell',
  renewed: 'fa-solid fa-rotate'
};

export default function NotificationsModal({ open, onClose, summary, refreshSummary }) {
  const nav = useNavigate();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    api.getMyProfile()
      .then((m) => {
        if (!alive) return;
        setNotes(Array.isArray(m?.notifications) ? m.notifications : []);
      })
      .catch(() => {
        if (alive) setNotes([]);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [open]);

  const unreadMessages = summary?.unread || 0;
  const likedMe = summary?.likedMe || 0;
  const unreadNotices = notes.filter((n) => !n.read).length;
  const totalCount = unreadMessages + likedMe + (summary?.notices || 0);

  const go = (to) => {
    onClose();
    nav(to);
  };

  const markRead = async () => {
    setMarking(true);
    try {
      await api.markNotificationsRead();
      setNotes((prev) => prev.map((n) => ({ ...n, read: true })));
      refreshSummary?.();
    } catch {
      // ignore
    } finally {
      setMarking(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} width={500}>
      <div className="notif-modal">
        <div className="notif-m-head">
          <div className="notif-m-title">
            <i className="fa-regular fa-bell" />
            <h3>Notifications</h3>
            {totalCount > 0 && <span className="notif-m-badge">{totalCount}</span>}
          </div>
          <button type="button" className="notif-m-close" onClick={onClose} aria-label="Close notifications" title="Close">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="notif-m-body">
          {(unreadMessages > 0 || likedMe > 0) && (
            <div className="notif-m-quick">
              {unreadMessages > 0 && (
                <button type="button" className="notif-m-item action" onClick={() => go('/chat')}>
                  <span className="notif-m-ico msg"><i className="fa-regular fa-comments" /></span>
                  <div className="notif-m-txt">
                    <b>{unreadMessages} Unread Message{unreadMessages === 1 ? '' : 's'}</b>
                    <small>Tap to open your conversations</small>
                  </div>
                  <i className="fa-solid fa-chevron-right notif-m-arr" />
                </button>
              )}
              {likedMe > 0 && (
                <button type="button" className="notif-m-item action" onClick={() => go('/match')}>
                  <span className="notif-m-ico heart"><i className="fa-solid fa-heart" /></span>
                  <div className="notif-m-txt">
                    <b>{likedMe} Member{likedMe === 1 ? '' : 's'} Liked Your Profile</b>
                    <small>Tap to view matches and interests</small>
                  </div>
                  <i className="fa-solid fa-chevron-right notif-m-arr" />
                </button>
              )}
            </div>
          )}

          <div className="notif-m-sec">
            <span>From the Office</span>
            {unreadNotices > 0 && (
              <button type="button" className="notif-m-mark" disabled={marking} onClick={markRead}>
                <i className="fa-solid fa-check-double" /> {marking ? 'Marking…' : 'Mark all read'}
              </button>
            )}
          </div>

          {loading ? (
            <div className="notif-m-empty">
              <i className="fa-solid fa-spinner fa-spin" />
              <p>Loading notifications…</p>
            </div>
          ) : notes.length > 0 ? (
            <ul className="notif-m-list">
              {notes.map((n, idx) => (
                <li key={n.id || idx} className={'notif-m-item' + (!n.read ? ' unread' : '')}>
                  <span className="notif-m-ico">
                    <i className={NOTE_ICON[n.type] || 'fa-regular fa-envelope'} />
                  </span>
                  <div className="notif-m-txt">
                    <p>{n.text}</p>
                    {n.at && <small>{fmtShort(n.at)}</small>}
                  </div>
                  {!n.read && <span className="notif-m-dot" title="Unread" />}
                </li>
              ))}
            </ul>
          ) : (
            <div className="notif-m-empty">
              <i className="fa-regular fa-bell-slash" />
              <p>{unreadMessages > 0 || likedMe > 0 ? 'No office notices yet.' : 'You have no notifications right now.'}</p>
            </div>
          )}
        </div>

        <div className="notif-m-foot">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => go('/my-profile')}>
            <i className="fa-regular fa-user" /> My Profile
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
