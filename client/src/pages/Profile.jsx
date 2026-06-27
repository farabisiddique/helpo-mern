import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Tab, Tabs } from 'react-bootstrap';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Money } from '../context/CurrencyContext';
import { Stars } from '../components/Stars';

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase() || '').join('') || '?';
}

export default function Profile() {
  const { id } = useParams();
  const { user: viewer } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [catMap, setCatMap] = useState({});
  const [skillMap, setSkillMap] = useState({});

  const load = useCallback(async () => {
    try {
      const res = await api(`/users/${id}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Resolve slug → name for public Categories + Skills. Pending tags (proposed
  // but unapproved) won't be in here, so they get filtered out of the public
  // profile — by design.
  useEffect(() => {
    Promise.all([
      fetch('/api/categories').then((r) => r.json()).catch(() => ({ categories: [] })),
      fetch('/api/skills').then((r) => r.json()).catch(() => ({ skills: [] })),
    ]).then(([cats, sks]) => {
      const cmap = {};
      for (const c of (cats.categories || [])) cmap[c.slug] = c.name;
      setCatMap(cmap);
      const smap = {};
      for (const s of (sks.skills || [])) smap[s.slug] = s.name;
      setSkillMap(smap);
    });
  }, []);

  if (error) return <div className="page-container"><div className="alert alert-danger">{error}</div></div>;
  if (!data) return <div className="page-container"><p className="text-muted">Loading…</p></div>;

  const { user, stats } = data;
  const isMe = viewer && viewer.id === user.id;

  return (
    <div className="profilePageBg">
      <div className="profileDiv">
        <div className="profileTop">
          {user.coverUrl
            ? <img src={user.coverUrl} alt="" />
            : <div style={{ width: '100%', height: '100%' }} />}
        </div>

        <div className="profileBottom">
          <aside className="profilePane">
            <div className="proPicInfoCont">
              <div className="proPic">
                {user.avatarUrl ? <img src={user.avatarUrl} alt={user.name} /> : <span>{initials(user.name)}</span>}
                {/* {user.designation && <div className="profType">Helper</div>} */}
              </div>

              <h3 className="profName mt-4">{user.name}</h3>
              {user.designation && <h5 className="profDsg">{user.designation}</h5>}

              <div className="profRateReviewCont mt-1">
                <span className="fw-semibold">{stats.avgRating ? stats.avgRating.toFixed(2) : '—'}</span>
                <Stars value={stats.avgRating} />
                <span className="text-muted small">({stats.reviews})</span>
              </div>

              {isMe ? (
                <Link to="/profile/edit" className="btn blackBtn w-100 mt-3">Edit profile</Link>
              ) : (
                <>
                  <button className="btn btn-primary w-100 mt-3" disabled title="Coming soon">Follow</button>
                  <button className="btn btn-outline-dark w-100 mt-2" disabled title="Coming soon">Message</button>
                </>
              )}

              {user.bio && (
                <div className="w-100 mt-4">
                  <h5>About</h5>
                  <p className="small">{user.bio}</p>
                </div>
              )}

              <table className="table mt-3 mb-3">
                <tbody>
                  <tr><td className="ps-0">Helped In</td><td className="text-end">{stats.helpedDone} task{stats.helpedDone === 1 ? '' : 's'}</td></tr>
                  <tr><td className="ps-0">Active as helper</td><td className="text-end">{stats.helpedActive}</td></tr>
                  <tr><td className="ps-0">Sought help</td><td className="text-end">{stats.soughtDone + stats.soughtActive}</td></tr>
                  <tr><td className="ps-0">Reviews</td><td className="text-end">{stats.reviews}</td></tr>
                  {user.location && <tr><td className="ps-0">Location</td><td className="text-end">{user.location}</td></tr>}
                </tbody>
              </table>

              {user.categories?.length > 0 && (
                <div className="profSkills w-100 mb-3">
                  <h5 className="mb-2">Categories</h5>
                  <div className="d-flex flex-wrap gap-2">
                    {user.categories
                      .filter((slug) => catMap[slug])  // hide pending/unknown from public profile
                      .map((slug) => (
                        <Link
                          key={slug}
                          to={`/helpers?category=${encodeURIComponent(slug)}`}
                          className="btn btn-outline-dark btn-sm profSkillSpan"
                        >
                          {catMap[slug]}
                        </Link>
                      ))}
                  </div>
                </div>
              )}

              {user.skills?.length > 0 && (
                <div className="profSkills w-100 mb-3">
                  <h5 className="mb-2">Skills</h5>
                  <div className="d-flex flex-wrap gap-2">
                    {user.skills.map((slug) => (
                      <Link
                        key={slug}
                        to={`/helpers?skill=${encodeURIComponent(slug)}`}
                        className="btn btn-outline-dark btn-sm profSkillSpan"
                      >
                        {skillMap[slug] || slug}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {hasAnySocial(user.socials) && (
                <div className="profSocial w-100 mt-2">
                  <h5 className="mb-2">Socials</h5>
                  <div className="profSocialIconCont">
                    {user.socials.facebook  && <a href={user.socials.facebook}  target="_blank" rel="noreferrer" className="profSocialBox"><i className="bi bi-facebook"></i></a>}
                    {user.socials.instagram && <a href={user.socials.instagram} target="_blank" rel="noreferrer" className="profSocialBox"><i className="bi bi-instagram"></i></a>}
                    {user.socials.linkedin  && <a href={user.socials.linkedin}  target="_blank" rel="noreferrer" className="profSocialBox"><i className="bi bi-linkedin"></i></a>}
                    {user.socials.twitter   && <a href={user.socials.twitter}   target="_blank" rel="noreferrer" className="profSocialBox"><i className="bi bi-twitter"></i></a>}
                  </div>
                </div>
              )}
            </div>
          </aside>

          <section className="profileGallery">
            <Tabs defaultActiveKey="reviews" className="profileTabBtnCont border-0 mb-3">
              <Tab eventKey="reviews" title={`Reviews${stats.reviews ? ` (${stats.reviews})` : ''}`} tabClassName="profileTabBtn">
                <ReviewsPanel userId={user.id} />
              </Tab>
              <Tab eventKey="portfolio" title={`Portfolio${user.portfolio?.length ? ` (${user.portfolio.length})` : ''}`} tabClassName="profileTabBtn">
                <PortfolioPanel items={user.portfolio || []} />
              </Tab>
              <Tab eventKey="helpdone" title="Help Done" tabClassName="profileTabBtn">
                <HelpListPanel userId={user.id} kind="done" />
              </Tab>
              <Tab eventKey="helpreceived" title="Help Received" tabClassName="profileTabBtn">
                <HelpListPanel userId={user.id} kind="received" />
              </Tab>
            </Tabs>
          </section>
        </div>
      </div>
    </div>
  );
}

function hasAnySocial(socials) {
  return socials && (socials.facebook || socials.instagram || socials.linkedin || socials.twitter);
}

function ReviewsPanel({ userId }) {
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/users/${userId}/reviews`)
      .then((data) => setReviews(data.reviews))
      .catch((e) => setError(e.message));
  }, [userId]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!reviews) return <p className="text-muted">Loading…</p>;
  if (reviews.length === 0) {
    return (
      <div className="bg-white rounded-3 p-4">
        <div className="empty-card">
          <h3>No reviews yet</h3>
          <p>Reviews appear here after a verified order.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      {reviews.map((r) => (
        <div key={r._id} className="bg-white border rounded-3 p-3">
          <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
            <div className="d-flex align-items-center gap-2">
              <div
                className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center"
                style={{ width: 36, height: 36, fontSize: 13, fontWeight: 600 }}
              >
                {(r.reviewerId.name || '?').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <Link to={`/users/${r.reviewerId._id}`} className="fw-bold text-dark">
                  {r.reviewerId.name}
                </Link>
                {r.reviewerId.designation && <div className="tiny text-muted">{r.reviewerId.designation}</div>}
              </div>
            </div>
            <Stars value={r.rating} />
          </div>
          {r.text && <p className="small mt-2 mb-1" style={{ whiteSpace: 'pre-wrap' }}>{r.text}</p>}
          {r.orderId && (
            <Link to={`/orders/${r.orderId._id}`} className="tiny text-muted">
              on "{r.orderId.title}"
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}

function PortfolioPanel({ items }) {
  const [lightbox, setLightbox] = useState(null);

  if (!items || items.length === 0) {
    return (
      <div className="bg-white rounded-3 p-4">
        <div className="empty-card">
          <h3>No portfolio yet</h3>
          <p>Work samples will show up here once they're added in profile settings.</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 12,
        }}
      >
        {items.map((url, idx) => (
          <button
            key={`${url}-${idx}`}
            type="button"
            onClick={() => setLightbox(url)}
            style={{
              padding: 0,
              border: '1px solid #ddd',
              borderRadius: 8,
              overflow: 'hidden',
              aspectRatio: '1 / 1',
              background: '#f3f3f5',
              cursor: 'zoom-in',
            }}
          >
            <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </button>
        ))}
      </div>

      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000,
            cursor: 'zoom-out',
            padding: 24,
          }}
        >
          <img
            src={lightbox}
            alt=""
            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8 }}
          />
        </div>
      )}
    </>
  );
}

function HelpListPanel({ userId, kind }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/users/${userId}/orders/${kind}`)
      .then((data) => setOrders(data.orders))
      .catch((e) => setError(e.message));
  }, [userId, kind]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!orders) return <p className="text-muted">Loading…</p>;
  if (orders.length === 0) {
    return (
      <div className="bg-white rounded-3 p-4">
        <div className="empty-card">
          <h3>{kind === 'done' ? 'No completed help yet' : 'No orders posted yet'}</h3>
          <p>{kind === 'done' ? 'Their finished and verified jobs will show here.' : 'Their posted orders will show here.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="d-flex flex-column gap-3">
      {orders.map((o) => (
        <Link key={o._id} to={`/orders/${o._id}`} className="order-card">
          <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
            <h5 className="fw-bold m-0">{o.title}</h5>
            <span className={`status-pill ${o.status}`}>{o.status.replace('_', ' ')}</span>
          </div>
          <div className="small text-muted mt-2">
            {o.category && <>{o.category} · </>}
            {kind === 'done' && o.seekerId?.name && <>posted by {o.seekerId.name}</>}
            {kind === 'received' && o.helperId?.name && <>helped by {o.helperId.name}</>}
            {o.agreedCommission != null && <> · <Money usd={o.agreedCommission} /></>}
          </div>
        </Link>
      ))}
    </div>
  );
}
