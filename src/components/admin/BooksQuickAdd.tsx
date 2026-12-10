"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import b from "./books.module.css";
import Icon from "../Icon";
import { useAdmin } from "./AdminLang";
import BooksEntryForm, { type EntryDraft } from "./BooksEntryForm";
import { PARTNERS, type PartnerId } from "@/lib/books";

const SPEAKER_KEY = "naila_books_speaker";
const MAX_SECONDS = 60;

/** Guesses which partner is signed in from the account name ("Ziad", "زياد Ahmed"…). */
function guessPartner(name: string): PartnerId | "" {
  const n = name.toLowerCase();
  return PARTNERS.find((p) => n.includes(p.en.toLowerCase().replace("the ", "")) || n.includes(p.ar))?.id ?? "";
}

/** Voice or text in, a checked ledger entry out. The quick page partners open from their phones. */
export default function BooksQuickAdd({ adminName }: { adminName: string }) {
  const { t, lang } = useAdmin();
  const B = t.books;
  const [speaker, setSpeaker] = useState<PartnerId | "">("");
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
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

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);

  function pickSpeaker(id: PartnerId) {
    setSpeaker(id);
    try {
      localStorage.setItem(SPEAKER_KEY, id);
    } catch {
      // ignore
    }
  }

  async function send(body: FormData | { text: string; speaker: string }) {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const res = await fetch("/api/admin/books/draft", {
        method: "POST",
        ...(body instanceof FormData ? { body } : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "generic");
      setDraft({ ...json.draft, source: json.source });
      setText("");
    } catch (e) {
      setError(B.errors[(e as Error).message] ?? B.errors.generic);
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setError("");
    setSaved(false);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(B.micDenied);
      return;
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m));
    const r = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((tr) => tr.stop());
      if (timer.current) clearInterval(timer.current);
      setRecording(false);
      const mime = (r.mimeType || type || "audio/webm").split(";")[0];
      const form = new FormData();
      form.append("audio", new File(chunks, `note.${mime.includes("mp4") ? "m4a" : mime.split("/")[1]}`, { type: mime }));
      form.append("speaker", speaker);
      void send(form);
    };
    rec.current = r;
    r.start();
    setRecording(true);
    setSeconds(0);
    timer.current = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS && r.state === "recording") r.stop();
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
    setSaved(true);
    return null;
  }

  return (
    <section className={b.panel}>
      {draft ? <h2>{B.check}</h2> : <p className={b.hint}>{B.addHint}</p>}

      {draft ? (
        <BooksEntryForm initial={draft} onSave={save} onCancel={() => setDraft(null)} />
      ) : (
        <div className={b.capture}>
          <div className={b.speaker} role="radiogroup" aria-label={B.speaker}>
            <span>{B.speaker}</span>
            {PARTNERS.map((p) => (
              <button key={p.id} type="button" role="radio" className={b.chip} aria-checked={speaker === p.id} onClick={() => pickSpeaker(p.id)}>
                {p[lang]}
              </button>
            ))}
          </div>

          <button type="button" className={b.mic} data-on={recording} disabled={busy} onClick={recording ? stop : start}>
            <span className={b.micCircle}>
              <Icon name={recording ? "stop" : "mic"} size={36} />
            </span>
            <span>{recording ? B.recording(seconds) : B.record}</span>
          </button>

          <form
            className={b.textRow}
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void send({ text: text.trim(), speaker });
            }}
          >
            <textarea
              className={b.input}
              rows={2}
              value={text}
              maxLength={1000}
              placeholder={B.textPlaceholder}
              onChange={(e) => setText(e.target.value)}
              disabled={busy || recording}
            />
            <button type="submit" className={b.btn} disabled={busy || recording || !text.trim()}>
              <Icon name="send" size={16} /> {B.send}
            </button>
          </form>

          {busy && <p className={b.status}>{B.thinking}</p>}
          {error && <p className={b.error}>{error}</p>}
          {saved && (
            <p className={b.ok}>
              {B.saved} <Link href="/admin/books">{B.backToBooks}</Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
