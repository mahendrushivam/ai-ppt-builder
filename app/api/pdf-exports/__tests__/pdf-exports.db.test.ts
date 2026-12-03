import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { newDocument } from "@/features/documents/utils/create";
import { createSession } from "@/services/auth/sessions";
import { claimNextExport, deleteExpiredExports, failStaleExports, finishExport } from "@/services/db/pdf-exports-store";
import { createPrintToken } from "@/services/pdf/token";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";
import { gradientPng } from "@/testing/images";
import { GET as GET_ASSET } from "../../assets/[assetId]/route";
import { POST as UPLOAD } from "../../assets/route";
import { POST as CREATE } from "../../documents/route";
import { PUT as SAVE } from "../../documents/[documentId]/route";
import { POST as EXPORT } from "../../documents/[documentId]/pdf/route";
import { GET as FILE } from "../[exportId]/file/route";
import { GET as STATUS } from "../[exportId]/route";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";
const PDF = Buffer.from("%PDF-1.7\n% test\n");

beforeEach(() => {
  // Tests drive the queue themselves: no inline worker.
  vi.stubEnv("PDF_WORKER", "external");
  vi.stubEnv("PDF_PRINT_TOKEN_SECRET", "s".repeat(40));
});
afterEach(() => vi.unstubAllEnvs());

async function signedInAs(email: string) {
  const user = await insertUser(db, email);
  const { token } = await createSession(db, user.id, true);
  return { cookie: `session=${token}`, userId: user.id };
}
const json = (method: string, path: string, cookie: string, body?: unknown) =>
  new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
async function documentOf(cookie: string, title = "Q3 review") {
  const doc = newDocument({ title });
  await CREATE(json("POST", "/api/documents", cookie, { document: doc }));
  return doc;
}
const startExport = (cookie: string, documentId: string) => EXPORT(json("POST", `/api/documents/${documentId}/pdf`, cookie, {}), { params: Promise.resolve({ documentId }) });
const status = async (cookie: string, exportId: string) => (await (await STATUS(json("GET", `/api/pdf-exports/${exportId}`, cookie), { params: Promise.resolve({ exportId }) })).json()).export;
const file = (cookie: string, exportId: string, query = "") => FILE(json("GET", `/api/pdf-exports/${exportId}/file${query}`, cookie), { params: Promise.resolve({ exportId }) });

describe("PDF export queue", () => {
  test("queue → worker claims (with the version) → file downloaded by its owner only", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = await documentOf(priya.cookie, "Q3 Business Review");
    const queued = await startExport(priya.cookie, doc.id);
    expect(queued.status).toBe(202);
    const { export: created } = await queued.json();
    expect(created).toMatchObject({ status: "queued", downloadable: false });

    const job = await claimNextExport(db);
    expect(job).toMatchObject({ id: created.id, userId: priya.userId, documentId: doc.id, documentVersion: 0, options: { bookmarks: true } });
    expect(await claimNextExport(db)).toBeNull();
    expect(await status(priya.cookie, created.id)).toMatchObject({ status: "running", documentVersion: 0 });

    await finishExport(db, created.id, { bytes: PDF, pageCount: 4, durationMs: 900 });
    expect(await status(priya.cookie, created.id)).toMatchObject({ status: "succeeded", pageCount: 4, byteSize: PDF.length, downloadable: true });
    const download = await file(priya.cookie, created.id);
    expect(download.headers.get("content-type")).toBe("application/pdf");
    expect(download.headers.get("content-disposition")).toBe('attachment; filename="q3-business-review.pdf"');
    expect(Buffer.from(await download.arrayBuffer()).equals(PDF)).toBe(true);
    expect((await file(priya.cookie, created.id, "?inline=1")).headers.get("content-disposition")).toMatch(/^inline/);

    const anil = await signedInAs(testEmail("anil"));
    expect((await file(anil.cookie, created.id)).status).toBe(404);
    expect((await STATUS(json("GET", `/api/pdf-exports/${created.id}`, anil.cookie), { params: Promise.resolve({ exportId: created.id }) })).status).toBe(404);
    expect((await startExport(anil.cookie, doc.id)).status).toBe(404);
  });

  test("a second Export joins the active one; the rate limit is 10 per 10 minutes", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = await documentOf(priya.cookie);
    const first = await (await startExport(priya.cookie, doc.id)).json();
    const second = await (await startExport(priya.cookie, doc.id)).json();
    expect(second).toMatchObject({ joined: true, export: { id: first.export.id } });
    for (let index = 0; index < 9; index++) {
      const other = await documentOf(priya.cookie, `Doc ${index}`);
      expect((await startExport(priya.cookie, other.id)).status).toBe(202);
    }
    const eleventh = await documentOf(priya.cookie, "One too many");
    const limited = await startExport(priya.cookie, eleventh.id);
    expect(limited.status).toBe(429);
    expect((await limited.json()).error.message).toMatch(/10 PDFs every 10 minutes/);
  });

  test("a stopped worker's export fails with a reason; expired files and logs are removed", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const doc = await documentOf(priya.cookie);
    const { export: created } = await (await startExport(priya.cookie, doc.id)).json();
    await claimNextExport(db);
    await db.execute(sql`update pdf_exports set heartbeat_at = now() - interval '2 minutes' where id = ${created.id}`);
    expect(await failStaleExports(db)).toBe(1);
    expect(await status(priya.cookie, created.id)).toMatchObject({ status: "failed", error: expect.stringMatching(/worker stopped/) });

    const { export: again } = await (await startExport(priya.cookie, doc.id)).json();
    await claimNextExport(db);
    await finishExport(db, again.id, { bytes: PDF, pageCount: 1, durationMs: 10 });
    await db.execute(sql`update pdf_export_files set created_at = now() - interval '2 hours', expires_at = now() - interval '1 hour'`);
    expect(await deleteExpiredExports(db)).toEqual({ files: 1, exports: 0 });
    expect(await status(priya.cookie, again.id)).toMatchObject({ status: "succeeded", downloadable: false });
  });

  test("the print token opens only the images its own document uses", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const upload = async (bytes: Buffer) => {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(bytes)], "a.png", { type: "image/png" }));
      return (await (await UPLOAD(new Request(`${ORIGIN}/api/assets`, { method: "POST", headers: { origin: ORIGIN, cookie: priya.cookie }, body: form }))).json()).assetId as string;
    };
    const used = await upload(gradientPng(120, 80));
    const other = await upload(gradientPng(121, 80));
    const doc = await documentOf(priya.cookie);
    const withImage = { ...doc, content: { type: "doc", content: [{ type: "image", attrs: { assetId: used, alt: "x", decorative: false, caption: "", width: 75, align: "center" } }] } };
    await SAVE(json("PUT", `/api/documents/${doc.id}`, priya.cookie, { document: withImage, baseVersion: 0 }), { params: Promise.resolve({ documentId: doc.id }) });

    const token = createPrintToken({ userId: priya.userId, documentId: doc.id });
    const asWorker = (assetId: string, printToken = token) => GET_ASSET(new Request(`${ORIGIN}/api/assets/${assetId}?print=${encodeURIComponent(printToken)}`), { params: Promise.resolve({ assetId }) });
    expect((await asWorker(used)).status).toBe(200);
    expect((await asWorker(other)).status).toBe(404);
    expect((await asWorker(used, `${token}x`)).status).toBe(401);
  });

  test("privacy: deleting an account deletes its documents, images, export log and files, and nobody else's", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const anil = await signedInAs(testEmail("anil"));
    for (const person of [priya, anil]) {
      const form = new FormData();
      form.set("file", new File([new Uint8Array(gradientPng(50 + person.cookie.length % 7, 40))], "a.png", { type: "image/png" }));
      const assetId = (await (await UPLOAD(new Request(`${ORIGIN}/api/assets`, { method: "POST", headers: { origin: ORIGIN, cookie: person.cookie }, body: form }))).json()).assetId;
      const doc = await documentOf(person.cookie);
      const withImage = { ...doc, content: { type: "doc", content: [{ type: "image", attrs: { assetId, alt: "x", decorative: false, caption: "", width: 75, align: "center" } }] } };
      await SAVE(json("PUT", `/api/documents/${doc.id}`, person.cookie, { document: withImage, baseVersion: 0 }), { params: Promise.resolve({ documentId: doc.id }) });
      const { export: created } = await (await startExport(person.cookie, doc.id)).json();
      await claimNextExport(db);
      await finishExport(db, created.id, { bytes: PDF, pageCount: 1, durationMs: 5 });
    }
    const counts = async () =>
      (await db.execute<{ documents: number; assets: number; links: number; exports: number; files: number }>(sql`select
        (select count(*)::int from documents) as documents, (select count(*)::int from assets) as assets,
        (select count(*)::int from document_assets) as links, (select count(*)::int from pdf_exports) as exports,
        (select count(*)::int from pdf_export_files) as files`)).rows[0];
    expect(await counts()).toEqual({ documents: 2, assets: 2, links: 2, exports: 2, files: 2 });
    await db.execute(sql`delete from users where id = ${priya.userId}`);
    expect(await counts()).toEqual({ documents: 1, assets: 1, links: 1, exports: 1, files: 1 });
    // The foreign key is checked at commit, not switched off: an image a document still uses can't be deleted alone.
    await expect(db.execute(sql`delete from assets where user_id = ${anil.userId}`)).rejects.toThrow();
    expect(await counts()).toEqual({ documents: 1, assets: 1, links: 1, exports: 1, files: 1 });
  });
});
