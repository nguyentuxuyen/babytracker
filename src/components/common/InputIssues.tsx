import React, { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Box } from '@mui/material';
import type { InputCheck, InputIssueField } from '../../domain/activityInput.mjs';

/**
 * Save gate for activity forms: errors block the save; warnings block it once,
 * and the same warnings on the next tap of Save let it through.
 */
export const useInputCheck = () => {
    const [issues, setIssues] = useState<InputCheck | null>(null);
    const confirmedRef = useRef('');

    const reset = useCallback(() => {
        confirmedRef.current = '';
        setIssues(null);
    }, []);

    /** True when the activity may be saved now. */
    const allowSave = useCallback((check: InputCheck): boolean => {
        if (check.errors.length > 0) {
            confirmedRef.current = '';
            setIssues(check);
            return false;
        }
        if (check.warnings.length > 0) {
            const signature = JSON.stringify(check.warnings);
            if (confirmedRef.current !== signature) {
                confirmedRef.current = signature;
                setIssues(check);
                return false;
            }
        }
        reset();
        return true;
    }, [reset]);

    const hasIssue = useCallback((...fields: InputIssueField[]) => Boolean(issues
        && [...issues.errors, ...issues.warnings].some((issue) => fields.includes(issue.field))), [issues]);

    return { issues, allowSave, reset, hasIssue };
};

export const InputIssues: React.FC<{ issues: InputCheck | null; confirmKey?: string; sx?: object }> = ({ issues, confirmKey = 'confirmHint', sx }) => {
    const { t } = useTranslation();
    if (!issues || (issues.errors.length === 0 && issues.warnings.length === 0)) return null;
    const message = (key: string, params?: Record<string, string | number>) => String(t(`validation.${key}` as any, params as any));
    const blocked = issues.errors.length > 0;
    const lines = blocked ? issues.errors : issues.warnings;
    return (
        <Alert severity={blocked ? 'error' : 'warning'} role="alert" sx={{ borderRadius: '12px', ...sx }}>
            {lines.map((issue) => (
                <Box key={`${issue.field}-${issue.key}`}>{message(issue.key, issue.params)}</Box>
            ))}
            {!blocked && <Box sx={{ fontWeight: 700, mt: 0.5 }}>{message(confirmKey)}</Box>}
        </Alert>
    );
};
