"use client";

import { ChevronDownIcon, CpuIcon, FlaskConicalIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { buttonClassName } from "@/design-system/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/design-system/components/dropdown-menu";
import { type AiModels, type ModelOption, useAiModels } from "../hooks/use-ai-models";
import { loadModelChoice, useModelChoiceStore } from "../hooks/use-model-choice";

type ModelPickerProps = {
  /** `compact` is the chat composer's smaller trigger. */
  variant?: "full" | "compact";
  disabled?: boolean;
};

/**
 * Chooses the AI model for building presentations (Phase 2, mock P2-08): models grouped by provider, the server's
 * default marked, models whose provider isn't set up shown disabled with the variable to set. One choice per
 * browser, shared by the prompt form and chat, and sent with every AI request.
 */
export function ModelPicker({ variant = "full", disabled = false }: ModelPickerProps) {
  const state = useAiModels();
  const choice = useModelChoiceStore((store) => store.model);
  const setChoice = useModelChoiceStore((store) => store.setModel);

  useEffect(() => loadModelChoice(), []);

  const models = state.status === "ready" ? state.models : null;
  const selected = models ? selectedModel(models, choice) : null;

  // A remembered model that is no longer offered or set up falls back to the default, visibly and for requests.
  useEffect(() => {
    if (models && choice !== null && selected?.key !== choice) setChoice(null);
  }, [models, choice, selected, setChoice]);

  const compact = variant === "compact";
  const triggerClass = `${buttonClassName({ size: "sm" })} ${compact ? "max-w-56" : "max-w-64"}`;

  if (!models || !selected) {
    // While loading (or if the list can't be loaded) requests use the server's default.
    return (
      <span className={`${triggerClass} text-muted-foreground`} aria-live="polite">
        <CpuIcon aria-hidden className="size-3.5" />
        {state.status === "failed" ? "Default model" : "Loading models…"}
      </span>
    );
  }

  const providers = [...new Set(models.models.map((model) => model.provider))];
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={triggerClass} disabled={disabled} aria-label={`AI model: ${selected.label} (${selected.providerLabel}). Change model`}>
        <CpuIcon aria-hidden className="size-3.5" />
        <span className="truncate">{selected.label}</span>
        {!compact && <span className="truncate text-muted-foreground">· {selected.providerLabel}</span>}
        <ChevronDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align={compact ? "start" : "end"} collisionPadding={8} className="w-80">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
          AI model for building presentations
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={selected.key}
          onValueChange={(key) => setChoice(key === models.defaultModel ? null : key)}
        >
          {providers.map((provider, index) => (
            <ProviderGroup key={provider} options={models.models.filter((model) => model.provider === provider)} withSeparator={index > 0} />
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/evals">
            <FlaskConicalIcon aria-hidden />
            How the models compare
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer">
          <Link href="/settings/ai">
            <SettingsIcon aria-hidden />
            Manage providers and models
          </Link>
        </DropdownMenuItem>
        <p className="px-1.5 py-1 text-xs text-muted-foreground">
          {models.mock
            ? "Mock AI: every model is answered by the mock, without keys."
            : "Used for the outline, every slide and chat edits. Models come from the server's configuration."}
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProviderGroup({ options, withSeparator }: { options: ModelOption[]; withSeparator: boolean }) {
  return (
    <>
      {withSeparator && <DropdownMenuSeparator />}
      <DropdownMenuLabel className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{options[0].providerLabel}</DropdownMenuLabel>
      {options.map((option) => (
        <DropdownMenuRadioItem key={option.key} value={option.key} disabled={!option.available} className="cursor-pointer items-start">
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="font-medium">{option.label}</span>
              {option.isDefault && <span className="rounded bg-muted px-1.5 text-[10px] font-semibold text-muted-foreground">Default</span>}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {option.available ? option.modelId : `Not configured: add a ${option.providerLabel} key in AI provider settings`}
            </span>
            {option.evaluation && <span className="block text-xs text-muted-foreground">{evaluationText(option.evaluation)}</span>}
          </span>
        </DropdownMenuRadioItem>
      ))}
    </>
  );
}

/** "16/21 cases · judge 4.3", from the latest evaluation run (mock runs are labelled). */
function evaluationText(evaluation: NonNullable<ModelOption["evaluation"]>): string {
  const judge = evaluation.judgeMean === null ? "" : ` · judge ${evaluation.judgeMean.toFixed(1)}`;
  return `${evaluation.passed}/${evaluation.total} cases${judge}${evaluation.mode === "mock" ? " (mock run)" : ""}`;
}

/** The chosen model if it can be used, else the server's default. */
function selectedModel(models: AiModels, choice: string | null): ModelOption | null {
  const chosen = choice === null ? undefined : models.models.find((model) => model.key === choice && model.available);
  return chosen ?? models.models.find((model) => model.key === models.defaultModel) ?? null;
}
