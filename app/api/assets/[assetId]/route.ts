import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { readAsset, readAssetForDocument } from "@/services/db/assets-store";
import { unavailable } from "@/services/documents/routes";
import { verifyPrintToken } from "@/services/pdf/token";

/**
 * An image's bytes, for its owner only, or for the PDF worker with a print token (only images that token's document
 * uses). Served inertly: the sniffed type, nosniff, and a CSP that allows nothing.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/assets/[assetId]">): Promise<Response> {
  const { assetId } = await params;
  const claims = verifyPrintToken(new URL(request.url).searchParams.get("print"));
  const auth = claims ? null : await requireUser(request);
  if (auth && !auth.ok) return auth.response;
  try {
    const asset = claims ? await readAssetForDocument(getDb(), claims.userId, claims.documentId, assetId) : await readAsset(getDb(), auth!.ok ? auth!.user.id : "", assetId);
    if (!asset) return errorResponse(404, "not_found", "This image doesn't exist, or belongs to another account.");
    return new Response(new Uint8Array(asset.bytes), {
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(asset.bytes.length),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
        "Content-Disposition": "inline",
        // Assets never change (a new file is a new asset), and they're private to the user.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    return unavailable("The image couldn't be loaded", error);
  }
}
