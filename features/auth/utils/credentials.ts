import { z } from "zod";

/*
 * Sign-up and sign-in rules, shared by the form (live checklist, messages) and the API routes
 * (validation), so both always agree. Emails are compared lower-cased and trimmed; the database
 * enforces the same (users_email_normalized).
 */

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;
export const NAME_MAX_LENGTH = 80;

/** A short list of passwords that meet the length rule but are still guessed first. */
const COMMON_PASSWORDS = new Set([
  "1234567890", "0123456789", "password123", "password12", "passw0rd123", "qwertyuiop", "1qaz2wsx3edc",
  "iloveyou123", "letmein123", "welcome123", "admin12345", "abcdefghij", "qwerty1234", "1111111111",
]);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, { error: "That email address is too long." })
  .pipe(z.email({ error: "Enter a valid email address." }));

export type PasswordRule = { label: string; met: boolean };

/** The rules shown as a checklist while the user types a new password. */
export function passwordRules(password: string): PasswordRule[] {
  return [
    { label: `At least ${PASSWORD_MIN_LENGTH} characters`, met: password.length >= PASSWORD_MIN_LENGTH },
    { label: "Not a commonly used password", met: password.length > 0 && !COMMON_PASSWORDS.has(password.toLowerCase()) },
  ];
}

export const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX_LENGTH, { error: "That password is too long." })
  .refine((password) => passwordRules(password).every((rule) => rule.met), {
    error: `Use at least ${PASSWORD_MIN_LENGTH} characters that aren't a commonly used password.`,
  });

export const signUpRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Enter your name." })
    .max(NAME_MAX_LENGTH, { error: `Use at most ${NAME_MAX_LENGTH} characters.` }),
  email: emailSchema,
  password: newPasswordSchema,
  remember: z.boolean().default(true),
});

export const signInRequestSchema = z.object({
  email: emailSchema,
  // Not checked against the sign-up rules: an old password that no longer meets them must still work.
  password: z.string().min(1, { error: "Enter your password." }).max(PASSWORD_MAX_LENGTH),
  remember: z.boolean().default(true),
});

export type SignUpRequest = z.infer<typeof signUpRequestSchema>;
export type SignInRequest = z.infer<typeof signInRequestSchema>;

/** What the browser may know about the signed-in user. */
export const publicUserSchema = z.object({ id: z.uuid(), name: z.string(), email: z.string() });
export type PublicUser = z.infer<typeof publicUserSchema>;

/** Only same-site paths are allowed after sign-in, so `?next=` can't send users to another site. */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next.startsWith("/sign-in") ? "/" : next;
}
