import { afterEach, expect, test } from "vitest";
import { gitSha, resetGitSha } from "../git-sha";

afterEach(() => resetGitSha());

test("the commit comes from APP_COMMIT or Vercel, else from git, and is ignored when malformed", () => {
  const noGit = () => {
    throw new Error("not a git checkout");
  };
  expect(gitSha({ APP_COMMIT: "0123456789ABCDEF" }, noGit)).toBe("0123456789ab");
  expect(gitSha({ VERCEL_GIT_COMMIT_SHA: "73dc15c" }, noGit)).toBe("73dc15c");
  expect(gitSha({ APP_COMMIT: "main" }, () => "73dc15c0a1b2\n")).toBe("73dc15c0a1b2");
  resetGitSha();
  expect(gitSha({}, noGit)).toBeNull();
  resetGitSha();
  expect(gitSha({}, () => "fatal: not a git repository")).toBeNull();
});
