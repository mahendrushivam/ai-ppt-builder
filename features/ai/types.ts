import type { z } from "zod";
import type { chatEntrySchema } from "@/services/localStorage/chat";
import type {
  blockInputSchema,
  columnInputSchema,
  outlineItemSchema,
  outlineSchema,
  slideInputSchema,
  slidePatchInputSchema,
} from "./utils/slide-input";
import type {
  aiStepSchema,
  aiStreamEventSchema,
  chatRequestSchema,
  generateRequestSchema,
  outlineRequestSchema,
} from "./utils/stream-protocol";

/** Event types of the NDJSON stream from the AI routes to the browser, sent as `type`. */
export enum AiStreamEventType {
  Status = "status",
  Operation = "operation",
  MessageDelta = "message_delta",
  Message = "message",
  SlideProgress = "slide_progress",
  Warning = "warning",
  Error = "error",
  Done = "done",
  /** One execution step of the run started or ended (the Activity view, M5). */
  Step = "step",
}

export const AI_STEP_EVENT_KINDS = ["outline_draft", "slide_generate", "chat_round", "tool_call", "image_resolve"] as const;
export const AI_STEP_EVENT_STATUSES = ["running", "succeeded", "failed", "skipped"] as const;
/** The kinds of AI request that are logged as runs, and how a run ended (the same values as the database). */
export const AI_RUN_KINDS = ["outline", "generate", "chat"] as const;
export const AI_RUN_STATUSES = ["running", "succeeded", "partial", "failed", "cancelled"] as const;
export type AiRunKind = (typeof AI_RUN_KINDS)[number];
export type AiRunStatus = (typeof AI_RUN_STATUSES)[number];

/** What the AI is doing, sent in `status` events. The browser decides how to describe it. */
export enum AiPhase {
  Thinking = "thinking",
  UpdatingSlides = "updating_slides",
  ApplyingChanges = "applying_changes",
  AddingImages = "adding_images",
  WritingReply = "writing_reply",
}

/** Why an AI request could not finish, sent in `error` events. */
export enum AiErrorCode {
  RateLimited = "rate_limited",
  AiUnavailable = "ai_unavailable",
  EmptyResponse = "empty_response",
  IncompleteResponse = "incomplete_response",
}

/** The kind of visual an outline plans for a slide. */
export enum SlideVisual {
  None = "none",
  Image = "image",
  Chart = "chart",
  Table = "table",
}

/** Where one outline item is in slide generation. The server only sends generating, done and failed. */
export enum SlideGenerationStatus {
  Pending = "pending",
  Generating = "generating",
  Done = "done",
  Failed = "failed",
}

export type BlockInput = z.infer<typeof blockInputSchema>;
export type ColumnInput = z.infer<typeof columnInputSchema>;
export type SlideInput = z.infer<typeof slideInputSchema>;
export type SlidePatchInput = z.infer<typeof slidePatchInputSchema>;
export type OutlineItem = z.infer<typeof outlineItemSchema>;
export type Outline = z.infer<typeof outlineSchema>;

export type AiStreamEvent = z.infer<typeof aiStreamEventSchema>;
export type AiStep = z.infer<typeof aiStepSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type ChatHistoryMessage = ChatRequest["messages"][number];
export type OutlineRequest = z.infer<typeof outlineRequestSchema>;
export type GenerateRequest = z.infer<typeof generateRequestSchema>;
export type ChatEntry = z.infer<typeof chatEntrySchema>;
