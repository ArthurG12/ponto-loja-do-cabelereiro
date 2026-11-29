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


## Revalidação pré-implantação — 28/11/2026, 21:04 BRT

Nova consulta somente de leitura foi realizada antes de aplicar 018–027.

### Estado do projeto e dados

- Projeto continua `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Histórico SQL confirmado diretamente em `supabase_migrations.schema_migrations`: 18 versões, terminando em `20261127190211 employee_afd_responsible_cpf` (migration 017). Nenhuma versão 018–027 consta no histórico.
- Contagens atuais nas tabelas públicas REP-P:
  - `profiles`: 1
  - `establishments`: 1
  - `rep_sequences`: 1
  - `employees`, `punches`, `time_marks`, `rep_events`, `rep_ledger`, `justifications`, `punch_corrections`, `audit_log`: 0
- As 11 tabelas públicas observadas estão com RLS habilitado.
- A contagem acima não representa backup e não inclui objetos/usuários dos schemas gerenciados `auth` e `storage`.

### Grants e Advisors revalidados

- A role `service_role` ainda possui INSERT, UPDATE e DELETE em `public.rep_ledger`; migration 021 é necessária.
- `anon` e `authenticated` não apresentam SELECT/INSERT/UPDATE/DELETE direto nas tabelas críticas listadas; aparecem privilégios de metadados como REFERENCES/TRIGGER/TRUNCATE em algumas tabelas, que devem ser avaliados separadamente e não equivalem a SELECT/DML comum.
- Security Advisor: 1 INFO para RLS sem policy em `rep_ledger` (intencional), 6 WARN para funções `SECURITY DEFINER` executáveis por `authenticated` e 1 WARN porque leaked-password protection está desativada.
- Performance Advisor: 8 FKs sem índice e 6 policies com initplan; migration 027 trata esses achados. Quatro índices continuam classificados como não utilizados; não foram removidos.
- Health Advisor: nenhum aviso.

### Backup e decisão de implantação

O conector Supabase disponível nesta sessão não expõe operação para gerar, listar ou validar um backup restaurável. A consulta SQL de contagens não é backup e não substitui dump de schema/dados nem backup gerenciado. Portanto, **as migrations 018–027 não foram aplicadas**. A autorização do usuário foi recebida, mas a condição de backup verificável permanece pendente.

Para projeto Free ou quando não houver backup lógico baixável no Dashboard, a documentação Supabase orienta gerar dump pelo CLI/pg_dump. A partir do CLI v3, comandos remotos precisam explicitar `--remote`; revisar a versão instalada com `supabase --version` e usar `supabase db dump --help` antes de executar. O dump padrão contém schema; dados e roles exigem opções específicas, e schemas gerenciados como Auth/Storage são excluídos do dump padrão. Guardar os artefatos fora do projeto e confirmar que podem ser lidos/restaurados antes da mudança.

Até que um backup restaurável seja confirmado, não executar DDL no staging. Nenhuma migration, configuração Auth ou dado foi alterado nesta revalidação.
