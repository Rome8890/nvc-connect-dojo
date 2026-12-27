"use client";

import { useEffect, useState } from "react";
import type { VideoState } from "@/lib/types";

interface PartnerAvatarProps {
  videoState: VideoState;
  isSpeaking: boolean;
  partnerName: string;
}

interface EmotionVisual {
  bgFrom: string;
  bgVia: string;
  bgTo: string;
  sunGlow: string;
  headRotate: number;
  headShiftY: number;
  leftBrow: string;
  rightBrow: string;
  eyeScaleY: number;
  pupilOffsetX: number;
  pupilOffsetY: number;
  mouthIdle: string;
  blushOpacity: number;
  sparkle: boolean;
}

const EMOTION_CONFIG: Record<VideoState, EmotionVisual> = {
  1: {
    bgFrom: "#2b2233",
    bgVia: "#3b2c35",
    bgTo: "#1f1924",
    sunGlow: "rgba(255, 206, 150, 0.28)",
    headRotate: 0,
    headShiftY: 0,
    leftBrow: "M 149 160 Q 165 153 182 158",
    rightBrow: "M 218 158 Q 235 153 251 160",
    eyeScaleY: 1,
    pupilOffsetX: 0,
    pupilOffsetY: 0,
    mouthIdle: "M 183 236 Q 200 245 217 236",
    blushOpacity: 0.28,
    sparkle: false,
  },
  2: {
    bgFrom: "#352635",
    bgVia: "#4c323a",
    bgTo: "#241922",
    sunGlow: "rgba(255, 198, 138, 0.42)",
    headRotate: -2.2,
    headShiftY: -2,
    leftBrow: "M 148 156 Q 165 147 183 154",
    rightBrow: "M 217 154 Q 235 147 252 156",
    eyeScaleY: 0.88,
    pupilOffsetX: 0,
    pupilOffsetY: -1,
    mouthIdle: "M 179 233 Q 200 252 221 233",
    blushOpacity: 0.48,
    sparkle: true,
  },
  3: {
    bgFrom: "#1f2433",
    bgVia: "#283042",
    bgTo: "#151924",
    sunGlow: "rgba(147, 197, 253, 0.2)",
    headRotate: 2.5,
    headShiftY: 2,
    leftBrow: "M 150 163 Q 166 159 182 162",
    rightBrow: "M 218 162 Q 234 159 250 163",
    eyeScaleY: 0.92,
    pupilOffsetX: 3.5,
    pupilOffsetY: 1,
    mouthIdle: "M 186 240 Q 200 237 214 240",
    blushOpacity: 0.14,
    sparkle: false,
  },
  4: {
    bgFrom: "#2e1d29",
    bgVia: "#3d2230",
    bgTo: "#19121a",
    sunGlow: "rgba(251, 113, 133, 0.24)",
    headRotate: 3.8,
    headShiftY: 3,
    leftBrow: "M 148 153 Q 165 143 182 152",
    rightBrow: "M 218 162 Q 235 158 251 163",
    eyeScaleY: 1.08,
    pupilOffsetX: -1.5,
    pupilOffsetY: -1,
    mouthIdle: "M 188 241 Q 200 236 212 242",
    blushOpacity: 0.12,
    sparkle: false,
  },
  5: {
    bgFrom: "#2c233a",
    bgVia: "#423048",
    bgTo: "#1d1729",
    sunGlow: "rgba(253, 224, 171, 0.36)",
    headRotate: -3.2,
    headShiftY: -3,
    leftBrow: "M 149 158 Q 166 151 182 157",
    rightBrow: "M 218 157 Q 234 151 251 158",
    eyeScaleY: 0.94,
    pupilOffsetX: 0,
    pupilOffsetY: 0,
    mouthIdle: "M 182 235 Q 200 248 218 235",
    blushOpacity: 0.42,
    sparkle: true,
  },
  6: {
    bgFrom: "#382236",
    bgVia: "#562e42",
    bgTo: "#231524",
    sunGlow: "rgba(255, 180, 196, 0.45)",
    headRotate: -3.8,
    headShiftY: -2,
    leftBrow: "M 148 155 Q 165 146 183 153",
    rightBrow: "M 217 153 Q 235 146 252 155",
    eyeScaleY: 0.85,
    pupilOffsetX: -1,
    pupilOffsetY: -1,
    mouthIdle: "M 178 232 Q 200 253 222 232",
    blushOpacity: 0.62,
    sparkle: true,
  },
};

export function PartnerAvatar({
  videoState,
  isSpeaking,
  partnerName,
}: PartnerAvatarProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [lipFrame, setLipFrame] = useState(0);

  useEffect(() => {
    let blinkTimeout: ReturnType<typeof setTimeout>;
    let openTimeout: ReturnType<typeof setTimeout>;

    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2600;
      blinkTimeout = setTimeout(() => {
        setIsBlinking(true);
        openTimeout = setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delay);
    };

    scheduleBlink();
    return () => {
      clearTimeout(blinkTimeout);
      clearTimeout(openTimeout);
    };
  }, []);

  useEffect(() => {
    if (!isSpeaking) {
      setLipFrame(0);
      return;
    }
    const interval = setInterval(() => {
      setLipFrame((prev) => (prev + 1) % 4);
    }, 135);
    return () => clearInterval(interval);
  }, [isSpeaking]);

  const emo = EMOTION_CONFIG[videoState];
  const eyeHeight = isBlinking ? 0.1 : emo.eyeScaleY;

  return (
    <div
      className="relative h-full w-full overflow-hidden transition-colors duration-700"
      style={{
        background: `radial-gradient(circle at 75% 22%, ${emo.sunGlow}, transparent 52%), linear-gradient(155deg, ${emo.bgFrom} 0%, ${emo.bgVia} 52%, ${emo.bgTo} 100%)`,
      }}
      aria-label={`${partnerName} 라이브 화상 캐릭터`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="bokeh-drift absolute -right-10 -top-12 h-56 w-56 rounded-full blur-3xl"
          style={{ background: emo.sunGlow }}
        />
        <div
          className="bokeh-drift absolute left-8 top-14 h-24 w-24 rounded-full bg-amber-200/15 blur-xl"
          style={{ animationDelay: "1.4s" }}
        />
        <div
          className="bokeh-drift absolute right-14 top-24 h-16 w-16 rounded-full bg-rose-200/15 blur-lg"
          style={{ animationDelay: "2.8s" }}
        />
        <div
          className="bokeh-drift absolute left-1/4 bottom-24 h-28 w-28 rounded-full bg-violet-300/10 blur-2xl"
          style={{ animationDelay: "0.7s" }}
        />
        <div
          className="absolute -top-10 right-0 h-[120%] w-1/2 -skew-x-12 opacity-20"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,236,204,0.35) 0%, rgba(255,236,204,0) 75%)",
          }}
        />
      </div>

      <div className="avatar-breathe flex h-full w-full items-end justify-center">
        <svg
          viewBox="0 0 400 440"
          className="h-full w-full max-w-[460px] object-contain drop-shadow-[0_20px_40px_rgba(0,0,0,0.45)]"
          preserveAspectRatio="xMidYMax slice"
        >
          <defs>
            <radialGradient id="skinFace" cx="46%" cy="38%" r="60%">
              <stop offset="0%" stopColor="#fde3d2" />
              <stop offset="68%" stopColor="#f4cab0" />
              <stop offset="100%" stopColor="#e2ae91" />
            </radialGradient>

            <linearGradient id="skinNeck" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#d9a185" />
              <stop offset="45%" stopColor="#f0c3a8" />
              <stop offset="100%" stopColor="#e5b396" />
            </linearGradient>

            <linearGradient id="hairMain" x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#4a3128" />
              <stop offset="42%" stopColor="#2e1d18" />
              <stop offset="100%" stopColor="#1b110f" />
            </linearGradient>

            <linearGradient id="hairHighlight" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#8d624c" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#4a3128" stopOpacity="0" />
            </linearGradient>

            <linearGradient id="sweaterGrad" x1="0.2" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor="#f5ede4" />
              <stop offset="55%" stopColor="#e2d4c5" />
              <stop offset="100%" stopColor="#bfa995" />
            </linearGradient>

            <radialGradient id="cheekBlush" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f47280" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#f47280" stopOpacity="0" />
            </radialGradient>

            <radialGradient id="irisGrad" cx="45%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#5d3d2e" />
              <stop offset="60%" stopColor="#2c1912" />
              <stop offset="100%" stopColor="#150c08" />
            </radialGradient>
          </defs>

          <g
            style={{
              transform: `rotate(${emo.headRotate * 0.4}deg)`,
              transformOrigin: "200px 260px",
              transition: "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <path
              d="M 102 175 C 94 255 92 325 112 375 L 288 375 C 308 325 306 255 298 175 C 294 98 256 62 200 62 C 144 62 106 98 102 175 Z"
              fill="url(#hairMain)"
            />
          </g>

          <g>
            <path
              d="M 52 442 C 58 362 102 320 156 308 L 244 308 C 298 320 342 362 348 442 Z"
              fill="url(#sweaterGrad)"
            />
            <path
              d="M 150 310 Q 200 344 250 310 Q 242 332 200 340 Q 158 332 150 310 Z"
              fill="#d5c4b3"
            />
            <path
              d="M 115 352 Q 112 395 110 440 M 148 340 Q 146 390 145 440 M 252 340 Q 254 390 255 440 M 285 352 Q 288 395 290 440"
              stroke="#c7b39f"
              strokeWidth="1.5"
              strokeOpacity="0.45"
              fill="none"
            />
            <path
              d="M 173 255 L 173 312 Q 200 332 227 312 L 227 255 Z"
              fill="url(#skinNeck)"
            />
            <ellipse cx="200" cy="274" rx="28" ry="12" fill="#b87e64" opacity="0.32" />
          </g>

          <g className="avatar-head-sway">
            <g
              style={{
                transform: `translateY(${emo.headShiftY}px) rotate(${emo.headRotate}deg)`,
                transformOrigin: "200px 230px",
                transition: "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <ellipse cx="122" cy="196" rx="11" ry="18" fill="#ebbda2" />
              <ellipse cx="278" cy="196" rx="11" ry="18" fill="#ebbda2" />
              <circle cx="121" cy="212" r="3.2" fill="#f3d082" />
              <circle cx="279" cy="212" r="3.2" fill="#f3d082" />

              <path
                d="M 124 166 C 124 108 156 84 200 84 C 244 84 276 108 276 166 C 276 226 244 272 200 274 C 156 272 124 226 124 166 Z"
                fill="url(#skinFace)"
              />

              <ellipse
                cx="154"
                cy="214"
                rx="22"
                ry="13"
                fill="url(#cheekBlush)"
                style={{ opacity: emo.blushOpacity, transition: "opacity 0.5s ease" }}
              />
              <ellipse
                cx="246"
                cy="214"
                rx="22"
                ry="13"
                fill="url(#cheekBlush)"
                style={{ opacity: emo.blushOpacity, transition: "opacity 0.5s ease" }}
              />

              <path
                d={emo.leftBrow}
                stroke="#3a251e"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
                style={{ transition: "all 0.4s ease" }}
              />
              <path
                d={emo.rightBrow}
                stroke="#3a251e"
                strokeWidth="3.6"
                strokeLinecap="round"
                fill="none"
                style={{ transition: "all 0.4s ease" }}
              />

              <g
                style={{
                  transform: `scaleY(${eyeHeight})`,
                  transformOrigin: "165px 184px",
                  transition: "transform 0.11s ease",
                }}
              >
                <ellipse cx="165" cy="184" rx="15.5" ry="11.5" fill="#fffaf7" />
                <circle
                  cx={165 + emo.pupilOffsetX}
                  cy={184 + emo.pupilOffsetY}
                  r="8.8"
                  fill="url(#irisGrad)"
                />
                <circle
                  cx={165 + emo.pupilOffsetX}
                  cy={184 + emo.pupilOffsetY}
                  r="4.2"
                  fill="#0f0806"
                />
                <circle cx={161 + emo.pupilOffsetX} cy={180 + emo.pupilOffsetY} r="2.7" fill="#ffffff" />
                <circle cx={169 + emo.pupilOffsetX} cy={187 + emo.pupilOffsetY} r="1.3" fill="#ffffff" opacity="0.8" />
                <path
                  d="M 148 182 Q 165 169 182 182"
                  stroke="#22130f"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>

              <g
                style={{
                  transform: `scaleY(${eyeHeight})`,
                  transformOrigin: "235px 184px",
                  transition: "transform 0.11s ease",
                }}
              >
                <ellipse cx="235" cy="184" rx="15.5" ry="11.5" fill="#fffaf7" />
                <circle
                  cx={235 + emo.pupilOffsetX}
                  cy={184 + emo.pupilOffsetY}
                  r="8.8"
                  fill="url(#irisGrad)"
                />
                <circle
                  cx={235 + emo.pupilOffsetX}
                  cy={184 + emo.pupilOffsetY}
                  r="4.2"
                  fill="#0f0806"
                />
                <circle cx={231 + emo.pupilOffsetX} cy={180 + emo.pupilOffsetY} r="2.7" fill="#ffffff" />
                <circle cx={239 + emo.pupilOffsetX} cy={187 + emo.pupilOffsetY} r="1.3" fill="#ffffff" opacity="0.8" />
                <path
                  d="M 218 182 Q 235 169 252 182"
                  stroke="#22130f"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>

              <path
                d="M 200 184 Q 197 204 195 212 Q 200 216 206 212"
                stroke="#d69c80"
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />

              {isSpeaking ? (
                <g>
                  {lipFrame === 0 && (
                    <ellipse cx="200" cy="239" rx="13" ry="5.5" fill="#a84c56" stroke="#c96b74" strokeWidth="1.6" />
                  )}
                  {lipFrame === 1 && (
                    <g>
                      <ellipse cx="200" cy="240" rx="15" ry="9.5" fill="#8f3944" stroke="#c96b74" strokeWidth="1.8" />
                      <path d="M 190 235 Q 200 237 210 235" stroke="#fff7f5" strokeWidth="2.5" strokeLinecap="round" />
                    </g>
                  )}
                  {lipFrame === 2 && (
                    <ellipse cx="200" cy="240" rx="10" ry="7.5" fill="#9a414c" stroke="#c96b74" strokeWidth="1.6" />
                  )}
                  {lipFrame === 3 && (
                    <path
                      d="M 184 238 Q 200 247 216 238"
                      stroke="#c4626c"
                      strokeWidth="3.4"
                      strokeLinecap="round"
                      fill="none"
                    />
                  )}
                </g>
              ) : (
                <g>
                  <path
                    d={emo.mouthIdle}
                    stroke="#c4626c"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    fill="none"
                    style={{ transition: "all 0.35s ease" }}
                  />
                  <path
                    d="M 192 246 Q 200 249 208 246"
                    stroke="#f9d8ce"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.7"
                    fill="none"
                  />
                </g>
              )}

              <path
                d="M 116 178 C 110 112 146 66 200 66 C 254 66 290 112 284 178 C 280 142 264 114 238 104 C 224 128 214 140 202 145 C 206 126 204 112 198 104 C 182 126 172 139 156 144 C 164 126 164 114 160 105 C 138 118 122 144 116 178 Z"
                fill="url(#hairMain)"
              />
              <path
                d="M 116 164 C 112 214 114 268 134 316 C 122 270 124 224 130 184 Z"
                fill="url(#hairMain)"
              />
              <path
                d="M 284 164 C 288 214 286 268 266 316 C 278 270 276 224 270 184 Z"
                fill="url(#hairMain)"
              />
              <path
                d="M 142 98 Q 200 78 258 98 Q 200 94 142 98 Z"
                fill="url(#hairHighlight)"
              />

              {emo.sparkle && (
                <g opacity="0.75">
                  <circle cx="114" cy="126" r="3" fill="#fde68a" />
                  <circle cx="292" cy="138" r="2.5" fill="#fbcfe8" />
                  <circle cx="282" cy="108" r="2" fill="#fef3c7" />
                </g>
              )}
            </g>
          </g>
        </svg>
      </div>

      {isSpeaking && (
        <div className="pointer-events-none absolute bottom-3 left-3.5 flex items-center gap-1 rounded-full border border-emerald-400/35 bg-black/55 px-2.5 py-1 backdrop-blur-md">
          <span className="h-2 w-1 animate-bounce rounded-full bg-emerald-400" />
          <span
            className="h-3.5 w-1 animate-bounce rounded-full bg-emerald-300"
            style={{ animationDelay: "0.12s" }}
          />
          <span
            className="h-2.5 w-1 animate-bounce rounded-full bg-emerald-400"
            style={{ animationDelay: "0.24s" }}
          />
          <span className="ml-1 text-[10px] font-semibold text-emerald-200">
            말하는 중
          </span>
        </div>
      )}
    </div>
  );
}
