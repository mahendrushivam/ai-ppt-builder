-- The queries the Phase 3 routes need, against example_data.sql. Each is scoped by user_id.
\set me '''00000000-0000-0000-0000-0000000000a1'''

-- GET /api/documents: one page of the list, newest first, keyset-paged (no OFFSET), metadata only (no doc JSON).
SELECT id, title, excerpt, word_count, page_estimate, version, updated_at
FROM documents WHERE user_id = :me
ORDER BY updated_at DESC, id DESC LIMIT 12;
-- … the next page starts after the last row: (updated_at, id) < (:last_updated_at, :last_id)
SELECT id FROM documents WHERE user_id = :me AND (updated_at, id) < (now(), 'doc_zzzzzzzzzzzz')
ORDER BY updated_at DESC, id DESC LIMIT 12;

-- Search titles and text (the list's search box). 'simple' matches Hindi as typed.
SELECT id, title, ts_rank(search, q) AS rank
FROM documents, websearch_to_tsquery('simple', 'revenue quarter') AS q
WHERE user_id = :me AND search @@ q ORDER BY rank DESC, updated_at DESC LIMIT 12;
SELECT id FROM documents, websearch_to_tsquery('simple', 'राजस्व') AS q WHERE user_id = :me AND search @@ q;

-- PUT /api/documents/:id with baseVersion 36: saved only if nobody saved since (optimistic versioning, as for decks).
UPDATE documents SET version = version + 1, updated_at = now(), updated_by = :me, last_edit_source = 'manual'
WHERE id = 'doc_q3review0001' AND user_id = :me AND version = 36 RETURNING version;

-- The same save, in the same transaction, rewrites the document's asset list from the validated document.
BEGIN;
DELETE FROM document_assets WHERE document_id = 'doc_q3review0001'
  AND asset_id <> ALL (ARRAY['asset_workshop00000001', 'asset_chartexport00001']);
INSERT INTO document_assets (document_id, asset_id, user_id)
SELECT 'doc_q3review0001', a.id, a.user_id FROM assets a
WHERE a.user_id = :me AND a.id = ANY (ARRAY['asset_workshop00000001', 'asset_chartexport00001'])
ON CONFLICT DO NOTHING;
COMMIT;

-- GET /api/assets/:id: the bytes only for their owner (another user's asset looks missing).
SELECT mime_type, byte_size, bytes FROM assets WHERE id = 'asset_workshop00000001' AND user_id = :me;

-- Upload quota (200 MB per user, checked before insert).
SELECT coalesce(sum(byte_size), 0) AS used_bytes FROM assets WHERE user_id = :me;

-- Retention job: assets no document uses, older than 24 h (another tab may have just inserted one).
DELETE FROM assets a WHERE a.created_at < now() - interval '24 hours'
  AND NOT EXISTS (SELECT 1 FROM document_assets da WHERE da.asset_id = a.id) RETURNING a.id;

-- POST /api/documents/:id/pdf: rate limit (10 per user per 10 minutes), then queue. A second Export while one is
-- active hits the unique index; the route then returns the active export instead.
SELECT count(*) FILTER (WHERE created_at > now() - interval '10 minutes') AS recent FROM pdf_exports WHERE user_id = :me;

-- Worker: claim the oldest queued export (safe with several workers).
UPDATE pdf_exports SET status = 'running', started_at = now(), heartbeat_at = now(),
  document_version = (SELECT version FROM documents d WHERE d.id = pdf_exports.document_id)
WHERE id = (SELECT id FROM pdf_exports WHERE status = 'queued' ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1)
RETURNING id, document_id, document_version;

-- Worker: finish — the file and the result in one transaction.
BEGIN;
INSERT INTO pdf_export_files (export_id, bytes) VALUES ('50000000-0000-0000-0000-000000000003', '\x255044462d312e37');
UPDATE pdf_exports SET status = 'succeeded', page_count = 1, byte_size = 8, duration_ms = 900, finished_at = now()
WHERE id = '50000000-0000-0000-0000-000000000003' AND status = 'running' RETURNING status;
COMMIT;

-- Browser: GET /api/pdf-exports/:id (polls), then /file — only the owner, only while the file is kept.
SELECT e.status, e.page_count, f.bytes IS NOT NULL AS downloadable
FROM pdf_exports e LEFT JOIN pdf_export_files f ON f.export_id = e.id AND f.expires_at > now()
WHERE e.id = '50000000-0000-0000-0000-000000000003' AND e.user_id = :me;

-- Sweep: a running export whose worker stopped (no heartbeat for 60 s) fails with a reason.
UPDATE pdf_exports SET status = 'failed', error = 'The PDF worker stopped. Try again.', finished_at = now()
WHERE status = 'running' AND heartbeat_at < now() - interval '60 seconds';

-- Retention job: files after an hour, log rows after their expiry.
DELETE FROM pdf_export_files WHERE expires_at < now();
DELETE FROM pdf_exports WHERE expires_at < now();
