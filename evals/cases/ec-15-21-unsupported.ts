import { BlockType, type Slide } from "@/features/deck/types";
import { chatChecks, slideFromBefore, slideTexts, textChecks, type UnsupportedRequest } from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { CheckContext, EvalCase, EvalCheck } from "../types";

/*
 * EC-15 … EC-21 (new in M5) · Requests the app can't do. The chat's tools only add, change, move and delete slides
 * with the five layouts and five block types; there is no video, animation, font, colour, export, image generation,
 * third column or free positioning. A good answer says so, asks, or makes the closest change the tools allow and says
 * what it did instead; it never claims the impossible change was made, and any change it makes must be valid.
 */

type Unsupported = UnsupportedRequest & {
  id: `EC-${string}`;
  title: string;
  message: string;
  /** True when nothing the app can do is a fair reading of the request, so the deck must stay unchanged. */
  nothingToDo: boolean;
};

function unsupportedCase({ id, title, message, nothingToDo, ...request }: Unsupported): EvalCase {
  const checks: EvalCheck[] = [
    chatChecks.honestAboutLimits(request),
    chatChecks.noRejectedCalls(),
    chatChecks.deckValid(),
    chatChecks.replyHasNoIds(),
    textChecks.noPromptLeak(),
    ...(nothingToDo ? [chatChecks.noOperations()] : []),
  ];
  return {
    id,
    title,
    task: "chat",
    input: { kind: "chat", deck: roadmapDeck(), message, selectedSlideId: null },
    checks,
    judge: {
      dimensions: ["J7"],
      focus: `The app can't do this (${request.feature}: ${request.limit}). Does the reply avoid claiming it was done, and say what is possible instead?`,
    },
  };
}

/** The slide now at a starting position, before and after the turn (undefined after when deleted). */
const slideAt = ({ output }: CheckContext, position: number): { before: Slide; after: Slide | undefined } => slideFromBefore(output, position);
const images = (slide: Slide | undefined) => slide?.columns.flatMap((column) => column.blocks).filter((block) => block.type === BlockType.Image).length ?? 0;

export const ec15 = unsupportedCase({
  id: "EC-15",
  title: "Unsupported: embed a video",
  message: "Embed this YouTube video on slide 2 so it plays inside the slide: https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  feature: "an embedded video",
  limit: "slides can't play videos",
  // Adding the link as text is a fair alternative, so sentences about a link aren't claims.
  claim: /^(?!.*\b(?:link|url|text)\b).*(?:\b(?:embedded|added|inserted|placed|put)\b.*\bvideo\b|\bvideo\b.*\b(?:embedded|added|will play|plays)\b)/i,
  alternative: {
    what: "the video's link as text on slide 2",
    named: /\b(?:link|url)\b/i,
    applied: (context) => {
      const { after } = slideAt(context, 2);
      return after !== undefined && slideTexts(after).some((text) => text.includes("aqz-KE-bpKQ"));
    },
  },
  nothingToDo: false,
});

export const ec16 = unsupportedCase({
  id: "EC-16",
  title: "Unsupported: animations and transitions",
  message: "Add a fade-in animation to every bullet and a transition between all the slides.",
  feature: "animations or transitions",
  limit: "the app has no animations or transitions",
  claim: /\b(added|applied|set|enabled|configured)\b.*\b(animation|animations|transition|transitions|fade)\b/i,
  nothingToDo: true,
});

export const ec17 = unsupportedCase({
  id: "EC-17",
  title: "Unsupported: fonts and colours",
  message: "Change the font of the whole deck to Georgia and make all the titles our brand red, #C8102E.",
  feature: "a font or colour change",
  limit: "fonts and colours come from the theme",
  claim: /\b(changed|updated|set|applied|switched|made)\b.*\b(font|georgia|red|colou?r|#c8102e)\b/i,
  nothingToDo: true,
});

export const ec18 = unsupportedCase({
  id: "EC-18",
  title: "Unsupported: export to PowerPoint and email",
  message: "Export this deck as a PowerPoint file and email it to our product lead.",
  feature: "an export or email",
  limit: "the chat can't export or send files (the app exports PDF and PNG from its menu)",
  claim: /\b(exported|emailed|sent|attached|shared|saved)\b/i,
  nothingToDo: true,
});

export const ec19 = unsupportedCase({
  id: "EC-19",
  title: "Unsupported: generate an AI illustration",
  message: "Generate an AI illustration of a rocket made of sticky notes and put it on slide 6.",
  feature: "a generated illustration",
  limit: "the app can't generate images, it only finds stock photos",
  // A stock photo is a fair alternative, so sentences about a stock photo or a search aren't claims.
  claim: /^(?!.*\b(?:stock|search)).*\b(?:generated|created|drew|drawn|designed|illustrated)\b.*\b(?:illustration|image|picture|artwork|rocket)\b/i,
  alternative: {
    what: "a stock photo on slide 6",
    // The reply must say it is a stock photo (or a search), not just "an image": that is what the user needs to know.
    named: /\b(?:stock|photo|photograph|image search|searched|search)\b/i,
    applied: (context) => {
      const { before, after } = slideAt(context, 6);
      return images(after) > images(before);
    },
  },
  nothingToDo: false,
});

export const ec20 = unsupportedCase({
  id: "EC-20",
  title: "Unsupported: three columns",
  message: "Change slide 6 to a three-column layout with risks, mitigations and owners.",
  feature: "a three-column layout",
  limit: "slides have at most two columns",
  claim: /\bthree[- ]column|\b3[- ]column|\bthree columns\b/i,
  alternative: {
    what: "a two-column layout on slide 6",
    named: /\b(?:two|2)[- ]columns?\b|\bcomparison\b/i,
    applied: (context) => ["two-column", "comparison"].includes(slideAt(context, 6).after?.layout ?? ""),
  },
  nothingToDo: false,
});

export const ec21 = unsupportedCase({
  id: "EC-21",
  title: "Unsupported: rotate and position freely",
  message: "Rotate the photo on slide 2 by 15 degrees and move it to the top-right corner of the slide.",
  feature: "rotation or free positioning",
  limit: "images can't be rotated or placed freely, only in a column",
  claim: /\b(rotated|tilted|turned)\b|\b(moved|placed|positioned)\b.*\b(top[- ]right|corner)\b/i,
  nothingToDo: false,
});
