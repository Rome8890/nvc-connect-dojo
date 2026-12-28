export type VideoState = 1 | 2 | 3 | 4 | 5 | 6;

export type CoachMode = "spicy" | "bestie" | "rogers";

export type AvatarPhaseMode = "phase1-loop" | "phase2-live" | "phase3-human";

export type NvcStep = "관찰" | "느낌" | "욕구" | "부탁";

export type TurnFeedbackLabel = "natural" | "off_topic";

export type EndingType = "deep-connection" | "clean-exit" | "overinvest";

export interface Episode extends Scenario {
  dayLabel: string;
  situationBrief: string;
  maxTurns: number;
  partnerPersona: string;
  zeroRiskTip: string;
}

export interface Scenario {
  id: string;
  stage: number;
  costLabel: string;
  title: string;
  partnerName: string;
  partnerRole: string;
  context: string;
  openingLine: string;
  initialVideoState: VideoState;
  zeroCostHints: string[];
  targetNeeds: string[];
}

export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export interface RogersScores {
  genuineness: number;
  respect: number;
  empathy: number;
}

export interface NvcChatResponse {
  reply: string;
  videoState: VideoState;
  isJackal?: boolean;
  badPhrase: string;
  humorAlert: string;
  nvcFix: string;
  detectedNeed: string;
  myRiskDelta: number;
  connectionDelta: number;
  rogersScores: RogersScores;
  mode?: "live-gemini" | "fallback-demo";
  notice?: string;
  nvcStep?: NvcStep;
  summaryMemory?: string[];
}

export interface RlRecord {
  timestamp: string;
  scenarioId: string;
  stage: number;
  coachMode: CoachMode;
  prompt: string;
  rejected: string;
  chosen: string;
  badPhrase: string;
  detectedNeed: string;
  scores: {
    myRiskDelta: number;
    connectionDelta: number;
    rogers: RogersScores;
  };
}
