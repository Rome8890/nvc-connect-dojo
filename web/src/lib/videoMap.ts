import type { VideoState } from "./types";

export interface VideoAssetConfig {
  state: VideoState;
  src: string;
  originalFile: string;
  label: string;
  mood: string;
  badgeColor: string;
}

export const VIDEO_MAP: Record<VideoState, VideoAssetConfig> = {
  1: {
    state: 1,
    src: "/videos/nvc_1.mp4",
    originalFile: "비폭력대화1.mp4",
    label: "기본 경청",
    mood: "편안하게 듣고 있는 상태",
    badgeColor: "bg-sky-500/20 text-sky-200 border-sky-400/30",
  },
  2: {
    state: 2,
    src: "/videos/nvc_2.mp4",
    originalFile: "비폭력대화2.mp4",
    label: "호감 · 미소",
    mood: "긍정적 반응과 밝은 에너지",
    badgeColor: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
  },
  3: {
    state: 3,
    src: "/videos/nvc_3.mp4",
    originalFile: "비폭력대화3.mp4",
    label: "방어 · 어색",
    mood: "약간 경계하거나 조심스러운 반응",
    badgeColor: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  },
  4: {
    state: 4,
    src: "/videos/nvc_4.mp4",
    originalFile: "비폭력대화4.mp4",
    label: "팩폭 · 황당",
    mood: "부담스럽거나 당황한 반응",
    badgeColor: "bg-rose-500/20 text-rose-200 border-rose-400/30",
  },
  5: {
    state: 5,
    src: "/videos/nvc_5.mp4",
    originalFile: "비폭력대화5.mp4",
    label: "깊은 공감",
    mood: "마음이 열리고 진심이 닿은 상태",
    badgeColor: "bg-violet-500/20 text-violet-200 border-violet-400/30",
  },
  6: {
    state: 6,
    src: "/videos/nvc_6.mp4",
    originalFile: "비폭력대화6.mp4",
    label: "마무리 · 설렘",
    mood: "여운과 설렘이 남는 호감 상태",
    badgeColor: "bg-pink-500/20 text-pink-200 border-pink-400/30",
  },
};

export const POSTER_IMAGE = "/images/poster.jpeg";
