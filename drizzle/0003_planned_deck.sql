-- M6: a new presentation is saved only when its outline is approved; its outline run remembers the
-- presentation it was for and is linked (deck_id) when that presentation is first saved.
ALTER TABLE "ai_runs" ADD COLUMN "planned_deck_id" text;--> statement-breakpoint
CREATE INDEX "ai_runs_planned_deck_idx" ON "ai_runs" USING btree ("user_id","planned_deck_id") WHERE "ai_runs"."deck_id" is null and "ai_runs"."planned_deck_id" is not null;