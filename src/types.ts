export type TutorMode = 'romantic' | 'vodro' | 'strict';
export type CharacterId = 'cyber' | 'riya' | 'zara';
export type StudentGender = 'male' | 'female' | '';
export type TeachingDepth = 'class1' | 'balanced' | 'pro';
export type HumorLevel = 'low' | 'medium' | 'high';
export type MovementStyle = 'calm' | 'expressive' | 'focused';
export type MasterBrainId =
  | 'psychology_buddy'
  | 'class1_storyteller'
  | 'socratic_genius'
  | 'handson_builder'
  | 'pro_architect';
export type VoiceState = 'Listening' | 'Thinking' | 'Speaking' | 'Muted' | 'Stopped';
export type ProviderType = 'gemini' | 'openai' | 'anthropic';
export type AppView = 'overview' | 'modules' | 'guide' | 'classroom' | 'lab' | 'quiz' | 'reviews';

export type ModuleCategoryKey = 'foundations' | 'content' | 'forms' | 'pro';
export type ModuleCategoryFilter = 'all' | ModuleCategoryKey;
export type ModuleStatusFilter = 'all' | 'completed' | 'pending';
export type LabViewport = 'desktop' | 'tablet' | 'mobile';

export type ClassSubjectId =
  | 'html5'
  | 'css_js'
  | 'python_ai'
  | 'english_spoken'
  | 'math_logic'
  | 'custom';
export type ClassPhase = 'warmup' | 'concept' | 'recall' | 'mastery';

export interface ClassTopicItem {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
  moduleLevel?: number | null;
}

export interface ClassCurriculum {
  subjectId: ClassSubjectId;
  subjectName: string;
  subjectDescription: string;
  topics: ClassTopicItem[];
  activeTopicIndex: number;
  classPhase: ClassPhase;
  updatedAt?: string;
}

export interface BrainConfig {
  characterId: CharacterId;
  masterPromptId?: MasterBrainId;
  teachingDepth: TeachingDepth;
  humorLevel: HumorLevel;
  movementStyle: MovementStyle;
  tricka4ifTriggerEnabled: boolean;
  autoPsychAdapt?: boolean;
  customInstruction: string;
}

export interface GlobalModelMeta {
  hasModel: boolean;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  locked: boolean;
  version: number;
  updatedAt: string | null;
  url: string | null;
}

export interface GroundSource {
  title: string;
  url: string;
}

export interface NotepadActionEvent {
  type: 'open_notepad' | 'write_notepad' | 'save_file' | 'close_notepad';
  filename: string;
  content?: string;
}

export interface ProviderQuotaInfo {
  status: 'valid' | 'limited' | 'expired' | 'unknown';
  validityLabel: string;
  expiresAt: string | null;
  limitRequests: number | null;
  remainingRequests: number | null;
  resetRequests: string | null;
  limitTokens: number | null;
  remainingTokens: number | null;
  resetTokens: string | null;
  creditLimit: number | null;
  creditRemaining: number | null;
  creditCurrency: string | null;
  isFreeTier: boolean | null;
  sourceNote: string;
  checkedAt: string;
}

export interface ProviderEntry {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string;
  maskedKey: string;
  hasKey: boolean;
  model: string;
  presetModels: string[];
  enabled: boolean;
  priority: number;
  lastLatencyMs: number | null;
  lastStatus: string;
  lastError: string;
  verified?: boolean;
  usageCount?: number;
  tokensUsed?: number;
  lastUsedAt?: string | null;
  addedAt?: string;
  quotaInfo?: ProviderQuotaInfo | null;
  draftKey?: string;
}

export interface UserConnectedApiTelemetry {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl?: string;
  model: string;
  presetModels?: string[];
  maskedKey: string;
  hasKey?: boolean;
  enabled: boolean;
  verified: boolean;
  lastStatus: string;
  lastLatencyMs: number | null;
  lastError: string;
  usageCount: number;
  tokensUsed?: number;
  lastUsedAt: string | null;
  addedAt: string;
  quotaInfo?: ProviderQuotaInfo | null;
}

export interface AdminConnectedApiMonitorRow extends UserConnectedApiTelemetry {
  userId: string;
  userEmail: string;
  userName: string;
  userKeysTotal?: number;
  userKeysActive?: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speechText?: string;
  ttsLang?: string;
  ttsVoice?: string;
  code?: string | null;
  liveQuiz?: QuizQuestion | null;
  sources?: GroundSource[];
  timestamp?: string;
}

export interface SavedFileEntry {
  filename: string;
  updatedAt: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  timestamp: string;
  lessonStep: number;
  score: number;
  total: number;
  xpEarned?: number;
  questions: QuizQuestion[];
  selectedAnswers: number[];
}

export interface StudentReview {
  id: string;
  author: string;
  rating: number;
  comment: string;
  timestamp: string;
}

export type TouchZone = 'head' | 'face' | 'shoulder' | 'hand' | 'torso';

export type CodingKnowledgeLevel = 'none' | 'beginner' | 'intermediate' | 'advanced';

export interface StudentProfile {
  name: string;
  gender?: StudentGender;
  studyClass: string;
  codingLevel: CodingKnowledgeLevel;
  hobby?: string;
  onboarded: boolean;
  updatedAt?: string;
}

export interface IqQuestion {
  id: string;
  difficulty: 'Basic' | 'Intermediate' | 'Advanced';
  question: string;
  options: string[];
}

export interface IqAssessmentResult {
  score: number;
  maxScore: number;
  iqEstimate: number;
  tier: string;
  recommendedLevel: number;
  completedAt: string;
}

export type StudentPsychState = 'focused' | 'engaged' | 'confused' | 'tired' | 'away' | 'low_light';

export interface StudentPsychCue {
  state: StudentPsychState;
  attentionScore: number;
  summary: string;
}

export type AnalyzedPsychMood =
  | 'focused'
  | 'engaged'
  | 'confident'
  | 'confused'
  | 'anxious'
  | 'tired'
  | 'away'
  | 'playful';

export interface StudentPsychInsight {
  mood: AnalyzedPsychMood;
  moodLabel: string;
  confidenceScore: number;
  focusScore: number;
  selectedSpecialistId: MasterBrainId;
  activeSpecialistId: MasterBrainId;
  specialistName: string;
  autoAdapted: boolean;
  adaptationReason: string;
  signalSource: 'camera+text' | 'text' | 'camera';
  updatedAt: string;
}

export interface LabVerifyCheck {
  id: string;
  label: string;
  passed: boolean;
  hint: string;
}

export interface LabVerifyResponse {
  level: number;
  passed: boolean;
  score: number;
  totalChecks: number;
  checks: LabVerifyCheck[];
  xp: number;
  xpDelta: number;
  alreadyMastered: boolean;
  completedModules: number[];
  labMasteredModules: number[];
  weeklyActivity: number[];
  leaderboard?: LeaderboardEntry[];
}

export interface LessonProgress {
  mode: TutorMode;
  brainConfig?: BrainConfig;
  curriculum?: ClassCurriculum;
  psychInsight?: StudentPsychInsight | null;
  currentLevel: number;
  currentStep: number;
  stepInLevel?: number;
  classStarted?: boolean;
  completedModules: number[];
  awardedModules?: number[];
  labMasteredModules?: number[];
  claimedInlineQuizIds?: string[];
  xp: number;
  streakDays: number;
  weeklyActivity: number[];
  modelLocked?: boolean;
  totalStudySeconds?: number;
  todayStudySeconds?: number;
  studyDate?: string;
  weeklyStudyMinutes?: number[];
  classroomSeconds?: number;
  labSeconds?: number;
  latestHtmlCode: string;
  savedFiles: SavedFileEntry[];
  messages: ChatMessage[];
  quizHistory: QuizAttempt[];
  reviews: StudentReview[];
  studentProfile?: StudentProfile;
  iqResult?: IqAssessmentResult | null;
}

export interface ActiveProviderStatus {
  id: string;
  name: string;
  model?: string;
  latencyMs: number | null;
  status: string;
}

export interface Html5Module {
  level: number;
  code: string;
  badge: string;
  category: ModuleCategoryKey;
  categoryLabel: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Pro';
  durationMin: number;
  title: string;
  topic: string;
  tags: string[];
  prompt: string;
  starterCode: string;
  missionSummary?: string;
}

export interface ModuleCategoryMeta {
  id: ModuleCategoryFilter;
  label: string;
  shortLabel: string;
  description: string;
}

export interface LeaderboardEntry {
  studentId: string;
  isSelf?: boolean;
  name: string;
  totalXp: number;
  sessionsCount: number;
  quizzesCompleted: number;
  modulesCompleted: number;
  currentLevel: number;
  lastActiveAt: string;
}

export interface ToastItem {
  id: string;
  title: string;
  message: string;
  tone?: 'success' | 'info' | 'error';
  timestamp: string;
}

export type AuthRole = 'admin' | 'user';
export type SubscriptionEffectiveStatus = 'active' | 'paused' | 'expired';

export interface ActiveDeviceSession {
  jti: string;
  deviceLabel: string;
  ipHint: string;
  loginAt: string;
  lastSeenAt: string;
}

export interface AuthUser {
  id: string;
  role: AuthRole;
  name: string;
  email: string;
  gender?: StudentGender;
  studyClass?: string;
  codingLevel?: CodingKnowledgeLevel;
  hobby?: string;
  subscriptionStatus?: 'active' | 'paused';
  subscriptionExpiresAt?: string | null;
  effectiveSubscriptionStatus?: SubscriptionEffectiveStatus;
  remainingDays?: number | null;
  isLifetime?: boolean;
  maxDevices?: number;
  activeDevicesCount?: number;
  adminEnvControlled?: boolean;
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  gender: StudentGender;
  studyClass: string;
  codingLevel: CodingKnowledgeLevel;
  hobby?: string;
  onboarded: boolean;
  subscriptionStatus: 'active' | 'paused';
  effectiveStatus: SubscriptionEffectiveStatus;
  subscriptionExpiresAt: string | null;
  remainingDays: number | null;
  isLifetime: boolean;
  maxDevices: number;
  activeDevicesCount: number;
  activeSessions: ActiveDeviceSession[];
  createdAt: string;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  xp: number;
  currentLevel: number;
  currentStep: number;
  completedCount: number;
  labMasteredCount: number;
  quizzesCount: number;
  reviewsCount: number;
  savedFilesCount: number;
  messagesCount: number;
  totalStudySeconds: number;
  todayStudySeconds: number;
  classroomSeconds: number;
  labSeconds: number;
  iqEstimate: number | null;
  iqTier: string | null;
  connectedApisTotal: number;
  connectedApisActive: number;
  connectedApisSummary: string;
}

export interface AdminUserDetail extends AdminUserSummary {
  completedModules: number[];
  labMasteredModules: number[];
  weeklyActivity: number[];
  weeklyStudyMinutes: number[];
  streakDays: number;
  savedFiles: SavedFileEntry[];
  quizHistory: QuizAttempt[];
  reviews: StudentReview[];
  iqResult: IqAssessmentResult | null;
  latestHtmlCode: string;
  connectedApis: UserConnectedApiTelemetry[];
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  pausedUsers: number;
  expiredUsers: number;
  totalXp: number;
  totalStudySeconds: number;
  totalQuizzes: number;
  totalUserConnectedApis?: number;
  totalUserActiveApis?: number;
}

export interface AdminAccountSummary {
  id: string;
  name: string;
  email: string;
  isPrimaryOwner: boolean;
  isCurrentAdmin?: boolean;
  createdAt: string;
  createdBy: string;
  activeSessionsCount: number;
}

