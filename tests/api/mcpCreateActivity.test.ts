// @vitest-environment node
import { call, createFakeDb, loadHandler, type FakeDb } from './harness';

const UID = 'parent';
const auth = { authorization: 'Bearer good-token' };

let db: FakeDb;
let handler: ReturnType<typeof loadHandler>;

beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db = createFakeDb();
    handler = loadHandler('mcp.js', { db, uid: UID });
});

afterEach(() => vi.restoreAllMocks());

const activityDocs = () => [...db.docs.keys()].filter((key) => key.startsWith(`users/${UID}/activities/`));

describe('POST /api/mcp create_activity', () => {
    it('refuses a milk feed with 0 ml and says what is missing', async () => {
        const res = await call(handler, {
            headers: auth,
            body: { tool: 'create_activity', params: { activityType: 'feeding', details: { foodType: 'milk', amount: 0 } } }
        });
        expect(res.statusCode).toBe(400);
        expect(res.body).toMatchObject({ code: 'ACTIVITY_INCOMPLETE', issues: [{ field: 'amount', key: 'amountRequired' }] });
        expect(activityDocs()).toEqual([]);
    });

    it('saves a milk feed with ml', async () => {
        const res = await call(handler, {
            headers: auth,
            body: { tool: 'create_activity', params: { activityType: 'feeding', details: { foodType: 'milk', amount: 150 } } }
        });
        expect(res.statusCode).toBe(200);
        expect(activityDocs()).toHaveLength(1);
    });
});
