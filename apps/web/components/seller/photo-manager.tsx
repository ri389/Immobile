"use client";

import type { MediaDto } from "@immobile/shared";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { compressPhoto, sellerApi } from "@/lib/seller-api";
import { ArrowLeftIcon, ArrowRightIcon, CameraIcon, CheckIcon, CloseIcon, UploadIcon, VideoIcon } from "../icons";
import { ListingImage } from "../listing-image";
import { EditorSection } from "./new-listing";

const KNOWN_ERRORS = ["invalid_image", "unsupported_format", "file_too_large", "media_limit_reached", "listing_not_editable"];

/**
 * Photos de l'annonce (M6) : envoi multiple avec réduction dans le navigateur, ordre modifiable
 * (la première est la couverture), suppression, lien vidéo YouTube ou Vimeo.
 */
export function PhotoManager({
  listingId,
  media,
  minPhotos,
  keepMinimum = false,
  onChange,
}: {
  listingId: string;
  media: MediaDto[];
  minPhotos: number;
  /** Annonce soumise ou en ligne : on ne descend pas sous le minimum de photos (règle de l'API). */
  keepMinimum?: boolean;
  onChange: (media: MediaDto[]) => void;
}) {
  const t = useTranslations("Seller.photos");
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [messages, setMessages] = useState<{ kind: "warn" | "error"; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const video = media.find((item) => item.kind === "video_link");
  const [videoUrl, setVideoUrl] = useState(video?.externalUrl ?? "");
  const photos = media.filter((item) => item.kind === "photo");
  const ordered = media.filter((item) => item.kind !== "video_link");
  const atMinimum = keepMinimum && photos.length <= minPhotos;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    const notes: { kind: "warn" | "error"; text: string }[] = [];
    setMessages([]);
    setProgress({ done: 0, total: list.length });
    let latest = media;
    for (const [index, file] of list.entries()) {
      const { blob, name } = await compressPhoto(file);
      const result = await sellerApi.uploadPhoto(listingId, blob, name);
      if (result.ok) {
        latest = result.data.media;
        onChange(latest);
        for (const warning of result.data.warnings) notes.push({ kind: "warn", text: t(`warnings.${warning}` as "warnings.too_dark", { name: file.name }) });
      } else {
        const code = KNOWN_ERRORS.includes(result.code ?? "") ? result.code! : "generic";
        notes.push({ kind: "error", text: t(`errors.${code}` as "errors.generic", { name: file.name }) });
        if (code === "media_limit_reached") break;
      }
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null);
    setMessages(notes);
    if (input.current) input.current.value = "";
  }

  async function move(index: number, delta: number) {
    const ids = ordered.map((item) => item.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setBusy(true);
    const result = await sellerApi.reorder(listingId, ids);
    setBusy(false);
    if (result.ok) onChange(result.data);
  }

  async function remove(id: string) {
    setBusy(true);
    const result = await sellerApi.removeMedia(listingId, id);
    setBusy(false);
    if (result.ok) onChange(result.data);
    else if (result.code === "min_photos_required") setMessages([{ kind: "error", text: t("errors.min_photos_required", { min: minPhotos }) }]);
  }

  async function saveVideo() {
    setBusy(true);
    const result = videoUrl.trim()
      ? await sellerApi.setVideo(listingId, videoUrl.trim())
      : video
        ? await sellerApi.removeMedia(listingId, video.id)
        : null;
    setBusy(false);
    if (!result) return;
    if (result.ok) {
      onChange(result.data);
      setMessages([]);
    } else {
      setMessages([{ kind: "error", text: t("errors.video") }]);
    }
  }

  return (
    <div className="photo-manager">
      <EditorSection icon={<CameraIcon size={18} />} title={t("photosTitle")} hint={t("help", { min: minPhotos })}>
        <input
          ref={input}
          id="photo-input"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          multiple
          className="visually-hidden"
          onChange={(event) => void upload(event.target.files)}
          disabled={progress !== null}
        />
        <label
          htmlFor="photo-input"
          className={`dropzone${dragging ? " is-dragging" : ""}${progress ? " is-disabled" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!progress) void upload(event.dataTransfer.files);
          }}
        >
          <span className="dropzone-icon">
            <UploadIcon size={22} />
          </span>
          <strong>{progress ? t("uploading", progress) : t("drop")}</strong>
          {!progress && <span>{t("dropOr")}</span>}
          <span className="dropzone-formats">{t("formats")}</span>
        </label>
        <span className={`photo-count${photos.length >= minPhotos ? " is-ok" : ""}`}>
          {photos.length >= minPhotos && <CheckIcon size={15} />}
          {t("count", { count: photos.length, min: minPhotos })}
        </span>
        {atMinimum && <p className="field-help">{t("keepMinimum", { min: minPhotos })}</p>}
        {messages.length > 0 && (
          <ul className="photo-messages" role="status">
            {messages.map((message, index) => (
              <li key={index} className={message.kind === "error" ? "is-error" : undefined}>
                {message.text}
              </li>
            ))}
          </ul>
        )}

        {ordered.length > 0 && (
          <ol className="photo-grid">
            {ordered.map((item, index) => (
              <li key={item.id} className="photo-item">
                <div className="photo-thumb">
                  <ListingImage media={item} alt="" sizes="200px" />
                  {index === 0 && item.kind === "photo" && <span className="photo-cover">{t("cover")}</span>}
                  {item.kind === "plan" && <span className="photo-cover">{t("plan")}</span>}
                </div>
                <div className="photo-actions">
                  <button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label={t("moveLeft")}>
                    <ArrowLeftIcon size={16} />
                  </button>
                  <button type="button" onClick={() => move(index, 1)} disabled={busy || index === ordered.length - 1} aria-label={t("moveRight")}>
                    <ArrowRightIcon size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(item.id)}
                    disabled={busy || (atMinimum && item.kind === "photo")}
                    aria-label={t("remove")}
                    title={atMinimum && item.kind === "photo" ? t("keepMinimum", { min: minPhotos }) : undefined}
                  >
                    <CloseIcon size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </EditorSection>

      <EditorSection icon={<VideoIcon size={18} />} title={t("videoTitle")} hint={t("videoHelp")}>
        <div className="field">
          <label className="visually-hidden" htmlFor="video-url">
            {t("video")}
          </label>
          <div className="inline-form">
            <span className="field-input">
              <input
                id="video-url"
                type="url"
                inputMode="url"
                placeholder="https://www.youtube.com/watch?v=…"
                value={videoUrl}
                onChange={(event) => setVideoUrl(event.target.value)}
              />
            </span>
            <button type="button" className="btn btn-outline" onClick={saveVideo} disabled={busy || videoUrl.trim() === (video?.externalUrl ?? "")}>
              {t("saveVideo")}
            </button>
          </div>
        </div>
      </EditorSection>
    </div>
  );
}
