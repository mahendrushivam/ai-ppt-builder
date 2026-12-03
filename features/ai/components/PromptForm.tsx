import { useId, useState } from "react";
import { Button } from "@/design-system/components/button";
import { Field, fieldClassName } from "@/design-system/components/field";
import { Notice } from "@/design-system/components/notice";
import type { DeckBrief, TextLength, Tone } from "@/features/deck/types";
import { AUDIENCE_SUGGESTIONS, TEXT_LENGTH_LABELS, TONE_LABELS } from "@/features/deck/utils/labels";
import { AUDIENCE_MAX_LENGTH, TEXT_LENGTHS, TONES } from "@/features/deck/utils/schema";
import type { OutlineRequest } from "../types";
import { GENERATION_LIMITS } from "../utils/slide-input";
import { ModelPicker } from "./ModelPicker";

const SLIDE_COUNTS = [3, 4, 5, 6, 8, 10, GENERATION_LIMITS.maxSlides];

const EXAMPLE_PROMPTS = [
  "Our Q3 product roadmap for the leadership team",
  "A beginner's guide to personal budgeting",
  "Pitch deck for a neighbourhood food delivery startup",
];

const LENGTH_HINTS: Record<TextLength, string> = {
  brief: "A few words per slide; detail goes in the speaker notes",
  balanced: "Enough text for the slides to stand on their own",
  detailed: "Full sentences, for reading without a presenter",
};

type PromptFormProps = {
  initialRequest: OutlineRequest;
  isDrafting: boolean;
  error: string | null;
  onSubmit: (request: OutlineRequest) => void;
  onCancel: () => void;
};

/**
 * What the presentation is about, plus its brief (M6): how many slides, who it is for, the tone and how
 * much text per slide. The brief shapes the outline, every slide, and later chat changes.
 */
export function PromptForm({ initialRequest, isDrafting, error, onSubmit, onCancel }: PromptFormProps) {
  const [prompt, setPrompt] = useState(initialRequest.prompt);
  const [slideCount, setSlideCount] = useState(initialRequest.slideCount);
  const [brief, setBrief] = useState<DeckBrief>(initialRequest.brief);
  const audienceListId = useId();

  const change = (changes: Partial<DeckBrief>) => setBrief((current) => ({ ...current, ...changes }));

  return (
    <form
      className="mt-5 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isDrafting && prompt.trim() !== "")
          onSubmit({
            prompt: prompt.trim(),
            slideCount,
            brief: { ...brief, audience: brief.audience.trim() },
          });
      }}
    >
      <Field label="What is the presentation about?" htmlFor="generation-prompt" hint="Include anything the slides must cover.">
        <textarea
          id="generation-prompt"
          rows={4}
          value={prompt}
          maxLength={GENERATION_LIMITS.prompt}
          disabled={isDrafting}
          onChange={(event) => setPrompt(event.target.value)}
          className={`${fieldClassName} resize-y`}
        />
      </Field>

      <div role="group" aria-label="Example topics" className="flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((example) => (
          <Button
            key={example}
            size="sm"
            disabled={isDrafting}
            onClick={() => setPrompt(example)}
            className="h-auto py-1.5 text-left whitespace-normal"
          >
            {example}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <fieldset disabled={isDrafting} className="contents">
          <legend className="sr-only">Presentation settings</legend>
          <div className="w-24">
            <Field label="Slides" htmlFor="generation-slide-count">
              <select
                id="generation-slide-count"
                aria-label="Number of slides"
                value={slideCount}
                onChange={(event) => setSlideCount(Number(event.target.value))}
                className={`${fieldClassName} h-9`}
              >
                {SLIDE_COUNTS.map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="w-44">
            <Field label="Audience" htmlFor="generation-audience">
              <input
                id="generation-audience"
                list={audienceListId}
                value={brief.audience}
                maxLength={AUDIENCE_MAX_LENGTH}
                placeholder="Anyone"
                autoComplete="off"
                onChange={(event) => change({ audience: event.target.value })}
                className={`${fieldClassName} h-9`}
              />
              <datalist id={audienceListId}>
                {AUDIENCE_SUGGESTIONS.map((audience) => (
                  <option key={audience} value={audience} />
                ))}
              </datalist>
            </Field>
          </div>
          <div className="w-36">
            <Field label="Tone" htmlFor="generation-tone">
              <select
                id="generation-tone"
                value={brief.tone}
                onChange={(event) => {
                  const tone = TONES.find((candidate) => candidate === event.target.value);
                  if (tone) change({ tone });
                }}
                className={`${fieldClassName} h-9`}
              >
                {TONES.map((tone: Tone) => (
                  <option key={tone} value={tone}>
                    {TONE_LABELS[tone]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 block text-xs font-medium">Text per slide</legend>
            <div className="inline-flex h-9 items-center rounded-md border border-input bg-card p-0.5">
              {TEXT_LENGTHS.map((length) => (
                <label
                  key={length}
                  title={LENGTH_HINTS[length]}
                  className="cursor-pointer rounded px-2.5 py-1 text-sm text-muted-foreground has-checked:bg-primary/10 has-checked:font-medium has-checked:text-primary has-focus-visible:outline-2 has-focus-visible:outline-ring"
                >
                  <input
                    type="radio"
                    name="generation-length"
                    value={length}
                    checked={brief.length === length}
                    onChange={() => change({ length })}
                    className="sr-only"
                  />
                  {TEXT_LENGTH_LABELS[length]}
                </label>
              ))}
            </div>
          </fieldset>
        </fieldset>
        <div className="ml-auto flex items-center gap-2">
          <ModelPicker disabled={isDrafting} />
          {isDrafting ? (
            <div className="flex items-center gap-3">
              <p role="status" className="text-sm text-muted-foreground">
                Drafting the outline…
              </p>
              <Button onClick={onCancel}>Cancel</Button>
            </div>
          ) : (
            <Button type="submit" variant="primary" disabled={prompt.trim() === ""}>
              Draft outline
            </Button>
          )}
        </div>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}
