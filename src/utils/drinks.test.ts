import { drinkKindOf, lastDrinkOf, suggestDrinkNames, suggestJuiceFruits } from './drinks';

describe('suggestJuiceFruits', () => {
  it('puts recently drunk fruits first, then the defaults, without duplicates', () => {
    const activities = [
      { type: 'juice', timestamp: new Date(2026, 10, 27, 9), details: { fruit: 'Táo' } },
      { type: 'juice', timestamp: new Date(2026, 10, 28, 9), details: { fruit: ' Lê  ' } },
      { type: 'juice', timestamp: new Date(2026, 10, 26, 9), details: { fruit: '' } },
      { type: 'feeding', timestamp: new Date(2026, 10, 28, 10), details: { fruit: 'Sữa' } }
    ];
    expect(suggestJuiceFruits(activities, ['Cam', 'táo', 'Nho'])).toEqual(['Lê', 'Táo', 'Cam', 'Nho']);
  });

  it('keeps at most `count` fruits', () => {
    expect(suggestJuiceFruits([], ['A', 'B', 'C'], 2)).toEqual(['A', 'B']);
  });
});

describe('drinks other than milk', () => {
  const activities = [
    { type: 'juice', timestamp: new Date(2026, 10, 28, 9), details: { fruit: 'Cam', amount: 40 } },
    { type: 'juice', timestamp: new Date(2026, 10, 28, 10), details: { drink: 'r1', fruit: '', amount: 50 } },
    { type: 'juice', timestamp: new Date(2026, 10, 28, 11), details: { drink: 'other', fruit: 'Trà lúa mạch', amount: 60 } },
    { type: 'juice', timestamp: new Date(2026, 10, 29, 8), details: { drink: 'r1', fruit: '', amount: 112 } }
  ];

  it('reads old records without `drink` as fruit juice', () => {
    expect(drinkKindOf({ fruit: 'Cam' })).toBe('juice');
    expect(drinkKindOf(undefined)).toBe('juice');
    expect(drinkKindOf({ drink: 'r1' })).toBe('r1');
  });

  it('keeps each drink apart for chips and the last entry', () => {
    expect(suggestDrinkNames(activities, ['Nước lọc'], 'other')).toEqual(['Trà lúa mạch', 'Nước lọc']);
    expect(suggestDrinkNames(activities, [], 'juice')).toEqual(['Cam']);
    expect(lastDrinkOf(activities, 'r1')?.details.amount).toBe(112);
    expect(lastDrinkOf(activities, 'juice')?.details.fruit).toBe('Cam');
  });
});
