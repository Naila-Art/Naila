"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import r from "./record.module.css";
import b from "./books.module.css";
import Icon from "../Icon";
import { LangToggle, useAdmin } from "./AdminLang";
import BooksEntryForm, { type EntryDraft } from "./BooksEntryForm";
import { PARTNERS, type PartnerId } from "@/lib/books";

const SPEAKER_KEY = "naila_books_speaker";
const MAX_SECONDS = 60;

/** Guesses which partner is signed in from the account name ("Ziad", "زياد Ahmed"…). */
function guessPartner(name: string): PartnerId | "" {
  const n = name.toLowerCase();
  return PARTNERS.find((p) => n.includes(p.en.toLowerCase().replace("the ", "")) || n.includes(p.ar))?.id ?? "";
}

type Stage = "idle" | "recording" | "thinking" | "review" | "saved";

/**
 * The whole screen is one job: say (or type) a money movement, check what the AI understood, save.
 * The books dashboard is one small link away.
 */
export default function BooksRecorder({ adminName }: { adminName: string }) {
  const { t, lang, dir } = useAdmin();
  const B = t.books;
  const [speaker, setSpeaker] = useState<PartnerId | "">("");
  const [stage, setStage] = useState<Stage>("idle");
  const [text, setText] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let stored = "";
    try {
      stored = localStorage.getItem(SPEAKER_KEY) ?? "";
    } catch {
      // storage blocked: fall back to the account name
    }
    setSpeaker(PARTNERS.some((p) => p.id === stored) ? (stored as PartnerId) : guessPartner(adminName));
  }, [adminName]);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((tr) => tr.stop());
    },
    [],
  );

  function pickSpeaker(id: PartnerId) {
    setSpeaker(id);
    try {
      localStorage.setItem(SPEAKER_KEY, id);
    } catch {
      // ignore
    }
  }

  async function send(body: FormData | { text: string; speaker: string }) {
    setStage("thinking");
    setError("");
    try {
      const res = await fetch("/api/admin/books/draft", {
        method: "POST",
        ...(body instanceof FormData ? { body } : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "generic");
      setDraft({ ...json.draft, source: json.source });
      setText("");
      setStage("review");
    } catch (e) {
      setError(B.errors[(e as Error).message] ?? B.errors.generic);
      setStage("idle");
    }
  }

  async function start() {
    setError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(B.micDenied);
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m));
    const mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    mr.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (timer.current) clearInterval(timer.current);
      const mime = (mr.mimeType || type || "audio/webm").split(";")[0];
      const form = new FormData();
      form.append("audio", new File(chunks, `note.${mime.includes("mp4") ? "m4a" : mime.split("/")[1]}`, { type: mime }));
      form.append("speaker", speaker);
      void send(form);
    };
    rec.current = mr;
    mr.start();
    setStage("recording");
    setSeconds(0);
    timer.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS && mr.state === "recording") mr.stop();
        return s + 1;
      });
    }, 1000);
  }

  function stop() {
    if (rec.current?.state === "recording") rec.current.stop();
  }

  async function save(entry: Omit<EntryDraft, "missing">) {
    const res = await fetch("/api/admin/books/entries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entry }),
    });
    if (!res.ok) return ((await res.json().catch(() => ({}))).error as string) ?? "generic";
    setDraft(null);
    setStage("saved");
    return null;
  }

  const busy = stage === "thinking";
  const live = stage === "recording";

  return (
    <div className={r.page} dir={dir} lang={lang}>
      <header className={r.top}>
        <Link href="/admin/books" className={r.topLink}>
          <Icon name="wallet" size={18} /> {B.openBooks}
        </Link>
        <LangToggle />
      </header>

      {stage === "review" && draft ? (
        <main className={r.review}>
          <section className={`${b.root} ${b.panel}`}>
            <h1 className={r.reviewTitle}>{B.check}</h1>
            <BooksEntryForm initial={draft} onSave={save} onCancel={() => (setDraft(null), setStage("idle"))} />
          </section>
        </main>
      ) : stage === "saved" ? (
        <main className={r.center}>
          <span className={r.done}>
            <Icon name="check" size={56} />
          </span>
          <p className={r.title}>{B.saved}</p>
          <button type="button" className={r.again} onClick={() => setStage("idle")}>
            <Icon name="mic" size={20} /> {B.recordAnother}
          </button>
        </main>
      ) : (
        <main className={r.center}>
          <h1 className={r.title}>{B.addTitle}</h1>

          <button
            type="button"
            className={r.mic}
            data-on={live}
            data-busy={busy}
            disabled={busy}
            onClick={live ? stop : start}
            aria-label={live ? B.stop : B.record}
          >
            <Icon name={live ? "stop" : "mic"} size={72} strokeWidth={1.6} />
          </button>
          <p className={r.cue} aria-live="polite">
            {busy ? B.thinking : live ? `${B.recording(seconds)} · ${B.tapToStop}` : B.tapToTalk}
          </p>

          <div className={r.speaker} role="radiogroup" aria-label={B.speaker}>
            <span>{B.speaker}</span>
            {PARTNERS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={speaker === p.id} onClick={() => pickSpeaker(p.id)} disabled={live || busy}>
                {p[lang]}
              </button>
            ))}
          </div>

          {error && <p className={r.error}>{error}</p>}

          <form
            className={r.typeRow}
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void send({ text: text.trim(), speaker });
            }}
          >
            <input
              value={text}
              maxLength={1000}
              placeholder={B.orType}
              aria-label={B.orType}
              onChange={(e) => setText(e.target.value)}
              disabled={busy || live}
            />
            <button type="submit" disabled={busy || live || !text.trim()} aria-label={B.send}>
              <Icon name="send" size={20} />
            </button>
          </form>
          <p className={r.hint}>{B.addHint}</p>
        </main>
      )}
    </div>
  );
}
