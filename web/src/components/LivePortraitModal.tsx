"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Sparkles, Upload, Video, Wand2, X } from "lucide-react";
import { VIDEO_MAP } from "@/lib/videoMap";
import type { VideoState } from "@/lib/types";

interface LivePortraitModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVideoState: VideoState;
  generatedVideos: Partial<Record<VideoState, string>>;
  onVideoGenerated: (state: VideoState, blobUrl: string, spaceUsed: string) => void;
}

const EMOTION_STATES: VideoState[] = [1, 2, 3, 4, 5, 6];

const EMOTION_GUIDE: Record<VideoState, string> = {
  1: "편안하게 눈 깜빡이며 고개 살짝 끄덕이기",
  2: "입꼬리만 살짝 올라가는 자연스러운 미소",
  3: "시선 살짝 피하며 조심스러운 표정",
  4: "눈썹만 살짝 올리며 의아한 표정",
  5: "부드럽게 고개 기울이며 따뜻하게 공감하기",
  6: "수줍고 따뜻한 설레는 미소",
};

export function LivePortraitModal({
  isOpen,
  onClose,
  currentVideoState,
  generatedVideos,
  onVideoGenerated,
}: LivePortraitModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [targetState, setTargetState] = useState<VideoState>(currentVideoState);
  const [consent, setConsent] = useState(false);

  const [motionSource, setMotionSource] = useState<"safe-blink" | "webcam-3s">("safe-blink");
  const [isRecordingDriving, setIsRecordingDriving] = useState(false);
  const [recordCountdown, setRecordCountdown] = useState<number>(0);
  const [recordedDrivingBlob, setRecordedDrivingBlob] = useState<Blob | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setTargetState(currentVideoState);
  }, [currentVideoState]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      recorderStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  function handleFilePick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setErrorMessage("JPG, PNG, WebP 이미지 파일만 업로드할 수 있습니다.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage("이미지 크기는 5MB 이하만 업로드할 수 있습니다.");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMessage(null);
    setStatusMessage(null);
  }

  async function handleRecord3sExpression() {
    if (isRecordingDriving || isGenerating) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErrorMessage("이 브라우저에서는 웹캠 표정 녹화를 지원하지 않습니다. 기본 자연 깜빡임 모드를 사용해 주세요.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 512 }, height: { ideal: 512 } },
        audio: false,
      });
      recorderStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
        ? "video/webm;codecs=vp8"
        : MediaRecorder.isTypeSupported("video/mp4")
          ? "video/mp4"
          : "video/webm";

      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
        setRecordedDrivingBlob(blob);
        setIsRecordingDriving(false);
        setRecordCountdown(0);
        setStatusMessage(
          `✅ 2.5초 자연 표정 녹화 완료! 이제 [표정 영상 생성]을 누르면 방금 지은 표정이 사진에 그대로 입혀집니다.`
        );
      };

      setIsRecordingDriving(true);
      setRecordCountdown(3);
      recorder.start();

      setTimeout(() => setRecordCountdown(2), 850);
      setTimeout(() => setRecordCountdown(1), 1700);
      setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, 2500);
    } catch {
      setIsRecordingDriving(false);
      setRecordCountdown(0);
      setErrorMessage("웹캠 접근 권한이 필요합니다. 기본 '자연 눈깜빡임' 모드로 바로 생성할 수도 있어요.");
    }
  }

  async function handleGenerate() {
    if (isGenerating || isRecordingDriving) return;
    if (!selectedFile) {
      setErrorMessage("먼저 정면 인물 사진 1장을 선택해 주세요.");
      return;
    }
    if (!consent) {
      setErrorMessage("아래 '본인 사진 또는 허가된 AI 인물 사진 확인' 체크박스를 먼저 체크해 주세요.");
      return;
    }
    if (motionSource === "webcam-3s" && !recordedDrivingBlob) {
      setErrorMessage("먼저 [2.5초 녹화] 버튼을 눌러 자연스러운 표정을 녹화해 주세요.");
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setStatusMessage(
      `ZeroGPU(A10G)에서 왜곡 없는 자연 일상 속도로 #${targetState} ${VIDEO_MAP[targetState].label} 영상을 렌더링 중... (약 15~30초)`
    );

    try {
      const form = new FormData();
      form.append("image", selectedFile);
      form.append("emotionState", String(targetState));
      form.append("consent", "true");

      if (motionSource === "webcam-3s" && recordedDrivingBlob) {
        const ext = recordedDrivingBlob.type.includes("mp4") ? "mp4" : "webm";
        form.append("drivingVideo", recordedDrivingBlob, `natural_driving.${ext}`);
      }

      const res = await fetch("/api/liveportrait", {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errData.error || "LivePortrait 영상 생성에 실패했습니다. 잠시 후 다시 시도해 주세요."
        );
      }

      const spaceUsed = res.headers.get("X-LivePortrait-Space") || "LivePortrait Space";
      const videoBlob = await res.blob();
      const blobUrl = URL.createObjectURL(videoBlob);

      onVideoGenerated(targetState, blobUrl, spaceUsed);
      setStatusMessage(
        `✅ 완료! (${spaceUsed}) 부드러운 일상 속도의 자연 표정 루프가 적용되었습니다.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "LivePortrait 연결 중 오류가 발생했습니다."
      );
      setStatusMessage(null);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#12111d] p-5 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          disabled={isGenerating || isRecordingDriving}
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          aria-label="LivePortrait 창 닫기"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="space-y-1 pr-8">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            자연 표정 LivePortrait 엔진 (과장 표정 제거됨)
          </p>
          <h2 className="text-lg font-bold text-white">
            사진 1장으로 자연스러운 일상 표정 만들기
          </h2>
          <p className="text-xs text-zinc-400">
            얼굴만 꽉 찬 사진보다 <strong className="text-zinc-200">어깨까지 나오는 정면 사진</strong>을 올리면 가장 자연스럽습니다. 생성 후 일상 속도 핑퐁 루프로 자동 보정됩니다.
          </p>
        </div>

        <div className="mt-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFilePick}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isGenerating}
            className="flex w-full items-center gap-4 rounded-2xl border border-dashed border-white/20 bg-white/[0.03] p-3 text-left transition hover:border-violet-400/50 hover:bg-violet-500/10 disabled:opacity-50"
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="업로드된 인물 사진 미리보기"
                className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                <Upload className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-zinc-100">
                {selectedFile ? selectedFile.name : "정면 인물 사진 1장 선택 (JPG/PNG/WebP)"}
              </p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                최대 5MB · 상반신(어깨 포함) 구도 추천
              </p>
            </div>
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-zinc-300">표정 움직임 방식 선택</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={isGenerating || isRecordingDriving}
              onClick={() => setMotionSource("safe-blink")}
              className={`rounded-xl border p-2.5 text-left transition ${
                motionSource === "safe-blink"
                  ? "border-emerald-400/60 bg-emerald-500/15 text-white"
                  : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              <p className="text-xs font-bold">😌 기본 자연 눈깜빡임 (안전)</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                과장된 눈·입 왜곡 없이 편안하게 눈만 깜빡이며 호흡
              </p>
            </button>

            <button
              type="button"
              disabled={isGenerating || isRecordingDriving}
              onClick={() => setMotionSource("webcam-3s")}
              className={`rounded-xl border p-2.5 text-left transition ${
                motionSource === "webcam-3s"
                  ? "border-violet-400/70 bg-violet-500/20 text-white"
                  : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
              }`}
            >
              <p className="text-xs font-bold">🎥 내 표정 2.5초 녹화 (최고 자연스러움)</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                내가 지은 자연스러운 미소·끄덕임을 그대로 사진에 전이
              </p>
            </button>
          </div>

          {motionSource === "webcam-3s" && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-violet-400/30 bg-violet-950/35 px-3 py-2.5">
              <div className="text-[11px] text-violet-100">
                <p className="font-semibold">
                  추천 연기: {EMOTION_GUIDE[targetState]}
                </p>
                <p className="text-violet-300/80">
                  {recordedDrivingBlob
                    ? "녹화 완료됨 (다시 녹화 가능)"
                    : "버튼을 누르고 2.5초간 자연스럽게 표정을 지어주세요."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRecord3sExpression()}
                disabled={isRecordingDriving || isGenerating}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-60"
              >
                <Video className="h-3.5 w-3.5" />
                {isRecordingDriving ? `녹화 중 ${recordCountdown}...` : "2.5초 녹화"}
              </button>
            </div>
          )}
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-zinc-300">
            저장할 감정 슬롯 선택
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {EMOTION_STATES.map((state) => {
              const meta = VIDEO_MAP[state];
              const isSelected = targetState === state;
              const isReady = Boolean(generatedVideos[state]);
              return (
                <button
                  key={state}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setTargetState(state)}
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    isSelected
                      ? "border-violet-400 bg-violet-600/25 text-white"
                      : "border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  <span className="truncate">
                    #{state} {meta.label}
                  </span>
                  {isReady && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                </button>
              );
            })}
          </div>
        </div>

        <label
          className={`mt-4 flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-xs transition ${
            selectedFile && !consent
              ? "border-amber-400/70 bg-amber-500/10 text-amber-100 ring-1 ring-amber-400/40"
              : "border-white/10 bg-black/30 text-zinc-300"
          }`}
        >
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (e.target.checked) setErrorMessage(null);
            }}
            disabled={isGenerating}
            className="mt-0.5 h-4 w-4 rounded border-white/20 accent-violet-500"
          />
          <span>
            본인 사진 또는 초상권·저작권 문제가 없는 AI 생성 인물 사진임을 확인합니다.
            {selectedFile && !consent && (
              <strong className="ml-1.5 text-amber-300">← 여기를 체크하면 생성 버튼이 활성화됩니다</strong>
            )}
          </span>
        </label>

        {statusMessage && (
          <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {errorMessage}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-400">
            {!selectedFile
              ? "1단계: 위에서 사진을 선택해 주세요."
              : !consent
                ? "2단계: 위 확인 체크박스를 누르면 바로 생성됩니다."
                : "준비 완료! 버튼을 누르면 15~30초 후 적용됩니다."}
          </span>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={isGenerating || isRecordingDriving}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-violet-600/30 transition hover:brightness-110 disabled:opacity-40 ${
              !selectedFile || !consent ? "opacity-75" : ""
            }`}
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                자연 표정 렌더링 중...
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4" />
                표정 영상 생성
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
