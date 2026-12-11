import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { errorText } from "../access";
import { useFlags } from "../classes/flags";
import { GuardianCodeForm } from "../classes/shared";
import { AppShell } from "../components/Layout";
import { ObjectArt } from "../components/ObjectArt";
import { copy } from "../copy/en";

/** Shown to a learner under 18 until a guardian consents. The profile query updates live when they do. */
export default function Guardian({ state }: { state: Doc<"profiles">["consentState"] }) {
  const createRequest = useMutation(api.accounts.consent.createRequest);
  const { signOut } = useAuthActions();
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = copy.guardian;
  const flags = useFlags();

  const make = async () => {
    setError(null);
    try {
      const { token } = await createRequest({});
      setLink(`${window.location.origin}/consent/${token}`);
    } catch (e) {
      setError(errorText(e, copy.errors.generic));
    }
  };

  return (
    <AppShell>
      <div className="narrow panel stack guardian">
        <div className="guardian-head">
          <h1>{t.title}</h1>
          <ObjectArt name="key" alt="" size={88} />
        </div>
        {state === "withdrawn" && <p className="notice">{t.withdrawn}</p>}
        <p>{t.body}</p>
        {link === null ? (
          <button className="pill" type="button" onClick={() => void make()}>
            {t.make}
          </button>
        ) : (
          <>
            <input type="text" readOnly value={link} aria-label="Link for your guardian" data-testid="consent-link" onFocus={(e) => e.target.select()} />
            <div className="actions">
              <a className="pill" href={`https://wa.me/?text=${encodeURIComponent(t.shareText + link)}`} target="_blank" rel="noreferrer">
                {t.whatsapp}
              </a>
              <button
                className="pill ghost"
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(link).then(() => setCopied(true));
                }}
              >
                {copied ? t.copied : t.copyLink}
              </button>
            </div>
            <p className="soft">{t.expires}</p>
            <p className="notice">{t.waiting}</p>
          </>
        )}
        {error !== null && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {flags.teacher && <GuardianCodeForm />}
        {/* Settings is not open yet at this point, so sign out stays here. */}
        <button type="button" className="pill ghost" onClick={() => void signOut()}>
          {copy.menu.signOut}
        </button>
      </div>
    </AppShell>
  );
}
