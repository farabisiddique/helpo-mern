import { useEffect, useMemo, useState } from 'react';
import CreatableSelect from 'react-select/creatable';
import { api } from '../api/client';

/**
 * Searchable multi-select bound to one of the admin-managed tag collections
 * (Categories or Skills). Both use the same API shape so this component is
 * generic over them — pass `basePath` plus the `listKey` the API uses on its
 * response objects ("categories" or "skills").
 *
 * - Options come from GET <basePath> (active + approved only).
 * - Typing a value not in the list reveals "Add … (request approval)" which
 *   POSTs to <basePath> with `{ name }`. The server creates a pending tag and
 *   returns it; we attach the slug to the user's current selection so they can
 *   save it on their profile. Pending tags show with a yellow chip and a
 *   "(pending review)" suffix until an admin approves.
 * - Value is an array of slugs (controlled prop), so it slots straight into
 *   `User.categories` / `User.skills` as `[String]`.
 */
export default function TagMultiSelect({
  basePath,
  listKey,
  itemKey,
  value = [],
  onChange,
  placeholder,
  disabled,
  emptyHint,
}) {
  const [options, setOptions] = useState([]);
  const [pendingMap, setPendingMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api${basePath}`).then((r) => r.json()),
      value.length > 0
        ? api(`${basePath}/mine?slugs=${encodeURIComponent(value.join(','))}`)
        : Promise.resolve({ [listKey]: [] }),
    ])
      .then(([pub, mine]) => {
        if (cancelled) return;
        setOptions((pub[listKey] || []).map((c) => ({ value: c.slug, label: c.name })));
        const map = {};
        for (const c of (mine[listKey] || [])) {
          map[c.slug] = { name: c.name, pending: !!c.pending };
        }
        setPendingMap(map);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePath, listKey]);

  const selectedValue = useMemo(() => {
    return value.map((slug) => {
      const known = options.find((o) => o.value === slug);
      if (known) return known;
      const meta = pendingMap[slug];
      if (meta) {
        return { value: slug, label: meta.name + (meta.pending ? ' (pending review)' : '') };
      }
      return { value: slug, label: slug };
    });
  }, [value, options, pendingMap]);

  function onSelectChange(next) {
    onChange((next || []).map((o) => o.value));
  }

  async function onCreate(rawName) {
    const name = rawName.trim();
    if (!name) return;
    setError(null);
    try {
      const res = await api(basePath, { method: 'POST', body: { name } });
      const created = res[itemKey];
      setPendingMap((m) => ({ ...m, [created.slug]: { name: created.name, pending: !!created.pending } }));
      if (!created.pending) {
        setOptions((o) => o.some((x) => x.value === created.slug) ? o : [...o, { value: created.slug, label: created.name }]);
      }
      if (!value.includes(created.slug)) onChange([...value, created.slug]);
    } catch (err) {
      setError(err.message);
    }
  }

  const styles = {
    control: (base, state) => ({
      ...base,
      minHeight: 42,
      borderColor: state.isFocused ? '#111' : '#ced4da',
      boxShadow: state.isFocused ? '0 0 0 0.2rem rgba(0,0,0,0.08)' : 'none',
      ':hover': { borderColor: '#111' },
    }),
    multiValue: (base, state) => {
      const slug = state.data?.value;
      const isPending = pendingMap[slug]?.pending;
      return {
        ...base,
        background: isPending ? '#fff3cd' : '#f1f3f5',
        borderRadius: 6,
      };
    },
    multiValueLabel: (base) => ({ ...base, fontSize: '0.85rem', padding: '3px 6px' }),
    placeholder: (base) => ({ ...base, color: '#6c757d' }),
  };

  return (
    <div>
      <CreatableSelect
        isMulti
        isDisabled={disabled || loading}
        options={options}
        value={selectedValue}
        onChange={onSelectChange}
        onCreateOption={onCreate}
        placeholder={loading ? 'Loading…' : (placeholder || 'Type to search, or add new…')}
        styles={styles}
        formatCreateLabel={(input) => (
          <span><i className="bi bi-plus-circle me-1"></i> Add "<strong>{input}</strong>" (request admin approval)</span>
        )}
        noOptionsMessage={() => 'No matches — type to suggest a new one.'}
        classNamePrefix="tag-select"
      />
      {error && <div className="alert alert-danger py-2 mt-2 mb-0 small">{error}</div>}
      {emptyHint && (
        <div className="tiny text-muted mt-1">{emptyHint}</div>
      )}
    </div>
  );
}
