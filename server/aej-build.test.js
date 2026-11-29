import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAejV002WithSchedules } from './aej-build.js';

const base = () => ({
  header: {
    employer_id_type: '1', employer_document: '12ABC34501DE35',
    legal_name: 'Loja Teste', start_date: '2026-11-02', end_date: '2026-11-02',
    generated_at: '2026-11-02T10:15:00-0300',
  },
  reps: [{ id: '1', type: '3', registration: '12345678901234567' }],
  links: [{ id: '1', cpf: '52998224725', name: 'Pessoa Teste' }],
  marks: [
    { link_id: '1', at: '2026-11-02T08:00:00-0300', rep_id: '1', type: 'E', sequence: 1, source: 'O' },
    { link_id: '1', at: '2026-11-02T12:00:00-0300', rep_id: '1', type: 'S', sequence: 1, source: 'O' },
  ],
  ptrp: { name: 'Ponto Fácil', version: '0.1.0', developer_id_type: '2', developer_document: '52998224725', developer_name: 'Desenvolvedor Teste', developer_email: 'dev@example.com' },
  schedule_context: {
    startDate: '2026-11-02', endDate: '2026-11-02',
    employees: [{ id: 'employee-1', link_id: '1' }],
    history: [{ employee_id: 'employee-1', schedule_code: 'A', valid_from: '2026-01-01T00:00:00-03:00' }],
  },
});

test('integrates versioned A/B schedule history into AEJ type 04 and first daily entry', () => {
  const text = buildAejV002WithSchedules(base()).toString('latin1');
  assert.match(text, /04\\|A-SEG-SEX\\|480\\|0800\\|1200\\|1300\\|1700/);
  assert.match(text, /05\\|1\\|2026-11-02T08:00:00-0300\\|1\\|E\\|001\\|O\\|A-SEG-SEX\\|/);
});

test('fails closed when versioned schedule history is missing', () => {
  const data = base();
  data.schedule_context.history = [];
  assert.throws(() => buildAejV002WithSchedules(data), /Histórico contratual ausente/);
});

test('fails closed for Sunday punch without configured Sunday schedule', () => {
  const data = base();
  data.header.start_date = '2026-11-01';
  data.header.end_date = '2026-11-01';
  data.schedule_context.startDate = '2026-11-01';
  data.schedule_context.endDate = '2026-11-01';
  data.marks[0].at = '2026-11-01T08:00:00-0300';
  assert.throws(() => buildAejV002WithSchedules(data), /Não existe jornada contratual definida/);
});
