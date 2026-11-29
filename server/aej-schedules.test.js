import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareAejSchedules } from './aej-schedules.js';

const employee = { id: 'employee-1', link_id: '1' };

test('builds daily AEJ schedule definitions from versioned A/B history', () => {
  const result = prepareAejSchedules({
    employees: [employee],
    history: [
      { employee_id: 'employee-1', schedule_code: 'A', valid_from: '2026-11-01T00:00:00-03:00' },
      { employee_id: 'employee-1', schedule_code: 'B', valid_from: '2026-11-04T12:00:00-03:00' },
    ],
    startDate: '2026-11-02',
    endDate: '2026-11-07',
    marks: [
      { link_id: '1', at: '2026-11-04T08:00:00-03:00', type: 'E', sequence: 1 },
      { link_id: '1', at: '2026-11-05T09:00:00-03:00', type: 'E', sequence: 1 },
      { link_id: '1', at: '2026-11-07T09:00:00-03:00', type: 'E', sequence: 1 },
    ],
  });

  const schedules = Object.fromEntries(result.schedules.map((item) => [item.code, item]));
  assert.equal(schedules['A-SEG-SEX'].duration_minutes, 480);
  assert.deepEqual(schedules['A-SEG-SEX'].pairs, [{ start: '0800', end: '1200' }, { start: '1300', end: '1700' }]);
  assert.equal(schedules['B-SEG-SEX'].duration_minutes, 480);
  assert.equal(schedules['A-SAB'], undefined);
  assert.equal(schedules['B-SAB'].duration_minutes, 240);
  assert.deepEqual(result.marks.map((mark) => mark.schedule_code), ['A-SEG-SEX', 'B-SEG-SEX', 'B-SAB']);
});

test('fails closed when an employee has no effective schedule history', () => {
  assert.throws(() => prepareAejSchedules({
    employees: [employee],
    history: [],
    startDate: '2026-11-02',
    endDate: '2026-11-02',
    marks: [],
  }), /Histórico contratual ausente/);
});

test('does not invent a Sunday contractual schedule for an exceptional first entry', () => {
  assert.throws(() => prepareAejSchedules({
    employees: [employee],
    history: [{ employee_id: 'employee-1', schedule_code: 'A', valid_from: '2026-11-01T00:00:00-03:00' }],
    startDate: '2026-11-01',
    endDate: '2026-11-01',
    marks: [{ link_id: '1', at: '2026-11-01T08:00:00-03:00', type: 'E', sequence: 1 }],
  }), /Não existe jornada contratual definida/);
});

test('rejects a supplied first-entry schedule that conflicts with the versioned history', () => {
  assert.throws(() => prepareAejSchedules({
    employees: [employee],
    history: [{ employee_id: 'employee-1', schedule_code: 'A', valid_from: '2026-11-01T00:00:00-03:00' }],
    startDate: '2026-11-02',
    endDate: '2026-11-02',
    marks: [{ link_id: '1', at: '2026-11-02T08:00:00-03:00', type: 'E', sequence: 1, schedule_code: 'B-SEG-SEX' }],
  }), /diverge do histórico contratual/);
});
