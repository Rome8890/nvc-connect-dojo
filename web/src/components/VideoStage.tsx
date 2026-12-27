"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Film,
  ImagePlus,
  Radio,
  Sparkles,
  UserRound,
  Volume2,
  VolumeX,
  Wand2,
} from "lucide-react";
import { POSTER_IMAGE, VIDEO_MAP } from "@/lib/videoMap";
import type { Scenario, VideoState } from "@/lib/types";
import { LivePortraitModal } from "./LivePortraitModal";
import { PartnerAvatar } from "./PartnerAvatar";

type PartnerVisualMode = "live-character" | "liveportrait" | "custom-media" | "broll";

interface VideoStageProps {
  scenario: Scenario;
  videoState: VideoState;
  partnerReply: string;
  lastUserMessage: string;
  isLoading: boolean;
  overlayVisible: boolean;
  isListening: boolean;
  interimTranscript: string;
  isSpeaking: boolean;
  ttsMuted: boolean;
  onToggleTtsMute: () => void;
  riskDanger: boolean;
  children?: React.ReactNode;
}

export function VideoStage({
  scenario,
  videoState,
  partnerReply,
  lastUserMessage,
  isLoading,
  overlayVisible,
  isListening,
  interimTranscript,
  isSpeaking,
  ttsMuted,
  onToggleTtsMute,
  riskDanger,
  children,
}: VideoStageProps) {
  const webcamRef = useRef<HTMLVideoElement | null>(null);
  const livePortraitVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [visualMode, setVisualMode] = useState<PartnerVisualMode>("live-character");
  const [playbackSpeed, setPlaybackSpeed] = useState<0.6 | 0.75 | 1.0>(0.75);
  const [fitMode, setFitMode] = useState<"contain" | "cover">("contain");
  const [customMediaUrl, setCustomMediaUrl] = useState<string | null>(null);
  const [customMediaType, setCustomMediaType] = useState<"video" | "image" | null>(null);
  const [showLivePortraitModal, setShowLivePortraitModal] = useState(false);
  const [generatedVideos, setGeneratedVideos] = useState<Partial<Record<VideoState, string>>>({});
  const generatedVideosRef = useRef<Partial<Record<VideoState, string>>>({});

  useEffect(() => {
    generatedVideosRef.current = generatedVideos;
  }, [generatedVideos]);

  useEffect(() => {
    return () => {
      Object.values(generatedVideosRef.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const [activeLayer, setActiveLayer] = useState<0 | 1>(0);
  const [layerSources, setLayerSources] = useState<[VideoState, VideoState]>([
    videoState,
    videoState,
  ]);

  useEffect(() => {
    const currentVisibleState = layerSources[activeLayer];
    if (currentVisibleState === videoState) return;

    const nextLayer: 0 | 1 = activeLayer === 0 ? 1 : 0;
    setLayerSources((prev) =>
      nextLayer === 0 ? [videoState, prev[1]] : [prev[0], videoState]
    );
    setActiveLayer(nextLayer);
  }, [videoState, activeLayer, layerSources]);

  useEffect(() => {
    let cancelled = false;

    async function startWebcam() {
      if (!cameraEnabled) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
        return;
      }

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("이 브라우저에서는 웹캠 미러링을 지원하지 않습니다.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        setCameraError(null);
        if (webcamRef.current) {
          webcamRef.current.srcObject = stream;
        }
      } catch {
        if (!cancelled) {
          setCameraError("웹캠 권한이 꺼져 있어 프로필 아바타 모드로 표시 중입니다.");
        }
      }
    }

    startWebcam();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [cameraEnabled]);

  useEffect(() => {
    return () => {
      if (customMediaUrl) {
        URL.revokeObjectURL(customMediaUrl);
      }
    };
  }, [customMediaUrl]);

  function handleCustomFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const isVideo = file.type.startsWith("video/");
    const isImage = file.type.startsWith("image/");
    if (!isVideo && !isImage) return;

    if (customMediaUrl) {
      URL.revokeObjectURL(customMediaUrl);
    }

    const nextUrl = URL.createObjectURL(file);
    setCustomMediaUrl(nextUrl);
    setCustomMediaType(isVideo ? "video" : "image");
    setVisualMode("custom-media");
  }

  const currentVideoMeta = VIDEO_MAP[videoState];

  const activeLivePortraitUrl =
    generatedVideos[videoState] ?? Object.values(generatedVideos).find(Boolean) ?? null;

  useEffect(() => {
    if (livePortraitVideoRef.current) {
      livePortraitVideoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, activeLivePortraitUrl, visualMode]);

  const emotionMoodFilter: Record<VideoState, string> = {
    1: "brightness(1.0) saturate(1.0)",
    2: "brightness(1.04) saturate(1.08) sepia(0.06)",
    3: "brightness(0.95) saturate(0.88) hue-rotate(-4deg)",
    4: "brightness(0.97) contrast(1.05) saturate(0.92)",
    5: "brightness(1.03) saturate(1.06) sepia(0.08)",
    6: "brightness(1.06) saturate(1.12) sepia(0.08)",
  };

  return (
    <div
      className={`relative h-[58vh] min-h-[430px] max-h-[620px] w-full overflow-hidden rounded-3xl border border-white/10 bg-zinc-950 shadow-2xl transition-all duration-300 ${
        riskDanger ? "risk-danger-frame border-rose-500/70" : ""
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,image/png,image/jpeg,image/webp"
        onChange={handleCustomFileChange}
        className="hidden"
      />

      <div className="grid h-full w-full grid-cols-1 grid-rows-2 md:grid-cols-2 md:grid-rows-1">
        <div className="relative h-full min-h-0 w-full overflow-hidden border-b border-white/10 bg-gradient-to-br from-zinc-900 via-zinc-950 to-slate-950 md:border-b-0 md:border-r">
          {cameraEnabled && !cameraError ? (
            <video
              ref={webcamRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full -scale-x-100 object-cover object-center"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-violet-400/30 bg-violet-500/15 shadow-lg shadow-violet-950/50">
                <UserRound className="h-12 w-12 text-violet-200" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-zinc-100">내 화상 화면 (나)</p>
                <p className="max-w-xs text-xs text-zinc-400">
                  {cameraError ?? "카메라가 꺼져 있습니다. 상단 버튼으로 다시 켤 수 있어요."}
                </p>
              </div>
            </div>
          )}

          <div className="absolute left-3.5 top-3.5 z-10 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3 py-1 text-xs font-medium text-zinc-100 backdrop-blur-md">
              <span
                className={`h-2 w-2 rounded-full ${
                  isListening ? "animate-ping bg-rose-400" : "bg-emerald-400"
                }`}
              />
              나 · {isListening ? "말하는 중" : "LIVE"}
            </span>
            <button
              type="button"
              onClick={() => setCameraEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-xs text-zinc-200 backdrop-blur-md transition hover:bg-black/80"
              aria-label={cameraEnabled ? "웹캠 끄기" : "웹캠 켜기"}
            >
              {cameraEnabled ? (
                <Camera className="h-3.5 w-3.5" />
              ) : (
                <CameraOff className="h-3.5 w-3.5 text-rose-300" />
              )}
              <span className="hidden sm:inline">{cameraEnabled ? "캠 ON" : "캠 OFF"}</span>
            </button>
          </div>

          {isListening && interimTranscript ? (
            <div className="absolute left-3.5 right-3.5 top-14 z-10 rounded-2xl border border-violet-400/35 bg-black/75 px-3.5 py-2 text-xs text-violet-100 backdrop-blur-md">
              <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-violet-300">
                <Radio className="h-3 w-3 animate-pulse" />
                인식 중:
              </span>
              {interimTranscript}
            </div>
          ) : lastUserMessage ? (
            <div className="absolute left-3.5 right-3.5 top-14 z-10 max-w-[92%] rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2 text-xs text-zinc-100 backdrop-blur-md">
              <span className="mr-1.5 text-[10px] font-bold text-emerald-300">내 발화</span>
              <span className="break-words">{lastUserMessage}</span>
            </div>
          ) : null}
        </div>

        <div className="relative h-full min-h-0 w-full overflow-hidden bg-zinc-950">
          {visualMode === "live-character" && (
            <PartnerAvatar
              videoState={videoState}
              isSpeaking={isSpeaking}
              partnerName={scenario.partnerName}
            />
          )}

          {visualMode === "liveportrait" && activeLivePortraitUrl && (
            <div className="relative h-full w-full overflow-hidden bg-zinc-950">
              {fitMode === "contain" && (
                <video
                  key={`bg-${activeLivePortraitUrl}`}
                  src={activeLivePortraitUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
                />
              )}
              <video
                ref={livePortraitVideoRef}
                key={activeLivePortraitUrl}
                src={activeLivePortraitUrl}
                autoPlay
                loop
                muted
                playsInline
                onLoadedData={(e) => {
                  e.currentTarget.playbackRate = playbackSpeed;
                }}
                style={{ filter: emotionMoodFilter[videoState] }}
                className={`relative z-[1] h-full w-full transition-all duration-700 ${
                  fitMode === "contain"
                    ? "object-contain object-center"
                    : "object-cover object-center"
                }`}
              />
            </div>
          )}

          {visualMode === "custom-media" && customMediaUrl && customMediaType === "video" && (
            <video
              src={customMediaUrl}
              autoPlay
              loop
              muted
              playsInline
              className="h-full w-full object-cover object-center"
            />
          )}

          {visualMode === "custom-media" && customMediaUrl && customMediaType === "image" && (
            <img
              src={customMediaUrl}
              alt={`${scenario.partnerName} 실사 인물`}
              className="photo-alive h-full w-full object-cover object-center"
            />
          )}

          {visualMode === "broll" &&
            [0, 1].map((layerIndex) => {
              const stateForLayer = layerSources[layerIndex as 0 | 1];
              const asset = VIDEO_MAP[stateForLayer];
              const isVisible = activeLayer === layerIndex;

              return (
                <video
                  key={`${layerIndex}-${asset.src}`}
                  src={asset.src}
                  poster={POSTER_IMAGE}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ease-out ${
                    isVisible ? "opacity-100" : "opacity-0"
                  }`}
                />
              );
            })}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/35" />

          <div className="absolute left-3.5 right-3.5 top-3.5 z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                {scenario.partnerName}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${currentVideoMeta.badgeColor}`}
              >
                #{videoState} {currentVideoMeta.label}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {visualMode === "liveportrait" && activeLivePortraitUrl && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPlaybackSpeed((prev) =>
                        prev === 0.75 ? 0.6 : prev === 0.6 ? 1.0 : 0.75
                      )
                    }
                    className="rounded-full border border-emerald-400/35 bg-black/65 px-2 py-1 text-[11px] font-semibold text-emerald-200 backdrop-blur-md transition hover:bg-black/85"
                    title="표정 움직임 속도 조절 (0.6x 차분 / 0.75x 일상 / 1.0x 보통)"
                  >
                    {playbackSpeed}x
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFitMode((prev) => (prev === "contain" ? "cover" : "contain"))
                    }
                    className="rounded-full border border-white/15 bg-black/65 px-2 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition hover:bg-black/85"
                    title="화면 구도 전환 (자연비율 / 꽉채우기)"
                  >
                    {fitMode === "contain" ? "자연구도" : "꽉채움"}
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowLivePortraitModal(true)}
                className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/40 bg-fuchsia-600/30 px-2.5 py-1 text-[11px] font-semibold text-fuchsia-100 backdrop-blur-md transition hover:bg-fuchsia-600/50"
                title="사진 1장으로 Hugging Face LivePortrait 표정 영상 생성"
              >
                <Wand2 className="h-3.5 w-3.5 text-fuchsia-200" />
                <span>사진→AI표정</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-md transition hover:bg-black/85"
                title="내 실사 인물 영상(.mp4) 또는 사진(.jpg/.png)을 바로 불러와 적용"
              >
                <ImagePlus className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden lg:inline">영상/사진</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setVisualMode((prev) => {
                    if (prev === "live-character") {
                      return activeLivePortraitUrl ? "liveportrait" : "broll";
                    }
                    if (prev === "liveportrait") return "broll";
                    return "live-character";
                  })
                }
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur-md transition hover:bg-black/85"
                title="표시 모드 전환 (라이브 캐릭터 / LivePortrait / B-roll)"
              >
                <Film className="h-3.5 w-3.5 text-violet-300" />
                <span className="hidden xl:inline">
                  {visualMode === "live-character"
                    ? "캐릭터"
                    : visualMode === "liveportrait"
                      ? "AI표정"
                      : visualMode === "custom-media"
                        ? "실사"
                        : "B-roll"}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleTtsMute}
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-2.5 py-1 text-xs text-zinc-100 backdrop-blur-md transition hover:bg-black/80"
                aria-label={ttsMuted ? "상대 음성 켜기" : "상대 음성 끄기"}
              >
                {ttsMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                ) : (
                  <Volume2
                    className={`h-3.5 w-3.5 ${
                      isSpeaking ? "animate-pulse text-emerald-300" : "text-zinc-200"
                    }`}
                  />
                )}
                <span className="hidden sm:inline">
                  {ttsMuted ? "음소거" : isSpeaking ? "말하는 중" : "음성 ON"}
                </span>
              </button>
            </div>
          </div>

          {(partnerReply || isLoading) && (
            <div
              className={`absolute right-3.5 z-10 max-w-[90%] sm:max-w-[82%] rounded-2xl border border-white/15 bg-black/70 px-3.5 py-2 text-xs sm:text-sm leading-relaxed text-zinc-50 shadow-xl backdrop-blur-md transition-all duration-300 ${
                overlayVisible ? "top-14" : "bottom-3.5"
              }`}
            >
              <p className="mb-0.5 text-[10px] font-semibold text-violet-300">
                {scenario.partnerName}
              </p>
              {isLoading ? (
                <div className="flex items-center gap-1.5 py-1 text-xs text-zinc-300">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400" />
                  <span
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400"
                    style={{ animationDelay: "0.12s" }}
                  />
                  <span
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400"
                    style={{ animationDelay: "0.24s" }}
                  />
                  <span className="ml-1">실시간 반응 생성 중...</span>
                </div>
              ) : (
                <p className="break-words">{partnerReply}</p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-white/15 md:block" />

      {children}

      <LivePortraitModal
        isOpen={showLivePortraitModal}
        onClose={() => setShowLivePortraitModal(false)}
        currentVideoState={videoState}
        generatedVideos={generatedVideos}
        onVideoGenerated={(state, blobUrl) => {
          setGeneratedVideos((prev) => {
            const oldUrl = prev[state];
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            return { ...prev, [state]: blobUrl };
          });
          setVisualMode("liveportrait");
        }}
      />
    </div>
  );
}
