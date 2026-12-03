import { errorResponse, requireUser } from "@/services/auth/guard";
import { getDb } from "@/services/db/client";
import { getExport } from "@/services/db/pdf-exports-store";
import { unavailable } from "@/services/documents/routes";

/** An export's status, for the dialog to poll (owner only). */
export async function GET(request: Request, { params }: RouteContext<"/api/pdf-exports/[exportId]">): Promise<Response> {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { exportId } = await params;
  try {
    const found = await getExport(getDb(), auth.user.id, exportId);
    return found ? Response.json({ export: found }) : errorResponse(404, "not_found", "This PDF doesn't exist.");
  } catch (error) {
    return unavailable("The PDF's status couldn't be read", error);
  }
}
