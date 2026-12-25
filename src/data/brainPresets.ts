import type { HumorLevel, MasterBrainId, MovementStyle, TeachingDepth } from '../types';

export interface MasterBrainPreset {
  id: MasterBrainId;
  name: string;
  shortLabel: string;
  specialistRole: string;
  badge: string;
  tagline: string;
  recommendedDepth: TeachingDepth;
  recommendedHumor: HumorLevel;
  recommendedMovement: MovementStyle;
  promptSummary: string;
  accentClass: string;
}

export const MASTER_BRAIN_PRESETS: MasterBrainPreset[] = [
  {
    id: 'psychology_buddy',
    name: 'ইমোশনাল ও কনফিডেন্স সাইকোলজিস্ট',
    shortLabel: 'Psychology First',
    specialistRole: 'ভয়-দূর ও আত্মবিশ্বাস বিশেষজ্ঞ',
    badge: 'Recommended',
    tagline:
      'শিক্ষার্থীর ভয়, দ্বিধা, মন-মানসিকতা ও হবি রিয়েল-টাইমে বিশ্লেষণ করে চাপমুক্ত বন্ধুর মতো ধাপে ধাপে শেখায়।',
    recommendedDepth: 'balanced',
    recommendedHumor: 'medium',
    recommendedMovement: 'calm',
    promptSummary:
      'আগে অনুভূতি ও আত্মবিশ্বাস বোঝা, ভুলকে ভয় না পাওয়ার পরিবেশ তৈরি, শিক্ষার্থীর হবির সাথে উদাহরণ জুড়ে সহজ ব্যাখ্যা।',
    accentClass: 'border-emerald-500/55 bg-emerald-500/15 text-emerald-200',
  },
  {
    id: 'class1_storyteller',
    name: 'কগনিটিভ স্টোরিটেলার সাইকোলজিস্ট',
    shortLabel: 'Storyteller',
    specialistRole: 'গল্প ও বাস্তব তুলনা বিশেষজ্ঞ',
    badge: 'Ultra Simple',
    tagline:
      'জটিল টেকনিক্যাল শব্দ বাদ দিয়ে প্রতিদিনের জীবনের গল্প ও শিক্ষার্থীর হবির ভিজ্যুয়াল ছবি এঁকে সহজ বাংলায় বোঝায়।',
    recommendedDepth: 'class1',
    recommendedHumor: 'high',
    recommendedMovement: 'expressive',
    promptSummary:
      'ক্লাস-১ মানের সরল গল্প দিয়ে শুরু, জটিল সংজ্ঞা নিষিদ্ধ, বাস্তব তুলনা (খেলা/বাড়ি/রান্নাঘর) ও মিষ্টি উৎসাহ।',
    accentClass: 'border-pink-500/55 bg-pink-500/15 text-pink-200',
  },
  {
    id: 'socratic_genius',
    name: 'রিভার্স রিকল ও মেমোরি সাইকোলজিস্ট',
    shortLabel: 'Socratic Recall',
    specialistRole: 'সক্রিয় স্মৃতি ও লজিক বিশেষজ্ঞ',
    badge: 'Active Recall',
    tagline:
      'সরাসরি উত্তর না বলে ১ লাইনের ক্লু ও উল্টো প্রশ্ন ("রিভার্স রিকল") দিয়ে শিক্ষার্থীর নিজের মস্তিষ্ক থেকে উত্তর বের করে আনে।',
    recommendedDepth: 'balanced',
    recommendedHumor: 'medium',
    recommendedMovement: 'focused',
    promptSummary:
      'সক্রেটিক পদ্ধতিতে ছোট ক্লু দেওয়া, শিক্ষার্থীর যুক্তি যাচাই, রিভার্স মুখস্থ ও গভীর দীর্ঘস্থায়ী মেমোরি লক।',
    accentClass: 'border-amber-500/55 bg-amber-500/15 text-amber-200',
  },
  {
    id: 'handson_builder',
    name: 'প্র্যাকটিক্যাল অ্যাকশন সাইকোলজিস্ট',
    shortLabel: 'Live Builder',
    specialistRole: 'হাতে-কলমে ও ভিজ্যুয়াল প্র্যাকটিস বিশেষজ্ঞ',
    badge: 'Hands-On',
    tagline:
      'প্রতিটি কনসেপ্টকে ছোট ছোট বাস্তব অনুশীলন, মিনি চ্যালেঞ্জ বা চাহিদা অনুযায়ী লাইভ ডেমোর মাধ্যমে হাতে-কলমে পাকা করে।',
    recommendedDepth: 'balanced',
    recommendedHumor: 'medium',
    recommendedMovement: 'expressive',
    promptSummary:
      'ক্লাসের ধরন অনুযায়ী ছোট অ্যাকশন ড্রিল (কোডিং হলে মিনি উদাহরণ, ভাষা/গণিত হলে রিয়েল-লাইফ অনুশীলন)।',
    accentClass: 'border-cyan-500/55 bg-cyan-500/15 text-cyan-200',
  },
  {
    id: 'pro_architect',
    name: 'ফোকাস ও ক্যারিয়ার পারফরম্যান্স কোচ',
    shortLabel: 'Pro Coach',
    specialistRole: 'শৃঙ্খলা ও ইন্ডাস্ট্রি স্ট্যান্ডার্ড বিশেষজ্ঞ',
    badge: 'Industry Pro',
    tagline:
      'অপ্রয়োজনীয় কথা বাদ দিয়ে পরিষ্কার ফোকাস, গভীর কাঠামো, রিয়েল-ওয়ার্ল্ড ব্যবহার ও প্রফেশনাল মানদণ্ডে দক্ষ করে তোলে।',
    recommendedDepth: 'pro',
    recommendedHumor: 'low',
    recommendedMovement: 'focused',
    promptSummary:
      'নিখুঁত কাঠামো, রিয়েল ক্যারিয়ার/পরীক্ষা-উপযোগী প্রিসিশন, ক্লিন অভ্যাস ও সরাসরি কাজের গাইডলাইন।',
    accentClass: 'border-purple-500/55 bg-purple-500/15 text-purple-200',
  },
];

export function getMasterBrainPreset(id?: MasterBrainId): MasterBrainPreset {
  return MASTER_BRAIN_PRESETS.find((b) => b.id === id) || MASTER_BRAIN_PRESETS[0];
}
