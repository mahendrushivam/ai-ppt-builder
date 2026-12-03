"use client";

import { ActivityIcon, CheckIcon, EyeIcon, EyeOffIcon, FileTextIcon, ListIcon, Loader2Icon, ShieldIcon, SparklesIcon, XIcon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { z } from "zod";
import { Button } from "@/design-system/components/button";
import { fieldClassName } from "@/design-system/components/field";
import { Notice } from "@/design-system/components/notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/design-system/components/tabs";
import { passwordRules, signInRequestSchema, signUpRequestSchema } from "../utils/credentials";
import { SignInShowcase } from "./SignInShowcase";

type Mode = "sign-in" | "create";
type FormError = { message: string; field: string | null };

const errorResponseSchema = z.object({
  error: z.object({ message: z.string().max(500), field: z.string().nullish() }),
});

const FEATURES = [
  { Icon: ListIcon, text: "Outline first: nothing is written until you approve it" },
  { Icon: ActivityIcon, text: "Live streaming: every AI step visible as it happens" },
  { Icon: FileTextIcon, text: "Export as slides or as a written report" },
];

type SignInScreenProps = {
  nextPath: string;
  initialMode: Mode;
  /** Where to go once signed in. A full page load by default, so the server renders the app with the new session. */
  onSignedIn?: (path: string) => void;
};

const goTo = (path: string) => window.location.assign(path);

/** Sign in and create account (mocks 01 and 02). */
export function SignInScreen({ nextPath, initialMode, onSignedIn = goTo }: SignInScreenProps) {
  const [mode, setMode] = useState<Mode>(initialMode);

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden flex-col overflow-hidden bg-gradient-to-br from-[rgb(66_80_213)] via-[rgb(45_55_166)] to-[rgb(29_36_112)] px-16 py-12 text-white lg:flex">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <span className="inline-flex size-7 items-center justify-center rounded-lg bg-white text-[rgb(66_80_213)]">
            <SparklesIcon aria-hidden className="size-4" />
          </span>
          AI Presentation Builder
        </p>
        <div className="relative mt-24 max-w-md">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">Describe it. Review the outline. Watch it build.</h2>
          <p className="mt-4 text-base leading-relaxed text-white/85">
            Decks that stream in slide by slide, refine by chat or by hand, and export as a presentation or a report.
          </p>
          <ul className="mt-8 space-y-3.5 text-sm">
            {FEATURES.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3">
                <span className="inline-flex size-7 items-center justify-center rounded-lg bg-white/15">
                  <Icon aria-hidden className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        {/* Its own area below the text, so the slides never cover it; hidden on very short screens. */}
        <div className="relative -mx-16 -mb-12 mt-10 min-h-[19rem] flex-1 [@media(max-height:700px)]:hidden">
          <SignInShowcase />
        </div>
      </section>

      <main className="flex items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-[420px] rounded-2xl border border-border bg-card p-8 shadow-lg">
          <h1 className="text-[22px] font-semibold tracking-tight">{mode === "sign-in" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "sign-in" ? "Sign in to continue to your presentations." : "Takes 20 seconds. No credit card."}
          </p>
          <Tabs value={mode} onValueChange={(value) => setMode(value === "create" ? "create" : "sign-in")} className="mt-6 gap-0">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="sign-in">Sign in</TabsTrigger>
              <TabsTrigger value="create">Create account</TabsTrigger>
            </TabsList>
            <TabsContent value="sign-in">
              <AuthForm mode="sign-in" nextPath={nextPath} onSignedIn={onSignedIn} />
            </TabsContent>
            <TabsContent value="create">
              <AuthForm mode="create" nextPath={nextPath} onSignedIn={onSignedIn} />
            </TabsContent>
          </Tabs>
          <p className="mt-6 flex gap-2 text-sm text-muted-foreground">
            <ShieldIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
            You stay signed in on this browser with a secure cookie. Sign out any time from the account menu.
          </p>
        </div>
      </main>
    </div>
  );
}

function AuthForm({ mode, nextPath, onSignedIn }: { mode: Mode; nextPath: string; onSignedIn: (path: string) => void }) {
  const id = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<FormError | null>(null);
  const creating = mode === "create";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const schema = creating ? signUpRequestSchema : signInRequestSchema;
    const parsed = schema.safeParse(creating ? { name, email, password, remember } : { email, password, remember });
    if (!parsed.success) {
      const [issue] = parsed.error.issues;
      setError({ message: issue.message, field: typeof issue.path[0] === "string" ? issue.path[0] : null });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch(creating ? "/api/auth/sign-up" : "/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (response.ok) {
        onSignedIn(nextPath);
        return;
      }
      const body = errorResponseSchema.safeParse(await response.json().catch(() => null));
      setError(
        body.success
          ? { message: body.data.error.message, field: body.data.error.field ?? null }
          : { message: "Something went wrong. Try again.", field: null },
      );
    } catch {
      setError({ message: "Couldn't reach the server. Check your connection and try again.", field: null });
    }
    setSubmitting(false);
  }

  const fieldError = (field: string) => (error?.field === field ? error.message : null);
  const describedBy = (field: string) => (fieldError(field) ? `${id}-${field}-error` : undefined);
  const rules = passwordRules(password);

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="mt-6 space-y-4" aria-busy={submitting || undefined}>
      {error && error.field === null && <Notice tone="error">{error.message}</Notice>}

      {creating && (
        <FieldRow label="Name" htmlFor={`${id}-name`} error={fieldError("name")} errorId={`${id}-name-error`}>
          <input
            id={`${id}-name`}
            autoComplete="name"
            value={name}
            disabled={submitting}
            aria-invalid={fieldError("name") ? true : undefined}
            aria-describedby={describedBy("name")}
            onChange={(event) => setName(event.target.value)}
            className={`${fieldClassName} h-10`}
          />
        </FieldRow>
      )}

      <FieldRow label="Email" htmlFor={`${id}-email`} error={fieldError("email")} errorId={`${id}-email-error`}>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete={creating ? "email" : "username"}
          value={email}
          disabled={submitting}
          aria-invalid={fieldError("email") ? true : undefined}
          aria-describedby={describedBy("email")}
          onChange={(event) => setEmail(event.target.value)}
          className={`${fieldClassName} h-10`}
        />
      </FieldRow>

      <FieldRow label="Password" htmlFor={`${id}-password`} error={fieldError("password")} errorId={`${id}-password-error`}>
        <div className="relative">
          <input
            id={`${id}-password`}
            type={showPassword ? "text" : "password"}
            autoComplete={creating ? "new-password" : "current-password"}
            value={password}
            disabled={submitting}
            aria-invalid={fieldError("password") ? true : undefined}
            aria-describedby={[describedBy("password"), creating ? `${id}-rules` : undefined].filter(Boolean).join(" ") || undefined}
            onChange={(event) => setPassword(event.target.value)}
            className={`${fieldClassName} h-10 pr-10`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            {showPassword ? <EyeOffIcon aria-hidden className="size-4" /> : <EyeIcon aria-hidden className="size-4" />}
          </button>
        </div>
        {creating && (
          <ul id={`${id}-rules`} className="mt-2 space-y-1 text-xs" aria-label="Password rules">
            {rules.map((rule) => (
              <li key={rule.label} className={`flex items-center gap-1.5 ${rule.met ? "text-green-700 dark:text-green-400" : "text-muted-foreground"}`}>
                {rule.met ? <CheckIcon aria-hidden className="size-3.5" /> : <XIcon aria-hidden className="size-3.5" />}
                <span>
                  {rule.label}
                  <span className="sr-only">{rule.met ? " (done)" : " (not yet)"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </FieldRow>

      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={remember}
          disabled={submitting}
          onChange={(event) => setRemember(event.target.checked)}
          className="size-4 accent-[rgb(66_80_213)]"
        />
        Keep me signed in for 7 days
      </label>

      <Button type="submit" variant="primary" disabled={submitting} className="h-11 w-full text-[15px]">
        {submitting && <Loader2Icon aria-hidden className="size-4 animate-spin" />}
        {submitting ? (creating ? "Creating account…" : "Signing in…") : creating ? "Create account" : "Sign in"}
      </Button>

      {creating && (
        <p className="text-xs text-muted-foreground">
          AI activity (prompts and AI responses) is kept for 7 days, then deleted. Your presentations are kept until you delete them.
        </p>
      )}
    </form>
  );
}

function FieldRow({
  label,
  htmlFor,
  error,
  errorId,
  children,
}: {
  label: string;
  htmlFor: string;
  error: string | null;
  errorId: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
