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
      reply: `오, 그렇게 말해 주니까 훨씬 듣기 편하네요! 아깐 나도 살짝 긴장했는데 이제 좀 풀렸다.`,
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

  // 0) 가벼운 인사/호응은 심리상담처럼 해석하지 않고 실제 사람처럼 자연스럽게 받아치기
  const greetingPatterns = ["안녕", "하이", "ㅎㅇ", "반가", "좋은 아침", "잘 잤", "뭐해", "뭐 해", "잘 지내"];
  if (msg.length <= 14 && greetingPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "오늘 하루 어땠어요? 아까 우리 하던 얘기 마저 할까!",
        "요즘 어떻게 지내요? 반가워요!",
      ],
      askedQuestions
    );
    return {
      reply: `어, 반가워요! ${q}`,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "👋 가벼운 인사로 자연스럽게 스타트!"
          : coachMode === "bestie"
            ? "😊 오, 자연스럽게 분위기 풀고 들어가네!"
            : "🌿 편안한 일상 인사로 대화를 시작했어요.",
      nvcFix: scenario.zeroCostHints[0],
      detectedNeed: "연결 · 편안함",
      myRiskDelta: 0,
      connectionDelta: 5,
      rogersScores: { genuineness: 80, respect: 84, empathy: 78 },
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

  // 0-1) 의문/되묻기 ("뭔말이야?", "무슨 뜻이야?", "뭐야", "뭐래") -> 앵무새 반복 금지, 자연스럽게 풀어주기
  const confusionPatterns = ["뭔말", "뭔 말", "무슨 말", "무슨 뜻", "뭐야", "뭐래", "갑자기 왜", "어쩌라고"];
  if (confusionPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "아ㅋㅋ 말이 좀 뜬금없었나? 그냥 방금 나눈 얘기 이어서 한 거였어요! 오늘 하루 어땠어요?",
        "엇, 내 말이 좀 헷갈렸나 봐요ㅋㅋ 미안! 요즘 제일 관심 가는 거 있어요?",
      ],
      askedQuestions
    );
    return {
      reply: q,
      videoState: 1,
      isJackal: false,
      badPhrase: "",
      humorAlert: "💬 헷갈린 맥락을 가볍게 되물었어요.",
      nvcFix: "방금 얘기하신 게 정확히 어떤 뜻인지 조금만 더 편하게 말해줄래요?",
      detectedNeed: "명료함 · 이해",
      myRiskDelta: 0,
      connectionDelta: 4,
      rogersScores: { genuineness: 78, respect: 78, empathy: 74 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 0-2) 일상 토픽: 식사/카페/배고픔
  const foodDailyPatterns = ["밥", "배고", "점심", "저녁", "커피", "술", "카페", "먹었", "먹을", "맛집", "배불"];
  if (foodDailyPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "나도 슬슬 배고픈데! 혹시 지금 땡기는 메뉴 있어요?",
        "오, 그 얘기 들으니까 갑자기 맛있는 거 먹고 싶다ㅋㅋ 평소엔 어떤 음식 좋아해요?",
      ],
      askedQuestions
    );
    return {
      reply: q,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "☕ 자연스러운 일상 티키타카로 분위기를 풀었어요!",
      nvcFix: msg,
      detectedNeed: "즐거움 · 편안함",
      myRiskDelta: -2,
      connectionDelta: 8,
      rogersScores: { genuineness: 82, respect: 85, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 0-3) 일상 토픽: 퇴근/집/주말/심심/일정
  const routinePatterns = ["심심", "퇴근", "출근", "집에", "집이", "주말", "오늘 뭐", "내일 뭐", "쉬고", "일하고", "바빠"];
  if (routinePatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "나는 잠깐 숨 돌리면서 쉬고 있었어요~ 님은 오늘 스케줄 다 끝났어요?",
        "요즘 진짜 정신없죠? 그래도 시간 나면 주말엔 뭐 하면서 쉬는 편이에요?",
      ],
      askedQuestions
    );
    return {
      reply: q,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🌿 일상 리듬을 나누며 편안하게 대화를 이어갔어요.",
      nvcFix: msg,
      detectedNeed: "휴식 · 연결",
      myRiskDelta: -2,
      connectionDelta: 8,
      rogersScores: { genuineness: 82, respect: 84, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
    };
  }

  // 0-4) 짧은 맞장구/동의 ("응", "좋아", "그래", "ㅋㅋ", "ㅇㅋ", "맞아")
  const shortAgreePatterns = ["응", "어어", "좋아", "그래", "오케이", "ㅇㅋ", "맞아", "ㅋㅋ", "ㅎㅎ", "네네", "알겠"];
  if (msg.length <= 10 && shortAgreePatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "ㅋㅋ 좋네요! 그럼 우리 다음엔 좀 더 여유 있게 만나서 맛있는 거 먹어요.",
        "오 다행이다~ 얘기 잘 통하는 느낌이라 기분 좋네요. 혹시 요즘 보고 싶은 영화 있어요?",
      ],
      askedQuestions
    );
    return {
      reply: q,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "👍 가볍고 편안하게 호응했어요.",
      nvcFix: msg,
      detectedNeed: "편안함 · 즐거움",
      myRiskDelta: -2,
      connectionDelta: 7,
      rogersScores: { genuineness: 80, respect: 84, empathy: 80 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory,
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
        "혹시 아까 얘기 중에 뭔가 걸리는 거 있었어요?",
        "솔직히 지금 어떤 기분이에요? 편하게 말해봐요.",
      ],
      askedQuestions
    );
    return {
      reply: `응? 갑자기 왜 그러지, 뭔가 애매한 느낌인데. ${q}`,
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
        "잠깐만, 그 얘기도 재밌는데 아까 우리 얘기하던 거 마저 듣고 싶어요!",
        "아 맞다, 그건 그렇고 아까 얘기했던 약속은 어떻게 할래요?",
      ],
      askedQuestions
    );
    return {
      reply: `ㅋㅋ 갑자기 ${matchedOffTopic} 얘기는 왜 나와요! ${q}`,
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
        "바쁠 땐 짧게 '나중에 연락할게' 한 줄만 남겨도 괜찮을까요?",
        "그럼 우리 딱 그렇게 정할까요?",
      ],
      askedQuestions
    );
    return {
      reply: `아, 그렇게 콕 집어서 말해 주니까 훨씬 편하네요! 나도 그게 더 좋을 것 같아요. ${q}`,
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
        "다음부턴 내가 어떻게 해주면 마음이 좀 풀릴 것 같아요?",
        "내가 어떻게 연락하면 덜 헷갈릴까요?",
      ],
      askedQuestions
    );
    return {
      reply: `아... 내가 바쁘다고만 해서 뒷전 된 기분 들었구나. 그런 뜻은 진짜 아니었는데 신경 못 쓴 건 미안해요. ${q}`,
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
    const isPositiveFeeling = ["고마", "기대", "편하", "안심", "기분 좋"].includes(matchedFeeling);
    const q = pickUniqueQuestion(
      isPositiveFeeling
        ? ["우리 다음엔 어디서 볼까? 보고 싶은 거 있어요?", "오늘 얘기하니까 시간 진짜 빨리 가죠?"]
        : ["어느 부분이 제일 걸렸어요? 나한테 솔직히 다 말해줘요.", "그때 내가 어떻게 했으면 좋았을까요?"],
      askedQuestions
    );
    return {
      reply: isPositiveFeeling
        ? `어 진짜요? 다행이다~ 나도 오늘 얘기하면서 되게 편하고 좋았어요! ${q}`
        : `에고, 나 때문에 ${matchedFeeling}했구나. 눈치 안 보고 솔직히 말해줘서 고마워요. ${q}`,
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
      ["혹시 답장 늦어져서 기다리다 좀 답답했어요?"],
      askedQuestions
    );
    return {
      reply: `헐, 그렇게 말하니까 나 좀 취조받는 기분인데... 진짜 바빠서 못 본 거라 살짝 억울해요. ${q}`,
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
      ["본인이 편한 시간이나 먹고 싶은 것도 편하게 얘기해 줘요!"],
      askedQuestions
    );
    return {
      reply: `엥, 진짜 다 나한테 맞추면 오히려 내가 부담스럽지! 나만 편하자고 그러는 거 아니에요. ${q}`,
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
      ["괜찮은 척하지 말고 기분 상한 거 있으면 그냥 솔직히 말해줘요."],
      askedQuestions
    );
    return {
      reply: `어... 말투가 갑자기 왜 그렇게 차가워졌어요? 나도 어떻게 해야 할지 살짝 당황스럽네. ${q}`,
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

  // 7) 일반 일상 대화 응답 (절대 앵무새 반복 금지, 상담가 말투 금지)
  const nextStep = nextNvcStep(currentStep);
  const casualReplies = [
    "오, 그런 생각 했구나! 나도 비슷하게 느낄 때 많아요. 그럼 우리 다음엔 어떻게 만나면 제일 편할까요?",
    "아 진짜요?ㅋㅋ 뭔가 재밌네요. 혹시 요즘 주말엔 보통 뭐 하면서 보내요?",
    "그렇구나~ 편하게 얘기해 줘서 고마워요. 오늘 남은 시간엔 뭐 하실 거예요?",
    "오, 의외인데? 그런 면도 있구나! 다음에 만나면 그 얘기 더 자세히 듣고 싶어요.",
  ];
  const chosenReply = casualReplies[history.length % casualReplies.length];

  return {
    reply: chosenReply,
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
