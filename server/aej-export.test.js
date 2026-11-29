import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAejFromSnapshot } from './aej-export.js';

const env = {
  REP_COLLECTOR_TYPE: '02',
  REP_COLLECTOR_ID: 'tablet-loja-01',
  REP_AEJ_REP_ID: '1',
  REP_AEJ_INPI_REGISTRATION: '51202612345678901',
  REP_AEJ_DEVELOPER_ID_TYPE: '2',
  REP_AEJ_DEVELOPER_DOCUMENT: '52998224725',
  REP_AEJ_DEVELOPER_NAME: 'Desenvolvedor Teste',
  REP_AEJ_DEVELOPER_EMAIL: 'dev@example.com',
  REP_AEJ_PTRP_NAME: 'Ponto Fácil',
  REP_AEJ_PTRP_VERSION: '0.1.0',
};

const snapshot = () => ({
  establishment: {
    active: true, timezone: 'America/Sao_Paulo', employer_id_type: '1',
    employer_document: '12ABC34501DE35', legal_name: 'Loja Teste',
  },
  employees: [{
    id: 'employee-uuid', aej_link_id: 1, cpf: '52998224725',
    full_name: 'Pessoa Teste', esocial_registration: 'MAT123',
  }],
  history: [{
    employee_id: 'employee-uuid', schedule_code: 'A',
    valid_from: '2026-01-01T00:00:00-03:00',
  }],
  marks: [
    { id: 'm1', employee_id: 'employee-uuid', punch_type: 'entrada', recorded_at: '2026-11-02T11:00:15Z', source: 'tablet', collector_type: '02', collector_id: 'tablet-loja-01', is_offline: false, nsr: 1 },
    { id: 'm2', employee_id: 'employee-uuid', punch_type: 'saida_intervalo', recorded_at: '2026-11-02T15:00:45Z', source: 'tablet', collector_type: '02', collector_id: 'tablet-loja-01', is_offline: false, nsr: 2 },
    { id: 'm3', employee_id: 'employee-uuid', punch_type: 'retorno_intervalo', recorded_at: '2026-11-02T16:00:15Z', source: 'tablet', collector_type: '02', collector_id: 'tablet-loja-01', is_offline: false, nsr: 3 },
    { id: 'm4', employee_id: 'employee-uuid', punch_type: 'saida', recorded_at: '2026-11-02T20:00:45Z', source: 'tablet', collector_type: '02', collector_id: 'tablet-loja-01', is_offline: false, nsr: 4 },
  ],
  startDate: '2026-11-02',
  endDate: '2026-11-02',
  generatedAt: new Date('2026-11-02T18:15:42Z'),
});

test('builds an AEJ snapshot with stable link, eSocial and contractual schedule', () => {
  const output = buildAejFromSnapshot(snapshot(), env).toString('latin1');
  assert.match(output, /03\\|1\\|52998224725\\|Pessoa Teste/);
  assert.match(output, /04\\|A-SEG-SEX\\|480/);
  assert.match(output, /05\\|1\\|2026-11-02T08:00:00-0300\\|1\\|E\\|001\\|O\\|A-SEG-SEX/);
  assert.match(output, /05\\|1\\|2026-11-02T12:00:00-0300\\|1\\|S\\|001\\|O/);
  assert.match(output, /05\\|1\\|2026-11-02T13:00:00-0300\\|1\\|E\\|002\\|O/);
  assert.match(output, /05\\|1\\|2026-11-02T17:00:00-0300\\|1\\|S\\|002\\|O/);
  assert.doesNotMatch(output, /06\\|1\\|MAT123/);
  assert.match(output, /08\\|Ponto Fácil\\|0.1.0/);
});

test('fails closed when legacy punches or justifications need treatment', () => {
  const legacy = snapshot();
  legacy.legacyPunches = [{ id: 'legacy' }];
  assert.throws(() => buildAejFromSnapshot(legacy, env), /marcações legadas/);
  const justification = snapshot();
  justification.justifications = [{ id: 'justification' }];
  assert.throws(() => buildAejFromSnapshot(justification, env), /justificativas/);
});

test('fails closed for odd marks, unknown source and missing INPI metadata', () => {
  const odd = snapshot();
  odd.marks.pop();
  assert.throws(() => buildAejFromSnapshot(odd, env), /Quantidade de marcações incompleta/);
  const source = snapshot();
  source.marks[0].source = 'manual';
  assert.throws(() => buildAejFromSnapshot(source, env), /Origem ou estado offline/);
  const offline = snapshot();
  offline.marks[0].is_offline = true;
  assert.throws(() => buildAejFromSnapshot(offline, env), /estado offline/);
  const noRegistration = { ...env };
  delete noRegistration.REP_AEJ_INPI_REGISTRATION;
  assert.throws(() => buildAejFromSnapshot(snapshot(), noRegistration), /REP_AEJ_INPI_REGISTRATION/);
});


test('emits eSocial registration only when the same CPF has multiple vínculos', () => {
  const data = snapshot();
  data.employees.push({
    id: 'employee-uuid-2', aej_link_id: 2, cpf: '52998224725',
    full_name: 'Pessoa Teste - segundo vínculo', esocial_registration: 'MAT456',
  });
  data.history.push({
    employee_id: 'employee-uuid-2', schedule_code: 'A',
    valid_from: '2026-01-01T00:00:00-03:00',
  });
  for (const mark of data.marks.slice(0, 4)) {
    data.marks.push({
      ...mark, id: `${mark.id}-2`, employee_id: 'employee-uuid-2',
      nsr: Number(mark.nsr) + 10,
    });
  }
  const output = buildAejFromSnapshot(data, env).toString('latin1');
  assert.match(output, /06\\|1\\|MAT123/);
  assert.match(output, /06\\|2\\|MAT456/);
  data.employees[1].esocial_registration = '';
  assert.throws(() => buildAejFromSnapshot(data, env), /Matrícula eSocial obrigatória/);
});


test('rejects duplicated NSR, duplicate mark IDs and marks outside the requested period', () => {
  const duplicateNsr = snapshot();
  duplicateNsr.marks[1].nsr = duplicateNsr.marks[0].nsr;
  assert.throws(() => buildAejFromSnapshot(duplicateNsr, env), /NSR AEJ inválido ou duplicado/);

  const duplicateId = snapshot();
  duplicateId.marks[1].id = duplicateId.marks[0].id;
  assert.throws(() => buildAejFromSnapshot(duplicateId, env), /identificador duplicado/);

  const outside = snapshot();
  outside.marks[0].recorded_at = '2026-11-01T11:00:15Z';
  assert.throws(() => buildAejFromSnapshot(outside, env), /fora do período solicitado/);
});

test('sorts same-instant marks using exact bigint NSR ordering', () => {
  const data = snapshot();
  data.marks[0].nsr = '9007199254740993';
  data.marks[1].nsr = '9007199254740994';
  data.marks[1].recorded_at = data.marks[0].recorded_at;
  const output = buildAejFromSnapshot(data, env).toString('latin1');
  assert.match(output, /05\\|1\\|2026-11-02T08:00:00-0300\\|1\\|E\\|001\\|O/);
});
