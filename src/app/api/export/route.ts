import { getAuthUser } from "@/lib/auth";
import { getAllExercisesForUser, getAllSetsForUser } from "@/lib/data";
import { buildExportRows, buildExportWorkbook } from "@/lib/export";
import { getLocalDayKey, isValidTimeZone } from "@/lib/history";

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function jsonError(message: string, status: number): Response {
  return Response.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * GET /api/export?tz=<IANA timezone>
 *
 * Streams the signed-in user's sets as an .xlsx workbook. Auth is verified
 * here with getClaims() (the proxy is only an optimistic first line of
 * defence), every query is scoped to the signed-in user and RLS applies.
 * Archived exercises are included so the export matches the full history.
 * Invalid or missing timezones fall back to UTC.
 */
export async function GET(request: Request) {
  const auth = await getAuthUser();
  if (!auth) {
    return jsonError("You must be signed in to export.", 401);
  }

  const url = new URL(request.url);
  const tzParam = url.searchParams.get("tz");
  const timeZone = isValidTimeZone(tzParam) ? tzParam : "UTC";

  try {
    const [sets, exercises] = await Promise.all([
      getAllSetsForUser(auth.supabase, auth.user.id),
      getAllExercisesForUser(auth.supabase, auth.user.id),
    ]);

    const exercisesById = new Map(
      exercises.map((exercise) => [exercise.id, exercise]),
    );
    const rows = buildExportRows(sets, exercisesById, timeZone);
    const workbook = buildExportWorkbook(rows);
    const buffer = await workbook.xlsx.writeBuffer();
    const body = new Uint8Array(buffer);
    const filename = `gymtrack-export-${getLocalDayKey(new Date(), timeZone)}.xlsx`;

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": XLSX_MIME,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Excel export failed:", error);
    return jsonError("Could not build the export. Please try again.", 500);
  }
}
