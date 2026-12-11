export type GoalType = 'diet' | 'muscle_gain' | 'maintain';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type RecType = 'exercise' | 'diet' | 'supplement';
export type TabKey = 'dashboard' | 'inbody' | 'recommend' | 'chat';
export type PeriodFilter = 'all' | '1m' | '3m' | '6m';

export interface UserProfile {
  _id?: string;
  id?: string;
  email: string;
  name: string;
  gender?: 'male' | 'female';
  birthYear?: number;
  heightCm?: number;
  goal?: GoalType;
  activityLevel?: ActivityLevel;
  dietaryRestrictions?: string[];
  medications?: string[];
  conditions?: string[];
}

export interface InbodyMetrics {
  weight?: number;
  skeletalMuscleMass?: number;
  bodyFatMass?: number;
  bodyFatPercent?: number;
  bmi?: number;
  bmr?: number;
  visceralFatLevel?: number;
  totalBodyWater?: number;
  protein?: number;
  minerals?: number;
  waistHipRatio?: number;
  inbodyScore?: number;
}

export interface InbodyRecord {
  _id: string;
  measuredAt: string;
  status: 'pending' | 'confirmed';
  source?: 'ai' | 'manual';
  metrics: InbodyMetrics;
  memo?: string;
  image?: string;
  ai?: {
    warnings?: string[];
  };
}

export interface TrendSeriesPoint {
  date: string;
  weight?: number;
  skeletalMuscleMass?: number;
  bodyFatPercent?: number;
}

export interface TrendChangeItem {
  label: string;
  from: number;
  to: number;
  diff: number;
}

export interface InbodyTrend {
  count?: number;
  series: TrendSeriesPoint[];
  changes: Record<string, TrendChangeItem>;
}

export interface NutritionTargets {
  goal: GoalType;
  bmr: number;
  bmrMethod?: string;
  activityFactor?: number;
  tdee: number;
  targetKcal: number;
  macros?: {
    carbG: number;
    proteinG: number;
    fatG: number;
  };
}

export interface ChatMemory {
  summary: string;
  facts: string[];
}

export interface ExercisePlanResult {
  summary: string;
  weeklyPlan: Array<{
    day: string;
    focus: string;
    exercises: Array<{
      name: string;
      sets: string;
      reps: string;
      rest: string;
      tip: string;
    }>;
  }>;
  cardio: string;
  progression: string;
  cautions: string[];
}

export interface DietPlanResult {
  summary: string;
  dailyTarget: {
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
  };
  meals: Array<{
    meal: string;
    mealKcal: number;
    menu: Array<{
      food: string;
      amount: string;
      kcal: number;
      proteinG: number;
    }>;
  }>;
  alternatives: string[];
  tips: string[];
  cautions: string[];
}

export interface SupplementPlanResult {
  summary: string;
  items: Array<{
    ingredient: string;
    reason: string;
    generalDose: string;
    timing: string;
    evidence: string;
  }>;
  notRecommended: string[];
  cautions: string[];
  disclaimer?: string;
}

export interface SavedRecommendation {
  _id: string;
  type: RecType;
  inbodyRecord?: string;
  context?: {
    targets?: NutritionTargets;
    options?: Record<string, unknown>;
  };
  result: ExercisePlanResult | DietPlanResult | SupplementPlanResult;
  createdAt: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
}

export interface MetricMetaItem {
  key: keyof InbodyMetrics;
  label: string;
  shortLabel: string;
  unit: string;
  step: string;
  placeholder: string;
  group: 'core' | 'extra';
}

export const METRIC_META: MetricMetaItem[] = [
  { key: 'weight', label: '체중 (kg)', shortLabel: '체중', unit: 'kg', step: '0.1', placeholder: '74.2', group: 'core' },
  { key: 'skeletalMuscleMass', label: '골격근량 (kg)', shortLabel: '골격근량', unit: 'kg', step: '0.1', placeholder: '35.4', group: 'core' },
  { key: 'bodyFatPercent', label: '체지방률 (%)', shortLabel: '체지방률', unit: '%', step: '0.1', placeholder: '16.4', group: 'core' },
  { key: 'bodyFatMass', label: '체지방량 (kg)', shortLabel: '체지방량', unit: 'kg', step: '0.1', placeholder: '12.2', group: 'core' },
  { key: 'bmr', label: '기초대사량 (kcal)', shortLabel: '기초대사량', unit: 'kcal', step: '1', placeholder: '1709', group: 'core' },
  { key: 'bmi', label: 'BMI', shortLabel: 'BMI', unit: '', step: '0.1', placeholder: '24.5', group: 'core' },
  { key: 'visceralFatLevel', label: '내장지방레벨', shortLabel: '내장지방', unit: '레벨', step: '1', placeholder: '6', group: 'extra' },
  { key: 'inbodyScore', label: '인바디점수', shortLabel: '인바디점수', unit: '점', step: '1', placeholder: '84', group: 'extra' },
  { key: 'totalBodyWater', label: '체수분 (L)', shortLabel: '체수분', unit: 'L', step: '0.1', placeholder: '45.5', group: 'extra' },
  { key: 'protein', label: '단백질 (kg)', shortLabel: '단백질', unit: 'kg', step: '0.1', placeholder: '12.3', group: 'extra' },
  { key: 'minerals', label: '무기질 (kg)', shortLabel: '무기질', unit: 'kg', step: '0.01', placeholder: '4.2', group: 'extra' },
  { key: 'waistHipRatio', label: '복부지방률 (WHR)', shortLabel: '복부지방률', unit: '', step: '0.01', placeholder: '0.86', group: 'extra' },
];
