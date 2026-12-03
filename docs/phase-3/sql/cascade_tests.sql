-- Positive checks of what deleting does (run last, it changes the data). Each raises if the result is wrong.
DO $$
DECLARE n int;
BEGIN
  -- M7 finding: an account whose document still uses an image must be deletable in one statement.
  INSERT INTO users (id, email, name, password_hash) VALUES ('00000000-0000-0000-0000-0000000000c3', 'user-c@example.com', 'Meera', 'scrypt$example');
  INSERT INTO documents (id, user_id, doc) VALUES ('doc_meeradoc0001', '00000000-0000-0000-0000-0000000000c3', '{"id":"doc_meeradoc0001","title":"Meera"}');
  INSERT INTO assets (id, user_id, mime_type, byte_size, sha256, width, height, bytes, source) VALUES ('asset_meeraimage000001', '00000000-0000-0000-0000-0000000000c3', 'image/png', 4, repeat('9', 64), 1, 1, '\x89504e47', 'upload');
  INSERT INTO document_assets VALUES ('doc_meeradoc0001', 'asset_meeraimage000001', '00000000-0000-0000-0000-0000000000c3');
  DELETE FROM users WHERE id = '00000000-0000-0000-0000-0000000000c3';
  SELECT count(*) INTO n FROM assets WHERE id = 'asset_meeraimage000001';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL the account''s image survived'; END IF;
  RAISE NOTICE 'ok   an account whose document uses an image is deleted with everything it owns';

  -- Deleting a document frees its assets for the retention job, but keeps the asset rows themselves.
  DELETE FROM documents WHERE id = 'doc_q3review0001';
  SELECT count(*) INTO n FROM document_assets WHERE document_id = 'doc_q3review0001';
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL document_assets rows survived their document'; END IF;
  SELECT count(*) INTO n FROM assets WHERE id = 'asset_workshop00000001';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL asset was deleted with the document'; END IF;
  SELECT count(*) INTO n FROM pdf_exports WHERE document_id IS NULL;
  IF n <> 3 THEN RAISE EXCEPTION 'FAIL export log lost its rows (expected document_id set to null), got %', n; END IF;
  SELECT count(*) INTO n FROM pdf_export_files;
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL export files should stay until they expire, got %', n; END IF;
  RAISE NOTICE 'ok   deleting a document keeps its assets for the retention job and the export log';

  -- Deleting an account deletes its documents, assets, links and export log.
  DELETE FROM users WHERE id = '00000000-0000-0000-0000-0000000000a1';
  SELECT (SELECT count(*) FROM documents WHERE user_id = '00000000-0000-0000-0000-0000000000a1')
       + (SELECT count(*) FROM assets WHERE user_id = '00000000-0000-0000-0000-0000000000a1')
       + (SELECT count(*) FROM pdf_exports WHERE user_id = '00000000-0000-0000-0000-0000000000a1')
       + (SELECT count(*) FROM pdf_export_files) INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL rows survived their account'; END IF;
  SELECT count(*) INTO n FROM documents WHERE user_id = '00000000-0000-0000-0000-0000000000b2';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL another user''s document was affected'; END IF;
  RAISE NOTICE 'ok   deleting an account removes only that account''s documents, assets, export log and files';
END $$;
