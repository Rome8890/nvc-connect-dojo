"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CreditCard,
  Download,
  Heart,
  Lightbulb,
  MessageSquareText,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Sparkles,
  StopCircle,
  X,
  Zap,
} from "lucide-react";
import episodesData from "@/data/episodes.json";
import type { Episode } from "@/lib/types";
import { analyzeNvcClientTurn } from "@/lib/nvcClientEngine";
import {
  createAnonymousSessionId,
  saveNvcSessionLog,
  type NvcEndSurvey,
  type NvcTurnLog,
} from "@/lib/nvcDataCollector";
import type { NvcStep, TurnFeedbackLabel } from "@/lib/types";
import { CorrectionOverlay } from "./CorrectionOverlay";
import { FeedbackModal } from "./FeedbackModal";
import { PaymentDemoModal } from "./PaymentDemoModal";
import { SessionReportModal } from "./SessionReportModal";
import { VideoStage } from "./VideoStage";
import type {
  AvatarPhaseMode,
  ChatTurn,
  CoachMode,
  NvcChatResponse,
  RlRecord,
  RogersScores,
  Scenario,
  VideoState,
} from "@/lib/types";

const SCENARIOS = episodesData as Episode[];

const COACH_OPTIONS: { id: CoachMode; label: string; desc: string }[] = [
  { id: "spicy", label: "🌶️ 팩폭 기린", desc: "뼈 때리는 현실 비유 + 손해 방지" },
  { id: "bestie", label: "🦒 찐친 기린", desc: "유쾌한 농담 + 자연스러운 구어체" },
  { id: "rogers", label: "🌿 로저스 기린", desc: "진실성·존중·공감 중심 따뜻한 코칭" },
];

const PHASE_OPTIONS: { id: AvatarPhaseMode; label: string; cost: string; note: string }[] = [
  {
    id: "phase1-loop",
    label: "Phase 1 · 라이브 캐릭터 & LivePortrait",
    cost: "₩0 / 분",
    note: "현재 활성화됨: 실시간 표정·립싱크 캐릭터 + 사진 1장 LivePortrait 생성 + Gemini 2.5 Flash Structured Outputs",
  },
  {
    id: "phase2-live",
    label: "Phase 2 · Simli/Anam 립싱크",
    cost: "~₩15 / 분",
    note: "준비된 확장 슬롯: 우측 <VideoStage>의 video 레이어만 Simli/Anam WebRTC 스트림으로 교체",
  },
  {
    id: "phase3-human",
    label: "Phase 3 · 1:1 실전 수련방",
    cost: "아바타 ₩0",
    note: "준비된 확장 슬롯: LiveKit 1:1 화상통화 + 나에게만 보이는 비공개 ❌ NVC 코치 오버레이",
  },
];

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function NvcDojoApp() {
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [coachMode, setCoachMode] = useState<CoachMode>("spicy");
  const [phaseMode, setPhaseMode] = useState<AvatarPhaseMode>("phase1-loop");
  const [showPhaseInfo, setShowPhaseInfo] = useState(false);

  const scenario = useMemo(
    () => SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0],
    [scenarioId]
  );

  const [videoState, setVideoState] = useState<VideoState>(scenario.initialVideoState);
  const [partnerReply, setPartnerReply] = useState<string>(scenario.openingLine);
  const [history, setHistory] = useState<ChatTurn[]>([
    { role: "model", text: scenario.openingLine },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [myRisk, setMyRisk] = useState<number>(18);
  const [connection, setConnection] = useState<number>(42);

  const [lastUserMessage, setLastUserMessage] = useState<string>("");
  const [feedback, setFeedback] = useState<NvcChatResponse | null>(null);
  const [showOverlay, setShowOverlay] = useState<boolean>(false);
  // 기본값 false: 먼저 자연스럽게 일상 대화를 나눈 뒤, 대화가 끝나거나 '대화 분석' 버튼을 누르면 한 번에 NVC 피드백 확인
  const [liveCoachDuringChat, setLiveCoachDuringChat] = useState<boolean>(false);
  const [systemNotice, setSystemNotice] = useState<string | null>(null);

  const [showHints, setShowHints] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [utmSource, setUtmSource] = useState<string | null>(null);
  const [utmSummary, setUtmSummary] = useState<string | null>(null);
  const [isSelfTest, setIsSelfTest] = useState<boolean>(false);
  const [consentGiven, setConsentGiven] = useState<boolean>(false);
  const [sessionId, setSessionId] = useState<string>(() => createAnonymousSessionId());
  const [nvcStep, setNvcStep] = useState<NvcStep>("관찰");
  const [askedQuestions, setAskedQuestions] = useState<string[]>([]);
  const [turnLogs, setTurnLogs] = useState<NvcTurnLog[]>([]);
  const [lastTurnFeedback, setLastTurnFeedback] = useState<TurnFeedbackLabel | null>(null);
  const [endingReason, setEndingReason] = useState<"max-turns" | "risk-limit" | "clean-exit" | null>(null);
  const [rlRecords, setRlRecords] = useState<RlRecord[]>([]);

  // Safely parse UTM parameters on client without breaking static export
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const src = params.get("utm_source");
      const med = params.get("utm_medium");
      const camp = params.get("utm_campaign");
      const selfParam = params.get("self");
      if (selfParam === "1" || src === "self") {
        setIsSelfTest(true);
      }
      const parts = [
        src ? `source=${src}` : null,
        med ? `medium=${med}` : null,
        camp ? `campaign=${camp}` : null,
      ].filter(Boolean);
      if (src) setUtmSource(src);
      if (parts.length > 0) setUtmSummary(parts.join(", "));
    } catch {
      // Ignore malformed query strings
    }
  }, []);

  const [ttsMuted, setTtsMuted] = useState(true); // 음성 기본 꺼짐
  const [isSpeaking, setIsSpeaking] = useState(false);
  useEffect(()=>{ if(showReportModal && typeof window!=="undefined" && "speechSynthesis" in window){ window.speechSynthesis.cancel(); setIsSpeaking(false);} },[showReportModal]);
  const [isListening, setIsListening] = useState(false);
  const [handsFreeLive, setHandsFreeLive] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const handsFreeRef = useRef(false);
  const startListeningRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    handsFreeRef.current = handsFreeLive;
  }, [handsFreeLive]);

  const speakKorean = useCallback(
    (text: string) => {
      if (ttsMuted || typeof window === "undefined" || !("speechSynthesis" in window)) {
        if (handsFreeRef.current) {
          setTimeout(() => startListeningRef.current?.(), 350);
        }
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "ko-KR";
        utterance.rate = 1.08;
        utterance.pitch = 1.02;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          if (handsFreeRef.current) {
            setTimeout(() => startListeningRef.current?.(), 260);
          }
        };
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [ttsMuted]
  );

  const resetSessionForScenario = useCallback((nextScenario: Scenario) => {
    setVideoState(nextScenario.initialVideoState);
    setPartnerReply(nextScenario.openingLine);
    setHistory([{ role: "model", text: nextScenario.openingLine }]);
    setMyRisk(18);
    setConnection(42);
    setLastUserMessage("");
    setFeedback(null);
    setShowOverlay(false);
    setShowHints(false);
    setInput("");
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  function handleScenarioChange(nextId: string) {
    const nextScenario = SCENARIOS.find((s) => s.id === nextId) ?? SCENARIOS[0];
    setScenarioId(nextScenario.id);
    resetSessionForScenario(nextScenario);
  }

  const sendMessage = useCallback(
    async (rawText: string, isRetry = false) => {
      const text = rawText.trim();
      if (!text || isLoading) return;

      setIsLoading(true);
      setInput("");
      setShowHints(false);
      setLastUserMessage(text);

      const previousPartnerLine = partnerReply;
      const nextHistorySnapshot = [...history];

      try {
        let data: NvcChatResponse | null = null;

        // Try local server API if running locally; on static GitHub Pages, immediately use built-in client NVC engine
        const isStaticHost =
          typeof window !== "undefined" &&
          (window.location.hostname.endsWith("github.io") ||
            process.env.NEXT_PUBLIC_STATIC_EXPORT === "true");

        if (!isStaticHost) {
          try {
            const res = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                scenarioId: scenario.id,
                coachMode,
                history: nextHistorySnapshot,
                message: text,
              }),
            });
            if (res.ok) {
              data = (await res.json()) as NvcChatResponse;
            }
          } catch {
            // Fallback to client engine
          }
        }

        if (!data) {
          data = analyzeNvcClientTurn(text, scenario, coachMode, {
            history: nextHistorySnapshot,
            currentStep: nvcStep,
            askedQuestions,
            isRetry,
          });
        }

        const nextStep: NvcStep = data.nvcStep ?? nvcStep;
        setNvcStep(nextStep);
        setLastTurnFeedback(null);
        const qMatch = data.reply.match(/[^.!?]*\?/);
        if (qMatch) {
          setAskedQuestions((prev) => [...prev.slice(-10), qMatch[0].trim()]);
        }

        const turnLog: NvcTurnLog = {
          turnIndex: turnLogs.length + 1,
          timestamp: new Date().toISOString(),
          userText: text,
          partnerReply: data.reply,
          nvcStep: nextStep,
          latencyMs: 0,
        };
        const updatedTurns = [...turnLogs, turnLog];
        setTurnLogs(updatedTurns);
        if (consentGiven) {
          saveNvcSessionLog({
            sessionId,
            startedAt: updatedTurns[0]?.timestamp ?? new Date().toISOString(),
            scenarioId: scenario.id,
            utmSource,
            isSelfTest,
            consentGiven,
            exitPoint: `turn_${updatedTurns.length}`,
            turns: updatedTurns,
          });
        }

        setPartnerReply(data.reply);
        setVideoState(data.videoState);
        setFeedback(data);
        setShowOverlay(liveCoachDuringChat);
        setSystemNotice(data.notice ?? null);

        const nextRisk = Math.max(0, Math.min(100, myRisk + data.myRiskDelta));
        setMyRisk(nextRisk);
        setConnection((prev) => Math.max(0, Math.min(100, prev + data.connectionDelta)));

        if (nextRisk >= 80) {
          setEndingReason("risk-limit");
          setShowReportModal(true);
        } else if (updatedTurns.length >= scenario.maxTurns) {
          setEndingReason("max-turns");
          setShowReportModal(true);
        }

        setHistory((prev) => [
          ...prev,
          { role: "user", text },
          { role: "model", text: data.reply },
        ]);

        const record: RlRecord = {
          timestamp: new Date().toISOString(),
          scenarioId: scenario.id,
          stage: scenario.stage,
          coachMode,
          prompt: `[${scenario.costLabel}] ${scenario.partnerName}: ${previousPartnerLine}`,
          rejected: text,
          chosen: data.nvcFix,
          badPhrase: data.badPhrase,
          detectedNeed: data.detectedNeed,
          scores: {
            myRiskDelta: data.myRiskDelta,
            connectionDelta: data.connectionDelta,
            rogers: data.rogersScores,
          },
        };
        setRlRecords((prev) => [...prev, record]);

        speakKorean(data.reply);
      } catch {
        setSystemNotice("일시적인 오류가 발생했습니다. 다시 시도해 주세요.");
      } finally {
        setIsLoading(false);
      }
    },
    [coachMode, history, isLoading, liveCoachDuringChat, partnerReply, scenario, speakKorean]
  );

  const startListening = useCallback(() => {
    if (typeof window === "undefined") return;
    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setSystemNotice("이 브라우저에서는 음성 인식을 지원하지 않습니다. 아래 입력창을 사용해 주세요.");
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore if already stopped
    }

    const recognition = new SpeechRecCtor();
    recognition.lang = "ko-KR";
    recognition.continuous = false;
    recognition.interimResults = true;

    let finalSpoken = "";

    recognition.onresult = (event: BrowserSpeechRecognitionEvent) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const transcript = event.results[i][0]?.transcript ?? "";
        if (event.results[i].isFinal) {
          finalSpoken += transcript;
        } else {
          interim += transcript;
        }
      }
      setInterimTranscript(interim || finalSpoken);
      if (finalSpoken.trim()) {
        setInput(finalSpoken.trim());
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setInterimTranscript("");
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript("");
      if (finalSpoken.trim()) {
        void sendMessage(finalSpoken.trim());
      }
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  }, [sendMessage]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  function handleToggleMic() {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setInterimTranscript("");
      return;
    }
    startListening();
  }

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function handleDownloadRlJsonl() {
    if (rlRecords.length === 0) return;
    const jsonl = rlRecords.map((r) => JSON.stringify(r)).join("\n") + "\n";
    const blob = new Blob([jsonl], { type: "application/x-ndjson;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nvc_rl_dataset_${new Date().toISOString().slice(0, 10)}.jsonl`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const avgRogers: RogersScores = useMemo(() => {
    if (rlRecords.length === 0) {
      return { genuineness: 70, respect: 70, empathy: 70 };
    }
    const sum = rlRecords.reduce(
      (acc, r) => ({
        genuineness: acc.genuineness + r.scores.rogers.genuineness,
        respect: acc.respect + r.scores.rogers.respect,
        empathy: acc.empathy + r.scores.rogers.empathy,
      }),
      { genuineness: 0, respect: 0, empathy: 0 }
    );
    return {
      genuineness: Math.round(sum.genuineness / rlRecords.length),
      respect: Math.round(sum.respect / rlRecords.length),
      empathy: Math.round(sum.empathy / rlRecords.length),
    };
  }, [rlRecords]);

  const riskDanger = myRisk > 60;
  const activePhase = PHASE_OPTIONS.find((p) => p.id === phaseMode) ?? PHASE_OPTIONS[0];

  return (
    <main className="mx-auto flex min-h-screen max-w-7xl flex-col gap-3 px-3 py-3 sm:px-5 sm:py-4">
      <header className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-black text-white shadow-lg shadow-violet-500/30">
                🦒
              </div>
              <div>
                <h1 className="text-sm font-bold tracking-tight text-white">
                  NVC Connect Dojo
                </h1>
                <p className="text-[11px] text-zinc-400">
                  Praktika 스타일 실시간 연애 NVC 화상 도장
                </p>
              </div>
            </div>

            <select
              value={scenarioId}
              onChange={(e) => handleScenarioChange(e.target.value)}
              aria-label="시나리오 선택"
              className="rounded-xl border border-white/15 bg-zinc-900/90 px-3 py-1.5 text-xs font-medium text-zinc-100 outline-none transition focus:border-violet-400"
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.costLabel} — {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {COACH_OPTIONS.map((option) => {
              const selected = coachMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setCoachMode(option.id)}
                  title={option.desc}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                    selected
                      ? "bg-violet-600 text-white shadow-md shadow-violet-600/30"
                      : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowPhaseInfo((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
            >
              <Sparkles className="h-3 w-3" />
              {activePhase.cost}
            </button>

            {/* Single Prominent Payment Demand-Check Button */}
            <button
              type="button"
              onClick={() => setShowPaymentModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1.5 text-xs font-extrabold text-zinc-950 shadow-md shadow-amber-500/25 transition hover:brightness-110"
            >
              <CreditCard className="h-3.5 w-3.5" />
              Pro 구독 (베타)
            </button>
          </div>
        </div>

        {showPhaseInfo && (
          <div className="mt-2.5 grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-black/40 p-2.5 sm:grid-cols-3">
            {PHASE_OPTIONS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPhaseMode(p.id)}
                className={`rounded-lg border p-2 text-left transition ${
                  phaseMode === p.id
                    ? "border-emerald-400/50 bg-emerald-500/15"
                    : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span>{p.label}</span>
                  <span className="text-[10px] text-emerald-300">{p.cost}</span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-zinc-400">{p.note}</p>
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-zinc-200">
                <ShieldAlert
                  className={`h-3.5 w-3.5 ${riskDanger ? "animate-bounce text-rose-400" : "text-amber-300"}`}
                />
                내 리스크 (호구 · 감정 과투자 경보)
              </span>
              <span
                className={`font-bold ${
                  riskDanger ? "text-rose-400" : myRisk > 40 ? "text-amber-300" : "text-emerald-300"
                }`}
              >
                {myRisk}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  riskDanger
                    ? "bg-gradient-to-r from-amber-500 to-rose-500"
                    : myRisk > 40
                      ? "bg-amber-400"
                      : "bg-emerald-400"
                }`}
                style={{ width: `${myRisk}%` }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-200">
                🦒 상호 연결감 (NVC 공감 · 호감)
              </span>
              <span className="font-bold text-violet-300">{connection}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-400 to-pink-400 transition-all duration-500"
                style={{ width: `${connection}%` }}
              />
            </div>
          </div>
        </div>

        {riskDanger && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
              리스크 60% 초과! 일방적 감정 소모 구간입니다. 지금은 깔끔하게 빠지기를 추천해요.
            </div>
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-bold text-white transition hover:bg-rose-400"
            >
              🛑 깔끔하게 빠지기
            </button>
          </div>
        )}
      </header>

      {systemNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <span>{systemNotice}</span>
          <button
            type="button"
            onClick={() => setSystemNotice(null)}
            className="rounded p-0.5 hover:bg-white/10"
            aria-label="알림 닫기"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 1-CLICK INSTANT DEMO BAR (No typing needed for first-time visitors) */}
      <section
        aria-label="1클릭 즉시 체험 예시"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-400/25 bg-violet-950/30 px-3.5 py-2.5 backdrop-blur-md"
      >
        <div className="flex items-center gap-2 text-xs">
          <Zap className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="font-bold text-violet-100">입력 없이 1클릭 바로 체험:</span>
          {utmSource && (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">
              유입: {utmSource}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void sendMessage("왜 이제 답장해요? 관심 식었어요?")}
            className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/30 disabled:opacity-40"
          >
            ❌ 자칼 멘트 테스트
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void sendMessage("아무 때나 다 맞춰드릴게요 제가 다 갈게요!")}
            className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-40"
          >
            💸 호구 멘트 테스트
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => void sendMessage(scenario.zeroCostHints[0])}
            className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-40"
          >
            🦒 NVC 기린 멘트 체험
          </button>
        </div>
      </section>

      {/* 일상 대화 먼저 → 대화 후 한 번에 NVC 분석 상태 바 */}
      <div className="mx-auto mb-2 flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs text-zinc-200 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-violet-500/25 px-2 py-0.5 font-semibold text-violet-200">
            일상 대화 {turnLogs.length}/{scenario.maxTurns}턴
          </span>
          <span className="text-[11px] text-zinc-400">
            {liveCoachDuringChat
              ? "실시간 코칭 ON (매 턴 분석)"
              : "먼저 편하게 대화하고 끝나면 한 번에 NVC 분석"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLiveCoachDuringChat((prev) => {
                const next = !prev;
                if (!next) setShowOverlay(false);
                return next;
              });
            }}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              liveCoachDuringChat
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                : "border-white/15 bg-white/5 text-zinc-300 hover:bg-white/10"
            }`}
          >
            대화 중 실시간 코칭: {liveCoachDuringChat ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            disabled={rlRecords.length === 0}
            onClick={() => setShowReportModal(true)}
            className="rounded-lg bg-violet-600 px-3 py-1 text-[11px] font-bold text-white transition hover:bg-violet-500 disabled:opacity-40"
          >
            📊 지금까지 대화 분석 ({rlRecords.length}턴)
          </button>
        </div>
      </div>

      <VideoStage
        scenario={scenario}
        videoState={videoState}
        partnerReply={partnerReply}
        lastUserMessage={lastUserMessage}
        isLoading={isLoading}
        overlayVisible={showOverlay && Boolean(feedback)}
        isListening={isListening}
        interimTranscript={interimTranscript}
        isSpeaking={isSpeaking}
        ttsMuted={ttsMuted}
        onToggleTtsMute={() => {
          setTtsMuted((prev) => {
            if (!prev && typeof window !== "undefined" && "speechSynthesis" in window) {
              window.speechSynthesis.cancel();
              setIsSpeaking(false);
            }
            return !prev;
          });
        }}
        riskDanger={riskDanger}
      >
      </VideoStage>
      {showOverlay && (
        <div className="relative mx-auto mt-3 w-full max-w-2xl">
          <CorrectionOverlay
            lastUserMessage={lastUserMessage}
            feedback={feedback}
            onDismiss={() => setShowOverlay(false)}
            onUseFix={(fix) => setInput(fix)}
            onRetryWithGiraffe={(fix) => {
              setInput(fix);
              void sendMessage(fix, true);
            }}
          />
        </div>
      )}

      {/* 턴별 응답 피드백 버튼 */}
      {turnLogs.length > 0 && (
        <div className="mx-auto mt-2 flex w-full max-w-2xl items-center justify-end gap-2 px-1">
          <span className="text-[11px] text-stone-500">방금 응답 평가:</span>
          <button
            type="button"
            onClick={() => {
              const label: TurnFeedbackLabel = "natural";
              setLastTurnFeedback(label);
              const updated = turnLogs.map((t, i) =>
                i === turnLogs.length - 1 ? { ...t, feedbackLabel: label } : t
              );
              setTurnLogs(updated);
              if (consentGiven) {
                saveNvcSessionLog({
                  sessionId,
                  startedAt: updated[0]?.timestamp ?? new Date().toISOString(),
                  scenarioId: scenario.id,
                  utmSource,
                  isSelfTest,
                  consentGiven,
                  exitPoint: `turn_${updated.length}`,
                  turns: updated,
                });
              }
            }}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              lastTurnFeedback === "natural"
                ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            자연스러워요
          </button>
          <button
            type="button"
            onClick={() => {
              const label: TurnFeedbackLabel = "off_topic";
              setLastTurnFeedback(label);
              const updated = turnLogs.map((t, i) =>
                i === turnLogs.length - 1 ? { ...t, feedbackLabel: label } : t
              );
              setTurnLogs(updated);
              if (consentGiven) {
                saveNvcSessionLog({
                  sessionId,
                  startedAt: updated[0]?.timestamp ?? new Date().toISOString(),
                  scenarioId: scenario.id,
                  utmSource,
                  isSelfTest,
                  consentGiven,
                  exitPoint: `turn_${updated.length}`,
                  turns: updated,
                });
              }
            }}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              lastTurnFeedback === "off_topic"
                ? "border-rose-500 bg-rose-50 text-rose-700"
                : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            }`}
          >
            동문서답이에요
          </button>
        </div>
      )}

      {showHints && (
        <div className="rounded-2xl border border-violet-400/25 bg-violet-950/35 p-3 backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-violet-200">
              💡 0비용 연애 NVC 힌트 (클릭하면 입력창에 들어갑니다)
            </span>
            <button
              type="button"
              onClick={() => setShowHints(false)}
              className="text-zinc-400 hover:text-white"
              aria-label="힌트 닫기"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {scenario.zeroCostHints.map((hint, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInput(hint);
                  setShowHints(false);
                }}
                className="rounded-xl border border-white/10 bg-white/5 p-2.5 text-left text-xs leading-relaxed text-zinc-200 transition hover:border-violet-400/40 hover:bg-violet-500/15"
              >
                “{hint}”
              </button>
            ))}
          </div>
        </div>
      )}

      {showHistoryDrawer && (
        <div className="max-h-44 overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900/80 p-3 text-xs backdrop-blur-md">
          <div className="mb-2 flex items-center justify-between text-zinc-400">
            <span className="font-semibold">대화 기록 ({history.length}개 메시지)</span>
            <button
              type="button"
              onClick={() => setShowHistoryDrawer(false)}
              className="hover:text-white"
            >
              닫기
            </button>
          </div>
          <div className="space-y-1.5">
            {history.map((turn, idx) => (
              <div
                key={idx}
                className={`rounded-lg px-2.5 py-1.5 ${
                  turn.role === "user"
                    ? "bg-violet-500/20 text-violet-100"
                    : "bg-white/5 text-zinc-200"
                }`}
              >
                <span className="mr-1.5 font-bold">
                  {turn.role === "user" ? "나:" : `${scenario.partnerName}:`}
                </span>
                {turn.text}
              </div>
            ))}
          </div>
        </div>
      )}

      <footer className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 backdrop-blur-xl">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex flex-1 items-center gap-2"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition ${
                isListening
                  ? "animate-pulse border-rose-400 bg-rose-500 text-white shadow-lg shadow-rose-500/40"
                  : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/15"
              }`}
              aria-label={isListening ? "음성 인식 중지" : "마이크로 말하기"}
              title="음성 인식 (한국어)"
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isListening
                  ? "지금 말씀해 주세요..."
                  : `${scenario.partnerName}에게 말하거나 입력해 보세요 (예: 왜 이제 답장해요? / 아쉽지만 다음 주에 봐요)`
              }
              maxLength={600}
              disabled={isLoading}
              className="h-11 flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 text-sm text-white placeholder:text-zinc-500 outline-none transition focus:border-violet-400 disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{isLoading ? "분석 중" : "전송"}</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setHandsFreeLive((prev) => {
                  const next = !prev;
                  if (next && !isListening) {
                    startListening();
                  }
                  return next;
                });
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                handsFreeLive
                  ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-100 shadow-md shadow-emerald-500/20"
                  : "border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10"
              }`}
              title="상대방 음성이 끝나면 자동으로 마이크가 다시 켜져 연속 실시간 대화 가능"
            >
              <Mic className="h-3.5 w-3.5" />
              {handsFreeLive ? "연속대화 ON" : "연속대화"}
            </button>

            <button
              type="button"
              onClick={() => setShowHints((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
            >
              <Lightbulb className="h-3.5 w-3.5" />
              0비용 힌트
            </button>

            <button
              type="button"
              onClick={() => setShowHistoryDrawer((prev) => !prev)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              기록
            </button>

            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
            >
              <StopCircle className="h-3.5 w-3.5" />
              깔끔하게 빠지기
            </button>

            <button
              type="button"
              onClick={handleDownloadRlJsonl}
              disabled={rlRecords.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20 disabled:opacity-40"
              title="매 턴 {prompt, rejected, chosen, scores} JSONL 다운로드"
            >
              <Download className="h-3.5 w-3.5" />
              RL ({rlRecords.length})
            </button>

            <button
              type="button"
              onClick={() => setShowFeedbackModal(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-pink-400/30 bg-pink-500/15 px-3 text-xs font-semibold text-pink-200 transition hover:bg-pink-500/25"
            >
              <Heart className="h-3.5 w-3.5" />
              피드백 · 알림
            </button>
          </div>
        </div>
      </footer>

      <SessionReportModal
        isOpen={showReportModal}
        endingReason={endingReason}
        onNextDay={() => {
          const idx = SCENARIOS.findIndex((s) => s.id === scenario.id);
          const next = SCENARIOS[(idx + 1) % SCENARIOS.length];
          if (next) handleScenarioChange(next.id);
        }}
        onSaveEndSurvey={(survey: NvcEndSurvey) => {
          if (consentGiven) {
            saveNvcSessionLog({
              sessionId,
              startedAt: turnLogs[0]?.timestamp ?? new Date().toISOString(),
              scenarioId: scenario.id,
              utmSource,
              isSelfTest,
              consentGiven,
              exitPoint: "completed_report",
              turns: turnLogs,
              endSurvey: survey,
            });
          }
        }}
        onClose={() => setShowReportModal(false)}
        onReset={() => resetSessionForScenario(scenario)}
        onDownloadRl={handleDownloadRlJsonl}
        scenario={scenario}
        myRisk={myRisk}
        connection={connection}
        avgRogers={avgRogers}
        rlRecords={rlRecords}
      />

      <PaymentDemoModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        utmSource={utmSource}
      />

      <FeedbackModal
        isOpen={showFeedbackModal}
        onClose={() => setShowFeedbackModal(false)}
        utmSummary={utmSummary}
      />
    </main>
  );
}
