import type { ChatTurn, CoachMode, NvcChatResponse, NvcStep, Scenario } from "./types";

export interface ClientEngineState {
  history: ChatTurn[];
  currentStep: NvcStep;
  askedQuestions?: string[];
  isRetry?: boolean;
}

export interface ConversationMemory {
  day: string | null;
  place: string | null;
  food: string | null;
  like: string | null;
  dislike: string | null;
  lastPartnerTurn: string;
  lastPartnerAskedFood: boolean;
  lastPartnerAskedMedia: boolean;
  lastPartnerAskedSchedule: boolean;
  lastPartnerAskedMood: boolean;
  mentionsLateReply: boolean;
}

const NVC_STEPS: NvcStep[] = ["관찰", "느낌", "욕구", "부탁"];

function nextNvcStep(current: NvcStep): NvcStep {
  const idx = NVC_STEPS.indexOf(current);
  if (idx === -1 || idx >= NVC_STEPS.length - 1) return "부탁";
  return NVC_STEPS[idx + 1];
}

function getLastMatch(text: string, regex: RegExp): string | null {
  const matches = [...text.matchAll(regex)];
  if (matches.length === 0) return null;
  const last = matches[matches.length - 1];
  return (last[1] ?? last[0]).trim() || null;
}

function cleanSnippet(msg: string): string {
  const cleaned = msg.replace(/[.!?~ㅠㅜㅎㅋ]+$/g, "").trim();
  if (cleaned.length <= 26) return cleaned;
  return `${cleaned.slice(0, 26)}...`;
}

function pickUniqueQuestion(candidates: string[], asked: string[]): string {
  const unused = candidates.find((q) => !asked.includes(q));
  return unused ?? candidates[0];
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
    .match(/(서운|아쉽|불안|속상|화나|답답|피곤|힘들|지쳤|고마|기대|뒷전|편하)/);
  const emotionLine = emotionMatch
    ? `감정: '${emotionMatch[1]}' 관련 정서가 표현됨`
    : "감정: 서로의 입장 확인 중";

  const lastModel = modelLines[modelLines.length - 1] ?? "";
  const agreementLine = lastModel
    ? `합의: ${lastModel.slice(0, 42)}${lastModel.length > 42 ? "..." : ""}`
    : "합의: 대화를 통해 조율 진행 중";

  return [factLine, emotionLine, agreementLine];
}

/**
 * 멀티턴 대화에서 최신 요일·장소·음식·취향·상대방 직전 질문을 추출한다.
 */
export function extractConversationMemory(
  history: ChatTurn[],
  currentMsg: string
): ConversationMemory {
  const userTexts = [...history.filter((h) => h.role === "user").map((h) => h.text), currentMsg];
  const combined = userTexts.join(" ");

  // Only capture days representing schedule/plan references (ignore casual "오늘 회사에서...")
  const futurePlanDay = getLastMatch(
    combined,
    /(월요일|화요일|수요일|목요일|금요일|토요일|일요일|다음\s*주|이번\s*주|주말|토욜|일욜)/g
  );
  const relativePlanDay = getLastMatch(
    combined,
    /(오늘|내일)(?=\s*(?:저녁|밤|오후|점심|시간|약속|만나|볼|보자|갈|먹|보|어때|괜찮))/g
  );
  const day = futurePlanDay ?? relativePlanDay;

  // Combine explicit places and suffix places in a single global match so the truly latest place wins
  const place = getLastMatch(
    combined,
    /(성수동|성수|강남역|강남|홍대입구|홍대|연남동|이태원|을지로|한강|건대|신촌|여의도|잠실|판교|명동|북촌|서촌|한남동|카페|영화관|[가-힣]{2,4}(?:동|역))(?:\s|에서|에|으로|은|는|쪽|!|\?|$)/g
  );

  const food = getLastMatch(
    combined,
    /(딸기\s*케이크|민트초코|파스타|초밥|스시|삼겹살|치킨|피자|라멘|국밥|마라탕|떡볶이|스테이크|타코|브런치|케이크|커피|맥주|와인|디저트|매운\s*거|고기|냉면|쌀국수|햄버거|우동|돈까스|전골)/g
  );

  const dislike = getLastMatch(
    combined,
    /([가-힣A-Za-z0-9]{1,10})(?:은|는|이|가)?\s*(?:별로야|별로예요|별론데|별로네요|별로|싫어해|싫어해요|싫어|안\s*좋아해|안\s*좋아)/g
  );

  const like = getLastMatch(
    combined,
    /([가-힣A-Za-z0-9]{1,10})(?:을|를|이|가)?\s*(?:좋아해|좋아해요|좋아함|좋아)/g
  );

  const modelTurns = history.filter((h) => h.role === "model");
  const lastPartnerTurn = modelTurns[modelTurns.length - 1]?.text ?? "";

  const lastPartnerAskedFood = /(메뉴|음식|먹을|먹고|땡기|마실|카페|파스타|초밥)/.test(
    lastPartnerTurn
  );
  const lastPartnerAskedMedia = /(영화|드라마|넷플릭스|유튜브|장르|스타일|보고\s*싶)/.test(
    lastPartnerTurn
  );
  const lastPartnerAskedSchedule = /(언제|몇\s*시|어디|주말|요일|장소|만날|시간|중간)/.test(
    lastPartnerTurn
  );
  const lastPartnerAskedMood = /(하루|기분|어땠|어때요|괜찮|지내|쉬|걸렸|있었어요)/.test(
    lastPartnerTurn
  );

  const mentionsLateReply = /(답장|연락|읽씹|안\s*읽|늦|바쁘|바빠|바빴)/.test(combined);

  return {
    day,
    place,
    food,
    like,
    dislike,
    lastPartnerTurn,
    lastPartnerAskedFood,
    lastPartnerAskedMedia,
    lastPartnerAskedSchedule,
    lastPartnerAskedMood,
    mentionsLateReply,
  };
}

function buildRememberedList(mem: ConversationMemory): string[] {
  return [mem.day, mem.place, mem.food].filter((x): x is string => Boolean(x));
}

function normalizeNeedWord(need: string): string {
  const cleaned = need.trim();
  if (cleaned === "안심된다") return "안심";
  if (cleaned === "편안하다") return "편안함";
  if (cleaned === "존중받다") return "존중";
  return cleaned;
}

function formatPlanPhrase(mem: ConversationMemory): string {
  const parts: string[] = [];
  if (mem.day) {
    // Never append "에" to "오늘", "내일", "이번 주", "다음 주"
    if (/(요일|주말|토욜|일욜)$/.test(mem.day)) {
      parts.push(`${mem.day}에`);
    } else {
      parts.push(mem.day);
    }
  }
  if (mem.place) parts.push(`${mem.place}`);
  if (mem.food) parts.push(`${mem.food}`);
  return parts.join(" ").trim();
}

/**
 * 100% 브라우저 내장 일상 대화 + 사후 NVC 분석 엔진 (GitHub Pages 0원 정적 배포용)
 * - 모든 파트너 대사는 일관된 해요체(20~30대 썸/연애 자연 구어체), 상담가/앵무새 문구 0건
 * - 우선순위: isRetry → 자칼 감지(3자 하소연 오탐 방지) → 기억 확인/데이트 제안 → 되묻기
 *   → 회사 스트레스/위로 → 칭찬/호감 → 취향/거절 → 기린 경계/부탁/욕구/감정 → 일상 토픽 → 짧은 답변 맥락 연결
 */
export function analyzeNvcClientTurn(
  userMessage: string,
  scenario: Scenario,
  coachMode: CoachMode,
  state?: ClientEngineState
): NvcChatResponse {
  const msg = userMessage.trim();
  const history = state?.history ?? [];
  const summaryMemory = buildSummaryMemory(history);
  const currentStep: NvcStep = state?.currentStep ?? "관찰";
  const askedQuestions = state?.askedQuestions ?? [];
  const mem = extractConversationMemory(history, msg);
  const snippet = cleanSnippet(msg);

  const rememberedTag = buildRememberedList(mem);
  const finalSummary =
    rememberedTag.length > 0 && !summaryMemory.some((s) => s.startsWith("기억:"))
      ? [...summaryMemory, `기억: ${rememberedTag.join(", ")}`]
      : summaryMemory;

  // ---------------------------------------------------------
  // 1) 기린 문장 재도전(isRetry)
  // ---------------------------------------------------------
  if (state?.isRetry) {
    return {
      reply: `오, 그렇게 말해 주시니까 훨씬 듣기 편하네요! 아까는 저도 살짝 긴장했는데 이제 좀 풀렸어요.`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert:
        coachMode === "spicy"
          ? "🔄 기린 문장 재도전 성공! 리스크 회복 & 호감도 급상승!"
          : coachMode === "bestie"
            ? "🦒 와, 방금 다시 말한 거 진짜 깔끔했어요!"
            : "🌿 기린 문장으로 다시 표현해 관계의 편안함을 회복했어요.",
      nvcFix: msg,
      detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: -12,
      connectionDelta: 14,
      rogersScores: { genuineness: 90, respect: 92, empathy: 91 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 2) 자칼 감지 (일상/음식/루틴/요청 블록보다 반드시 먼저 검사!)
  //    단, 3자 하소연(회사/상사/영화/날씨 등)과 단순 질문("어제 뭐했어?") 오탐 방지
  // ---------------------------------------------------------
  const hasThirdPartySubject = /(회사|직장|상사|팀장|부장|동료|업무|프로젝트|영화|공포|드라마|날씨|비|지하철|버스|출근|음식|메뉴|식당|가게)/.test(
    msg
  );

  const interrogationPatterns = [
    "왜 이제",
    "왜 답장",
    "왜 연락 안",
    "누구랑",
    "어디였",
    "어디서 뭐했",
    "관심 없",
    "식었",
    "항상 이래",
    "맨날",
    "거짓말",
    "바람",
  ];
  const overinvestPatterns = [
    "다 맞출",
    "다 맞춰",
    "아무 때나",
    "어디든 갈",
    "제가 다",
    "괜찮아요 저는",
    "무조건",
    "원하시는 대로",
    "다 사줄",
    "언제든 다",
    "시간 다 비울",
  ];
  const hardPassivePatterns = [
    "됐어요",
    "됐어",
    "맘대로",
    "알아서 하",
    "알아서 해",
    "신경 쓰지 마",
    "신경 쓰지 말",
    "그만하",
    "그만해",
  ];
  const softPassivePatterns = ["짜증", "실망", "별로네요"];

  const matchedInterrogation = interrogationPatterns.find((p) => msg.includes(p));
  const matchedOverinvest = overinvestPatterns.find((p) => msg.includes(p));
  const matchedHardPassive = hardPassivePatterns.find((p) => msg.includes(p));
  const matchedSoftPassive = !hasThirdPartySubject
    ? softPassivePatterns.find((p) => msg.includes(p))
    : undefined;

  if (matchedInterrogation) {
    const isAboutReply = /(답장|연락|읽씹|왜\s*이제\s*(?:연락|답장|왔)|관심|식었)/.test(msg);
    const q = pickUniqueQuestion(
      isAboutReply
        ? ["기다리시느라 답답하셨어요?"]
        : ["혹시 어떤 부분이 제일 신경 쓰이셨어요?"],
      askedQuestions
    );
    return {
      reply: isAboutReply
        ? `어... 그렇게 말씀하시니까 저 좀 취조받는 기분이에요. 진짜 정신없어서 못 본 건데 살짝 억울하네요. ${q}`
        : `헉, 갑자기 그렇게 따지시니까 저도 좀 당황스럽네요. 일부러 숨긴 것도 아닌데 오해는 없었으면 해요. ${q}`,
      videoState: 3,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "🚨 취조실 형사님 빙의 경보!"
          : coachMode === "bestie"
            ? "😅 잠깐만, 수사관 모드 ON 됐어요!"
            : "🌿 추궁 대신 내 느낌을 담백하게 꺼내보면 훨씬 잘 전달돼요.",
      nvcFix: isAboutReply
        ? "답장이 늦어서 혹시 무슨 일 있나 궁금하고 살짝 불안했어요. 바쁠 땐 짧게 한 줄만 남겨줄래요?"
        : "방금 얘기 듣고 살짝 궁금하고 신경 쓰였어요. 편하게 들려줄 수 있어요?",
      detectedNeed: "명료함 · 정서적 안전",
      myRiskDelta: 15,
      connectionDelta: -8,
      rogersScores: { genuineness: 56, respect: 42, empathy: 40 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  if (matchedOverinvest) {
    const q = pickUniqueQuestion(
      ["본인이 편한 시간이나 가고 싶은 곳도 편하게 말씀해 주세요!"],
      askedQuestions
    );
    return {
      reply: `에이, 진짜 다 저한테 맞추시면 오히려 제가 부담스럽죠! 저만 편하자고 그러는 거 아니에요. ${q}`,
      videoState: 4,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "💸 상대는 0원 냈는데 혼자 유상증자 중!"
          : coachMode === "bestie"
            ? "🚑 혼자 심폐소생술 금지! 내 시간도 챙겨요!"
            : "🌿 상대 배려만큼 나의 여유와 기준도 소중히 존중해 주세요.",
      nvcFix: "저도 좋지만 제 동선도 좀 챙기고 싶어서요. 서로 편하게 중간 지점이나 가능한 시간으로 맞춰볼까요?",
      detectedNeed: "상호성 · 자기존중",
      myRiskDelta: 18,
      connectionDelta: -4,
      rogersScores: { genuineness: 48, respect: 70, empathy: 60 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  if (matchedHardPassive || matchedSoftPassive) {
    const q = pickUniqueQuestion(
      ["괜찮은 척 넘기지 마시고 서운한 거 있으면 그냥 솔직히 말씀해 주세요."],
      askedQuestions
    );
    return {
      reply: `어... 말투가 갑자기 좀 차가워지셔서 제가 당황스럽네요. ${q}`,
      videoState: 4,
      isJackal: true,
      badPhrase: snippet,
      humorAlert:
        coachMode === "spicy"
          ? "🧊 쿨한 척하지만 온도계 영하 20도 감지!"
          : coachMode === "bestie"
            ? "😬 말은 됐어요인데 속은 부글부글이잖아요!"
            : "🌿 방어적인 말투 대신 솔직한 아쉬움을 담백하게 전하면 더 가까워져요.",
      nvcFix: "솔직히 조금 아쉽고 서운한 마음이 들었어요. 잠깐 진정하고 제 생각 편하게 말해도 될까요?",
      detectedNeed: "진실 · 존중",
      myRiskDelta: 14,
      connectionDelta: -10,
      rogersScores: { genuineness: 42, respect: 45, empathy: 40 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 3) 기억 확인 & 데이트/약속 제안 (+ 건강한 경계 제안 결합)
  // ---------------------------------------------------------
  const asksMemory = /(기억하|기억나|아까\s*말한|저번에\s*말한)/.test(msg);
  if (asksMemory && rememberedTag.length > 0) {
    const planText = formatPlanPhrase(mem);
    return {
      reply: `당연하죠! ${planText} 얘기한 거 딱 기억하고 있어요. 저도 은근 기대하고 있었거든요!`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🧠 이전 대화의 약속과 취향을 정확히 기억하고 이어갔어요!",
      nvcFix: msg,
      detectedNeed: "연결 · 신뢰",
      myRiskDelta: -6,
      connectionDelta: 12,
      rogersScores: { genuineness: 88, respect: 91, empathy: 90 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory: finalSummary,
    };
  }

  const isDateInvite = /(갈래|먹을래|만날래|볼래|보자|어때|할까요|갈까요|볼까요|만날까요)/.test(
    msg
  );
  const isHealthyBoundary = /(멀어서|중간|피곤해서|부담|시간이\s*안|일정이\s*있|다음\s*주|다음에\s*보자)/.test(
    msg
  );

  // If the user is politely postponing due to fatigue/schedule ("오늘은 좀 피곤해서 다음에 보자"), handle as healthy boundary directly
  if (isHealthyBoundary && /(피곤해서|시간이\s*안|일정이\s*있|다음에\s*보자)/.test(msg)) {
    return {
      reply: `미리 솔직하게 말씀해 주셔서 고마워요! 오늘은 푹 쉬시고 컨디션 좋을 때 다시 잡아요.`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🛡️ 내 컨디션과 경계를 따뜻하게 지킨 기린 표현이에요!",
      nvcFix: msg,
      detectedNeed: "자기존중 · 경계",
      myRiskDelta: -10,
      connectionDelta: 12,
      rogersScores: { genuineness: 90, respect: 92, empathy: 88 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory: finalSummary,
    };
  }

  if (isDateInvite && (mem.day || mem.place || mem.food)) {
    const planText = formatPlanPhrase(mem);
    if (isHealthyBoundary && (mem.place || /중간/.test(msg))) {
      return {
        reply: `오, 센스 있네요! ${mem.place ? `${mem.place} 쪽이면 ` : ""}서로 편하고 부담 없겠어요. 거기로 딱 맞춰볼까요?`,
        videoState: 5,
        isJackal: false,
        badPhrase: "",
        humorAlert:
          coachMode === "spicy"
            ? "🦒 내 기준도 지키면서 상대 호감까지 챙긴 완벽한 조율!"
            : coachMode === "bestie"
              ? "✨ 기분 안 상하게 중간 지점 제안하는 센스 최고네요!"
              : "🌿 상호성과 자기존중을 모두 지킨 건강한 제안이에요.",
        nvcFix: msg,
        detectedNeed: "상호성 · 자기존중",
        myRiskDelta: -10,
        connectionDelta: 14,
        rogersScores: { genuineness: 90, respect: 92, empathy: 90 },
        mode: "fallback-demo",
        nvcStep: "부탁",
        summaryMemory: finalSummary,
      };
    }

    const q = pickUniqueQuestion(
      ["몇 시쯤 만나는 게 제일 편하세요?", "그날 분위기 좋은 곳 제가 하나 찾아둘게요!"],
      askedQuestions
    );
    return {
      reply: `우와, ${planText} 완전 좋죠! 저도 딱 기대되네요. ${q}`,
      videoState: 6,
      isJackal: false,
      badPhrase: "",
      humorAlert: "💕 구체적인 시간·장소·메뉴 제안으로 설렘과 실행력을 높였어요!",
      nvcFix: msg,
      detectedNeed: "설렘 · 함께함",
      myRiskDelta: -6,
      connectionDelta: 14,
      rogersScores: { genuineness: 88, respect: 90, empathy: 88 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 4) 되묻기 / 헷갈림 ("뭔말이야?", "무슨 뜻이야?", "뭐야")
  // ---------------------------------------------------------
  const confusionPatterns = ["뭔말", "뭔 말", "무슨 말", "무슨 뜻", "뭐야", "뭐래", "갑자기 왜", "어쩌라고"];
  if (confusionPatterns.some((p) => msg.includes(p))) {
    return {
      reply: `엇, 제 말이 좀 뜬금없었죠? ㅋㅋ 그냥 편하게 수다 떨고 싶어서 그랬어요! 오늘 하루 어땠어요?`,
      videoState: 1,
      isJackal: false,
      badPhrase: "",
      humorAlert: "💬 헷갈린 맥락을 가볍게 확인했어요.",
      nvcFix: msg,
      detectedNeed: "명료함 · 이해",
      myRiskDelta: 0,
      connectionDelta: 3,
      rogersScores: { genuineness: 80, respect: 80, empathy: 78 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 5) 회사 스트레스 / 힘든 하루 / 3자 하소연 → 진심 어린 일상 위로
  // ---------------------------------------------------------
  const stressVentPatterns = [
    "회사",
    "야근",
    "깨졌",
    "힘들",
    "지쳤",
    "스트레스",
    "팀장",
    "상사",
    "짜증나는 일",
    "속상한 일",
    "피곤해",
    "피곤하",
    "죽겠",
    "멘붕",
    "우울",
  ];
  if (stressVentPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "오늘은 맛있는 거 먹고 푹 쉬셔야 할 것 같아요. 무슨 일 있었어요?",
        "에고, 지금은 기분 좀 어때요? 원하시면 제가 쭉 들어드릴게요.",
      ],
      askedQuestions
    );
    return {
      reply: `아이고, 오늘 진짜 고생 많으셨겠어요... 그런 날은 진짜 기운 빠지잖아요. ${q}`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🫶 힘든 하루를 솔직하게 나눠서 자연스러운 공감이 열렸어요!",
      nvcFix: msg,
      detectedNeed: "공감 · 위로",
      myRiskDelta: -4,
      connectionDelta: 12,
      rogersScores: { genuineness: 88, respect: 90, empathy: 92 },
      mode: "fallback-demo",
      nvcStep: currentStep === "관찰" ? "느낌" : currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 6) 칭찬 / 호감 표현
  // ---------------------------------------------------------
  const complimentPatterns = [
    "잘 어울린",
    "잘 어울려",
    "예쁘",
    "이쁘",
    "멋있",
    "멋지",
    "귀엽",
    "좋아보",
    "매력",
    "센스",
    "옷 잘",
    "머리 잘",
    "너랑 얘기",
    "좀 낫다",
  ];
  if (complimentPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        "그렇게 말씀해 주셔서 저까지 기분 좋아졌어요!",
        "헤헤 부끄럽네요~ 오늘 대화하니까 시간 진짜 빨리 가죠?",
      ],
      askedQuestions
    );
    return {
      reply: `어 진짜요? 고마워요! ${q}`,
      videoState: 6,
      isJackal: false,
      badPhrase: "",
      humorAlert: "✨ 부담 없는 따뜻한 칭찬으로 호감도가 자연스럽게 올랐어요!",
      nvcFix: msg,
      detectedNeed: "호감 · 인정",
      myRiskDelta: -4,
      connectionDelta: 12,
      rogersScores: { genuineness: 88, respect: 90, empathy: 86 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 7) 취향 / 거절 표현 ("공포영화는 별로야", "민초 싫어해요")
  // ---------------------------------------------------------
  const preferencePatterns = ["별로야", "별로예요", "별론데", "별로네요", "싫어", "안 좋아", "취향"];
  if (preferencePatterns.some((p) => msg.includes(p))) {
    const item = mem.dislike ?? "그 장르";
    const isHorror = /공포/.test(msg);
    const label = isHorror ? "공포영화" : item;
    return {
      reply: `아, ${label}는 별로시구나! 그럼 다른 걸로 고르면 되죠~ 평소엔 어떤 스타일 좋아하세요?`,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🌿 자기 취향을 솔직하고 부드럽게 표현했어요!",
      nvcFix: msg,
      detectedNeed: "솔직함 · 취향 존중",
      myRiskDelta: -2,
      connectionDelta: 8,
      rogersScores: { genuineness: 84, respect: 86, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 8) 건강한 경계 / 요청 / 욕구 / 감정 (기린 표현)
  // ---------------------------------------------------------
  if (isHealthyBoundary) {
    return {
      reply: `미리 솔직하게 말씀해 주셔서 고마워요! 서로 무리 안 하는 선에서 편하게 맞추는 게 제일 좋죠.`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🛡️ 내 시간과 경계를 따뜻하게 지킨 기린 표현이에요!",
      nvcFix: msg,
      detectedNeed: "자기존중 · 경계",
      myRiskDelta: -10,
      connectionDelta: 12,
      rogersScores: { genuineness: 90, respect: 92, empathy: 88 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory: finalSummary,
    };
  }

  const requestPatterns = [
    "해줬으면",
    "해 줬으면",
    "해줘",
    "해 줘",
    "부탁",
    "앞으로는",
    "미리 말해",
    "먼저 말해",
    "말해줄래",
    "연락해",
    "정하자",
    "다시 잡자",
  ];
  if (requestPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      ["그럼 다음부턴 딱 그렇게 해볼게요, 괜찮으세요?", "그 정도면 서로 마음이 훨씬 편할 것 같아요!"],
      askedQuestions
    );
    return {
      reply: `아, 그렇게 콕 집어서 말해 주시니까 훨씬 편하네요! 저도 그게 좋을 것 같아요. ${q}`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🎯 원하는 걸 구체적으로 요청해서 소통이 확 뚫렸어요!",
      nvcFix: msg,
      detectedNeed: `${normalizeNeedWord(scenario.targetNeeds[0] ?? "명료함")} · 협력`,
      myRiskDelta: -8,
      connectionDelta: 14,
      rogersScores: { genuineness: 90, respect: 92, empathy: 90 },
      mode: "fallback-demo",
      nvcStep: "부탁",
      summaryMemory: finalSummary,
    };
  }

  const needPatterns = ["뒷전", "바빴다고만", "존중", "중요", "가볍게", "무시", "신뢰", "믿음"];
  if (needPatterns.some((p) => msg.includes(p))) {
    const reply =
      mem.mentionsLateReply || scenario.id === "stage4-contact"
        ? `아... 제가 바쁘다고만 해서 뒷전 된 기분 드셨구나. 그런 뜻은 진짜 아니었는데, 신경 못 쓴 건 미안해요. 다음부턴 헷갈리지 않게 먼저 챙길게요.`
        : `그렇게 느끼셨구나... 솔직히 말씀해 주셔서 고마워요. 저도 서로 편하고 존중받는 사이였으면 해서 잘 맞춰가고 싶어요.`;
    return {
      reply,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: "💡 겉말 대신 진짜 속마음(존중·중요함)을 담백하게 전했어요!",
      nvcFix: msg,
      detectedNeed: "존중 · 중요하게 여겨짐",
      myRiskDelta: -8,
      connectionDelta: 15,
      rogersScores: { genuineness: 89, respect: 91, empathy: 92 },
      mode: "fallback-demo",
      nvcStep: nextNvcStep(currentStep),
      summaryMemory: finalSummary,
    };
  }

  const feelingPatterns = [
    "서운",
    "아쉽",
    "속상",
    "불안",
    "답답",
    "걱정",
    "고마",
    "기대",
    "편하",
    "안심",
    "기분 좋",
    "즐거",
  ];
  const matchedFeeling = feelingPatterns.find((p) => msg.includes(p));
  if (matchedFeeling) {
    const isPositiveFeeling = ["고마", "기대", "편하", "안심", "기분 좋", "즐거"].includes(
      matchedFeeling
    );
    const q = pickUniqueQuestion(
      isPositiveFeeling
        ? ["우리 다음에도 이렇게 편하게 얘기 나눠요!", "혹시 요즘 제일 기대되는 일 있으세요?"]
        : ["어느 부분이 제일 걸리셨어요? 편하게 다 말씀해 주세요."],
      askedQuestions
    );
    return {
      reply: isPositiveFeeling
        ? `어 진짜요? 다행이다! 저도 오늘 얘기하면서 되게 편하고 좋았어요. ${q}`
        : `에고, 그 일 때문에 ${matchedFeeling}하셨구나. 눈치 안 보고 솔직히 말해줘서 고마워요. ${q}`,
      videoState: 5,
      isJackal: false,
      badPhrase: "",
      humorAlert: isPositiveFeeling
        ? "🦒 따뜻한 호감과 감사 표현으로 연결감이 쑥 올라갔어요!"
        : "🦒 비난 없이 내 느낌을 솔직하게 꺼내 상대의 공감을 이끌었어요!",
      nvcFix: msg,
      detectedNeed: isPositiveFeeling
        ? "편안함 · 연결"
        : scenario.targetNeeds.slice(0, 2).join(" · "),
      myRiskDelta: -8,
      connectionDelta: 14,
      rogersScores: { genuineness: 88, respect: 90, empathy: 91 },
      mode: "fallback-demo",
      nvcStep: currentStep === "관찰" ? "느낌" : nextNvcStep(currentStep),
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 9) 일상 대화 토픽 (넷플릭스/영화/취미/날씨, 음식, 루틴, 인사)
  // ---------------------------------------------------------
  const extremeOffTopic = ["주식", "코인", "비트코인", "로또"].find((p) => msg.includes(p));
  if (extremeOffTopic) {
    return {
      reply: `ㅋㅋ 갑자기 ${extremeOffTopic} 얘기는 왜 나오세요! 저도 궁금하긴 한데, 아까 우리 하던 얘기도 마저 해봐요.`,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "😄 가벼운 농담으로 자연스럽게 대화 흐름을 유지했어요.",
      nvcFix: msg,
      detectedNeed: "유머 · 즐거움",
      myRiskDelta: 0,
      connectionDelta: 3,
      rogersScores: { genuineness: 78, respect: 82, empathy: 76 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  const mediaHobbyPatterns = [
    "넷플릭스",
    "영화",
    "드라마",
    "유튜브",
    "예능",
    "웹툰",
    "책",
    "음악",
    "노래",
    "운동",
    "헬스",
    "러닝",
    "전시",
    "여행",
    "날씨",
    "비 온",
    "눈 온",
    "축구",
    "야구",
  ];
  const matchedHobby = mediaHobbyPatterns.find((p) => msg.includes(p));
  if (matchedHobby) {
    const isMedia = /(넷플릭스|영화|드라마|유튜브|예능)/.test(matchedHobby);
    return {
      reply: isMedia
        ? `오, 저도 요즘 ${matchedHobby} 자주 봐요! 혹시 어떤 장르 좋아하세요? 스릴러나 코미디도 괜찮으세요?`
        : `오, ${matchedHobby} 좋죠! 저도 요즘 관심 많거든요. 보통 자주 하시는 편이에요?`,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🎬 공통 관심사 토픽으로 대화가 자연스럽게 이어졌어요!",
      nvcFix: msg,
      detectedNeed: "즐거움 · 공감대",
      myRiskDelta: -2,
      connectionDelta: 8,
      rogersScores: { genuineness: 84, respect: 86, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  const foodDailyPatterns = [
    "밥",
    "배고",
    "점심",
    "저녁",
    "커피",
    "술",
    "카페",
    "먹었",
    "먹을",
    "메뉴",
    "맛집",
    "배불",
    "디저트",
    "파스타",
    "초밥",
    "치킨",
    "피자",
    "삼겹살",
    "라멘",
    "마라탕",
  ];
  if (foodDailyPatterns.some((p) => msg.includes(p))) {
    const q = pickUniqueQuestion(
      [
        mem.food
          ? `오, ${mem.food} 좋죠! 저도 그거 엄청 좋아하거든요. 언제 같이 먹으러 갈까요?`
          : "저도 슬슬 배고픈데! 혹시 지금 땡기는 메뉴 있어요?",
        "맛있는 거 먹을 때가 제일 행복하죠! 평소엔 한식이랑 양식 중에 뭐 더 좋아하세요?",
      ],
      askedQuestions
    );
    return {
      reply: q,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "☕ 편안한 음식·일상 티키타카로 분위기가 풀렸어요!",
      nvcFix: msg,
      detectedNeed: "즐거움 · 편안함",
      myRiskDelta: -2,
      connectionDelta: 7,
      rogersScores: { genuineness: 82, respect: 85, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  const routinePatterns = [
    "심심",
    "퇴근",
    "출근",
    "집에",
    "집이",
    "주말",
    "오늘 뭐",
    "내일 뭐",
    "어제 뭐했",
    "주말에 뭐했",
    "쉬고",
    "일하고",
    "바빠",
  ];
  if (routinePatterns.some((p) => msg.includes(p))) {
    const isPastQuestion = /(어제\s*뭐했|주말에\s*뭐했)/.test(msg);
    const q = isPastQuestion
      ? "어제는 집에서 푹 쉬다가 잠깐 카페 다녀왔어요! 님은 어제 뭐 하셨어요?"
      : pickUniqueQuestion(
          [
            "저는 잠깐 숨 돌리면서 쉬고 있었어요~ 오늘 스케줄 다 끝나셨어요?",
            "요즘 진짜 정신없죠? 시간 나면 주말엔 보통 뭐 하면서 쉬세요?",
          ],
          askedQuestions
        );
    return {
      reply: q,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🌿 일상 리듬을 자연스럽게 주고받았어요.",
      nvcFix: msg,
      detectedNeed: "휴식 · 연결",
      myRiskDelta: -2,
      connectionDelta: 6,
      rogersScores: { genuineness: 82, respect: 84, empathy: 80 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  const greetingPatterns = ["안녕", "하이", "ㅎㅇ", "반가", "좋은 아침", "잘 잤", "뭐해", "뭐 해", "잘 지내"];
  if (msg.length <= 14 && greetingPatterns.some((p) => msg.includes(p))) {
    const isFirstTurn = history.length <= 1;
    const reply = isFirstTurn
      ? "어, 안녕하세요! 반가워요. 오늘 하루 잘 보내고 계세요?"
      : "어, 반가워요! 오늘 하루 어땠어요? 아까 얘기 마저 해도 좋아요.";
    return {
      reply,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "👋 편안한 일상 인사로 자연스럽게 시작했어요!",
      nvcFix: msg,
      detectedNeed: "연결 · 편안함",
      myRiskDelta: 0,
      connectionDelta: 3,
      rogersScores: { genuineness: 80, respect: 84, empathy: 78 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 10) 직전 질문에 대한 짧은 답변 & 짧은 맞장구
  // ---------------------------------------------------------
  const shortAgreePatterns = ["응", "어어", "좋아", "그래", "오케이", "ㅇㅋ", "맞아", "ㅋㅋ", "ㅎㅎ", "네네", "알겠"];
  if (msg.length <= 10 && shortAgreePatterns.some((p) => msg.includes(p))) {
    return {
      reply: `ㅋㅋ 좋네요! 그럼 우리 편한 시간에 만나서 맛있는 거 먹어요.`,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "👍 가볍게 호응했어요. 다음 턴에 구체적인 생각이나 취향을 한 줄 더해보면 좋아요.",
      nvcFix: msg,
      detectedNeed: "편안함 · 즐거움",
      myRiskDelta: 0,
      connectionDelta: 2,
      rogersScores: { genuineness: 78, respect: 82, empathy: 76 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  if (
    msg.length <= 10 &&
    (mem.lastPartnerAskedFood || mem.lastPartnerAskedMedia || mem.lastPartnerAskedSchedule)
  ) {
    const contextReply = mem.lastPartnerAskedFood
      ? `오, ${snippet} 완전 좋죠! 저도 딱 좋아하는 메뉴예요. 언제 같이 먹으러 갈까요?`
      : mem.lastPartnerAskedMedia
        ? `오, ${snippet} 취향이시구나! 저도 그 스타일 재밌게 보거든요.`
        : `아, ${snippet} 좋네요! 그럼 거기에 맞춰서 편하게 잡아볼까요?`;
    return {
      reply: contextReply,
      videoState: 2,
      isJackal: false,
      badPhrase: "",
      humorAlert: "💬 앞선 질문의 맥락에 맞춰 자연스럽게 답했어요.",
      nvcFix: msg,
      detectedNeed: "소통 · 공감대",
      myRiskDelta: 0,
      connectionDelta: 6,
      rogersScores: { genuineness: 82, respect: 84, empathy: 82 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 11) 모호한 입력 (인사·짧은 답변 이후에만 도달)
  // ---------------------------------------------------------
  const ambiguousPatterns = ["그냥 그래", "그저 그래", "글쎄", "모르겠", "아무거나", "몰라", "음..."];
  const isAmbiguous = ambiguousPatterns.some((p) => msg.includes(p));
  if (isAmbiguous) {
    return {
      reply: "응? 뭔가 애매한 느낌인데, 혹시 신경 쓰이는 거 있으세요? 편하게 말씀해 주세요.",
      videoState: 1,
      isJackal: false,
      badPhrase: "",
      humorAlert: "🔍 애매한 표현엔 추측 대신 가벼운 확인 질문으로 이어갔어요.",
      nvcFix: msg,
      detectedNeed: "명료함 · 이해",
      myRiskDelta: 0,
      connectionDelta: 1,
      rogersScores: { genuineness: 78, respect: 82, empathy: 78 },
      mode: "fallback-demo",
      nvcStep: currentStep,
      summaryMemory: finalSummary,
    };
  }

  // ---------------------------------------------------------
  // 12) 일반 일상 대화 폴백 (앵무새 반복 금지, 상담가 말투 금지, 일관 해요체)
  // ---------------------------------------------------------
  const casualReplies = [
    "오, 그런 생각 하셨구나! 저도 비슷하게 느낄 때 있어요. 요즘 주말엔 보통 뭐 하면서 보내세요?",
    "아 진짜요? ㅋㅋ 재밌네요. 혹시 요즘 관심 가는 취미나 보고 싶은 거 있으세요?",
    "그렇구나~ 편하게 말씀해 주셔서 고마워요. 오늘 남은 시간엔 뭐 하실 거예요?",
    "오, 의외인데 그런 면도 있으시네요! 다음에 만나면 그 얘기 더 자세히 들려주세요.",
  ];
  const chosenReply = casualReplies[history.length % casualReplies.length];

  return {
    reply: chosenReply,
    videoState: 2,
    isJackal: false,
    badPhrase: "",
    humorAlert:
      coachMode === "spicy"
        ? "🦒 무난한 일상 티키타카! 다음엔 내 느낌이나 취향을 한 스푼 더해 보세요."
        : coachMode === "bestie"
          ? "👍 자연스럽게 이어가고 있어요! 조금 더 구체적으로 얘기해 봐도 좋아요."
          : "🌿 편안하게 대화를 이어갔어요.",
    nvcFix: msg,
    detectedNeed: scenario.targetNeeds.slice(0, 2).join(" · "),
    myRiskDelta: 0,
    connectionDelta: 4,
    rogersScores: { genuineness: 78, respect: 82, empathy: 78 },
    mode: "fallback-demo",
    nvcStep: nextNvcStep(currentStep),
    summaryMemory: finalSummary,
  };
}
