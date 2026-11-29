import { buildAejV002WithSchedules } from './aej-build.js';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function localParts(date, timezone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function formatAejDh(value, timezone) {
  const date = new Date(value);
  assert(Number.isFinite(date.getTime()), 'Data/hora inválida na exportação AEJ.');
  const p = localParts(date, timezone);
  const localMinute = `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00`;
  const represented = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  const minuteFloor = Math.floor(date.getTime() / 60000) * 60000;
  const offsetMinutes = Math.round((represented - minuteFloor) / 60000);
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absolute = Math.abs(offsetMinutes);
  const offset = `${sign}${String(Math.floor(absolute / 60)).padStart(2, '0')}${String(absolute % 60).padStart(2, '0')}`;
  return localMinute + offset;
}

function requireEnv(env, key) {
  const value = String(env[key] || '').trim();
  assert(value, `Configuração AEJ ausente no servidor: ${key}.`);
  return value;
}

/**
 * Builds the AEJ bytes from a backend-authoritative snapshot.
 * It refuses legacy marks and unresolved justifications rather than inventing
 * the source, treatment reason, or absence/bank-of-hours classification.
 */
export function buildAejFromSnapshot(snapshot, env = process.env) {
  assert(snapshot && typeof snapshot === 'object', 'Dados de origem AEJ ausentes.');
  const { establishment, employees, history, marks, legacyPunches = [], justifications = [], startDate, endDate, generatedAt = new Date() } = snapshot;
  assert(establishment?.active === true, 'Estabelecimento AEJ inexistente ou inativo.');
  const timezone = establishment.timezone || 'America/Sao_Paulo';
  assert(timezone === 'America/Sao_Paulo', 'Fuso horário ainda não suportado pela conversão AEJ de jornadas.');
  new Intl.DateTimeFormat('en-US', { timeZone: timezone });
  assert(Array.isArray(employees) && employees.length > 0, 'Não há vínculos de empregados para o período AEJ.');
  assert(Array.isArray(marks) && marks.length > 0, 'Não há marcações REP-P no período AEJ.');
  assert(/^\d{4}-\d{2}-\d{2}$/.test(String(startDate || ''))
    && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate || ''))
    && startDate <= endDate, 'Período AEJ inválido.');
  const parsedStart = new Date(`${startDate}T00:00:00.000Z`);
  const parsedEnd = new Date(`${endDate}T00:00:00.000Z`);
  assert(Number.isFinite(parsedStart.getTime()) && parsedStart.toISOString().slice(0, 10) === startDate
    && Number.isFinite(parsedEnd.getTime()) && parsedEnd.toISOString().slice(0, 10) === endDate,
  'Período AEJ contém data inexistente.');
  assert((parsedEnd.getTime() - parsedStart.getTime()) / 86400000 <= 30,
    'Período AEJ excede 31 dias.');
  const markIds = new Set();
  const nsrs = new Set();
  for (const mark of marks) {
    const id = String(mark.id || '');
    const nsr = String(mark.nsr ?? '');
    assert(id && !markIds.has(id), 'Marcação AEJ ausente ou com identificador duplicado.');
    assert(/^\d+$/.test(nsr) && BigInt(nsr) > 0n && !nsrs.has(nsr),
      'NSR AEJ inválido ou duplicado no estabelecimento.');
    const recordedAt = new Date(mark.recorded_at);
    assert(Number.isFinite(recordedAt.getTime()), 'Data/hora de marcação inválida no AEJ.');
    const day = localParts(recordedAt, timezone);
    const dayKey = `${day.year}-${day.month}-${day.day}`;
    assert(dayKey >= startDate && dayKey <= endDate,
      'Marcação AEJ fora do período solicitado.');
    markIds.add(id);
    nsrs.add(nsr);
  }
  assert(legacyPunches.length === 0, 'Existem marcações legadas no período; sua origem/tratamento precisa ser reconciliado antes do AEJ.');
  assert(justifications.length === 0, 'Existem justificativas no período; classifique ausências e banco de horas antes de gerar o AEJ.');
  const employeeById = new Map(employees.map((employee) => [String(employee.id), employee]));
  const links = employees.map((employee) => ({
    id: String(employee.aej_link_id),
    cpf: employee.cpf,
    name: employee.full_name,
  }));
  const employeesForSchedules = employees.map((employee) => ({
    id: String(employee.id),
    link_id: String(employee.aej_link_id),
  }));

  const grouped = new Map();
  for (const mark of marks) {
    const employeeId = String(mark.employee_id);
    assert(employeeById.has(employeeId), 'Marcação AEJ referencia empregado não carregado.');
    assert(mark.source === 'tablet' && mark.is_offline === false, 'Origem ou estado offline da marcação REP-P não reconhecido para AEJ.');
    assert(mark.collector_type === env.REP_COLLECTOR_TYPE, 'Tipo do coletor da marcação diverge da configuração REP-P.');
    assert(mark.collector_id === env.REP_COLLECTOR_ID, 'Identificador do coletor da marcação diverge da configuração REP-P.');
    const day = localParts(new Date(mark.recorded_at), timezone);
    const dayKey = `${day.year}-${day.month}-${day.day}`;
    const key = `${employeeId}:${dayKey}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(mark);
  }

  const preparedMarks = [];
  for (const [key, dailyMarks] of grouped) {
    dailyMarks.sort((a, b) => {
      const byInstant = new Date(a.recorded_at) - new Date(b.recorded_at);
      if (byInstant) return byInstant;
      const left = BigInt(String(a.nsr));
      const right = BigInt(String(b.nsr));
      return left < right ? -1 : left > right ? 1 : 0;
    });
    const localDay = key.slice(key.indexOf(':') + 1);
    const weekday = new Date(`${localDay}T12:00:00-03:00`).getUTCDay();
    assert(weekday >= 1 && weekday <= 6, `Marcação em domingo sem jornada contratual suportada em ${key}; exportação AEJ bloqueada.`);
    const expected = weekday === 6
      ? ['entrada', 'saida']
      : ['entrada', 'saida_intervalo', 'retorno_intervalo', 'saida'];
    assert(dailyMarks.length === expected.length, `Quantidade de marcações incompleta para a jornada contratual em ${key}; exportação AEJ bloqueada.`);
    for (let index = 0; index < dailyMarks.length; index += 1) {
      const mark = dailyMarks[index];
      const semantic = expected[index % expected.length];
      assert(mark.punch_type === semantic, `Sequência de marcações incompatível com o histórico em ${key}.`);
      const pair = Math.floor(index / 2) + 1;
      preparedMarks.push({
        employee_id: String(mark.employee_id),
        link_id: String(employeeById.get(String(mark.employee_id)).aej_link_id),
        at: formatAejDh(mark.recorded_at, timezone),
        rep_id: requireEnv(env, 'REP_AEJ_REP_ID'),
        type: index % 2 === 0 ? 'E' : 'S',
        sequence: pair,
        source: 'O',
      });
    }
  }

  const cpfCounts = new Map();
  for (const employee of employees) {
    const cpf = String(employee.cpf || '');
    cpfCounts.set(cpf, (cpfCounts.get(cpf) || 0) + 1);
  }
  const multiLinkEmployees = employees.filter((employee) => cpfCounts.get(String(employee.cpf || '')) > 1);
  for (const employee of multiLinkEmployees) {
    assert(employee.esocial_registration, `Matrícula eSocial obrigatória para vínculos múltiplos do CPF final ${String(employee.cpf).slice(-4)}.`);
  }

  const repRegistration = requireEnv(env, 'REP_AEJ_INPI_REGISTRATION').replace(/\D/g, '');
  assert(/^\d{17}$/.test(repRegistration), 'Registro INPI do REP-P deve conter 17 dígitos no AEJ.');
  const developerType = requireEnv(env, 'REP_AEJ_DEVELOPER_ID_TYPE');
  const developerDocument = requireEnv(env, 'REP_AEJ_DEVELOPER_DOCUMENT').replace(/\D/g, '');
  const header = {
    employer_id_type: establishment.employer_id_type,
    employer_document: establishment.employer_document,
    caepf: env.REP_AEJ_CAEPF || '',
    cno: env.REP_AEJ_CNO || '',
    legal_name: establishment.legal_name,
    start_date: startDate,
    end_date: endDate,
    generated_at: formatAejDh(generatedAt, timezone),
  };
  const schedulesContext = { employees: employeesForSchedules, history, startDate, endDate };
  return buildAejV002WithSchedules({
    header,
    reps: [{ id: requireEnv(env, 'REP_AEJ_REP_ID'), type: '3', registration: repRegistration }],
    links,
    marks: preparedMarks,
    esocial_registrations: multiLinkEmployees.map((employee) => ({
      link_id: String(employee.aej_link_id), registration: employee.esocial_registration,
    })),
    absences: [],
    ptrp: {
      name: requireEnv(env, 'REP_AEJ_PTRP_NAME'),
      version: requireEnv(env, 'REP_AEJ_PTRP_VERSION'),
      developer_id_type: developerType,
      developer_document: developerDocument,
      developer_name: requireEnv(env, 'REP_AEJ_DEVELOPER_NAME'),
      developer_email: requireEnv(env, 'REP_AEJ_DEVELOPER_EMAIL'),
    },
    schedule_context: schedulesContext,
  });
}
