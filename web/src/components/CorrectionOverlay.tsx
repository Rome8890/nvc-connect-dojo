"use client";

import { CheckCircle2, Copy, Check, X } from "lucide-react";
import { useState } from "react";
import type { NvcChatResponse } from "@/lib/types";

interface CorrectionOverlayProps {
  lastUserMessage: string;
  feedback: NvcChatResponse | null;
  onDismiss: () => void;
  onUseFix?: (fix: string) => void;
  onRetryWithGiraffe?: (fix: string) => void;
}

function HighlightedPhrase({
  sentence,
  badPhrase,
}: {
  sentence: string;
  badPhrase: string;
}) {
  if (!badPhrase) {
    return <span>{sentence}</span>;
  }

  const index = sentence.indexOf(badPhrase);
  if (index === -1) {
    return (
      <span>
        {sentence}{" "}
        <span className="rounded bg-rose-500/35 px-1.5 py-0.5 font-semibold text-rose-100 underline decoration-rose-400 decoration-wavy underline-offset-4">
          {badPhrase}
        </span>
      </span>
    );
  }

  const before = sentence.slice(0, index);
  const match = sentence.slice(index, index + badPhrase.length);
  const after = sentence.slice(index + badPhrase.length);

  return (
    <span>
      {before}
      <span className="rounded bg-rose-500/35 px-1.5 py-0.5 font-bold text-rose-100 underline decoration-rose-400 decoration-wavy underline-offset-4">
        {match}
      </span>
      {after}
    </span>
  );
}

export function CorrectionOverlay({
  lastUserMessage,
  feedback,
  onDismiss,
  onUseFix,
  onRetryWithGiraffe,
}: CorrectionOverlayProps) {
  const [copied, setCopied] = useState(false);

  if (!feedback || !lastUserMessage) return null;

  const hasJackal = feedback.badPhrase.trim().length > 0;

  async function handleCopy() {
    if (!feedback?.nvcFix) return;
    try {
      await navigator.clipboard.writeText(feedback.nvcFix);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <div className="overlay-pop relative z-10 flex justify-center">
      <div className="pointer-events-auto relative w-full max-w-xl rounded-2xl border border-white/15 bg-[#121022]/92 p-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <div className="absolute -top-4 left-1/2 -translate-x-1/2">
          {hasJackal ? (
            <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#121022] bg-rose-500 text-white shadow-lg shadow-rose-500/40">
              <X className="h-4 w-4 stroke-[3]" />
            </div>
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#121022] bg-emerald-500 text-white shadow-lg shadow-emerald-500/40">
              <CheckCircle2 className="h-4 w-4 stroke-[2.5]" />
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-2.5 top-2.5 rounded-full p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
          aria-label="교정 카드 닫기"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-2 text-center">
            <span
              className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-bold ${
                hasJackal
                  ? "bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/40"
                  : "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40"
              }`}
            >
              {feedback.humorAlert}
            </span>
          </div>

          {hasJackal && (
            <div className="rounded-xl bg-gradient-to-r from-violet-600/80 via-indigo-600/80 to-purple-600/80 px-3.5 py-2 text-center text-sm font-medium text-white shadow-inner">
              <HighlightedPhrase
                sentence={lastUserMessage}
                badPhrase={feedback.badPhrase}
              />
            </div>
          )}

          <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/45 px-3.5 py-2.5">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/25 px-2 py-0.5 text-[11px] font-bold text-emerald-200">
                  🦒 0비용 기린 교정안
                </span>
                <span className="inline-flex items-center rounded-md border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[11px] font-medium text-violet-200">
                  핵심 욕구 · {feedback.detectedNeed}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[11px] text-zinc-200 transition hover:bg-white/20"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  {copied ? "복사됨" : "복사"}
                </button>
                {onRetryWithGiraffe && hasJackal && (
                  <button
                    type="button"
                    onClick={() => onRetryWithGiraffe(feedback.nvcFix)}
                    className="rounded-md bg-violet-500/30 px-2 py-0.5 text-[11px] font-semibold text-violet-100 transition hover:bg-violet-500/50"
                  >
                    🔄 기린 문장으로 다시 말하기
                  </button>
                )}
                {onUseFix && hasJackal && (
                  <button
                    type="button"
                    onClick={() => onUseFix(feedback.nvcFix)}
                    className="rounded-md bg-emerald-500/25 px-2 py-0.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/40"
                  >
                    이걸로 말해보기
                  </button>
                )}
              </div>
            </div>

            <p className="text-sm leading-relaxed text-emerald-50">
              “{feedback.nvcFix}”
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-zinc-300">
              점수 근거: 관찰 {feedback.rogersScores.genuineness} · 존중 {feedback.rogersScores.respect} · 공감 {feedback.rogersScores.empathy} — 내 문장 “{lastUserMessage}”를 기준으로, 비난 표현이 {hasJackal ? "있어" : "없어"} 이렇게 매겼어요.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
