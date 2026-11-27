import { Link } from 'react-router-dom';
import { Kv, Ring, VerifyList } from './ui';
import { completion, completionItems, fmt, ft } from '../lib/utils';

export const BASE_TABS = [['basic', 'fa-solid fa-user', 'Basic Details'], ['edu', 'fa-solid fa-graduation-cap', 'Education & Career'], ['fam', 'fa-solid fa-people-roof', 'Family Details'], ['pref', 'fa-regular fa-heart', 'Preferences']];

export function ProfileHeader({ m, children, highlightKey }) {
  return (
    <>
      <h2 className="p-name">{m.name} <i className="fa-solid fa-shield-heart verified-ico" /></h2>
      <div className="p-meta"><span>{m.age} Years</span><span>Roman Catholic</span><span>{m.maritalStatus}</span></div>
      {children}
      <div id="pf-quote" className={'quote-band' + (highlightKey === 'quote' ? ' pf-pending-highlight' : '')} style={{ fontSize: 19 }}>“{m.quote}”</div>
    </>
  );
}

export function Tabs({ tabs, tab, setTab }) {
  return (
    <div className="tabs">
      {tabs.map(([id, ic, label]) => <button key={id} className={'tab' + (tab === id ? ' active' : '')} onClick={() => setTab(id)}><i className={ic} />{label}</button>)}
    </div>
  );
}

const pendingVal = (val, isHighlighted) => val || (isHighlighted ? <span className="pending-tag">Pending</span> : '—');

export function TabPanel({ m, tab, highlightKey }) {
  const f = m.family || {}, pr = m.preferences || {};
  if (tab === 'basic') return (<><h3 className="pane-title"><i className="fa-solid fa-user" />Basic Details</h3>
    <div className="kv-cols" style={{ marginTop: 4 }}><div>
      <Kv id="pf-dob" highlight={highlightKey === 'dob'} icon="fa-regular fa-calendar" k="Date of Birth">{m.dob ? `${fmt(m.dob)} (${m.age} Years)` : pendingVal('', highlightKey === 'dob')}</Kv>
      <Kv id="pf-diocese" highlight={highlightKey === 'diocese'} icon="fa-solid fa-church" k="Diocese">{pendingVal(m.diocese, highlightKey === 'diocese')}</Kv>
      <Kv id="pf-parish" highlight={highlightKey === 'parish'} icon="fa-solid fa-house-chimney" k="Parish">{pendingVal(m.parish, highlightKey === 'parish')}</Kv>
      <Kv icon="fa-solid fa-people-group" k="Community">{m.community || '—'}</Kv>
      <Kv icon="fa-regular fa-comment-dots" k="Mother Tongue">{m.motherTongue || '—'}</Kv>
      <Kv id="pf-languages" highlight={highlightKey === 'languages'} icon="fa-solid fa-language" k="Languages">{pendingVal(m.languages, highlightKey === 'languages')}</Kv>
    </div><div>
      <Kv icon="fa-regular fa-heart" k="Marital Status">{m.maritalStatus || '—'}</Kv>
      <Kv id="pf-height" highlight={highlightKey === 'height'} icon="fa-solid fa-person" k="Height">{m.height ? `${m.height} cm (${ft(m.height)})` : pendingVal('', highlightKey === 'height')}</Kv>
      <Kv id="pf-weight" highlight={highlightKey === 'weight'} icon="fa-solid fa-weight-scale" k="Weight">{m.weight ? m.weight + ' kg' : pendingVal('', highlightKey === 'weight')}</Kv>
      <Kv id="pf-bloodGroup" highlight={highlightKey === 'bloodGroup'} icon="fa-solid fa-droplet" k="Blood Group">{pendingVal(m.bloodGroup, highlightKey === 'bloodGroup')}</Kv>
      <Kv id="pf-location" highlight={highlightKey === 'location'} icon="fa-solid fa-location-dot" k="Current Location">{pendingVal(m.location, highlightKey === 'location')}</Kv>
      <Kv icon="fa-solid fa-briefcase" k="Profession">{m.job || '—'}</Kv>
    </div></div></>);
  if (tab === 'edu') return (<><h3 className="pane-title"><i className="fa-solid fa-graduation-cap" />Education &amp; Career</h3>
    <div className="kv-cols"><div>
      <Kv id="pf-education" highlight={highlightKey === 'education'} icon="fa-solid fa-graduation-cap" k="Qualification">{pendingVal(m.education, highlightKey === 'education')}</Kv>
      <Kv icon="fa-solid fa-layer-group" k="Category">{m.eduGroup || '—'}</Kv>
    </div><div>
      <Kv id="pf-job" highlight={highlightKey === 'job'} icon="fa-solid fa-briefcase" k="Profession">{pendingVal(m.job, highlightKey === 'job')}</Kv>
      <Kv id="pf-employer" highlight={highlightKey === 'employer'} icon="fa-solid fa-building" k="Employer">{pendingVal(m.employer, highlightKey === 'employer')}</Kv>
      <Kv id="pf-income" highlight={highlightKey === 'income'} icon="fa-solid fa-indian-rupee-sign" k="Annual Income">{pendingVal(m.income, highlightKey === 'income')}</Kv>
    </div></div></>);
  if (tab === 'fam') return (<><h3 className="pane-title"><i className="fa-solid fa-people-roof" />Family Details</h3>
    <div className="kv-cols"><div>
      <Kv id="pf-father" highlight={highlightKey === 'father'} icon="fa-solid fa-user-tie" k="Father">{pendingVal(f.father, highlightKey === 'father')}</Kv>
      <Kv id="pf-mother" highlight={highlightKey === 'mother'} icon="fa-solid fa-user" k="Mother">{pendingVal(f.mother, highlightKey === 'mother')}</Kv>
      <Kv icon="fa-solid fa-house" k="Family Type">{f.type || '—'}</Kv>
    </div><div>
      <Kv id="pf-brothers" highlight={highlightKey === 'brothers'} icon="fa-solid fa-person" k="Brothers">{pendingVal(f.brothers, highlightKey === 'brothers')}</Kv>
      <Kv id="pf-sisters" highlight={highlightKey === 'sisters'} icon="fa-solid fa-person-dress" k="Sisters">{pendingVal(f.sisters, highlightKey === 'sisters')}</Kv>
      <Kv icon="fa-solid fa-location-dot" k="Native Place">{f.native || m.place || '—'}</Kv>
    </div></div></>);
  if (tab === 'pref') return (<><h3 className="pane-title"><i className="fa-regular fa-heart" />Partner Preferences</h3>
    <div className="kv-cols"><div>
      <Kv icon="fa-solid fa-cake-candles" k="Age">{pr.ageMin ? `${pr.ageMin} – ${pr.ageMax} Years` : 'Any'}</Kv>
      <Kv icon="fa-solid fa-ruler-vertical" k="Height">{pr.heightMin ? `${pr.heightMin} – ${pr.heightMax} cm` : 'Any'}</Kv>
      <Kv icon="fa-solid fa-graduation-cap" k="Education">{pr.education || 'Any'}</Kv>
    </div><div>
      <Kv icon="fa-solid fa-location-dot" k="Location">{pr.location || 'Any'}</Kv>
      <Kv icon="fa-solid fa-people-group" k="Community">{m.community || '—'}</Kv>
      <Kv id="pf-interests" highlight={highlightKey === 'interests'} icon="fa-solid fa-star" k="Interests">{(m.interests || []).length ? m.interests.join(', ') : pendingVal('', highlightKey === 'interests')}</Kv>
    </div></div></>);
  return null;
}

export function SideCards({ m, self, extra, onCompletionClick }) {
  const p = completion(m);
  const pending = completionItems(m).filter((i) => !i.done);
  const subText = self
    ? (pending.length === 0 ? '100% Complete!' : pending.length === 1 ? `1 pending: ${pending[0].label}` : `${pending.length} pending fields`)
    : (p >= 90 ? 'Excellent!' : p >= 75 ? 'Great! Almost there.' : 'Add more details');

  return (
    <aside className="side-stack">
      <div className="card"><h3 className="card-title"><i className="fa-regular fa-user" />Profile Completion</h3>
        {self && onCompletionClick ? (
          <button type="button" className="completion" onClick={() => onCompletionClick(pending)} title={pending.length ? 'Click to view pending fields' : 'Profile is complete'}>
            <Ring p={p} />
            <div><b>Profile Completion</b><small style={pending.length ? { color: '#b45309' } : undefined}>{subText}</small></div>
            <i className="fa-solid fa-chevron-right" />
          </button>
        ) : (
          <Link className="completion" to={self ? '/my-profile' : `/profile/${m.id}/details`}>
            <Ring p={p} />
            <div><b>Profile Completion</b><small>{subText}</small></div>
            <i className="fa-solid fa-chevron-right" />
          </Link>
        )}
      </div>
      {extra}
      <div className="card"><h3 className="card-title"><i className="fa-solid fa-shield-halved" />Verification Status</h3><VerifyList idType={m.idProof?.type || 'ID proof'} /></div>
    </aside>
  );
}
