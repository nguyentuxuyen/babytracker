// Drinks other than milk (fruit juice, R1 yogurt drink, anything else) are stored as
// `juice` records with `details.drink`; milk stays a feeding. These helpers are shared by
// the drink form, the day summary and the timeline.
import type { DrinkKind } from '../domain/activitySchema.mjs';

export type { DrinkKind };

/** What the drink form can log: milk (a feeding) or one of the other drinks. */
export type DrinkChoice = 'milk' | DrinkKind;
export const DRINK_CHOICES: DrinkChoice[] = ['milk', 'juice', 'r1', 'other'];

/** Which drink a `juice` record is; older records without `drink` are fruit juice. */
export const drinkKindOf = (details: unknown): DrinkKind => {
    const drink = (details as { drink?: unknown } | null | undefined)?.drink;
    return drink === 'r1' || drink === 'other' ? drink : 'juice';
};

// Quick-pick amounts in ml for each drink. An R-1 drink bottle is 112 ml.
export const DRINK_AMOUNTS: Record<DrinkKind, number[]> = {
    juice: [30, 50, 60, 90, 120],
    r1: [30, 50, 60, 90, 112],
    other: [30, 50, 100, 150, 200]
};

type DrinkLike = {
    type: string;
    timestamp: Date | string;
    details?: { fruit?: unknown; drink?: unknown; amount?: unknown } | null;
};

const newestFirst = <T extends DrinkLike>(activities: T[]) => [...activities]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

/** The newest record of this drink, to start the form from it. */
export const lastDrinkOf = <T extends DrinkLike>(activities: T[], kind: DrinkKind): T | undefined => newestFirst(
    activities.filter((activity) => activity.type === 'juice' && drinkKindOf(activity.details) === kind)
)[0];

/**
 * Names for the chips (fruits for juice, drink names for `other`): the ones logged lately
 * (newest first, without duplicates, case-insensitive), topped up with `defaults` while
 * there is little history.
 */
export const suggestDrinkNames = (activities: DrinkLike[], defaults: string[], kind: DrinkKind = 'juice', count = 6): string[] => {
    const seen = new Set<string>();
    const result: string[] = [];
    const add = (name: string) => {
        const clean = name.replace(/\s+/g, ' ').trim();
        const key = clean.toLocaleLowerCase();
        if (!clean || seen.has(key) || result.length >= count) return;
        seen.add(key);
        result.push(clean);
    };
    newestFirst(activities.filter((activity) => activity.type === 'juice'
        && drinkKindOf(activity.details) === kind
        && typeof activity.details?.fruit === 'string'))
        .forEach((activity) => add(String(activity.details?.fruit)));
    defaults.forEach(add);
    return result;
};

/** Fruit-juice chips (kept for older imports). */
export const suggestJuiceFruits = (activities: DrinkLike[], defaults: string[], count = 6): string[] => (
    suggestDrinkNames(activities, defaults, 'juice', count)
);
