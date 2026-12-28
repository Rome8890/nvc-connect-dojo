import type { NvcStep, TurnFeedbackLabel } from "./types";

// NVC 전용 분석 ID 슬롯 (미발급 시 빈 값 유지, 타 서비스 ID 재사용 금지)
export const NVC_ANALYTICS_ID = "";

const STORAGE_KEY = "nvc_dojo_anonymous_sessions_v1";

export interface NvcTurnLog {
  turnIndex: number;
  timestamp: string;
  userText: string;
  partnerReply: string;
  nvcStep: NvcStep;
  latencyMs: number;
  feedbackLabel?: TurnFeedbackLabel;
}

export interface NvcEndSurvey {
  completedAll: "yes" | "no";
  reuseIntent: "yes" | "maybe" | "no";
  monthlyWillingnessToPay: string;
}

export interface NvcSessionLog {
  sessionId: string;
  startedAt: string;
  scenarioId: string;
  utmSource: string | null;
  isSelfTest: boolean;
  consentGiven: boolean;
  exitPoint: string;
  turns: NvcTurnLog[];
  endSurvey?: NvcEndSurvey;
}

/**
 * 자유 입력 속 전화번호·이메일 패턴을 저장 전 마스킹한다.
 */
export function maskPii(text: string): string {
  if (!text) return text;
  return text
    .replace(/(01[016789]|02|0[3-9][0-9])[-.\s]?\d{3,4}[-.\s]?\d{4}/g, "[전화번호 마스킹]")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "[이메일 마스킹]");
}

export function createAnonymousSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `anon_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `anon_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function saveNvcSessionLog(session: NvcSessionLog): void {
  if (!session.consentGiven || typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list: NvcSessionLog[] = raw ? (JSON.parse(raw) as NvcSessionLog[]) : [];
    const maskedSession: NvcSessionLog = {
      ...session,
      turns: session.turns.map((t) => ({
        ...t,
        userText: maskPii(t.userText),
        partnerReply: maskPii(t.partnerReply),
      })),
    };
    const idx = list.findIndex((s) => s.sessionId === session.sessionId);
    if (idx >= 0) {
      list[idx] = maskedSession;
    } else {
      list.push(maskedSession);
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-100)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getNvcSessionLogs(): NvcSessionLog[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as NvcSessionLog[]) : [];
  } catch {
    return [];
  }
}
