import { describe, expect, test, vi } from "vitest";
import { AiErrorCode } from "@/features/ai/types";
import { AiProviderError, AiProviderErrorKind } from "../../providers/client";
import { describeAiFailure } from "../errors";

describe("describeAiFailure", () => {
  test("names the provider, so users know which one to retry or switch away from", () => {
    expect(describeAiFailure(new AiProviderError("rate limited", AiProviderErrorKind.RateLimited, 429, "groq"))).toEqual({
      code: AiErrorCode.RateLimited,
      message: "Groq is busy right now. Wait a moment and try again.",
      retryable: true,
    });
    expect(describeAiFailure(new AiProviderError("down", AiProviderErrorKind.Unavailable, 503, "gemini")).message).toBe(
      "Gemini is unavailable. Try again in a moment.",
    );
    expect(describeAiFailure(new AiProviderError("bad key", AiProviderErrorKind.Rejected, 401, "sarvam"))).toMatchObject({
      message: "Sarvam couldn't process this request.",
      retryable: false,
    });
  });

  test("keeps unexpected errors generic and logs them", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(describeAiFailure(new Error("boom")).message).toBe("Something went wrong while talking to the AI. Try again.");
    expect(log).toHaveBeenCalled();
  });
});
