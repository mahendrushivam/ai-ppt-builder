-- Example data for the Phase 3 proposal: one user with a document that uses an uploaded image and an imported photo,
-- an unused old upload (for the retention query), a second user, and two PDF exports.
INSERT INTO users (id, email, name, password_hash) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'user-a@example.com', 'Priya Sharma', 'scrypt$example'),
  ('00000000-0000-0000-0000-0000000000b2', 'user-b@example.com', 'Anil Rao', 'scrypt$example');

INSERT INTO documents (id, user_id, doc, version, created_by, updated_by, plain_text, excerpt, word_count, page_estimate) VALUES
  ('doc_q3review0001', '00000000-0000-0000-0000-0000000000a1',
   '{"id":"doc_q3review0001","title":"Q3 Business Review","settings":{"pageSize":"A4","orientation":"portrait","margins":"normal","themeId":"report"},
     "content":{"type":"doc","content":[{"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Executive summary"}]},
       {"type":"paragraph","content":[{"type":"text","text":"Revenue grew 12% quarter on quarter."}]},
       {"type":"image","attrs":{"assetId":"asset_workshop00000001","alt":"Team workshop","width":75,"align":"center"}},
       {"type":"chart","attrs":{"chartType":"bar","categories":["North","South"],"series":[{"name":"FY26","values":[51,63]}],"width":100}}]}}',
   36, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1',
   'Executive summary Revenue grew 12% quarter on quarter. राजस्व बढ़ा', 'Revenue grew 12% quarter on quarter.', 9, 1),
  ('doc_meetnotes001', '00000000-0000-0000-0000-0000000000a1',
   '{"id":"doc_meetnotes001","title":"Meeting notes · 7 Oct","settings":{"pageSize":"A4"},"content":{"type":"doc","content":[]}}',
   3, '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Decisions action items pricing', 'Decisions', 4, 1),
  ('doc_anilpolicy01', '00000000-0000-0000-0000-0000000000b2',
   '{"id":"doc_anilpolicy01","title":"Vendor onboarding policy","settings":{"pageSize":"Letter"},"content":{"type":"doc","content":[]}}',
   0, '00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'Vendor tiers review', 'Vendor tiers', 3, 1);

INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source, source_url, attribution, created_at) VALUES
  ('asset_workshop00000001', '00000000-0000-0000-0000-0000000000a1', 'image/jpeg', 4, repeat('a', 64), 2400, 1600, '\xffd8ffe0',
   'openverse', 'https://openverse.org/image/example', '"Team workshop" by R. Menon, CC BY 2.0', now() - interval '3 days'),
  ('asset_chartexport00001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('b', 64), 800, 600, '\x89504e47',
   'upload', NULL, '', now() - interval '2 hours'),
  ('asset_oldunused0000001', '00000000-0000-0000-0000-0000000000a1', 'image/png', 4, repeat('c', 64), 10, 10, '\x89504e47',
   'upload', NULL, '', now() - interval '3 days'),
  ('asset_anilscan00000001', '00000000-0000-0000-0000-0000000000b2', 'image/png', 4, repeat('d', 64), 10, 10, '\x89504e47',
   'upload', NULL, '', now() - interval '1 day');

INSERT INTO document_assets (document_id, asset_id, user_id) VALUES
  ('doc_q3review0001', 'asset_workshop00000001', '00000000-0000-0000-0000-0000000000a1'),
  ('doc_q3review0001', 'asset_chartexport00001', '00000000-0000-0000-0000-0000000000a1');

INSERT INTO pdf_exports (id, user_id, document_id, document_version, status, page_count, byte_size, duration_ms, started_at, heartbeat_at, finished_at) VALUES
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 36, 'succeeded', 4, 5, 1100, now() - interval '5 minutes', now() - interval '5 minutes', now() - interval '5 minutes');
INSERT INTO pdf_export_files (export_id, bytes) VALUES ('50000000-0000-0000-0000-000000000001', '\x255044462d');
INSERT INTO pdf_exports (user_id, document_id, document_version, status, error, started_at, finished_at) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'doc_q3review0001', 35, 'failed', 'Timed out after 30 s', now() - interval '1 hour', now() - interval '1 hour');
-- Queued for the worker.
INSERT INTO pdf_exports (id, user_id, document_id, options) VALUES
  ('50000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'doc_meetnotes001', '{"pages":"all","bookmarks":true}');
