import { useEffect, useRef } from "react";

declare global {
  interface Window {
    adsbygoogle?: { push: (...options: Record<string, never>[]) => unknown };
  }
}

const CLIENT = "ca-pub-1726334397181608";

/** A responsive manual ad unit. The AdSense loader is in the trusted HTML head. */
export function AdUnit() {
  const slot = useRef<HTMLModElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ins = slot.current;
      if (!ins || ins.hasAttribute("data-adsbygoogle-status")) return;

      // Never create a second loader dynamically. If the static trusted loader
      // is missing, fail closed and leave a useful diagnostic in the console.
      const loader = document.querySelector<HTMLScriptElement>(
        'script[src^="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]',
      );
      if (!loader) {
        console.error("DocBit: AdSense loader is missing from the HTML head.");
        return;
      }
      if (!loader.nonce) {
        console.error("DocBit: AdSense loader has no response nonce; check the Netlify CSP Edge Function.");
        return;
      }

      try {
        const queue: Record<string, never>[] = [];
        (window.adsbygoogle ??= queue).push({});
      } catch (error) {
        console.error("DocBit: AdSense slot initialization failed.", error);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  return (
    <aside aria-label="Advertisement" className="manual-ad-unit">
      <p className="mb-2 text-center text-xs text-muted-foreground">Advertisement</p>
      <ins
        ref={slot}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={CLIENT}
        data-ad-slot="3138731700"
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
