import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Eye,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { StudentPsychCue, StudentPsychState } from '../types';

interface Props {
  active: boolean;
  autoAdapt: boolean;
  isStopped?: boolean;
  onToggleActive: () => void;
  onToggleAutoAdapt: () => void;
  onPsychUpdate: (cue: StudentPsychCue | null) => void;
  onProactiveNudge?: (reason: 'confused' | 'away') => void;
}

interface DetectedFaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BrowserFaceDetector {
  detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<
    Array<{ boundingBox: { x: number; y: number; width: number; height: number } }>
  >;
}

const STATE_META: Record<
  StudentPsychState,
  { label: string; badgeClass: string; tip: string }
> = {
  focused: {
    label: 'মনোযোগী',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    tip: 'চমৎকার ফোকাস! এভাবে এগিয়ে যাও।',
  },
  engaged: {
    label: 'উৎসাহী',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    tip: 'দারুণ এনার্জি! পরের চ্যালেঞ্জের জন্য প্রস্তুত।',
  },
  confused: {
    label: 'ভাবছো / দ্বিধায়',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    tip: 'টিউটর সহজ উদাহরণ দিয়ে ধাপে ধাপে বোঝাবে।',
  },
  tired: {
    label: 'ক্লান্ত মনে হচ্ছে',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    tip: 'একটু পানি খেয়ে বা ছোট বিরতি নিয়ে শুরু করতে পারো।',
  },
  away: {
    label: 'ফেস দেখা যাচ্ছে না',
    badgeClass: 'bg-slate-800/80 text-slate-300 border-white/15',
    tip: 'ক্যামেরার সামনে এলে ফোকাস ট্র্যাকিং চালু হবে।',
  },
  low_light: {
    label: 'আলো কম',
    badgeClass: 'bg-slate-800/80 text-slate-300 border-white/15',
    tip: 'ভালো ফলাফলের জন্য সামান্য আলো বাড়াও।',
  },
};

// Lightweight on-device pixel analysis for face-region heuristic fallback (100% RAM, zero uploads)
function analyzeFrameOnDevice(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  prevLuma: Float32Array | null
): {
  faceBox: DetectedFaceBox | null;
  avgBrightness: number;
  motionEnergy: number;
  skinRatio: number;
  nextLuma: Float32Array;
} {
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const totalPixels = w * h;
  const nextLuma = new Float32Array(totalPixels);

  let sumBrightness = 0;
  let motionSum = 0;
  let skinCount = 0;
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      nextLuma[idx] = luma;
      sumBrightness += luma;

      if (prevLuma && prevLuma.length === totalPixels) {
        motionSum += Math.abs(luma - prevLuma[idx]);
      }

      // YCbCr skin-tone range (broad enough across diverse lighting/skin tones)
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      if (luma > 35 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 178) {
        skinCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const avgBrightness = sumBrightness / Math.max(1, totalPixels);
  const motionEnergy = prevLuma ? motionSum / Math.max(1, totalPixels) : 0;
  const skinRatio = skinCount / Math.max(1, totalPixels);

  let faceBox: DetectedFaceBox | null = null;
  if (skinRatio >= 0.045 && skinRatio <= 0.62 && maxX > minX && maxY > minY) {
    const bw = Math.max(24, maxX - minX);
    const bh = Math.max(24, maxY - minY);
    const boxArea = Math.max(1, bw * bh);
    const clusterDensity = skinCount / boxArea;
    const widthPct = bw / w;
    const heightPct = bh / h;
    // Keep realistic face proportions and cluster density so wide warm walls/clothing don't falsely trigger
    if (
      widthPct >= 0.12 &&
      heightPct >= 0.16 &&
      widthPct <= 0.78 &&
      heightPct <= 0.88 &&
      bh >= bw * 0.75 &&
      bw >= bh * 0.4 &&
      clusterDensity >= 0.18
    ) {
      faceBox = { x: minX / w, y: minY / h, w: widthPct, h: heightPct };
    }
  }

  return { faceBox, avgBrightness, motionEnergy, skinRatio, nextLuma };
}

export const LiveCameraPanel: React.FC<Props> = ({
  active,
  autoAdapt,
  isStopped = false,
  onToggleActive,
  onToggleAutoAdapt,
  onPsychUpdate,
  onProactiveNudge,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevLumaRef = useRef<Float32Array | null>(null);
  const awayTicksRef = useRef(0);
  const confusedTicksRef = useRef(0);
  const stillTicksRef = useRef(0);
  const lastNudgeAtRef = useRef(0);
  const focusStreakSecRef = useRef(0);
  const faceDetectorRef = useRef<BrowserFaceDetector | null>(null);
  const autoAdaptRef = useRef(autoAdapt);
  const isStoppedRef = useRef(isStopped);
  const onProactiveNudgeRef = useRef(onProactiveNudge);
  autoAdaptRef.current = autoAdapt;
  isStoppedRef.current = isStopped;
  onProactiveNudgeRef.current = onProactiveNudge;

  const [camError, setCamError] = useState('');
  const [detectorMode, setDetectorMode] = useState<'native' | 'canvas'>('canvas');
  const [faceBox, setFaceBox] = useState<DetectedFaceBox | null>(null);
  const [psychState, setPsychState] = useState<StudentPsychState>('away');
  const [attentionScore, setAttentionScore] = useState(0);
  const [focusStreakSec, setFocusStreakSec] = useState(0);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevLumaRef.current = null;
    awayTicksRef.current = 0;
    confusedTicksRef.current = 0;
    stillTicksRef.current = 0;
    focusStreakSecRef.current = 0;
    setFaceBox(null);
    setAttentionScore(0);
    setFocusStreakSec(0);
    setPsychState('away');
    onPsychUpdate(null);
  }, [onPsychUpdate]);

  useEffect(() => {
    if (isStopped && active) {
      stopStream();
    }
  }, [isStopped, active, stopStream]);

  useEffect(() => {
    if (!active) {
      stopStream();
      return;
    }
    let cancelled = false;
    setCamError('');

    const start = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCamError('এই ব্রাউজারে লাইভ ক্যামেরা সাপোর্ট পাওয়া যায়নি।');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        // Initialize Chromium native FaceDetector when available
        const win = window as unknown as {
          FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => BrowserFaceDetector;
        };
        if (typeof win.FaceDetector === 'function') {
          try {
            faceDetectorRef.current = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
            setDetectorMode('native');
          } catch {
            faceDetectorRef.current = null;
            setDetectorMode('canvas');
          }
        } else {
          faceDetectorRef.current = null;
          setDetectorMode('canvas');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
          setCamError('ক্যামেরা পারমিশন দেওয়া হয়নি। ব্রাউজার সেটিং থেকে Allow করুন।');
        } else {
          setCamError('ক্যামেরা চালু করা যায়নি। অন্য অ্যাপে ব্যবহার হচ্ছে কি না দেখুন।');
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
      stopStream();
    };
  }, [active, stopStream]);

  // Real-time on-device analysis loop (every 850ms — light on battery & mobile CPU)
  useEffect(() => {
    if (!active || camError) return;
    const w = 96;
    const h = 72;
    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);
      const frameStats = analyzeFrameOnDevice(ctx, w, h, prevLumaRef.current);
      prevLumaRef.current = frameStats.nextLuma;

      let detectedBox: DetectedFaceBox | null = frameStats.faceBox;
      if (faceDetectorRef.current) {
        try {
          const faces = await faceDetectorRef.current.detect(video);
          if (faces && faces.length > 0 && video.videoWidth > 0 && video.videoHeight > 0) {
            const b = faces[0].boundingBox;
            detectedBox = {
              x: Math.max(0, Math.min(1, b.x / video.videoWidth)),
              y: Math.max(0, Math.min(1, b.y / video.videoHeight)),
              w: Math.max(0.08, Math.min(1, b.width / video.videoWidth)),
              h: Math.max(0.1, Math.min(1, b.height / video.videoHeight)),
            };
          } else {
            detectedBox = null;
          }
        } catch {
          // Graceful fallback to pixel analysis when native detector throws
        }
      }

      setFaceBox(detectedBox);

      // Compute honest psychology / attention cue from real frame metrics
      let nextState: StudentPsychState = 'away';
      let nextScore = 0;

      if (frameStats.avgBrightness < 32) {
        nextState = 'low_light';
        nextScore = 0;
        awayTicksRef.current += 1;
        confusedTicksRef.current = 0;
        focusStreakSecRef.current = 0;
      } else if (!detectedBox) {
        awayTicksRef.current += 1;
        confusedTicksRef.current = 0;
        stillTicksRef.current = 0;
        focusStreakSecRef.current = 0;
        nextState = 'away';
        nextScore = 0;
      } else {
        awayTicksRef.current = 0;
        const cx = detectedBox.x + detectedBox.w / 2;
        const cy = detectedBox.y + detectedBox.h / 2;
        const centerDist = Math.hypot(cx - 0.5, cy - 0.48);
        const centeringScore = Math.max(0, Math.min(1, 1 - centerDist * 1.45));
        const brightnessScore =
          frameStats.avgBrightness >= 55 && frameStats.avgBrightness <= 215 ? 1 : 0.72;

        if (frameStats.motionEnergy < 1.3) {
          stillTicksRef.current += 1;
        } else {
          stillTicksRef.current = 0;
        }

        if (frameStats.motionEnergy > 14) {
          nextState = 'confused';
          nextScore = Math.round(54 + centeringScore * 20);
        } else if (stillTicksRef.current >= 14) {
          nextState = 'tired';
          nextScore = Math.round(48 + centeringScore * 20);
        } else if (frameStats.motionEnergy >= 3.8 && frameStats.motionEnergy <= 14 && centeringScore > 0.55) {
          nextState = 'engaged';
          nextScore = Math.round(78 + centeringScore * 18 * brightnessScore);
          focusStreakSecRef.current += 1;
        } else {
          nextState = centeringScore > 0.45 ? 'focused' : 'confused';
          nextScore = Math.round(62 + centeringScore * 32 * brightnessScore);
          if (nextState === 'focused') focusStreakSecRef.current += 1;
        }

        if (nextState === 'confused') {
          confusedTicksRef.current += 1;
        } else {
          confusedTicksRef.current = 0;
        }
      }

      const clampedScore = Math.max(0, Math.min(100, nextScore));
      setPsychState(nextState);
      setAttentionScore(clampedScore);
      setFocusStreakSec(focusStreakSecRef.current);

      onPsychUpdate({
        state: nextState,
        attentionScore: clampedScore,
        summary: STATE_META[nextState].label,
      });

      if (autoAdaptRef.current && !isStoppedRef.current) {
        const now = performance.now();
        const cooldownElapsed =
          lastNudgeAtRef.current === 0 ? now > 10000 : now - lastNudgeAtRef.current >= 75000;
        if (cooldownElapsed) {
          if (confusedTicksRef.current >= 10) {
            lastNudgeAtRef.current = now;
            confusedTicksRef.current = 0;
            onProactiveNudgeRef.current?.('confused');
          } else if (awayTicksRef.current >= 14) {
            lastNudgeAtRef.current = now;
            awayTicksRef.current = 0;
            onProactiveNudgeRef.current?.('away');
          }
        }
      }
    }, 850);

    return () => window.clearInterval(timer);
  }, [active, camError, onPsychUpdate]);

  if (!active) return null;

  const meta = STATE_META[psychState];
  const streakMin = Math.floor(focusStreakSec / 60);
  const streakSec = focusStreakSec % 60;

  return (
    <div className="mx-3 mt-2 rounded-2xl border border-white/[0.1] bg-[#0B101C]/95 p-3 text-slate-100 shadow-lg sm:mx-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
            <Eye className="h-3.5 w-3.5" />
          </div>
          <span className="text-[12px] font-semibold text-slate-100">
            লাইভ ফোকাস ও ফেস সেন্সর
          </span>
          <span
            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAutoAdapt}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition whitespace-nowrap ${
              autoAdapt
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-white/[0.1] bg-[#141A29] text-slate-400'
            }`}
            title="ক্যামেরার ফোকাস অনুযায়ী টিউটরের টোন অ্যাডাপ্ট করুন"
          >
            <Sparkles className="h-3 w-3" />
            <span>Auto-Adapt {autoAdapt ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleActive}
            aria-label="ক্যামেরা বন্ধ করুন"
            className="rounded-lg border border-white/[0.1] bg-[#141A29] p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {camError ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
          <CameraOff className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{camError}</span>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          {/* Mirrored Video Preview + Face Bounding Box */}
          <div className="relative aspect-[4/3] w-full max-w-[168px] shrink-0 overflow-hidden rounded-xl border border-white/[0.12] bg-[#04070D]">
            <video
              ref={videoRef}
              muted
              playsInline
              className="h-full w-full -scale-x-100 object-cover"
            />
            {faceBox && (
              <div
                className="pointer-events-none absolute rounded-md border-2 border-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)] transition-all duration-200"
                style={{
                  left: `${(1 - (faceBox.x + faceBox.w)) * 100}%`,
                  top: `${faceBox.y * 100}%`,
                  width: `${faceBox.w * 100}%`,
                  height: `${faceBox.h * 100}%`,
                }}
              />
            )}
            <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 font-mono-tabular text-[9px] font-medium text-emerald-300">
              {detectorMode === 'native' ? 'FaceDetector' : 'CV Local'}
            </span>
          </div>

          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {/* Focus Meter & Privacy */}
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-300">মনোযোগ মিটার</span>
                <span className="font-mono-tabular font-semibold text-slate-100">
                  {attentionScore}% · স্ট্রিক {streakMin}:{String(streakSec).padStart(2, '0')}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    attentionScore >= 70
                      ? 'bg-emerald-500'
                      : attentionScore >= 40
                        ? 'bg-amber-500'
                        : 'bg-slate-500'
                  }`}
                  style={{ width: `${attentionScore}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] leading-snug text-slate-300">{meta.tip}</p>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-300/90">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>১০০% লোকাল ব্রাউজার প্রসেসিং · কোনো ভিডিও সার্ভারে সেভ বা আপলোড হয় না</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const LiveCameraToggleButton: React.FC<{
  active: boolean;
  onClick: () => void;
}> = ({ active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`btn-glossy inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition whitespace-nowrap ${
      active
        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
        : 'border-white/[0.1] bg-[#141A29] text-slate-200 hover:border-white/25'
    }`}
    title="ক্লাস টাইমে লাইভ ক্যামেরা ও ফেস ফোকাস চালু/বন্ধ করুন"
  >
    {active ? <Camera className="h-3.5 w-3.5 text-emerald-400" /> : <CameraOff className="h-3.5 w-3.5 text-slate-400" />}
    <span className="hidden sm:inline">{active ? 'ক্যামেরা ON' : 'ক্যামেরা'}</span>
  </button>
);
