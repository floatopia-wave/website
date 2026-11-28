import type { APIRoute } from "astro";
import { json } from "@/lib/http.server";
import { proof } from "@/lib/staff-api.server";
import { isRef, requireStaff, respond } from "@/lib/staff-guard.server";

export const prerender = false;

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf", "image/svg+xml"];

/** Streams a booking's payment proof from Drive, so staff don't need access to the owner's Drive. */
export const GET: APIRoute = async ({ request, url }) => {
  const g = requireStaff(request);
  if (!g.ok) return g.response;
  const ref = url.searchParams.get("ref");
  if (!isRef(ref)) return json({ ok: false, error: "Invalid reference." }, 400);
  const r = await proof(g.session, ref);
  if (!r.ok) return respond(request, r);
  if (!TYPES.includes(r.data.mimeType)) return json({ ok: false, error: "Unsupported file." }, 415);
  return new Response(Buffer.from(r.data.base64, "base64"), {
    headers: {
      "Content-Type": r.data.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Shown inline in the dashboard; SVG (demo only) gets no script execution.
      "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": `inline; filename="${ref}-proof"`,
    },
  });
};
