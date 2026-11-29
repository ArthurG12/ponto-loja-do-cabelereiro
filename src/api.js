import { createClient } from '@supabase/supabase-js';
import { dayRange, saoPauloParts, wallToIso } from './time.js';
import { sqliteApi } from './sqlite-api.js';

export function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function configured(url, key) {
  if (!url || !key) return false;
  const placeholders = ['SEU-PROJETO', 'COLE_SUA_CHAVE', 'SUA_CHAVE'];
  if (placeholders.some((item) => url.includes(item) || key.includes(item))) return false;
  return url.startsWith('https://') && key.length >= 20;
}

export const remote = configured(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
const repApiUrl = (import.meta.env.VITE_REP_API_URL || '').replace(/\/+$/, '');
export const supabase = remote ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY) : null;

function messageFrom(error, fallback) {
  const raw = error?.message || '';
  if (!raw || /fetch|network|Failed to fetch|JWT|schema cache/i.test(raw)) return fallback;
  return raw.replace(/^P0001:\s*/, '');
}

async function adminRequest(path) {
  if (!repApiUrl) return { ok: false, error: 'Servidor administrativo REP-P não configurado.' };
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return { ok: false, error: 'Sessão administrativa expirada.' };
  try {
    const response = await fetch(`${repApiUrl}${path}`, {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const result = await response.json();
    if (!response.ok || result?.ok !== true) {
      return { ok: false, error: result?.error || 'Consulta administrativa indisponível.' };
    }
    return result;
  } catch {
    return { ok: false, error: 'Servidor administrativo REP-P indisponível.' };
  }
}

async function remoteStaff() {
  const result = await adminRequest('/api/rep-p/admin/employees');
  return { ok: result.ok, error: result.error, employees: result.employees || [] };
}

const remoteApi = {
  mode: 'remote',
  adminConfigured() { return true; },
  async refreshStatus() { return { ok: true, adminConfigured: true }; },
  async isAdminUnlocked() {
    const result = await adminRequest('/api/rep-p/admin/session');
    return result.ok === true;
  },
  async setupAdmin() {
    return { ok: false, error: 'Crie o administrador no Supabase, como explica o README.' };
  },
  async adminLogin({ email, password }) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { ok: false, error: 'Não foi possível entrar. Confira e-mail e senha.' };
    const authorization = await adminRequest('/api/rep-p/admin/session');
    if (!authorization.ok) {
      await supabase.auth.signOut();
      return { ok: false, error: authorization.error || 'Esta conta não possui permissão de administrador.' };
    }
    return { ok: true };
  },
  async adminLogout() {
    await supabase.auth.signOut();
  },
  async listActiveEmployees() {
    if (!repApiUrl) {
      return { ok: false, error: 'Servidor REP-P não configurado. A lista de colaboradores está indisponível.', employees: [] };
    }
    try {
      const response = await fetch(`${repApiUrl}/api/rep-p/employees`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok || !result?.ok) {
        return { ok: false, error: result?.error || 'Não foi possível carregar a equipe.', employees: [] };
      }
      return { ok: true, employees: result.employees || [] };
    } catch {
      return { ok: false, error: 'Servidor REP-P indisponível. Não foi possível carregar a equipe.', employees: [] };
    }
  },
  listStaff: remoteStaff,
  async verifyPin() {
    // A validação real do PIN ocorre no backend REP-P ao consultar as marcações.
    if (!repApiUrl) return { ok: false, error: 'Servidor REP-P não configurado. A marcação está bloqueada.' };
    return { ok: true };
  },
  async todayPunches(employeeId, pin) {
    // Quando o REP-P está configurado, valida primeiro no backend oficial.
    // Assim, PIN inválido/ bloqueado é contabilizado pela RPC REP-P, que
    // retorna JSON em vez de lançar exceção (e perder a atualização no rollback).
    let repPunches = [];
    if (repApiUrl) {
      try {
        const response = await fetch(`${repApiUrl}/api/rep-p/today`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ employeeId, pin, day: saoPauloParts().dayKey }),
        });
        const result = await response.json();
        if (!response.ok || !result?.ok) {
          return { ok: false, error: result?.error || 'Não foi possível carregar as marcações REP-P.' };
        }
        repPunches = result.punches || [];
      } catch {
        return { ok: false, error: 'Servidor REP-P indisponível. Não foi possível consultar as marcações.' };
      }
    }

    return {
      ok: true,
      punches: repPunches.sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at)),
    };
  },
  async registerPunch(employeeId, pin, type, requestId) {
    if (repApiUrl) {
      try {
        const response = await fetch(`${repApiUrl}/api/rep-p/register`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ employeeId, pin, type, requestId }),
        });
        const result = await response.json();
        if (!response.ok || !result?.ok) {
          return { ok: false, error: result?.error || 'Não foi possível registrar a marcação.' };
        }
        return result;
      } catch {
        return { ok: false, error: 'Servidor de registro indisponível. A marcação não foi registrada.' };
      }
    }

    return { ok: false, error: 'Servidor REP-P não configurado. A marcação não foi registrada.' };
  },
  async punchesBetween(start, end) {
    const query = new URLSearchParams({ start, end });
    const result = await adminRequest(`/api/rep-p/admin/punches?${query.toString()}`);
    return { ok: result.ok, error: result.error, punches: result.punches || [] };
  },
  async justificationsBetween(start, end) {
    const query = new URLSearchParams({ start, end });
    const result = await adminRequest(`/api/rep-p/admin/justifications?${query.toString()}`);
    return { ok: result.ok, error: result.error, justifications: result.justifications || [] };
  },
  async getEstablishment() {
    const result = await adminRequest('/api/rep-p/admin/establishment');
    return { ok: result.ok, error: result.error, establishment: result.establishment || null };
  },
  async setResponsibleCpf(cpf) {
    const normalized = String(cpf || '').replace(/\D/g, '');
    if (normalized.length !== 11) return { ok: false, error: 'Informe os 11 dígitos do CPF do responsável.' };
    const { error } = await supabase.rpc('admin_set_responsible_cpf', { p_cpf: normalized });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível salvar o CPF do responsável.') };
    return { ok: true };
  },
  async saveEstablishment(input) {
    const { error } = await supabase.rpc('admin_save_establishment', {
      p_establishment_id: input.id,
      p_employer_id_type: input.employer_id_type,
      p_employer_document: input.employer_id_type === '1' ? String(input.employer_document || '').toUpperCase().replace(/[^A-Z0-9]/g, '') : String(input.employer_document || '').replace(/\D/g, ''),
      p_cno_caepf: String(input.cno_caepf || '').replace(/\D/g, '') || null,
      p_legal_name: input.legal_name,
      p_service_location: input.service_location,
    });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível salvar os dados do empregador.') };
    return { ok: true };
  },
  async saveEmployee(input) {
    const { error } = await supabase.rpc('admin_save_employee', {
      p_id: input.id || null,
      p_name: input.full_name.trim(),
      p_schedule: input.schedule_code,
      p_pin: input.pin || null,
      p_active: input.active !== false,
      p_cpf: String(input.cpf || '').replace(/\D/g, ''),
      p_esocial_registration: String(input.esocial_registration || '').trim() || null,
    });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível salvar a colaboradora.') };
    return { ok: true };
  },
  async saveJustification(input) {
    if (!input.employee_id || !input.starts_on || !input.ends_on || input.ends_on < input.starts_on) {
      return { ok: false, error: 'Informe a colaboradora e o período do abono.' };
    }
    const { error } = await supabase.rpc('admin_create_justification', {
      p_employee_id: input.employee_id,
      p_category: input.category,
      p_starts_at: `${input.starts_on}T00:00:00-03:00`,
      p_ends_at: dayRange(input.ends_on).end,
      p_notes: input.notes?.trim() || '',
    });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível salvar o abono.') };
    return { ok: true };
  },
  async deleteJustification(id, reason) {
    if (!reason || reason.trim().length < 3) {
      return { ok: false, error: 'Informe o motivo do cancelamento do abono.' };
    }
    const { error } = await supabase.rpc('admin_void_justification', {
      p_id: id,
      p_reason: reason.trim(),
    });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível cancelar o abono.') };
    return { ok: true };
  },
  async adjustPunch(input) {
    const recordedAt = input.action === 'void' ? null : wallToIso(input.day, input.time);
    const { error } = await supabase.rpc('admin_adjust_punch', {
      p_action: input.action,
      p_punch_id: input.punch_id || null,
      p_employee_id: input.employee_id || null,
      p_type: input.punch_type || null,
      p_recorded_at: recordedAt,
      p_reason: input.reason?.trim() || '',
    });
    if (error) return { ok: false, error: messageFrom(error, 'Não foi possível ajustar a marcação.') };
    return { ok: true };
  },
  async exportBackup() { return ''; },
  restoreBackup() { return { ok: false, error: 'No modo online o backup fica no Supabase.' }; },
};

export const api = remote ? remoteApi : sqliteApi;
