// Checks what the user typed before an activity is saved (add form, Nhật ký edit, AI log).
// The schema (activitySchema.mjs) only rejects garbage; this catches a forgotten field
// (0 ml, a diaper with nothing ticked) and asks again for an unusual number.
//
// `errors` block the save. `warnings` are saved only after the user confirms.
// Each issue is { field, key, params? }: `key` is an i18n key under `validation.`.

// Small clock differences between devices are fine.
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

// Same hard limits as the schema, so the form says why instead of "save failed".
const MAX_AMOUNT = 2000;
const MAX_SLEEP_MINUTES = 24 * 60;
const MAX_WEIGHT_G = 50000;
const MAX_HEIGHT_CM = 200;
const MIN_TEMPERATURE = 30;
const MAX_TEMPERATURE = 45;

// Above these the user is asked "is this right?".
const UNUSUAL = {
    milkMl: 400,
    drinkMl: 300,
    solidG: 500,
    sleepMinutes: 12 * 60,
    weightMinG: 1000, // below: probably typed in kg
    weightMaxG: 30000,
    heightMinCm: 30,
    heightMaxCm: 130,
    temperatureLow: 35.5,
    temperatureHigh: 39.5
};

const toNumber = (value) => {
    if (value === null || value === undefined || value === '') return undefined;
    const parsed = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : NaN;
};

const toTime = (value) => {
    if (!value) return undefined;
    if (value instanceof Date) return value.getTime();
    if (typeof value.toDate === 'function') return value.toDate().getTime();
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : undefined;
};

const foodsOf = (details) => {
    if (Array.isArray(details.foodItems)) return details.foodItems.filter((food) => String(food || '').trim());
    return String(details.foodItem || '').split(',').map((food) => food.trim()).filter(Boolean);
};

const isSolidFeeding = (details) => details.foodType === 'solid'
    || (details.foodType !== 'milk' && foodsOf(details).length > 0);

/**
 * @param {{ type: string, timestamp?: unknown, details?: Record<string, unknown> }} activity
 * @param {{ now?: Date }} [options]
 */
const checkActivityInput = (activity, options = {}) => {
    const errors = [];
    const warnings = [];
    const details = (activity && activity.details) || {};
    const type = activity && activity.type;
    const now = (options.now || new Date()).getTime();

    const checkAmount = (field, unusualAbove, unit) => {
        const amount = toNumber(details.amount);
        if (amount === undefined || Number.isNaN(amount) || amount <= 0) {
            errors.push({ field, key: unit === 'g' ? 'gramsRequired' : 'amountRequired' });
        } else if (amount > MAX_AMOUNT) {
            errors.push({ field, key: 'amountTooLarge', params: { amount, max: MAX_AMOUNT, unit } });
        } else if (amount > unusualAbove) {
            warnings.push({ field, key: 'amountUnusual', params: { amount, unit } });
        }
    };

    if (type === 'feeding') {
        if (isSolidFeeding(details)) {
            if (foodsOf(details).length === 0) errors.push({ field: 'foods', key: 'foodRequired' });
            // Grams are optional for solids: many meals are not weighed.
            const grams = toNumber(details.amount);
            if (grams !== undefined && !Number.isNaN(grams) && grams > MAX_AMOUNT) {
                errors.push({ field: 'amount', key: 'amountTooLarge', params: { amount: grams, max: MAX_AMOUNT, unit: 'g' } });
            } else if (grams !== undefined && grams > UNUSUAL.solidG) {
                warnings.push({ field: 'amount', key: 'amountUnusual', params: { amount: grams, unit: 'g' } });
            }
        } else {
            checkAmount('amount', UNUSUAL.milkMl, 'ml');
        }
    }

    if (type === 'juice') checkAmount('amount', UNUSUAL.drinkMl, 'ml');

    if (type === 'sleep') {
        const minutes = toNumber(details.duration);
        if (minutes === undefined || Number.isNaN(minutes) || minutes <= 0) {
            errors.push({ field: 'duration', key: 'sleepRequired' });
        } else if (minutes > MAX_SLEEP_MINUTES) {
            errors.push({ field: 'duration', key: 'sleepTooLong' });
        } else if (minutes > UNUSUAL.sleepMinutes) {
            warnings.push({ field: 'duration', key: 'sleepUnusual', params: { hours: Math.floor(minutes / 60), minutes: Math.round(minutes % 60) } });
        }
    }

    if (type === 'diaper' && !details.isUrine && !details.isStool) {
        errors.push({ field: 'diaper', key: 'diaperRequired' });
    }

    if (type === 'measurement') {
        const weight = toNumber(details.weight);
        const height = toNumber(details.height);
        const temperature = toNumber(details.temperature);
        if (weight === undefined && height === undefined && temperature === undefined) {
            errors.push({ field: 'measurement', key: 'measurementRequired' });
        }
        if (weight !== undefined) {
            if (Number.isNaN(weight) || weight <= 0 || weight > MAX_WEIGHT_G) {
                errors.push({ field: 'weight', key: 'weightInvalid', params: { max: MAX_WEIGHT_G } });
            } else if (weight < UNUSUAL.weightMinG) {
                warnings.push({ field: 'weight', key: 'weightMaybeKg', params: { weight } });
            } else if (weight > UNUSUAL.weightMaxG) {
                warnings.push({ field: 'weight', key: 'weightUnusual', params: { weight } });
            }
        }
        if (height !== undefined) {
            if (Number.isNaN(height) || height <= 0 || height > MAX_HEIGHT_CM) {
                errors.push({ field: 'height', key: 'heightInvalid', params: { max: MAX_HEIGHT_CM } });
            } else if (height < UNUSUAL.heightMinCm || height > UNUSUAL.heightMaxCm) {
                warnings.push({ field: 'height', key: 'heightUnusual', params: { height } });
            }
        }
        if (temperature !== undefined) {
            if (Number.isNaN(temperature) || temperature < MIN_TEMPERATURE || temperature > MAX_TEMPERATURE) {
                errors.push({ field: 'temperature', key: 'temperatureInvalid', params: { min: MIN_TEMPERATURE, max: MAX_TEMPERATURE } });
            } else if (temperature < UNUSUAL.temperatureLow || temperature > UNUSUAL.temperatureHigh) {
                warnings.push({ field: 'temperature', key: 'temperatureUnusual', params: { temperature } });
            }
        }
    }

    const time = toTime(activity && activity.timestamp);
    if (time !== undefined && time > now + FUTURE_TOLERANCE_MS) {
        errors.push({ field: 'time', key: 'futureTime' });
    }

    return { errors, warnings };
};

export { checkActivityInput, FUTURE_TOLERANCE_MS, UNUSUAL };
