import { ASSET_LIMITS } from "@/features/documents/limits";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { addAsset } from "@/services/db/assets-store";
import { unavailable } from "@/services/documents/routes";

/** Uploads an image (multipart field "file"). The type is sniffed from the bytes; ≤ 5 MB; a 200 MB quota per user. */
export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (Number(request.headers.get("content-length") ?? 0) > ASSET_LIMITS.bytes + 64 * 1024) {
    return errorResponse(413, "too_large", `Images can be up to ${ASSET_LIMITS.bytes / 1024 / 1024} MB.`);
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return errorResponse(400, "invalid_request", "Send the image as a form upload.");
  }
  if (!(file instanceof File)) return errorResponse(400, "invalid_request", "No image was sent.");
  if (file.size > ASSET_LIMITS.bytes) return errorResponse(413, "too_large", `Images can be up to ${ASSET_LIMITS.bytes / 1024 / 1024} MB; ${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB.`);
  try {
    const result = await addAsset(getDb(), auth.user.id, Buffer.from(await file.arrayBuffer()), { kind: "upload" });
    if (result.ok) return Response.json(result.asset, { status: 201 });
    return errorResponse(result.reason === "unsupported" ? 415 : 413, result.reason, result.reason === "unsupported" ? `${file.name} can't be used. Use a PNG, JPEG, WebP or GIF image.` : result.message);
  } catch (error) {
    return unavailable("The image couldn't be saved", error);
  }
}
