import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { receipt } from "@/lib/staff-api.server";
import { isRef, requireStaff, respond } from "@/lib/staff-guard.server";

export const prerender = false;

/** The booking's PDF receipt (made on approval; made now if it's missing). */
export const GET: APIRoute = async ({ request, url }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  const ref = url.searchParams.get("ref");
  if (!isRef(ref)) return json({ ok: false, error: "Invalid reference." }, 400);
  const r = await receipt(g.session, ref);
  if (!r.ok) return respond(request, r);
  if (r.data.mimeType !== "application/pdf") return json({ ok: false, error: "Unsupported file." }, 415);
  return new Response(Buffer.from(r.data.base64, "base64"), {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="Receipt-${ref}.pdf"`,
    },
  });
};
