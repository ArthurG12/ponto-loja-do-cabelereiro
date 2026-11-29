# Staging REP-P — aplicação das migrations 018–028 (29/11/2026 UTC)

## Escopo e segurança
Projeto: Supabase staging `khorljctuizdvaahywaf`, PostgreSQL 17.12, status `ACTIVE_HEALTHY`.
Nenhuma alteração foi feita em produção. O PR #1 permanece Draft e não foi mesclado.

Antes da aplicação, foram exportados pelo Supabase CLI:
- `schema.sql` — 76 KB
- `data.sql` — 4,1 KB
- `roles.sql` — 297 bytes

Os arquivos não estavam vazios. Não foi executado teste de restauração; os dumps cobrem schema/dados públicos e roles, não os schemas gerenciados Auth/Storage.

## Aplicação
As migrations da branch correspondentes às etapas 018–027 foram aplicadas em ordem via Supabase MCP, todas retornando sucesso:
- employee_delete_afd_event
- restrict_nsr_allocator
- restrict_afd_event_writer
- rep_ledger_readonly_api
- rep_events_readonly_api
- admin_save_employee_cpf
- lock_employee_cpf_after_marks
- justification_audit_and_soft_delete
- legacy_punch_adjustment_audit
- rls_initplan_and_fk_indexes

A verificação posterior confirmou as dez entradas no histórico do banco. O MCP atribuiu versões UTC próprias (20261129011934 a 20261129011946), em vez de reproduzir literalmente os prefixos locais da branch. Antes de usar `supabase migration list`/deploy por CLI, reconciliar formalmente o histórico remoto e os nomes locais para evitar divergência de migration history.

A migration adicional `202611280028_justifications_voided_by_index.sql` foi criada na branch e aplicada com sucesso como `justifications_voided_by_index` (versão remota 20261129012008).

## Verificações pós-aplicação
- Projeto segue `ACTIVE_HEALTHY`.
- As entradas 018–028 estão no histórico remoto.
- Nenhum privilégio direto INSERT/UPDATE/DELETE foi encontrado para `anon`, `authenticated` ou `service_role` nas tabelas críticas consultadas: `rep_ledger`, `rep_events`, `time_marks`, `rep_sequences`, `establishments`, `employees`.
- Policies SELECT/INSERT/UPDATE observadas nas tabelas `profiles`, `employees`, `punches`, `punch_corrections`, `time_marks` foram confirmadas, incluindo as seis policies recriadas pela etapa 027.
- Os oito índices de FKs adicionados pela migration 027, o índice de período ativo de justificativas e o índice `justifications_voided_by_idx` estão presentes.
- Security Advisor: INFO para `rep_ledger` com RLS sem policy (intencional); WARN para oito funções SECURITY DEFINER executáveis por authenticated (RPCs administrativas que precisam manter checagem interna de admin/auth.uid); WARN para leaked-password protection desativada.
- Performance Advisor: nenhum FK sem índice após a migration 028. Há 14 índices classificados como não usados em staging recém-criado/vazio; não foram removidos.
- Health Advisor: nenhum aviso.

## Pendências
1. Reconciliar migration history remoto gerado pelo MCP com os prefixos/nomes de arquivos locais antes de qualquer deploy CLI.
2. Habilitar leaked-password protection no Supabase Auth e comprovar configuração.
3. Ensaiar sessões Auth reais de administrador e colaborador; os testes automatizados atuais são mocks.
4. Revisar individualmente as oito funções SECURITY DEFINER e manter acesso somente quando autorizado pelo papel admin; não revogar indiscriminadamente funções necessárias às policies/RPCs.
5. Testar restauração do backup em ambiente isolado.
6. Continuam pendentes AEJ 002/PTRP, Espelho, comprovante PAdES, rate limiting distribuído, HLB, monitoramento externo, certificado ICP-Brasil real, LPA/PA provisionadas, ensaio CAdES independente, dados legais e INPI.

**Este registro não declara conformidade REP-P. O endpoint AFD continua bloqueado até assinatura CAdES real e verificação independente.**
