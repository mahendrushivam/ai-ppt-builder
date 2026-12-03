import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { newDocument } from "@/features/documents/utils/create";
import { importPhoto } from "@/services/assets/openverse-photos";
import { createSession } from "@/services/auth/sessions";
import { deleteUnusedAssets } from "@/services/db/assets-store";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";
import { gradientPng } from "@/testing/images";
import { POST as CREATE_DOCUMENT } from "../../documents/route";
import { PUT as SAVE_DOCUMENT } from "../../documents/[documentId]/route";
import { GET } from "../[assetId]/route";
import { POST } from "../route";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";

async function signedInAs(email: string) {
  const user = await insertUser(db, email);
  const { token } = await createSession(db, user.id, true);
  return { cookie: `session=${token}`, userId: user.id };
}
function upload(cookie: string, bytes: Buffer, name: string, type = "image/png") {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(bytes)], name, { type }));
  return POST(new Request(`${ORIGIN}/api/assets`, { method: "POST", headers: { origin: ORIGIN, cookie }, body: form }));
}
const download = (cookie: string, assetId: string) => GET(new Request(`${ORIGIN}/api/assets/${assetId}`, { headers: { cookie } }), { params: Promise.resolve({ assetId }) });
const json = (method: string, path: string, cookie: string, body: unknown) => new Request(`${ORIGIN}${path}`, { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify(body) });

describe("assets", () => {
  test("uploads: type and size from the bytes (a PNG named .jpg is a PNG), served only to the owner, inertly", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const response = await upload(priya.cookie, gradientPng(480, 300), "photo.jpg", "image/jpeg");
    expect(response.status).toBe(201);
    const asset = await response.json();
    expect(asset).toMatchObject({ assetId: expect.stringMatching(/^asset_[a-z0-9]{16}$/), width: 480, height: 300, mimeType: "image/png" });

    const served = await download(priya.cookie, asset.assetId);
    expect(served.status).toBe(200);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(served.headers.get("content-security-policy")).toBe("default-src 'none'");
    expect(Buffer.from(await served.arrayBuffer()).equals(gradientPng(480, 300))).toBe(true);

    const anil = await signedInAs(testEmail("anil"));
    expect((await download(anil.cookie, asset.assetId)).status).toBe(404);
  });

  test("refuses SVG and other files, and files over 5 MB; stores the same file once", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const svg = await upload(priya.cookie, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), "logo.svg", "image/svg+xml");
    expect(svg.status).toBe(415);
    expect((await svg.json()).error.message).toMatch(/logo.svg can't be used/);
    const big = Buffer.concat([gradientPng(), Buffer.alloc(5 * 1024 * 1024)]);
    expect((await upload(priya.cookie, big, "scan.png")).status).toBe(413);
    const first = await (await upload(priya.cookie, gradientPng(100, 100), "a.png")).json();
    const again = await (await upload(priya.cookie, gradientPng(100, 100), "copy of a.png")).json();
    expect(again.assetId).toBe(first.assetId);
  });

  test("a document can use the user's own images (recorded in document_assets), not someone else's", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const anil = await signedInAs(testEmail("anil"));
    const mine = await (await upload(priya.cookie, gradientPng(200, 100), "mine.png")).json();
    const theirs = await (await upload(anil.cookie, gradientPng(201, 100), "theirs.png")).json();
    const doc = newDocument();
    await CREATE_DOCUMENT(json("POST", "/api/documents", priya.cookie, { document: doc }));
    const withImage = (assetId: string) => ({ ...doc, content: { type: "doc", content: [{ type: "image", attrs: { assetId, alt: "A chart", width: 75, align: "center", caption: "", decorative: false } }] } });
    const params = { params: Promise.resolve({ documentId: doc.id }) };

    expect((await SAVE_DOCUMENT(json("PUT", `/api/documents/${doc.id}`, priya.cookie, { document: withImage(theirs.assetId), baseVersion: 0 }), params)).status).toBe(400);
    expect((await SAVE_DOCUMENT(json("PUT", `/api/documents/${doc.id}`, priya.cookie, { document: withImage(mine.assetId), baseVersion: 0 }), params)).status).toBe(200);
    const links = await db.execute<{ asset_id: string }>(sql`select asset_id from document_assets where document_id = ${doc.id}`);
    expect(links.rows.map((row) => row.asset_id)).toEqual([mine.assetId]);

    // Retention: an image a document uses is kept; an unused one older than a day is deleted.
    await db.execute(sql`update assets set created_at = now() - interval '2 days'`);
    expect(await deleteUnusedAssets(db)).toBe(1);
    const left = await db.execute<{ id: string }>(sql`select id from assets order by id`);
    expect(left.rows.map((row) => row.id)).toEqual([mine.assetId]);
  });

  test("imports an Openverse photo by its id: looked up, downloaded, sniffed, credited", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const id = "1b2c3d4e-0000-4000-8000-00000000abcd";
    const requested: string[] = [];
    const result = await importPhoto(db, priya.userId, id, new AbortController().signal, {
      fetchJson: async (url) => {
        requested.push(url);
        return { id, title: "Team workshop", url: "https://live.staticflickr.com/x.jpg", creator: "R. Menon", license: "by", license_version: "2.0", attribution: '"Team workshop" by R. Menon is licensed under CC BY 2.0.' };
      },
      fetchBytes: async () => gradientPng(640, 400),
    });
    expect(requested).toEqual([`https://api.openverse.org/v1/images/${id}/`]);
    expect(result).toMatchObject({ ok: true, asset: { width: 640, height: 400, attribution: '"Team workshop" by R. Menon is licensed under CC BY 2.0.' } });
    const [row] = (await db.execute<{ source: string; source_url: string }>(sql`select source, source_url from assets`)).rows;
    expect(row).toEqual({ source: "openverse", source_url: `https://openverse.org/image/${id}` });
    expect(await importPhoto(db, priya.userId, "../../admin", new AbortController().signal)).toMatchObject({ ok: false, reason: "not_found" });
  });
});
