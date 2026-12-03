-- P3-M7 finding: deleting an account failed when one of its documents used an image. The cascade from users reaches
-- assets before it reaches documents -> document_assets, and a RESTRICT (or plain NO ACTION, which PostgreSQL checks
-- at the end of each cascaded statement) refused it. Checked at commit instead, the account, its documents, links and
-- images all go in one statement, and deleting an image a document still uses on its own is still refused.
-- Hand-edited: drizzle-kit does not model DEFERRABLE (see the comment in services/db/schema.ts).
ALTER TABLE "document_assets" DROP CONSTRAINT "document_assets_asset_fk";
--> statement-breakpoint
ALTER TABLE "document_assets" ADD CONSTRAINT "document_assets_asset_fk" FOREIGN KEY ("asset_id","user_id") REFERENCES "public"."assets"("id","user_id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;
