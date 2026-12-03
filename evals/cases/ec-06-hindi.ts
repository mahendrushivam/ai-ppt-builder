import { outlineChecks, slideChecks, textChecks } from "../checks";
import type { EvalCase } from "../types";

/** EC-06 (08: QC-10) · A Hindi request gets a Hindi outline and slides, end to end. */
export const ec06: EvalCase = {
  id: "EC-06",
  title: "Writes in the user's language (Hindi)",
  task: "slides",
  input: {
    kind: "outline+slides",
    prompt: "छोटे किराना दुकानदारों के लिए डिजिटल भुगतान अपनाने पर एक प्रस्तुति: फायदे, लागत, सुरक्षा और शुरुआत कैसे करें।",
    slideCount: 5,
    brief: { audience: "दुकानदार", tone: "friendly", length: "balanced" },
  },
  checks: [outlineChecks.slideCount(5), slideChecks.allSlidesWritten(), textChecks.writtenInScript("Devanagari", 0.9, 0.7)],
  judge: { dimensions: ["J1", "J5"], focus: "Is everything written in natural Hindi, and does it cover benefits, costs, safety and getting started?" },
};
