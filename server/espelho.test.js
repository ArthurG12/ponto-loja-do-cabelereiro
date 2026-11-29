import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEspelhoPreview } from './espelho.js';

const input = () => ({
  startDate: '2026-11-02',
  endDate: '2026-11-04',
  today: '2026-11-05',
  employees: [{ id: 'employee-1', full_name: 'Pessoa Teste', cpf: '52998224725' }],
  history: [{ employee_id: 'employee-1', schedule_code: 'A', valid_from: '2026-01-01T00:00:00-03:00' }],
  marks: [
    { employee_id: 'employee-1', punch_type: 'entrada', recorded_at: '2026-11-02T11:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida_intervalo', recorded_at: '2026-11-02T15:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'retorno_intervalo', recorded_at: '2026-11-02T16:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida', recorded_at: '2026-11-02T20:00:00Z', source: 'tablet' },
  ],
  justifications: [{
    employee_id: 'employee-1', category: 'atestado',
    starts_at: '2026-11-03T00:00:00-03:00', ends_at: '2026-11-03T23:59:00-03:00',
    notes: 'Documento conferido',
  }],
});

test('builds Espelho preview with contractual schedule, worked minutes and justification', () => {
  const report = buildEspelhoPreview(input());
  assert.equal(report.signed, false);
  assert.equal(report.employees[0].days[0].status, 'completo');
  assert.equal(report.employees[0].days[0].expected_minutes, 480);
  assert.equal(report.employees[0].days[0].worked_minutes, 480);
  assert.equal(report.employees[0].days[0].balance_minutes, 0);
  assert.equal(report.employees[0].days[1].status, 'abonado');
  assert.equal(report.employees[0].days[1].expected_minutes, 0);
  assert.equal(report.employees[0].days[2].status, 'sem_marcacoes');
  assert.equal(report.employees[0].totals.incomplete_days, 0);
  assert.equal(report.employees[0].totals.missing_days, 1);
});

test('keeps incomplete days visible and fails closed without contractual history', () => {
  const data = input();
  data.marks.pop();
  const report = buildEspelhoPreview(data);
  assert.equal(report.employees[0].days[0].status, 'incompleto');
  const noHistory = input();
  noHistory.history = [];
  assert.throws(() => buildEspelhoPreview(noHistory), /Histórico contratual ausente/);
});

test('rejects invalid periods and periods longer than 31 days', () => {
  const data = input();
  data.endDate = '2026-12-31';
  assert.throws(() => buildEspelhoPreview(data), /31 dias/);
  const invalid = input();
  invalid.startDate = '2026-02-30';
  assert.throws(() => buildEspelhoPreview(invalid), /Período do Espelho inválido/);
});
