import { buildAejV002 } from './aej-v002.js';
import { prepareAejSchedules } from './aej-schedules.js';

/**
 * Joins the versioned employee schedule history to the strict AEJ serializer.
 * The caller must provide backend-authoritative employee, history and punch
 * rows; this function deliberately does not invent missing schedule records.
 */
export function buildAejV002WithSchedules(input) {
  if (!input || typeof input !== 'object' || !input.schedule_context) {
    throw new TypeError('Contexto backend de jornadas versionadas ausente.');
  }
  const { employees, history, startDate, endDate } = input.schedule_context;
  const prepared = prepareAejSchedules({
    employees,
    history,
    marks: input.marks || [],
    startDate,
    endDate,
  });
  const suppliedCodes = new Set((input.schedules || []).map((item) => String(item.code)));
  for (const schedule of prepared.schedules) {
    if (suppliedCodes.has(schedule.code)) {
      throw new TypeError(`Código de horário duplicado no contexto AEJ: ${schedule.code}.`);
    }
  }
  return buildAejV002({
    ...input,
    schedules: [...(input.schedules || []), ...prepared.schedules],
    marks: prepared.marks,
  });
}
