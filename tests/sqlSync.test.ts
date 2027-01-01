// 화면 쪽 규칙(TS)과 서버 규칙(SQL)이 같은지. 한쪽만 고치면 여기서 실패해요.
import { readFileSync } from 'fs';
import { join } from 'path';
import { HARD_CHAR, PITY_HARD } from '../src/game/economy';
import { PITY_AT, RATE_SSR, RATE_SR_OR_BETTER } from '../src/game/gacha';
import { STAGES } from '../src/game/stages';

const sql = (f: string) => readFileSync(join(__dirname, '..', 'supabase', f), 'utf8');
const latest = sql('v5.sql');
const v3 = sql('v3.sql');

test('서버 최대 스테이지 = 게임 스테이지 수', () => {
  const max = [...latest.matchAll(/p_stage > (\d+) then raise exception 'invalid stage'/g)].map((m) => Number(m[1]));
  expect(max.length).toBeGreaterThan(0);
  for (const n of max) expect(n).toBe(STAGES.length);
});

test('하드 조각 주인 = SQL _hard_char', () => {
  const m = latest.match(/_hard_char[\s\S]*?array\[([^\]]+)\]/);
  expect(m).not.toBeNull();
  const arr = m![1].split(',').map((s) => s.trim().replace(/'/g, ''));
  expect(arr).toEqual(HARD_CHAR);
  expect(arr).toHaveLength(STAGES.length);
});

test('모집 확률·천장 = SQL gacha_pull_v3', () => {
  const body = v3.slice(v3.indexOf('function public.gacha_pull_v3'));
  expect(body).toContain(`v_roll < ${RATE_SSR} then v_rarity := 'SSR'`);
  expect(body).toContain(`v_roll < ${RATE_SR_OR_BETTER.toFixed(2)} then v_rarity := 'SR'`);
  expect(body).toContain(`v_count >= ${PITY_AT}`);
  expect(PITY_HARD).toBe(PITY_AT);
});

test('migrations 폴더의 SQL이 원본과 같음', () => {
  const dir = join(__dirname, '..', 'supabase', 'migrations');
  const files = require('fs').readdirSync(dir) as string[];
  const pick = (name: string) => files.find((f) => f.endsWith(`_${name}.sql`));
  for (const name of ['v3', 'v5', 'v6']) {
    const f = pick(name);
    expect(f).toBeDefined();
    expect(readFileSync(join(dir, f!), 'utf8')).toBe(sql(`${name}.sql`));
  }
});

test('화면에 보여 주는 확률·가격 = 규칙 = SQL', () => {
  const { GACHA_RATES, GACHA_COST } = require('../src/game/characters');
  const pct = (r: string) => GACHA_RATES.find((x: { rarity: string }) => x.rarity === r).percent / 100;
  expect(pct('SSR')).toBeCloseTo(RATE_SSR);
  expect(pct('SSR') + pct('SR')).toBeCloseTo(RATE_SR_OR_BETTER);
  const body = v3.slice(v3.indexOf('function public.gacha_pull_v3'));
  expect(body).toContain(`p_count = 1 then v_cost := ${GACHA_COST[1]}`);
  expect(body).toContain(`p_count = 10 then v_cost := ${GACHA_COST[10]}`);
});
