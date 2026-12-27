import { NextRequest, NextResponse } from "next/server";
import scenariosData from "@/data/scenarios.json";
import { generateNvcTurn } from "@/lib/gemini";
import type { ChatTurn, CoachMode, Scenario } from "@/lib/types";

const SCENARIOS = scenariosData as Scenario[];
const VALID_COACH_MODES = new Set<CoachMode>(["spicy", "bestie", "rogers"]);

// TODO(security): Replace with Redis/Upstash distributed rate limiting before multi-instance production deployment.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const requestLog = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = (requestLog.get(clientKey) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestLog.set(clientKey, timestamps);
    return true;
  }
  timestamps.push(now);
  requestLog.set(clientKey, timestamps);
  return false;
}

export async function POST(request: NextRequest) {
  // TODO(security): Add user authentication (e.g., Supabase Auth / OAuth) when deploying publicly.
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local-client";

  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "올바른 JSON 요청 본문이 필요합니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      { error: "요청 형식이 올바르지 않습니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const record = body as Record<string, unknown>;
  const message = typeof record.message === "string" ? record.message.trim() : "";
  const scenarioId = typeof record.scenarioId === "string" ? record.scenarioId : "";
  const coachMode =
    typeof record.coachMode === "string" && VALID_COACH_MODES.has(record.coachMode as CoachMode)
      ? (record.coachMode as CoachMode)
      : "spicy";

  if (!message || message.length > 600) {
    return NextResponse.json(
      { error: "메시지는 1자 이상 600자 이하로 입력해 주세요." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const scenario = SCENARIOS.find((s) => s.id === scenarioId) ?? SCENARIOS[0];

  const rawHistory = Array.isArray(record.history) ? record.history : [];
  const sanitizedHistory: ChatTurn[] = rawHistory
    .slice(-16)
    .filter(
      (item): item is ChatTurn =>
        Boolean(item) &&
        typeof item === "object" &&
        ((item as ChatTurn).role === "user" || (item as ChatTurn).role === "model") &&
        typeof (item as ChatTurn).text === "string"
    )
    .map((item) => ({
      role: item.role,
      text: item.text.slice(0, 600),
    }));

  const result = await generateNvcTurn({
    scenario,
    coachMode,
    history: sanitizedHistory,
    message,
  });

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
