# Reconciliação do histórico de migrations REP-P

Data da verificação: 2026-11-29 UTC  
Projeto conectado: `khorljctuizdvaahywaf` (CLI identifica o projeto como production)  
Branch: `feat/rep-p-arp`

## Resultado da consulta CLI

Comando executado pelo operador:

```bash
npx --yes supabase@latest migration list --linked
```

O CLI avisou que `--linked` está deprecated e recomenda `--remote`. A tabela exibiu **28 versões remotas e nenhuma versão local correspondente**. O comando `list_migrations` do Supabase confirmou **29 registros remotos**. Portanto, há 29 registros remotos, 28 arquivos locais REP-P conhecidos e uma entrada remota adicional de bootstrap sem arquivo local identificado.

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

## Correspondência nominal candidata (ainda não validada por SQL)

Os nomes registrados remotamente correspondem nominalmente aos sufixos dos arquivos locais `202611260001`–`202611260007`, `202611270008`–`202611270017` e `202611280018`–`202611280028`. Isso sugere uma correspondência de 28 para 28, mas **não prova que o conteúdo de cada arquivo seja idêntico ao SQL aplicado no remoto**.

A entrada `20261127040934 bootstrap_ponto_facil_base_schema` não possui arquivo local correspondente identificado. Ela pode representar o schema base anterior às migrations REP-P, mas sua origem e conteúdo ainda precisam ser recuperados/confirmados. Não criar um arquivo vazio ou no-op com esse nome para simular o histórico.

## Próximas verificações obrigatórias

1. Recuperar a origem e o SQL exato da migration `bootstrap_ponto_facil_base_schema` ou documentar formalmente a origem do schema inicial, com evidência.
2. Comparar cada arquivo local com o SQL realmente aplicado, quando disponível, e validar o estado efetivo do banco: tabelas, colunas, constraints, índices, funções, triggers, policies e grants.
3. Conferir especificamente a entrada `rep_employer_afd_type2`: o histórico retornou versão `20261127185216`; versões anteriores anotadas em documentação estavam divergentes.
4. Só depois preparar uma estratégia revisada para o CLI. Renomear arquivos para versões remotas só é aceitável após comprovar equivalência; não usar `migration repair` como substituto dessa prova.
5. Reexecutar a listagem em modo atual: `npx --yes supabase@latest migration list --remote`.

## Comandos proibidos até concluir a reconciliação

Não executar `db push`, `migration up`, `migration repair`, nem reaplicar os SQLs 001–028. Não criar linhas artificiais no histórico. O fato de o banco conter objetos esperados ou de a CI passar não comprova que os arquivos locais correspondam ao SQL aplicado.

## Segurança e estado do trabalho

- O CLI identificou o projeto conectado como **production**; tratar todas as operações como potencialmente produtivas, apesar de o projeto ter sido usado como staging no fluxo anterior.
- As migrations 018–028 foram aplicadas anteriormente e verificadas no projeto conectado; não reaplicar.
- Backup prévio foi exportado para schema público, dados públicos e roles; restauração ainda não foi testada e schemas gerenciados não estão incluídos.
- Nenhuma alteração de produção, merge ou deploy foi feita nesta etapa.
- PR #1 permanece Draft e não mesclado.
- CI verde em commit anterior valida os jobs executados, não a equivalência do histórico remoto com os arquivos locais.
