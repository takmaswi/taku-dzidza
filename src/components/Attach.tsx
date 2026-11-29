import { Camera, FileText, Paperclip, X } from "lucide-react";
import { useRef } from "react";
import { Link } from "react-router";
import type { Id } from "../../convex/_generated/dataModel";
import { copy } from "../copy/en";
import { ATTACH_ACCEPT, type Attached } from "./useAttach";
import { Menu } from "./ui";

/**
 * The paperclip in the question box and the attachments it adds
 * (src/components/useAttach.ts). Photo opens the phone's own picker, which
 * offers the camera or the gallery; File takes a PDF, a Word file, slides or
 * a picture. The menu opens upward in a docked box and downward near the
 * top of the screen (Home), so it is never cut off.
 */
export function AttachButton({ onFiles, disabled = false, up = true }: { onFiles: (files: File[]) => void; disabled?: boolean; up?: boolean }) {
  const t = copy.composer.attach;
  const photo = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const picked = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length > 0) onFiles(files);
  };
  return (
    <>
      <Menu
        className="chip-menu attach-menu"
        up={up}
        label={t.label}
        button={
          <span className="icon-button attach-button" aria-disabled={disabled}>
            <Paperclip size={18} aria-hidden="true" />
          </span>
        }
      >
        {(close) => (
          <>
            <button type="button" role="menuitem" className="menu-choice" disabled={disabled} onClick={() => (close(), photo.current?.click())}>
              <b>
                <Camera size={15} aria-hidden="true" /> {t.photo}
              </b>
              <span>{t.photoLine}</span>
            </button>
            <button type="button" role="menuitem" className="menu-choice" disabled={disabled} onClick={() => (close(), file.current?.click())}>
              <b>
                <FileText size={15} aria-hidden="true" /> {t.file}
              </b>
              <span>{t.fileLine}</span>
            </button>
          </>
        )}
      </Menu>
      <input ref={photo} type="file" hidden accept="image/*" data-testid="attach-photo" onChange={(e) => picked(e.target)} />
      <input ref={file} type="file" hidden multiple accept={ATTACH_ACCEPT} data-testid="attach-file" onChange={(e) => picked(e.target)} />
    </>
  );
}

/** The attachments waiting in the question box, each with a way to take it out, and the choice to keep them as notes. */
export function AttachTray({ items, onRemove, saveToNotes, onSaveToNotes, local = false }: { items: Attached[]; onRemove: (key: string) => void; saveToNotes?: boolean; onSaveToNotes?: (on: boolean) => void; local?: boolean }) {
  const t = copy.composer.attach;
  if (items.length === 0) return null;
  return (
    <div className="attach-tray" data-testid="attach-tray">
      {items.map((item) => (
        <span key={item.key} className={`attach-item${item.preview === null ? " file" : ""}`} data-uploading={item.id === null && !local ? "true" : undefined}>
          {item.preview !== null ? (
            <img src={item.preview} alt={t.photoAlt(item.name)} />
          ) : (
            <>
              <FileText size={18} aria-hidden="true" />
              <span className="attach-name">{item.name}</span>
            </>
          )}
          {item.id === null && !local && <span className="attach-state">{t.adding}</span>}
          <button type="button" className="attach-remove" aria-label={t.remove(item.name)} onClick={() => onRemove(item.key)}>
            <X size={14} aria-hidden="true" />
          </button>
        </span>
      ))}
      {onSaveToNotes !== undefined && (
        <label className="attach-save" title={t.saveLine}>
          <input type="checkbox" checked={saveToNotes === true} onChange={(e) => onSaveToNotes(e.target.checked)} />
          <span>{t.save}</span>
        </label>
      )}
    </div>
  );
}

export type SentAttachment = { _id: string; kind: string; name: string; pages: number | null; url: string | null; notebookId: Id<"notebooks"> | null };

/** Attachments on a sent question: the photo itself, or the file's name and pages, and a link to Quick notes when it was saved there. */
export function SentAttachments({ items }: { items: readonly SentAttachment[] }) {
  const t = copy.composer.attach;
  if (items.length === 0) return null;
  const saved = items.find((i) => i.notebookId !== null)?.notebookId ?? null;
  return (
    <div className="msg-attachments">
      {items.map((item) =>
        item.url !== null ? (
          <img key={item._id} className="msg-photo" src={item.url} alt={t.photoAlt(item.name)} loading="lazy" />
        ) : (
          <span key={item._id} className="msg-file">
            <FileText size={16} aria-hidden="true" />
            <span>
              <b>{item.name}</b>
              {item.pages !== null && <small>{t.pages(item.pages)}</small>}
            </span>
          </span>
        ),
      )}
      {saved !== null && (
        <Link className="msg-saved" to={`/n/${saved}`}>
          {t.savedTo}
        </Link>
      )}
    </div>
  );
}
