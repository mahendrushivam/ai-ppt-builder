"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { CheckIcon, ImageIcon, LockIcon, SearchIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/design-system/components/button";
import { fieldClassName } from "@/design-system/components/field";
import { assetsApi, type Photo, type UploadedAsset } from "@/services/documents/assets-api";
import { FIGURE_ALIGNS, FIGURE_WIDTHS, insertBlocks } from "../extensions";
import { ASSET_LIMITS, DOCUMENT_LIMITS } from "../limits";
import { PanelFrame } from "./side-panels";

type Placement = { alt: string; decorative: boolean; caption: string; width: number; align: string };

/** Insert an image (mock P3-04): upload, or a free photo copied into the account; alt text, caption, width, position. */
export function ImageDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [tab, setTab] = useState<"upload" | "search">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement>({ alt: "", decorative: false, caption: "", width: 75, align: "center" });

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  // The preview's object URL is released when it's replaced or the dialog closes.
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const chooseFile = (chosen: File | undefined) => {
    setError(null);
    if (!chosen) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(chosen.type)) return setError(`${chosen.name} can't be used. Use a PNG, JPEG, WebP or GIF image.`);
    if (chosen.size > ASSET_LIMITS.bytes) return setError(`${chosen.name} is ${(chosen.size / 1024 / 1024).toFixed(1)} MB. Images can be up to 5 MB.`);
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  };

  const search = async () => {
    if (!query.trim()) return;
    setBusy("Searching…");
    setError(null);
    const result = await assetsApi.search(query.trim());
    setBusy(null);
    if (!result.ok) return setError(result.message);
    setPhotos(result.value);
    setPhoto(null);
  };

  const selected = tab === "upload" ? file : photo;
  const insert = async () => {
    if (!selected) return;
    if (!placement.decorative && !placement.alt.trim()) return setError("Describe the image for people who can't see it, or mark it as decorative.");
    setBusy(tab === "upload" ? "Uploading…" : "Copying the photo to your account…");
    setError(null);
    const result: { ok: true; value: UploadedAsset } | { ok: false; message: string } = tab === "upload" ? await assetsApi.upload(file!) : await assetsApi.import(photo!.id);
    setBusy(null);
    if (!result.ok) return setError(result.message);
    insertBlocks(editor, { type: "image", attrs: { assetId: result.value.assetId, alt: placement.decorative ? "" : placement.alt.trim(), decorative: placement.decorative, caption: placement.caption.trim(), width: placement.width, align: placement.align } });
    onClose();
  };

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} onCancel={(event) => (event.preventDefault(), onClose())} className="m-auto w-[min(980px,96vw)] rounded-2xl bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/40">
      <div className="flex h-14 items-center gap-2 border-b border-border px-5">
        <ImageIcon aria-hidden className="size-4" />
        <h2 id={titleId} className="font-semibold">
          Insert image
        </h2>
      </div>
      <div role="tablist" aria-label="Image source" className="flex gap-1 border-b border-border px-5">
        {(
          [
            ["upload", "Upload", UploadIcon],
            ["search", "Search photos", SearchIcon],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            role="tab"
            type="button"
            aria-selected={tab === value}
            onClick={() => {
              setTab(value);
              setError(null);
            }}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium ${tab === value ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}
          >
            <Icon aria-hidden className="size-4" /> {label}
          </button>
        ))}
      </div>
      <div className="grid min-h-[420px] grid-cols-1 md:grid-cols-[1fr_320px]">
        <div role="tabpanel" className="space-y-3 border-border p-5 md:border-r">
          {tab === "upload" ? (
            <label
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                chooseFile(event.dataTransfer.files[0]);
              }}
              className="flex h-56 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 text-sm text-primary"
            >
              <UploadIcon aria-hidden className="size-6" />
              <span className="font-semibold">Choose an image, or drop it here</span>
              <span className="text-xs text-muted-foreground">PNG, JPEG, WebP or GIF, up to 5 MB. You can also paste or drop images straight into the page.</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(event) => chooseFile(event.target.files?.[0])} />
            </label>
          ) : (
            <>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  void search();
                }}
              >
                <label className="sr-only" htmlFor="photo-query">
                  Search free photos
                </label>
                <input id="photo-query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="e.g. team workshop" className={`${fieldClassName} h-9`} />
                <Button type="submit">Search</Button>
              </form>
              {photos && photos.length === 0 && <p className="text-sm text-muted-foreground">No photos found. Try other words.</p>}
              {photos && photos.length > 0 && (
                <ul aria-label="Photos" className="grid grid-cols-3 gap-2.5 lg:grid-cols-4">
                  {photos.map((result) => (
                    <li key={result.id}>
                      <button
                        type="button"
                        aria-pressed={photo?.id === result.id}
                        aria-label={`${result.title}${result.creator ? ` by ${result.creator}` : ""}`}
                        onClick={() => {
                          setPhoto(result);
                          setPlacement((current) => ({ ...current, alt: current.alt || result.title, caption: current.caption || result.attribution }));
                        }}
                        className={`relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted ${photo?.id === result.id ? "outline-3 outline-offset-2 outline-primary" : ""}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- Openverse thumbnails, shown before the photo is copied */}
                        <img src={result.thumbnail} alt="" loading="lazy" className="size-full object-cover" />
                        {photo?.id === result.id && (
                          <span className="absolute top-1.5 right-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <CheckIcon aria-hidden className="size-3" />
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">Openverse: only photos whose licence allows reuse. The credit goes in the caption.</p>
            </>
          )}
        </div>
        <div className="space-y-3.5 p-5">
          <div className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-lg bg-muted text-xs text-muted-foreground">
            {tab === "upload" && preview ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file
              <img src={preview} alt="" className="size-full object-contain" />
            ) : tab === "search" && photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- the selected result's thumbnail
              <img src={photo.thumbnail} alt="" className="size-full object-contain" />
            ) : (
              "No image chosen"
            )}
          </div>
          {tab === "search" && photo && <p className="text-xs text-muted-foreground">{photo.attribution || `${photo.title} · ${photo.license}`}</p>}
          <label className="block text-xs" htmlFor="image-alt">
            <span className="mb-1 block font-medium text-foreground">Alt text</span>
            <input id="image-alt" value={placement.alt} disabled={placement.decorative} maxLength={DOCUMENT_LIMITS.alt} onChange={(event) => setPlacement({ ...placement, alt: event.target.value })} className={`${fieldClassName} h-8`} />
            <span className="mt-1 block text-muted-foreground">Read by screen readers.</span>
          </label>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={placement.decorative} onChange={(event) => setPlacement({ ...placement, decorative: event.target.checked })} /> Decorative (no description needed)
          </label>
          <label className="block text-xs" htmlFor="image-caption">
            <span className="mb-1 block font-medium text-foreground">Caption</span>
            <input id="image-caption" value={placement.caption} maxLength={DOCUMENT_LIMITS.caption} onChange={(event) => setPlacement({ ...placement, caption: event.target.value })} className={`${fieldClassName} h-8`} />
          </label>
          <FigureLayoutFields width={placement.width} align={placement.align} onChange={(changes) => setPlacement({ ...placement, ...changes })} />
        </div>
      </div>
      {(error || busy) && (
        <p role={error ? "alert" : "status"} className={`px-5 pb-2 text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>
          {error ?? busy}
        </p>
      )}
      <div className="flex items-center gap-2 border-t border-border px-5 py-3.5">
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <LockIcon aria-hidden className="size-3" /> The image is stored in your account, so the document opens the same anywhere.
        </span>
        <span className="ml-auto" />
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!selected || busy !== null} onClick={() => void insert()}>
          Insert image
        </Button>
      </div>
    </dialog>
  );
}

export function FigureLayoutFields({ width, align, onChange }: { width: number; align: string; onChange: (changes: { width?: number; align?: string }) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 text-xs">
      <fieldset>
        <legend className="mb-1 font-medium">Width</legend>
        <div className="grid grid-cols-4 overflow-hidden rounded-md border border-input">
          {FIGURE_WIDTHS.map((value) => (
            <button key={value} type="button" aria-pressed={width === value} onClick={() => onChange({ width: value })} className={`border-r border-border py-1 last:border-r-0 ${width === value ? "bg-primary/10 font-semibold text-primary" : ""}`}>
              {value}%
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 font-medium">Position</legend>
        <div className="grid grid-cols-3 overflow-hidden rounded-md border border-input">
          {FIGURE_ALIGNS.map((value) => (
            <button key={value} type="button" aria-pressed={align === value} onClick={() => onChange({ align: value })} className={`border-r border-border py-1 capitalize last:border-r-0 ${align === value ? "bg-primary/10 font-semibold text-primary" : ""}`}>
              {value}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** The selected image's settings (alt text, caption, width, position). */
export function ImagePanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const attrs = useEditorState({ editor, selector: ({ editor: current }) => current.getAttributes("image") as { alt?: string; decorative?: boolean; caption?: string; width?: number; align?: string } });
  const update = (changes: Record<string, unknown>) => editor.chain().updateAttributes("image", changes).run();
  return (
    <PanelFrame title="Image" onClose={onClose}>
      <label className="block text-xs" htmlFor="panel-alt">
        <span className="mb-1 block font-medium">Alt text</span>
        <input id="panel-alt" value={attrs.alt ?? ""} disabled={attrs.decorative} maxLength={DOCUMENT_LIMITS.alt} onChange={(event) => update({ alt: event.target.value })} className={`${fieldClassName} h-8`} />
      </label>
      {!attrs.decorative && !attrs.alt?.trim() && <p className="text-xs text-warning-foreground">Add alt text so screen readers can describe this image.</p>}
      <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={Boolean(attrs.decorative)} onChange={(event) => update({ decorative: event.target.checked })} /> Decorative
      </label>
      <label className="block text-xs" htmlFor="panel-caption">
        <span className="mb-1 block font-medium">Caption</span>
        <input id="panel-caption" value={attrs.caption ?? ""} maxLength={DOCUMENT_LIMITS.caption} onChange={(event) => update({ caption: event.target.value })} className={`${fieldClassName} h-8`} />
      </label>
      <FigureLayoutFields width={attrs.width ?? 75} align={attrs.align ?? "center"} onChange={update} />
      <Button variant="danger" size="sm" onClick={() => editor.chain().focus().deleteSelection().run()}>
        <Trash2Icon aria-hidden className="size-3.5" /> Remove image
      </Button>
    </PanelFrame>
  );
}

/** Uploads pasted or dropped image files and inserts them where they landed; says what went wrong. */
export async function insertImageFiles(editor: Editor, files: File[], at: number | undefined, onError: (message: string) => void) {
  for (const file of files) {
    const result = await assetsApi.upload(file);
    if (!result.ok) {
      onError(result.message);
      continue;
    }
    const content = { type: "image", attrs: { assetId: result.value.assetId, alt: "", decorative: false, caption: "", width: 75, align: "center" } };
    if (at !== undefined) editor.chain().focus().insertContentAt(at, content).run();
    else insertBlocks(editor, content);
  }
}
