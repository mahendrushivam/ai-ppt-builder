import type { JSONContent } from "@tiptap/core";
import { describe, expect, test } from "vitest";
import { newDocument } from "@/features/documents/utils/create";
import type { Doc } from "@/features/documents/types";
import { createSession } from "@/services/auth/sessions";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

const ANIL_EMAIL = testEmail("anil");
import { DELETE, GET as GET_ONE, PATCH, PUT } from "../[documentId]/route";
import { POST as DUPLICATE } from "../[documentId]/duplicate/route";
import { GET, POST } from "../route";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";

async function signedInAs(email: string) {
  const user = await insertUser(db, email);
  const { token } = await createSession(db, user.id, true);
  return `session=${token}`;
}
function request(method: string, path: string, cookie: string, body?: unknown) {
  return new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const params = (documentId: string) => ({ params: Promise.resolve({ documentId }) });
const p = (text: string): JSONContent => ({ type: "paragraph", content: [{ type: "text", text }] });
const withContent = (doc: Doc, ...content: JSONContent[]): Doc => ({ ...doc, content: { type: "doc", content } });

const create = (cookie: string, document: Doc) => POST(request("POST", "/api/documents", cookie, { document }));
const save = (cookie: string, document: Doc, baseVersion: number, pages?: number) =>
  PUT(request("PUT", `/api/documents/${document.id}`, cookie, { document, baseVersion, pages }), params(document.id));
const list = async (cookie: string, query = "") => (await GET(request("GET", `/api/documents${query}`, cookie))).json();

describe("documents API", () => {
  test("creates, saves new versions, reads back, and lists with derived data", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = newDocument({ title: "Q3 Business Review" });
    expect((await create(priya, doc)).status).toBe(201);

    const edited = withContent(doc, { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Summary" }] }, p("Revenue grew 12% quarter on quarter."), p("तीसरी तिमाही में राजस्व बढ़ा।"));
    expect(await (await save(priya, edited, 0, 3)).json()).toEqual({ version: 1 });

    const read = await (await GET_ONE(request("GET", `/api/documents/${doc.id}`, priya), params(doc.id))).json();
    expect(read.version).toBe(1);
    expect(read.document.content.content[1].content[0].text).toBe("Revenue grew 12% quarter on quarter.");

    const listed = await list(priya);
    expect(listed).toMatchObject({ total: 1, nextOffset: null, items: [{ id: doc.id, title: "Q3 Business Review", excerpt: "Revenue grew 12% quarter on quarter.", pageEstimate: 3, stats: { images: 0, charts: 0, tables: 0 }, version: 1 }] });
    expect(listed.items[0].wordCount).toBeGreaterThan(8);
    expect(listed.items[0].preview).toHaveLength(3);
    expect(listed.items[0].createdBy).toMatchObject({ name: "Priya Sharma" });
  });

  test("refuses a save based on an old version, returning the saved copy (conflict)", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = newDocument();
    await create(priya, doc);
    await save(priya, withContent(doc, p("from tab A")), 0);
    const response = await save(priya, withContent(doc, p("from tab B")), 0);
    expect(response.status).toBe(409);
    const body = await response.json();
    expect(body.current).toMatchObject({ version: 1, document: { content: { content: [{ content: [{ text: "from tab A" }] }] } } });
  });

  test("validates on the server: unsafe links, unknown nodes, foreign images and the 25-page limit", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = newDocument();
    await create(priya, doc);
    const link = withContent(doc, { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] }] });
    expect(await (await save(priya, link, 0)).json()).toMatchObject({ error: { code: "invalid_document" } });
    const script = withContent(doc, { type: "script", content: [] } as JSONContent);
    expect((await save(priya, script, 0)).status).toBe(400);
    const foreign = withContent(doc, { type: "image", attrs: { assetId: "asset_0000000000000000", alt: "x", width: 75, align: "center", caption: "", decorative: false } });
    expect(await (await save(priya, foreign, 0)).json()).toMatchObject({ error: { code: "unknown_images", assetIds: ["asset_0000000000000000"] } });
    const long = withContent(doc, ...Array.from({ length: 26 }, () => [p("page"), { type: "pageBreak" }]).flat());
    const tooLong = await save(priya, long, 0);
    expect(tooLong.status).toBe(413);
    expect((await tooLong.json()).error.message).toMatch(/up to 25 pages/);
  });

  test("another user's document is indistinguishable from a missing one", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const anil = await signedInAs(ANIL_EMAIL);
    const doc = newDocument();
    await create(priya, doc);
    expect((await GET_ONE(request("GET", `/api/documents/${doc.id}`, anil), params(doc.id))).status).toBe(404);
    expect((await save(anil, withContent(doc, p("hijack")), 0)).status).toBe(404);
    expect((await create(anil, doc)).status).toBe(409);
    expect(await (await create(anil, doc)).json()).toMatchObject({ current: null });
    await DELETE(request("DELETE", `/api/documents/${doc.id}`, anil), params(doc.id));
    expect((await list(priya)).total).toBe(1);
    expect((await list(anil)).total).toBe(0);
  });

  test("searches titles and text (prefixes, Hindi), sorts and pages", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    for (const [title, text] of [["Vendor policy", "Tiers and approvals"], ["Q3 review", "Revenue grew in every region"], ["राजस्व रिपोर्ट", "तीसरी तिमाही"]]) {
      const doc = newDocument({ title });
      await create(priya, doc);
      await save(priya, withContent(doc, p(text)), 0);
    }
    expect((await list(priya, "?q=reven")).items.map((item: { title: string }) => item.title)).toEqual(["Q3 review"]);
    expect((await list(priya, "?q=" + encodeURIComponent("तीसरी"))).items.map((item: { title: string }) => item.title)).toEqual(["राजस्व रिपोर्ट"]);
    expect((await list(priya, "?q=" + encodeURIComponent("&|!:*()"))).total).toBe(3);
    expect((await list(priya, "?sort=name")).items.map((item: { title: string }) => item.title)).toEqual(["Q3 review", "Vendor policy", "राजस्व रिपोर्ट"]);
    for (let index = 0; index < 12; index++) await create(priya, newDocument({ title: `Extra ${index}` }));
    const first = await list(priya);
    expect(first).toMatchObject({ total: 15, nextOffset: 12 });
    expect((await list(priya, "?offset=12")).items).toHaveLength(3);
  });

  test("renames with the version, and duplicates", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = newDocument({ title: "Draft" });
    await create(priya, doc);
    const renamed = await PATCH(request("PATCH", `/api/documents/${doc.id}`, priya, { title: "Final", baseVersion: 0 }), params(doc.id));
    expect(await renamed.json()).toMatchObject({ version: 1, document: { title: "Final" } });
    expect((await PATCH(request("PATCH", `/api/documents/${doc.id}`, priya, { title: "Stale", baseVersion: 0 }), params(doc.id))).status).toBe(409);
    const copy = await (await DUPLICATE(request("POST", `/api/documents/${doc.id}/duplicate`, priya), params(doc.id))).json();
    expect(copy).toMatchObject({ version: 0, document: { title: "Copy of Final" } });
    expect(copy.document.id).not.toBe(doc.id);
    expect((await list(priya)).total).toBe(2);
  });

  test("requires a session and a same-site request", async () => {
    expect((await GET(request("GET", "/api/documents", ""))).status).toBe(401);
    const priya = await signedInAs(PRIYA_EMAIL);
    const crossSite = new Request(`${ORIGIN}/api/documents`, { method: "POST", headers: { origin: "https://evil.example", cookie: priya }, body: "{}" });
    expect((await POST(crossSite)).status).toBe(403);
  });
});
