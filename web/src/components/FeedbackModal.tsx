"use client";

import { Check, Copy, Heart, X } from "lucide-react";
import { useState } from "react";

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  utmSummary: string | null;
}

const REACTIONS = [
  "🌶️ 팩폭이 진짜 찔리고 재밌어요",
  "🦒 연애 NVC 교정 문장이 바로 써먹기 좋아요",
  "🎥 실사 아바타로 정식 출시되면 꼭 써볼래요",
];

export function FeedbackModal({
  isOpen,
  onClose,
  utmSummary,
}: FeedbackModalProps) {
  const [selectedReaction, setSelectedReaction] = useState<string>(REACTIONS[0]);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(false);

  if (!isOpen) return null;

  async function handleSaveFeedback() {
    const payload = [
      `[NVC Connect Dojo 관심·피드백]`,
      `반응: ${selectedReaction}`,
      note.trim() ? `메모: ${note.trim()}` : null,
      utmSummary ? `유입(UTM): ${utmSummary}` : null,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      // Clipboard optional
    }
    setSaved(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#12111d] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          aria-label="피드백 창 닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-1.5 text-xs font-semibold text-pink-300">
          <Heart className="h-3.5 w-3.5" />
          계정 생성 없이 10초 관심 등록 · 피드백
        </div>
        <h2 className="mt-1 text-lg font-bold text-white">
          어떤 점이 가장 좋았나요?
        </h2>

        <div className="mt-4 space-y-2">
          {REACTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setSelectedReaction(item);
                setSaved(false);
              }}
              className={`w-full rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition ${
                selectedReaction === item
                  ? "border-pink-400/60 bg-pink-500/20 text-white"
                  : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <textarea
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSaved(false);
          }}
          rows={2}
          maxLength={240}
          placeholder="추가로 바라는 기능이나 연애 상황을 적어주세요 (선택)"
          className="mt-3 w-full rounded-xl border border-white/15 bg-black/50 p-3 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-pink-400"
        />

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void handleSaveFeedback()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-pink-500"
          >
            {saved ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {saved ? "등록 완료 (피드백 복사됨)" : "관심/피드백 남기기"}
          </button>
        </div>
      </div>
    </div>
  );
}
