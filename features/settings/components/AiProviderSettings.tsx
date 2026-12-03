"use client";

import { CheckCircle2Icon, KeyRoundIcon, PlusIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { z } from "zod";
import { Button } from "@/design-system/components/button";
import { Field, fieldClassName } from "@/design-system/components/field";
import { Notice } from "@/design-system/components/notice";
import { resetAiModels } from "@/features/ai/hooks/use-ai-models";

/*
 * Settings → AI providers (Phase 2, M3b; reference mock P2-04): each user sets their own API key and models per
 * provider, and their default model, without touching the server's environment. Keys are write-only: after saving,
 * only the last 4 characters are shown.
 */

const providerSchema = z.object({
  id: z.enum(["sarvam", "groq", "gemini"]),
  label: z.string().max(40),
  keySource: z.enum(["user", "server", "none"]),
  keyLast4: z.string().max(4).nullable(),
  keyUnreadable: z.boolean(),
  models: z.array(z.string().max(110)).max(20),
  fallbackModels: z.array(z.string().max(110)).max(20),
  modelsSource: z.enum(["user", "server"]),
  serverModels: z.array(z.string().max(110)).max(20),
  suggestions: z.array(z.object({ modelId: z.string().max(110), note: z.string().max(120) })).max(20),
});
const settingsSchema = z.object({
  canSaveKeys: z.boolean(),
  defaultModel: z.string().max(120).nullable(),
  effectiveDefault: z.string().max(120),
  models: z.array(z.object({ key: z.string(), providerLabel: z.string(), label: z.string(), available: z.boolean() })).max(60),
  providers: z.array(providerSchema).max(3),
});
type Settings = z.infer<typeof settingsSchema>;
type ProviderSettings = z.infer<typeof providerSchema>;

type Change =
  | { action: "saveKey"; provider: string; apiKey: string }
  | { action: "removeKey"; provider: string }
  | { action: "saveModels"; provider: string; models: string[]; fallbackModels: string[] }
  | { action: "resetModels"; provider: string }
  | { action: "setDefaultModel"; model: string | null };

const SETTINGS_URL = "/api/settings/ai";

async function readSettings(response: Response): Promise<Settings> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = z.object({ error: z.string().max(500) }).safeParse(body);
    throw new Error(message.success ? message.data.error : "The settings couldn't be saved. Try again.");
  }
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) throw new Error("The settings couldn't be loaded. Reload the page.");
  return parsed.data;
}

export function AiProviderSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    fetch(SETTINGS_URL, { cache: "no-store" })
      .then(readSettings)
      .then(setSettings)
      .catch((error: unknown) => setLoadError(error instanceof Error ? error.message : "The settings couldn't be loaded."));
  }, []);

  /** Makes one change and shows the result; choosers load the model list again afterwards. */
  async function change(body: Change): Promise<string | null> {
    try {
      const response = await fetch(SETTINGS_URL, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      setSettings(await readSettings(response));
      resetAiModels();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "The settings couldn't be saved. Try again.";
    }
  }

  return (
    <main className="w-full max-w-4xl px-6 pt-7 pb-12 sm:px-10">
      <h1 className="text-2xl font-semibold tracking-tight">AI providers and models</h1>
      <p className="mt-0.5 text-sm text-muted-foreground">
        Use your own API keys and choose the models you build presentations with. These settings are only for your account.
      </p>

      {loadError && (
        <div className="mt-5">
          <Notice tone="error">{loadError}</Notice>
        </div>
      )}
      {!settings && !loadError && <p className="mt-6 text-sm text-muted-foreground">Loading…</p>}
      {settings && (
        <div className="mt-6 space-y-5">
          {!settings.canSaveKeys && (
            <Notice tone="warning">Saving your own API keys needs AI_KEYS_SECRET on the server. Ask your administrator. Model lists can still be changed.</Notice>
          )}
          <DefaultModelCard settings={settings} onChange={change} />
          {settings.providers.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} canSaveKeys={settings.canSaveKeys} onChange={change} />
          ))}
        </div>
      )}
    </main>
  );
}

function DefaultModelCard({ settings, onChange }: { settings: Settings; onChange: (body: Change) => Promise<string | null> }) {
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const serverDefault = settings.defaultModel === null ? settings.effectiveDefault : null;
  const available = settings.models.filter((model) => model.available);
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border border-border bg-card p-5">
      <h2 id={`${id}-title`} className="text-base font-semibold">Default model</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">The model chooser starts with this model. You can still pick another one for any presentation.</p>
      <div className="mt-3 max-w-md">
        <Field label="Default model for your account" htmlFor={`${id}-select`}>
          <select
            id={`${id}-select`}
            value={settings.defaultModel ?? ""}
            onChange={async (event) => setError(await onChange({ action: "setDefaultModel", model: event.target.value === "" ? null : event.target.value }))}
            className={`${fieldClassName} h-9`}
          >
            <option value="">The server&apos;s default{serverDefault ? ` (${labelOf(settings, serverDefault)})` : ""}</option>
            {available.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label} · {model.providerLabel}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}

function labelOf(settings: Settings, key: string): string {
  const model = settings.models.find((candidate) => candidate.key === key);
  return model ? `${model.label} · ${model.providerLabel}` : key;
}

const KEY_STATUS: Record<ProviderSettings["keySource"], string> = {
  user: "Your key",
  server: "The server's key",
  none: "Not set up",
};

function ProviderCard({ provider, canSaveKeys, onChange }: { provider: ProviderSettings; canSaveKeys: boolean; onChange: (body: Change) => Promise<string | null> }) {
  const id = useId();
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState(provider.models.join("\n"));
  const [fallbackModels, setFallbackModels] = useState(provider.fallbackModels.join("\n"));
  const [keyMessage, setKeyMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [modelsMessage, setModelsMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // When the saved lists change (after saving or resetting them), show the server's version: it removes duplicates
  // and blank lines. Compared by content, so saving a key doesn't undo unsaved edits to the lists.
  const savedLists = `${provider.models.join("\n")}\u0000${provider.fallbackModels.join("\n")}`;
  const [shownLists, setShownLists] = useState(savedLists);
  if (shownLists !== savedLists) {
    setShownLists(savedLists);
    setModels(provider.models.join("\n"));
    setFallbackModels(provider.fallbackModels.join("\n"));
  }

  async function run(action: () => Promise<{ ok: boolean; text: string }>, show: (message: { ok: boolean; text: string }) => void) {
    setBusy(true);
    show(await action());
    setBusy(false);
  }

  const saveKey = () =>
    run(async () => {
      const error = await onChange({ action: "saveKey", provider: provider.id, apiKey });
      if (error) return { ok: false, text: error };
      setApiKey("");
      return { ok: true, text: "Key saved. It is encrypted and won't be shown again." };
    }, setKeyMessage);

  const testKey = () =>
    run(async () => {
      try {
        const response = await fetch(`${SETTINGS_URL}/test`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ provider: provider.id, ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) }),
        });
        const parsed = z.object({ ok: z.boolean(), message: z.string().max(300) }).safeParse(await response.json().catch(() => null));
        return parsed.success ? { ok: parsed.data.ok, text: parsed.data.message } : { ok: false, text: "The connection couldn't be tested. Try again." };
      } catch {
        return { ok: false, text: "The connection couldn't be tested. Try again." };
      }
    }, setKeyMessage);

  const removeKey = () =>
    run(async () => {
      const error = await onChange({ action: "removeKey", provider: provider.id });
      return error ? { ok: false, text: error } : { ok: true, text: "Your key was removed." };
    }, setKeyMessage);

  const saveModels = () =>
    run(async () => {
      const error = await onChange({ action: "saveModels", provider: provider.id, models: lines(models), fallbackModels: lines(fallbackModels) });
      return error ? { ok: false, text: error } : { ok: true, text: "Models saved. The model chooser now lists them." };
    }, setModelsMessage);

  const resetModels = () =>
    run(async () => {
      const error = await onChange({ action: "resetModels", provider: provider.id });
      return error ? { ok: false, text: error } : { ok: true, text: "Using the server's models again." };
    }, setModelsMessage);

  const status =
    provider.keyUnreadable ? "Saved key can't be read: save it again" : provider.keySource === "user" ? `Your key ••••${provider.keyLast4 ?? ""}` : KEY_STATUS[provider.keySource];
  const statusClass =
    provider.keyUnreadable ? "bg-destructive/10 text-destructive" : provider.keySource === "none" ? "bg-warning text-warning-foreground" : provider.keySource === "user" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground";
  const listed = lines(models);

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-base font-semibold">{provider.label}</h2>
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusClass}`}>
          <KeyRoundIcon aria-hidden className="size-3" />
          {status}
        </span>
      </div>

      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <Field
            label={`Your ${provider.label} API key`}
            htmlFor={`${id}-key`}
            hint={provider.keySource === "server" ? "Without your own key, the server's key is used." : "Stored encrypted. Only the last 4 characters are shown after saving."}
          >
            <input
              id={`${id}-key`}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              placeholder={provider.keySource === "user" ? `Saved ••••${provider.keyLast4 ?? ""} (paste a new key to replace it)` : "Paste your API key"}
              onChange={(event) => setApiKey(event.target.value)}
              className={`${fieldClassName} h-9`}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" disabled={busy || !canSaveKeys || apiKey.trim() === ""} onClick={() => void saveKey()}>
              Save key
            </Button>
            <Button size="sm" disabled={busy || (apiKey.trim() === "" && provider.keySource === "none")} onClick={() => void testKey()}>
              Test connection
            </Button>
            {provider.keySource === "user" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void removeKey()}>
                Remove key
              </Button>
            )}
          </div>
          {keyMessage && <ResultMessage {...keyMessage} />}
        </div>

        <div className="space-y-2">
          <Field label="Models" htmlFor={`${id}-models`} hint="One per line. The first is this provider's default. All of them appear in the model chooser.">
            <textarea id={`${id}-models`} rows={3} value={models} onChange={(event) => setModels(event.target.value)} className={`${fieldClassName} font-mono text-xs`} />
          </Field>
          <div role="group" aria-label={`Suggested ${provider.label} models`} className="flex flex-wrap gap-1.5">
            {provider.suggestions
              .filter((suggestion) => !listed.includes(suggestion.modelId))
              .map((suggestion) => (
                <button
                  key={suggestion.modelId}
                  type="button"
                  title={suggestion.note}
                  onClick={() => setModels((current) => [...lines(current), suggestion.modelId].join("\n"))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <PlusIcon aria-hidden className="size-3" />
                  {suggestion.modelId}
                  <span className="sr-only">: {suggestion.note}</span>
                </button>
              ))}
          </div>
          <Field label="Fallback models" htmlFor={`${id}-fallback`} hint="Used only when a model's quota is used up, in this order. Never shown in the chooser.">
            <textarea id={`${id}-fallback`} rows={2} value={fallbackModels} onChange={(event) => setFallbackModels(event.target.value)} className={`${fieldClassName} font-mono text-xs`} />
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" disabled={busy || listed.length === 0} onClick={() => void saveModels()}>
              Save models
            </Button>
            {provider.modelsSource === "user" && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void resetModels()}>
                Use the server&apos;s models
              </Button>
            )}
            <span className="text-xs text-muted-foreground">{provider.modelsSource === "user" ? "Your list" : `The server's list: ${provider.serverModels.join(", ")}`}</span>
          </div>
          {modelsMessage && <ResultMessage {...modelsMessage} />}
        </div>
      </div>
    </section>
  );
}

function ResultMessage({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p role={ok ? "status" : "alert"} className={`flex items-start gap-1.5 text-sm ${ok ? "text-foreground" : "text-destructive"}`}>
      {ok && <CheckCircle2Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />}
      {text}
    </p>
  );
}

function lines(text: string): string[] {
  return text
    .split(/[\n,]/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}
