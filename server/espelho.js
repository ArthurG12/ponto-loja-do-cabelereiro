import { EXCUSE_LABELS, WEEKDAY_BLOCKS } from '../src/time.js';

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dayRange(start, end) {
  const days = [];
  for (let date = Date.parse(`${start}T00:00:00Z`); date <= Date.parse(`${end}T00:00:00Z`); date += 86400000) {
    days.push(new Date(date).toISOString().slice(0, 10));
  }
  return days;
}

function saoPauloDay(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localMinute(value) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const hour = Number(parts.find((part) => part.type === 'hour')?.value);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value);
  return hour * 60 + minute;
}

function formatClock(value) {
  const minutes = localMinute(value);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function minutesWorked(marks, expectedTypes) {
  const active = marks.filter((mark) => !mark.voided_at);
  const ordered = [...active].sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));
  const correctSequence = ordered.length === expectedTypes.length
    && ordered.every((mark, index) => mark.punch_type === expectedTypes[index]);
  let total = 0;
  for (let index = 0; index + 1 < ordered.length; index += 2) {
    const start = localMinute(ordered[index].recorded_at);
    const end = localMinute(ordered[index + 1].recorded_at);
    let duration = end - start;
    if (duration <= 0) duration += 1440;
    total += duration;
  }
  return { worked: total, complete: correctSequence, ordered };
}

function effectiveSchedule(employeeId, day, history) {
  const dayStart = Date.parse(`${day}T00:00:00-03:00`);
  const entries = history
    .filter((item) => String(item.employee_id) === String(employeeId))
    .map((item) => ({ ...item, effectiveAt: Date.parse(item.valid_from) }))
    .filter((item) => Number.isFinite(item.effectiveAt) && item.effectiveAt <= dayStart)
    .sort((a, b) => a.effectiveAt - b.effectiveAt);
  if (!entries.length) return null;
  const latestAt = entries.at(-1).effectiveAt;
  const latest = entries.filter((item) => item.effectiveAt === latestAt);
  const codes = new Set(latest.map((item) => item.schedule_code));
  assert(codes.size === 1, `Histórico contratual conflitante para empregado ${employeeId} em ${day}.`);
  return latest[0].schedule_code || null;
}

function localDayBounds(day) {
  const dayStart = Date.parse(`${day}T00:00:00-03:00`);
  const nextDay = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return { dayStart, nextDayStart: Date.parse(`${nextDay}T00:00:00-03:00`) };
}

function dailyJustifications(items, day) {
  const { dayStart, nextDayStart } = localDayBounds(day);
  return items.filter((item) => {
    const start = Date.parse(item.starts_at);
    const end = Date.parse(item.ends_at);
    return Number.isFinite(start) && Number.isFinite(end)
      && start < nextDayStart && end > dayStart && end > start;
  });
}

function coversWholeLocalDay(item, day) {
  const start = Date.parse(item.starts_at);
  const end = Date.parse(item.ends_at);
  const { dayStart, nextDayStart } = localDayBounds(day);
  return Number.isFinite(start) && Number.isFinite(end)
    && ['atestado', 'folga'].includes(item.category)
    && start <= dayStart && (end === nextDayStart - 60_000 || end >= nextDayStart) && end > start;
}

/**
 * Creates an unsigned, structured Espelho preview. It is not a signed legal
 * report and intentionally leaves incomplete days visible instead of filling
 * missing marks or silently treating an excuse as a worked shift.
 */
export function buildEspelhoPreview(input) {
  assert(input && typeof input === 'object', 'Dados do Espelho ausentes.');
  const { employees, history, marks, justifications, startDate, endDate } = input;
  assert(validDay(startDate) && validDay(endDate) && startDate <= endDate, 'Período do Espelho inválido.');
  assert(dayRange(startDate, endDate).length <= 31, 'O período máximo do Espelho é de 31 dias.');
  assert(Array.isArray(employees) && employees.length > 0 && employees.length <= 500, 'Informe de 1 a 500 empregados.');
  assert(Array.isArray(history) && Array.isArray(marks) && Array.isArray(justifications), 'Dados de jornada do Espelho inválidos.');

  const days = dayRange(startDate, endDate);
  const employeeReports = employees.map((employee) => {
    const daily = days.map((day) => {
      const scheduleCode = effectiveSchedule(employee.id, day, history);
      assert(scheduleCode && Object.hasOwn(WEEKDAY_BLOCKS, scheduleCode), `Histórico contratual ausente para ${employee.full_name} em ${day}.`);
      const weekday = new Date(`${day}T12:00:00-03:00`).getUTCDay();
      const blocks = WEEKDAY_BLOCKS[scheduleCode][weekday] || [];
      const expected = blocks.reduce((sum, [start, end]) => {
        const [sh, sm] = start.split(':').map(Number);
        const [eh, em] = end.split(':').map(Number);
        return sum + ((eh * 60 + em) - (sh * 60 + sm));
      }, 0);
      const mine = marks.filter((mark) => String(mark.employee_id) === String(employee.id)
        && saoPauloDay(mark.recorded_at) === day);
      const active = mine.filter((mark) => !mark.voided_at);
      const dayExcuses = dailyJustifications(
        justifications.filter((item) => String(item.employee_id) === String(employee.id)),
        day,
      );
      const fullDayExcuses = dayExcuses.filter((item) => coversWholeLocalDay(item, day));
      const fullyExcused = dayExcuses.length > 0 && fullDayExcuses.length === dayExcuses.length;
      const sequence = blocks.length === 2
        ? ['entrada', 'saida_intervalo', 'retorno_intervalo', 'saida']
        : blocks.length === 1 ? ['entrada', 'saida'] : [];
      const measured = minutesWorked(mine, sequence);
      const noMarks = active.length === 0;
      const excused = dayExcuses.length > 0;
      let status = 'completo';
      let balance = null;
      let expectedForDay = fullyExcused && noMarks ? 0 : expected;
      if (blocks.length === 0) {
        status = active.length ? 'fora_da_jornada' : 'folga';
        expectedForDay = 0;
      } else if (noMarks && fullyExcused) {
        status = 'abonado';
        balance = 0;
      } else if (noMarks && excused) {
        status = 'justificativa_para_revisao';
      } else if (noMarks) {
        status = day < (input.today || new Date().toISOString().slice(0, 10)) ? 'sem_marcacoes' : 'previsto';
      } else if (excused) {
        status = 'marcacoes_com_justificativa';
      } else if (!measured.complete) {
        status = 'incompleto';
      } else {
        balance = measured.worked - expectedForDay;
      }
      const firstEntry = active.find((mark) => mark.punch_type === 'entrada');
      const late = firstEntry && blocks.length ? Math.max(0, localMinute(firstEntry.recorded_at) - Number(blocks[0][0].slice(0, 2)) * 60 - Number(blocks[0][0].slice(3, 5))) : 0;
      return {
        date: day,
        schedule_code: scheduleCode,
        contractual_blocks: blocks.map(([start, end]) => ({ start, end })),
        expected_minutes: expectedForDay,
        worked_minutes: measured.worked,
        balance_minutes: balance,
        late_minutes: late,
        status,
        justifications: dayExcuses.map((item) => ({
          category: item.category,
          label: EXCUSE_LABELS[item.category] || item.category,
          starts_at: item.starts_at,
          ends_at: item.ends_at,
          covers_whole_day: coversWholeLocalDay(item, day),
          notes: item.notes || '',
        })),
        marks: mine.map((mark) => ({
          at: mark.recorded_at,
          time: formatClock(mark.recorded_at),
          type: mark.punch_type,
          source: mark.source || '',
          voided: Boolean(mark.voided_at),
          void_reason: mark.void_reason || '',
        })),
      };
    });
    const totals = daily.reduce((sum, day) => {
      sum.expected_minutes += day.expected_minutes;
      sum.worked_minutes += day.worked_minutes;
      if (day.balance_minutes != null) sum.balance_minutes += day.balance_minutes;
      if (day.status === 'incompleto') sum.incomplete_days += 1;
      if (day.status === 'sem_marcacoes') sum.missing_days += 1;
      if (day.late_minutes > 0) sum.late_minutes += day.late_minutes;
      return sum;
    }, { expected_minutes: 0, worked_minutes: 0, balance_minutes: 0, late_minutes: 0, incomplete_days: 0, missing_days: 0 });
    return {
      employee: { id: employee.id, name: employee.full_name, cpf: employee.cpf },
      days: daily,
      totals,
    };
  });

  return {
    signed: false,
    document_type: 'espelho-preview',
    period: { start: startDate, end: endDate, timezone: 'America/Sao_Paulo' },
    employees: employeeReports,
    warnings: [
      'Prévia não assinada; não substitui o Espelho de Ponto eletrônico formal.',
      'Dias incompletos e sem marcações são exibidos sem criar horários fictícios.',
      'Assinatura PAdES ICP-Brasil e comprovante de acesso/extração por 48 horas ainda não implementados.',
    ],
  };
}
