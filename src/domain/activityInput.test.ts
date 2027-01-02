import { describe, expect, it } from 'vitest';
import { checkActivityInput } from './activityInput.mjs';

const now = new Date('2027-01-02T10:00:00');
const at = (time: string) => new Date(`2027-01-02T${time}:00`);
const keys = (result: { errors: { key: string }[]; warnings: { key: string }[] }) => ({
    errors: result.errors.map((issue) => issue.key),
    warnings: result.warnings.map((issue) => issue.key)
});

describe('checkActivityInput', () => {
    it('blocks a milk feed or drink without ml', () => {
        expect(keys(checkActivityInput({ type: 'feeding', timestamp: at('09:00'), details: { foodType: 'milk', amount: 0 } }, { now })).errors).toEqual(['amountRequired']);
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'milk', amount: '' } }, { now })).errors).toEqual(['amountRequired']);
        expect(keys(checkActivityInput({ type: 'juice', details: { drink: 'r1' } }, { now })).errors).toEqual(['amountRequired']);
    });

    it('asks again for an unusual amount and blocks one the schema would reject', () => {
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'milk', amount: 160 } }, { now }))).toEqual({ errors: [], warnings: [] });
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'milk', amount: 450 } }, { now })).warnings).toEqual(['amountUnusual']);
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'milk', amount: 2500 } }, { now })).errors).toEqual(['amountTooLarge']);
    });

    it('needs a dish for a solid meal; grams stay optional', () => {
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'solid', foodItems: [], amount: 0 } }, { now })).errors).toEqual(['foodRequired']);
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'solid', foodItems: ['Cháo'], amount: 0 } }, { now }))).toEqual({ errors: [], warnings: [] });
        expect(keys(checkActivityInput({ type: 'feeding', details: { foodType: 'solid', foodItem: 'Cháo, Bí đỏ', amount: 600 } }, { now })).warnings).toEqual(['amountUnusual']);
    });

    it('checks sleep length', () => {
        expect(keys(checkActivityInput({ type: 'sleep', details: { duration: 0 } }, { now })).errors).toEqual(['sleepRequired']);
        expect(keys(checkActivityInput({ type: 'sleep', details: { duration: 90 } }, { now }))).toEqual({ errors: [], warnings: [] });
        expect(keys(checkActivityInput({ type: 'sleep', details: { duration: 13 * 60 } }, { now })).warnings).toEqual(['sleepUnusual']);
        expect(keys(checkActivityInput({ type: 'sleep', details: { duration: 25 * 60 } }, { now })).errors).toEqual(['sleepTooLong']);
    });

    it('needs pee or poo on a diaper change', () => {
        expect(keys(checkActivityInput({ type: 'diaper', details: { isUrine: false, isStool: false } }, { now })).errors).toEqual(['diaperRequired']);
        expect(keys(checkActivityInput({ type: 'diaper', details: { isUrine: false, isStool: true } }, { now })).errors).toEqual([]);
    });

    it('needs one measurement and checks its range', () => {
        expect(keys(checkActivityInput({ type: 'measurement', details: { weight: null, height: null, temperature: null } }, { now })).errors).toEqual(['measurementRequired']);
        expect(keys(checkActivityInput({ type: 'measurement', details: { weight: 9500 } }, { now }))).toEqual({ errors: [], warnings: [] });
        expect(keys(checkActivityInput({ type: 'measurement', details: { weight: 9.5 } }, { now })).warnings).toEqual(['weightMaybeKg']);
        expect(keys(checkActivityInput({ type: 'measurement', details: { height: 250 } }, { now })).errors).toEqual(['heightInvalid']);
        expect(keys(checkActivityInput({ type: 'measurement', details: { temperature: 28 } }, { now })).errors).toEqual(['temperatureInvalid']);
        expect(keys(checkActivityInput({ type: 'measurement', details: { temperature: 39.8 } }, { now })).warnings).toEqual(['temperatureUnusual']);
    });

    it('blocks a time still to come, with a few minutes of slack', () => {
        expect(keys(checkActivityInput({ type: 'bath', timestamp: at('10:03'), details: {} }, { now })).errors).toEqual([]);
        expect(keys(checkActivityInput({ type: 'bath', timestamp: at('11:00'), details: {} }, { now })).errors).toEqual(['futureTime']);
    });

    it('leaves bath and memo without required fields', () => {
        expect(keys(checkActivityInput({ type: 'bath', details: {} }, { now }))).toEqual({ errors: [], warnings: [] });
        expect(keys(checkActivityInput({ type: 'memo', details: { notes: '' } }, { now }))).toEqual({ errors: [], warnings: [] });
    });
});
