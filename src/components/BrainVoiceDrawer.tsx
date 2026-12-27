import React, { useState, useEffect } from 'react';
import {
  X,
  Brain,
  Volume2,
  Sparkles,
  BookOpen,
  FileDown,
  Lock,
  Unlock,
  RotateCw,
  RefreshCw,
  SlidersHorizontal,
  Camera,
  Check,
} from 'lucide-react';
import type { BrainConfig, GlobalModelMeta, MasterBrainId, TutorMode } from '../types';
import {
  TUTOR_PERSONAS,
  MAGIC_MODEL_FORMS,
  getPersonaById,
  type TutorPersonaId,
  type MagicModelFormId,
} from '../data/tutorPersonas';
import { MASTER_BRAIN_PRESETS } from '../data/brainPresets';
import { VoiceAudioControls } from './VoiceAudioControls';

interface BrainVoiceDrawerProps {
  open: boolean;
  onClose: () => void;
  mode: TutorMode;
  onModeChange: (m: TutorMode) => void;
  brainConfig: BrainConfig;
  savingBrain: boolean;
  onSaveBrainConfig: (next: BrainConfig) => void;
  onOpenCustomPrompt: () => void;
  onOpenClassSetup: () => void;
  voiceLang: string;
  onVoiceLangChange: (lang: string) => void;
  recognitionLangs: Array<{ code: string; label: string }>;
  cameraActive: boolean;
  onToggleCamera: () => void;
  onExportPdf: () => void;
  globalModelMeta: GlobalModelMeta | null;
  modelLocked: boolean;
  onToggleModelLock: () => void;
}

export const BrainVoiceDrawer: React.FC<BrainVoiceDrawerProps> = ({
  open,
  onClose,
  mode,
  onModeChange,
  brainConfig,
  savingBrain,
  onSaveBrainConfig,
  onOpenCustomPrompt,
  onOpenClassSetup,
  voiceLang,
  onVoiceLangChange,
  recognitionLangs,
  cameraActive,
  onToggleCamera,
  onExportPdf,
  globalModelMeta,
  modelLocked,
  onToggleModelLock,
}) => {
  const [selectedPersonaId, setSelectedPersonaId] = useState<TutorPersonaId>(() => {
    try {
      return getPersonaById(localStorage.getItem('tricka4if_selected_persona_v1')).id;
    } catch {
      return 'seraphina';
    }
  });

  const [hudTheme, setHudTheme] = useState<'jarvis' | 'stark'>(() => {
    try {
      return localStorage.getItem('tricka4if_hud_theme_v1') === 'stark' ? 'stark' : 'jarvis';
    } catch {
      return 'jarvis';
    }
  });

  const handleHudThemeChange = (next: 'jarvis' | 'stark') => {
    setHudTheme(next);
    document.documentElement.setAttribute('data-hud', next);
    try {
      localStorage.setItem('tricka4if_hud_theme_v1', next);
    } catch {
      // Ignore
    }
    window.dispatchEvent(new CustomEvent('tricka4if-hud-theme-change', { detail: next }));
  };

  const [selectedModelForm, setSelectedModelForm] = useState<string>(() => {
    if (globalModelMeta?.hasModel) return '__admin_glb__';
    try {
      return localStorage.getItem('tricka4if_magic_form_v1') || 'arcane_orb';
    } catch {
      return 'arcane_orb';
    }
  });

  useEffect(() => {
    if (open && globalModelMeta?.hasModel) {
      // Keep admin GLB selectable when present
      setSelectedModelForm((prev) => prev || '__admin_glb__');
    }
  }, [open, globalModelMeta?.hasModel]);

  if (!open) return null;

  const activePersona = getPersonaById(selectedPersonaId);
  const adminModelLocked = Boolean(globalModelMeta?.locked);
  const effectiveLocked = adminModelLocked || modelLocked;

  const handlePersonaChange = (nextId: TutorPersonaId) => {
    const nextPersona = getPersonaById(nextId);
    setSelectedPersonaId(nextId);
    try {
      localStorage.setItem('tricka4if_selected_persona_v1', nextId);
      localStorage.setItem('tricka4if_magic_form_v1', nextPersona.defaultMagicForm);
    } catch {
      // Ignore storage error
    }
    onModeChange(nextPersona.defaultBaseMode);
    window.dispatchEvent(new CustomEvent('tricka4if-persona-change', { detail: nextPersona }));
  };

  const handleModelFormChange = (raw: string) => {
    setSelectedModelForm(raw);
    if (raw !== '__admin_glb__') {
      try {
        localStorage.setItem('tricka4if_magic_form_v1', raw as MagicModelFormId);
      } catch {
        // Ignore storage error
      }
    }
    window.dispatchEvent(new CustomEvent('tricka4if-model-form-change', { detail: raw }));
  };

  const dispatchCameraAction = (action: 'rot_left' | 'rot_right' | 'rot_180' | 'reset') => {
    window.dispatchEvent(new CustomEvent('tricka4if-avatar-camera-action', { detail: action }));
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="ব্রেন, চরিত্র ও ভয়েস সেটিংস"
        className="relative z-10 flex h-full w-full max-w-[420px] flex-col border-l border-white/[0.1] bg-[#0B101C] shadow-2xl"
      >
        {/* Drawer Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-50">ব্রেন ও ভয়েস কন্ট্রোল</h2>
              <p className="text-[11px] text-slate-400">চরিত্র, অডিও, পড়ানোর ধরন ও 3D ক্যামেরা</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141A29] text-slate-300 hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* 0. JARVIS HUD Theme Mode */}
          <section className="space-y-2 rounded-2xl border p-3.5" style={{ borderColor: 'var(--hud-border)', background: 'rgba(0,0,0,0.38)' }}>
            <div className="flex items-center justify-between">
              <span className="font-display text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--hud-primary)' }}>
                HUD THEME MODE
              </span>
              <span className="font-mono-tabular text-[10px] text-slate-400">Live Switch</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleHudThemeChange('jarvis')}
                className={`rounded-xl px-3 py-2 font-display text-[11px] font-bold transition ${
                  hudTheme === 'jarvis'
                    ? 'hud-pill'
                    : 'border border-white/[0.1] bg-[#090D16] text-slate-400 hover:text-white'
                }`}
              >
                JARVIS CYAN
              </button>
              <button
                type="button"
                onClick={() => handleHudThemeChange('stark')}
                className={`rounded-xl px-3 py-2 font-display text-[11px] font-bold transition ${
                  hudTheme === 'stark'
                    ? 'hud-pill'
                    : 'border border-white/[0.1] bg-[#090D16] text-slate-400 hover:text-white'
                }`}
              >
                STARK GOLD
              </button>
            </div>
          </section>
          {/* 1. Persona & Mood */}
          <section className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#111726]/80 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                <span>১. টিউটরের চরিত্র ও মুড</span>
              </div>
              <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                {activePersona.moodBn}
              </span>
            </div>

            <select
              aria-label="Select Tutor Persona and Mood"
              value={selectedPersonaId}
              onChange={(e) => handlePersonaChange(e.target.value as TutorPersonaId)}
              className="w-full rounded-xl border border-white/[0.12] bg-[#090D16] px-3 py-2.5 text-xs font-semibold text-slate-100 outline-none focus:border-emerald-500/60"
            >
              {TUTOR_PERSONAS.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.name} — {tp.mood} ({tp.moodBn})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/[0.07] bg-[#080C15] p-1">
              {(
                [
                  { id: 'romantic', label: 'Romantic' },
                  { id: 'vodro', label: 'Polite' },
                  { id: 'strict', label: 'Strict' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onModeChange(item.id)}
                  className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    mode === item.id
                      ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/45'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {/* 2. Voice & Audio Controls */}
          <section className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#111726]/80 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
              <Volume2 className="h-3.5 w-3.5" />
              <span>২. ভয়েস ও অডিও সেটিংস</span>
            </div>

            <VoiceAudioControls activePersonaName={activePersona.name} />

            <div className="pt-1">
              <label className="block text-[11px] font-semibold text-slate-400">
                <span className="mb-1 block">ভয়েস রিকগনিশন ভাষা (মাইক)</span>
                <select
                  aria-label="Speech Recognition Language"
                  value={voiceLang}
                  onChange={(e) => onVoiceLangChange(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#090D16] px-3 py-2 text-xs font-medium text-slate-100 outline-none focus:border-cyan-500/60"
                >
                  {recognitionLangs.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-[#0B101C]">
                      {lang.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {/* 3. Teaching Brain & Class Tools */}
          <section className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#111726]/80 p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-purple-300">
              <Brain className="h-3.5 w-3.5" />
              <span>৩. পড়ানোর ধরন ও ক্লাস টুলস</span>
            </div>

            <div className="space-y-1.5">
              {MASTER_BRAIN_PRESETS.map((preset) => {
                const activeBrain = (brainConfig.masterPromptId || 'psychology_buddy') === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={savingBrain}
                    onClick={() => {
                      onSaveBrainConfig({
                        ...brainConfig,
                        masterPromptId: preset.id as MasterBrainId,
                        teachingDepth: preset.recommendedDepth,
                        humorLevel: preset.recommendedHumor,
                        movementStyle: preset.recommendedMovement,
                      });
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                      activeBrain
                        ? 'border-purple-400/45 bg-purple-500/18 text-purple-100'
                        : 'border-white/[0.06] bg-[#090D16] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{preset.name}</div>
                      <div className="truncate text-[10.5px] text-slate-400">{preset.specialistRole}</div>
                    </div>
                    {activeBrain && <Check className="h-3.5 w-3.5 shrink-0 text-purple-300" />}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenClassSetup();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3 py-2 text-[11.5px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>বিষয় ও রিসেট</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCustomPrompt();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/35 bg-purple-500/12 px-3 py-2 text-[11.5px] font-semibold text-purple-200 hover:bg-purple-500/20"
              >
                <Brain className="h-3.5 w-3.5" />
                <span>কাস্টম প্রম্পট</span>
              </button>
              <button
                type="button"
                onClick={onToggleCamera}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-semibold ${
                  cameraActive
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/[0.1] bg-[#090D16] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{cameraActive ? 'ক্যামেরা চালু' : 'ফোকাস ক্যামেরা'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onExportPdf();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-[11.5px] font-semibold text-amber-200 hover:bg-amber-500/20"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </section>

          {/* 4. 3D Stage & Camera */}
          <section className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#111726]/80 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">৪. 3D মডেল ও ক্যামেরা</span>
              <button
                type="button"
                disabled={adminModelLocked}
                onClick={onToggleModelLock}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold disabled:opacity-60 ${
                  effectiveLocked
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    : 'border-white/[0.1] bg-[#090D16] text-slate-300'
                }`}
              >
                {effectiveLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                <span>{adminModelLocked ? 'Admin Locked' : effectiveLocked ? 'Locked' : 'Unlocked'}</span>
              </button>
            </div>

            <select
              aria-label="Select 3D Model Form"
              value={selectedModelForm}
              onChange={(e) => handleModelFormChange(e.target.value)}
              className="w-full rounded-xl border border-white/[0.12] bg-[#090D16] px-3 py-2 text-xs font-medium text-cyan-200 outline-none focus:border-cyan-500/60"
            >
              {globalModelMeta?.hasModel && <option value="__admin_glb__">প্রিমিয়াম 3D অবতার (ডিফল্ট)</option>}
              {MAGIC_MODEL_FORMS.map((mf) => (
                <option key={mf.id} value={mf.id}>
                  {mf.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={effectiveLocked}
                onClick={() => dispatchCameraAction('rot_left')}
                className="rounded-xl border border-white/[0.1] bg-[#090D16] py-2 font-mono-tabular text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              >
                -90°
              </button>
              <button
                type="button"
                disabled={effectiveLocked}
                onClick={() => dispatchCameraAction('rot_right')}
                className="rounded-xl border border-white/[0.1] bg-[#090D16] py-2 font-mono-tabular text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              >
                +90°
              </button>
              <button
                type="button"
                disabled={effectiveLocked}
                onClick={() => dispatchCameraAction('rot_180')}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-[#090D16] py-2 font-mono-tabular text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              >
                <RotateCw className="h-3 w-3" />
                <span>180°</span>
              </button>
              <button
                type="button"
                disabled={effectiveLocked}
                onClick={() => dispatchCameraAction('reset')}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/[0.1] bg-[#090D16] py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/[0.06] disabled:opacity-40"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
