import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { Client, handle_file } from "@gradio/client";

export const runtime = "nodejs";
export const maxDuration = 120;

const execFileAsync = promisify(execFile);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DRIVING_VIDEO_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);

const FFMPEG_CANDIDATES = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"];

async function findFfmpegBinary(): Promise<string | null> {
  for (const bin of FFMPEG_CANDIDATES) {
    try {
      await fs.access(bin);
      return bin;
    } catch {
      // try next
    }
  }
  return null;
}

// TODO(security): Replace with distributed rate limiting (e.g., Upstash Redis) in multi-instance production.
const RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX_REQUESTS = 12;
const rateLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateLog.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateLog.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateLog.set(ip, timestamps);
  return false;
}

function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  return false;
}

function hasValidVideoMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return true;
  }
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return true;
  }
  return false;
}

const CALM_NATURAL_DRIVING_URL =
  "https://huggingface.co/spaces/innoai/LivePortrait/resolve/main/assets/examples/driving/d2.mp4";

const SPACE_CANDIDATES = ["innoai/LivePortrait", "Han-123/LivePortrait"];

function extractVideoUrl(resultData: unknown): string | null {
  if (!Array.isArray(resultData) || resultData.length === 0) return null;
  const first = resultData[0];
  if (typeof first === "string" && first.startsWith("https://")) return first;
  if (first && typeof first === "object") {
    const obj = first as Record<string, unknown>;
    if (typeof obj.url === "string" && obj.url.startsWith("https://")) return obj.url;
    if (obj.video && typeof obj.video === "object") {
      const nested = obj.video as Record<string, unknown>;
      if (typeof nested.url === "string" && nested.url.startsWith("https://")) {
        return nested.url;
      }
    }
  }
  return null;
}

async function smoothEverydayLoop(rawVideoBytes: Buffer, slowFactor = 1.35): Promise<Buffer> {
  const ffmpegBin = await findFfmpegBinary();
  if (!ffmpegBin) return rawVideoBytes;

  const id = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `lp_in_${id}.mp4`);
  const outPath = path.join(os.tmpdir(), `lp_out_${id}.mp4`);

  try {
    await fs.writeFile(inPath, rawVideoBytes);
    const clampedSlow = Math.max(1.0, Math.min(1.8, slowFactor)).toFixed(2);
    const filter = `[0:v]trim=0:3.2,setpts=${clampedSlow}*(PTS-STARTPTS),split[fwd][revsrc];[revsrc]reverse[rev];[fwd][rev]concat=n=2:v=1:a=0,fps=24[v]`;

    await execFileAsync(
      ffmpegBin,
      [
        "-y",
        "-i",
        inPath,
        "-filter_complex",
        filter,
        "-map",
        "[v]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        outPath,
      ],
      { timeout: 25_000 }
    );

    return await fs.readFile(outPath);
  } catch {
    return rawVideoBytes;
  } finally {
    await fs.rm(inPath, { force: true }).catch(() => {});
    await fs.rm(outPath, { force: true }).catch(() => {});
  }
}

export async function POST(request: NextRequest) {
  // TODO(security): Require user authentication before public production deployment.
  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local-client";

  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      { error: "표정 영상 생성 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      { status: 429, headers: { "Cache-Control": "no-store" } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "multipart/form-data 형식으로 이미지를 업로드해 주세요." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (formData.get("consent") !== "true") {
    return NextResponse.json(
      { error: "본인 사진 또는 사용 허가된 가상 인물 사진 확인 체크가 필요합니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawState = Number(formData.get("emotionState") ?? 2);
  const emotionState =
    Number.isInteger(rawState) && rawState >= 1 && rawState <= 6 ? rawState : 2;

  const file = formData.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "이미지 파일이 필요합니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return NextResponse.json(
      { error: "JPG, PNG, WebP 이미지 파일만 지원합니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "이미지 크기는 5MB 이하만 업로드할 수 있습니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const imageBuffer = Buffer.from(await file.arrayBuffer());
  if (!hasValidImageMagicBytes(imageBuffer)) {
    return NextResponse.json(
      { error: "올바른 이미지 파일 형식이 아닙니다." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let customDrivingBlob: Blob | null = null;
  const rawDriving = formData.get("drivingVideo");
  if (rawDriving instanceof File && rawDriving.size > 0) {
    const baseMime = rawDriving.type.split(";")[0].trim();
    if (!ALLOWED_VIDEO_MIMES.has(baseMime) || rawDriving.size > MAX_DRIVING_VIDEO_BYTES) {
      return NextResponse.json(
        { error: "직접 녹화한 표정 영상은 10MB 이하의 MP4/WebM 형식만 지원합니다." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const drivingBuf = Buffer.from(await rawDriving.arrayBuffer());
    if (!hasValidVideoMagicBytes(drivingBuf)) {
      return NextResponse.json(
        { error: "올바른 비디오 형식이 아닙니다." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    customDrivingBlob = new Blob([drivingBuf], { type: baseMime });
  }

  const hfToken = process.env.HF_TOKEN?.trim() as `hf_${string}` | undefined;
  const customSpaceId = process.env.HF_LIVEPORTRAIT_SPACE?.trim();
  const spaces = customSpaceId
    ? [customSpaceId, ...SPACE_CANDIDATES.filter((s) => s !== customSpaceId)]
    : SPACE_CANDIDATES;

  let lastReason = "Hugging Face ZeroGPU 서버가 혼잡합니다.";

  for (const spaceId of spaces) {
    try {
      const client = await Client.connect(
        spaceId,
        hfToken ? { hf_token: hfToken } : undefined
      );

      const imageBlob = new Blob([imageBuffer], { type: file.type });
      const drivingInput = customDrivingBlob
        ? { video: handle_file(customDrivingBlob) }
        : { video: handle_file(CALM_NATURAL_DRIVING_URL) };

      const prediction = await client.predict("/gpu_wrapped_execute_video", [
        handle_file(imageBlob),
        drivingInput,
        true,
        true,
        true,
      ]);

      const outputVideoUrl = extractVideoUrl(prediction.data);
      if (!outputVideoUrl) {
        lastReason = "Space에서 영상 URL을 반환하지 않았습니다.";
        continue;
      }

      const videoRes = await fetch(outputVideoUrl, {
        headers: hfToken ? { Authorization: `Bearer ${hfToken}` } : undefined,
      });

      if (!videoRes.ok) {
        lastReason = "생성된 영상을 내려받는 중 오류가 발생했습니다.";
        continue;
      }

      const rawBytes = Buffer.from(await videoRes.arrayBuffer());
      const smoothedBytes = await smoothEverydayLoop(
        rawBytes,
        customDrivingBlob ? 1.15 : 1.45
      );

      return new NextResponse(new Uint8Array(smoothedBytes), {
        status: 200,
        headers: {
          "Content-Type": "video/mp4",
          "Content-Disposition": `inline; filename="liveportrait_natural_${emotionState}.mp4"`,
          "X-Content-Type-Options": "nosniff",
          "X-LivePortrait-Space": spaceId,
          "Cache-Control": "no-store",
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (/zerogpu|quota|exceeded/i.test(msg)) {
        lastReason =
          "Hugging Face 무료 ZeroGPU 일일/동시 쿼터가 일시적으로 초과되었습니다. web/.env.local에 무료 HF_TOKEN을 넣거나 잠시 후 다시 시도해 주세요.";
      } else {
        lastReason = "Hugging Face LivePortrait Space 연결이 지연되었습니다.";
      }
    }
  }

  return NextResponse.json(
    { error: lastReason },
    { status: 503, headers: { "Cache-Control": "no-store" } }
  );
}
