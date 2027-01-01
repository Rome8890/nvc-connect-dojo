"use client";

import { useState } from "react";
import { Download, RotateCcw, ShieldCheck, HeartHandshake, Sparkles, X } from "lucide-react";
import type { NvcEndSurvey } from "@/lib/nvcDataCollector";
import type { RlRecord, RogersScores, Scenario } from "@/lib/types";

interface SessionReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReset: () => void;
  onNextDay?: () => void;
  onDownloadRl: () => void;
  onSaveEndSurvey?: (survey: NvcEndSurvey) => void;
  endingReason?: "max-turns" | "risk-limit" | "clean-exit" | null;
  scenario: Scenario;
  myRisk: number;
  connection: number;
  avgRogers: RogersScores;
  rlRecords: RlRecord[];
}

export function SessionReportModal({
  isOpen,
  onClose,
  onReset,
  onNextDay,
  onDownloadRl,
  onSaveEndSurvey,
  endingReason,
  scenario,
  myRisk,
  connection,
  avgRogers,
  rlRecords,
}: SessionReportModalProps) {
  const [completedAll, setCompletedAll] = useState<"yes" | "no">("yes");
  const [reuseIntent, setReuseIntent] = useState<"yes" | "maybe" | "no">("yes");
  const [monthlyWillingnessToPay, setMonthlyWillingnessToPay] = useState<string>("무료만");
  const [surveySaved, setSurveySaved] = useState(false);

  if (!isOpen) return null;

  const jackalCount = rlRecords.filter((r) => r.badPhrase.trim().length > 0).length;
  const jackalRatio = rlRecords.length > 0 ? Math.round((jackalCount / rlRecords.length) * 100) : 0;

  // Compute Top 2 needs across the session
  const needCounts = new Map<string, number>();
  for (const rec of rlRecords) {
    rec.detectedNeed
      .split("·")
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((need) => {
        needCounts.set(need, (needCounts.get(need) ?? 0) + 1);
      });
  }
  const topNeeds = [...needCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([n]) => n);

  const bestTurnEntry = rlRecords
    .map((rec, idx) => ({ rec, turn: idx + 1 }))
    .filter((x) => x.rec.badPhrase.trim().length === 0)
    .sort((a, b) => b.rec.scores.connectionDelta - a.rec.scores.connectionDelta)[0];

  const growthTurnEntry = rlRecords
    .map((rec, idx) => ({ rec, turn: idx + 1 }))
    .filter((x) => x.rec.badPhrase.trim().length > 0)
    .sort((a, b) => b.rec.scores.myRiskDelta - a.rec.scores.myRiskDelta)[0];

  const endingBadge =
    endingReason === "clean-exit"
      ? {
          title: "🧊 0비용 깔끔 손절",
          desc: "감정 소모 없이 내 시간과 기준을 지켜내며 깔끔하게 빠졌습니다.",
          tone: "border-sky-400/30 bg-sky-500/15 text-sky-200",
        }
      : myRisk >= 75
        ? {
            title: "💸 혼자 유상증자",
            desc: "내 리스크가 75%를 넘어섰어요. 다음엔 내 욕구와 경계를 먼저 지켜보세요.",
            tone: "border-rose-400/30 bg-rose-500/15 text-rose-200",
          }
        : connection >= 70 && myRisk <= 45
          ? {
              title: "💞 딥 커넥션",
              desc: "높은 연결감과 낮은 리스크를 동시에 지킨 완벽한 기린 소통입니다!",
              tone: "border-emerald-400/30 bg-emerald-500/15 text-emerald-200",
            }
          : {
              title: "🌿 안정적 연결",
              desc: "큰 무리 없이 대화를 마쳤어요. 욕구와 부탁을 조금 더 선명히 해보세요.",
              tone: "border-violet-400/30 bg-violet-500/15 text-violet-200",
            };

  const overallGrade =
    endingReason === "clean-exit"
      ? { label: "🛑 안전 퇴장 성공 (호구 방어)", color: "text-sky-300" }
      : myRisk > 60
        ? { label: "⚠️ 리스크 경보 · 경계선 점검 필요", color: "text-rose-300" }
        : connection >= 70
          ? { label: "🦒 기린 마스터 · 0비용 설렘 달성", color: "text-emerald-300" }
          : { label: "🌿 안정적 NVC 소통 완료", color: "text-sky-300" };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/15 bg-[#12111d] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          aria-label="리포트 닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-300">
            Post-Chat NVC Analysis · {scenario.costLabel}
          </p>
          <h2 className="text-xl font-bold text-white">일상 대화 완료 · NVC 소통 분석 리포트</h2>
          <p className={`text-sm font-semibold ${overallGrade.color}`}>{overallGrade.label}</p>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <ShieldCheck className="h-4 w-4 text-rose-400" />
              최종 내 리스크
            </div>
            <p className="mt-1 text-2xl font-bold text-white">{myRisk}%</p>
            <p className="text-[11px] text-zinc-400">
              {myRisk > 60 ? "경계선 초과 — 거리두기/기준 세우기 권장" : "건강한 자기보호 범위"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <HeartHandshake className="h-4 w-4 text-emerald-400" />
              최종 상호 연결감
            </div>
            <p className="mt-1 text-2xl font-bold text-white">{connection}%</p>
            <p className="text-[11px] text-zinc-400">총 {rlRecords.length}턴 대화 분석</p>
          </div>
        </div>

        {/* 대화 핵심 NVC 인사이트 요약 */}
        {rlRecords.length > 0 && (
          <div className="mt-4 rounded-2xl border border-violet-400/25 bg-violet-950/25 p-3.5 text-xs">
            <div className="mb-2 flex items-center gap-1.5 font-bold text-violet-200">
              <Sparkles className="h-3.5 w-3.5" />
              대화 핵심 NVC 인사이트
            </div>
            <div className="space-y-1.5 text-zinc-200">
              <p>
                <span className="font-semibold text-violet-300">핵심 욕구 TOP 2: </span>
                {topNeeds.length > 0 ? topNeeds.join(" · ") : "연결 · 편안함"}
              </p>
              {bestTurnEntry && (
                <p>
                  <span className="font-semibold text-emerald-300">베스트 기린 턴: </span>
                  Turn {bestTurnEntry.turn} “{bestTurnEntry.rec.rejected}” (연결감 +
                  {bestTurnEntry.rec.scores.connectionDelta})
                </p>
              )}
              {growthTurnEntry && (
                <p>
                  <span className="font-semibold text-rose-300">개선 포인트 턴: </span>
                  Turn {growthTurnEntry.turn} “{growthTurnEntry.rec.badPhrase}” → 리스크 +
                  {growthTurnEntry.rec.scores.myRiskDelta}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="mb-3 text-xs font-semibold text-zinc-300">
            칼 로저스 3대 조건 평균 점수
          </p>
          <div className="space-y-2.5">
            {[
              { label: "진실성 (Genuineness)", score: avgRogers.genuineness, bar: "bg-sky-400" },
              { label: "존중 (Respect)", score: avgRogers.respect, bar: "bg-violet-400" },
              { label: "공감 (Empathy)", score: avgRogers.empathy, bar: "bg-emerald-400" },
            ].map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-300">{item.label}</span>
                  <span className="font-semibold text-white">{item.score}점</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full ${item.bar} transition-all duration-500`}
                    style={{ width: `${item.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 턴별 일상 대화 → NVC 분석 */}
        {rlRecords.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-bold text-zinc-200">
              📋 방금 나눈 일상 대화 턴별 NVC 분석 ({rlRecords.length}턴)
            </p>
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {rlRecords.map((rec, idx) => {
                const isJackal = rec.badPhrase.trim().length > 0;
                const showSuggestion =
                  isJackal && rec.chosen.trim().length > 0 && rec.chosen.trim() !== rec.rejected.trim();
                const riskD = rec.scores.myRiskDelta;
                const connD = rec.scores.connectionDelta;

                return (
                  <div
                    key={`${rec.timestamp}-${idx}`}
                    className={`rounded-2xl border p-3 text-xs ${
                      isJackal
                        ? "border-rose-400/30 bg-rose-950/25"
                        : "border-emerald-400/25 bg-emerald-950/25"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          isJackal
                            ? "bg-rose-500/25 text-rose-200"
                            : "bg-emerald-500/25 text-emerald-200"
                        }`}
                      >
                        Turn {idx + 1} · {isJackal ? "❌ 자칼 표현 감지" : "🦒 자연스러운 소통"}
                      </span>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            riskD > 0 ? "bg-rose-500/20 text-rose-200" : "bg-white/10 text-zinc-300"
                          }`}
                        >
                          리스크 {riskD > 0 ? `+${riskD}` : riskD}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-semibold ${
                            connD > 0
                              ? "bg-emerald-500/20 text-emerald-200"
                              : connD < 0
                                ? "bg-amber-500/20 text-amber-200"
                                : "bg-white/10 text-zinc-300"
                          }`}
                        >
                          연결감 {connD > 0 ? `+${connD}` : connD}
                        </span>
                      </div>
                    </div>

                    <p className="mt-1.5 text-zinc-200">
                      <span className="font-semibold text-zinc-400">내 말: </span>“{rec.rejected}”
                    </p>
                    <p className="mt-1 text-[11px] text-violet-300">
                      감지된 욕구: {rec.detectedNeed}
                    </p>

                    {isJackal && (
                      <p className="mt-1 text-[11px] text-rose-200">
                        주의 구절: <span className="underline decoration-rose-400/70">{rec.badPhrase}</span>
                      </p>
                    )}

                    {showSuggestion && (
                      <p className="mt-1.5 rounded-lg border border-emerald-400/20 bg-black/25 px-2.5 py-1.5 text-emerald-200">
                        <span className="font-semibold text-emerald-300">🦒 기린 제안: </span>“{rec.chosen}”
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 멀티 엔딩 3종 + 자칼 비율 */}
        <div className={`mt-4 rounded-2xl border p-3.5 ${endingBadge.tone}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold">{endingBadge.title}</span>
            <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-semibold">
              자칼 비율 {jackalRatio}% ({jackalCount}/{rlRecords.length}턴)
            </span>
          </div>
          <p className="mt-1 text-xs opacity-90">{endingBadge.desc}</p>
        </div>

        {/* 세션 종료 3문항 */}
        <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-zinc-200">
          <div className="mb-2 font-semibold text-zinc-100">세션 종료 3문항 (익명 개선용)</div>
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="text-zinc-400">1. 끝까지 썼나요?</span>
              <select
                value={completedAll}
                onChange={(e) => setCompletedAll(e.target.value as "yes" | "no")}
                className="rounded-lg border border-white/15 bg-zinc-900 px-2 py-1 text-xs text-white"
              >
                <option value="yes">네, 끝까지 썼어요</option>
                <option value="no">중간에 멈췄어요</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-zinc-400">2. 다시 쓸 의향</span>
              <select
                value={reuseIntent}
                onChange={(e) => setReuseIntent(e.target.value as "yes" | "maybe" | "no")}
                className="rounded-lg border border-white/15 bg-zinc-900 px-2 py-1 text-xs text-white"
              >
                <option value="yes">다시 쓸 것 같아요</option>
                <option value="maybe">보통이에요</option>
                <option value="no">안 쓸 것 같아요</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-zinc-400">3. 월 지불 의향 금액</span>
              <select
                value={monthlyWillingnessToPay}
                onChange={(e) => setMonthlyWillingnessToPay(e.target.value)}
                className="rounded-lg border border-white/15 bg-zinc-900 px-2 py-1 text-xs text-white"
              >
                <option value="무료만">무료만 사용</option>
                <option value="월 4,900원">월 4,900원</option>
                <option value="월 9,900원">월 9,900원</option>
                <option value="월 19,000원">월 19,000원</option>
              </select>
            </label>
          </div>
          <div className="mt-2 flex items-center justify-end gap-2">
            {surveySaved && <span className="text-emerald-400">저장됨</span>}
            <button
              type="button"
              onClick={() => {
                onSaveEndSurvey?.({
                  completedAll,
                  reuseIntent,
                  monthlyWillingnessToPay,
                });
                setSurveySaved(true);
              }}
              className="rounded-lg bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
            >
              응답 저장
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onDownloadRl}
            disabled={rlRecords.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            💾 RL .jsonl 저장
          </button>
          {onNextDay && (
            <button
              type="button"
              onClick={() => {
                onNextDay();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              다음 Day 챕터로 →
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onReset();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            새 세션 시작하기
          </button>
        </div>
      </div>
    </div>
  );
}
