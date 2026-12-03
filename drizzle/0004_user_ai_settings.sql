CREATE TABLE "user_ai_keys" (
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"encrypted_key" text NOT NULL,
	"last4" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_ai_keys_user_id_provider_pk" PRIMARY KEY("user_id","provider"),
	CONSTRAINT "user_ai_keys_provider_valid" CHECK (provider in ('sarvam', 'groq', 'gemini')),
	CONSTRAINT "user_ai_keys_encrypted_format" CHECK ("user_ai_keys"."encrypted_key" ~ '^v1:[A-Za-z0-9+/]+={0,2}$'),
	CONSTRAINT "user_ai_keys_last4_length" CHECK (char_length("user_ai_keys"."last4") between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "user_ai_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"default_model" text,
	"providers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_ai_settings_default_model_format" CHECK (default_model is null or default_model ~ '^(sarvam|groq|gemini):[A-Za-z0-9._/-]{1,100}$'),
	CONSTRAINT "user_ai_settings_providers_is_object" CHECK (jsonb_typeof("user_ai_settings"."providers") = 'object')
);
--> statement-breakpoint
ALTER TABLE "user_ai_keys" ADD CONSTRAINT "user_ai_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_ai_settings" ADD CONSTRAINT "user_ai_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;