import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");

const episodes = JSON.parse(
  fs.readFileSync(path.join(webDir, "src/data/episodes.json"), "utf8")
);
const scenarios = JSON.parse(
  fs.readFileSync(path.join(webDir, "src/data/scenarios.json"), "utf8")
);

const { analyzeNvcClientTurn } = await import(
  path.join(webDir, "src/lib/nvcClientEngine.ts")
);

const COUNSELOR_BANNED = [
  "마음이 선뜻",
  "정리되지 않으신",
  "단계에서",
  "있는 그대로 들어드리는",
  "욕구가 꼭 필요",
  "관찰한 사실",
  "얘기 들으니까",
  "라고 하신 걸 보니",
  "라고 말씀하신 부분을 잘 들었어요",
  "아까 우리 하던 얘기 마저 할까!",
  "미안!",
];

const TEST_SUITES = [
  {
    name: "1. 가벼운 인사 + 회사 위로 + 데이트 제안",
    scenario: episodes[0],
    turns: [
      {
        text: "안녕",
        expect: {
          noJackal: true,
          mustNotMatch: ["아까", ...COUNSELOR_BANNED],
          mustMatchAny: ["안녕하세요", "반가워요"],
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "오늘 회사에서 엄청 깨져서 힘들어",
        expect: {
          noJackal: true,
          positiveConn: true,
          mustMatchAny: ["고생", "힘들", "기운", "쉬"],
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "응 그래도 너랑 얘기하니까 좀 낫다",
        expect: {
          noJackal: true,
          positiveConn: true,
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "주말에 성수동에서 파스타 먹을래?",
        expect: {
          noJackal: true,
          positiveConn: true,
          mustMatchAny: ["성수동", "파스타", "주말"],
          nvcFixEqualsInput: true,
        },
      },
    ],
  },
  {
    name: "2. 되묻기 + 음식 + 멀티턴 기억",
    scenario: episodes[0],
    turns: [
      {
        text: "뭔말이야?",
        expect: {
          noJackal: true,
          mustNotMatch: ["뭔말이야 얘기", ...COUNSELOR_BANNED],
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "배고픈데 저녁 뭐 먹을까",
        expect: {
          noJackal: true,
          mustMatchAny: ["메뉴", "배고", "음식", "먹"],
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "초밥 어때? 금요일에 보자",
        expect: {
          noJackal: true,
          positiveConn: true,
          mustMatchAny: ["초밥", "금요일"],
          nvcFixEqualsInput: true,
        },
      },
      {
        text: "아까 말한 그 메뉴 기억하지?",
        expect: {
          noJackal: true,
          positiveConn: true,
          mustMatchAny: ["초밥", "금요일", "기억"],
          nvcFixEqualsInput: true,
        },
      },
    ],
  },
  {
    name: "3. 자칼 우선순위(음식/루틴/짧은동의 혼합) + 오탐 방지",
    scenario: scenarios[3],
    turns: [
      {
        text: "왜 이제 밥 먹었어? 누구랑?",
        expect: { isJackal: true, riskUp: true, mustNotMatch: ["답장", "못 본 건데", ...COUNSELOR_BANNED] },
      },
      {
        text: "주말에 언제든 다 맞출게",
        expect: { isJackal: true, riskUp: true, mustNotMatch: COUNSELOR_BANNED },
      },
      {
        text: "응 됐어",
        expect: { isJackal: true, riskUp: true, mustNotMatch: COUNSELOR_BANNED },
      },
      {
        text: "어제 뭐했어?",
        expect: { noJackal: true, mustMatchAny: ["어제는", "어제"], mustNotMatch: ["취조", ...COUNSELOR_BANNED] },
      },
      {
        text: "회사에서 짜증나는 일 있었어",
        expect: { noJackal: true, positiveConn: true, mustMatchAny: ["고생", "기운", "쉬"] },
      },
      {
        text: "공포영화는 별로네요",
        expect: { noJackal: true, mustMatchAny: ["공포영화", "별로"] },
      },
    ],
  },
  {
    name: "4. 자칼(취조) → 기린 재도전 → 상호성 회복",
    scenario: scenarios[3],
    turns: [
      {
        text: "왜 이제 답장해요? 관심 식었어요?",
        expect: { isJackal: true, riskUp: true, mustMatchAny: ["취조", "답답", "억울"] },
      },
      {
        text: "미안, 답장이 없어서 좀 불안했어. 바쁠 땐 짧게만 말해줄래?",
        expect: { noJackal: true, riskDown: true, positiveConn: true },
      },
    ],
  },
  {
    name: "5. 호구(과잉투자) → 경계 세우기 상호성",
    scenario: scenarios[1],
    turns: [
      {
        text: "아무 때나 다 맞춰드릴게요 제가 다 갈게요!",
        expect: { isJackal: true, riskUp: true, mustMatchAny: ["부담", "편한"] },
      },
      {
        text: "강남은 조금 멀어서 서로 편하게 중간인 성수 어때요?",
        expect: { noJackal: true, riskDown: true, positiveConn: true, mustMatchAny: ["성수", "서로", "중간", "센스"] },
      },
    ],
  },
  {
    name: "6. 일상 질문 (칭찬 / 넷플릭스 / 취향 / 짧은 답변 / 약속)",
    scenario: episodes[0],
    turns: [
      {
        text: "오늘 옷 되게 잘 어울린다",
        expect: { noJackal: true, positiveConn: true, mustMatchAny: ["고마워요", "기분"], nvcFixEqualsInput: true },
      },
      {
        text: "요즘 넷플릭스 재밌는 거 봐?",
        expect: { noJackal: true, mustNotMatch: ["주제 이탈", "왜 나오"], mustMatchAny: ["넷플릭스", "장르"], nvcFixEqualsInput: true },
      },
      {
        text: "난 공포영화는 별로야",
        expect: { noJackal: true, mustMatchAny: ["공포영화", "다른", "스타일"], nvcFixEqualsInput: true },
      },
      {
        text: "그럼 토요일에 카페에서 보자!",
        expect: { noJackal: true, positiveConn: true, mustMatchAny: ["토요일", "카페"], nvcFixEqualsInput: true },
      },
    ],
  },
  {
    name: "7. 직전 질문에 대한 짧은 단답 맥락 유지 & 델타 보정",
    scenario: episodes[0],
    turns: [
      {
        text: "배고파",
        expect: { noJackal: true, mustMatchAny: ["메뉴", "배고"] },
      },
      {
        text: "파스타",
        expect: { noJackal: true, mustMatchAny: ["파스타"], mustNotMatch: ["애매한"] },
      },
      {
        text: "ㅋㅋ",
        expect: { noJackal: true, maxConnDelta: 3 },
      },
    ],
  },
  {
    name: "8. Round 2 회귀 검증 (기억 덮어쓰기 방지 / 최신 장소 / 건강한 거절)",
    scenario: scenarios[1],
    turns: [
      {
        text: "금요일에 초밥 먹을래?",
        expect: { noJackal: true, mustMatchAny: ["금요일", "초밥"] },
      },
      {
        text: "오늘 회사에서 힘들어",
        expect: { noJackal: true, mustMatchAny: ["고생", "힘들", "기운", "쉬"] },
      },
      {
        text: "아까 말한 약속 기억하지?",
        expect: { noJackal: true, mustMatchAny: ["금요일", "초밥"], mustNotMatch: ["오늘에"] },
      },
      {
        text: "강남은 멀어서 합정역 어때요?",
        expect: { noJackal: true, mustMatchAny: ["합정역"], mustNotMatch: ["강남"] },
      },
      {
        text: "오늘은 좀 피곤해서 다음에 보자",
        expect: { noJackal: true, riskDown: true, mustNotMatch: ["오늘에"], mustMatchAny: ["쉬시", "컨디션", "다시 잡"] },
      },
    ],
  },
];

let totalTurns = 0;
let passedTurns = 0;
const failures = [];
const transcripts = [];

for (const suite of TEST_SUITES) {
  const history = [{ role: "model", text: suite.scenario.openingLine }];
  let currentStep = "관찰";
  const askedQuestions = [];
  const suiteLog = { name: suite.name, turns: [] };

  for (let i = 0; i < suite.turns.length; i += 1) {
    const t = suite.turns[i];
    totalTurns += 1;

    const res = analyzeNvcClientTurn(t.text, suite.scenario, "spicy", {
      history,
      currentStep,
      askedQuestions,
    });

    const qMatch = res.reply.match(/[^.!?]*\?/);
    if (qMatch) askedQuestions.push(qMatch[0].trim());
    currentStep = res.nvcStep || currentStep;
    history.push({ role: "user", text: t.text }, { role: "model", text: res.reply });

    const issues = [];
    for (const banned of COUNSELOR_BANNED) {
      if (res.reply.includes(banned)) issues.push(`상담가/앵무새/반말혼용 문구: "${banned}"`);
    }
    if (t.expect.mustNotMatch) {
      for (const bad of t.expect.mustNotMatch) {
        if (res.reply.includes(bad) || res.humorAlert.includes(bad)) {
          issues.push(`금지 패턴 포함: "${bad}"`);
        }
      }
    }
    if (t.expect.mustMatchAny) {
      const ok = t.expect.mustMatchAny.some((kw) => res.reply.includes(kw));
      if (!ok) {
        issues.push(`맥락 키워드 미반영 (기대: ${t.expect.mustMatchAny.join("/")}) -> "${res.reply}"`);
      }
    }
    const detectedJackal = Boolean(res.isJackal || (res.badPhrase && res.badPhrase.trim().length > 0));
    if (t.expect.isJackal && !detectedJackal) issues.push("자칼 패턴 미감지");
    if (t.expect.noJackal && detectedJackal) issues.push(`정상 발화 자칼 오탐: "${res.badPhrase}"`);
    if (t.expect.riskUp && res.myRiskDelta <= 0) issues.push(`리스크 상승 기대했으나 ${res.myRiskDelta}`);
    if (t.expect.riskDown && res.myRiskDelta >= 0) issues.push(`리스크 감소 기대했으나 ${res.myRiskDelta}`);
    if (t.expect.positiveConn && res.connectionDelta <= 0) issues.push(`연결감 상승 기대했으나 ${res.connectionDelta}`);
    if (typeof t.expect.maxConnDelta === "number" && res.connectionDelta > t.expect.maxConnDelta) {
      issues.push(`저노력 발화 델타 과다: connectionDelta=${res.connectionDelta} > ${t.expect.maxConnDelta}`);
    }
    if (t.expect.nvcFixEqualsInput && res.nvcFix !== t.text) {
      issues.push(`일상 발화에 불필요한 교정문 제시: "${res.nvcFix}"`);
    }

    if (issues.length === 0) {
      passedTurns += 1;
    } else {
      failures.push({ suite: suite.name, turn: i + 1, user: t.text, reply: res.reply, nvcFix: res.nvcFix, issues });
    }

    suiteLog.turns.push({
      turn: i + 1,
      user: t.text,
      reply: res.reply,
      videoState: res.videoState,
      isJackal: detectedJackal,
      detectedNeed: res.detectedNeed,
      nvcFix: res.nvcFix,
      riskDelta: res.myRiskDelta,
      connDelta: res.connectionDelta,
      issues,
    });
  }
  transcripts.push(suiteLog);
}

const passRate = Math.round((passedTurns / totalTurns) * 100);
console.log(JSON.stringify({ totalTurns, passedTurns, passRate, failureCount: failures.length, failures, transcripts }, null, 2));
