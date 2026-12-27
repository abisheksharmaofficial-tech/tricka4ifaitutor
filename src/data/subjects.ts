import type { ClassCurriculum, ClassPhase, ClassSubjectId, ClassTopicItem } from '../types';
import { HTML5_MODULES } from './modules';

export interface ClassPhaseMeta {
  id: ClassPhase;
  stepNo: number;
  label: string;
  shortLabel: string;
  description: string;
}

export const CLASS_PHASES: ClassPhaseMeta[] = [
  {
    id: 'warmup',
    stepNo: 1,
    label: '১. মাইন্ডসেট ও গল্প',
    shortLabel: 'মাইন্ডসেট',
    description: 'মানসিক চাপ কমিয়ে শিক্ষার্থীর হবি ও বাস্তব উদাহরণ দিয়ে টপিকে প্রবেশ।',
  },
  {
    id: 'concept',
    stepNo: 2,
    label: '২. মূল ধারণা',
    shortLabel: 'মূল ধারণা',
    description: 'একবারে একটিমাত্র ছোট পয়েন্ট ২-৩ বাক্যে একদম সহজ বাংলায় বোঝানো।',
  },
  {
    id: 'recall',
    stepNo: 3,
    label: '৩. রিভার্স রিকল',
    shortLabel: 'রিভার্স রিকল',
    description: 'ছোট উল্টো প্রশ্ন ও সংলাপের মাধ্যমে নিজের মস্তিষ্ক দিয়ে উত্তর বের করা।',
  },
  {
    id: 'mastery',
    stepNo: 4,
    label: '৪. প্র্যাকটিস ও চেক',
    shortLabel: 'প্র্যাকটিস',
    description: 'মিনি কুইজ বা বাস্তব প্রয়োগ যাচাই করে টপিকটি সম্পন্ন চিহ্নিত করা।',
  },
];

export interface ClassSubjectPreset {
  id: ClassSubjectId;
  name: string;
  badge: string;
  description: string;
  isCoding: boolean;
  topics: Array<{ title: string; detail: string; moduleLevel?: number | null }>;
}

export const CLASS_SUBJECT_PRESETS: ClassSubjectPreset[] = [
  {
    id: 'html5',
    name: 'HTML5 ওয়েব ডিজাইন (Zero to Pro)',
    badge: 'Coding · 12 Topics',
    description: 'একদম বেসিক ধারণা ও প্রথম ট্যাগ থেকে সেম্যান্টিক লেআউট, ফর্ম, SVG ও SEO।',
    isCoding: true,
    topics: HTML5_MODULES.map((m) => ({
      title: m.title,
      detail: m.topic,
      moduleLevel: m.level,
    })),
  },
  {
    id: 'css_js',
    name: 'CSS3 ও JavaScript লজিক বিল্ডিং',
    badge: 'Web Dev · 6 Topics',
    description: 'কালার, Flexbox/Grid লেআউট, ভেরিয়েবল, ফাংশন ও ইন্টারঅ্যাক্টিভ DOM।',
    isCoding: true,
    topics: [
      { title: 'CSS সিলেক্টর, কালার ও বক্স মডেল', detail: 'margin, padding, border ও ব্যাকগ্রাউন্ড ডিজাইন' },
      { title: 'Flexbox ও Responsive লেআউট', detail: 'মোবাইল ও ডেস্কটপের জন্য কার্ড ও নেভিগেশন সাজানো' },
      { title: 'JavaScript ভেরিয়েবল ও ডেটা টাইপ', detail: 'let, const, string, number ও সহজ হিসাব' },
      { title: 'কন্ডিশন (if/else) ও লুপ', detail: 'সিদ্ধান্ত নেওয়া এবং পুনরাবৃত্ত কাজ সহজ করা' },
      { title: 'ফাংশন ও অ্যারে (Function & Array)', detail: 'কোড ছোট করে গুছিয়ে রাখা ও তালিকা হ্যান্ডেল করা' },
      { title: 'DOM ইভেন্ট ও ইন্টারঅ্যাক্টিভিটি', detail: 'বাটন ক্লিক, ইনপুট ও পেজ লাইভ পরিবর্তন' },
    ],
  },
  {
    id: 'python_ai',
    name: 'Python প্রোগ্রামিং ও প্রবলেম সলভিং',
    badge: 'Python · 6 Topics',
    description: 'সহজ বাংলায় পাইথনের ভিত্তি, লজিক্যাল চিন্তা, ফাংশন ও ডেটা স্ট্রাকচার।',
    isCoding: true,
    topics: [
      { title: 'Python কী ও প্রথম আউটপুট', detail: 'print(), ভেরিয়েবল ও দৈনন্দিন জীবনের তুলনা' },
      { title: 'ইনপুট ও কন্ডিশনাল লজিক', detail: 'input(), if, elif, else দিয়ে সিদ্ধান্ত' },
      { title: 'লুপ ও প্যাটার্ন (for & while)', detail: 'পুনরাবৃত্ত কাজ ও নামতা/লজিক তৈরি' },
      { title: 'লিস্ট ও ডিকশনারি', detail: 'অনেক তথ্য একসাথে সাজিয়ে রাখা' },
      { title: 'ফাংশন ও মডুলার চিন্তা', detail: 'বড় সমস্যাকে ছোট ছোট অংশে ভাগ করা' },
      { title: 'মিনি প্রজেক্ট ও রিয়েল-লাইফ অটোমেশন', detail: 'ক্যালকুলেটর বা স্কোরবোর্ড লজিক তৈরি' },
    ],
  },
  {
    id: 'english_spoken',
    name: 'Spoken English ও স্মার্ট গ্রামার',
    badge: 'Language · 6 Topics',
    description: 'জড়তা কাটিয়ে দৈনন্দিন ইংরেজি বলা, সঠিক বাক্য গঠন ও আত্মবিশ্বাস তৈরি।',
    isCoding: false,
    topics: [
      { title: 'আত্মবিশ্বাসের সাথে নিজের পরিচয় দেওয়া', detail: 'Greeting, নাম, পড়াশোনা ও শখ সহজ ইংরেজিতে বলা' },
      { title: 'দৈনন্দিন কাজের বাক্য (Present Tense)', detail: 'প্রতিদিনের রুটিন ও অভ্যাস নিয়ে ছোট বাক্য তৈরি' },
      { title: 'প্রশ্ন করা ও উত্তর দেওয়া (WH Questions)', detail: 'What, Where, How, Why ব্যবহার করে কথা চালানো' },
      { title: 'অতীত ও ভবিষ্যতের গল্প বলা', detail: 'Past ও Future সহজ ফর্মুলায় ঘটনা বর্ণনা' },
      { title: 'ভদ্র অনুরোধ ও কথোপকথন (Polite Phrases)', detail: 'Could you, Would you, Excuse me ব্যবহার' },
      { title: 'রিয়েল-লাইফ রোলপ্লে ও ফ্লুয়েন্সি ড্রিল', detail: 'দোকান, ক্লাসরুম বা ইন্টারভিউতে সাবলীল কথা বলা' },
    ],
  },
  {
    id: 'math_logic',
    name: 'গণিত, যুক্তি ও মেন্টাল ম্যাথ',
    badge: 'Logic · 6 Topics',
    description: 'ভয় দূর করে গল্প ও ভিজ্যুয়াল উদাহরণে সংখ্যা, শতকরা, অনুপাত ও যুক্তি শেখা।',
    isCoding: false,
    topics: [
      { title: 'সংখ্যার মজার খেলা ও দ্রুত হিসাব', detail: 'যোগ-বিয়োগ-গুণ সহজ মেন্টাল ট্রিকস' },
      { title: 'ভগ্নাংশ ও দশমিকের বাস্তব ধারণা', detail: 'পিৎজা, টাকা ও সময়ের ভাগ দিয়ে বোঝা' },
      { title: 'শতকরা (Percentage) ও ছাড় হিসাব', detail: 'দোকানের ডিসকাউন্ট ও পরীক্ষার নম্বর হিসাব' },
      { title: 'অনুপাত ও ঐকিক নিয়ম', detail: 'বাস্তব সমস্যার দ্রুত সমাধান কৌশল' },
      { title: 'জ্যামিতির ভিত্তি ও আকৃতি', detail: 'কোণ, ত্রিভুজ, বৃত্ত ও বাস্তব পরিমাপ' },
      { title: 'প্যাটার্ন ও ব্রেইন-পাজল লজিক', detail: 'সিকোয়েন্স ধরে পরবর্তী সংখ্যা অনুমান করা' },
    ],
  },
  {
    id: 'custom',
    name: 'কাস্টম বিষয় (নিজের পছন্দ)',
    badge: 'Custom · Flexible',
    description: 'তোমার নিজের পছন্দের যেকোনো বিষয় ও টপিক তালিকা যোগ করে শেখা শুরু করো।',
    isCoding: false,
    topics: [
      { title: 'টপিক ১: মূল পরিচিতি ও ভিত্তি', detail: 'বিষয়টি কী এবং কেন গুরুত্বপূর্ণ তা সহজ ভাষায় বোঝা' },
      { title: 'টপিক ২: মূল নিয়ম ও বাস্তব উদাহরণ', detail: 'দৈনন্দিন জীবনের উদাহরণের সাথে মূল ধারণা মিলিয়ে নেওয়া' },
      { title: 'টপিক ৩: প্র্যাকটিস ও রিভার্স চেক', detail: 'প্রশ্নোত্তর ও ছোট অনুশীলনের মাধ্যমে ধারণা পাকা করা' },
    ],
  },
];

export function getSubjectPreset(subjectId?: ClassSubjectId): ClassSubjectPreset {
  return CLASS_SUBJECT_PRESETS.find((s) => s.id === subjectId) || CLASS_SUBJECT_PRESETS[0];
}

export function buildDefaultCurriculum(
  subjectId: ClassSubjectId = 'html5',
  customSubjectName?: string,
  customTopics?: Array<{ title: string; detail?: string }>
): ClassCurriculum {
  const preset = getSubjectPreset(subjectId);
  const rawTopics =
    subjectId === 'custom' && customTopics && customTopics.length > 0
      ? customTopics.map((t, idx) => ({
          id: `topic-${subjectId}-${idx + 1}`,
          title: t.title.trim(),
          detail: (t.detail || 'ধাপে ধাপে সহজ ব্যাখ্যা ও প্র্যাকটিস').trim(),
          completed: false,
          moduleLevel: null,
        }))
      : preset.topics.map((t, idx) => ({
          id: `topic-${preset.id}-${idx + 1}`,
          title: t.title,
          detail: t.detail,
          completed: false,
          moduleLevel: typeof t.moduleLevel === 'number' ? t.moduleLevel : null,
        }));

  const topics: ClassTopicItem[] = rawTopics.filter((t) => t.title.length > 0);
  return {
    subjectId: preset.id,
    subjectName:
      subjectId === 'custom' && customSubjectName?.trim()
        ? customSubjectName.trim()
        : preset.name,
    subjectDescription: preset.description,
    topics,
    activeTopicIndex: 0,
    classPhase: 'warmup',
    updatedAt: new Date().toISOString(),
  };
}
