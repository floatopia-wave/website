import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { track } from "@/lib/analytics";

type Props = { messengerBase: string | null };

/**
 * Builds a message and hands it to Messenger, where the team already replies.
 * Swap for a server endpoint once an inquiry inbox exists (see docs/OUTSTANDING.md).
 */
export default function ContactForm({ messengerBase }: Props) {
  const [f, setF] = useState({ name: "", mobile: "", date: "", guests: "", message: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const text = () => [
    `Hi Floatopia! I'm ${f.name.trim()}.`,
    f.date ? `Date I'm interested in: ${f.date}` : null,
    f.guests ? `Number of guests: ${f.guests}` : null,
    f.mobile ? `Mobile: ${f.mobile}` : null,
    "",
    f.message.trim(),
  ].filter((l): l is string => l !== null).join("\n");

  const send = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.name.trim().length < 2) er.name = "Please enter your name.";
    if (f.message.trim().length < 5) er.message = "Please write a short message.";
    setErr(er);
    if (Object.keys(er).length) return;
    try { await navigator.clipboard.writeText(text()); } catch {}
    track("inquiry_sent", { channel: "messenger" });
    setDone(true);
    if (messengerBase) window.open(`${messengerBase}?text=${encodeURIComponent(text())}`, "_blank", "noopener");
  };

  const input = "input";
  return (
    <form onSubmit={send} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="field-label">Name</label>
          <input id="c-name" className={input} autoComplete="name" value={f.name} aria-invalid={!!err.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          {err.name && <p className="field-error">{err.name}</p>}
        </div>
        <div>
          <label htmlFor="c-mobile" className="field-label">Mobile <span className="font-semibold text-muted">(optional)</span></label>
          <input id="c-mobile" className={input} type="tel" autoComplete="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} />
        </div>
        <div>
          <label htmlFor="c-date" className="field-label">Preferred date <span className="font-semibold text-muted">(optional)</span></label>
          <input id="c-date" className={input} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        </div>
        <div>
          <label htmlFor="c-guests" className="field-label">Guests <span className="font-semibold text-muted">(optional)</span></label>
          <input id="c-guests" className={input} inputMode="numeric" value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
        </div>
      </div>
      <div>
        <label htmlFor="c-msg" className="field-label">Message</label>
        <textarea id="c-msg" rows={5} className={`${input} py-3`} value={f.message} aria-invalid={!!err.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        {err.message && <p className="field-error">{err.message}</p>}
      </div>
      <button type="submit" className="btn btn-primary w-full sm:w-auto"><MessageCircle size={18} /> Send via Messenger</button>
      {done ? (
        <p className="flex gap-2 rounded-xl bg-foam-100 p-4 text-sm text-deep-900" role="status">
          <Check size={18} className="flex-none text-sea-600" />
          Messenger is opening with your message. We've also copied it, so you can paste it if it doesn't appear.
        </p>
      ) : (
        <p className="flex gap-2 text-xs text-muted"><Copy size={14} className="flex-none" /> Your message opens in Messenger, where our team replies.</p>
      )}
    </form>
  );
}
