import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAejV002, validateAejV002 } from './aej-v002.js';

const sample = () => ({
  header: {
    employer_id_type: '1', employer_document: '12ABC34501DE35',
    caepf: '', cno: '', legal_name: 'Loja Teste',
    start_date: '2026-11-01', end_date: '2026-11-30',
    generated_at: '2026-11-30T10:15:00-0300',
  },
  reps: [{ id: '1', type: '3', registration: '12345678901234567' }],
  links: [{ id: '1', cpf: '12345678909', name: 'Pessoa Teste' }],
  schedules: [{ code: 'A', duration_minutes: 480, pairs: [{ start: '0800', end: '1200' }, { start: '1300', end: '1700' }] }],
  marks: [
    { link_id: '1', at: '2026-11-03T08:00:00-0300', rep_id: '1', type: 'E', sequence: 1, source: 'O', schedule_code: 'A' },
    { link_id: '1', at: '2026-11-03T12:00:00-0300', rep_id: '1', type: 'S', sequence: 1, source: 'O' },
  ],
  esocial_registrations: [{ link_id: '1', registration: 'MATRICULA123' }],
  absences: [{ link_id: '1', kind: '3', date: '2026-11-03', minutes: '30', movement: '1' }],
  ptrp: { name: 'Ponto Fácil', version: '0.1.0', developer_id_type: '2', developer_document: '12345678909', developer_name: 'Desenvolvedor Teste', developer_email: 'dev@example.com' },
});

test('serializes AEJ 002 as ISO-8859-1 with pipe fields, CRLF and marker', () => {
  const buffer = buildAejV002(sample());
  assert.equal(validateAejV002(buffer).ok, true);
  const lines = buffer.toString('latin1').split('\r\n');
  assert.equal(lines[0], '01|1|12ABC34501DE35|||Loja Teste|2026-11-01|2026-11-30|2026-11-30T10:15:00-0300|002');
  assert.equal(lines.at(-3), '99|1|1|1|1|2|1|1|1');
  assert.ok(lines.includes('06|1|MATRICULA123'));
  assert.equal(lines.at(-2).length, 100);
  assert.ok(buffer.includes(Buffer.from('\r\n', 'ascii')));
});

test('rejects original punches without registered REP and missing first-entry schedule', () => {
  const a = sample();
  a.marks[0].rep_id = '9';
  assert.throws(() => buildAejV002(a), /REP cadastrado/);
  const b = sample();
  b.marks[0].schedule_code = '';
  assert.throws(() => buildAejV002(b), /primeira entrada/i);
});

test('requires a reason for manual and discarded punches', () => {
  const a = sample();
  a.marks.push({ link_id: '1', at: '2026-11-03T09:00:00-0300', type: 'E', sequence: 2, source: 'I', reason: '', schedule_code: 'A' });
  assert.throws(() => buildAejV002(a), /Motivo obrigatório/);
});

test('rejects invalid CPF check digits in employee links', () => {
  const data = sample();
  data.links[0].cpf = '12345678900';
  assert.throws(() => buildAejV002(data), /CPF do empregado deve conter CPF válido/);
});

test('rejects injection delimiters and malformed date/time', () => {
  const a = sample();
  a.links[0].name = 'Pessoa|Falsa';
  assert.throws(() => buildAejV002(a), /delimitador/);
  const b = sample();
  b.header.generated_at = '2026-11-30T10:15:30-0300';
  assert.throws(() => buildAejV002(b), /segundos 00/);
});

test('requires explicit bank movement minutes and direction', () => {
  const a = sample();
  a.absences[0].movement = '';
  assert.throws(() => buildAejV002(a), /tipo 1/);
});


test('rejects a modified trailer count after serialization', () => {
  const original = buildAejV002(sample()).toString('latin1');
  const tampered = original.replace('99|1|1|1|1|2|1|1|1', '99|1|1|1|1|3|1|1|1');
  assert.throws(() => validateAejV002(Buffer.from(tampered, 'latin1')), /Contagem do registro 05 diverge/);
});


test('accepts the official alphanumeric CNPJ example in AEJ header', () => {
  const data = sample();
  data.header.employer_document = '12.ABC.345/01DE-35';
  const output = buildAejV002(data).toString('latin1');
  assert.ok(output.startsWith('01|1|12ABC34501DE35|'));
});


test('rejects invalid CPF check digits in AEJ employee links', () => {
  const data = sample();
  data.links[0].cpf = '12345678900';
  assert.throws(() => buildAejV002(data), /CPF do empregado deve conter CPF válido/);
});
