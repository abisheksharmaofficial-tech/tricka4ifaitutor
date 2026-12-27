import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { ProviderEntry, ProviderQuotaInfo, ProviderType } from '../types';

interface ApiSettingsModalProps {
  open: boolean;
  mode?: 'admin' | 'student';
  initialProviders: ProviderEntry[];
  authHeaders?: Record<string, string>;
  onClose: () => void;
  onSaved: (providers: ProviderEntry[], activeProviderId: string | null) => void;
}

interface ProviderTemplate {
  id: string;
  label: string;
  name: string;
  type: ProviderType;
  baseUrl: string;
  model: string;
  presetModels: string[];
}

const PROVIDER_TEMPLATES: ProviderTemplate[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    name: 'Google Gemini (Native)',
    type: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    model: 'gemini-flash-latest',
    presetModels: [
      'gemini-flash-latest',
      'gemini-flash-lite-latest',
      'gemini-3.1-flash-lite',
      'gemini-3-flash-preview',
      'gemini-pro-latest',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
    ],
  },
  {
    id: 'groq',
    label: 'Groq Free',
    name: 'Groq (Ultra-Fast)',
    type: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    presetModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b'],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    name: 'OpenRouter',
    type: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    presetModels: ['meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen-2.5-72b-instruct:free'],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    name: 'OpenAI GPT',
    type: 'openai',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    presetModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    name: 'Anthropic Claude',
    type: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    model: 'claude-3-5-sonnet-latest',
    presetModels: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    name: 'DeepSeek',
    type: 'openai',
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    model: 'deepseek-chat',
    presetModels: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    name: 'xAI Grok',
    type: 'openai',
    baseUrl: 'https://api.x.ai/v1/chat/completions',
    model: 'grok-3-mini',
    presetModels: ['grok-3-mini', 'grok-3', 'grok-2-latest'],
  },
  {
    id: 'custom',
    label: 'Custom HTTPS',
    name: 'Custom Compatible API',
    type: 'openai',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    presetModels: ['gpt-4o-mini'],
  },
];

const ASCII_REGEX = /^[\x21-\x7E]*$/;
const CURL_OR_HEADER_REGEX = /(?:curl\s+|https?:\/\/|x-goog-api-key|x-api-key|authorization\s*:)/i;

function formatCompactExpiry(expiresAt: string | null | undefined): string {
  if (!expiresAt) return 'নির্দিষ্ট মেয়াদ তারিখ নেই (লাইভ স্ট্যাটাস নির্ভর)';
  const d = new Date(expiresAt);
  if (Number.isNaN(d.getTime())) return 'নির্দিষ্ট মেয়াদ তারিখ নেই';
  const diffDays = Math.ceil((d.getTime() - Date.now()) / 86_400_000);
  const formatted = d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  if (diffDays <= 0) return `মেয়াদ শেষ (${formatted})`;
  return `${formatted} (${diffDays} দিন বাকি)`;
}

export const ApiSettingsModal: React.FC<ApiSettingsModalProps> = ({
  open,
  mode = 'admin',
  initialProviders,
  authHeaders = {},
  onClose,
  onSaved,
}) => {
  const isStudentMode = mode === 'student';

  const [providers, setProviders] = useState<ProviderEntry[]>(() =>
    initialProviders.map((p) => ({ ...p, draftKey: '' }))
  );
  const [visibleKeys, setVisibleKeys] = useState<Record<string, boolean>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [successBanner, setSuccessBanner] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Student Single & Unlimited Bulk Import state
  const [studentTab, setStudentTab] = useState<'single' | 'bulk'>('single');
  const [showAdvancedStudent, setShowAdvancedStudent] = useState(false);
  const [newName, setNewName] = useState<string>('');
  const [newType, setNewType] = useState<ProviderType>('gemini');
  const [newBaseUrl, setNewBaseUrl] = useState<string>('');
  const [newModel, setNewModel] = useState<string>('');
  const [newApiKey, setNewApiKey] = useState<string>('');
  const [showNewKey, setShowNewKey] = useState(false);
  const [addingSingle, setAddingSingle] = useState(false);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const savedCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Auto-detect + live model discovery state
  const [inspectingKey, setInspectingKey] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [detectedBadge, setDetectedBadge] = useState<string>('');
  const [detectedQuotaPreview, setDetectedQuotaPreview] = useState<ProviderQuotaInfo | null>(null);
  const [adminCustomModelMap, setAdminCustomModelMap] = useState<Record<string, boolean>>({});
  const lastInspectedInputRef = useRef<string>('');

  const [bulkKeysText, setBulkKeysText] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<{
    addedCount: number;
    duplicateCount: number;
    invalidCount: number;
    results: Array<{ maskedKey: string; status: string; reason?: string }>;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setProviders(initialProviders.map((p) => ({ ...p, draftKey: '' })));
    setErrorBanner('');
    setSuccessBanner('');
    setBulkSummary(null);
    setDiscoveredModels([]);
    setDetectedBadge('');
    setDetectedQuotaPreview(null);
    setShowAdvancedStudent(false);
    setLastAddedId(null);
    lastInspectedInputRef.current = '';
  }, [open, initialProviders]);

  const inspectApiKeyInput = useCallback(
    async (rawInput: string, opts: { silent?: boolean } = {}) => {
      const trimmed = rawInput.trim();
      if (!trimmed || trimmed.length < 8) {
        if (!opts.silent) {
          setErrorBanner('অটো-ডিটেক্ট করতে সঠিক API Key বা cURL কমান্ড পেস্ট করুন।');
        }
        return;
      }

      setInspectingKey(true);
      if (!opts.silent) {
        setErrorBanner('');
        setSuccessBanner('');
      }

      try {
        const res = await fetch('/api/providers/inspect', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({
            apiKey: trimmed,
            type: newType,
            baseUrl: newBaseUrl.trim() || undefined,
            model: newModel.trim() || undefined,
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          providerId?: string;
          providerName?: string;
          type?: ProviderType;
          baseUrl?: string;
          extractedKey?: string;
          models?: string[];
          totalModels?: number;
          recommendedModel?: string;
          latencyMs?: number | null;
          quotaInfo?: ProviderQuotaInfo | null;
          error?: string;
          detail?: string;
        };

        if (!res.ok) {
          if (!opts.silent) {
            setErrorBanner(data.detail || 'API Key বিশ্লেষণ করা যায়নি।');
          }
          return;
        }

        if (data.type) setNewType(data.type);
        if (data.baseUrl) setNewBaseUrl(data.baseUrl);
        if (data.providerName) setNewName(data.providerName);
        setDetectedQuotaPreview(data.quotaInfo || null);

        if (data.extractedKey && data.extractedKey !== trimmed) {
          lastInspectedInputRef.current = data.extractedKey;
          setNewApiKey(data.extractedKey);
        } else {
          lastInspectedInputRef.current = trimmed;
        }

        const modelsList = Array.isArray(data.models) ? data.models : [];
        setDiscoveredModels(modelsList);
        if (data.recommendedModel) {
          setNewModel(data.recommendedModel);
        } else if (modelsList[0]) {
          setNewModel(modelsList[0]);
        }

        const totalCount = data.totalModels ?? modelsList.length;
        const badgeText =
          totalCount > 0
            ? `${data.providerName || 'AI Provider'} · ${totalCount}টি আসল সক্রিয় মডেল${
                typeof data.latencyMs === 'number' ? ` · ${data.latencyMs}ms` : ''
              }`
            : `${data.providerName || 'AI Provider'} শনাক্ত হয়েছে · সেভ করলে লাইভ মডেল যাচাই হবে`;
        setDetectedBadge(badgeText);

        if (!opts.silent) {
          if (data.ok && totalCount > 0) {
            setSuccessBanner(`অটো-ডিটেক্ট সফল: ${badgeText}। এখন "যাচাই ও সেভ করুন" ক্লিক করুন।`);
          } else {
            setSuccessBanner('প্রোভাইডার শনাক্ত হয়েছে; এখন "যাচাই ও সেভ করুন" ক্লিক করলে লাইভ প্রোবে আসল মডেল নিচে সেভ হবে।');
          }
        }
      } catch (err) {
        if (!opts.silent) {
          setErrorBanner(err instanceof Error ? err.message : 'অটো-ডিটেক্ট ব্যর্থ হয়েছে।');
        }
      } finally {
        setInspectingKey(false);
      }
    },
    [authHeaders, newType, newBaseUrl, newModel]
  );

  // Auto-inspect pasted key or cURL command in Student Single mode
  useEffect(() => {
    if (!open || !isStudentMode || studentTab !== 'single') return;
    const trimmed = newApiKey.trim();
    if (!trimmed) {
      setDetectedBadge('');
      setDiscoveredModels([]);
      setDetectedQuotaPreview(null);
      lastInspectedInputRef.current = '';
      return;
    }
    const looksLikeInspectable =
      trimmed.length >= 20 || CURL_OR_HEADER_REGEX.test(trimmed);
    if (!looksLikeInspectable || trimmed === lastInspectedInputRef.current) return;

    const timer = window.setTimeout(() => {
      void inspectApiKeyInput(trimmed, { silent: true });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [open, isStudentMode, studentTab, newApiKey, inspectApiKeyInput]);

  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return providers;
    return providers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        (p.maskedKey || '').toLowerCase().includes(q)
    );
  }, [providers, searchQuery]);

  if (!open) return null;

  // ========================== ADMIN CONFIG HANDLERS ==========================
  const updateProviderField = <K extends keyof ProviderEntry>(
    index: number,
    field: K,
    value: ProviderEntry[K]
  ) => {
    setProviders((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const moveAdminProvider = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= providers.length) return;
    const next = [...providers];
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    setProviders(next);
  };

  const addAdminProvider = (templateId = 'gemini') => {
    const tpl = PROVIDER_TEMPLATES.find((t) => t.id === templateId) || PROVIDER_TEMPLATES[0];
    setProviders((prev) => [
      ...prev,
      {
        id: `${tpl.id}-${Date.now()}`,
        name: tpl.name,
        type: tpl.type,
        baseUrl: tpl.baseUrl,
        maskedKey: '',
        hasKey: false,
        model: tpl.model,
        presetModels: tpl.presetModels,
        enabled: true,
        priority: prev.length + 1,
        verified: false,
        usageCount: 0,
        lastLatencyMs: null,
        lastStatus: 'Idle',
        lastError: '',
        draftKey: '',
      },
    ]);
  };

  const removeAdminProvider = (index: number) => {
    if (providers.length <= 1) return;
    setProviders((prev) => prev.filter((_, i) => i !== index));
  };

  const testAdminConnection = async (index: number) => {
    const p = providers[index];
    setErrorBanner('');
    setSuccessBanner('');

    const trimmedDraft = p.draftKey?.trim() || '';
    if (trimmedDraft && !CURL_OR_HEADER_REGEX.test(trimmedDraft) && !ASCII_REGEX.test(trimmedDraft)) {
      setErrorBanner(`Invalid character or whitespace detected in API key for ${p.name}.`);
      return;
    }

    setTestingId(p.id);
    try {
      const res = await fetch('/api/config/test', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          id: p.id,
          name: p.name,
          type: p.type,
          baseUrl: p.baseUrl,
          model: p.model,
          apiKey: trimmedDraft || undefined,
        }),
      });
      const result = (await res.json()) as {
        ok: boolean;
        status: string;
        latencyMs: number | null;
        error?: string;
        detectedType?: ProviderType;
        detectedBaseUrl?: string;
        model?: string;
        presetModels?: string[];
      };
      setProviders((prev) =>
        prev.map((item, idx) =>
          idx === index
            ? {
                ...item,
                verified: result.ok ? true : item.verified,
                type: result.ok && result.detectedType ? result.detectedType : item.type,
                baseUrl: result.ok && result.detectedBaseUrl ? result.detectedBaseUrl : item.baseUrl,
                model: result.ok && result.model ? result.model : item.model,
                presetModels:
                  result.presetModels && result.presetModels.length > 0
                    ? result.presetModels
                    : item.presetModels,
                lastStatus: result.status || (result.ok ? 'Live' : 'Error'),
                lastLatencyMs: result.latencyMs,
                lastError: result.error || '',
              }
            : item
        )
      );
      if (result.ok) {
        const count = result.presetModels?.length || 0;
        setSuccessBanner(
          `${p.name} লাইভ কানেক্টেড (${result.model || p.model}${count ? ` · ${count}টি সক্রিয় মডেল` : ''} · ${result.latencyMs ?? '--'}ms)।`
        );
      }
    } catch (err) {
      setProviders((prev) =>
        prev.map((item, idx) =>
          idx === index
            ? {
                ...item,
                lastStatus: 'Error',
                lastLatencyMs: null,
                lastError: err instanceof Error ? err.message : 'Test failed',
              }
            : item
        )
      );
    } finally {
      setTestingId(null);
    }
  };

  const inspectAdminProvider = async (index: number) => {
    const p = providers[index];
    const trimmedDraft = p.draftKey?.trim() || '';
    if (!trimmedDraft) {
      setErrorBanner('অটো-ডিটেক্ট করতে আগে নতুন API Key অথবা cURL কমান্ড পেস্ট করুন।');
      return;
    }
    setTestingId(p.id);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const res = await fetch('/api/providers/inspect', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          apiKey: trimmedDraft,
          type: p.type,
          baseUrl: p.baseUrl,
          model: p.model,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        providerName?: string;
        type?: ProviderType;
        baseUrl?: string;
        extractedKey?: string;
        models?: string[];
        recommendedModel?: string;
        latencyMs?: number | null;
        detail?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorBanner(data.detail || 'API Key বিশ্লেষণ করা যায়নি।');
        return;
      }
      setProviders((prev) =>
        prev.map((item, idx) =>
          idx === index
            ? {
                ...item,
                name: data.providerName || item.name,
                type: data.type || item.type,
                baseUrl: data.baseUrl || item.baseUrl,
                draftKey: data.extractedKey || item.draftKey,
                model: data.recommendedModel || data.models?.[0] || item.model,
                presetModels: data.models && data.models.length > 0 ? data.models : item.presetModels,
              }
            : item
        )
      );
      if (data.ok) {
        setSuccessBanner(
          `অটো-ডিটেক্ট: ${data.providerName} · ${data.models?.length || 0}টি সক্রিয় মডেল লোড হয়েছে।`
        );
      } else {
        setErrorBanner(data.error || 'মডেল তালিকা পাওয়া যায়নি।');
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'অটো-ডিটেক্ট ব্যর্থ হয়েছে।');
    } finally {
      setTestingId(null);
    }
  };

  const handleAdminSave = async () => {
    setErrorBanner('');
    for (const p of providers) {
      const trimmedDraft = p.draftKey?.trim() || '';
      if (trimmedDraft && !CURL_OR_HEADER_REGEX.test(trimmedDraft) && !ASCII_REGEX.test(trimmedDraft)) {
        setErrorBanner(`Invalid characters or spaces in API key for ${p.name}.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        providers: providers.map((p, idx) => ({
          id: p.id,
          name: p.name,
          type: p.type,
          baseUrl: p.baseUrl,
          apiKey: p.draftKey?.trim() ? p.draftKey.trim() : null,
          keepExistingKey: !p.draftKey?.trim(),
          model: p.model,
          presetModels: p.presetModels || [],
          enabled: p.enabled,
          priority: idx + 1,
        })),
      };

      const res = await fetch('/api/config', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to save configuration');
      }
      onSaved(data.providers, data.activeProviderId);
      onClose();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save API configuration');
    } finally {
      setSaving(false);
    }
  };

  // ========================== STUDENT SELF-SERVICE HANDLERS ==========================
  const syncStudentProviders = (nextList: ProviderEntry[]) => {
    setProviders(nextList);
    onSaved(nextList, nextList.find((p) => p.enabled)?.id || null);
  };

  const handleStudentAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    setSuccessBanner('');
    const trimmedKey = newApiKey.trim();
    const isCurlLike = CURL_OR_HEADER_REGEX.test(trimmedKey);
    if (!trimmedKey || trimmedKey.length < 8 || (!isCurlLike && !ASCII_REGEX.test(trimmedKey))) {
      setErrorBanner('সঠিক API Key (কমপক্ষে ৮ অক্ষর) অথবা পূর্ণাঙ্গ cURL কমান্ড দিন।');
      return;
    }

    setAddingSingle(true);
    try {
      const payload: Record<string, unknown> = { apiKey: trimmedKey };
      if (newName.trim()) payload.name = newName.trim();
      if (newBaseUrl.trim()) {
        payload.baseUrl = newBaseUrl.trim();
        payload.type = newType;
      }
      if (newModel.trim()) payload.model = newModel.trim();

      const res = await fetch('/api/student/providers', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'API Key যাচাই করা যায়নি।');
      }
      syncStudentProviders(data.providers || []);
      setNewApiKey('');
      setNewName('');
      setNewBaseUrl('');
      setNewModel('');
      setDiscoveredModels([]);
      setDetectedBadge('');
      setDetectedQuotaPreview(null);
      setShowAdvancedStudent(false);
      lastInspectedInputRef.current = '';

      const addedId = data.added?.id || null;
      setLastAddedId(addedId);
      if (addedId) {
        window.setTimeout(() => {
          savedCardRefs.current[addedId]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      }

      const addedModelCount = Array.isArray(data.added?.presetModels) ? data.added.presetModels.length : 0;
      setSuccessBanner(
        `অটো-ডিটেক্ট ও সেভ সম্পন্ন (${data.added?.name || 'AI Provider'} · ${data.added?.model || ''}${
          addedModelCount ? ` · ${addedModelCount}টি আসল মডেল` : ''
        } · ${data.added?.lastLatencyMs ?? '--'}ms) — নিচের তালিকা থেকে মডেল বা মেয়াদ/লিমিট দেখুন।`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'API Key যুক্ত করা যায়নি।');
    } finally {
      setAddingSingle(false);
    }
  };

  const handleStudentBulkImport = async () => {
    setErrorBanner('');
    setSuccessBanner('');
    setBulkSummary(null);

    const parsedKeys = bulkKeysText
      .split(/[\r\n,]+/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (parsedKeys.length === 0) {
      setErrorBanner('প্রতি লাইনে অন্তত ১টি করে API Key পেস্ট করুন (যত ইচ্ছা যুক্ত করতে পারবেন)।');
      return;
    }

    setBulkImporting(true);
    try {
      let totalAdded = 0;
      let totalDuplicate = 0;
      let totalInvalid = 0;
      const combinedResults: Array<{ maskedKey: string; status: string; reason?: string }> = [];
      let latestList: ProviderEntry[] = providers;

      for (let i = 0; i < parsedKeys.length; i += 100) {
        const batchKeys = parsedKeys.slice(i, i + 100);
        const entries = batchKeys.map((apiKey) => ({
          apiKey,
          ...(newBaseUrl.trim() ? { baseUrl: newBaseUrl.trim(), type: newType } : {}),
        }));
        const res = await fetch('/api/student/providers/bulk', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', ...authHeaders },
          body: JSON.stringify({ entries }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || 'বাল্ক ইমপোর্ট ব্যর্থ হয়েছে।');
        }
        totalAdded += Number(data.addedCount || 0);
        totalDuplicate += Number(data.duplicateCount || 0);
        totalInvalid += Number(data.invalidCount || 0);
        if (Array.isArray(data.results)) combinedResults.push(...data.results);
        if (Array.isArray(data.providers)) latestList = data.providers;
      }

      syncStudentProviders(latestList);
      setBulkSummary({
        addedCount: totalAdded,
        duplicateCount: totalDuplicate,
        invalidCount: totalInvalid,
        results: combinedResults.slice(0, 30),
      });
      if (totalAdded > 0) {
        setBulkKeysText('');
        setSuccessBanner(
          `মোট ${totalAdded}টি ভেরিফায়েড API Key যুক্ত হয়েছে (ডুপ্লিকেট বাদ: ${totalDuplicate}, বাতিল: ${totalInvalid})।`
        );
      } else {
        setErrorBanner(
          `কোনো নতুন বৈধ Key যুক্ত হয়নি (ডুপ্লিকেট: ${totalDuplicate}, অকার্যকর/ভুল: ${totalInvalid})।`
        );
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'বাল্ক ইমপোর্ট করা যায়নি।');
    } finally {
      setBulkImporting(false);
    }
  };

  const handleStudentToggleOrMove = async (
    providerId: string,
    payload: { enabled?: boolean; direction?: 'up' | 'down'; model?: string }
  ) => {
    setMutatingId(providerId);
    setErrorBanner('');
    try {
      const res = await fetch(`/api/student/providers/${encodeURIComponent(providerId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'আপডেট ব্যর্থ হয়েছে।');
      syncStudentProviders(data.providers || []);
      if (payload.model) {
        setSuccessBanner(`মডেল পরিবর্তন করে "${payload.model}" সেট করা হয়েছে।`);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setMutatingId(null);
    }
  };

  const handleStudentDelete = async (providerId: string) => {
    setMutatingId(providerId);
    setErrorBanner('');
    try {
      const res = await fetch(`/api/student/providers/${encodeURIComponent(providerId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { ...authHeaders },
      });
      if (res.status === 404) {
        // Stale key no longer on server — remove cleanly from UI state
        syncStudentProviders(providers.filter((item) => item.id !== providerId));
        setSuccessBanner('পুরোনো API Key তালিকা থেকে মুছে ফেলা হয়েছে।');
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'মুছে ফেলা যায়নি।');
      syncStudentProviders(data.providers || []);
      setSuccessBanner('API Key সফলভাবে মুছে ফেলা হয়েছে।');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'মুছে ফেলা যায়নি।');
    } finally {
      setMutatingId(null);
    }
  };

  const handleStudentRetest = async (providerId: string) => {
    setTestingId(providerId);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const res = await fetch('/api/student/providers/test', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ providerId }),
      });
      const data = await res.json();
      if (Array.isArray(data.providers)) {
        syncStudentProviders(data.providers);
      }
      if (data.ok) {
        const count = Array.isArray(data.discoveredModels) ? data.discoveredModels.length : 0;
        setSuccessBanner(
          `লাইভ যাচাই ও লিমিট রিফ্রেশ সফল (${data.model || 'Active'}${
            count ? ` · ${count}টি আসল মডেল` : ''
          } · ${data.latencyMs ?? '--'}ms)।`
        );
      } else {
        setErrorBanner(data.error || 'এই API Key-তে কানেকশন পাওয়া যায়নি।');
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'টেস্ট ব্যর্থ হয়েছে।');
    } finally {
      setTestingId(null);
    }
  };

  const activeCount = providers.filter((p) => p.enabled).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-modal-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#101521]/95 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              <h2 id="api-modal-heading" className="font-display text-base font-bold text-slate-100 sm:text-lg">
                {isStudentMode
                  ? 'আমার আনলিমিটেড AI API কানেক্ট'
                  : 'Enterprise Multi-Provider API Settings'}
              </h2>
              <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-300">
                {activeCount} / {providers.length} সক্রিয়
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {isStudentMode
                ? 'Google Gemini বা যেকোনো AI API যুক্ত করুন (৫, ১০, ২০, ৫০ বা আনলিমিটেড)। প্রতিটি Key লাইভ যাচাই হয়ে অটো-ফেইলওভারসহ কাজ করবে এবং রিসেট করলেও মুছবে না।'
                : 'গ্লোবাল সার্ভার API Key সেট করুন (Google Gemini, Groq, Anthropic, OpenAI-Compatible)। ইউজারের নিজস্ব API না থাকলে এগুলো অটো ব্যবহৃত হবে।'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-glossy inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#161C2C] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#1E263A]"
          >
            <X className="h-3.5 w-3.5" />
            <span>বন্ধ করুন</span>
          </button>
        </div>

        {errorBanner && (
          <div className="mx-5 mt-3 flex items-start gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200 sm:mx-6">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <span>{errorBanner}</span>
          </div>
        )}

        {successBanner && (
          <div className="mx-5 mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200 sm:mx-6">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{successBanner}</span>
          </div>
        )}

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
          {/* STUDENT MODE: 1-STEP AUTO-DETECT & SAVE -> DROPS DOWN TO SAVED LIST */}
          {isStudentMode && (
            <div className="rounded-2xl border border-emerald-500/25 bg-[#090D16] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0D1320] p-1">
                  <button
                    type="button"
                    onClick={() => setStudentTab('single')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      studentTab === 'single'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    একক API যুক্ত করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentTab('bulk')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      studentTab === 'bulk'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>বাল্ক ইমপোর্ট</span>
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>অটো-ডিটেক্ট · শুধুমাত্র আপনার ব্যক্তিগত অ্যাকাউন্ট</span>
                </span>
              </div>

              {studentTab === 'single' ? (
                <form onSubmit={handleStudentAddSingle} className="space-y-3">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1.5">
                      <span className="text-[11px] font-medium text-slate-300">
                        যেকোনো API Key বা cURL পেস্ট করুন (অটো-ডিটেক্ট হয়ে নিচে সেভ হবে)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type={showNewKey ? 'text' : 'password'}
                          value={newApiKey}
                          onChange={(e) => setNewApiKey(e.target.value)}
                          placeholder="AIza... / AQ.... / gsk_... / sk-or-... / sk-ant-... বা cURL পেস্ট করুন"
                          className="w-full rounded-xl border border-white/[0.1] bg-[#0D111A] px-3 py-2.5 font-mono-tabular text-xs text-slate-100 outline-none focus:border-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewKey((v) => !v)}
                          className="rounded-xl border border-white/[0.08] bg-[#141925] p-2.5 text-slate-300 hover:bg-[#1D2536]"
                          aria-label={showNewKey ? 'Hide key' : 'Show key'}
                        >
                          {showNewKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          disabled={inspectingKey || !newApiKey.trim()}
                          onClick={() => void inspectApiKeyInput(newApiKey, { silent: false })}
                          title="প্রোভাইডার অটো-ডিটেক্ট করুন"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/15 px-3 py-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
                        >
                          {inspectingKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Wand2 className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden md:inline">
                            {inspectingKey ? 'শনাক্ত হচ্ছে...' : 'অটো-ডিটেক্ট'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={addingSingle}
                      className="btn-glossy btn-primary-neon inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {addingSingle ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      <span>{addingSingle ? 'লাইভ যাচাই হচ্ছে...' : 'যাচাই ও সেভ করুন'}</span>
                    </button>
                  </div>

                  {detectedBadge && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-200">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                        <span>{detectedBadge}</span>
                      </span>
                      {discoveredModels.length > 0 && (
                        <span className="font-mono-tabular text-[10px] text-emerald-300">
                          ডিফল্ট লাইভ মডেল: {newModel || discoveredModels[0]}
                        </span>
                      )}
                      {detectedQuotaPreview?.creditRemaining !== null &&
                        detectedQuotaPreview?.creditRemaining !== undefined && (
                          <span className="font-mono-tabular text-[10px] text-amber-200">
                            ব্যালেন্স: {detectedQuotaPreview.creditRemaining.toFixed(2)}{' '}
                            {detectedQuotaPreview.creditCurrency || 'USD'}
                          </span>
                        )}
                    </div>
                  )}

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedStudent((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-slate-200"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      <span>
                        {showAdvancedStudent
                          ? 'কাস্টম Endpoint / নাম লুকান'
                          : 'কাস্টম প্রাইভেট Endpoint / নাম দিতে চাইলে এখানে ক্লিক করুন (ঐচ্ছিক)'}
                      </span>
                    </button>

                    {showAdvancedStudent && (
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 rounded-xl border border-white/[0.06] bg-[#060910] p-3 sm:grid-cols-3">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">প্রোভাইডার প্রোটোকল</span>
                          <select
                            value={newType}
                            onChange={(e) => setNewType(e.target.value as ProviderType)}
                            className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                          >
                            <option value="gemini">Google Gemini (Native)</option>
                            <option value="openai">OpenAI / Groq / OpenRouter / Grok</option>
                            <option value="anthropic">Anthropic Claude</option>
                          </select>
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">কাস্টম নাম (ঐচ্ছিক)</span>
                          <input
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="স্বয়ংক্রিয় নাম ব্যবহৃত হবে"
                            className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-slate-400">কাস্টম HTTPS URL (ঐচ্ছিক)</span>
                          <input
                            value={newBaseUrl}
                            onChange={(e) => setNewBaseUrl(e.target.value)}
                            placeholder="https://..."
                            className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 font-mono-tabular text-[11px] text-slate-100 outline-none focus:border-emerald-500"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                </form>
              ) : (
                <div className="space-y-2.5">
                  <textarea
                    rows={4}
                    value={bulkKeysText}
                    onChange={(e) => setBulkKeysText(e.target.value)}
                    placeholder="প্রতি লাইনে ১টি করে আপনার যেকোনো প্রোভাইডারের API Key পেস্ট করুন (অটো-ডিটেক্ট হবে)..."
                    className="w-full rounded-xl border border-white/[0.1] bg-[#0D111A] p-3 font-mono-tabular text-xs text-slate-100 outline-none focus:border-cyan-400"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      প্রতিটি Key অটো-ডিটেক্ট ও লাইভ টেস্ট করে ডুপ্লিকেট বাদ দিয়ে নিচে সংরক্ষণ করা হবে।
                    </span>
                    <button
                      type="button"
                      disabled={bulkImporting}
                      onClick={() => void handleStudentBulkImport()}
                      className="btn-glossy inline-flex items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                    >
                      {bulkImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      <span>{bulkImporting ? 'বাল্ক যাচাই হচ্ছে...' : 'সবগুলো যাচাই ও সেভ করুন'}</span>
                    </button>
                  </div>

                  {bulkSummary && (
                    <div className="rounded-xl border border-white/[0.08] bg-[#0C101B] p-3 text-[11px] space-y-1.5">
                      <div className="flex flex-wrap items-center gap-3 font-semibold">
                        <span className="text-emerald-300">যুক্ত: {bulkSummary.addedCount}</span>
                        <span className="text-amber-300">ডুপ্লিকেট বাদ: {bulkSummary.duplicateCount}</span>
                        <span className="text-rose-300">বাতিল/ভুল: {bulkSummary.invalidCount}</span>
                      </div>
                      {bulkSummary.results.some((r) => r.status !== 'added') && (
                        <div className="max-h-24 space-y-1 overflow-y-auto text-slate-400">
                          {bulkSummary.results
                            .filter((r) => r.status !== 'added')
                            .map((r, i) => (
                              <div key={i} className="truncate font-mono-tabular">
                                • {r.maskedKey} — {r.reason || r.status}
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SAVED KEYS SECTION HEADER + SEARCH */}
          {isStudentMode && providers.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-100">
                  সংরক্ষিত API Keys ({providers.length})
                </span>
                <span className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] text-cyan-200">
                  কেবল আসল যাচাইকৃত মডেল ও মেয়াদ/লিমিট
                </span>
              </div>
              {providers.length > 4 && (
                <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-1.5">
                  <Search className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="নাম, মডেল বা টাইপ..."
                    className="w-36 sm:w-48 bg-transparent text-xs text-slate-100 outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {!isStudentMode && providers.length > 5 && (
            <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0A0D14] px-3 py-2">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="নাম, মডেল বা টাইপ দিয়ে সার্চ করুন..."
                className="w-full bg-transparent text-xs text-slate-100 outline-none"
              />
            </div>
          )}

          {/* PROVIDER LIST */}
          <div className="space-y-3">
            {filteredProviders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#0A0D14]/60 p-6 text-center text-xs text-slate-400">
                {isStudentMode
                  ? 'এখনো কোনো নিজস্ব API Key যুক্ত করা হয়নি। উপরে আপনার যেকোনো AI API Key পেস্ট করলেই অটো-ডিটেক্ট হয়ে এখানে নিচে সেভ হবে।'
                  : 'কোনো প্রোভাইডার পাওয়া যায়নি।'}
              </div>
            ) : (
              filteredProviders.map((p, visibleIdx) => {
                const realIdx = providers.findIndex((item) => item.id === p.id);
                const isLive = p.lastStatus === 'Live';
                const isErr = p.lastStatus === 'Error';
                const showPlain = Boolean(visibleKeys[p.id]);
                const isNewlySaved = lastAddedId === p.id;
                const qInfo = p.quotaInfo || null;
                const quotaStatusBadge =
                  qInfo?.status === 'expired'
                    ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                    : qInfo?.status === 'limited'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                      : qInfo?.status === 'valid' || isLive
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/[0.1] bg-white/[0.04] text-slate-300';

                const reqPct =
                  qInfo &&
                  typeof qInfo.limitRequests === 'number' &&
                  qInfo.limitRequests > 0 &&
                  typeof qInfo.remainingRequests === 'number'
                    ? Math.min(100, Math.max(0, Math.round((qInfo.remainingRequests / qInfo.limitRequests) * 100)))
                    : null;
                const tokPct =
                  qInfo &&
                  typeof qInfo.limitTokens === 'number' &&
                  qInfo.limitTokens > 0 &&
                  typeof qInfo.remainingTokens === 'number'
                    ? Math.min(100, Math.max(0, Math.round((qInfo.remainingTokens / qInfo.limitTokens) * 100)))
                    : null;
                const creditPct =
                  qInfo &&
                  typeof qInfo.creditLimit === 'number' &&
                  qInfo.creditLimit > 0 &&
                  typeof qInfo.creditRemaining === 'number'
                    ? Math.min(100, Math.max(0, Math.round((qInfo.creditRemaining / qInfo.creditLimit) * 100)))
                    : null;

                return (
                  <div
                    key={p.id}
                    ref={(el) => {
                      savedCardRefs.current[p.id] = el;
                    }}
                    className={`space-y-3 rounded-xl border p-4 transition ${
                      isNewlySaved
                        ? 'border-emerald-400/60 bg-emerald-500/[0.06] shadow-[0_0_24px_rgba(16,185,129,0.14)]'
                        : 'border-white/[0.08] bg-[#0A0D14]/90'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          disabled={mutatingId === p.id}
                          onChange={(e) =>
                            isStudentMode
                              ? void handleStudentToggleOrMove(p.id, { enabled: e.target.checked })
                              : updateProviderField(realIdx, 'enabled', e.target.checked)
                          }
                          aria-label={`Enable ${p.name}`}
                          className="h-4 w-4 accent-emerald-500"
                        />
                        <span className="font-display text-sm font-semibold text-slate-100">
                          #{p.priority || visibleIdx + 1} {p.name}
                        </span>
                        <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono-tabular text-[10px] uppercase text-slate-300">
                          {p.type}
                        </span>
                        {p.verified && (
                          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                            Verified
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 font-mono-tabular text-xs ${
                            isLive ? 'text-emerald-400' : isErr ? 'text-red-400' : 'text-slate-400'
                          }`}
                        >
                          {isLive && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {isErr && <AlertCircle className="h-3.5 w-3.5" />}
                          <span>
                            {p.lastStatus || 'Idle'}
                            {typeof p.lastLatencyMs === 'number' ? ` · ${p.lastLatencyMs}ms` : ''}
                          </span>
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={realIdx <= 0 || mutatingId === p.id}
                          onClick={() =>
                            isStudentMode
                              ? void handleStudentToggleOrMove(p.id, { direction: 'up' })
                              : moveAdminProvider(realIdx, -1)
                          }
                          title="Move Priority Up"
                          className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-[#141925] p-1.5 text-slate-300 hover:bg-[#1C2333] disabled:opacity-35"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={realIdx === providers.length - 1 || mutatingId === p.id}
                          onClick={() =>
                            isStudentMode
                              ? void handleStudentToggleOrMove(p.id, { direction: 'down' })
                              : moveAdminProvider(realIdx, 1)
                          }
                          title="Move Priority Down"
                          className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-[#141925] p-1.5 text-slate-300 hover:bg-[#1C2333] disabled:opacity-35"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() =>
                            isStudentMode
                              ? void handleStudentRetest(p.id)
                              : void testAdminConnection(realIdx)
                          }
                          className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141925] px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-[#1D2536] disabled:opacity-50"
                        >
                          {testingId === p.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          <span>{testingId === p.id ? 'যাচাই হচ্ছে...' : 'রিফ্রেশ / টেস্ট'}</span>
                        </button>
                        {(isStudentMode || providers.length > 1) && (
                          <button
                            type="button"
                            disabled={mutatingId === p.id}
                            onClick={() =>
                              isStudentMode
                                ? void handleStudentDelete(p.id)
                                : removeAdminProvider(realIdx)
                            }
                            title="Delete API key"
                            className="inline-flex items-center justify-center rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-35"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isStudentMode ? (
                      <div className="space-y-2.5">
                        {/* Key + Real Verified Model Dropdown + Endpoint */}
                        <div className="grid grid-cols-1 gap-2 rounded-lg border border-white/[0.06] bg-[#060910] px-3 py-2.5 text-[11px] text-slate-300 sm:grid-cols-3 sm:items-center">
                          <div className="truncate font-mono-tabular">
                            <span className="text-slate-500">Key: </span>
                            <span className="text-slate-100">{p.maskedKey || '••••'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="shrink-0 text-slate-400">মডেল:</span>
                            {(() => {
                              // Strictly real verified/discovered models only (zero simulated presets)
                              const modelOptions = Array.from(
                                new Set([...(p.presetModels || []), p.model].filter(Boolean))
                              );
                              return (
                                <>
                                  <select
                                    aria-label={`Select model for ${p.name}`}
                                    disabled={mutatingId === p.id || modelOptions.length === 0}
                                    value={p.model}
                                    onChange={(e) =>
                                      void handleStudentToggleOrMove(p.id, { model: e.target.value })
                                    }
                                    className="min-w-0 flex-1 rounded-md border border-emerald-500/30 bg-[#0D1322] px-2 py-1 font-mono-tabular text-[11px] text-emerald-200 outline-none focus:border-emerald-400"
                                  >
                                    {modelOptions.map((m) => (
                                      <option key={m} value={m}>
                                        {m}
                                      </option>
                                    ))}
                                  </select>
                                  <span
                                    title="লাইভ API থেকে পাওয়া আসল সক্রিয় মডেলের সংখ্যা"
                                    className="shrink-0 rounded border border-cyan-500/25 bg-cyan-500/10 px-1.5 py-0.5 font-mono-tabular text-[10px] text-cyan-300"
                                  >
                                    {modelOptions.length} আসল
                                  </span>
                                </>
                              );
                            })()}
                          </div>
                          <div className="truncate font-mono-tabular text-slate-400">
                            <span className="text-slate-500">URL: </span>
                            {p.baseUrl}
                          </div>
                        </div>

                        {/* Authentic Validity / Expiry & Limit Panel */}
                        <div className="rounded-lg border border-white/[0.06] bg-[#070B14] px-3 py-2.5 text-[11px] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${quotaStatusBadge}`}>
                                <Clock className="h-3 w-3" />
                                <span>
                                  মেয়াদ/অবস্থা: {qInfo?.validityLabel || (isLive ? 'সক্রিয় ও বৈধ' : p.lastStatus)}
                                </span>
                              </span>
                              <span className="text-[10.5px] text-slate-400 font-mono-tabular">
                                {formatCompactExpiry(qInfo?.expiresAt)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[10.5px] text-cyan-200">
                              <Gauge className="h-3.5 w-3.5 text-cyan-400" />
                              <span>ব্যবহার: {p.usageCount || 0} বার</span>
                              {typeof p.tokensUsed === 'number' && p.tokensUsed > 0 && (
                                <span className="text-emerald-300">
                                  · {p.tokensUsed.toLocaleString()} টোকেন
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Real Remaining Request / Token / Credit Bars (only shown when provider supplies real numbers) */}
                          {(reqPct !== null || tokPct !== null || creditPct !== null || (qInfo?.creditRemaining !== null && qInfo?.creditRemaining !== undefined)) && (
                            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                              {(qInfo?.remainingRequests !== null && qInfo?.remainingRequests !== undefined) && (
                                <div className="space-y-1 rounded-md border border-white/[0.05] bg-[#0B101C] px-2.5 py-1.5">
                                  <div className="flex items-center justify-between font-mono-tabular text-[10.5px]">
                                    <span className="text-slate-400">রিকোয়েস্ট লিমিট বাকি</span>
                                    <span className="font-semibold text-emerald-300">
                                      {qInfo.remainingRequests.toLocaleString()}
                                      {qInfo.limitRequests ? ` / ${qInfo.limitRequests.toLocaleString()}` : ''}
                                      {qInfo.resetRequests ? ` (${qInfo.resetRequests})` : ''}
                                    </span>
                                  </div>
                                  {reqPct !== null && (
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                                      <div className="h-full rounded-full bg-emerald-400" style={{ width: `${reqPct}%` }} />
                                    </div>
                                  )}
                                </div>
                              )}

                              {(qInfo?.remainingTokens !== null && qInfo?.remainingTokens !== undefined) && (
                                <div className="space-y-1 rounded-md border border-white/[0.05] bg-[#0B101C] px-2.5 py-1.5">
                                  <div className="flex items-center justify-between font-mono-tabular text-[10.5px]">
                                    <span className="text-slate-400">টোকেন লিমিট বাকি</span>
                                    <span className="font-semibold text-cyan-300">
                                      {qInfo.remainingTokens.toLocaleString()}
                                      {qInfo.limitTokens ? ` / ${qInfo.limitTokens.toLocaleString()}` : ''}
                                      {qInfo.resetTokens ? ` (${qInfo.resetTokens})` : ''}
                                    </span>
                                  </div>
                                  {tokPct !== null && (
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                                      <div className="h-full rounded-full bg-cyan-400" style={{ width: `${tokPct}%` }} />
                                    </div>
                                  )}
                                </div>
                              )}

                              {(qInfo?.creditRemaining !== null && qInfo?.creditRemaining !== undefined) && (
                                <div className="space-y-1 rounded-md border border-white/[0.05] bg-[#0B101C] px-2.5 py-1.5 sm:col-span-2">
                                  <div className="flex items-center justify-between font-mono-tabular text-[10.5px]">
                                    <span className="text-slate-400">অবশিষ্ট ব্যালেন্স / ক্রেডিট</span>
                                    <span className="font-semibold text-amber-200">
                                      {qInfo.creditRemaining.toFixed(2)} {qInfo.creditCurrency || 'USD'}
                                      {qInfo.creditLimit ? ` / ${qInfo.creditLimit.toFixed(2)}` : ''}
                                    </span>
                                  </div>
                                  {creditPct !== null && (
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                                      <div className="h-full rounded-full bg-amber-400" style={{ width: `${creditPct}%` }} />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {reqPct === null && tokPct === null && creditPct === null && (qInfo?.creditRemaining === null || qInfo?.creditRemaining === undefined) && (
                            <p className="rounded-md border border-slate-700/60 bg-[#0B101C] px-2.5 py-1.5 text-[10.5px] leading-relaxed text-slate-400">
                              এই প্রোভাইডার (যেমন Google Gemini) API রেসপন্সে অবশিষ্ট রিকোয়েস্ট/টোকেন লিমিট হেডার পাঠায় না। উপরে আপনার এই অ্যাপ থেকে রিয়েল ব্যবহৃত সংখ্যা ও টোকেন (Cloudflare R2 সিঙ্কড) দেখানো হচ্ছে — Groq বা OpenRouter কী যুক্ত করলে লাইভ লিমিট বারও দেখাবে।
                            </p>
                          )}
                          {qInfo?.sourceNote && (
                            <p className="text-[10.5px] leading-relaxed text-slate-500">
                              {qInfo.sourceNote}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-400">Protocol</span>
                            <select
                              value={p.type}
                              onChange={(e) =>
                                updateProviderField(realIdx, 'type', e.target.value as ProviderType)
                              }
                              className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-emerald-500"
                            >
                              <option value="gemini">Google Gemini</option>
                              <option value="openai">OpenAI-Compatible</option>
                              <option value="anthropic">Anthropic</option>
                            </select>
                          </label>

                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-400">Provider Name</span>
                            <input
                              value={p.name}
                              onChange={(e) => updateProviderField(realIdx, 'name', e.target.value)}
                              className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 font-mono-tabular text-xs text-slate-100 outline-none focus:border-emerald-500"
                            />
                          </label>

                          <div className="flex flex-col gap-1">
                            {(() => {
                              const adminModelList = Array.from(
                                new Set([...(p.presetModels || []), p.model].filter(Boolean))
                              );
                              const isCustomAdminModel = Boolean(adminCustomModelMap[p.id]);
                              return (
                                <>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[11px] font-medium text-slate-400">
                                      Active Model ({adminModelList.length})
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminCustomModelMap((prev) => ({
                                          ...prev,
                                          [p.id]: !prev[p.id],
                                        }))
                                      }
                                      className="text-[10px] text-cyan-300 underline hover:text-cyan-200"
                                    >
                                      {isCustomAdminModel ? 'তালিকা' : 'কাস্টম'}
                                    </button>
                                  </div>
                                  {isCustomAdminModel ? (
                                    <input
                                      value={p.model}
                                      onChange={(e) => updateProviderField(realIdx, 'model', e.target.value)}
                                      className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 font-mono-tabular text-xs text-slate-100 outline-none focus:border-emerald-500"
                                    />
                                  ) : (
                                    <select
                                      value={p.model}
                                      onChange={(e) => updateProviderField(realIdx, 'model', e.target.value)}
                                      className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 font-mono-tabular text-xs text-slate-100 outline-none focus:border-emerald-500"
                                    >
                                      {adminModelList.map((m) => (
                                        <option key={m} value={m}>
                                          {m}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </>
                              );
                            })()}
                          </div>

                          <div className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-400">
                              API Key / cURL {p.hasKey ? `(${p.maskedKey})` : '(Not Set)'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type={showPlain ? 'text' : 'password'}
                                aria-label={`API Key for ${p.name}`}
                                placeholder="Key অথবা cURL পেস্ট করুন..."
                                value={p.draftKey || ''}
                                onChange={(e) => updateProviderField(realIdx, 'draftKey', e.target.value)}
                                className="w-full min-w-0 rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-2 font-mono-tabular text-xs text-slate-100 outline-none focus:border-emerald-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setVisibleKeys((prev) => ({ ...prev, [p.id]: !prev[p.id] }))
                                }
                                title={showPlain ? 'Hide API key' : 'Show API key'}
                                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#141925] p-2 text-slate-300 hover:bg-[#1D2536]"
                              >
                                {showPlain ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                              {Boolean(p.draftKey?.trim()) && (
                                <button
                                  type="button"
                                  disabled={testingId === p.id}
                                  onClick={() => void inspectAdminProvider(realIdx)}
                                  title="অটো-ডিটেক্ট ও মডেল আনুন"
                                  className="inline-flex shrink-0 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/15 p-2 text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-45"
                                >
                                  <Wand2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-medium text-slate-500">Endpoint URL</span>
                          <input
                            value={p.baseUrl}
                            onChange={(e) => updateProviderField(realIdx, 'baseUrl', e.target.value)}
                            className="rounded-lg border border-white/[0.06] bg-[#070B13] px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-300 outline-none focus:border-emerald-500"
                          />
                        </label>
                      </div>
                    )}

                    {p.lastError && (
                      <p className="font-mono-tabular text-[11px] text-red-400">{p.lastError}</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#0A0D14]/80 px-5 py-3.5 sm:px-6">
          {isStudentMode ? (
            <>
              <span className="text-[11px] text-slate-400">
                সব পরিবর্তন তাৎক্ষণিকভাবে সেভ হয় ও আপনার অ্যাকাউন্টের সাথে সিঙ্ক থাকে।
              </span>
              <button
                type="button"
                onClick={onClose}
                className="btn-glossy btn-primary-neon rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                সম্পন্ন হয়েছে
              </button>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => addAdminProvider('gemini')}
                  className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Add Google Gemini</span>
                </button>
                <button
                  type="button"
                  onClick={() => addAdminProvider('custom')}
                  className="btn-glossy inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#141925] px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-[#1C2333]"
                >
                  <Plus className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Add Custom OpenAI</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-glossy rounded-xl border border-white/[0.08] bg-[#141925] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1C2333]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAdminSave()}
                  className="btn-glossy btn-primary-neon rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Configuration'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
