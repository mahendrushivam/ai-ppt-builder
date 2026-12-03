-- Negative tests: every statement must FAIL. Run after example_data.sql. Same helper as the Phase 1 and 2 tests, plus
-- SET CONSTRAINTS ALL IMMEDIATE so a deferred foreign key fails inside the test instead of at commit.
CREATE OR REPLACE FUNCTION expect_fail(label text, stmt text) RETURNS void AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
    SET CONSTRAINTS ALL IMMEDIATE;  -- check deferred constraints (document_assets → assets) now, not at commit
  EXCEPTION WHEN others THEN
    RAISE NOTICE 'ok   % → %', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL % — statement was accepted', label;
END $$ LANGUAGE plpgsql;

-- documents
SELECT expect_fail('document id in the wrong format',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('deck_abcdefabcdef', '00000000-0000-0000-0000-0000000000a1', '{"id":"deck_abcdefabcdef","title":"x"}')$q$);
SELECT expect_fail('doc JSON for another id',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', '{"id":"doc_bbbbbbbbbbbb","title":"x"}')$q$);
SELECT expect_fail('doc JSON that is not an object',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', '[]')$q$);
SELECT expect_fail('document without a title',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', '{"id":"doc_aaaaaaaaaaaa"}')$q$);
SELECT expect_fail('empty title',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', '{"id":"doc_aaaaaaaaaaaa","title":"   "}')$q$);
SELECT expect_fail('title over 200 characters',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', jsonb_build_object('id', 'doc_aaaaaaaaaaaa', 'title', repeat('t', 201)))$q$);
SELECT expect_fail('document over 2 MB',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_aaaaaaaaaaaa', '00000000-0000-0000-0000-0000000000a1', jsonb_build_object('id', 'doc_aaaaaaaaaaaa', 'title', 'Big', 'content', repeat('x', 2000001)))$q$);
SELECT expect_fail('writing the generated title',
  $q$UPDATE documents SET title = 'Renamed' WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('writing the generated search vector',
  $q$UPDATE documents SET search = to_tsvector('simple', 'x') WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('negative version',
  $q$UPDATE documents SET version = -1 WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('unknown edit source',
  $q$UPDATE documents SET last_edit_source = 'import' WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('excerpt over 300 characters',
  $q$UPDATE documents SET excerpt = repeat('e', 301) WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('page estimate of 0',
  $q$UPDATE documents SET page_estimate = 0 WHERE id = 'doc_q3review0001'$q$);
SELECT expect_fail('duplicate document id',
  $q$INSERT INTO documents (id, user_id, doc) VALUES ('doc_q3review0001', '00000000-0000-0000-0000-0000000000b2', '{"id":"doc_q3review0001","title":"x"}')$q$);

-- assets
SELECT expect_fail('SVG upload (can carry script)',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_svg0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/svg+xml', 4, repeat('e', 64), 10, 10, '\x3c737667', 'upload')$q$);
SELECT expect_fail('image over 5 MB',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, storage, object_key, source) VALUES ('asset_big0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 5242881, repeat('e', 64), 10, 10, 'object', 'k', 'upload')$q$);
SELECT expect_fail('byte_size that does not match the bytes',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_lie0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 99, repeat('e', 64), 10, 10, '\x89504e47', 'upload')$q$);
SELECT expect_fail('stored in the database without bytes',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, source) VALUES ('asset_nob0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('e', 64), 10, 10, 'upload')$q$);
SELECT expect_fail('both bytes and an object key',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, storage, object_key, source) VALUES ('asset_two0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('e', 64), 10, 10, '\x89504e47', 'object', 'k', 'upload')$q$);
SELECT expect_fail('imported photo without its source URL',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_imp0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('e', 64), 10, 10, '\x89504e47', 'openverse')$q$);
SELECT expect_fail('imported photo from a non-https URL',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source, source_url) VALUES ('asset_imp0000000000002', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('e', 64), 10, 10, '\x89504e47', 'openverse', 'http://169.254.169.254/latest')$q$);
SELECT expect_fail('upload with a source URL',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source, source_url) VALUES ('asset_upl0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('e', 64), 10, 10, '\x89504e47', 'upload', 'https://example.com/x.png')$q$);
SELECT expect_fail('same file uploaded twice by one user',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_dup0000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('b', 64), 10, 10, '\x89504e47', 'upload')$q$);
SELECT expect_fail('zero-pixel image',
  $q$INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_zero000000000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('f', 64), 0, 10, '\x89504e47', 'upload')$q$);

-- document_assets
SELECT expect_fail('document using another user''s asset',
  $q$INSERT INTO document_assets (document_id, asset_id, user_id) VALUES ('doc_q3review0001', 'asset_anilscan00000001', '00000000-0000-0000-0000-0000000000a1')$q$);
SELECT expect_fail('… or claiming to be that user',
  $q$INSERT INTO document_assets (document_id, asset_id, user_id) VALUES ('doc_q3review0001', 'asset_anilscan00000001', '00000000-0000-0000-0000-0000000000b2')$q$);
SELECT expect_fail('deleting an asset a document uses',
  $q$DELETE FROM assets WHERE id = 'asset_workshop00000001'$q$);
SELECT expect_fail('reference to a missing asset',
  $q$INSERT INTO document_assets (document_id, asset_id, user_id) VALUES ('doc_q3review0001', 'asset_missing000000001', '00000000-0000-0000-0000-0000000000a1')$q$);

-- pdf_exports and pdf_export_files
SELECT expect_fail('export log kept longer than 7 days (D4)',
  $q$INSERT INTO pdf_exports (user_id, document_id, expires_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', now() + interval '8 days')$q$);
SELECT expect_fail('unknown export status',
  $q$INSERT INTO pdf_exports (user_id, document_id, status, document_version, started_at, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_anilpolicy01', 'paused', 1, now(), now())$q$);
SELECT expect_fail('running export without a start time',
  $q$INSERT INTO pdf_exports (user_id, document_id, status, document_version) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 'running', 1)$q$);
SELECT expect_fail('running export without the version it renders',
  $q$INSERT INTO pdf_exports (user_id, document_id, status, started_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 'running', now())$q$);
SELECT expect_fail('finished export still marked running',
  $q$INSERT INTO pdf_exports (user_id, document_id, status, document_version, started_at, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 'running', 1, now(), now())$q$);
SELECT expect_fail('succeeded export without a page count',
  $q$INSERT INTO pdf_exports (user_id, document_id, document_version, status, byte_size, started_at, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 1, 'succeeded', 100, now(), now())$q$);
SELECT expect_fail('export over 300 pages',
  $q$INSERT INTO pdf_exports (user_id, document_id, document_version, status, page_count, byte_size, started_at, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 1, 'succeeded', 301, 100, now(), now())$q$);
SELECT expect_fail('failed export without an error',
  $q$INSERT INTO pdf_exports (user_id, document_id, document_version, status, started_at, finished_at) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 1, 'failed', now(), now())$q$);
INSERT INTO pdf_exports (user_id, document_id) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001');  -- active (setup, must succeed)
SELECT expect_fail('second active export of the same document',
  $q$INSERT INTO pdf_exports (user_id, document_id) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001')$q$);
SELECT expect_fail('options that are not an object',
  $q$INSERT INTO pdf_exports (user_id, document_id, options) VALUES ('00000000-0000-0000-0000-0000000000a1', 'doc_anilpolicy01', '[]')$q$);
SELECT expect_fail('file that is not a PDF',
  $q$INSERT INTO pdf_export_files (export_id, bytes) VALUES ((SELECT id FROM pdf_exports WHERE status = 'failed' LIMIT 1), '\x3c68746d6c3e')$q$);
SELECT expect_fail('file kept longer than an hour',
  $q$INSERT INTO pdf_export_files (export_id, bytes, expires_at) VALUES ((SELECT id FROM pdf_exports WHERE status = 'failed' LIMIT 1), '\x255044462d', now() + interval '2 hours')$q$);
SELECT expect_fail('second file for the same export',
  $q$INSERT INTO pdf_export_files (export_id, bytes) VALUES ('50000000-0000-0000-0000-000000000001', '\x255044462d')$q$);
