import { execFileSync } from "node:child_process";

/*
 * The app's commit, recorded with every evaluation run so results can be tied to a version of the prompts (M6).
 * From APP_COMMIT (set it in deployments without git), VERCEL_GIT_COMMIT_SHA, or `git rev-parse` in a checkout.
 */

let cached: string | null | undefined;

const SHA = /^[0-9a-f]{7,40}$/;

export function gitSha(env: Record<string, string | undefined> = process.env, readGit: () => string = readGitHead): string | null {
  const fromEnv = [env.APP_COMMIT, env.VERCEL_GIT_COMMIT_SHA].map((value) => value?.trim().toLowerCase()).find((value) => value && SHA.test(value));
  if (fromEnv) return fromEnv.slice(0, 12);
  if (cached !== undefined) return cached;
  try {
    const sha = readGit().trim().toLowerCase();
    cached = SHA.test(sha) ? sha : null;
  } catch {
    cached = null;
  }
  return cached;
}

function readGitHead(): string {
  return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2000 });
}

/** For tests. */
export function resetGitSha(): void {
  cached = undefined;
}
