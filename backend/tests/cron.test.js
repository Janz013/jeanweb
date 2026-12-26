/** Timed jobs: one runner for the server's timer and for an outside cron job (POST /api/cron/run). */
const SECRET = 'cron-secret-for-tests-0123456789abcdef';
process.env.CRON_SECRET = SECRET;

// The real jobs are tested in their own files: here they are stand-ins that record each call.
jest.mock('../src/services/reminderService', () => ({ runOnce: jest.fn().mockResolvedValue({ trip: 0, payment: 0 }) }));
jest.mock('../src/services/autoCompleteService', () => ({ runOnce: jest.fn().mockResolvedValue({ completed: 0 }) }));
jest.mock('../src/services/dailyDepartureService', () => ({ fill: jest.fn().mockResolvedValue(0) }));
jest.mock('../src/services/privacyService', () => ({ runRetention: jest.fn().mockResolvedValue({}) }));
jest.mock('../src/services/storageService', () => ({ cleanUp: jest.fn().mockResolvedValue({}) }));

const request = require('supertest');
const app = require('../src/app');
const tasks = require('../src/services/scheduledTasks');
const reminders = require('../src/services/reminderService');
const departures = require('../src/services/dailyDepartureService');

const MIN = 60 * 1000;
const ALL = ['reminders', 'autoComplete', 'dailyDepartures', 'retention', 'storage'];

beforeEach(() => {
  tasks.reset();
  jest.clearAllMocks();
  for (const k of ['REMINDERS_ENABLED', 'AUTO_COMPLETE_ENABLED', 'DAILY_DEPARTURES_ENABLED', 'RETENTION_ENABLED']) delete process.env[k];
});

describe('runDue', () => {
  test('runs every job the first time, then each only when its interval has passed', async () => {
    const t0 = Date.parse('2026-12-21T00:00:00Z');
    expect(await tasks.runDue({ now: t0 })).toEqual({ ran: ALL, skipped: [], failed: [] });
    // 15 minutes later (a cron job every 15 minutes): nothing is due yet.
    expect((await tasks.runDue({ now: t0 + 15 * MIN })).ran).toEqual([]);
    // About 30 minutes later: reminders again (a cron job is never exactly on time).
    expect((await tasks.runDue({ now: t0 + 29 * MIN })).ran).toEqual(['reminders']);
    expect((await tasks.runDue({ now: t0 + 6 * 60 * MIN })).ran).toEqual(['reminders', 'autoComplete', 'dailyDepartures']);
    expect((await tasks.runDue({ now: t0 + 24 * 60 * MIN })).ran).toEqual(ALL);
    expect(reminders.runOnce).toHaveBeenCalledTimes(4);
  });

  test('a failed job is tried again on the next call, and does not stop the others', async () => {
    reminders.runOnce.mockRejectedValueOnce(new Error('mail down'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const t0 = Date.now();
    expect(await tasks.runDue({ now: t0 })).toEqual({ ran: ['autoComplete', 'dailyDepartures', 'retention', 'storage'], skipped: [], failed: ['reminders'] });
    expect((await tasks.runDue({ now: t0 + MIN })).ran).toEqual(['reminders']);
    spy.mockRestore();
  });

  test('never runs the same job twice at the same moment', async () => {
    let finish;
    departures.fill.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const t0 = Date.now();
    const first = tasks.runDue({ now: t0 });
    await new Promise((r) => setImmediate(r));
    // A day later it is due again, but the run still in progress blocks a second copy.
    const second = await tasks.runDue({ now: t0 + 24 * 60 * MIN });
    expect(second.skipped).toContain('dailyDepartures');
    finish(0);
    await first;
    expect(departures.fill).toHaveBeenCalledTimes(1);
  });

  test('a job turned off in the settings is skipped', async () => {
    process.env.REMINDERS_ENABLED = 'false';
    const r = await tasks.runDue();
    expect(r.skipped).toContain('reminders');
    expect(reminders.runOnce).not.toHaveBeenCalled();
  });
});

describe('POST /api/cron/run', () => {
  test('needs the secret; with it, runs the due jobs', async () => {
    expect((await request(app).post('/api/cron/run')).status).toBe(401);
    expect((await request(app).post('/api/cron/run').set('Authorization', 'Bearer wrong')).status).toBe(401);
    expect((await request(app).post('/api/cron/run').set('Authorization', `Bearer ${SECRET}x`)).status).toBe(401);
    expect(reminders.runOnce).not.toHaveBeenCalled();

    const ok = await request(app).post('/api/cron/run').set('Authorization', `Bearer ${SECRET}`);
    expect(ok.status).toBe(200);
    expect(ok.body.data.ran).toEqual(ALL);
    // Straight away again: nothing is due.
    const again = await request(app).post('/api/cron/run').set('X-Cron-Key', SECRET);
    expect(again.status).toBe(200);
    expect(again.body.data.ran).toEqual([]);
  });

  test('is not a GET address (a link or crawler cannot trigger it)', async () => {
    expect((await request(app).get('/api/cron/run')).status).toBe(404);
  });
});

describe('without CRON_SECRET', () => {
  test('the address is off', async () => {
    let offApp;
    const saved = process.env.CRON_SECRET;
    process.env.CRON_SECRET = '';
    jest.isolateModules(() => {
      offApp = require('../src/app');
    });
    process.env.CRON_SECRET = saved;
    expect((await request(offApp).post('/api/cron/run').set('Authorization', 'Bearer ')).status).toBe(404);
  });

  test('a short secret is refused at start-up', () => {
    const saved = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'too-short';
    const exit = jest.spyOn(process, 'exit').mockImplementation(() => {
      throw new Error('exit');
    });
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => jest.isolateModules(() => require('../src/config/env'))).toThrow('exit');
    expect(err.mock.calls[0][0]).toMatch('CRON_SECRET must be at least 32 characters');
    exit.mockRestore();
    err.mockRestore();
    process.env.CRON_SECRET = saved;
  });
});

afterAll(() => require('../src/config/prisma').$disconnect());
