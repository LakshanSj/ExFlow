import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  DEFAULT_VISITOR_STATS,
  createEmptyVisitorStats,
  getLocalVisitorStats,
  recordClientVisit,
  __resetSessionVisitTrackingForTests,
} from '../visitorStatsService';

// Mock Supabase app_settings for isolated unit tests
const store: Record<string, unknown> = {};

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: store.exhibition_visitor_stats ? { value: store.exhibition_visitor_stats } : null,
            error: null,
          }),
        }),
      }),
      upsert: async (payload: { key: string; value: unknown }) => {
        store[payload.key] = payload.value;
        return { error: null };
      },
    }),
    channel: () => ({
      send: () => Promise.resolve(),
      on: () => ({ subscribe: () => ({}) }),
    }),
    removeChannel: () => {},
  },
}));

describe('visitorStatsService per-exhibition isolation', () => {
  beforeEach(() => {
    __resetSessionVisitTrackingForTests();
    delete store.exhibition_visitor_stats;
    if (typeof window === 'undefined') {
      const mem: Record<string, string> = {};
      (globalThis as Record<string, unknown>).window = {
        dispatchEvent: () => true,
      };
      (globalThis as Record<string, unknown>).localStorage = {
        getItem: (k: string) => (k in mem ? mem[k] : null),
        setItem: (k: string, v: string) => {
          mem[k] = v;
        },
        removeItem: (k: string) => {
          delete mem[k];
        },
        clear: () => {
          Object.keys(mem).forEach((k) => delete mem[k]);
        },
      };
      (globalThis as Record<string, unknown>).CustomEvent = class {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      };
    } else {
      localStorage.clear();
    }
  });

  it('starts every newly published exhibition at 0 today and 0 all-time', () => {
    expect(DEFAULT_VISITOR_STATS.today_count).toBe(0);
    expect(DEFAULT_VISITOR_STATS.all_time_count).toBe(0);

    const exA = getLocalVisitorStats('ex-a');
    const exB = createEmptyVisitorStats();
    expect(exA.today_count).toBe(0);
    expect(exA.all_time_count).toBe(0);
    expect(exB.today_count).toBe(0);
    expect(exB.all_time_count).toBe(0);
  });

  it('counts visits separately per exhibition starting from 0', async () => {
    await recordClientVisit('ex-a');
    expect(getLocalVisitorStats('ex-a').today_count).toBe(1);
    expect(getLocalVisitorStats('ex-a').all_time_count).toBe(1);
    expect(getLocalVisitorStats('ex-b').today_count).toBe(0);
    expect(getLocalVisitorStats('ex-b').all_time_count).toBe(0);

    // Duplicate visit in same session/day for ex-a does not double-count
    __resetSessionVisitTrackingForTests();
    await recordClientVisit('ex-a');
    expect(getLocalVisitorStats('ex-a').today_count).toBe(1);
    expect(getLocalVisitorStats('ex-a').all_time_count).toBe(1);

    // Visiting ex-b increments only ex-b
    await recordClientVisit('ex-b');
    expect(getLocalVisitorStats('ex-b').today_count).toBe(1);
    expect(getLocalVisitorStats('ex-b').all_time_count).toBe(1);
  });
});
