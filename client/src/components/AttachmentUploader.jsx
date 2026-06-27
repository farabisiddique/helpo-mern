import { useState } from 'react';
import { api } from '../api/client';
import { humanSize } from '../lib/files';

const MAX = 12;

// Multi-file uploader. Uploads each file to /uploads/file and reports the
// resulting attachment metadata up via onChange. `value` is the current list.
export default function AttachmentUploader({ value = [], onChange }) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState(null);

  async function onFiles(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setErr(null);

    const remaining = MAX - value.length;
    if (remaining <= 0) {
      setErr(`Up to ${MAX} files.`);
      e.target.value = '';
      return;
    }
    const toUpload = files.slice(0, remaining);

    setUploading(true);
    try {
      const uploaded = await Promise.all(
        toUpload.map((f) => {
          const fd = new FormData();
          fd.append('file', f);
          return api('/uploads/file', { method: 'POST', body: fd });
        })
      );
      onChange([...value, ...uploaded]);
    } catch (er) {
      setErr(er.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  function removeAt(i) {
    onChange(value.filter((_, idx) => idx !== i));
  }

  return (
    <div>
      {value.length > 0 && (
        <ul className="list-group mb-2">
          {value.map((a, i) => (
            <li key={`${a.url}-${i}`} className="list-group-item d-flex justify-content-between align-items-center py-2">
              <span className="text-truncate">
                <i className="bi bi-paperclip me-1"></i>{a.name}{' '}
                <span className="text-muted tiny">{humanSize(a.size)}</span>
              </span>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => removeAt(i)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="file"
        multiple
        className="form-control"
        onChange={onFiles}
        disabled={uploading || value.length >= MAX}
      />
      <div className="tiny text-muted mt-1">
        Up to {MAX} files, 25 MB each. Images, PDFs, Office docs, archives, text.
      </div>
      {uploading && <span className="small text-muted">Uploading…</span>}
      {err && <div className="alert alert-danger py-2 mt-2 mb-0">{err}</div>}
    </div>
  );
}
