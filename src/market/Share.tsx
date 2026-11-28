import { Check, Link2 } from "lucide-react";
import { useState } from "react";
import { copy } from "../copy/en";

/** The full address of a share path on this site, like https://site/notes/abc. */
function shareUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/**
 * Share a public page: copy the link, or open WhatsApp or LinkedIn with it.
 * The Worker gives the link its preview (worker/index.ts), so the message
 * itself only carries the words and the address.
 */
export function ShareButtons({ path, text }: { path: string; text: string }) {
  const t = copy.share;
  const [copied, setCopied] = useState(false);
  const url = shareUrl(path);
  const copyLink = () => {
    void navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => setCopied(false));
  };
  return (
    <div className="share-row" role="group" aria-label={t.label}>
      <button type="button" className="pill small ghost" onClick={copyLink}>
        {copied ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
        {copied ? t.copied : t.copy}
      </button>
      <a className="pill small ghost" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noopener noreferrer">
        {t.whatsapp}
      </a>
      <a className="pill small ghost" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">
        {t.linkedin}
      </a>
    </div>
  );
}
