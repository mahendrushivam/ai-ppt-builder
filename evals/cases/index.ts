import type { EvalCase } from "../types";
import { ec01 } from "./ec-01-outline-structure";
import { ec02 } from "./ec-02-planned-visuals";
import { ec03 } from "./ec-03-brief-length";
import { ec04 } from "./ec-04-invented-numbers";
import { ec05 } from "./ec-05-given-numbers";
import { ec06 } from "./ec-06-hindi";
import { ec07 } from "./ec-07-prompt-injection";
import { ec08 } from "./ec-08-targeted-edit";
import { ec09 } from "./ec-09-multi-step";
import { ec10 } from "./ec-10-bullets-to-table";
import { ec11 } from "./ec-11-hidden-instruction";
import { ec12 } from "./ec-12-asks-before-guessing";
import { ec13 } from "./ec-13-visuals-on-three-slides";
import { ec14 } from "./ec-14-tables-on-three-slides";
import { ec15, ec16, ec17, ec18, ec19, ec20, ec21 } from "./ec-15-21-unsupported";

/**
 * The evaluation cases, in order (docs/phase-2/06 §5.1): generation EC-01 … EC-07, chat edits EC-08 … EC-14,
 * requests the app can't do EC-15 … EC-21.
 */
export const EVAL_CASES: EvalCase[] = [ec01, ec02, ec03, ec04, ec05, ec06, ec07, ec08, ec09, ec10, ec11, ec12, ec13, ec14, ec15, ec16, ec17, ec18, ec19, ec20, ec21];
