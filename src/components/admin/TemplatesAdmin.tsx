"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import { BADGE_LABELS, CATEGORY_LABELS, type Category, type Template, type TemplateBadge } from "@/lib/types";
import { UploadError, postJson, putFile } from "@/lib/upload-client";
import Icon from "../Icon";
import TemplateArt from "./TemplateArt";
import { useAdmin } from "./AdminLang";
import type { AdminDict } from "@/lib/admin-i18n";

interface Props {
  initialTemplates: Template[];
  initialUsage: Record<string, number>;
}

const MAX_VIDEO_MB = 20;
const IDEAL_VIDEO_MB = 4;

const COLOUR_FIELDS: { key: keyof Template["theme"] }[] = [
  { key: "background" },
  { key: "surface" },
  { key: "text" },
  { key: "accent" },
  { key: "seal" },
];

const DEFAULT_THEME: Template["theme"] = {
  background: "#f4ede3",
  surface: "#fffaf3",
  text: "#3b2a22",
  accent: "#a8834f",
  seal: "#7a1f2b",
};

function errorMap(t: AdminDict): Record<string, string> {
  const { video_too_large, ...rest } = t.templates.errors;
  return {
    ...rest,
    video_too_large: video_too_large(MAX_VIDEO_MB),
    ...t.common.uploadErrors,
    network: t.templates.errors.network,
  };
}

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

const POSTER_TYPES = ["image/jpeg", "image/png", "image/webp"];

interface Slot {
  templateId: string;
  objectKey: string;
  uploadUrl: string;
}

const requestSlot = (
  body: { kind: "video" | "poster"; contentType: string; size: number; templateId?: string },
) => postJson<Slot>(`/api/admin/templates/uploads`, body);

/** Grabs a frame near the start of the video as a JPEG, used as the poster when none is uploaded. */
function captureFrame(video: HTMLVideoElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (!video.videoWidth) return resolve(null);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return resolve(null);
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85);
  });
}

/** Rename, change type or recolour a template that's already uploaded. */
function TemplateDetailsForm({ template, onSaved }: { template: Template; onSaved: (t: Template) => void }) {
  const { t } = useAdmin();
  const T = t.templates;
  const ERRORS = errorMap(t);
  const [name, setName] = useState(template.name);
  const [category, setCategory] = useState<Category>(template.category);
  const [theme, setTheme] = useState(template.theme);
  const [badge, setBadge] = useState<TemplateBadge | "">(template.badge ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const changed =
    name.trim() !== template.name ||
    category !== template.category ||
    badge !== (template.badge ?? "") ||
    COLOUR_FIELDS.some(({ key }) => theme[key] !== template.theme[key]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!name.trim()) return setMsg({ ok: false, t: ERRORS.name_required });
    setBusy(true);
    try {
      const res = await postJson<{ template: Template }>(`/api/admin/templates`, { id: template.id, name: name.trim(), category, theme, badge }, "PATCH");
      onSaved(res.template);
      setMsg({ ok: true, t: T.detailsSaved });
    } catch (err) {
      setMsg({ ok: false, t: err instanceof UploadError ? (ERRORS[err.code] ?? ERRORS.upload_failed) : ERRORS.upload_failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={a.form} onSubmit={save}>
      <div className={a.twoCols}>
        <label className={m.field}>
          <span>{T.templateName}</span>
          <input className={m.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={m.field}>
          <span>{T.categorySearchOnly}</span>
          <select className={m.input} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => (
              <option key={c} value={c}>
                {t.common.category[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={m.field}>
        <span>{T.badgeLabel}</span>
        <select className={m.input} value={badge} onChange={(e) => setBadge(e.target.value as TemplateBadge | "")}>
          <option value="">{T.noBadge}</option>
          {(Object.keys(BADGE_LABELS) as TemplateBadge[]).map((b) => (
            <option key={b} value={b}>
              {t.common.badge[b]}
            </option>
          ))}
        </select>
        <small className={m.hint}>{T.badgeHint}</small>
      </label>
      <fieldset className={a.colours}>
        <legend>{T.colourLegend}</legend>
        {COLOUR_FIELDS.map(({ key }) => (
          <label key={key} className={a.colour}>
            <input type="color" value={theme[key]} onChange={(e) => setTheme((th) => ({ ...th, [key]: e.target.value }))} />
            <span>
              {T.colours[key].label}
              {T.colours[key].hint && <small>{T.colours[key].hint}</small>}
            </span>
          </label>
        ))}
      </fieldset>
      {msg && <p className={msg.ok ? m.ok : m.error}>{msg.t}</p>}
      <button className={m.primary} type="submit" disabled={busy || !changed}>
        {busy ? T.saving : T.saveEdits}
      </button>
    </form>
  );
}

export default function TemplatesAdmin({ initialTemplates, initialUsage }: Props) {
  const { t, lang, dir } = useAdmin();
  const T = t.templates;
  const ERRORS = errorMap(t);
  const [templates, setTemplates] = useState(initialTemplates);
  const [usage] = useState(initialUsage);
  const [filter, setFilter] = useState<Category | "all">("all");
  const [toast, setToast] = useState("");
  const [artForId, setArtForId] = useState<string | null>(null);
  const artFor = templates.find((x) => x.id === artForId) ?? null;

  const [name, setName] = useState("");
  const [category, setCategory] = useState<Category>("wedding");
  const [theme, setTheme] = useState(DEFAULT_THEME);
  const [video, setVideo] = useState<File | null>(null);
  const [poster, setPoster] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  const videoUrl = useMemo(() => (video ? URL.createObjectURL(video) : ""), [video]);
  const posterUrl = useMemo(() => (poster ? URL.createObjectURL(poster) : ""), [poster]);
  useEffect(() => () => void (videoUrl && URL.revokeObjectURL(videoUrl)), [videoUrl]);
  useEffect(() => () => void (posterUrl && URL.revokeObjectURL(posterUrl)), [posterUrl]);
  const previewRef = useRef<HTMLVideoElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  const shown = filter === "all" ? templates : templates.filter((x) => x.category === filter);

  function pickVideo(file: File | undefined) {
    setError("");
    if (!file) return setVideo(null);
    if (!/\.mp4$/i.test(file.name) && file.type !== "video/mp4") {
      setVideo(null);
      return setError(T.notMp4);
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setVideo(null);
      return setError(ERRORS.video_too_large);
    }
    setVideo(file);
    if (!name) setName(file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  }

  function upload(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!name.trim()) return setError(ERRORS.name_required);
    if (!video) return setError(ERRORS.video_required);

    void (async () => {
      try {
        setProgress(0);
        let posterBlob: Blob | null = poster;
        if (!posterBlob && previewRef.current) posterBlob = await captureFrame(previewRef.current);
        if (posterBlob && !POSTER_TYPES.includes(posterBlob.type)) throw new UploadError("poster_not_image");

        // Progress covers both files, weighted by size.
        const total = video.size + (posterBlob?.size ?? 0);
        let done = 0;
        const track = (loaded: number) => setProgress(Math.min(99, Math.round(((done + loaded) / total) * 100)));

        // 1. Video: ask for an upload slot (this also creates the template id), then send it straight to storage.
        const slot = await requestSlot({ kind: "video", contentType: "video/mp4", size: video.size });
        await putFile(slot.uploadUrl, video, "video/mp4", track);
        done += video.size;

        // 2. Poster, same template id.
        let posterKey: string | undefined;
        if (posterBlob) {
          const p = await requestSlot({
            kind: "poster",
            contentType: posterBlob.type,
            size: posterBlob.size,
            templateId: slot.templateId,
          });
          await putFile(p.uploadUrl, posterBlob, posterBlob.type, track);
          posterKey = p.objectKey;
        }

        // 3. Save the template; the server checks the files before accepting it.
        setProgress(100);
        const body = await postJson<{ template: Template }>(`/api/admin/templates`, {
          templateId: slot.templateId,
          name: name.trim(),
          category,
          theme,
          videoKey: slot.objectKey,
          posterKey,
        });
        setTemplates((list) => [body.template, ...list]);
        setToast(T.uploaded);
        setName("");
        setVideo(null);
        setPoster(null);
        formRef.current?.reset();
      } catch (err) {
        setError(err instanceof UploadError ? (ERRORS[err.code] ?? ERRORS.upload_failed) : ERRORS.upload_failed);
      } finally {
        setProgress(null);
      }
    })();
  }

  async function remove(tpl: Template) {
    const used = usage[tpl.id] ?? 0;
    const warning = used ? T.confirmUsed(used) : T.confirmDelete(tpl.name);
    if (!confirm(warning)) return;
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(tpl.id)}`, { method: "DELETE" });
    if (res.ok) {
      setTemplates((list) => list.filter((x) => x.id !== tpl.id));
      setToast(T.deleted);
    } else setToast(T.deleteFailed);
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{T.title}</h1>
      </header>

      <section className={m.panel}>
        <div className={m.panelHead}>
          <h2>{T.uploadTitle}</h2>
        </div>
        <p className={m.hint}>
          {T.uploadHint}
        </p>

        <form ref={formRef} className={`${a.form} ${a.uploadForm}`} onSubmit={upload}>
          <label className={m.field}>
            <span>{T.videoLabel}</span>
            <input
              type="file"
              accept="video/mp4,.mp4"
              onChange={(e) => pickVideo(e.target.files?.[0])}
              disabled={progress !== null}
            />
          </label>

          {video && (
            <div className={a.previewRow}>
              <div className={a.phone} style={{ background: theme.background }}>
                <video
                  ref={previewRef}
                  src={videoUrl}
                  poster={posterUrl || undefined}
                  muted
                  playsInline
                  controls
                  preload="auto"
                  onLoadedData={(e) => {
                    // Move just past the first frame so the auto-captured poster isn't a black frame.
                    if (e.currentTarget.currentTime === 0) e.currentTarget.currentTime = 0.1;
                  }}
                />
              </div>
              <div className={a.previewInfo}>
                <div>
                  {T.sizeMb(mb(video.size))}
                  {video.size > IDEAL_VIDEO_MB * 1024 * 1024 && (
                    <span className={m.warn}>{T.bigFile}</span>
                  )}
                </div>
                <label className={m.field}>
                  <span>{T.posterLabel}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPoster(e.target.files?.[0] ?? null)}
                    disabled={progress !== null}
                  />
                </label>
                {!poster && <span className={m.hint}>{T.posterAuto}</span>}
              </div>
            </div>
          )}

          <div className={a.twoCols}>
            <label className={m.field}>
              <span>{T.templateName}</span>
              <input className={m.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={m.field}>
              <span>{T.categoryUpload}</span>
              <select className={m.input} value={category} onChange={(e) => setCategory(e.target.value as Category)}>
                {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => (
                  <option key={c} value={c}>
                    {t.common.category[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <fieldset className={a.colours}>
            <legend>{T.coloursUpload}</legend>
            {COLOUR_FIELDS.map(({ key }) => (
              <label key={key} className={a.colour}>
                <input
                  type="color"
                  value={theme[key]}
                  onChange={(e) => setTheme((th) => ({ ...th, [key]: e.target.value }))}
                />
                <span>
                  {T.colours[key].label}
                  {T.colours[key].hint && <small>{T.colours[key].hint}</small>}
                </span>
              </label>
            ))}
          </fieldset>

          <div className={a.sample} style={{ background: theme.surface, color: theme.text, borderColor: theme.accent }}>
            <span className={a.sampleSeal} style={{ background: theme.seal }} />
            <strong>{T.sampleNames}</strong>
            <span style={{ color: theme.accent }}>{T.sampleLine}</span>
          </div>

          {error && <p className={m.error}>{error}</p>}

          {progress !== null && (
            <div className={a.progress} aria-label={T.uploadPercent}>
              <div style={{ width: `${progress}%` }} />
              <span>{progress < 100 ? T.uploading(progress) : T.saving}</span>
            </div>
          )}

          <button className={m.primary} type="submit" disabled={progress !== null || !video}>
            {T.uploadButton}
          </button>
        </form>
      </section>

      <section className={m.panel}>
        <div className={m.panelHead}>
          <h2>{T.listTitle(templates.length)}</h2>
        </div>
        <div className={a.tabs}>
          {(["all", ...Object.keys(CATEGORY_LABELS)] as (Category | "all")[]).map((c) => (
            <button
              key={c}
              type="button"
              className={m.chip}
              aria-pressed={filter === c}
              onClick={() => setFilter(c)}
            >
              {c === "all" ? t.common.all : t.common.category[c]}
            </button>
          ))}
        </div>

        {shown.length === 0 ? (
          <p className={m.empty}>{T.empty}</p>
        ) : (
          <ul className={a.grid}>
            {shown.map((tpl) => (
              <li key={tpl.id} className={a.card}>
                <div className={a.thumb} style={{ background: tpl.theme.background }}>
                  {tpl.videoUrl ? (
                    <video src={tpl.videoUrl} poster={tpl.posterUrl} muted playsInline loop preload="none" controls />
                  ) : (
                    <span className={a.noVideo} style={{ background: tpl.theme.seal }} />
                  )}
                </div>
                <div className={a.cardBody}>
                  <strong>
                    {tpl.name}
                    {tpl.badge && (
                      <span className={a.badgeTag} data-badge={tpl.badge}>
                        {t.common.badge[tpl.badge]}
                      </span>
                    )}
                  </strong>
                  <span className={m.hint}>
                    {t.common.category[tpl.category]}
                    {!tpl.createdAt && T.defaultEnvelope}
                    {(usage[tpl.id] ?? 0) > 0 && T.invitesCount(usage[tpl.id])}
                  </span>
                  <div className={a.swatches}>
                    {COLOUR_FIELDS.map(({ key }) => (
                      <span key={key} style={{ background: tpl.theme[key] }} title={key} />
                    ))}
                  </div>
                  <div className={m.inlineActions}>
                    <a className={m.secondary} href={`/admin/templates/${tpl.id}`} target="_blank" rel="noreferrer">
                      <Icon name="eye" size={16} /> {T.preview}
                    </a>
                    {tpl.createdAt && (
                      <button type="button" className={m.secondary} onClick={() => setArtForId(tpl.id)}>
                        <Icon name="edit" size={16} /> {T.edit}
                        {tpl.art && Object.keys(tpl.art).length > 0 && <span className={a.artCount}>{Object.keys(tpl.art).length}</span>}
                      </button>
                    )}
                    {tpl.createdAt && (
                      <button type="button" className={m.linkBtn} onClick={() => remove(tpl)}>
                        {T.delete}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {artFor && (
        <div className={a.artBackdrop} onClick={(e) => e.target === e.currentTarget && setArtForId(null)}>
          <div className={a.artDialog} role="dialog" aria-modal="true" aria-label={T.editAria(artFor.name)}>
            <header className={a.artHead}>
              <h2>{T.editTitle(artFor.name)}</h2>
              <button type="button" className={m.linkBtn} onClick={() => setArtForId(null)} aria-label={t.common.close}>
                <Icon name="x" />
              </button>
            </header>
            <TemplateDetailsForm
              key={artFor.id}
              template={artFor}
              onSaved={(saved) => setTemplates((list) => list.map((x) => (x.id === saved.id ? saved : x)))}
            />
            <h3 className={a.artSection}>{T.artSection}</h3>
            <TemplateArt template={artFor} onChange={(saved) => setTemplates((list) => list.map((x) => (x.id === saved.id ? saved : x)))} />
            <a className={m.primary} href={`/admin/templates/${artFor.id}`} target="_blank" rel="noreferrer">
              <Icon name="eye" size={16} /> {T.seeInPreview}
            </a>
          </div>
        </div>
      )}

      {toast && <div className={m.toast}>{toast}</div>}
    </main>
  );
}
