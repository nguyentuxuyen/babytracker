import React from 'react';
import ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import '../i18n';
import TimelinePage from './TimelinePage';
import { firestore } from '../firebase/firestore';

const day = new Date(2026, 9, 31, 12, 0);
const milk = { id: 'milk-1', babyId: 'u1', type: 'feeding', timestamp: new Date(2026, 9, 31, 9, 15), details: { amount: 120, foodType: 'milk' } };
const meal = {
    id: 'meal-1', babyId: 'u1', type: 'feeding', timestamp: new Date(2026, 9, 31, 11, 0),
    details: { amount: 65, foodType: 'solid', foodItem: 'Cơm, Chuối', foodItems: ['Cơm', 'Chuối'], foodGrams: [50, 15], foodPreference: 'normal', notes: '' }
};

vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
vi.mock('../contexts/BabyContext', () => ({ useBaby: () => ({ baby: { id: 'u1', name: 'Bé' } }) }));
vi.mock('../contexts/DateContext', () => ({ useDateContext: () => ({ selectedDate: day, setSelectedDate: vi.fn() }) }));
vi.mock('../hooks/useSleepTimer', () => ({ useSleepTimer: () => ({ ongoingSleep: null, elapsedSeconds: 0 }) }));
vi.mock('../components/common/RecentDaysStrip', () => ({ default: () => null }));
const measure = { id: 'measure-1', babyId: 'u1', type: 'measurement', timestamp: new Date(2026, 9, 31, 8, 0), details: { weight: 9200, height: 74, temperature: null, notes: '' } };
let emitActivities: (list: unknown[]) => void = () => undefined;
vi.mock('../firebase/firestore', () => ({
    firestore: {
        // Live list: answers right away (from this device's cache), keeps the callback for later changes.
        subscribeActivitiesByDateRange: vi.fn((_uid: string, _date: Date, _days: number, onData: (list: unknown[]) => void) => {
            emitActivities = onData;
            onData([milk, meal]);
            return () => undefined;
        }),
        deleteActivity: vi.fn(async () => true),
        updateActivity: vi.fn(async () => true),
        getFoodItems: vi.fn(async () => ['Bí đỏ', 'Chuối', 'Cơm']),
        addFoodItem: vi.fn(async () => true)
    }
}));

let container: HTMLDivElement;
// Each record is one tappable card that opens the edit dialog; delete lives in that dialog.
const cards = () => [...container.querySelectorAll('.MuiCardActionArea-root')] as HTMLButtonElement[];
const editButtonFor = (text: string) => cards().find((card) => card.textContent?.includes(text)) as HTMLButtonElement;
const openDelete = async () => {
    act(() => cards()[0].click());
    await act(async () => dialogButton('Xoá').click());
};
const setInput = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
};
const dialogButton = (text: string) =>
    [...document.querySelectorAll('[role="dialog"] button')].find((item) => item.textContent === text) as HTMLButtonElement;

beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
        ReactDOM.render(<TimelinePage />, container);
    });
});

afterEach(() => {
    act(() => {
        ReactDOM.unmountComponentAtNode(container);
    });
    container.remove();
    vi.clearAllMocks();
});

describe('TimelinePage delete', () => {
    it('asks for confirmation and keeps the record when cancelled', async () => {
        await openDelete();

        expect([...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.textContent?.includes('Xoá bản ghi này?'))).toBe(true);
        await act(async () => dialogButton('Huỷ').click());

        expect(cards()).toHaveLength(2);
        expect(firestore.deleteActivity).not.toHaveBeenCalled();
    });

    it('removes the record only after the user confirms', async () => {
        await openDelete();
        await act(async () => dialogButton('Xoá bản ghi').click());

        expect(cards()).toHaveLength(1);
        expect(document.body.textContent).toContain('Hoàn tác');
    });

    it('keeps a record waiting in the undo bar hidden when the live list updates', async () => {
        await openDelete();
        await act(async () => dialogButton('Xoá bản ghi').click());
        await act(async () => emitActivities([milk, meal]));

        expect(cards()).toHaveLength(1);
    });
});

describe('TimelinePage live list', () => {
    it('shows records added on another device without reopening the page', async () => {
        const diaper = { id: 'diaper-1', babyId: 'u1', type: 'diaper', timestamp: new Date(2026, 9, 31, 11, 30), details: { isUrine: true } };
        expect(cards()).toHaveLength(2);
        await act(async () => emitActivities([diaper, milk, meal]));
        expect(cards()).toHaveLength(3);
    });
});

describe('TimelinePage edit of a solid-food meal', () => {
    it('edits the dishes and the grams of each one', async () => {
        act(() => editButtonFor('Cơm').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const grams = (food: string) => dialog.querySelector(`input[aria-label="Lượng ${food} (g)"]`) as HTMLInputElement;
        expect(grams('Cơm').value).toBe('50');
        expect(grams('Chuối').value).toBe('15');

        // Remove banana, add avocado and give it its grams.
        const removeBanana = [...dialog.querySelectorAll('.MuiChip-root')]
            .find((chip) => chip.textContent === 'Chuối')!.querySelector('.MuiChip-deleteIcon') as SVGElement;
        act(() => { removeBanana.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        const foodInput = dialog.querySelector('input[placeholder]:not([type="number"]):not([type="time"])') as HTMLInputElement;
        act(() => setInput(foodInput, 'Bơ'));
        act(() => { foodInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
        act(() => setInput(grams('Bơ'), '20'));

        expect(dialog.textContent).toContain('Tổng 70g');
        await act(async () => dialogButton('Lưu').click());

        expect(firestore.updateActivity).toHaveBeenCalledWith('u1', 'meal-1', expect.objectContaining({
            details: expect.objectContaining({ foodItems: ['Cơm', 'Bơ'], foodItem: 'Cơm, Bơ', foodGrams: [50, 20], amount: 70 })
        }));
    });

    it('suggests saved dish names while typing and saves a new name to the menu', async () => {
        await act(async () => editButtonFor('Cơm').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const foodInput = dialog.querySelector('input[placeholder]:not([type="number"]):not([type="time"])') as HTMLInputElement;
        act(() => { foodInput.focus(); setInput(foodInput, 'bi do'); });

        // Accent-insensitive; dishes already in the meal are not offered again.
        const options = () => [...document.querySelectorAll('[role="option"]')].map((item) => item.textContent);
        expect(options()).toEqual(['Bí đỏ']);
        act(() => setInput(foodInput, 'c'));
        expect(options()).not.toContain('Cơm');

        act(() => setInput(foodInput, 'bi'));
        const pumpkin = [...document.querySelectorAll('[role="option"]')].find((item) => item.textContent === 'Bí đỏ') as HTMLElement;
        act(() => pumpkin.click());
        expect([...dialog.querySelectorAll('.MuiChip-root')].map((chip) => chip.textContent)).toContain('Bí đỏ');

        act(() => setInput(foodInput, 'Táo'));
        act(() => { foodInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
        await act(async () => dialogButton('Lưu').click());

        const saved = (firestore.updateActivity as ReturnType<typeof vi.fn>).mock.calls[0][2].details;
        expect(saved.foodItems).toEqual(['Cơm', 'Chuối', 'Bí đỏ', 'Táo']);
        expect(firestore.addFoodItem).toHaveBeenCalledTimes(1);
        expect(firestore.addFoodItem).toHaveBeenCalledWith('u1', 'Táo');
    });

    it('drops a dish and its grams with the ✕ on its grams row', async () => {
        act(() => editButtonFor('Cơm').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const remove = dialog.querySelector('button[aria-label="Bỏ món Chuối"]') as HTMLButtonElement;
        act(() => remove.click());

        expect(dialog.querySelector('input[aria-label="Lượng Chuối (g)"]')).toBeNull();
        await act(async () => dialogButton('Lưu').click());

        const saved = (firestore.updateActivity as ReturnType<typeof vi.fn>).mock.calls[0][2].details;
        expect(saved.foodItems).toEqual(['Cơm']);
        expect(saved.foodItem).toBe('Cơm');
        expect(saved.foodGrams).toBeUndefined();
    });
});

describe('TimelinePage edit of a measurement', () => {
    it('shows weight, height and temperature like the add form and saves them', async () => {
        await act(async () => emitActivities([milk, meal, measure]));
        act(() => editButtonFor('9200g').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const field = (label: string) => [...dialog.querySelectorAll('.MuiTextField-root')]
            .find((item) => item.querySelector('label')?.textContent?.startsWith(label))!.querySelector('input') as HTMLInputElement;
        expect(field('Cân nặng').value).toBe('9200');
        expect(field('Chiều cao').value).toBe('74');
        expect(field('Nhiệt độ').value).toBe('');

        act(() => setInput(field('Cân nặng'), '9350'));
        act(() => setInput(field('Nhiệt độ'), '36.8'));
        act(() => setInput(field('Chiều cao'), ''));
        await act(async () => dialogButton('Lưu').click());

        expect(firestore.updateActivity).toHaveBeenCalledWith('u1', 'measure-1', expect.objectContaining({
            details: expect.objectContaining({ weight: 9350, height: null, temperature: 36.8 })
        }));
    });

    it('does not save a milk feed edited to 0 ml and says why', async () => {
        act(() => editButtonFor('120').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const amount = [...dialog.querySelectorAll('.MuiTextField-root')]
            .find((item) => item.querySelector('label')?.textContent?.startsWith('Lượng'))!.querySelector('input') as HTMLInputElement;
        act(() => setInput(amount, '0'));
        await act(async () => dialogButton('Lưu').click());

        expect(firestore.updateActivity).not.toHaveBeenCalled();
        expect(dialog.textContent).toContain('Nhập số ml (lớn hơn 0).');

        act(() => setInput(amount, '150'));
        expect(dialog.querySelector('[role="alert"]')).toBeNull();
        await act(async () => dialogButton('Lưu').click());
        expect(firestore.updateActivity).toHaveBeenCalledWith('u1', 'milk-1', expect.objectContaining({
            details: expect.objectContaining({ amount: 150 })
        }));
    });

    it('asks once more before saving an unusual amount', async () => {
        act(() => editButtonFor('120').click());
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement;
        const amount = [...dialog.querySelectorAll('.MuiTextField-root')]
            .find((item) => item.querySelector('label')?.textContent?.startsWith('Lượng'))!.querySelector('input') as HTMLInputElement;
        act(() => setInput(amount, '480'));
        await act(async () => dialogButton('Lưu').click());
        expect(firestore.updateActivity).not.toHaveBeenCalled();
        expect(dialog.textContent).toContain('Nếu đúng, bấm Lưu lần nữa.');

        await act(async () => dialogButton('Lưu').click());
        expect(firestore.updateActivity).toHaveBeenCalledWith('u1', 'milk-1', expect.objectContaining({
            details: expect.objectContaining({ amount: 480 })
        }));
    });
});
