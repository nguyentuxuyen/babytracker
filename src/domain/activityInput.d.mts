export type InputIssueField =
    | 'amount' | 'foods' | 'duration' | 'diaper' | 'measurement'
    | 'weight' | 'height' | 'temperature' | 'time';

export interface InputIssue {
    field: InputIssueField;
    /** i18n key under `validation.` */
    key: string;
    params?: Record<string, string | number>;
}

export interface InputCheck {
    /** Block the save. */
    errors: InputIssue[];
    /** Saved only after the user confirms. */
    warnings: InputIssue[];
}

export declare const FUTURE_TOLERANCE_MS: number;
export declare const UNUSUAL: Record<string, number>;

export declare function checkActivityInput(
    activity: { type: string; timestamp?: unknown; details?: Record<string, unknown> | object },
    options?: { now?: Date }
): InputCheck;
