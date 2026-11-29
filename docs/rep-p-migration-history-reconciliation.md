# Reconciliação do histórico de migrations REP-P

Data da verificação: 2026-11-29 UTC  
Projeto: **staging** (`khorljctuizdvaahywaf`; o CLI exibe o rótulo `production`, mas o usuário confirmou que é staging)  
Branch: `feat/rep-p-arp`

## Resultado da consulta CLI e do catálogo remoto

Comando executado pelo operador:

```bash
npx --yes supabase@latest migration list --linked
```

O CLI avisou que `--linked` está deprecated e recomenda `--remote`. A fotografia inicial exibiu 29 versões remotas. Após a aplicação das migrations 029–031 em 29/11/2026, o histórico remoto passou a conter **32 registros** (bootstrap + 31 migrations REP-P). A branch contém **31 arquivos locais** em `supabase/migrations/`.

## Histórico remoto confirmado

| Versão remota | Nome registrado |
|---|---|
| 20261127040934 | bootstrap_ponto_facil_base_schema |
| 20261127040940 | rep_p_arp |
| 20261127040943 | register_time_mark |
| 20261127040946 | assign_employee_establishment |
| 20261127040949 | read_employee_time_marks |
| 20261127041011 | restrict_internal_function_execution |
| 20261127041045 | fix_legacy_function_search_path |
| 20261127041352 | disable_first_user_admin |
| 20261127181823 | rep_afd_ledger |
| 20261127182409 | rep_mark_snapshots |
| 20261127182751 | rep_afd_v004_hash |
| 20261127184252 | rep_p_backend_only_legacy_rpcs |
| 20261127184609 | rep_employee_afd_events |
| 20261127185216 | rep_employer_afd_type2 |
| 20261127185550 | afd_clock_adjustments |
| 20261127190033 | rep_service_availability_events |
| 20261127190036 | fix_afd_dh_seconds |
| 20261127190211 | employee_afd_responsible_cpf |
| 20261129011934 | employee_delete_afd_event |
| 20261129011936 | restrict_nsr_allocator |
| 20261129011937 | restrict_afd_event_writer |
| 20261129011938 | rep_ledger_readonly_api |
| 20261129011939 | rep_events_readonly_api |
| 20261129011941 | admin_save_employee_cpf |
| 20261129011942 | lock_employee_cpf_after_marks |
| 20261129011943 | justification_audit_and_soft_delete |
| 20261129011944 | legacy_punch_adjustment_audit |
| 20261129011946 | rls_initplan_and_fk_indexes |
| 20261129012008 | justifications_voided_by_index |
| 20261129014436 | backend_readonly_select_grants |
| 20261129015036 | backend_admin_read_grants |
| 20261129020804 | alphanumeric_cnpj_support |

## Correspondência nominal candidata

Os 31 nomes remotos REP-P correspondem nominalmente aos sufixos dos 31 arquivos locais `202611260001`–`202611260007`, `202611270008`–`202611270017`, `202611280018`–`202611280028` e `20261129014436` e `20261129015036` e `20261129020804`. Isso sugere correspondência nominal de 31 para 31, mas **não prova que o conteúdo de cada arquivo seja idêntico ao SQL aplicado no remoto**.

## Evidência adicional: schema base no Git

Foi localizado `supabase/schema.sql` tanto em `main` quanto em `feat/rep-p-arp`. O arquivo tem 21.758 bytes e seu commit de introdução é `29b8b0384b5ab765e8620818900932ff9b1b372c` (31/10/2026). Esse é um artefato histórico relevante e candidato a fonte do schema inicial.

Entretanto, `supabase/schema.sql` **não é** uma migration chamada `bootstrap_ponto_facil_base_schema`, e a presença do arquivo no Git não prova que seu conteúdo foi exatamente o SQL submetido ao Supabase em 27/11/2026. O catálogo de migrations guarda versão/nome, não o corpo SQL executado. A origem do bootstrap continua pendente de confirmação.

## Verificações executadas

- Consulta read-only ao catálogo remoto: 31 registros, PostgreSQL 17.12, database `postgres`, role da sessão `postgres`.
- Árvore Git da branch: exatamente 31 arquivos em `supabase/migrations/`; nenhum arquivo local de bootstrap.
- Árvore Git de `main`: contém `supabase/schema.sql`, sem pasta local de migrations.
- CI do commit `bd548e87a9e32f24186e1a9057469721ffed5a54`: concluída com sucesso nos jobs `postgres-migrations`, `build-and-syntax` e `signer-java`.
- CI do commit `3ee7055f3c1fb2620fcf13c30a1b511a9b71954e`: concluída com sucesso nos três jobs, incluindo build Docker do assinador; valida os testes de leitura administrativa e migration 030.
- O CI valida os arquivos e testes do repositório; não prova equivalência do SQL remoto executado.

## Próximas verificações obrigatórias

1. Recuperar a origem/registro de execução do SQL da migration `bootstrap_ponto_facil_base_schema` ou comprovar por evidências que foi derivada de `supabase/schema.sql`.
2. Comparar cada migration local com o SQL efetivamente aplicado, quando houver registro recuperável. O catálogo remoto sozinho não contém esse SQL.
3. Fazer uma comparação de estado efetivo do banco: tipos, tabelas, colunas, constraints, índices, funções, triggers, policies e grants, considerando também as migrations aditivas e o schema legado.
4. Só depois preparar uma estratégia de reconciliação do CLI. Renomear arquivos para versões remotas só é aceitável após comprovar equivalência; não usar `migration repair` como substituto dessa prova.
5. Reexecutar a listagem em modo atual: `npx --yes supabase@latest migration list --remote`.

## Comandos proibidos até concluir a reconciliação

Não executar `db push`, `migration up`, `migration repair`, nem reaplicar os SQLs 001–030. Não criar linhas artificiais no histórico. O fato de o banco conter objetos esperados ou de a CI passar não comprova que os arquivos locais correspondam ao SQL aplicado.

## Segurança e estado do trabalho

- O CLI identificou o projeto conectado com o rótulo `production`, mas o usuário confirmou explicitamente que o projeto `khorljctuizdvaahywaf` é o **staging**. Todas as operações deste fluxo foram limitadas a esse projeto staging; nenhuma operação foi feita em produção.
- As migrations 018–031 foram aplicadas e verificadas no projeto staging; não reaplicar.
- Backup prévio foi exportado para schema público, dados públicos e roles; restauração ainda não foi testada e schemas gerenciados não estão incluídos.
- Nenhuma alteração de produção, merge ou deploy foi feita nesta etapa.
- PR #1 permanece Draft e não mesclado.


## Auditoria adicional de permissões do backend — 29/11/2026

A inspeção read-only do catálogo e a consulta `has_table_privilege` identificaram que o papel `service_role` não possuía `SELECT` em `employees`, `establishments` e `profiles` no projeto conectado. Isso conflita diretamente com os acessos implementados em `server/rep-p.js`:

- `listActiveRepEmployees()` consulta `employees`;
- `authenticateRepAdmin()` consulta `profiles.role` após validar o token com Supabase Auth;
- `prepareRepAfdExport()` consulta metadados de `establishments`.

O mesmo catálogo confirmou `SELECT` para `service_role` em `rep_ledger` e `rep_events`, mas não nas três tabelas cadastrais acima. Também confirmou ausência de INSERT/UPDATE/DELETE do papel `service_role` nas tabelas REP-P consultadas.

A migration `202611280022_rep_events_readonly_api.sql` revoga DML de `service_role` em `employees` e `establishments`, sem conceder explicitamente `SELECT`. Não havia concessão explícita equivalente para `profiles`. RLS bypass de `service_role` não substitui privilégios SQL de tabela; por isso as consultas PostgREST podem falhar mesmo com a chave de backend.

### Correção preparada na branch (não aplicada ao projeto conectado)

Foi criada `supabase/migrations/20261129013000_backend_readonly_select_grants.sql`, que concede somente `SELECT` a `service_role` em `employees`, `establishments` e `profiles`, e revoga explicitamente INSERT/UPDATE/DELETE nessas mesmas tabelas.

O teste `supabase/tests/rep_p_migrations.sql` agora exige as três concessões de leitura e verifica a ausência de DML direto. O workflow foi corrigido para incluir também a migration 028, que anteriormente não constava no loop de migrations do CI, e a nova migration 029.

**Aplicação no staging — 29/11/2026:** após confirmação do usuário de que o projeto conectado é o staging, a migration foi aplicada com sucesso via ferramenta de migrations do Supabase. O registro remoto atribuiu a versão `20261129014436` e o nome `backend_readonly_select_grants`. O arquivo local foi renomeado para `20261129014436_backend_readonly_select_grants.sql` para manter o histórico alinhado. Verificação posterior de `has_table_privilege` confirmou SELECT para `service_role` nas três tabelas e ausência de INSERT/UPDATE/DELETE para esse papel. `anon` e `authenticated` continuam sem SELECT, INSERT, UPDATE e DELETE nessas três tabelas. A migration consta no histórico remoto.

### Estado de dados observado (somente contagens)

- `employees`: 0
- `profiles`: 1
- `establishments`: 1
- `rep_sequences`: 1
- `time_marks`: 0
- `rep_events`: 0
- `rep_ledger`: 0

Essas contagens são apenas o estado no instante da consulta e não constituem evidência de restauração testada ou prontidão operacional.


## Estado consolidado após migration 029 — 29/11/2026

- Histórico remoto: 31 registros, incluindo o bootstrap sem arquivo local e 30 migrations REP-P com correspondência nominal local.
- Migration 029: versão remota efetiva `20261129014436`, `backend_readonly_select_grants`; aplicada no staging e verificada por `has_table_privilege`.
- Migration 030: versão remota efetiva `20261129015036`, `backend_admin_read_grants`; aplicada no staging e verificada por `has_table_privilege`.
- Migration 031: versão remota efetiva `20261129020804`, `alphanumeric_cnpj_support`; aplicada no staging e verificada com vetores oficiais de CNPJ e privilégios.
- `service_role`: SELECT em `employees`, `establishments` e `profiles`; sem INSERT/UPDATE/DELETE nessas três tabelas.
- `anon` e `authenticated`: sem SELECT/INSERT/UPDATE/DELETE nessas três tabelas.
- O workflow GitHub Actions agora aplica as 29 migrations locais na ordem explícita, incluindo 029, no PostgreSQL efêmero.
- Run `46212601409` no commit `d1f283db72741212074a77720867301435972f91`: três jobs aprovados (`build-and-syntax`, `postgres-migrations`, `signer-java`).
- A equivalência do bootstrap inicial continua sem prova. Não executar `migration repair`, `db push`, nem recriar o bootstrap por suposição.
- O backup anterior ainda não teve restauração testada; não tratar como backup recuperável validado.


## Migration 030 — leituras administrativas pelo backend — 29/11/2026

- Arquivo: `supabase/migrations/20261129015036_backend_admin_read_grants.sql`.
- Registro remoto: migration `backend_admin_read_grants`, aplicada no projeto staging confirmado pelo usuário.
- Concede `SELECT` a `service_role` em `punches`, `time_marks` e `justifications`, mantendo o backend sem INSERT/UPDATE/DELETE direto nessas tabelas.
- Verificação read-only pós-aplicação: `service_role` tem SELECT e não tem INSERT/UPDATE/DELETE nas três tabelas. `authenticated` não tem SELECT em `punches` e `time_marks`; `justifications` conserva a leitura autenticada já existente e protegida por RLS. `anon` não tem SELECT nas três tabelas.
- Essa concessão dá suporte às novas rotas administrativas backend-only, que validam token com Supabase Auth e papel admin antes de consultar. Não concede acesso de leitura ao navegador para `punches` ou `time_marks`.
- O CI aplica migration 030 em PostgreSQL efêmero e testa os grants read-only.


## Migration 031 — CNPJ alfanumérico — 29/11/2026

- Arquivo: `supabase/migrations/20261129020804_alphanumeric_cnpj_support.sql`.
- Versão remota efetiva `20261129020804`; aplicada no projeto staging confirmado pelo usuário.
- Implementa `rep_is_valid_cnpj` com o algoritmo módulo 11 oficial da Receita Federal e adapta o gatilho AFD tipo 2 e a RPC `admin_save_establishment` para preservar letras e normalizar em maiúsculas.
- Vetores SQL pós-aplicação: CNPJ alfanumérico `12ABC34501DE35` válido; CNPJ numérico `12345678000195` válido; DV alfanumérico incorreto rejeitado.
- `anon`, `authenticated` e `service_role` não têm EXECUTE direto na função de validação.
