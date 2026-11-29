// Utility to calculate daily stats for a given date
import { drinkKindOf } from './drinks';

interface Activity {
    id: string;
    type: 'feeding' | 'juice' | 'sleep' | 'diaper' | 'measurement' | 'memo' | 'bath';
    timestamp: Date;
    details: any;
}

interface Stats {
    feeding: { count: number; totalAmount: number };
    solid: { count: number; totalAmount: number };
    /** Fruit juice: ml in total and the fruits, in the order first drunk that day. */
    juice: { count: number; totalAmount: number; fruits: string[] };
    /** R1 yogurt drink. */
    r1: { count: number; totalAmount: number };
    /** Any other drink (not milk), with the names as typed. */
    otherDrinks: { count: number; totalAmount: number; names: string[] };
    /** Every drink that is not milk (juice + R1 + others) together. */
    drinks: { count: number; totalAmount: number };
    urine: { count: number };
    stool: { count: number };
    sleep: { count: number; totalDuration: number };
}

export function calculateStatsForDate(activities: Activity[], date: Date): Stats {
    const stats = {
        feeding: { count: 0, totalAmount: 0 },
        solid: { count: 0, totalAmount: 0 },
        juice: { count: 0, totalAmount: 0, fruits: [] as string[] },
        r1: { count: 0, totalAmount: 0 },
        otherDrinks: { count: 0, totalAmount: 0, names: [] as string[] },
        drinks: { count: 0, totalAmount: 0 },
        urine: { count: 0 },
        stool: { count: 0 },
        sleep: { count: 0, totalDuration: 0 }
    };
    activities.forEach((activity: Activity) => {
        const actDate = new Date(activity.timestamp);
        if (
            actDate.getFullYear() === date.getFullYear() &&
            actDate.getMonth() === date.getMonth() &&
            actDate.getDate() === date.getDate()
        ) {
            if (activity.type === 'feeding') {
                if (activity.details?.foodType === 'solid') {
                    stats.solid.count++;
                    if (activity.details.amount) stats.solid.totalAmount += Number(activity.details.amount);
                } else {
                    stats.feeding.count++;
                    if (activity.details && activity.details.amount) stats.feeding.totalAmount += Number(activity.details.amount);
                }
            } else if (activity.type === 'juice') {
                const ml = Number(activity.details?.amount) || 0;
                const name = String(activity.details?.fruit || '').trim();
                const addName = (names: string[]) => {
                    if (name && !names.some((other) => other.toLocaleLowerCase() === name.toLocaleLowerCase())) names.push(name);
                };
                stats.drinks.count++;
                stats.drinks.totalAmount += ml;
                const kind = drinkKindOf(activity.details);
                if (kind === 'r1') {
                    stats.r1.count++;
                    stats.r1.totalAmount += ml;
                } else if (kind === 'other') {
                    stats.otherDrinks.count++;
                    stats.otherDrinks.totalAmount += ml;
                    addName(stats.otherDrinks.names);
                } else {
                    stats.juice.count++;
                    stats.juice.totalAmount += ml;
                    addName(stats.juice.fruits);
                }
            } else if (activity.type === 'sleep') {
                stats.sleep.count++;
                if (activity.details && activity.details.duration) stats.sleep.totalDuration += activity.details.duration;
            } else if (activity.type === 'diaper') {
                if (activity.details && activity.details.isUrine) stats.urine.count++;
                if (activity.details && activity.details.isStool) stats.stool.count++;
            }
        }
    });
    return stats;
}
