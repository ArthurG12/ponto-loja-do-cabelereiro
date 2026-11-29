import test from 'node:test';
import assert from 'node:assert/strict';
import { apurate, computeDay, coversDay } from './time.js';

const day = '2026-11-02';
const fullDay = {
  employee_id: 'employee-1',
  category: 'atestado',
  starts_at: '2026-11-02T00:00:00-03:00',
  ends_at: '2026-11-03T00:00:00-03:00',
};
const completeMarks = [
  { punch_type: 'entrada', recorded_at: '2026-11-02T11:00:00Z' },
  { punch_type: 'saida_intervalo', recorded_at: '2026-11-02T15:00:00Z' },
  { punch_type: 'retorno_intervalo', recorded_at: '2026-11-02T16:00:00Z' },
  { punch_type: 'saida', recorded_at: '2026-11-02T20:00:00Z' },
];

test('a justification ending at local midnight does not cover the following day', () => {
  assert.equal(coversDay(fullDay, '2026-11-02'), true);
  assert.equal(coversDay(fullDay, '2026-11-03'), false);
});

test('only a full-local-day justification abates a day without marks', () => {
  const full = computeDay('A', day, [], fullDay, '2026-11-04');
  assert.equal(full.expected, 0);
  assert.equal(full.balance, 0);
  assert.equal(full.fullyExcused, true);

  const partial = computeDay('A', day, [], {
    ...fullDay,
    starts_at: '2026-11-02T09:00:00-03:00',
    ends_at: '2026-11-02T12:00:00-03:00',
  }, '2026-11-04');
  assert.equal(partial.expected, 480);
  assert.equal(partial.balance, null);
  assert.equal(partial.fullyExcused, false);
  assert.equal(partial.missing, false);
});

test('does not calculate balance when marks coexist with a justification', () => {
  const row = computeDay('A', day, completeMarks, fullDay, '2026-11-04');
  assert.equal(row.worked, 480);
  assert.equal(row.expected, 480);
  assert.equal(row.balance, null);
});

test('monthly apuration retains every overlapping justification instead of picking one', () => {
  const employee = { id: 'employee-1', schedule_code: 'A' };
  const justifications = [
    fullDay,
    { ...fullDay, category: 'outro', starts_at: '2026-11-02T10:00:00-03:00', ends_at: '2026-11-02T11:00:00-03:00' },
  ];
  const report = apurate(employee, [], justifications, '2026-11', '2026-11-04');
  const row = report.rows.find((item) => item.dayKey === day);
  assert.equal(row.justifications.length, 2);
  assert.equal(row.fullyExcused, false);
  assert.equal(row.balance, null);
  assert.equal(report.totals.reviewRequired, 1);
});


test('does not infer abono from the generic other category, even for a full day', () => {
  const generic = { ...fullDay, category: 'outro' };
  const row = computeDay('A', day, [], generic, '2026-11-04');
  assert.equal(row.expected, 480);
  assert.equal(row.balance, null);
  assert.equal(row.fullyExcused, false);
});


test('recognizes legacy 23:59 inclusive end as a full local day', () => {
  const legacy = { ...fullDay, ends_at: '2026-11-02T23:59:00-03:00' };
  const row = computeDay('A', day, [], legacy, '2026-11-04');
  assert.equal(row.fullyExcused, true);
  assert.equal(row.expected, 0);
  assert.equal(row.balance, 0);
});


test('does not widen legacy full-day treatment to arbitrary 23:59 timestamps', () => {
  const almostFull = { ...fullDay, ends_at: '2026-11-02T23:59:30-03:00' };
  const row = computeDay('A', day, [], almostFull, '2026-11-04');
  assert.equal(row.fullyExcused, false);
  assert.equal(row.expected, 480);
  assert.equal(row.balance, null);
});
