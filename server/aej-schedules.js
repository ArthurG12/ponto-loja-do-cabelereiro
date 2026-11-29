import { WEEKDAY_BLOCKS } from '../src/time.js';

const TIME_ZONE = 'America/Sao_Paulo';
const DAY_MS = 86400000;

function assert(condition, message) {
  if (!condition) throw new TypeError(message);
}

function validDay(value, label) {
  const day = String(value || '');
  assert(/^\\d{4}-\\d{2}-\\d{2}$/.test(day), `${label} inválido.`);
  const parsed = new Date(`${day}T00:00:00Z`);
  assert(Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day, `${label} inválido.`);
  return day;
}

function localDayKey(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dayIndex(day) {
  return new Date(`${day}T12:00:00-03:00`).getUTCDay();
}

function dayStart(day) {
  return Date.parse(`${day}T00:00:00-03:00`);
}

function minuteOf(value) {
  const match = /^(\\d{2}):(\\d{2})$/.exec(value);
  assert(match && Number(match[1]) < 24 && Number(match[2]) < 60, 'Horário contratual inválido.');
  return Number(match[1]) * 60 + Number(match[2]);
}

function scheduleCode(base, weekday) {
  return `${base}-${weekday === 6 ? 'SAB' : 'SEG-SEX'}`;
}

function scheduleDefinition(code, pairs) {
  const normalizedPairs = pairs.map(([start, end]) => ({ start: start.replace(':', ''), end: end.replace(':', '') }));
  const duration = pairs.reduce((sum, [start, end]) => {
    let minutes = minuteOf(end) - minuteOf(start);
    if (minutes <= 0) minutes += 1440;
    return sum + minutes;
  }, 0);
  assert(normalizedPairs.length > 0 && duration > 0, 'Jornada contratual sem pares válidos.');
  return { code, duration_minutes: duration, pairs: normalizedPairs };
}

/**
 * Builds the AEJ type-04 schedule definitions and maps each first daily entry
 * to the contractual schedule effective at the start of that São Paulo day.
 * A schedule change recorded during a day takes effect for the next day;
 * this avoids silently applying a midday administrative edit retroactively.
 */
export function prepareAejSchedules({ employees, history, marks, startDate, endDate }) {
  const start = validDay(startDate, 'Data inicial');
  const end = validDay(endDate, 'Data final');
  assert(start <= end, 'Período de jornadas invertido.');
  assert((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS <= 92, 'Período de jornadas excede 93 dias.');
  assert(Array.isArray(employees) && employees.length > 0 && employees.length <= 500, 'Informe de 1 a 500 vínculos.');
  assert(Array.isArray(history), 'Histórico de jornadas inválido.');
  assert(Array.isArray(marks), 'Marcações inválidas.');

  const employeeByLink = new Map();
  const employeeIds = new Set();
  for (const employee of employees) {
    const id = String(employee.id || '');
    const linkId = String(employee.link_id || '');
    assert(id && !employeeIds.has(id), 'Identificador de empregado ausente ou duplicado.');
    assert(/^\\d{1,9}$/.test(linkId), 'Identificador de vínculo AEJ inválido.');
    employeeIds.add(id);
    assert(!employeeByLink.has(linkId), 'Identificador de vínculo AEJ duplicado.');
    employeeByLink.set(linkId, employee);
  }

  const historyByEmployee = new Map();
  for (const item of history) {
    const id = String(item.employee_id || '');
    assert(employeeIds.has(id), 'Histórico referencia empregado fora do período.');
    const code = String(item.schedule_code || '');
    assert(Object.hasOwn(WEEKDAY_BLOCKS, code), 'Código de jornada histórico desconhecido.');
    const effective = Date.parse(item.valid_from);
    assert(Number.isFinite(effective), 'Vigência do histórico inválida.');
    const entries = historyByEmployee.get(id) || [];
    entries.push({ code, effective });
    historyByEmployee.set(id, entries);
  }
  for (const entries of historyByEmployee.values()) entries.sort((a, b) => a.effective - b.effective);

  const schedules = new Map();
  const scheduleByEmployeeDay = new Map();
  const days = [];
  for (let time = Date.parse(`${start}T00:00:00Z`); time <= Date.parse(`${end}T00:00:00Z`); time += DAY_MS) {
    days.push(new Date(time).toISOString().slice(0, 10));
  }

  for (const employee of employees) {
    const entries = historyByEmployee.get(String(employee.id)) || [];
    assert(entries.length > 0, `Histórico contratual ausente para o vínculo ${employee.link_id}.`);
    for (const day of days) {
      const effectiveStart = dayStart(day);
      let active = null;
      for (const entry of entries) {
        if (entry.effective <= effectiveStart) active = entry;
        else break;
      }
      assert(active, `Jornada contratual não definida em ${day} para o vínculo ${employee.link_id}.`);
      const weekday = dayIndex(day);
      const pairs = WEEKDAY_BLOCKS[active.code][weekday];
      if (!pairs.length) continue;
      const code = scheduleCode(active.code, weekday);
      if (!schedules.has(code)) schedules.set(code, scheduleDefinition(code, pairs));
      scheduleByEmployeeDay.set(`${employee.id}:${day}`, code);
    }
  }

  const preparedMarks = marks.map((mark) => {
    if (String(mark.type) !== 'E' || Number(mark.sequence) !== 1) return { ...mark };
    const employee = employeeByLink.get(String(mark.link_id));
    assert(employee, 'Primeira entrada referencia vínculo inexistente.');
    const at = new Date(mark.at);
    assert(Number.isFinite(at.getTime()), 'Data/hora da marcação inválida.');
    const day = localDayKey(at);
    const code = scheduleByEmployeeDay.get(`${employee.id}:${day}`);
    assert(code, `Não existe jornada contratual definida para a primeira entrada de ${day}.`);
    if (mark.schedule_code) assert(mark.schedule_code === code, 'Código de jornada informado diverge do histórico contratual.');
    return { ...mark, schedule_code: code };
  });

  return {
    schedules: [...schedules.values()].sort((a, b) => a.code.localeCompare(b.code)),
    marks: preparedMarks,
    scheduleByEmployeeDay,
  };
}
