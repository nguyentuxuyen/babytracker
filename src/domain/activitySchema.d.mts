export type ActivityType = 'feeding' | 'juice' | 'sleep' | 'diaper' | 'bath' | 'measurement' | 'memo' | 'dailyRating';

export type MilkType = 'breast' | 'formula';

export type FoodPreference = 'enthusiastic' | 'normal' | 'dislike' | 'allergic';
export type StoolConsistency = 'lỏng' | 'bình thường' | 'khô';

export interface FeedingDetails {
    foodType: 'milk' | 'solid';
    /** ml for milk, g for solid food; 0 when not given. */
    amount: number;
    notes: string;
    /** Milk feeds only: breast milk or formula; absent when not given. */
    milkType?: MilkType;
    /** Solid only: the dishes joined for display, "Cháo, Bí đỏ". */
    foodItem?: string;
    /** Solid only: every dish eaten in this meal. */
    foodItems?: string[];
    /** Solid only, meals of several dishes: grams per dish, same order as foodItems (0 = not given). */
    foodGrams?: number[];
    foodPreference?: FoodPreference;
    isAllergic?: boolean;
}

/** Drinks other than milk, all stored as `juice` records. */
export type DrinkKind = 'juice' | 'r1' | 'other';

export interface JuiceDetails {
    /** Which drink; older records without it are fruit juice. */
    drink: DrinkKind;
    /** Fruit for juice ("Cam", "Táo, cà rốt"), the drink's name for `other`; empty when not given. */
    fruit: string;
    /** ml; 0 when not given. */
    amount: number;
    notes: string;
}

export interface SleepDetails {
    /** Minutes. The activity timestamp is the wake-up time. */
    duration: number;
    notes: string;
}

export interface DiaperDetails {
    isUrine: boolean;
    isStool: boolean;
    stoolColor: string[];
    stoolConsistency?: StoolConsistency;
    notes: string;
}

export interface MeasurementDetails {
    /** grams */
    weight?: number;
    /** cm */
    height?: number;
    /** °C */
    temperature?: number;
    notes: string;
}

export interface NotesDetails {
    notes: string;
}

export interface DailyRatingDetails {
    rating: number;
    notes: string;
}

export type ActivityDetailsByType = {
    feeding: FeedingDetails;
    juice: JuiceDetails;
    sleep: SleepDetails;
    diaper: DiaperDetails;
    bath: NotesDetails;
    measurement: MeasurementDetails;
    memo: NotesDetails;
    dailyRating: DailyRatingDetails;
};

export interface ActivityInput {
    babyId: string;
    type: string;
    timestamp: unknown;
    details?: Record<string, unknown>;
}

export interface ActivityDoc {
    babyId: string;
    type: ActivityType;
    timestamp: Date;
    details: Record<string, any>;
    schemaVersion: number;
}

export interface NormalizedActivity {
    id: string;
    babyId: string;
    type: string;
    timestamp: Date;
    details: Record<string, any>;
}

export declare const SCHEMA_VERSION: number;
export declare const ACTIVITY_TYPES: ActivityType[];
export declare const MILK_TYPES: MilkType[];
export declare const DRINK_KINDS: DrinkKind[];
export declare const MAX_FOODS_PER_MEAL: number;
export declare function foodNamesOf(details: unknown): string[];
export declare function foodGramsOf(details: unknown): Array<{ name: string; grams: number; estimated: boolean }>;
export declare function foodPortionsOf(details: unknown): Array<{ name: string; grams: number | null }>;
export declare const LIMITS: {
    amount: number;
    duration: number;
    weight: number;
    height: number;
    temperatureMin: number;
    temperatureMax: number;
};

export declare class ActivityValidationError extends Error {
    code: 'ACTIVITY_INVALID';
    issues: string[];
    constructor(message: string, issues?: string[]);
}

export declare function normalizeActivityType(value: unknown): ActivityType | null;
export declare function toDate(value: unknown): Date | null;
export declare function normalizeDetails(type: string, details: unknown): Record<string, any>;
export declare function buildActivityDoc(input: ActivityInput): ActivityDoc;
export declare function normalizeActivityRecord(id: string, data: unknown, fallbackBabyId?: string): NormalizedActivity | null;
