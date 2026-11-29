import { ConvexError } from "convex/values";
import { useMutation } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { ATTACH_LIMITS, fileKind, type FileKind } from "../../convex/sources/limits";
import { copy } from "../copy/en";

/**
 * Photos and files attached to a question (convex/chat/attachments.ts). The
 * browser shrinks a big photo before it is sent, which also turns a photo the
 * phone saved in another format into a JPEG; the server checks everything
 * again.
 */

export const ATTACH_ACCEPT = ".pdf,.docx,.pptx,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation";
const MAX_SIDE = 2048;
const SMALL_PHOTO = 1.5 * 1024 * 1024;
const MB = 1024 * 1024;

/** One attachment in the question box: a picture to show for photos, and the server's id once it has arrived. */
export type Attached = { key: string; name: string; kind: FileKind; preview: string | null; pages?: number; id: Id<"chatAttachments"> | null; file: File };

/** A photo the browser can draw, made no bigger than it needs to be: at most 2048 pixels on its long side, as a JPEG. */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const known = fileKind(file.type, file.name) === "image";
  if (known && scale === 1 && file.size <= SMALL_PHOTO) return (bitmap.close(), file);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (blob === null) return file;
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
}

/** The friendly reason a file cannot be attached here, or null. */
export function attachProblem(file: File, count: number, maxFiles: number = ATTACH_LIMITS.perQuestion): string | null {
  const t = copy.composer.attach;
  if (count >= maxFiles) return t.tooMany(maxFiles);
  if (fileKind(file.type, file.name) === null) return t.kind;
  if (file.size > ATTACH_LIMITS.maxFileBytes) return t.size(ATTACH_LIMITS.maxFileBytes / MB);
  return null;
}

/** Shrinks and checks picked files. Returns the ones that can go, and the first problem. */
export async function prepareFiles(files: readonly File[], already: number, maxFiles?: number): Promise<{ ready: Attached[]; problem: string | null }> {
  const ready: Attached[] = [];
  let problem: string | null = null;
  for (const raw of files) {
    const file = await shrinkImage(raw);
    const why = attachProblem(file, already + ready.length, maxFiles);
    const kind = fileKind(file.type, file.name);
    if (why !== null || kind === null) {
      problem ??= why;
      continue;
    }
    ready.push({ key: `${Date.now()}:${Math.random()}`, name: file.name, kind, preview: kind === "image" ? URL.createObjectURL(file) : null, id: null, file });
  }
  return { ready, problem };
}

/** The attachments of a signed in learner's question: each uploaded as soon as it is picked, so sending is quick. */
export function useAttachments() {
  const generateUploadUrl = useMutation(api.notebooks.sources.generateUploadUrl);
  const addAttachment = useMutation(api.chat.attachments.add);
  const discard = useMutation(api.chat.attachments.discard);
  const [items, setItems] = useState<Attached[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [saveToNotes, setSaveToNotes] = useState(false);
  const live = useRef(items);
  useEffect(() => {
    live.current = items;
  }, [items]);
  useEffect(() => () => live.current.forEach((i) => i.preview !== null && URL.revokeObjectURL(i.preview)), []);

  const upload = useCallback(
    async (item: Attached) => {
      try {
        const { url, uploadId } = await generateUploadUrl({});
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": item.file.type || "application/octet-stream" }, body: item.file });
        if (!res.ok) throw new Error("upload failed");
        const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
        const added = await addAttachment({ uploadId, storageId, fileName: item.name });
        if (!added.ok) throw new ConvexError(added.message);
        setItems((all) => all.map((i) => (i.key === item.key ? { ...i, id: added.attachmentId } : i)));
      } catch (e) {
        setProblem(e instanceof ConvexError && typeof e.data === "string" ? e.data : copy.composer.attach.failed);
        setItems((all) => all.filter((i) => i.key !== item.key));
      }
    },
    [generateUploadUrl, addAttachment],
  );

  const add = useCallback(
    async (files: readonly File[]) => {
      setProblem(null);
      const { ready, problem: why } = await prepareFiles(files, live.current.length);
      if (why !== null) setProblem(why);
      setItems((all) => [...all, ...ready]);
      for (const item of ready) void upload(item);
    },
    [upload],
  );

  const remove = useCallback(
    (key: string) => {
      const item = live.current.find((i) => i.key === key);
      if (item === undefined) return;
      if (item.preview !== null) URL.revokeObjectURL(item.preview);
      setItems((all) => all.filter((i) => i.key !== key));
      if (item.id !== null) void discard({ attachmentId: item.id }).catch(() => undefined);
    },
    [discard],
  );

  /** For sending: the ids, and whether to save them, then an empty box. The files now belong to the message. */
  const take = useCallback((): { ids: Id<"chatAttachments">[]; saveToNotes: boolean; firstName: string | null } => {
    const taken = { ids: live.current.flatMap((i) => (i.id === null ? [] : [i.id])), saveToNotes, firstName: live.current[0]?.name ?? null };
    live.current.forEach((i) => i.preview !== null && URL.revokeObjectURL(i.preview));
    setItems([]);
    setSaveToNotes(false);
    return taken;
  }, [saveToNotes]);

  const uploading = items.some((i) => i.id === null);
  return { items, add, remove, take, problem, clearProblem: () => setProblem(null), saveToNotes, setSaveToNotes, uploading, has: items.length > 0 };
}

export type AttachState = ReturnType<typeof useAttachments>;
