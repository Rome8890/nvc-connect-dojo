import { GoogleGenAI, Type, type Schema } from "@google/genai";
import nvcDictionary from "@/data/nvc_dictionary.json";
import type { ChatTurn, CoachMode, NvcChatResponse, Scenario, VideoState } from "./types";

export const GEMINI_MODEL = "gemini-2.5-flash";

export const ALL_FEELINGS = [
  ...nvcDictionary.feelings.met,
  ...nvcDictionary.feelings.unmet,
];

export const ALL_NEEDS = Object.values(nvcDictionary.needs).flat();

const COACH_PERSONA_GUIDES: Record<CoachMode, string> = {
  spicy:
    "🌶️ 팩폭 기린(권승현 스타일): 뼈 때리는 현실 연애 비유와 손해 방지(호구 방지) 기준을 칼같이 짚어라. humorAlert는 짧고 웃기면서 찔리는 밈 톤으로 써라 (예: '🚨 취조실 형사님 빙의 경보', '💸 상대는 0원 냈는데 혼자 유상증자 중').",
  bestie:
    "🦒 유쾌한 찐친 기린: 친한 친구가 옆에서 툭 치며 웃기게 말려주는 느낌으로 가벼운 농담과 자연스러운 구어체 팁을 줘라 (예: '😅 야 그 멘트 보내면 읽씹 각이다', '🚑 혼자 심폐소생술 금지!').",
  rogers:
    "🌿 로저스 기린: 칼 로저스의 3대 조건(진실성·무조건적 긍정적 존중·공감적 이해)을 중심으로 따뜻하고 품격 있게 안내하되, 여전히 실제 연애에서 어색하지 않은 자연스러운 구어체로 교정하라.",
};

export const NVC_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    reply: {
      type: Type.STRING,
      description: "상대방의 자연스러운 구어체 응답 (1~3문장, 실제 카톡/화상 통화 말투)",
    },
    videoState: {
      type: Type.INTEGER,
      description:
        "상대방 영상 상태 번호 (1: 기본 경청, 2: 호감·미소, 3: 방어·어색, 4: 팩폭·황당, 5: 깊은 공감, 6: 마무리·설렘)",
    },
    badPhrase: {
      type: Type.STRING,
      description:
        "유저 발화 중 자칼 언어(비난·취조·추측·급발진·일방적 호구 패턴)에 해당하는 정확한 구절. 문제가 없으면 빈 문자열.",
    },
    humorAlert: {
      type: Type.STRING,
      description:
        "유머러스한 1줄 팩폭 알림 (이모지 포함, 28자 이내). 좋은 발화면 유쾌한 칭찬 1줄.",
    },
    nvcFix: {
      type: Type.STRING,
      description:
        "교과서 NVC 말투('나는 ~을 느끼고 ~욕구가 있습니다') 절대 금지! 실제 썸·연애에서 바로 써먹을 수 있는 매력적이고 자연스러운 0비용 구어체 NVC 교정 문장.",
    },
    detectedNeed: {
      type: Type.STRING,
      description:
        "유저와 상대방의 핵심 NVC 욕구 단어 1~2개 (반드시 제공된 공식 욕구 목록 단어만 사용, 예: '상호성 · 존중')",
    },
    myRiskDelta: {
      type: Type.INTEGER,
      description: "내 리스크(호구·감정 소모·과투자) 변화량 (-15 ~ +25)",
    },
    connectionDelta: {
      type: Type.INTEGER,
      description: "상호 연결감(호감·신뢰·공감) 변화량 (-15 ~ +25)",
    },
    rogersScores: {
      type: Type.OBJECT,
      properties: {
        genuineness: { type: Type.INTEGER, description: "진실성 점수 (0~100)" },
        respect: { type: Type.INTEGER, description: "존중 점수 (0~100)" },
        empathy: { type: Type.INTEGER, description: "공감 점수 (0~100)" },
      },
      required: ["genuineness", "respect", "empathy"],
    },
  },
  required: [
    "reply",
    "videoState",
    "badPhrase",
    "humorAlert",
    "nvcFix",
    "detectedNeed",
    "myRiskDelta",
    "connectionDelta",
    "rogersScores",
  ],
};

export function normalizeHistory(turns: ChatTurn[], currentMessage: string): ChatTurn[] {
  const combined: ChatTurn[] = [
    ...turns
      .filter((t) => (t.role === "user" || t.role === "model") && typeof t.text === "string" && t.text.trim().length > 0)
      .map((t) => ({ role: t.role, text: t.text.trim() })),
    { role: "user" as const, text: currentMessage.trim() },
  ];

  while (combined.length > 0 && combined[0].role !== "user") {
    combined.shift();
  }

  const merged: ChatTurn[] = [];
  for (const turn of combined) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n${turn.text}`;
    } else {
      merged.push({ ...turn });
    }
  }

  return merged;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeVideoState(raw: number): VideoState {
  const n = clamp(raw, 1, 6);
  return n as VideoState;
}

export function buildSystemInstruction(scenario: Scenario, coachMode: CoachMode): string {
  return [
    "너는 '연애 NVC 실시간 화상 도장(Connect Dojo)'의 멀티 롤 엔진이다.",
    "두 가지 역할을 동시에 수행해 JSON으로 반환한다:",
    `1) 상대방 역할: 이름 '${scenario.partnerName}' (${scenario.partnerRole}). 상황: ${scenario.context}`,
    `2) 기린 코치 역할: ${COACH_PERSONA_GUIDES[coachMode]}`,
    "",
    "[엄격한 규칙]",
    "- 상대방(reply)은 심리상담가·NVC 강사·AI 코치 말투('~라고 하신 걸 보니', '마음이 정리되지 않으신', '있는 그대로 들어드리는', '~단계에서')를 절대 쓰지 마라. 실제 소개팅/썸/연애 중인 20~30대 한국인처럼 자연스럽고 생동감 있는 구어체 1~3문장으로 답하라.",
    "- nvcFix는 절대 딱딱한 교과서 말투('~를 관찰했고 ~느낌이 들어 ~욕구를 요청합니다')를 쓰지 말고, 실제 연애에서 바로 말해도 매력적이고 부담 없는 0비용 구어체로 작성하라.",
    "- 유저가 취조('왜 이제 봐요?', '누구랑 있었어요?'), 비난('항상 이래요', '이기적'), 급발진 고백/과투자('다 맞춰드릴게요', '어디든 갈게요'), 수동공격('됐어요', '맘대로 하세요')을 하면 badPhrase에 해당 구절을 정확히 뽑고, myRiskDelta를 +10~+25로 올려라.",
    "- 유저가 관찰·느낌·욕구·명료한 요청(상호성·자기존중 포함)을 자연스럽게 표현하면 badPhrase는 빈 문자열(\"\")로 두고, connectionDelta를 +10~+25, myRiskDelta를 -5~-15로 낮춰라.",
    `- detectedNeed는 반드시 아래 공식 NVC 욕구 단어장 안에서만 1~2개를 골라 써라: ${ALL_NEEDS.join(", ")}`,
    `- 참고용 공식 NVC 느낌 단어장: ${ALL_FEELINGS.join(", ")}`,
    "- videoState 매핑: 1(기본 경청), 2(호감·미소), 3(방어·어색), 4(팩폭·황당), 5(깊은 공감), 6(마무리·설렘).",
  ].join("\n");
}

export function buildFallbackResponse(
  userMessage: string,
  scenario: Scenario,
  coachMode: CoachMode,
  notice?: string
): NvcChatResponse {
  const msg = userMessage.trim();

  const interrogationPatterns = ["왜 이제", "왜 답장", "누구랑", "어디였", "관심 없", "식었", "항상 이래", "맨날"];
  const overinvestPatterns = ["다 맞출", "아무 때나", "어디든 갈", "제가 다", "괜찮아요 저는", "무조건", "원하시는 대로"];
  const passiveAggressivePatterns = ["됐어요", "맘대로", "알아서 하", "신경 쓰지 마", "별로네요", "짜증"];
  const empathyPatterns = ["고생", "피곤", "아쉽", "고마워", "편하", "기대", "서운", "중간", "여유", "다음 주"];

  const matchedInterrogation = interrogationPatterns.find((p) => msg.includes(p));
  const matchedOverinvest = overinvestPatterns.find((p) => msg.includes(p));
  const matchedPassive = passiveAggressivePatterns.find((p) => msg.includes(p));
  const hasEmpathy = empathyPatterns.some((p) => msg.includes(p));

  if (matchedInterrogation) {
    return {
      reply: "어... 그런 뜻은 아니었는데, 그렇게 들렸다면 좀 부담스럽네요. 저도 진짜 정신이 없었거든요.",
      videoState: 3,
      badPhrase: msg.length > 26 ? `${msg.slice(0, 26)}...` : msg,
      humorAlert:
        coachMode === "spicy"
          ? "🚨 취조실 형사님 빙의 경보!"
          : coachMode === "bestie"
            ? "😅 잠깐만, 수사관 모드 ON 됐다!"
            : "🌿 추측과 질문 대신 내 느낌을 부드럽게 꺼내볼까요?",
      nvcFix: scenario.zeroCostHints[1] || scenario.zeroCostHints[0],
      detectedNeed: "명료함 · 정서적 안전",
      myRiskDelta: 18,
      connectionDelta: -10,
      rogersScores: { genuineness: 52, respect: 38, empathy: 35 },
      mode: "fallback-demo",
      notice,
    };
  }

  if (matchedOverinvest) {
    return {
      reply: "아 진짜요? 그럼 편하게 제가 원하는 대로 잡을게요~ 배려해 주셔서 감사해요!",
      videoState: 4,
      badPhrase: msg.length > 26 ? `${msg.slice(0, 26)}...` : msg,
      humorAlert:
        coachMode === "spicy"
          ? "💸 상대는 0원 냈는데 혼자 유상증자 중!"
          : coachMode === "bestie"
            ? "🚑 혼자 심폐소생술 금지! 내 시간도 챙겨!"
            : "🌿 상대 배려만큼 나의 여유와 기준도 소중히 존중해 주세요.",
      nvcFix: scenario.zeroCostHints[0],
      detectedNeed: "상호성 · 자기존중",
      myRiskDelta: 20,
      connectionDelta: -4,
      rogersScores: { genuineness: 45, respect: 72, empathy: 60 },
      mode: "fallback-demo",
      notice,
    };
  }

  if (matchedPassive) {
    return {
      reply: "음... 기분이 좀 상하신 것 같은데, 제가 어떻게 해야 할지 조금 당황스럽네요.",
      videoState: 4,
      badPhrase: msg.length > 26 ? `${msg.slice(0, 26)}...` : msg,
      humorAlert:
        coachMode === "spicy"
          ? "🧊 쿨한 척하지만 온도계 영하 20도 감지!"
          : coachMode === "bestie"
            ? "😬 에이, 말은 됐어요인데 속은 부글부글이잖아!"
            : "🌿 방어 대신 솔직한 아쉬움을 담백하게 전하면 더 가까워져요.",
      nvcFix: scenario.zeroCostHints[2] || scenario.zeroCostHints[0],
      detectedNeed: "진실 · 존중",
      myRiskDelta: 15,
      connectionDelta: -12,
      rogersScores: { genuineness: 40, respect: 42, empathy: 38 },
      mode: "fallback-demo",
      notice,
    };
  }

  if (hasEmpathy) {
    return {
      reply: "와, 그렇게 말해 주니까 마음이 확 편해지네요! 얘기 잘 통하는 느낌이라 저도 기분 좋아졌어요.",
      videoState: 5,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🦒 0비용 투자로 호감도 상한가 적중!"
          : coachMode === "bestie"
            ? "✨ 오~ 오늘 멘트 폼 미쳤는데?"
            : "🌿 상대의 마음과 내 기준을 모두 지킨 따뜻한 연결이에요.",
      nvcFix: msg,
      detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: -10,
      connectionDelta: 18,
      rogersScores: { genuineness: 88, respect: 90, empathy: 92 },
      mode: "fallback-demo",
      notice,
    };
  }

  return {
    reply: "오, 그렇구나! 저도 비슷한 생각 했어요. 혹시 요즘 제일 관심 가는 거 있으세요?",
    videoState: 2,
    badPhrase: "",
    humorAlert:
      coachMode === "spicy"
        ? "🦒 무난한 패스! 여기에 욕구 한 스푼 얹으면 완벽"
        : coachMode === "bestie"
          ? "👍 나쁘지 않아! 조금만 더 구체적으로 말해보자"
          : "🌿 편안한 흐름이에요. 내 느낌을 한 단어 더해보면 좋아요.",
    nvcFix: scenario.zeroCostHints[0],
    detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
    myRiskDelta: -4,
    connectionDelta: 9,
    rogersScores: { genuineness: 76, respect: 80, empathy: 74 },
    mode: "fallback-demo",
    notice,
  };
}

let cachedAiClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

function getAiClient(apiKey: string): GoogleGenAI {
  if (!cachedAiClient || cachedApiKey !== apiKey) {
    cachedAiClient = new GoogleGenAI({ apiKey });
    cachedApiKey = apiKey;
  }
  return cachedAiClient;
}

export async function generateNvcTurn(params: {
  scenario: Scenario;
  coachMode: CoachMode;
  history: ChatTurn[];
  message: string;
}): Promise<NvcChatResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "여기에_키_입력") {
    return buildFallbackResponse(
      params.message,
      params.scenario,
      params.coachMode,
      "DEMO_MODE: web/.env.local에 GEMINI_API_KEY를 넣으면 실시간 Gemini 2.5 Flash 엔진으로 자동 전환됩니다."
    );
  }

  const ai = getAiClient(apiKey);
  const normalized = normalizeHistory(params.history, params.message);

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: normalized.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      })),
      config: {
        systemInstruction: buildSystemInstruction(params.scenario, params.coachMode),
        responseMimeType: "application/json",
        responseSchema: NVC_RESPONSE_SCHEMA,
        temperature: 0.75,
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      throw new Error("Empty response from Gemini API");
    }

    const parsed = JSON.parse(rawText) as Partial<NvcChatResponse>;

    return {
      reply:
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim()
          : "그렇구나, 조금 더 얘기해 줄래요?",
      videoState: sanitizeVideoState(Number(parsed.videoState ?? 1)),
      badPhrase: typeof parsed.badPhrase === "string" ? parsed.badPhrase.trim() : "",
      humorAlert:
        typeof parsed.humorAlert === "string" && parsed.humorAlert.trim()
          ? parsed.humorAlert.trim()
          : "🦒 기린 레이더가 발화를 분석했어요",
      nvcFix:
        typeof parsed.nvcFix === "string" && parsed.nvcFix.trim()
          ? parsed.nvcFix.trim()
          : params.scenario.zeroCostHints[0],
      detectedNeed:
        typeof parsed.detectedNeed === "string" && parsed.detectedNeed.trim()
          ? parsed.detectedNeed.trim()
          : params.scenario.targetNeeds[0],
      myRiskDelta: clamp(Number(parsed.myRiskDelta ?? 0), -15, 25),
      connectionDelta: clamp(Number(parsed.connectionDelta ?? 0), -15, 25),
      rogersScores: {
        genuineness: clamp(Number(parsed.rogersScores?.genuineness ?? 70), 0, 100),
        respect: clamp(Number(parsed.rogersScores?.respect ?? 70), 0, 100),
        empathy: clamp(Number(parsed.rogersScores?.empathy ?? 70), 0, 100),
      },
      mode: "live-gemini",
    };
  } catch {
    return buildFallbackResponse(
      params.message,
      params.scenario,
      params.coachMode,
      "API 응답이 지연되어 로컬 NVC 코치 Fallback으로 안전하게 응답했습니다."
    );
  }
}
