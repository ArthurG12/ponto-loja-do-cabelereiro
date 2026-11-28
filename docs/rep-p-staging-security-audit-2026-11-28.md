# Auditoria de segurança do staging REP-P — 28/11/2026

## Escopo e método

Auditoria somente de leitura do projeto Supabase de staging associado ao Ponto Fácil. Foram consultados o histórico de migrations, privilégios efetivos, políticas RLS, definições/permissões de RPCs e Security/Performance/Health Advisors. Nenhuma configuração, dado ou schema do projeto foi alterado.

Não foram utilizados tokens de usuário, senha, chave service_role ou certificado. Portanto, esta auditoria não equivale a um ensaio ponta a ponta com sessões Auth reais.

## Estado observado

- Projeto Supabase respondeu como `ACTIVE_HEALTHY`, PostgreSQL 17.
- Histórico de migrations do banco termina na migration 017 (`employee_afd_responsible_cpf`).
- As migrations 018–026 existentes na branch ainda não estão aplicadas no staging.
- Não foram feitas operações de escrita durante esta auditoria.

## Privilégios e RLS observados

- Nas tabelas consultadas (`profiles`, `employees`, `time_marks`, `rep_events`, `rep_sequences`, `punches`, `justifications` e `audit_log`), `anon` e `authenticated` não possuem privilégios efetivos SELECT/INSERT/UPDATE/DELETE.
- `rep_ledger` tem RLS habilitado sem policy, o que mantém o acesso via Data API negado para usuários comuns. O Advisor classifica isso como INFO; é intencional para o ledger privado.
- No estado atual do staging, `service_role` possui SELECT/INSERT/UPDATE/DELETE em `rep_ledger`. A migration 021 da branch revoga DML direto e mantém SELECT para o backend. Essa migration ainda precisa ser aplicada ao staging após autorização.
- Policies RLS atuais separam leitura administrativa e leitura do próprio empregado nas tabelas de perfil, empregados, punches, correções e marcações REP-P.

## RPCs privilegiadas

- RPCs administrativas expostas a `authenticated` usam `SECURITY DEFINER` e verificam `is_admin()`; os fluxos observados também verificam `auth.uid()` quando necessário. São avisos de superfície de execução, não evidência isolada de bypass.
- `is_admin()` é executável por `authenticated` e retorna somente um booleano de autorização.
- `allocate_rep_nsr`, `append_rep_afd_event` e `register_time_mark` aparecem como executáveis por `service_role`, conforme o desenho backend-only.
- A versão atualmente aplicada de `admin_adjust_punch` é anterior à migration 026: ainda não restringe explicitamente a origem do registro a `tablet`/ `ajuste`, não usa `FOR UPDATE` e não registra o par completo de horários antes/depois. A migration 026 na branch implementa esses controles, exige motivo e revoga a execução de `service_role`/ `anon`/ `public`. A migration 027 otimiza as seis policies apontadas pelo Advisor com subconsultas escalares para `auth.uid()`/`is_admin()` e cria índices para as oito FKs sinalizadas.

## Advisors consultados

### Security

1. `rep_ledger` com RLS sem policy — INFO. A ausência de policy é deliberada: a tabela não deve ser consultada diretamente por usuários Auth.
2. Seis funções `SECURITY DEFINER` executáveis por `authenticated` — WARN. São RPCs administrativas que fazem checagem de papel; manter a superfície mínima e revisar o corpo de cada função após migrations.
3. Proteção contra senhas vazadas desativada — WARN. A ativação é uma configuração de Auth no Dashboard, não uma migration SQL; ainda não foi alterada.

### Performance

- Oito chaves estrangeiras sem índice de cobertura.
- Seis policies com chamadas Auth reavaliadas por linha; o Advisor recomenda envolver chamadas como `auth.uid()` em subconsulta escalar `(select auth.uid())`.
- Quatro índices sem uso observado. Não remover índices com base em staging vazio/recém-criado; a ausência de uso ainda não representa evidência de redundância.

### Health

- Nenhum aviso retornado na consulta.

## Testes automatizados adicionados na branch

O helper `authenticateRepAdmin` agora valida o token via `auth.getUser(accessToken)` e consulta `profiles.role` usando o cliente privado do backend. Não decodifica JWT manualmente nem usa `getSession()` para autorizar requisições servidor-servidor.

O teste `server/rep-p-auth.test.js` cobre:
- administrador autenticado;
- token rejeitado pelo Auth (inclui inválido/expirado/revogado conforme o resultado de Auth);
- usuário anônimo;
- usuário com papel employee;
- perfil ausente;
- falha na consulta de perfil;
- configuração ausente.

A migration 026 também tem teste para rejeitar `p_action IS NULL`, além dos fluxos de inclusão, correção, auditoria antes/depois, anulação lógica e privilégios.

CI no run 46199759363: jobs `build-and-syntax`, `postgres-migrations` e `signer-java` aprovados para a etapa de autenticação. Após a migration 027 e seus testes, o run 46199929133 também aprovou os três jobs: `build-and-syntax`, `postgres-migrations` e `signer-java`.

## Pendências que exigem operação autorizada no staging

1. Aplicar migrations 018–027 em ordem, após backup e autorização explícita; em seguida repetir grants, RLS e Advisors.
2. Habilitar proteção contra senhas vazadas nas configurações de Supabase Auth e verificar política de senha.
3. Executar teste de ponta a ponta com uma conta de teste administrativa e outra de colaborador: token válido, token expirado/revogado, perfil employee, perfil ausente e bloqueio de acesso a ledger/AFD. Não compartilhar tokens ou senhas em chat.
4. Confirmar a política operacional de sessão/expiração e revogação para o administrador.
5. Revisar/otimizar policies RLS e índices das FKs numa migration separada, com EXPLAIN e testes de regressão antes de produção.
6. Provisionar rate limiting distribuído no gateway/reverse proxy; o bloqueio de PIN no banco não substitui limitação por IP/rede para abuso de API.
7. Reexecutar Security, Performance e Health Advisors depois das mudanças.

## Conclusão

A branch tem testes automatizados para o contrato de autenticação e as migrations posteriores, mas o staging ainda está no estado 001–017. A auditoria encontrou privilégios de escrita de `service_role` em `rep_ledger` que serão restringidos pela migration 021, e configuração de proteção contra senhas vazadas desativada. A autorização real de sessões ainda não foi ensaiada com credenciais reais.

Este documento não declara conformidade REP-P nem liberação para uso legal.
