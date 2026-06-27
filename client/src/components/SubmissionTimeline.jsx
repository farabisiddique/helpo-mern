import { humanSize, isImage } from '../lib/files';

// Renders a list of attachments: image thumbnails open in a new tab, other
// files render as download chips.
export function AttachmentList({ items = [] }) {
  if (!items.length) return null;
  return (
    <div className="d-flex flex-wrap gap-2">
      {items.map((a, i) =>
        isImage(a.mime) ? (
          <a key={`${a.url}-${i}`} href={a.url} target="_blank" rel="noreferrer" title={a.name}>
            <img
              src={a.url}
              alt={a.name}
              style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd' }}
            />
          </a>
        ) : (
          <a
            key={`${a.url}-${i}`}
            href={a.url}
            target="_blank"
            rel="noreferrer"
            download
            className="btn btn-outline-dark btn-sm d-inline-flex align-items-center gap-1"
          >
            <i className="bi bi-paperclip"></i> {a.name}{' '}
            <span className="tiny text-muted">{humanSize(a.size)}</span>
          </a>
        )
      )}
    </div>
  );
}

function SubmissionCard({ s }) {
  const delivery = s.type === 'delivery';
  return (
    <div className={`border rounded-3 p-3 ${delivery ? 'bg-white' : 'bg-light'}`}>
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1">
        <div className="d-flex align-items-center gap-2">
          <span className={`badge ${delivery ? 'bg-dark' : 'bg-warning text-dark'}`}>
            <i className={`bi ${delivery ? 'bi-box-arrow-up' : 'bi-arrow-counterclockwise'} me-1`}></i>
            {delivery ? 'Work delivered' : 'Revision requested'}
          </span>
          <span className="small fw-semibold">{s.authorId?.name || 'User'}</span>
        </div>
        <span className="tiny text-muted">{new Date(s.createdAt).toLocaleString()}</span>
      </div>
      {s.text && <p className="mb-2" style={{ whiteSpace: 'pre-wrap' }}>{s.text}</p>}
      <AttachmentList items={s.attachments} />
    </div>
  );
}

export default function SubmissionTimeline({ submissions = [] }) {
  if (!submissions.length) return null;
  return (
    <section className="mt-4">
      <h3 className="fontInter fw-bold">Work timeline</h3>
      <div className="d-flex flex-column gap-3 mt-3">
        {submissions.map((s) => (
          <SubmissionCard key={s._id} s={s} />
        ))}
      </div>
    </section>
  );
}
