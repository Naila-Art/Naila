"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ChevronDown,
  Disc3,
  ExternalLink,
  FileMusic,
  Library,
  Pause,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import { templateDisplayName } from "@/lib/templates";
import { CATEGORY_COPY } from "@/components/store/storeCopy";
import { MUSIC_MOODS, MUSIC_MOOD_LABELS, musicParts } from "@/lib/music-catalog";
import type { Category, MusicMood, MusicTrack, Template } from "@/lib/types";
import { UploadError, contentTypeOf, postJson, putFile } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";
import type { Lang } from "@/lib/types";

interface Props {
  initialTracks: MusicTrack[];
  templates: Template[];
  initialAssignments: Record<string, string>;
  initialOverrides: Record<string, string>;
}

type AdminTab = "assignments" | "library";

const CATEGORY_FILTER: (Category | "all")[] = ["all", "wedding", "engagement", "katb_kitab"];

/** Track name in the dashboard language; Arabic adds the Arabic title in front when there is one. */
const trackLabel = (t: MusicTrack, lang: Lang) => (lang === "ar" && t.nameAr ? `${t.nameAr} — ${t.name}` : t.name);

/** Renders grouped <optgroup> choices shared by template dropdowns and the bulk-assign bar. */
function TrackSelectOptions({
  customTracks,
  builtInByMood,
  includeResetDefault,
}: {
  customTracks: MusicTrack[];
  builtInByMood: { mood: MusicMood; tracks: MusicTrack[] }[];
  includeResetDefault?: boolean;
}) {
  const { t, lang } = useAdmin();
  const M = t.music;
  return (
    <>
      <option value="none">{M.noMusic}</option>
      {includeResetDefault && <option value="__default__">{M.resetDefault}</option>}
      {customTracks.length > 0 && (
        <optgroup label={M.customGroup}>
          {customTracks.map((t) => (
            <option key={t.id} value={t.id}>
              {trackLabel(t, lang)}
            </option>
          ))}
        </optgroup>
      )}
      {builtInByMood.map(({ mood, tracks }) =>
        tracks.length > 0 ? (
          <optgroup key={mood} label={MUSIC_MOOD_LABELS[mood][lang]}>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {trackLabel(t, lang)}
              </option>
            ))}
          </optgroup>
        ) : null,
      )}
    </>
  );
}

function AdminSoundBars() {
  return (
    <span className={a.adminSoundBars} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

/**
 * Admin Music Studio:
 *   1. Live per-template soundtrack assignments (updates storefront previews & Package 1 instantly).
 *   2. Full music library (custom MP3/M4A uploads + 50 curated commercial-cleared tracks).
 */
export default function MusicAdmin({
  initialTracks,
  templates,
  initialAssignments,
  initialOverrides,
}: Props) {
  const { t, lang, dir } = useAdmin();
  const M = t.music;
  const otherLang: Lang = lang === "ar" ? "en" : "ar";
  const otherDir = otherLang === "en" ? "ltr" : "rtl";
  const api = `/api/admin/music`;

  const [tab, setTab] = useState<AdminTab>("assignments");
  const [tracks, setTracks] = useState(initialTracks);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [overrides, setOverrides] = useState(initialOverrides);

  // Audio player shared across both tabs.
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [nowPlayingMeta, setNowPlayingMeta] = useState<{
    track: MusicTrack;
    contextLabel?: string;
  } | null>(null);
  const [playProgress, setPlayProgress] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  const stopPlayback = () => {
    audioRef.current?.pause();
    setPlayingKey(null);
    setNowPlayingMeta(null);
    setPlayProgress(0);
  };

  const togglePlay = (key: string, track?: MusicTrack, contextLabel?: string) => {
    const audio = audioRef.current;
    if (!audio || !track?.url) return;
    if (playingKey === key) {
      stopPlayback();
      return;
    }
    setPlayProgress(0);
    audio.src = track.url;
    audio.volume = 0.75;
    audio.play().catch(() => undefined);
    setPlayingKey(key);
    setNowPlayingMeta({ track, contextLabel });
  };

  const trackById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const customTracks = useMemo(() => tracks.filter((t) => !t.builtIn), [tracks]);
  const builtInTracks = useMemo(() => tracks.filter((t) => t.builtIn), [tracks]);
  const builtInByMood = useMemo(
    () => MUSIC_MOODS.map((mood) => ({ mood, tracks: builtInTracks.filter((t) => t.mood === mood) })),
    [builtInTracks],
  );

  // Summary counts.
  const { assignedTemplateCount, overrideCount, usageCounts } = useMemo(() => {
    const counts = new Map<string, number>();
    let paired = 0;
    for (const tpl of templates) {
      const tid = assignments[tpl.id];
      if (tid && tid !== "none") {
        paired++;
        counts.set(tid, (counts.get(tid) ?? 0) + 1);
      }
    }
    return {
      assignedTemplateCount: paired,
      overrideCount: Object.keys(overrides).length,
      usageCounts: counts,
    };
  }, [templates, assignments, overrides]);

  // ---------------- Tab 1: Per-template assignments ----------------
  const [tplQuery, setTplQuery] = useState("");
  const [tplCat, setTplCat] = useState<Category | "all">("all");
  const [bulkTrackId, setBulkTrackId] = useState<string>(tracks[0]?.id ?? "none");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMsg, setBulkMsg] = useState("");
  const [rowStatus, setRowStatus] = useState<Record<string, "saving" | "saved" | "error">>({});

  const categoryCounts = useMemo(
    () => ({
      all: templates.length,
      wedding: templates.filter((t) => t.category === "wedding").length,
      engagement: templates.filter((t) => t.category === "engagement").length,
      katb_kitab: templates.filter((t) => t.category === "katb_kitab").length,
    }),
    [templates],
  );

  const filteredTemplates = useMemo(() => {
    const q = tplQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (tplCat !== "all" && t.category !== tplCat) return false;
      if (!q) return true;
      const ar = templateDisplayName(t, "ar");
      const en = templateDisplayName(t, "en").toLowerCase();
      return t.id.toLowerCase().includes(q) || en.includes(q) || ar.includes(tplQuery.trim());
    });
  }, [templates, tplCat, tplQuery]);

  async function assignTemplate(templateId: string, trackId: string) {
    setRowStatus((s) => ({ ...s, [templateId]: "saving" }));
    try {
      const res = await postJson<{ assignments: Record<string, string>; overrides: Record<string, string> }>(
        api,
        { templateId, trackId },
        "PUT",
      );
      setAssignments(res.assignments);
      setOverrides(res.overrides);
      setRowStatus((s) => ({ ...s, [templateId]: "saved" }));
    } catch {
      setRowStatus((s) => ({ ...s, [templateId]: "error" }));
    }
  }

  async function applyBulk() {
    if (filteredTemplates.length === 0 || !bulkTrackId) return;
    const label =
      bulkTrackId === "__default__"
        ? M.bulkDefaultLabel
        : bulkTrackId === "none"
          ? M.bulkNoMusicLabel
          : (trackById.get(bulkTrackId)?.name ?? bulkTrackId);
    if (!confirm(M.confirmBulk(label, filteredTemplates.length))) return;

    setBulkBusy(true);
    setBulkMsg("");
    try {
      const patch = Object.fromEntries(filteredTemplates.map((t) => [t.id, bulkTrackId]));
      const res = await postJson<{ assignments: Record<string, string>; overrides: Record<string, string> }>(
        api,
        { assignments: patch },
        "PUT",
      );
      setAssignments(res.assignments);
      setOverrides(res.overrides);
      setBulkMsg(M.bulkDone(filteredTemplates.length));
    } catch {
      setBulkMsg(M.bulkFailed);
    } finally {
      setBulkBusy(false);
    }
  }

  // ---------------- Tab 2: Upload + Library ----------------
  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [mood, setMood] = useState<MusicMood>("oriental");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [libQuery, setLibQuery] = useState("");
  const [libMood, setLibMood] = useState<MusicMood | "all">("all");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredBuiltIn = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    return builtInTracks.filter((t) => {
      if (libMood !== "all" && t.mood !== libMood) return false;
      if (!q) return true;
      return t.name.toLowerCase().includes(q) || (t.nameAr?.includes(libQuery.trim()) ?? false);
    });
  }, [builtInTracks, libMood, libQuery]);

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!file || !name.trim()) return;
    const form = e.currentTarget;
    setError("");
    setProgress(0);
    try {
      const contentType = contentTypeOf(file);
      const slot = await postJson<{ objectKey: string; uploadUrl: string }>(api, {
        step: "slot",
        contentType,
        size: file.size,
      });
      await putFile(slot.uploadUrl, file, contentType, (loaded) =>
        setProgress(Math.round((loaded / file.size) * 100)),
      );
      const { track } = await postJson<{ track: MusicTrack }>(api, {
        step: "save",
        name: name.trim(),
        nameAr: nameAr.trim() || undefined,
        mood,
        objectKey: slot.objectKey,
      });
      setTracks((t) => [track, ...t]);
      setName("");
      setNameAr("");
      setFile(null);
      form.reset();
    } catch (err) {
      setError(t.common.uploadErrors[err instanceof UploadError ? err.code : "failed"] ?? t.common.uploadErrors.failed);
    } finally {
      setProgress(null);
    }
  }

  async function remove(tr: MusicTrack) {
    if (!confirm(M.confirmRemove(tr.name))) return;
    const res = await fetch(`${api}?id=${encodeURIComponent(tr.id)}`, { method: "DELETE" });
    if (res.ok) {
      if (playingKey === tr.id || nowPlayingMeta?.track.id === tr.id) {
        stopPlayback();
      }
      setTracks((list) => list.filter((x) => x.id !== tr.id));
      try {
        const refreshed = await fetch(api);
        if (refreshed.ok) {
          const data = (await refreshed.json()) as {
            assignments: Record<string, string>;
            overrides: Record<string, string>;
          };
          setAssignments(data.assignments);
          setOverrides(data.overrides);
        }
      } catch {}
    }
  }

  const nowMain = nowPlayingMeta ? musicParts(nowPlayingMeta.track, lang) : null;
  const nowOther = nowPlayingMeta ? musicParts(nowPlayingMeta.track, otherLang) : null;

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) setPlayProgress(Math.min(1, el.currentTime / el.duration));
        }}
        onEnded={stopPlayback}
      />

      <header className={a.pageHead}>
        <h1 className={a.musicStudioHeading}>{M.title}</h1>
        <p className={m.hint}>{M.intro}</p>

        <div className={a.musicLedgerStrip} aria-label={M.summaryAria}>
          <div className={a.musicLedgerStat}>
            <strong>
              {assignedTemplateCount} / {templates.length}
            </strong>
            <span>{M.statTemplates}</span>
          </div>
          <div className={a.musicLedgerStat}>
            <strong>{overrideCount}</strong>
            <span>{M.statOverrides}</span>
          </div>
          <div className={a.musicLedgerStat}>
            <strong>{tracks.length}</strong>
            <span>{M.statTracks}</span>
          </div>
        </div>
      </header>

      <div className={a.musicTabs} role="tablist" aria-label={M.tabsAria}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "assignments"}
          className={a.musicTab}
          onClick={() => setTab("assignments")}
        >
          <Disc3 size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{M.tabAssignments}</span>
          <span className={a.musicTabCount}>{templates.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "library"}
          className={a.musicTab}
          onClick={() => setTab("library")}
        >
          <Library size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{M.tabLibrary}</span>
          <span className={a.musicTabCount}>{tracks.length}</span>
        </button>
      </div>

      {nowPlayingMeta && nowMain && nowOther && (
        <div className={a.musicNowPlaying} role="region" aria-label={M.nowPlayingRegion}>
          <button
            type="button"
            className={a.musicNowPlayBtn}
            onClick={stopPlayback}
            aria-label={M.stopListening}
          >
            <Pause size={15} strokeWidth={1.9} />
          </button>
          <div className={a.musicNowPlayInfo}>
            <div className={a.musicNowPlayEyebrow}>
              <AdminSoundBars />
              <span>{M.nowListening}</span>
              {nowPlayingMeta.contextLabel && (
                <>
                  <span>·</span>
                  <span>{nowPlayingMeta.contextLabel}</span>
                </>
              )}
            </div>
            <strong>
              {nowMain.title}
              <span className={a.musicNowPlayEn} dir={otherDir}>
                {" "}
                — {nowOther.title}
              </span>
            </strong>
          </div>
          <span className={a.musicNowProgressTrack} aria-hidden="true">
            <span
              className={a.musicNowProgressFill}
              style={{ transform: `scaleX(${playProgress})` }}
            />
          </span>
        </div>
      )}

      {tab === "assignments" && (
        <section className={m.panel}>
          <div className={a.musicToolbar}>
            <div className={a.musicSearchWrap}>
              <Search size={15} strokeWidth={1.7} className={a.musicSearchGlyph} aria-hidden="true" />
              <input
                type="search"
                className={a.musicSearchField}
                value={tplQuery}
                onChange={(e) => setTplQuery(e.target.value)}
                placeholder={M.searchTemplatesPlaceholder}
                aria-label={M.searchTemplatesAria}
              />
              {tplQuery && (
                <button
                  type="button"
                  className={a.musicSearchClearBtn}
                  onClick={() => setTplQuery("")}
                  aria-label={M.clearSearch}
                >
                  <X size={13} strokeWidth={1.8} />
                </button>
              )}
            </div>

            <div className={a.musicIndexBar} role="group" aria-label={M.filterOccasion}>
              {CATEGORY_FILTER.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={a.musicIndexTab}
                  aria-pressed={tplCat === c}
                  onClick={() => setTplCat(c)}
                >
                  <span>{CATEGORY_COPY[lang][c]}</span>
                  <span className={a.musicIndexCount}>{categoryCounts[c]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={a.musicBulkBar}>
            <span className={a.musicBulkLabel}>
              <SlidersHorizontal size={15} strokeWidth={1.7} aria-hidden="true" />
              <span>{M.bulkLabel}</span>
            </span>
            <div className={a.selectWrap}>
              <select
                className={a.selectControl}
                value={bulkTrackId}
                onChange={(e) => setBulkTrackId(e.target.value)}
                disabled={bulkBusy}
                aria-label={M.bulkSelectAria}
              >
                <TrackSelectOptions customTracks={customTracks} builtInByMood={builtInByMood} includeResetDefault />
              </select>
              <ChevronDown size={15} strokeWidth={1.7} className={a.selectChevron} aria-hidden="true" />
            </div>
            <button
              type="button"
              className={m.primary}
              disabled={bulkBusy || filteredTemplates.length === 0}
              onClick={applyBulk}
            >
              {bulkBusy ? M.saving : M.applyTo(filteredTemplates.length)}
            </button>
            {bulkMsg && <span className={a.assignStatus}>{bulkMsg}</span>}
          </div>

          <div className={a.assignList}>
            {filteredTemplates.map((tpl) => {
              const currentId = assignments[tpl.id] ?? "none";
              const track = currentId !== "none" ? trackById.get(currentId) : undefined;
              const playKey = `tpl:${tpl.id}:${currentId}`;
              const isPlaying = playingKey === playKey;
              const isOverridden = tpl.id in overrides;
              const status = rowStatus[tpl.id];

              return (
                <div key={tpl.id} className={a.assignRow} data-playing={isPlaying}>
                  <div className={a.assignThumb}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- template poster */}
                    {tpl.posterUrl && <img src={tpl.posterUrl} alt="" />}
                  </div>

                  <div className={a.assignInfo}>
                    <div className={a.assignTitles}>
                      <strong className={a.assignNameAr}>{templateDisplayName(tpl, lang)}</strong>
                      <span className={a.assignNameEn} dir={otherDir}>
                        {templateDisplayName(tpl, otherLang)}
                      </span>
                    </div>
                    <div className={a.assignMeta}>
                      <span>{CATEGORY_COPY[lang][tpl.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr">{tpl.id}</span>
                      <a
                        href={`/t/${tpl.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={a.assignPreviewLink}
                      >
                        {M.preview} <ExternalLink size={12} strokeWidth={1.6} aria-hidden="true" />
                      </a>
                      {isOverridden && <span className={a.musicCustomBadge}>{M.custom}</span>}
                    </div>
                  </div>

                  <div className={a.assignControls}>
                    <button
                      type="button"
                      className={a.musicIconBtn}
                      data-playing={isPlaying}
                      disabled={!track}
                      onClick={() => togglePlay(playKey, track, templateDisplayName(tpl, lang))}
                      aria-label={isPlaying ? M.stop : M.play}
                      title={track ? track.name : M.noMusicTitle}
                    >
                      {isPlaying ? <Pause size={15} strokeWidth={1.8} /> : <Play size={15} strokeWidth={1.8} />}
                    </button>

                    <div className={a.selectWrap}>
                      <select
                        className={a.selectControl}
                        value={currentId}
                        onChange={(e) => assignTemplate(tpl.id, e.target.value)}
                        disabled={status === "saving"}
                        aria-label={M.musicOf(templateDisplayName(tpl, lang))}
                      >
                        <TrackSelectOptions customTracks={customTracks} builtInByMood={builtInByMood} />
                      </select>
                      <ChevronDown size={15} strokeWidth={1.7} className={a.selectChevron} aria-hidden="true" />
                    </div>

                    {isOverridden && (
                      <button
                        type="button"
                        className={a.musicIconBtn}
                        onClick={() => assignTemplate(tpl.id, "__default__")}
                        disabled={status === "saving"}
                        title={M.resetToDefault}
                        aria-label={M.resetToDefault}
                      >
                        <RotateCcw size={14} strokeWidth={1.7} />
                      </button>
                    )}

                    {status === "saving" && <span className={a.assignStatus}>{M.saving}</span>}
                    {status === "saved" && <span className={a.assignStatus}>{M.saved}</span>}
                    {status === "error" && (
                      <span className={a.assignStatus} data-error="true">
                        {M.saveFailed}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === "library" && (
        <>
          <form className={m.panel} onSubmit={upload}>
            <div className={m.panelHead}>
              <h2 className={a.musicPanelTitle}>
                <span className={a.musicPanelIcon} aria-hidden="true">
                  <Upload size={16} strokeWidth={1.6} />
                </span>
                <span>{M.uploadTitle}</span>
              </h2>
            </div>
            <p className={m.hint}>{M.uploadHint}</p>

            <label className={a.uploadDropzone} data-has-file={Boolean(file)}>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/mpeg,audio/mp4,.mp3,.m4a"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  if (f && !name) setName(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
                }}
                disabled={progress !== null}
              />
              <span className={a.uploadDropIcon} aria-hidden="true">
                {file ? <FileMusic size={20} strokeWidth={1.6} /> : <Upload size={20} strokeWidth={1.6} />}
              </span>
              <span className={a.uploadDropText}>
                <strong>{file ? file.name : M.chooseFile}</strong>
                <small>
                  {file ? M.replaceFile((file.size / 1024 / 1024).toFixed(2)) : M.fileFormats}
                </small>
              </span>
            </label>

            <div className={a.twoCols}>
              <label className={m.field}>
                <span>{M.nameEn}</span>
                <input
                  className={m.input}
                  dir="ltr"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  placeholder="Silk Road Serenade · Borodin"
                />
              </label>
              <label className={m.field}>
                <span>{M.nameAr}</span>
                <input
                  className={m.input}
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  maxLength={60}
                  placeholder={M.nameArPlaceholder}
                />
              </label>
            </div>

            <div className={m.field}>
              <span>{M.mood}</span>
              <div className={a.selectWrap}>
                <select
                  className={a.selectControl}
                  value={mood}
                  onChange={(e) => setMood(e.target.value as MusicMood)}
                >
                  {MUSIC_MOODS.map((md) => (
                    <option key={md} value={md}>
                      {MUSIC_MOOD_LABELS[md][lang]} · {MUSIC_MOOD_LABELS[md][otherLang]}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} strokeWidth={1.7} className={a.selectChevron} aria-hidden="true" />
              </div>
            </div>

            {progress !== null && (
              <div className={a.progress} aria-label={M.uploadPercent}>
                <div style={{ width: `${progress}%` }} />
                <span>{progress < 100 ? M.uploading(progress) : M.saving}</span>
              </div>
            )}

            {error && <p className={m.error}>{error}</p>}

            <div className={m.inlineActions}>
              <button className={m.primary} type="submit" disabled={!file || !name.trim() || progress !== null}>
                <Upload size={15} strokeWidth={1.7} aria-hidden="true" />
                <span>{progress !== null ? M.uploading(progress) : M.uploadButton}</span>
              </button>
              {file && progress === null && (
                <button
                  type="button"
                  className={m.secondary}
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  {M.cancelFile}
                </button>
              )}
            </div>
          </form>

          <section className={m.panel}>
            <div className={m.panelHead}>
              <h2 className={a.musicPanelTitle}>
                <span>{M.uploadedTitle}</span>
                <span className={a.musicTabCount}>{customTracks.length}</span>
              </h2>
            </div>
            {customTracks.length === 0 ? (
              <p className={m.empty}>{M.uploadedEmpty}</p>
            ) : (
              <div className={a.assignList}>
                {customTracks.map((t) => {
                  const isPlaying = playingKey === t.id;
                  const used = usageCounts.get(t.id) ?? 0;
                  const arParts = musicParts(t, lang);
                  const enParts = musicParts(t, otherLang);
                  return (
                    <div key={t.id} className={a.musicLibRow} data-playing={isPlaying}>
                      <button
                        type="button"
                        className={a.musicIconBtn}
                        data-playing={isPlaying}
                        onClick={() => togglePlay(t.id, t)}
                        aria-label={isPlaying ? M.stop : M.play}
                      >
                        {isPlaying ? <Pause size={15} strokeWidth={1.8} /> : <Play size={15} strokeWidth={1.8} />}
                      </button>
                      <div className={a.musicLibTitle}>
                        <strong>{arParts.title}</strong>
                        <small>
                          <span dir={otherDir}>{enParts.title}</span>
                          {" · "}
                          {t.mood ? MUSIC_MOOD_LABELS[t.mood][lang] : M.pickedFallback}
                          {" · "}
                          {M.usedIn(used)}
                        </small>
                      </div>
                      <button
                        type="button"
                        className={a.musicDeleteBtn}
                        onClick={() => remove(t)}
                        aria-label={M.deleteAria(t.name)}
                      >
                        <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
                        <span>{M.delete}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className={m.panel}>
            <div className={m.panelHead}>
              <h2 className={a.musicPanelTitle}>
                <span>{M.builtInTitle}</span>
                <span className={a.musicTabCount}>{builtInTracks.length}</span>
              </h2>
            </div>

            <div className={a.musicToolbar}>
              <div className={a.musicSearchWrap}>
                <Search size={15} strokeWidth={1.7} className={a.musicSearchGlyph} aria-hidden="true" />
                <input
                  type="search"
                  className={a.musicSearchField}
                  value={libQuery}
                  onChange={(e) => setLibQuery(e.target.value)}
                  placeholder={M.searchLibPlaceholder}
                  aria-label={M.searchLibAria}
                />
                {libQuery && (
                  <button
                    type="button"
                    className={a.musicSearchClearBtn}
                    onClick={() => setLibQuery("")}
                    aria-label={M.clearSearch}
                  >
                    <X size={13} strokeWidth={1.8} />
                  </button>
                )}
              </div>

              <div className={a.musicIndexBar} role="group" aria-label={M.filterMood}>
                <button
                  type="button"
                  className={a.musicIndexTab}
                  aria-pressed={libMood === "all"}
                  onClick={() => setLibMood("all")}
                >
                  <span>{t.common.all}</span>
                  <span className={a.musicIndexCount}>{builtInTracks.length}</span>
                </button>
                {MUSIC_MOODS.map((md) => {
                  const count = builtInTracks.filter((t) => t.mood === md).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={md}
                      type="button"
                      className={a.musicIndexTab}
                      aria-pressed={libMood === md}
                      onClick={() => setLibMood(md)}
                    >
                      <span>{MUSIC_MOOD_LABELS[md][lang]}</span>
                      <span className={a.musicIndexCount}>{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={a.assignList}>
              {filteredBuiltIn.map((t) => {
                const isPlaying = playingKey === t.id;
                const used = usageCounts.get(t.id) ?? 0;
                const arParts = musicParts(t, lang);
                const enParts = musicParts(t, otherLang);
                return (
                  <div key={t.id} className={a.musicLibRow} data-playing={isPlaying}>
                    <button
                      type="button"
                      className={a.musicIconBtn}
                      data-playing={isPlaying}
                      onClick={() => togglePlay(t.id, t)}
                      aria-label={isPlaying ? M.stop : M.play}
                    >
                      {isPlaying ? <Pause size={15} strokeWidth={1.8} /> : <Play size={15} strokeWidth={1.8} />}
                    </button>
                    <div className={a.musicLibTitle}>
                      <div className={a.musicLibTitleLine}>
                        <strong>{arParts.title}</strong>
                        {arParts.composer && (
                          <span className={a.musicLibComposer}>· {arParts.composer}</span>
                        )}
                      </div>
                      <small>
                        <span dir={otherDir}>{enParts.title}</span>
                        {" · "}
                        {t.mood ? MUSIC_MOOD_LABELS[t.mood][lang] : ""}
                        {" · "}
                        {M.usedIn(used)}
                      </small>
                    </div>
                    <span className={a.musicTagBadge}>{M.licensed}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
