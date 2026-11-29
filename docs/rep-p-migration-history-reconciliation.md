# Reconciliação do histórico de migrations REP-P

Data da verificação: 2026-11-29 UTC  
Projeto: staging `khorljctuizdvaahywaf`  
Branch: `feat/rep-p-arp`

## Estado observado

O histórico remoto contém 28 entradas. As migrations aplicadas pelo Supabase MCP receberam versões geradas no momento da aplicação. Os arquivos locais da branch usam prefixos cronológicos próprios. Os nomes/versões não coincidem, inclusive para a base histórica anterior à etapa 018.

### Histórico remoto observado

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
| 20261127185252 | rep_employer_afd_type2 |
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

## Arquivos locais

A branch possui os arquivos locais:
- `202611260001` a `202611260007` para a base inicial e as primeiras funções REP-P;
- `202611270008` a `202611270017` para ledger, AFD, disponibilidade e CPF;
- `202611280018` a `202611280028` para hardening, auditoria e índices.

A correspondência por ordem cronológica não prova identidade do SQL. Em particular, a primeira entrada remota `bootstrap_ponto_facil_base_schema` não tem um arquivo com o mesmo nome na listagem local. Não renomear arquivos nem marcar migrations como applied até conferir o SQL efetivamente aplicado e determinar a origem dessa migration base.

## Procedimento seguro pendente

1. Executar somente a consulta de leitura `npx supabase migration list --linked` na pasta raiz do repositório e guardar a saída.
2. Comparar as versões locais e remotas. Não executar `db push`, `migration up`, `migration repair` ou SQL de reaplicação.
3. Identificar a migration base e comparar as definições atuais do banco com o SQL local (funções, triggers, policies, grants, tabelas, índices e constraints).
4. Preparar uma migration-history reconciliation revisada, com correspondência comprovada entre cada arquivo e cada versão remota.
5. Somente depois de revisão, decidir se os arquivos devem ser renomeados para as versões remotas ou se será necessário outro plano compatível com o CLI. Nunca criar linhas artificiais no histórico.

## Segurança

As migrations 018–028 já estão aplicadas no staging. Não reaplicar seu DDL. Nenhuma alteração de produção, merge ou deploy foi feita. O PR permanece Draft. O backup público e de roles foi exportado antes das alterações, mas ainda não foi testado por restauração.

A CI do commit `c481d22abd486361ddec6d8bde6d357d5a6632ab` concluiu com sucesso nos jobs `build-and-syntax`, `postgres-migrations` e `signer-java`. Isso valida a branch em ambiente efêmero, não prova equivalência entre o histórico remoto e os arquivos locais.
