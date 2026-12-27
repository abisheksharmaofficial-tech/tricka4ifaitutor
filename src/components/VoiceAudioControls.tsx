import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Mic, ShieldCheck, Trash2, Volume2 } from 'lucide-react';

export type AudioOutputMode = 'headphone' | 'speaker';

export interface LocalVoiceProfile {
  avgHz: number;
  minHz: number;
  maxHz: number;
  enrolledAt: string;
}

const AUDIO_MODE_KEY = 'tricka4if_audio_output_mode_v1';
const VOICE_PROFILE_KEY = 'tricka4if_voice_profile_v1';
const WAKE_LOCK_KEY = 'tricka4if_wake_lock_enabled_v1';

export function readStoredAudioMode(): AudioOutputMode {
  try {
    const v = localStorage.getItem(AUDIO_MODE_KEY);
    return v === 'headphone' ? 'headphone' : 'speaker';
  } catch {
    return 'speaker';
  }
}

export function readStoredVoiceProfile(): LocalVoiceProfile | null {
  try {
    const raw = localStorage.getItem(VOICE_PROFILE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<LocalVoiceProfile>;
    if (typeof p.avgHz === 'number' && typeof p.minHz === 'number' && typeof p.maxHz === 'number') {
      return {
        avgHz: p.avgHz,
        minHz: p.minHz,
        maxHz: p.maxHz,
        enrolledAt: String(p.enrolledAt || ''),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function readStoredWakeLock(): boolean {
  try {
    return localStorage.getItem(WAKE_LOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

function estimatePitchHz(buffer: Float32Array, sampleRate: number): number | null {
  let rms = 0;
  for (let i = 0; i < buffer.length; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / buffer.length);
  if (rms < 0.018) return null;

  const size = buffer.length;
  let bestOffset = -1;
  let bestCorr = 0;
  const minLag = Math.floor(sampleRate / 420);
  const maxLag = Math.floor(sampleRate / 65);
  for (let lag = minLag; lag <= Math.min(maxLag, size - 1); lag++) {
    let corr = 0;
    for (let i = 0; i < size - lag; i++) {
      corr += buffer[i] * buffer[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestOffset = lag;
    }
  }
  if (bestOffset <= 0) return null;
  const hz = sampleRate / bestOffset;
  return hz >= 65 && hz <= 420 ? hz : null;
}

interface VoiceAudioControlsProps {
  activePersonaName: string;
}

export const VoiceAudioControls: React.FC<VoiceAudioControlsProps> = ({ activePersonaName }) => {
  const [livePersonaName, setLivePersonaName] = useState(activePersonaName);
  const [audioMode, setAudioMode] = useState<AudioOutputMode>(() => readStoredAudioMode());
  const [wakeLock, setWakeLock] = useState<boolean>(() => readStoredWakeLock());
  const [voiceSpeed, setVoiceSpeed] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('tricka4if_voice_speed_v1'));
      return Number.isFinite(v) && v >= 0.75 && v <= 1.5 ? v : 1.0;
    } catch {
      return 1.0;
    }
  });
  const [voiceProfile, setVoiceProfile] = useState<LocalVoiceProfile | null>(() => readStoredVoiceProfile());
  const [enrolling, setEnrolling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const enrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLivePersonaName(activePersonaName);
  }, [activePersonaName]);

  useEffect(() => {
    const onPersona = (ev: Event) => {
      const detail = (ev as CustomEvent<{ name?: string }>).detail;
      if (detail?.name) setLivePersonaName(detail.name);
    };
    window.addEventListener('tricka4if-persona-change', onPersona);
    return () => {
      window.removeEventListener('tricka4if-persona-change', onPersona);
      if (enrollTimerRef.current) window.clearInterval(enrollTimerRef.current);
    };
  }, []);

  const applyAudioMode = async (mode: AudioOutputMode) => {
    setAudioMode(mode);
    try {
      localStorage.setItem(AUDIO_MODE_KEY, mode);
    } catch {
      // Ignore storage error
    }
    window.dispatchEvent(new CustomEvent('tricka4if-audio-mode', { detail: mode }));
    if (mode === 'headphone' && navigator.mediaDevices?.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const foundHp = devices.some((d) =>
          d.kind === 'audiooutput' && /headphone|headset|earbud|airpod|bluetooth/i.test(d.label || '')
        );
        setStatusMsg(
          foundHp
            ? 'Headphone Mode চালু (ডিভাইস শনাক্ত হয়েছে)।'
            : 'Headphone Mode চালু (কানে আরামদায়ক ভলিউম)।'
        );
        return;
      } catch {
        // Ignore device enumeration block
      }
    }
    setStatusMsg(
      mode === 'headphone'
        ? 'Headphone Mode চালু (স্মুথ ও ক্লিয়ার)।'
        : 'Speaker Loud Mode চালু (বুস্টেড ভলিউম)।'
    );
  };

  const toggleWakeLock = () => {
    const next = !wakeLock;
    setWakeLock(next);
    try {
      localStorage.setItem(WAKE_LOCK_KEY, String(next));
    } catch {
      // Ignore storage error
    }
    window.dispatchEvent(new CustomEvent('tricka4if-wake-lock', { detail: next }));
    setStatusMsg(
      next
        ? `Wake-Name Lock চালু — "${livePersonaName}" বা "শোনো" বলে শুরু করলে শুনবে।`
        : 'Wake-Name Lock বন্ধ করা হয়েছে।'
    );
  };

  const handleEnrollVoice = async () => {
    if (enrolling) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMsg('এই ব্রাউজারে মাইক্রোফোন API পাওয়া যায়নি।');
      return;
    }
    setEnrolling(true);
    setStatusMsg('৩ সেকেন্ড আপনার স্বাভাবিক গলায় বলুন: "হ্যালো, আমি রেডি"...');
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    const samples: number[] = [];
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const started = Date.now();
      await new Promise<void>((resolve) => {
        enrollTimerRef.current = window.setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          const hz = estimatePitchHz(buf, ctx!.sampleRate);
          if (hz) samples.push(hz);
          if (Date.now() - started >= 3000) {
            if (enrollTimerRef.current) window.clearInterval(enrollTimerRef.current);
            enrollTimerRef.current = null;
            resolve();
          }
        }, 80);
      });
      if (samples.length < 3) {
        setStatusMsg('ভয়েস যথেষ্ট স্পষ্ট পাওয়া যায়নি — আরেকবার একটু জোরে বলুন।');
        return;
      }
      const avgHz = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
      const profile: LocalVoiceProfile = {
        avgHz,
        minHz: Math.max(65, avgHz - 55),
        maxHz: Math.min(420, avgHz + 55),
        enrolledAt: new Date().toISOString(),
      };
      setVoiceProfile(profile);
      try {
        localStorage.setItem(VOICE_PROFILE_KEY, JSON.stringify(profile));
      } catch {
        // Ignore storage error
      }
      setStatusMsg(`আপনার ভয়েস প্রোফাইল সেভ হয়েছে (~${avgHz} Hz, শুধু ব্রাউজারে লোকাল)।`);
    } catch {
      setStatusMsg('মাইক্রোফোন পারমিশন পাওয়া যায়নি।');
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (ctx) ctx.close().catch(() => {});
      setEnrolling(false);
    }
  };

  const handleClearVoice = () => {
    setVoiceProfile(null);
    try {
      localStorage.removeItem(VOICE_PROFILE_KEY);
    } catch {
      // Ignore storage error
    }
    setStatusMsg('ভয়েস প্রোফাইল মুছে ফেলা হয়েছে।');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0B0F19]/90 px-2.5 py-1.5 text-[10.5px]">
      <div className="inline-flex overflow-hidden rounded-lg border border-white/[0.1] bg-[#060911]">
        <button
          type="button"
          onClick={() => void applyAudioMode('headphone')}
          className={`inline-flex items-center gap-1 px-2 py-1 font-semibold transition ${
            audioMode === 'headphone' ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Headphones className="h-3 w-3" />
          <span>Headphone</span>
        </button>
        <button
          type="button"
          onClick={() => void applyAudioMode('speaker')}
          className={`inline-flex items-center gap-1 px-2 py-1 font-semibold transition ${
            audioMode === 'speaker' ? 'bg-emerald-500/20 text-emerald-200' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Volume2 className="h-3 w-3" />
          <span>Loud</span>
        </button>
      </div>

      <button
        type="button"
        onClick={toggleWakeLock}
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition ${
          wakeLock
            ? 'border-amber-400/45 bg-amber-500/20 text-amber-200'
            : 'border-white/[0.1] bg-[#060911] text-slate-300 hover:text-white'
        }`}
        title="অন্য মানুষের কথা ইগনোর করতে নাম ধরে ডাকলে তবেই রেসপন্স করবে"
      >
        <ShieldCheck className="h-3 w-3" />
        <span>{wakeLock ? 'Wake-Lock ON' : 'Wake-Lock OFF'}</span>
      </button>

      <button
        type="button"
        disabled={enrolling}
        onClick={() => void handleEnrollVoice()}
        className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/35 bg-indigo-500/15 px-2 py-1 font-semibold text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
      >
        <Mic className="h-3 w-3" />
        <span>
          {enrolling
            ? 'রেকর্ড হচ্ছে...'
            : voiceProfile
              ? `My Voice (~${voiceProfile.avgHz}Hz)`
              : 'Enroll My Voice'}
        </span>
      </button>

      <button
        type="button"
        onClick={() => {
          const steps = [0.85, 1.0, 1.15, 1.3];
          const next = steps[(steps.indexOf(voiceSpeed) + 1) % steps.length];
          setVoiceSpeed(next);
          try {
            localStorage.setItem('tricka4if_voice_speed_v1', String(next));
          } catch {
            // Ignore storage error
          }
          window.dispatchEvent(new CustomEvent('tricka4if-voice-speed', { detail: next }));
          setStatusMsg(`ভয়েস স্পিড ${next}x সেট হয়েছে।`);
        }}
        title="টিউটরের কথা বলার স্পিড পরিবর্তন করুন"
        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#060911] px-2 py-1 font-mono-tabular font-semibold text-slate-200 hover:border-emerald-500/45 hover:text-emerald-200"
      >
        <span>{voiceSpeed}x</span>
      </button>

      {voiceProfile && (
        <button
          type="button"
          onClick={handleClearVoice}
          title="ভয়েস প্রোফাইল রিসেট"
          className="inline-flex items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}

      {statusMsg && <span className="truncate text-[10px] text-slate-400">{statusMsg}</span>}
    </div>
  );
};
