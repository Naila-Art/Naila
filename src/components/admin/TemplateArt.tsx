"use client";

import { useState } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import { ART_SLOTS, type ArtSlot, type Template } from "@/lib/types";
import { UploadError, postJson, putFile } from "@/lib/upload-client";
import Icon from "../Icon";
import { useAdmin } from "./AdminLang";

const TYPES = ["image/png", "image/webp", "image/jpeg"];
const MAX_MB = 3;

/**
 * Optional artwork for an uploaded template, drawn in the same style as its video, so the page
 * after the opening looks like part of the same design. Each image is shown on the invitation right away.
 */
export default function TemplateArt({ template, onChange }: { template: Template; onChange: (t: Template) => void }) {
  const { t } = useAdmin();
  const A = t.templates.art;
  const ERRORS: Record<string, string> = {
    art_not_image: A.notImage,
    art_too_large: A.tooLarge(MAX_MB),
    not_found: A.notFound,
    ...t.common.uploadErrors,
    network: t.common.uploadErrors.network,
    upload_failed: t.templates.errors.upload_failed,
  };
  const [busy, setBusy] = useState<ArtSlot | null>(null);
  const [error, setError] = useState("");

  async function upload(slot: ArtSlot, file: File | undefined) {
    setError("");
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError(ERRORS.art_not_image);
    if (file.size > MAX_MB * 1024 * 1024) return setError(ERRORS.art_too_large);
    setBusy(slot);
    try {
      const up = await postJson<{ objectKey: string; uploadUrl: string }>(`/api/admin/templates/uploads`, {
        kind: "art",
        slot,
        templateId: template.id,
        contentType: file.type,
        size: file.size,
      });
      await putFile(up.uploadUrl, file, file.type);
      const res = await postJson<{ template: Template }>(`/api/admin/templates`, { id: template.id, slot, objectKey: up.objectKey }, "PATCH");
      onChange(res.template);
    } catch (err) {
      setError(err instanceof UploadError ? (ERRORS[err.code] ?? ERRORS.upload_failed) : ERRORS.upload_failed);
    } finally {
      setBusy(null);
    }
  }

  async function remove(slot: ArtSlot) {
    setError("");
    setBusy(slot);
    try {
      const res = await postJson<{ template: Template }>(`/api/admin/templates`, { id: template.id, slot, objectKey: null }, "PATCH");
      onChange(res.template);
    } catch (err) {
      setError(err instanceof UploadError ? (ERRORS[err.code] ?? ERRORS.upload_failed) : ERRORS.upload_failed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={a.artPanel}>
      <p className={m.hint}>
        {A.intro}
      </p>
      {ART_SLOTS.map((slot) => {
        const url = template.art?.[slot];
        return (
          <div key={slot} className={a.artSlot}>
            <div className={a.artThumb} style={{ background: template.theme.surface }}>
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element -- storage URLs, no optimisation needed
                <img src={url} alt="" />
              ) : (
                <Icon name="image" size={22} />
              )}
            </div>
            <div className={a.artInfo}>
              <strong>{A.slots[slot].label}</strong>
              <small className={m.hint}>{A.slots[slot].hint}</small>
              <div className={m.inlineActions}>
                <label className={m.secondary} aria-disabled={busy !== null}>
                  {busy === slot ? A.uploading : url ? A.change : A.choose}
                  <input
                    type="file"
                    accept={TYPES.join(",")}
                    hidden
                    disabled={busy !== null}
                    onChange={(e) => {
                      void upload(slot, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {url && (
                  <button type="button" className={m.linkBtn} disabled={busy !== null} onClick={() => void remove(slot)}>
                    {A.remove}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
      {error && (
        <p className={m.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
