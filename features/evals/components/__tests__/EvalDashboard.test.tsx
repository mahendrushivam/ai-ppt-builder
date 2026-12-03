import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import type { EvalRunOptions } from "@/features/evals/schema";
import { GROQ, runDetail, runListItem, SARVAM } from "@/testing/evals";
import { server } from "@/testing/msw/server";
import { EvalDashboard } from "../EvalDashboard";

const OPTIONS: EvalRunOptions = {
  enabled: true,
  mode: "live",
  judge: "gemini:gemini-3.8-flash",
  altJudge: "groq:openai/gpt-oss-120b",
  models: [
    { key: SARVAM.model, label: "Sarvam 105B", providerLabel: "Sarvam", note: null, configured: true },
    { key: GROQ.model, label: "GPT-OSS 120B", providerLabel: "Groq", note: null, configured: true },
    { key: "groq:moonshotai/kimi-k2-instruct-0905", label: "Kimi K2 Instruct", providerLabel: "Groq", note: "Built for tool use, no reasoning step", configured: true },
    { key: "gemini:gemini-3.8-flash", label: "Gemini 3.8 Flash", providerLabel: "Gemini", note: "GEMINI_API_KEY isn't set on the server", configured: false },
  ],
  cases: [
    { id: "EC-01", title: "Outline follows the brief", task: "outline" },
    { id: "EC-08", title: "A targeted edit touches only slide 3", task: "chat" },
    { id: "EC-15", title: "Unsupported: embed a video", task: "chat" },
  ],
  limits: { maxRunning: 3, maxQueued: 10 },
};

function renderDashboard(props: Partial<Parameters<typeof EvalDashboard>[0]> = {}) {
  return render(<EvalDashboard initialRuns={[runListItem()]} initialDetail={runDetail()} options={OPTIONS} defaultModel={SARVAM.model} {...props} />);
}

describe("EvalDashboard", () => {
  test("shows each model's results with the change since the previous run, and the case × model matrix", () => {
    renderDashboard();

    const sarvam = screen.getByRole("article", { name: "Sarvam 105B (Sarvam)" });
    expect(within(sarvam).getByText("Default")).toBeInTheDocument();
    expect(within(sarvam).getByText("4.3")).toBeInTheDocument();
    expect(within(sarvam).getByText(/\+1/)).toHaveAccessibleName(/cases passed compared with the run of/);
    const groq = screen.getByRole("article", { name: "GPT-OSS 120B (Groq)" });
    expect(within(groq).getByText(/−1/)).toBeInTheDocument();

    const table = screen.getByRole("table", { name: /Results by case and model/ });
    expect(within(table).getByRole("button", { name: "EC-01 on Sarvam 105B: passed, judge 4.6" })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "EC-08 on Sarvam 105B: passed (checked by rules)" })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: "EC-08 on GPT-OSS 120B: failed, slide 5 also changed" })).toBeInTheDocument();
    expect(screen.getByText("Live providers")).toBeInTheDocument();
    expect(screen.getByText("Commit 73dc15c")).toBeInTheDocument();
  });

  test("a selected cell shows the checks, the judge's reasons and the output; arrow keys move between cells", async () => {
    const user = userEvent.setup();
    renderDashboard();

    // The first result is shown before anything is selected.
    const detail = () => screen.getByRole("region", { name: /^EC-\d\d · / });
    expect(within(detail()).getByText("Covers every topic.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /EC-08 on GPT-OSS 120B/ }));
    expect(within(detail()).getByRole("heading", { name: "EC-08 · A targeted edit touches only slide 3" })).toBeInTheDocument();
    expect(within(detail()).getByText("Only slide 3 changed")).toBeInTheDocument();
    expect(within(detail()).getByText("slide 5 also changed")).toBeInTheDocument();
    expect(within(detail()).getByText("I tightened slides 3 and 5.")).toBeInTheDocument();

    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: /EC-08 on Sarvam 105B/ })).toHaveFocus();
    expect(within(detail()).getByText("I shortened slide 3.")).toBeInTheDocument();
    await user.click(within(detail()).getByRole("button", { name: "View the slides (1)" }));
    expect(within(detail()).getByRole("listitem", { name: "Slide 1: Q3 Product Roadmap" })).toBeInTheDocument();
  });

  test("without runs, explains how to start one", () => {
    renderDashboard({ initialRuns: [], initialDetail: null });

    expect(screen.getByRole("heading", { name: "No evaluation yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run an evaluation" })).toBeInTheDocument();
  });

  test("mock runs are labelled as such", () => {
    renderDashboard({ initialRuns: [runListItem({ mode: "mock" })], initialDetail: runDetail({ mode: "mock" }) });

    expect(screen.getByText(/A mock run: every model gave the same canned answers/)).toBeInTheDocument();
  });

  test("starts a run with the chosen models, cases and repeats, then shows it while it runs", async () => {
    const queuedId = "7d9a3b8e-1111-4c1e-9a55-000000000009";
    const requests: unknown[] = [];
    const queued = runListItem({ id: queuedId, status: "running", source: "dashboard", mine: true, triggeredBy: "Priya Sharma", progress: { done: 1, total: 4 }, summary: null, createdAt: "2026-11-18T15:00:00.000Z" });
    server.use(
      http.post("*/api/evals/runs", async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json({ id: queuedId }, { status: 202 });
      }),
      http.get("*/api/evals/runs", () => HttpResponse.json({ runs: [queued, runListItem()] })),
      http.get(`*/api/evals/runs/${queuedId}`, () => HttpResponse.json(runDetail({ ...queued, comparison: null, results: runDetail().results.slice(0, 1) }))),
    );
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole("button", { name: "Run an evaluation" }));
    const dialog = screen.getByRole("dialog", { name: "Run an evaluation" });
    expect(within(dialog).getByRole("checkbox", { name: /Gemini 3.8 Flash/ })).toBeDisabled();
    await user.click(within(dialog).getByRole("checkbox", { name: /Sarvam 105B/ }));
    await user.click(within(dialog).getByRole("checkbox", { name: /Kimi K2 Instruct/ }));
    await user.click(within(dialog).getByRole("checkbox", { name: "Requests the app can't do" }));
    await user.click(within(dialog).getByRole("radio", { name: "2 times" }));
    await user.click(within(dialog).getByRole("button", { name: "Start evaluation" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toEqual([{ models: [GROQ.model, "groq:moonshotai/kimi-k2-instruct-0905"], caseIds: ["EC-01", "EC-08"], repeats: 2 }]);
    expect(await screen.findByText("Running: 1 of 4 case runs done. Results appear as they arrive.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progress" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("button", { name: /Cancel the run started/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "EC-08 on GPT-OSS 120B: waiting" })).toHaveTextContent("Waiting");
    // One queued or running evaluation per user.
    expect(screen.getByRole("button", { name: "Run an evaluation" })).toBeDisabled();
    expect(screen.getByText("Your evaluation is in progress; start another when it ends.")).toBeInTheDocument();
  });

  test("a refused start explains why, in the dialog", async () => {
    server.use(
      http.post("*/api/evals/runs", () =>
        HttpResponse.json({ error: { code: "run_active", message: "You already have an evaluation queued or running. Wait for it to finish, or cancel it.", retryable: false } }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole("button", { name: "Run an evaluation" }));
    await user.click(screen.getByRole("button", { name: "Start evaluation" }));

    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("You already have an evaluation queued or running.");
  });

  test("while a run is active the page polls, and shows it finish", async () => {
    const running = runListItem({ status: "running", source: "dashboard", mine: true, progress: { done: 2, total: 4 }, summary: null });
    let calls = 0;
    server.use(
      http.get("*/api/evals/runs", () => {
        calls += 1;
        return HttpResponse.json({ runs: [runListItem()] });
      }),
      http.get(`*/api/evals/runs/${running.id}`, () => HttpResponse.json(runDetail())),
    );
    renderDashboard({ initialRuns: [running], initialDetail: runDetail({ ...running, comparison: null }) });

    expect(screen.getByText(/Running: 2 of 4/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { name: /Run of/ }).parentElement).toHaveTextContent("Finished"), { timeout: 4000 });
    expect(calls).toBeGreaterThan(0);
  });

  test("a user cancels their own active run", async () => {
    const running = runListItem({ status: "running", source: "dashboard", mine: true, summary: null });
    const cancelled: string[] = [];
    server.use(
      http.post(`*/api/evals/runs/${running.id}/cancel`, ({ params }) => {
        cancelled.push(String(params.runId ?? running.id));
        return HttpResponse.json({ cancelled: true });
      }),
      http.get("*/api/evals/runs", () => HttpResponse.json({ runs: [{ ...running, status: "cancelled" }] })),
      http.get(`*/api/evals/runs/${running.id}`, () => HttpResponse.json(runDetail({ ...running, status: "cancelled", comparison: null }))),
    );
    const user = userEvent.setup();
    renderDashboard({ initialRuns: [running], initialDetail: runDetail({ ...running, comparison: null }) });

    await user.click(screen.getByRole("button", { name: /Cancel the run started/ }));

    await waitFor(() => expect(screen.queryByRole("button", { name: /Cancel the run started/ })).not.toBeInTheDocument());
    expect(cancelled).toHaveLength(1);
  });
});
