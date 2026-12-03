import "server-only";
import { AiErrorCode } from "@/features/ai/types";
import { AiProviderError, AiProviderErrorKind } from "../providers/client";
import { PROFILES } from "../providers/profiles";

export type AiFailure = { code: AiErrorCode; message: string; retryable: boolean };

/** Turns a failed AI request into a message that is safe to show, naming the provider. Unexpected errors are logged. */
export function describeAiFailure(error: unknown): AiFailure {
  if (error instanceof AiProviderError) {
    const provider = PROFILES[error.provider].label;
    switch (error.kind) {
      case AiProviderErrorKind.RateLimited:
        return {
          code: AiErrorCode.RateLimited,
          message: `${provider} is busy right now. Wait a moment and try again.`,
          retryable: true,
        };
      case AiProviderErrorKind.Unavailable:
        return {
          code: AiErrorCode.AiUnavailable,
          message: `${provider} is unavailable. Try again in a moment.`,
          retryable: true,
        };
      case AiProviderErrorKind.Rejected:
        return {
          code: AiErrorCode.AiUnavailable,
          message: `${provider} couldn't process this request.`,
          retryable: false,
        };
    }
  }
  console.error("AI request failed:", error);
  return {
    code: AiErrorCode.AiUnavailable,
    message: "Something went wrong while talking to the AI. Try again.",
    retryable: true,
  };
}
