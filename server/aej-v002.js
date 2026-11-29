import { isValidCnpj, normalizeCnpj } from './cnpj.js';
const SIGNATURE_MARKER = 'ASSINATURA_DIGITAL_EM_ARQUIVO_P7S';
const TYPES = ['01', '02', '03', '04', '05', '06', '07', '08', '99'];

function assert(ok, message) { if (!ok) throw new Error(message); }
function clean(value, label, max, { required = false } = {}) {
  const text = value == null ? '' : String(value);
  assert(!required || text.trim().length > 0, `${label} obrigatório no AEJ.`);
  assert(!/[|\r\n]/.test(text), `${label} contém delimitador ou quebra de linha.`);
  assert([...text].every((char) => char.codePointAt(0) <= 255), `${label} contém caractere fora de ISO-8859-1.`);
  assert(Buffer.byteLength(text, 'latin1') <= max, `${label} excede ${max} caracteres.`);
  return text;
}
function digits(value, label, lengths, { required = false } = {}) {
  const text = value == null ? '' : String(value);
  assert(!required || text.length > 0, `${label} obrigatório no AEJ.`);
  assert(/^\d*$/.test(text), `${label} deve conter somente dígitos.`);
  assert(!text || lengths.includes(text.length), `${label} deve conter ${lengths.join(' ou ')} dígitos.`);
  return text;
}
function isValidCpf(value) {
  const cpf = String(value ?? '');
  if (!/^\\d{11}$/.test(cpf) || /^(\\d)\\1{10}$/.test(cpf)) return false;
  const digit = (length) => {
    let sum = 0;
    for (let index = 0; index < length; index += 1) sum += Number(cpf[index]) * (length + 1 - index);
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}
function cpf(value, label) {
  const normalized = digits(value, label, [11], { required: true });
  assert(isValidCpf(normalized), `${label} deve conter CPF válido.`);
  return normalized;
}
function employerDocument(value, type, label) {
  if (type === '1') {
    const cnpj = normalizeCnpj(value);
    assert(isValidCnpj(cnpj), `${label} deve conter CNPJ válido de 14 posições, inclusive alfanumérico.`);
    return cnpj;
  }
  return cpf(value, label);
}
function date(value, label) {
  const text = String(value || '');
  assert(/^\d{4}-\d{2}-\d{2}$/.test(text), `${label} inválida.`);
  const parsed = new Date(`${text}T00:00:00Z`);
  assert(Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text, `${label} inválida.`);
  return text;
}
function dh(value, label) {
  const text = String(value || '');
  assert(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:00[+-](?:0\d|1[0-4])[0-5]\d$/.test(text), `${label} deve estar no formato DH oficial com segundos 00 e offset.`);
  date(text.slice(0, 10), label);
  return text;
}
function hour(value, label) {
  const text = String(value || '');
  assert(/^([01]\d|2[0-3])[0-5]\d$/.test(text), `${label} deve estar em hhmm.`);
  return text;
}
function numericId(value, label) {
  const text = String(value ?? '');
  assert(/^\d{1,9}$/.test(text), `${label} deve conter de 1 a 9 dígitos.`);
  return text;
}
function row(type, fields) { return [type, ...fields].join('|'); }

export function buildAejV002(input) {
  assert(input && typeof input === 'object', 'Dados do AEJ ausentes.');
  const h = input.header || {};
  const employerType = String(h.employer_id_type || '');
  assert(['1', '2'].includes(employerType), 'Tipo de identificação do empregador inválido.');
  const employerDoc = employerDocument(h.employer_document, employerType, 'Documento do empregador');
  const caepf = digits(h.caepf, 'CAEPF', [14]);
  const cno = digits(h.cno, 'CNO', [12]);
  const initial = date(h.start_date, 'Data inicial');
  const final = date(h.end_date, 'Data final');
  assert(initial <= final, 'Período AEJ invertido.');
  const generated = dh(h.generated_at, 'Data/hora de geração');
  const legalName = clean(h.legal_name, 'Nome do empregador', 150, { required: true });
  const lines = [];
  const counts = Object.fromEntries(TYPES.map((type) => [type, 0]));
  const add = (type, fields) => { lines.push(row(type, fields)); counts[type] += 1; };

  add('01', [employerType, employerDoc, caepf, cno, legalName, initial, final, generated, '002']);

  const reps = input.reps || [];
  assert(reps.length > 0, 'Informe ao menos um REP utilizado no AEJ.');
  const repIds = new Set();
  for (const rep of reps) {
    const id = numericId(rep.id, 'Identificador REP');
    assert(!repIds.has(id), 'Identificador REP duplicado.');
    repIds.add(id);
    assert(String(rep.type) === '3', 'Este AEJ foi preparado para REP-P (tpRep=3).');
    const registration = digits(rep.registration, 'Registro INPI do REP-P', [17], { required: true });
    add('02', [id, '3', registration]);
  }

  const links = input.links || [];
  const linkIds = new Set();
  for (const link of links) {
    const id = numericId(link.id, 'Identificador de vínculo');
    assert(!linkIds.has(id), 'Identificador de vínculo duplicado.');
    linkIds.add(id);
    const employeeCpf = cpf(link.cpf, 'CPF do empregado');
    const name = clean(link.name, 'Nome do empregado', 150, { required: true });
    add('03', [id, employeeCpf, name]);
  }

  const schedules = input.schedules || [];
  const scheduleIds = new Set();
  for (const schedule of schedules) {
    const id = clean(schedule.code, 'Código de horário contratual', 30, { required: true });
    assert(!scheduleIds.has(id), 'Código de horário contratual duplicado.');
    scheduleIds.add(id);
    const duration = Number(schedule.duration_minutes);
    assert(Number.isInteger(duration) && duration > 0 && duration <= 999999999999, 'Duração contratual deve ser informada em minutos.');
    const pairs = schedule.pairs || [];
    assert(pairs.length >= 1 && pairs.length <= 12, 'Informe de 1 a 12 pares de horários contratuais.');
    const fields = [id, String(duration)];
    pairs.forEach((pair, index) => {
      fields.push(hour(pair.start, `Entrada do par ${index + 1}`), hour(pair.end, `Saída do par ${index + 1}`));
    });
    add('04', fields);
  }

  const marks = input.marks || [];
  const orderedMarks = [...marks].sort((a, b) => String(a.at).localeCompare(String(b.at)) || Number(a.sequence) - Number(b.sequence));
  for (const mark of orderedMarks) {
    const linkId = numericId(mark.link_id, 'Vínculo da marcação');
    assert(linkIds.has(linkId), 'Marcação referencia vínculo inexistente.');
    const at = dh(mark.at, 'Data/hora da marcação');
    const repId = mark.rep_id == null ? '' : numericId(mark.rep_id, 'Identificador REP da marcação');
    const type = String(mark.type || '');
    assert(['E', 'S', 'D'].includes(type), 'Tipo de marcação inválido.');
    const sequence = String(mark.sequence ?? '');
    assert(/^\d{1,3}$/.test(sequence) && Number(sequence) >= 1, 'Sequência do par de marcação inválida.');
    const source = String(mark.source || '');
    assert(['O', 'I', 'P', 'X', 'T'].includes(source), 'Fonte da marcação inválida.');
    if (source === 'O') {
      assert(repId && repIds.has(repId), 'Marcação original precisa referenciar REP cadastrado no AEJ.');
    }
    const scheduleCode = mark.schedule_code == null ? '' : clean(mark.schedule_code, 'Código do horário', 30);
    if (type === 'E' && Number(sequence) === 1) assert(scheduleCode && scheduleIds.has(scheduleCode), 'Primeira entrada precisa referenciar horário contratual do registro 04.');
    if (scheduleCode) assert(scheduleIds.has(scheduleCode), 'Marcação referencia horário contratual inexistente.');
    const reason = clean(mark.reason, 'Motivo da marcação', 150);
    if (type === 'D' || source === 'I') assert(reason.trim(), 'Motivo obrigatório para marcação desconsiderada ou incluída manualmente.');
    add('05', [linkId, at, repId, type, String(Number(sequence)).padStart(3, '0'), source, scheduleCode, reason]);
  }

  for (const registration of input.esocial_registrations || []) {
    const id = numericId(registration.link_id, 'Vínculo eSocial');
    assert(linkIds.has(id), 'Matrícula eSocial referencia vínculo inexistente.');
    add('06', [id, clean(registration.registration, 'Matrícula eSocial', 30, { required: true })]);
  }

  for (const absence of input.absences || []) {
    const id = numericId(absence.link_id, 'Vínculo da ausência');
    assert(linkIds.has(id), 'Ausência referencia vínculo inexistente.');
    const kind = String(absence.kind || '');
    assert(['1', '2', '3', '4'].includes(kind), 'Tipo de ausência/compensação inválido.');
    const day = date(absence.date, 'Data da ausência');
    const minutes = absence.minutes == null ? '' : String(absence.minutes);
    const movement = absence.movement == null ? '' : String(absence.movement);
    if (kind === '3') {
      assert(/^\d{1,12}$/.test(minutes), 'Movimento de banco de horas exige quantidade de minutos.');
      assert(['1', '2'].includes(movement), 'Movimento de banco de horas exige tipo 1 (crédito) ou 2 (compensação).');
    } else {
      assert(!minutes && !movement, 'Minutos e tipo de movimento só são permitidos para banco de horas.');
    }
    add('07', [id, kind, day, minutes, movement]);
  }

  const p = input.ptrp || {};
  add('08', [
    clean(p.name, 'Nome do PTRP', 150, { required: true }),
    clean(p.version, 'Versão do PTRP', 8, { required: true }),
    String(p.developer_id_type || ''),
    employerDocument(p.developer_document, String(p.developer_id_type || ''), 'Documento do desenvolvedor'),
    clean(p.developer_name, 'Nome do desenvolvedor', 150, { required: true }),
    clean(p.developer_email, 'E-mail do desenvolvedor', 50, { required: true }),
  ]);
  assert(['1', '2'].includes(String(p.developer_id_type)), 'Tipo de identificação do desenvolvedor inválido.');
  assert((p.developer_id_type === '1' && String(p.developer_document).length === 14)
    || (p.developer_id_type === '2' && String(p.developer_document).length === 11), 'Documento do desenvolvedor incompatível com o tipo informado.');

  const trailer = ['99', ...TYPES.slice(0, 8).map((type) => String(counts[type]))];
  add('99', trailer.slice(1));
  lines.push(SIGNATURE_MARKER.padEnd(100, ' '));
  const output = Buffer.from(lines.join('\r\n') + '\r\n', 'latin1');
  validateAejV002(output);
  return output;
}

export function validateAejV002(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input);
  const errors = [];
  const content = buffer.toString('latin1');
  if (!content.endsWith('\r\n')) errors.push('AEJ deve terminar em CRLF.');
  if (content.includes('\n') && /(^|[^\r])\n/.test(content)) errors.push('AEJ contém quebra LF sem CR.');
  const lines = content.split('\r\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.some((line) => !line.length)) errors.push('AEJ contém linha em branco.');
  if (lines.length < 4 || lines[0]?.split('|')[0] !== '01' || lines.at(-2)?.split('|')[0] !== '99') errors.push('Estrutura de cabeçalho/trailer AEJ inválida.');
  if (lines.at(-1) !== SIGNATURE_MARKER.padEnd(100, ' ')) errors.push('Marcador de assinatura AEJ inválido.');
  const actualCounts = Object.fromEntries(TYPES.map((type) => [type, 0]));
  const expectedFields = { '01': 10, '02': 4, '03': 4, '05': 9, '06': 3, '07': 6, '08': 7, '99': 9 };
  for (const line of lines.slice(0, -1)) {
    if (line.includes('\uFFFD')) errors.push('AEJ contém caractere inválido.');
    const fields = line.split('|');
    const type = fields[0];
    if (!TYPES.includes(type)) {
      errors.push(`Tipo de registro AEJ inválido: ${type}.`);
      continue;
    }
    actualCounts[type] += 1;
    if (expectedFields[type] && fields.length !== expectedFields[type]) errors.push(`Quantidade de campos inválida no registro ${type}.`);
    if (type === '04' && (fields.length < 5 || fields.length % 2 !== 1)) errors.push('Pares de horário contratual inválidos no registro 04.');
  }
  const trailer = lines.at(-2)?.split('|') || [];
  if (trailer.length === 9 && trailer[0] === '99') {
    for (let index = 0; index < 8; index += 1) {
      if (!/^\d{1,9}$/.test(trailer[index + 1]) || Number(trailer[index + 1]) !== actualCounts[TYPES[index]]) {
        errors.push(`Contagem do registro ${TYPES[index]} diverge do trailer AEJ.`);
      }
    }
  }
  if (actualCounts['01'] !== 1 || actualCounts['08'] !== 1 || actualCounts['99'] !== 1) errors.push('AEJ deve conter exatamente um cabeçalho, uma identificação PTRP e um trailer.');
  if (errors.length) throw new Error(errors.join(' '));
  return { ok: true, recordCount: lines.length - 2 };
}
