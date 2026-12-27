"use client";

import { CheckCircle2, Sparkles, X } from "lucide-react";
import { useState } from "react";

interface PaymentDemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  utmSource: string | null;
}

export function PaymentDemoModal({
  isOpen,
  onClose,
  utmSource,
}: PaymentDemoModalProps) {
  const [interestRecorded, setInterestRecorded] = useState(false);

  if (!isOpen) return null;

  function handleRecordDemand() {
    setInterestRecorded(true);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-3xl border border-amber-400/30 bg-[#141221] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          aria-label="결제 안내 모달 닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
          <Sparkles className="h-4 w-4" />
          NVC Connect Dojo · Pro 안내
        </div>
        <h2 className="mt-1.5 text-lg font-bold text-white">
          실결제는 아직 연동 전입니다. 수요 확인용입니다.
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">
          현재 공개 베타 데모에서는 <strong className="text-white">모든 시나리오와 기린 코치 피드백을 0원</strong>으로 자유롭게 체험하실 수 있습니다.
        </p>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs text-zinc-300 space-y-1.5">
          <p className="font-semibold text-white">정식 Pro 출시 시 포함 예정 기능</p>
          <p>• 실사 AI 파트너 실시간 음성·립싱크 무제한 대화</p>
          <p>• 내 카톡 대화방 스타일 맞춤 NVC 리포트 &amp; 호구 방지 알림</p>
          <p>• 1:1 실전 수련방 매칭</p>
          {utmSource && (
            <p className="pt-1 text-[11px] text-violet-300">
              유입 채널 기록됨: {utmSource}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          {interestRecorded ? (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              수요 확인이 기록되었습니다! 감사합니다.
            </div>
          ) : (
            <button
              type="button"
              onClick={handleRecordDemand}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-bold text-zinc-950 transition hover:brightness-110"
            >
              정식 출시 시 써보고 싶어요 (수요 체크)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
