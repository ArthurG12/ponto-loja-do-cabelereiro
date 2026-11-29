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
    starts_at: '2026-11-03T00:00:00-03:00', ends_at: '2026-11-04T00:00:00-03:00',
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


test('does not treat a partial-day justification as a full-day abono', () => {
  const data = input();
  data.justifications = [{
    employee_id: 'employee-1',
    category: 'atestado',
    starts_at: '2026-11-03T09:00:00-03:00',
    ends_at: '2026-11-03T12:00:00-03:00',
    notes: 'Período parcial',
  }];
  const report = buildEspelhoPreview(data);
  const day = report.employees[0].days[1];
  assert.equal(day.status, 'justificativa_para_revisao');
  assert.equal(day.expected_minutes, 480);
  assert.equal(day.balance_minutes, null);
  assert.equal(day.justifications.length, 1);
  assert.equal(day.justifications[0].covers_whole_day, false);
});

test('does not calculate a normal balance when marks coexist with a justification', () => {
  const data = input();
  data.marks.push(
    { employee_id: 'employee-1', punch_type: 'entrada', recorded_at: '2026-11-03T11:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida_intervalo', recorded_at: '2026-11-03T15:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'retorno_intervalo', recorded_at: '2026-11-03T16:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida', recorded_at: '2026-11-03T20:00:00Z', source: 'tablet' },
  );
  const report = buildEspelhoPreview(data);
  const day = report.employees[0].days[1];
  assert.equal(day.status, 'marcacoes_com_justificativa');
  assert.equal(day.balance_minutes, null);
  assert.equal(day.expected_minutes, 480);
});


test('fails closed when effective schedule history conflicts at the same instant', () => {
  const data = input();
  data.history.push({
    employee_id: 'employee-1',
    schedule_code: 'B',
    valid_from: '2026-01-01T00:00:00-03:00',
  });
  assert.throws(() => buildEspelhoPreview(data), /Histórico contratual conflitante/);
});


test('keeps contractual expectation when marks coexist with a full-day justification', () => {
  const data = input();
  data.justifications = [{
    employee_id: 'employee-1',
    category: 'atestado',
    starts_at: '2026-11-03T00:00:00-03:00',
    ends_at: '2026-11-04T00:00:00-03:00',
    notes: 'Dia integral',
  }];
  data.marks.push(
    { employee_id: 'employee-1', punch_type: 'entrada', recorded_at: '2026-11-03T11:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida_intervalo', recorded_at: '2026-11-03T15:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'retorno_intervalo', recorded_at: '2026-11-03T16:00:00Z', source: 'tablet' },
    { employee_id: 'employee-1', punch_type: 'saida', recorded_at: '2026-11-03T20:00:00Z', source: 'tablet' },
  );
  const report = buildEspelhoPreview(data);
  const day = report.employees[0].days[1];
  assert.equal(day.status, 'marcacoes_com_justificativa');
  assert.equal(day.expected_minutes, 480);
  assert.equal(day.worked_minutes, 480);
  assert.equal(day.balance_minutes, null);
});


test('generic other justification does not automatically abate a full day', () => {
  const data = input();
  data.justifications = [{
    employee_id: 'employee-1',
    category: 'outro',
    starts_at: '2026-11-03T00:00:00-03:00',
    ends_at: '2026-11-04T00:00:00-03:00',
    notes: 'Classificação pendente',
  }];
  const report = buildEspelhoPreview(data);
  const day = report.employees[0].days[1];
  assert.equal(day.status, 'justificativa_para_revisao');
  assert.equal(day.expected_minutes, 480);
  assert.equal(day.balance_minutes, null);
});


test('recognizes legacy 23:59 inclusive end as full-day abono', () => {
  const data = input();
  data.justifications = [{
    employee_id: 'employee-1',
    category: 'atestado',
    starts_at: '2026-11-03T00:00:00-03:00',
    ends_at: '2026-11-03T23:59:00-03:00',
    notes: 'Registro legado de abono diário',
  }];
  const report = buildEspelhoPreview(data);
  const day = report.employees[0].days[1];
  assert.equal(day.status, 'abonado');
  assert.equal(day.expected_minutes, 0);
});
