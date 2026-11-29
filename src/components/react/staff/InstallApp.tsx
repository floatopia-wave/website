import { useEffect, useState } from "react";
import { Download } from "lucide-react";

// Chrome on Android fires `beforeinstallprompt` when the staff page can be installed as an app.
// We keep that event and show an "Install app" button; tapping it opens Chrome's own install dialog.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let saved: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); saved = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { saved = null; listeners.forEach((f) => f()); });
}

export default function InstallApp({ className = "" }: { className?: string }) {
  const [ev, setEv] = useState<InstallEvent | null>(saved);
  useEffect(() => {
    const f = () => setEv(saved);
    listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  if (!ev) return null;
  const install = async () => {
    await ev.prompt();
    await ev.userChoice.catch(() => null);
    saved = null;
    setEv(null);
  };
  return (
    <button onClick={() => void install()} className={className} aria-label="Install the staff app on this phone" title="Install the staff app on this phone">
      <Download size={18} /><span>Install app</span>
    </button>
  );
}
