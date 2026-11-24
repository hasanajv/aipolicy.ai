// Record pages read their id from ?id=; this mounts the confirmed cross-database links of that record (RelatedRecords).
// Shown since the owner's approval of 24 Nov 2026 (intelligence.json related.showOnListedPages); nothing until a link is confirmed.
import { useEffect, useState } from 'preact/hooks';
import RelatedRecords from './RelatedRecords.jsx';

export default function RelatedFromQuery({ type }) {
  const [id, setId] = useState(null);
  useEffect(() => { setId(new URLSearchParams(window.location.search).get('id')); }, []);
  return id ? <RelatedRecords type={type} id={id} /> : null;
}
