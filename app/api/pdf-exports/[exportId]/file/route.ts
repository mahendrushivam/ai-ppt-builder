import { slideFileName } from "@/features/export/utils/slide-export";
import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { getExportFile } from "@/services/db/pdf-exports-store";
import { unavailable } from "@/services/documents/routes";

/** The finished PDF (owner only, kept an hour). `?inline=1` shows it in the browser's viewer (the dialog's preview). */
export async function GET(request: Request, { params }: RouteContext<"/api/pdf-exports/[exportId]/file">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { exportId } = await params;
  try {
    const file = await getExportFile(getDb(), auth.user.id, exportId);
    if (!file) return errorResponse(404, "not_found", "This PDF isn't available any more. Export it again.");
    const name = slideFileName(file.title, 1).replace(/-slide-1\.png$/, ".pdf");
    const inline = new URL(request.url).searchParams.get("inline") === "1";
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(file.bytes.length),
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return unavailable("The PDF couldn't be downloaded", error);
  }
}
