import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import type { DocumentSummary } from "@/features/documents/types";
import { server } from "@/testing/msw/server";
import { routerMock } from "@/testing/mocks/next-navigation";
import { DocumentsList } from "../DocumentsList";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

const summary = (id: string, title: string, extra: Partial<DocumentSummary> = {}): DocumentSummary => ({
  id,
  title,
  excerpt: "",
  wordCount: 1284,
  pageEstimate: 4,
  stats: { images: 1, charts: 2, tables: 0 },
  preview: [{ type: "paragraph", content: [{ type: "text", text: `${title} body` }] }],
  version: 3,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  createdBy: null,
  ...extra,
});

describe("DocumentsList", () => {
  test("lists documents with size and contents, and searches on the server", async () => {
    const queries: (string | null)[] = [];
    server.use(
      http.get("*/api/documents", ({ request }) => {
        const q = new URL(request.url).searchParams.get("q");
        queries.push(q);
        const items = q ? [summary("doc_aaaaaaaaaaa2", "Vendor policy")] : [summary("doc_aaaaaaaaaaa1", "Q3 Business Review"), summary("doc_aaaaaaaaaaa2", "Vendor policy")];
        return HttpResponse.json({ items, total: items.length, nextOffset: null });
      }),
    );
    render(<DocumentsList />);
    const list = await screen.findByRole("list", { name: "Documents" });
    expect(within(list).getAllByRole("listitem").filter((item) => item.querySelector("h3"))).toHaveLength(2);
    expect(screen.getByText("2 documents, saved to your account")).toBeInTheDocument();
    expect(screen.getAllByText("4 pages · 1,284 words · just now")).toHaveLength(2);
    expect(screen.getAllByText("2 charts")).toHaveLength(2);

    await userEvent.type(screen.getByRole("searchbox", { name: "Search titles and text" }), "vendor");
    await waitFor(() => expect(screen.getByText("1 match")).toBeInTheDocument());
    expect(queries.at(-1)).toBe("vendor");
  });

  test("an empty account offers a new document, which is created and opened", async () => {
    let created: { document: { id: string } } | null = null;
    server.use(
      http.get("*/api/documents", () => HttpResponse.json({ items: [], total: 0, nextOffset: null })),
      http.post("*/api/documents", async ({ request }) => {
        created = (await request.json()) as { document: { id: string } };
        return HttpResponse.json({ version: 0 }, { status: 201 });
      }),
    );
    render(<DocumentsList />);
    expect(await screen.findByRole("heading", { name: "No documents yet" })).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: /New document/ })[1]);
    await waitFor(() => expect(routerMock.push).toHaveBeenCalledWith(`/documents/${created!.document.id}`));
  });

  test("deletes only after confirming", async () => {
    let deleted = "";
    server.use(
      http.get("*/api/documents", () => HttpResponse.json({ items: [summary("doc_aaaaaaaaaaa1", "Old notes")], total: 1, nextOffset: null })),
      http.delete("*/api/documents/:id", ({ params }) => {
        deleted = String(params.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(<DocumentsList />);
    await userEvent.click(await screen.findByRole("button", { name: "Actions for Old notes" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Delete/ }));
    expect(deleted).toBe("");
    await userEvent.click(screen.getByRole("button", { name: "Delete document" }));
    await waitFor(() => expect(deleted).toBe("doc_aaaaaaaaaaa1"));
    expect(screen.queryByText("Old notes")).not.toBeInTheDocument();
  });
});
