import type { CoachMode, NvcChatResponse, Scenario } from "./types";

/**
 * 100% 브라우저 내장 NVC 데이팅 분석 엔진 (GitHub Pages 정적 배포용 0원 엔진)
 * - 서버/유료 API 없이도 5단계 시나리오, 3단 코치 매운맛, 자칼/기린 패턴, 로저스 점수를 즉시 계산합니다.
 */
export function analyzeNvcClientTurn(
  userMessage: string,
  scenario: Scenario,
  coachMode: CoachMode
): NvcChatResponse {
  const msg = userMessage.trim();

  const interrogationPatterns = [
    "왜 이제",
    "왜 답장",
    "누구랑",
    "어디였",
    "관심 없",
    "식었",
    "항상 이래",
    "맨날",
    "뭐했",
    "거짓말",
  ];
  const overinvestPatterns = [
    "다 맞출",
    "아무 때나",
    "어디든 갈",
    "제가 다",
    "괜찮아요 저는",
    "무조건",
    "원하시는 대로",
    "다 사줄",
    "언제든",
  ];
  const passiveAggressivePatterns = [
    "됐어요",
    "맘대로",
    "알아서 하",
    "신경 쓰지 마",
    "별로네요",
    "짜증",
    "그만하",
    "실망",
  ];
  const empathyPatterns = [
    "고생",
    "피곤",
    "아쉽",
    "고마워",
    "편하",
    "기대",
    "서운",
    "중간",
    "여유",
    "다음 주",
    "안심",
    "기분 좋",
    "응원",
    "챙기",
  ];

  const matchedInterrogation = interrogationPatterns.find((p) => msg.includes(p));
  const matchedOverinvest = overinvestPatterns.find((p) => msg.includes(p));
  const matchedPassive = passiveAggressivePatterns.find((p) => msg.includes(p));
  const hasEmpathy = empathyPatterns.some((p) => msg.includes(p));

  if (matchedInterrogation) {
    return {
      reply:
        "어... 그런 뜻은 아니었는데, 그렇게 추궁하듯이 들리니까 조금 부담스럽네요. 저도 진짜 정신이 없었거든요.",
      videoState: 3,
      badPhrase: msg.length > 28 ? `${msg.slice(0, 28)}...` : msg,
      humorAlert:
        coachMode === "spicy"
          ? "🚨 취조실 형사님 빙의 경보!"
          : coachMode === "bestie"
            ? "😅 잠깐만, 수사관 모드 ON 됐다!"
            : "🌿 추측과 취조 대신 내 느낌을 부드럽게 꺼내볼까요?",
      nvcFix: scenario.zeroCostHints[1] || scenario.zeroCostHints[0],
      detectedNeed: "명료함 · 정서적 안전",
      myRiskDelta: 18,
      connectionDelta: -10,
      rogersScores: { genuineness: 52, respect: 38, empathy: 35 },
      mode: "fallback-demo",
    };
  }

  if (matchedOverinvest) {
    return {
      reply:
        "아 진짜요? 그럼 편하게 제가 원하는 대로 잡을게요~ 다 맞춰주셔서 감사해요!",
      videoState: 4,
      badPhrase: msg.length > 28 ? `${msg.slice(0, 28)}...` : msg,
      humorAlert:
        coachMode === "spicy"
          ? "💸 상대는 0원 냈는데 혼자 유상증자 중!"
          : coachMode === "bestie"
            ? "🚑 혼자 심폐소생술 금지! 내 시간도 챙겨!"
            : "🌿 상대 배려만큼 나의 여유와 기준도 소중히 존중해 주세요.",
      nvcFix: scenario.zeroCostHints[0],
      detectedNeed: "상호성 · 자기존중",
      myRiskDelta: 22,
      connectionDelta: -4,
      rogersScores: { genuineness: 45, respect: 72, empathy: 60 },
      mode: "fallback-demo",
    };
  }

  if (matchedPassive) {
    return {
      reply:
        "음... 기분이 좀 상하신 것 같은데, 제가 어떻게 해야 할지 조금 당황스럽네요.",
      videoState: 4,
      badPhrase: msg.length > 28 ? `${msg.slice(0, 28)}...` : msg,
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
    };
  }

  if (hasEmpathy) {
    return {
      reply:
        "와, 그렇게 말해 주니까 마음이 확 편해지네요! 얘기 잘 통하는 느낌이라 저도 기분 좋아졌어요.",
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
    };
  }

  return {
    reply:
      "오, 그렇구나! 저도 비슷한 생각 했어요. 혹시 요즘 제일 관심 가는 거 있으세요?",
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
  };
}
