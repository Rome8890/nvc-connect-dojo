import type { ChatTurn, CoachMode, NvcChatResponse, NvcStep, Scenario } from "./types";

export interface ClientEngineState {
  history: ChatTurn[];
  currentStep: NvcStep;
  askedQuestions?: string[];
  isRetry?: boolean;
}

const NVC_STEPS: NvcStep[] = ["관찰", "느낌", "욕구", "부탁"];

function nextNvcStep(current: NvcStep): NvcStep {
  const idx = NVC_STEPS.indexOf(current);
  if (idx === -1 || idx >= NVC_STEPS.length - 1) return "부탁";
  return NVC_STEPS[idx + 1];
}

/**
 * 6턴이 넘으면 앞부분을 3줄 요약(사실/감정/합의)으로 압축해 유지한다.
 */
export function buildSummaryMemory(history: ChatTurn[]): string[] {
  if (history.length <= 6) return [];
  const older = history.slice(0, history.length - 6);
  const userLines = older.filter((t) => t.role === "user").map((t) => t.text);
  const modelLines = older.filter((t) => t.role === "model").map((t) => t.text);

  const factLine =
    userLines.length > 0
      ? `사실: ${userLines[0].slice(0, 42)}${userLines[0].length > 42 ? "..." : ""}`
      : "사실: 초기 상황 공유됨";

  const emotionMatch = userLines
    .join(" ")
    .match(/(서운|아쉽|불안|속상|화나|답답|피곤|고마|기대|뒷전|편하)/);
  const emotionLine = emotionMatch
    ? `감정: '${emotionMatch[1]}' 관련 정서가 표현됨`
    : "감정: 서로의 입장 확인 중";

  const lastModel = modelLines[modelLines.length - 1] ?? "";
  const agreementLine = lastModel
    ? `합의: ${lastModel.slice(0, 42)}${lastModel.length > 42 ? "..." : ""}`
    : "합의: 대화를 통해 조율 진행 중";

  return [factLine, emotionLine, agreementLine];
}

function pickUniqueQuestion(candidates: string[], asked: string[]): string {
  const unused = candidates.find((q) => !asked.includes(q));
  return unused ?? candidates[0];
}

function extractCoreSnippet(msg: string): string {
  const cleaned = msg.replace(/[.!?~ㅠㅜㅎㅋ]+$/g, "").trim();
  if (cleaned.length <= 26) return cleaned;
  return `${cleaned.slice(0, 26)}...`;
}

/**
 * 100% 브라우저 내장 NVC 맥락 연결 엔진 (GitHub Pages 정적 배포용)
 * - 상태 유지: 시나리오 목표, 캐릭터 감정/욕구, 대화 단계, 최근 6턴 + 3줄 요약
 * - 응답 순서 고정: ① 되받아 확인 → ② 직접 답 → ③ NVC 1요소 → ④ 질문 최대 1개
 */
export function analyzeNvcClientTurn(
  userMessage: string,
  scenario: Scenario,
  coachMode: CoachMode,
  state?: ClientEngineState
): NvcChatResponse {
  const msg = userMessage.trim();
  const history = state?.history ?? [];
  const recent6 = history.slice(-6);
  const summaryMemory = buildSummaryMemory(history);
  const currentStep: NvcStep = state?.currentStep ?? "관찰";
  const askedQuestions = state?.askedQuestions ?? [];

  const snippet = extractCoreSnippet(msg);

  if (state?.isRetry) {
    return {
      reply: `'${snippet}'라고 부드럽게 다시 말씀해 주셔서 고마워요. 방금처럼 솔직하고 차분하게 전해주시니 저도 마음이 한결 놓이네요. 이 톤으로 계속 맞춰가면 좋겠어요.`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🔄 기린 문장 재도전 성공! 리스크 회복 & 호감도 급상승!"
          : coachMode === "bestie"
            ? "🦒 와, 방금 다시 말한 거 완전 프로 기린인데?"
            : "🌿 기린 문장으로 다시 표현해 관계의 안전감을 회복했습니다.",
      nvcFix: msg,
      detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: -12,
      connectionDelta: 14,
      rogersScores: { genuineness: 90, respect: 92, empathy: 91 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }


  // 사실 기억 + 질문에 먼저 답하기 (동문서답 방지)
  const allUserText = [...history.filter((h)=>h.role==="user").map((h)=>h.text), msg].join(" ");
  const dayMatch = allUserText.match(/(월요일|화요일|수요일|목요일|금요일|토요일|일요일)/);
  const foodMatch = allUserText.match(/(딸기 ?케이크|민트초코|케이크|커피|파스타|초밥)/);
  const likeMatch = allUserText.match(/([가-힣A-Za-z0-9 ]{2,12})를 좋아/);
  const remembered = [dayMatch?.[1], foodMatch?.[1], likeMatch?.[1]?.trim()].filter(Boolean) as string[];
  const isDirectQuestion = /(갈래요|갈까요|어때요|좋아요\?|괜찮아요\?|볼래요)/.test(msg);
  if (isDirectQuestion && remembered.length>0) {
    return {
      reply: `좋아요. ${remembered.join(", ")} 기억하고 있어요. 그 약속으로 만나면 저도 기대돼요.`,
      videoState: 5, isJackal:false, badPhrase:"",
      humorAlert:"🦒 질문에 먼저 답하고, 기억한 사실을 이어갔어요.",
      nvcFix: msg, detectedNeed:"연결 · 기대",
      myRiskDelta:-6, connectionDelta:12,
      rogersScores:{genuineness:88,respect:90,empathy:89},
      mode:"fallback-demo", nvcStep:"부탁", summaryMemory:[...summaryMemory, `기억: ${remembered.join(", ")}`],
    };
  }
  if (remembered.length>0 && /(좋아해요|싫어하고|보고 싶어요)/.test(msg)) {
    return {
      reply: `알려줘서 고마워요. ${remembered.join(", ")} 기억해둘게요. 다음에 만날 때 그걸로 맞춰보면 좋겠어요.`,
      videoState:5, isJackal:false, badPhrase:"",
      humorAlert:"🌿 취향과 약속을 기억했어요.",
      nvcFix:msg, detectedNeed:"이해 · 연결",
      myRiskDelta:-4, connectionDelta:10,
      rogersScores:{genuineness:86,respect:89,empathy:90},
      mode:"fallback-demo", nvcStep:currentStep, summaryMemory:[...summaryMemory, `기억: ${remembered.join(", ")}`],
    };
  }

  // 1) 모호한 입력 감지 -> 추측 금지, 짧은 확인 질문 1개
  const ambiguousPatterns = [
    "그냥 그래",
    "그저 그래",
    "글쎄",
    "모르겠",
    "아무거나",
    "별론데",
    "몰라",
    "음...",
    "글쎄요",
  ];
  const isAmbiguous =
    ambiguousPatterns.some((p) => msg.includes(p)) ||
    (msg.length <= 5 && !/[?？요다죠해]/.test(msg));

  if (isAmbiguous) {
    const q = pickUniqueQuestion(
      [
        "방금 이야기에서 가장 마음에 걸리거나 아쉬웠던 지점이 하나 있다면 어떤 걸까요?",
        "지금 기분을 한 단어로만 표현해 본다면 어떤 느낌에 가장 가까울까요?",
      ],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 하신 걸 보니 마음이 선뜻 정리되지 않으신 것 같아요. 제가 혼자 짐작해서 넘기기보다 정확히 듣고 싶어요. ${q}`,
      videoState: 1,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🔍 모호할 땐 추측 금지! 확인 질문 1개로 맥락을 잡았어요."
          : coachMode === "bestie"
            ? "💬 어림짐작 안 하고 딱 확인하는 거 아주 좋아!"
            : "🌿 모호한 표현을 추측하지 않고 확인 질문으로 연결했습니다.",
      nvcFix: "지금은 조금 애매한데, 사실 저는 ~한 부분이 신경 쓰여서 ~한 느낌이에요.",
      detectedNeed: "명료함 · 이해",
      myRiskDelta: 0,
      connectionDelta: 6,
      rogersScores: { genuineness: 80, respect: 84, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 2) 주제 이탈 입력 감지 -> 부드럽게 원래 맥락으로 복귀
  const offTopicPatterns = [
    "주식",
    "코인",
    "비트코인",
    "날씨",
    "비 온",
    "눈 온",
    "축구",
    "야구",
    "유튜브",
    "넷플릭스",
    "점심 메뉴",
    "로또",
    "뉴스",
  ];
  const matchedOffTopic = offTopicPatterns.find((p) => msg.includes(p));
  if (matchedOffTopic) {
    const q = pickUniqueQuestion(
      [
        `다시 우리 이야기로 돌아와서, 방금 상황에서는 어떤 마음이 가장 먼저 드셨나요?`,
        `잠깐 다른 얘기가 나왔는데, 아까 나누던 이야기에서 꼭 짚고 싶은 부분이 있으실까요?`,
      ],
      askedQuestions
    );
    return {
      reply: `갑자기 ${matchedOffTopic} 이야기가 나와서 잠깐 흐름이 바뀌었네요. 그 얘기도 흥미롭지만 지금은 우리가 나누던 대화에 먼저 집중하고 싶어요. ${q}`,
      videoState: 2,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🧭 주제 이탈 감지! 원래 맥락으로 부드럽게 복귀했어요."
          : coachMode === "bestie"
            ? "↩️ 딴길로 샐 뻔했는데 자연스럽게 돌아왔다!"
            : "🌿 벗어난 주제를 부드럽게 원래 대화 맥락으로 되돌렸습니다.",
      nvcFix: scenario.zeroCostHints[0],
      detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: 0,
      connectionDelta: 5,
      rogersScores: { genuineness: 78, respect: 82, empathy: 78 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 3) 부탁/요청 감지 -> 사용자가 단계를 건너뛰면 따라가서 '부탁' 단계로 이동
  const requestPatterns = [
    "해줬으면",
    "해 줬으면",
    "해줘",
    "해 줘",
    "부탁",
    "앞으로는",
    "미리 말해",
    "먼저 말해",
    "연락해",
    "정하자",
    "어때요",
    "할까요",
  ];
  const isRequest = requestPatterns.some((p) => msg.includes(p));
  if (isRequest) {
    const q = pickUniqueQuestion(
      [
        "예를 들어 바쁠 때 짧게 한 줄만 먼저 남기는 정도면 마음이 한결 놓이실까요?",
        "제가 바로 실천할 수 있게 가장 편한 기준 한 가지만 정해볼까요?",
      ],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 구체적으로 요청해 주셨네요. 그렇게 말씀해 주시니까 저도 어떻게 맞춰가야 할지 훨씬 분명해졌어요. 서로 편한 약속을 만드는 부탁 단계로 맞춰보고 싶어요. ${q}`,
      videoState: 5,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🎯 부탁 단계 직행! 구체적인 요청이라 바로 실행 가능해요."
          : coachMode === "bestie"
            ? "✨ 원하는 걸 딱 말해주니까 소통이 확 뚫린다!"
            : "🌿 욕구를 구체적인 부탁으로 연결해 상호 존중을 지켰어요.",
      nvcFix: msg,
      detectedNeed: `${scenario.targetNeeds[0] ?? "명료함"} · 협력`,
      myRiskDelta: -8,
      connectionDelta: 16,
      rogersScores: { genuineness: 90, respect: 92, empathy: 90 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory,
    };
  }

  // 4) 뒷전/존중/욕구 연결 감지
  const needPatterns = [
    "뒷전",
    "바빴다고만",
    "존중",
    "중요",
    "가볍게",
    "무시",
    "혼자",
    "신뢰",
    "믿음",
  ];
  const matchedNeed = needPatterns.find((p) => msg.includes(p));
  if (matchedNeed) {
    const nextStep: NvcStep = currentStep === "관찰" ? "욕구" : nextNvcStep(currentStep);
    const q = pickUniqueQuestion(
      [
        "제가 어떻게 표현하면 서로를 중요하게 여긴다는 마음이 가장 잘 전달될까요?",
        "다음에 비슷한 상황이 오면 어떤 방식으로 먼저 소통하면 좋을까요?",
      ],
      askedQuestions
    );
    return {
      reply: `바빴다는 말만 들으니 내가 뒷전으로 밀린 것 같아 속상하셨군요. 변명처럼 들렸다면 정말 미안해요, 저도 우리 관계를 가볍게 여긴 건 아니었어요. 이야기를 들어보니 서로를 중요하게 여기고 존중받는 욕구가 꼭 필요하셨던 것 같아요. ${q}`,
      videoState: 5,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "💡 뒷전 느낌 → 중요하게 여겨지고 싶은 욕구로 정확히 연결!"
          : coachMode === "bestie"
            ? "👏 겉말이 아니라 진짜 속마음(욕구)을 딱 짚었네!"
            : "🌿 표면의 서운함 뒤에 있는 존중과 중요함의 욕구를 연결했어요.",
      nvcFix: msg,
      detectedNeed: "존중 · 중요하게 여겨짐",
      myRiskDelta: -8,
      connectionDelta: 16,
      rogersScores: { genuineness: 89, respect: 91, empathy: 92 },
      mode: "fallback-demo",
      nvcStep: nextStep,
      summaryMemory,
    };
  }

  // 5) 서운함/아쉬움/감정 표현 감지
  const feelingPatterns = [
    "서운",
    "아쉽",
    "속상",
    "불안",
    "답답",
    "걱정",
    "피곤",
    "고마",
    "기대",
    "편하",
    "안심",
    "기분 좋",
  ];
  const matchedFeeling = feelingPatterns.find((p) => msg.includes(p));
  if (matchedFeeling) {
    const nextStep: NvcStep = currentStep === "관찰" ? "느낌" : nextNvcStep(currentStep);
    const q = pickUniqueQuestion(
      [
        `방금 느끼신 '${matchedFeeling}'한 마음에서 가장 크게 걸렸던 부분은 무엇이었나요?`,
        "그 순간에 저한테 가장 바랐던 건 어떤 거였어요?",
      ],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 솔직하게 말씀해 주셔서 고마워요. 그런 상황이 겹치면 충분히 ${matchedFeeling}한 마음이 들 수 있다고 생각해요. 지금 단계에서는 그 느낌을 있는 그대로 들어드리는 게 먼저인 것 같아요. ${q}`,
      videoState: 5,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🦒 느낌을 솔직하게 꺼내서 방어벽 없이 연결됐어요!"
          : coachMode === "bestie"
            ? "✨ 감정 표현이 담백해서 상대도 바로 공감하네!"
            : "🌿 비난 없이 자신의 느낌을 전해 대화가 부드럽게 이어졌습니다.",
      nvcFix: msg,
      detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: -8,
      connectionDelta: 15,
      rogersScores: { genuineness: 88, respect: 90, empathy: 91 },
      mode: "fallback-demo",
      nvcStep: nextStep,
      summaryMemory,
    };
  }

  // 6) 취조/과잉투자/수동공격 패턴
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

  const matchedInterrogation = interrogationPatterns.find((p) => msg.includes(p));
  const matchedOverinvest = overinvestPatterns.find((p) => msg.includes(p));
  const matchedPassive = passiveAggressivePatterns.find((p) => msg.includes(p));

  if (matchedInterrogation) {
    const q = pickUniqueQuestion(
      ["혹시 연락이 늦어져서 많이 기다리시느라 답답하셨던 걸까요?"],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 물으시니 제가 추궁받는 느낌이 들어서 조금 긴장되네요. 저도 일부러 피한 건 아니었어요. 서로 오해가 쌓이지 않게 관찰한 사실부터 차분히 맞춰보고 싶어요. ${q}`,
      videoState: 3,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "🚨 취조실 형사님 빙의 경보!"
          : coachMode === "bestie"
            ? "😅 잠깐만, 수사관 모드 ON 됐다!"
            : "🌿 추측과 취조 대신 내 느낌을 부드럽게 꺼내볼까요?",
      nvcFix: scenario.zeroCostHints[1] || scenario.zeroCostHints[0],
      detectedNeed: "명료함 · 정서적 안전",
      myRiskDelta: 15,
      connectionDelta: -8,
      rogersScores: { genuineness: 55, respect: 42, empathy: 40 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  if (matchedOverinvest) {
    const q = pickUniqueQuestion(
      ["저도 좋지만, 본인이 편한 시간이나 장소 기준도 편하게 알려주실 수 있나요?"],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 다 맞춰주시니 고맙긴 한데 오히려 제가 좀 미안해지네요. 저도 혼자 편하자고 그러는 건 아니에요. 서로의 여유를 지키는 균형이 중요하다고 생각해요. ${q}`,
      videoState: 4,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "💸 상대는 0원 냈는데 혼자 유상증자 중!"
          : coachMode === "bestie"
            ? "🚑 혼자 심폐소생술 금지! 내 시간도 챙겨!"
            : "🌿 상대 배려만큼 나의 여유와 기준도 소중히 존중해 주세요.",
      nvcFix: scenario.zeroCostHints[0],
      detectedNeed: "상호성 · 자기존중",
      myRiskDelta: 18,
      connectionDelta: -4,
      rogersScores: { genuineness: 48, respect: 72, empathy: 60 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  if (matchedPassive) {
    const q = pickUniqueQuestion(
      ["괜찮은 척 넘기기보다 지금 가장 아쉬운 점 한 가지만 솔직히 들려주실래요?"],
      askedQuestions
    );
    return {
      reply: `'${snippet}'라고 하시니 마음이 많이 닫히신 것 같아 조심스럽네요. 저도 어떻게 풀어야 할지 잘 모르겠어서 멈칫하게 돼요. 방어하기보다 솔직한 느낌을 나누면 좋겠어요. ${q}`,
      videoState: 4,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "🧊 쿨한 척하지만 온도계 영하 20도 감지!"
          : coachMode === "bestie"
            ? "😬 에이, 말은 됐어요인데 속은 부글부글이잖아!"
            : "🌿 방어 대신 솔직한 아쉬움을 담백하게 전하면 더 가까워져요.",
      nvcFix: scenario.zeroCostHints[2] || scenario.zeroCostHints[0],
      detectedNeed: "진실 · 존중",
      myRiskDelta: 14,
      connectionDelta: -10,
      rogersScores: { genuineness: 42, respect: 45, empathy: 40 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 7) 일반 맥락 연결 응답 (절대 동문서답 고정 문구 금지, 최근 6턴 기반 + 4단계 순서 준수)
  const nextStep = nextNvcStep(currentStep);
  const lastTurnContext = recent6.length > 0 ? recent6[recent6.length - 1].text.slice(0, 20) : "";
  const q = pickUniqueQuestion(
    [
      `방금 말씀하신 '${snippet}'에서 지금 가장 크게 느껴지는 감정이나 바람은 무엇인가요?`,
      `이 상황에서 우리가 서로 편해지려면 어떤 점부터 맞추면 좋을까요?`,
    ],
    askedQuestions
  );

  return {
    reply: `'${snippet}'라고 말씀하신 부분을 잘 들었어요${lastTurnContext ? ` (방금 나눈 흐름과도 이어지네요)` : ""}. 저도 그 지점을 가볍게 넘기지 않고 제대로 맞추고 싶어요. 지금은 ${nextStep} 단계에서 마음을 조금 더 선명하게 짚어보고 싶어요. ${q}`,
    videoState: 2,
    badPhrase: "",
    humorAlert:
      coachMode === "spicy"
        ? "🦒 맥락을 이어서 안정적으로 패스! 여기에 욕구 한 스푼 얹으면 완벽"
        : coachMode === "bestie"
          ? "👍 흐름 잘 이어가고 있어! 내 느낌을 한 단어 더해보자"
          : "🌿 직전 대화와 연결된 흐름이에요. 현재 단계에 맞춰 마음을 표현해 보세요.",
    nvcFix: scenario.zeroCostHints[0],
    detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
    myRiskDelta: -3,
    connectionDelta: 8,
    rogersScores: { genuineness: 78, respect: 82, empathy: 78 },
    mode: "fallback-demo",
    nvcStep: nextStep,
    summaryMemory,
  };
}
