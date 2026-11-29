# REP-P — análise de lacunas normativas e técnicas

**Base normativa consultada:** Portaria MTP nº 671/2021, Anexo IX, e página oficial do Ministério do Trabalho e Emprego sobre REP, cujos leiautes AFD e AEJ foram atualizados em 31/07/2026.

Este documento é uma análise de engenharia. Não é laudo jurídico, atestado de conformidade ou autorização para uso em produção.

## 1. Requisitos confirmados

- O REP-P precisa de registro do programa de computador no INPI; não depende de homologação de modelo pelo MTE.
- O relógio acessado pelo REP-P deve manter sincronismo com a Hora Legal Brasileira disseminada pelo Observatório Nacional, com variação máxima de 30 segundos.
- O coletor conectado deve exibir relógio digital com horas, minutos e segundos no momento da marcação.
- A marcação on-line é o fluxo normal. O modo off-line é excepcional e não é obrigatório; se implementado, deve transmitir as marcações no primeiro retorno à conexão.
- O REP-P deve manter ARP com redundância, alta disponibilidade e confiabilidade; os dados não podem ser apagados ou alterados direta ou indiretamente no prazo legal.
- Cada estabelecimento possui sua própria sequência NSR, iniciando em 1 na primeira operação do REP em relação ao estabelecimento.
- O REP-P gera o AFD. O PTRP gera o AEJ e o Espelho de Ponto Eletrônico.
- O trabalhador deve conseguir acessar o comprovante após cada marcação, sem solicitação prévia, e extrair comprovantes das últimas 48 horas, no mínimo.

## 2. Leiautes oficiais vigentes consultados

A página do MTE disponibiliza versões atualizadas em 31/07/2026:

- **AFD — versão 004**: texto ISO-8859-1, linhas terminadas em CRLF, registros ordenados por NSR, sem linhas em branco. Registros 1 a 5 usam CRC-16/KERMIT. O registro 7 usa SHA-256. A assinatura é destacada em arquivo .p7s.
- **AEJ — versão 002**: texto ISO-8859-1, campos separados por pipe, linhas CRLF, sem linhas em branco. Deve conter cabeçalho, REP(s), vínculos, horários contratuais, marcações, ausências/banco de horas, identificação do PTRP, trailer e assinatura destacada .p7s.

### AFD — pontos essenciais

- Registro 1: identificação do empregador, documento, nome, registro INPI, intervalo do arquivo, data/hora de geração, versão 004 e identificação do desenvolvedor do REP.
- Registro 2: inclusão/alteração dos dados do empregador, com NSR e responsável.
- Registro 4: ajuste do relógio, com data/hora anterior e posterior e responsável.
- Registro 5: inclusão/alteração/exclusão de empregado, CPF, nome, demais dados e responsável.
- Registro 6: eventos sensíveis do REP-P, incluindo disponibilidade (07) e indisponibilidade (08) do serviço e retorno de energia (02).
- Registro 7: NSR, tipo 7, data/hora da marcação, CPF do empregado, data/hora de gravação, identificador do coletor (01 a 05), indicador on-line/off-line e hash SHA-256.
- Registro 9: trailer com contagens por tipo.
- A assinatura final informa literalmente ASSINATURA_DIGITAL_EM_ARQUIVO_P7S, completando o campo de 100 caracteres com espaços; o arquivo destacado tem extensão .p7s.

### AEJ — pontos essenciais

- Versão do leiaute 002.
- O registro 04 contém duração diária da jornada em minutos e os pares de entrada/saída previstos.
- O registro 05 distingue marcação original (O), incluída manualmente (I), pré-assinalada (P), ponto por exceção (X) e outras fontes (T); também identifica entrada/saída, sequência do par e motivo quando aplicável.
- O registro 08 identifica o PTRP e seu desenvolvedor. Para desenvolvedor pessoa física, a identificação deve usar CPF.
- O AEJ é assinado pelo desenvolvedor do PTRP em CAdES destacado .p7s.

## 3. Lacunas identificadas na implementação atual

| Área | Situação atual | Providência necessária |
|---|---|---|
| NSR | Migration 008 cria rep_ledger, espelha marcações tipo 7 e fornece append_rep_afd_event() para tipos 2, 4, 5 e 6 | Validar payloads tipados de cada registro, cobrir eventos administrativos reais e impedir qualquer caminho de gravação fora do livro |
| Hash do AFD | Migration 010 implementa SHA-256 por concatenação dos campos fixos 1–7 e hash anterior, com versão `afd-v004-fixed-concat-candidate-v1` e vetores independentes | Confirmar formalmente a serialização com segunda implementação/revisão especializada antes de tratar como hash normativo e liberar AFD |
| CPF do trabalhador | Migration 009 adiciona validação matemática no cadastro, exige CPF válido na RPC de marcação e preserva snapshot de 11 dígitos; registros antigos podem continuar sem CPF | Completar integração de alterações cadastrais com registro AFD tipo 5 e revisar tratamento de dados pessoais |
| Coletor | Backend exige identificador estável e código normativo 01–05; configuração inicial do tablet via navegador é 02 | Inventariar cada coletor físico e controlar seu ciclo de vida e alterações |
| Horários | recorded_at existe; created_at é gerado pelo banco | Formalizar e preservar horário da marcação e horário da gravação, ambos com fuso |
| Eventos da ARP | Migrations 012 e 017 registram eventos AFD tipo 5 com CPF do empregado e do responsável; migration 013 registra tipo 2; migration 015 registra disponibilidade tipo 6 (07/08) | Integrar monitor externo para quedas abruptas e retorno de energia (02), completar demais dados de identificação do tipo 5 e validar serialização/CRC na geração AFD |
| Dados do empregador | Migration 013 adiciona fluxo administrativo protegido para CPF do responsável e dados do empregador; alteração gera AFD tipo 2 transacional | Integrar formulário administrativo, preencher dados reais da Loja do Cabeleireiro e validar CNPJ/CPF, CAEPF/CNO e local de prestação antes da operação real |
| Identidade do software | Não há número INPI nem metadados completos do desenvolvedor | Criar configuração versionada com registro INPI, versão, CPF/nome/e-mail do desenvolvedor |
| AFD | Serializador AFD v004 e rota autenticada de preparação implementados; entrega continua bloqueada em 503. Hash tipo 7 permanece candidato. | Validar independentemente a serialização do tipo 7, concluir validação independente do AFD e só então integrar a assinatura real e liberar AFD + .p7s juntos |
| AEJ/PTRP | Serializador estrito AEJ 002 e testes automatizados implementados; não há ainda fonte histórica confiável de horários contratuais, trilha de tratamento PTRP nem montagem integrada de todos os registros 01–08 | Implementar histórico de jornada contratual, tratamento auditável sem alterar originais, mapeamento de ausências/banco de horas, geração integrada e Espelho; validar com amostras oficiais |
| Comprovante | Não há geração PDF/PAdES individual nem armazenamento/acesso 48h | Implementar comprovante PDF com assinatura PAdES ICP-Brasil, entrega após marcação, retenção e extração pelo trabalhador |
| HLB | clock_timestamp() do PostgreSQL, sem prova de sincronismo | Hospedar o serviço de tempo em infraestrutura controlada, sincronizar com ON/HLB, monitorar desvio e guardar evidências operacionais |
| Disponibilidade | Migration 015 registra eventos 07/08 no início e no encerramento gracioso do backend, com NSR e timestamp DH | Monitor externo para quedas abruptas, eventos de retorno de energia (02), alertas, backup e recuperação |
| RPCs legadas e acesso | Migration 011 revoga do navegador as RPCs legadas de listagem, PIN e marcação; migration 026 reforça correções legadas auditadas; API AFD valida o token por `auth.getUser(accessToken)` e consulta `profiles.role` no backend; testes automatizados cobrem token inválido/revogado (contrato Auth), usuário anônimo, perfil ausente/não-admin e falha de consulta | Executar ensaio de ponta a ponta com contas Auth reais de administrador e colaborador no staging; revisar rate limiting, RLS, grants e advisors do Supabase |
| Assinatura | Serviço Java CAdES implementado e testado com chaves sintéticas; sem LPA/PA/raízes/certificado real provisionados, sem HSM e sem integração de liberação AFD. | Provisionar raízes ICP-Brasil v5/v12 e LPA/PA atuais; validar certificado real e OCSP/LCR; integrar Node/Java, verificação CMS independente e PAdES do comprovante |





### Responsável nos eventos cadastrais de empregados (migration 017)

A migration 017 completa o AFD tipo 5 com o CPF do responsável administrativo. O trigger agora exige sessão autenticada de administrador, CPF válido do responsável e CPF válido do empregado antes de registrar inclusão, alteração ou desativação. O CPF do responsável é incluído no payload e a operação cadastral é revertida se faltar qualquer requisito. A criação/alteração de empregados deve passar pelo fluxo administrativo autenticado; operações de manutenção sem responsável identificado não geram eventos normativos.

### Eventos de disponibilidade do serviço (migration 015)

A RPC backend-only `record_rep_service_event` registra apenas transições reais 07 (disponibilidade) e 08 (indisponibilidade) do ciclo de vida do servidor REP-P, com timestamp DH de 24 caracteres, origem do evento e NSR compartilhado. O backend tenta gravar 07 após iniciar a escuta e 08 em encerramento gracioso (`SIGTERM`/`SIGINT`); a prontidão da API só é liberada depois da confirmação do evento 07. Uma queda abrupta pode impedir o registro 08, por isso ainda é necessário monitor externo para detectar indisponibilidade não graciosa. O código 02 (retorno de energia) não é gerado sem sensor ou evidência real de energia. A variável privada `REP_ESTABLISHMENT_ID` vincula o processo ao estabelecimento.

### Ajuste do relógio (migration 014)

A RPC `admin_adjust_rep_clock` exige administrador autenticado e CPF válido no perfil. Recebe os instantes explícitos anterior e posterior ao ajuste físico, serializa os campos DH com segundos fixos em `00` e offset, conforme o leiaute oficial; preserva a diferença real em segundos apenas como metadado auxiliar, registra o instante de gravação e o responsável, e chama a API interna de eventos para alocar NSR compartilhado e gravar tipo 4 em `rep_events` e `rep_ledger` na mesma transação. Instantes ausentes, infinitos ou iguais são rejeitados. A função não altera o relógio do servidor nem comprova sincronismo HLB; ainda é necessário um controlador confiável integrado ao Observatório Nacional, com evidência de leitura imediatamente antes/depois do ajuste.

### Identificação do empregador (migration 013)

A migration 013 adiciona o CPF do responsável ao perfil administrativo, sem expor essa coluna por grants de leitura do cliente. O administrador informa seu CPF por `admin_set_responsible_cpf`; a alteração dos dados do estabelecimento é feita por `admin_save_establishment`. Um trigger valida a sessão administrativa, o CPF do responsável e os campos do empregador, e gera o AFD tipo 2 com NSR na mesma transação. Se faltar CPF ou algum campo obrigatório, a alteração é revertida. A aba administrativa Empregador foi integrada ao painel e usa essas RPCs. Os dados reais da empresa ainda não foram preenchidos no staging.

### Eventos cadastrais de empregados (migration 012)

Um trigger `AFTER INSERT OR UPDATE` na tabela `employees` gera o registro AFD tipo 5 na mesma transação da operação cadastral. São registrados inclusão (`I`), alteração (`A`) e desativação (`E`), com CPF, nome, admissão, jornada, situação, e-mail e telefone, além do identificador do empregado e responsável autenticado. Atualizações técnicas de PIN, tentativas inválidas e bloqueios não geram eventos cadastrais, pois não alteram os campos de identificação acompanhados pelo trigger. Se o estabelecimento ou a alocação de NSR estiverem indisponíveis, a operação cadastral falha integralmente.

### Segurança do fluxo remoto (migration 011)

O frontend remoto não chama mais diretamente as RPCs legadas `list_active_employees`, `verify_employee_pin`, `list_employee_punches` ou `register_punch`. A equipe e o histórico legado passam pelo backend confiável; `list_employee_punches` permanece executável apenas por `service_role`. Sem `VITE_REP_API_URL`, a marcação remota falha de forma fechada em vez de gravar em `punches`. Isso reduz a superfície exposta, mas não substitui rate limiting no backend nem a validação de sessões Auth e RLS.

## 3.5. Módulo de serialização AFD v004 (em desenvolvimento)

O módulo `server/afd-v004.js` implementa a montagem dos registros tipo 1 (cabeçalho), 2, 4, 5, 6 e 7, trailer tipo 9 e marcador de assinatura destacado. Aplica ISO-8859-1, CRLF, campos de largura fixa, NSR crescente, CRC-16/KERMIT nos tipos 1 a 5 e conferência SHA-256 encadeada nos registros tipo 7. O teste de referência do CRC `123456789 = 2189` está automatizado.

A geração é deliberadamente bloqueada se faltar o número de registro INPI, identificação do empregador/desenvolvedor, dados obrigatórios ou se a cadeia tipo 7 não corresponder ao algoritmo candidato já gravado. A rota autenticada de preparação do AFD existe, mas permanece bloqueada em 503 e não entrega o arquivo. O serviço Java CAdES está implementado, porém ainda não está integrado à liberação, não foi provisionado com artefatos/certificado reais e não passou por verificação independente com cadeia de produção. O hash tipo 7 ainda requer validação independente, portanto não deve ser tratado como homologado.

## 4. Cuidados de implementação

1. Não converter o hash JSON atual em hash AFD por aproximação. A serialização dos campos que alimentam o SHA-256 precisa ser implementada literalmente conforme o leiaute e coberta por testes independentes.
2. Não reutilizar NSR de time_marks isoladamente depois que os registros de eventos forem introduzidos. O NSR é uma sequência única por estabelecimento e deve cobrir as operações normativas.
3. Não permitir que edição de cadastro de funcionário, alteração de empregador, manutenção do relógio ou eventos de disponibilidade alterem ou apaguem registros anteriores.
4. O AFD deve ser gerado pelo módulo REP-P a partir da ARP; o AEJ deve ser gerado pelo PTRP a partir do AFD e dos dados de tratamento. Não misturar as responsabilidades.
5. As marcações originais devem permanecer intactas. O tratamento pode acrescentar informações ou indicar marcações indevidas, com motivo e trilha de auditoria.
6. Não ativar a integração para uso real antes de CPF/documentos, registro INPI, HLB, assinaturas, comprovante, AFD, AEJ, backup/restore e testes de aceitação estarem concluídos.

## 5. Próxima sequência de trabalho

1. Migration 008 cria a primeira versão do livro imutável rep_ledger, metadados iniciais do empregador e a API de inclusão de eventos AFD com NSR compartilhado.
2. Completar os metadados do desenvolvedor e do coletor, além de integrar alterações de empregados como registros AFD tipo 5 e preservar snapshots de identificação e horário.
3. Validar a serialização candidata do hash tipo 7 com segunda implementação independente; depois criar o verificador completo de cadeia.
4. Integrar o módulo AFD v004 já iniciado a uma consulta autenticada e limitada ao ledger, depois de validar o hash tipo 7 com implementação independente.
5. Implementar PTRP, AEJ 002 e Espelho de Ponto.
6. Provisionar e ensaiar o assinador Java CAdES com raízes v5/v12, LPA/PA atuais, certificado real e OCSP/LCR; integrar e validar independentemente antes de liberar AFD + .p7s. Implementar separadamente o comprovante PDF PAdES.
7. Configurar sincronismo HLB, monitoramento, redundância, backup e recuperação.
8. Executar homologação interna com dados fictícios e revisão jurídica/documental antes do uso real.


## 7. Atualização de engenharia e auditoria — 28/11/2026

Esta seção substitui qualquer interpretação de que os itens abaixo ainda estejam apenas planejados. O status é da branch `feat/rep-p-arp`; não significa que as migrations tenham sido aplicadas ao ambiente Supabase de staging nem que o sistema esteja liberado para uso legal.

### Implementações concluídas na branch

- Migrations 018–027 adicionadas e executadas no PostgreSQL efêmero da CI:
  - 018: evento AFD tipo 5 para exclusão cadastral;
  - 019–022: restrições de execução de funções internas e escrita direta no ledger/eventos;
  - 023–024: RPC administrativa de cadastro com CPF e bloqueio de alteração de CPF depois da primeira marcação;
  - 025: justificativas auditadas com cancelamento lógico;
  - 026: correções de marcações legadas com motivo, bloqueio transacional e trilha de auditoria;
  - 027: otimização de policies RLS e índices para chaves estrangeiras.
- Autenticação administrativa AFD validada no serviço Supabase Auth por `auth.getUser(accessToken)`; o backend consulta `profiles.role` e rejeita usuários anônimos e não administradores.
- Testes automatizados da autenticação cobrem token rejeitado, usuário anônimo, perfil ausente, perfil sem papel admin, falha de consulta e configuração ausente. Esses testes usam dependências simuladas e não substituem sessão real no staging.
- README corrigido: novos usuários recebem papel `employee`; a promoção do primeiro administrador é manual e vinculada ao UUID confirmado, nunca automática.
- Auditoria somente leitura do staging documentada em `docs/rep-p-staging-security-audit-2026-11-28.md`.
- O workflow de CI executa build/sintaxe/testes HTTP/AFD/CAdES, aplica migrations 001–027 em PostgreSQL efêmero e executa testes do assinador Java com OpenSSL. A execução `46199998883` concluiu com sucesso em todos os três jobs: build-and-syntax, postgres-migrations e signer-java.

### Situação do Supabase staging — não confundir com CI

- O histórico real do projeto staging `khorljctuizdvaahywaf` ainda termina na migration 017.
- Migrations 018–027 **não foram aplicadas** ao staging. O fato de a CI ter aplicado todas em um PostgreSQL efêmero não atualiza o projeto Supabase.
- A auditoria de 28/11/2026 foi somente leitura. Nenhuma configuração, tabela, dado ou migration do staging foi alterada.
- Na fotografia auditada, as roles públicas não tinham DML efetivo nas tabelas críticas consultadas. A role `service_role` ainda possuía privilégios DML em `rep_ledger` no schema atualmente implantado; a migration 021 da branch revoga esse acesso direto e deve ser implantada e revalidada.
- O Advisor sinalizou seis funções administrativas `SECURITY DEFINER) executáveis por `authenticated`; a autorização interna verifica administrador, mas a superfície deve continuar sob revisão. A proteção contra senhas vazadas estava desativada e precisa ser habilitada no painel Auth antes do uso real.
- Oito índices de FKs ausentes e seis policies com initplan foram tratados pela migration 027; a validação no banco real depende de implantação e nova execução dos advisors.
- Quatro índices sem uso observado não foram removidos: o volume de tráfego do staging não permite concluir que sejam redundantes.

### Próximas ações bloqueadas por autorização ou dependências externas

1. **Implantação das migrations 018–027 no staging:** requer backup verificado, autorização expressa para escrita no projeto e janela de manutenção. Não executar em produção. Após implantação, conferir histórico, grants, RLS, advisors e integridade do ledger.
2. **Configuração Auth:** habilitar proteção contra senhas vazadas no painel Supabase Auth e registrar evidência da configuração.
3. **Ensaio Auth real:** testar contas reais de administrador e colaborador em ambiente controlado, sem compartilhar tokens ou senhas em conversas ou logs.
4. **Rate limiting distribuído:** instalar e validar limitação por IP e por identidade no gateway/reverse proxy, com política de bloqueio e observabilidade. O bloqueio de PIN no banco não substitui esta camada.
5. **PTRP/AEJ 002 e Espelho:** continuam sem implementação funcional integrada. O leiaute oficial do AEJ foi atualizado pelo MTE em 31/07/2026; a implementação deve seguir os tipos 01–08, trailer 99, ISO-8859-1, delimitador pipe, CRLF e assinatura CAdES destacada. A duração de jornada do tipo 04 é diária em minutos.
6. **Comprovante PAdES:** gerar comprovante individual assinado e disponibilizar acesso automático após cada marcação e extração de, no mínimo, 48 horas.
7. **Assinatura real:** provisionar LPA/PA e raízes ICP-Brasil atuais por canal confiável, certificado ICP-Brasil real do desenvolvedor, validar OCSP/LCR e executar verificação independente. O serviço Java tem testes sintéticos, não ensaio com certificado real.
8. **AFD:** o endpoint continua bloqueado em 503. A cadeia SHA-256 tipo 7 permanece candidata até validação independente; nenhum AFD sem assinatura real deve ser entregue.
9. **Operação:** sincronismo HLB documentado com desvio máximo de 30 segundos, monitor externo para quedas abruptas, backup/restore testado, redundância e evidências operacionais.
10. **Documentos e registro:** preencher dados legais reais do empregador e desenvolvedor, obter registro do programa no INPI e emitir Atestado Técnico e Termo de Responsabilidade somente depois de a implementação estar efetivamente conforme.

### Critério de encerramento

O projeto não pode ser declarado pronto para uso legal REP-P enquanto qualquer requisito normativo acima estiver pendente. CI verde comprova apenas os testes automatizados executados; não comprova conformidade jurídica, implantação no Supabase real, HLB, assinatura ICP-Brasil real, registro INPI ou aceitação por auditoria independente.


## 8. Fontes oficiais

- MTE — Registro Eletrônico de Ponto: https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/rep
- MTE — Perguntas e Respostas da Portaria nº 671/2021: https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/Perguntas%20e%20Respostas%20REP
- MTE — Leiaute AEJ 002, atualizado em 31/07/2026: https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/leiaute-do-arquivo-eletronico-de-jornada-aej.pdf
- Observatório Nacional — sincronismo público à HLB: https://www.gov.br/observatorio/pt-br/assuntos/areas-de-atuacao/tempo-e-frequencia/acerte-seu-computador-via-internet
- Observatório Nacional — sincronismo certificado à Hora Legal Brasileira: https://www.gov.br/pt-br/servicos/sincronismo-certificado-a-hora-legal-brasileira-on

## 9. Atualização de execução — 29/11/2026

Esta seção prevalece sobre os trechos históricos anteriores quando houver divergência de status.

### CI e branch

- O run `46212601409`, commit `d1f283db72741212074a77720867301435972f91`, concluiu com sucesso nos três jobs: build/sintaxe/testes HTTP, migrations PostgreSQL e assinador Java/Docker.
- Foram adicionados testes para rejeitar parâmetros duplicados ou inesperados na query da exportação AFD, antes de autenticar ou consultar o ledger. O novo commit dessa correção precisa concluir CI próprio antes de ser considerado validado.
- PR #1 permanece Draft, aberto e não mesclado. Nenhum deploy foi realizado.

### Supabase staging

- O projeto `khorljctuizdvaahywaf` foi confirmado pelo usuário como staging, apesar do rótulo `production` exibido pelo CLI.
- Migration 029 (`20261129014436_backend_readonly_select_grants.sql`) aplicada e verificada. `service_role` recebeu SELECT, mas não DML, em `employees`, `establishments` e `profiles`. `anon` e `authenticated` não receberam acesso direto a essas tabelas.
- Migrations 018–029 estão no histórico remoto e não devem ser reaplicadas.
- O histórico remoto mantém um bootstrap inicial sem arquivo local; sua equivalência com `supabase/schema.sql` ainda não está provada.
- Backup exportado anteriormente ainda não passou por teste de restauração. Portanto, não há evidência de recuperação validada.

### Segurança e autenticação

- A revisão read-only de `SECURITY DEFINER` verificou que as RPCs administrativas expostas a `authenticated` exigem sessão autenticada e/ou `is_admin()` antes de mutações; `anon` não tem EXECUTE nas funções revisadas. A revisão de catálogos não substitui ensaio com sessões Auth reais.
- O teste ponta a ponta com contas reais de administrador e colaborador ainda depende de credenciais/contas de teste do operador. Nenhuma senha ou token foi solicitado ou armazenado.
- Rate limiting distribuído por IP/identidade em gateway/reverse proxy continua pendente. O bloqueio de PIN no banco é uma camada separada e não substitui essa proteção.
- A proteção contra senhas vazadas do Supabase Auth continua dependendo de configuração explícita no painel e não foi alterada automaticamente.

### Limites externos que impedem a declaração de conclusão REP-P

- O serviço Java CAdES passou nos testes sintéticos e verificação CMS com OpenSSL, mas não recebeu LPA/PA/trust anchors provisionados de forma independente nem certificado ICP-Brasil real do desenvolvedor. Não há ensaio OCSP/LCR real, HSM/PKCS#11 operacional ou verificação de cadeia de produção.
- A rota AFD continua em 503 e não entrega arquivo não assinado. O hash tipo 7 permanece candidato até revisão independente.
- AEJ/PTRP e Espelho ainda não estão implementados funcionalmente integrados. O comprovante PAdES individual e a extração automática de comprovantes por 48 horas ainda não existem.
- A aba administrativa **Empregador** foi implementada para cadastrar o CPF do responsável e os dados legais por RPCs protegidas; dados reais ainda dependem do titular e não foram inventados nem inseridos.
- Sincronismo HLB com evidência de desvio máximo de 30 segundos, monitoramento externo de quedas abruptas, redundância e backup/restore testado permanecem pendentes.
- Registro INPI, dados reais do desenvolvedor/empregador e documentos de responsabilidade dependem dos titulares e não podem ser fabricados pelo desenvolvimento.

**Conclusão:** o estado é de engenharia avançada em branch e staging, não de REP-P pronto. Não liberar uso legal, não remover o bloqueio AFD, não mesclar o PR nem publicar em produção até fechar os requisitos acima e obter validação independente.


### Ajuste adicional de grants e API administrativa — 29/11/2026

- A revisão pós-migration 029 revelou que a interface administrativa ainda tentava ler `profiles`, `employees`, `punches` e `time_marks` diretamente pelo navegador, embora os grants de `profiles`/`employees` tivessem sido restringidos e as tabelas de marcação não tivessem SELECT para os papéis de API. Isso faria autenticação/relatórios falharem no ambiente com os grants restritos.
- Criadas rotas backend-only `/api/rep-p/admin/session`, `/employees`, `/punches`, `/justifications` e `/establishment`. Cada rota exige Bearer token validado pelo Supabase Auth e perfil admin consultado no backend; o navegador não escolhe o estabelecimento.
- A autenticação do painel e as leituras de equipe, marcações e justificativas foram alteradas para usar essas rotas, em vez de consultar tabelas sensíveis diretamente com a chave pública.
- Migration 030 (`20261129015036_backend_admin_read_grants.sql`) concede SELECT somente a `service_role` em `punches`, `time_marks` e `justifications` e revoga DML direto de `service_role` nessas tabelas. A verificação de catálogo no staging confirmou SELECT sem INSERT/UPDATE/DELETE para o backend.
- A role `authenticated` continua sem SELECT em `punches` e `time_marks`; a leitura autenticada de `justifications` existente foi mantida com RLS. `anon` não tem SELECT nessas três tabelas.
- Foram acrescentados testes isolados para exigir autenticação administrativa e rejeitar parâmetros de relatório duplicados/desconhecidos. A validação integral do commit mais recente ainda depende da conclusão do GitHub Actions.
- Não foi criada conta Auth real nem consultados dados pessoais reais; o ensaio ponta a ponta continua pendente.


### Painel administrativo e leitura protegida — atualização final desta rodada

- O login administrativo passou a validar a sessão pelo endpoint backend `/api/rep-p/admin/session`, que usa `auth.getUser(accessToken)` e consulta `profiles.role` com a chave privada; o navegador não consulta mais `profiles` diretamente.
- A listagem de colaboradores, relatórios de marcações, justificativas e dados do estabelecimento passaram a usar endpoints backend com autenticação administrativa. As consultas paginam os resultados e limitam períodos a 32 dias.
- A aba **Empregador** foi adicionada ao painel para informar o CPF do responsável e os campos de identificação do empregador/local de prestação. O banco continua validando os campos e registrando o evento AFD tipo 2 transacionalmente.
- O backend exige `SUPABASE_ANON_KEY` para validar access tokens no Auth, além das credenciais privadas já documentadas. `SUPABASE_SERVICE_ROLE_KEY` permanece somente no servidor.
- Os testes HTTP isolados e o build frontend passaram no run `46213204430` para o commit `3ee7055f3c1fb2620fcf13c30a1b511a9b71954e`; os jobs de migrations PostgreSQL também passaram. A CI completa do commit documental `9256d8ab83cd9b60aabf728605adaef8405c2b1a` também concluiu com sucesso nos três jobs: [run 46213352156](https://github.com/ArthurG12/ponto-loja-do-cabelereiro/actions/runs/46213352156).


## 10. Fechamento da rodada de engenharia — 29/11/2026

- Commit de referência: `9256d8ab83cd9b60aabf728605adaef8405c2b1a`.
- GitHub Actions: três jobs aprovados (`build-and-syntax`, `postgres-migrations`, `signer-java`), incluindo 21 testes Java CAdES, verificação OpenSSL, JAR sombreado e build Docker não-root. [Run 46213352156](https://github.com/ArthurG12/ponto-loja-do-cabelereiro/actions/runs/46213352156).
- Migration 030 aplicada e grants read-only confirmados no Supabase staging.
- Painel administrativo usa autenticação e leituras backend-only; a aba Empregador está disponível para preenchimento dos dados verdadeiros pelo titular.
- PR #1 permanece aberto, Draft e não mesclado. Nenhum deploy foi realizado.
- O status continua **não pronto para uso legal REP-P** enquanto não forem concluídos os requisitos externos e normativos listados nesta análise.


### AEJ 002 — serializador e limite de integração (29/11/2026)

Foi adicionado `server/aej-v002.js`, com serialização estrita do leiaute oficial publicado pelo MTE em 31/07/2026, registros 01–08 e 99, campos separados por pipe, ISO-8859-1, CRLF, marcador de assinatura de 100 caracteres, validação de datas DH com segundos fixos em 00, referências de REP/vínculo/horário, fontes e motivos obrigatórios, e validação explícita de movimentos de banco de horas. Os testes cobrem formato, referências, motivos e rejeição de injeção por delimitadores.

**O serializador não é uma exportação AEJ pronta.** A integração foi deliberadamente limitada porque o banco ainda não mantém histórico versionado das jornadas contratuais, tratamento PTRP formal das marcações, matrícula eSocial, nem eventos completos de ausência/DSR/banco de horas. Usar apenas o `schedule_code` atual para meses anteriores ou inferir ausências produziria registros inexatos. O módulo aceita dados normalizados e rejeita informações ausentes; não assina nem libera arquivos.

Fonte oficial: [Leiaute AEJ 002 do MTE, atualizado em 31/07/2026](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/fiscalizacao-do-trabalho/leiaute-do-arquivo-eletronico-de-jornada-aej.pdf).

### Comprovantes PAdES

Nenhum comprovante assinado foi implementado nesta rodada. O CAdES destacado de AFD/AEJ e a assinatura PAdES de comprovantes têm envelopes e fluxos de verificação diferentes. Não reutilizar a resposta CAdES como assinatura PAdES. A implementação depende de perfil PAdES compatível com ICP-Brasil, certificado real provisionado e validação independente.


### CNPJ alfanumérico — compatibilidade normativa (29/11/2026)

A Receita Federal passou a emitir CNPJs alfanuméricos em julho de 2026. O cadastro do empregador e os serializadores AFD 004/AEJ 002 foram atualizados para aceitar as 12 primeiras posições alfanuméricas e os dois dígitos verificadores numéricos, preservando os CNPJs numéricos existentes. A validação módulo 11 segue o manual oficial da Receita Federal (valores ASCII menos 48 e pesos cíclicos de 2 a 9). O painel normaliza CNPJ para maiúsculas e preserva letras; a RPC do banco valida o DV e registra a identificação normalizada no evento AFD tipo 2.

- Migration 031: `20261129020804_alphanumeric_cnpj_support.sql` (versão remota efetiva `20261129020804`, aplicada e verificada no staging).
- Testes JS: vetor oficial `12ABC34501DE35`, CNPJ numérico legado e dígitos inválidos.
- Teste PostgreSQL: helper valida os formatos numérico/alfanumérico e rejeita DV incorreto.
- Testes AFD/AEJ: cobertura de CNPJ alfanumérico no cabeçalho e evento de empregador.
- Referências: [Receita Federal — CNPJ Alfanumérico](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-alfanumerico), [Manual oficial do cálculo do DV](https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/documentos-tecnicos/cnpj/manual-dv-cnpj.pdf/%40%40download/file), [Ministério da Fazenda — primeiro CNPJ alfanumérico](https://www.gov.br/fazenda/pt-br/assuntos/noticias/2026/julho/receita-federal-gera-o-primeiro-cnpj-em-formato-alfanumerico).

A migration 031 foi aplicada no Supabase staging e verificada com os vetores oficiais e privilégios read-only; não aplicar em produção.
