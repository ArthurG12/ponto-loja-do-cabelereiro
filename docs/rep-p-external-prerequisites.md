# REP-P — dependências externas e checklist de conclusão

Este documento separa o que pode ser desenvolvido no repositório do que depende de identidade real, serviços externos, operação ou validação especializada. Não preencher campos com dados fictícios para fazer a exportação passar.

## Situação externa informada pelo titular — 29/11/2026

- Titular e responsável técnico: pessoa física (confirmado pelo titular).
- Registro do Ponto Fácil no INPI: ainda não solicitado.
- Certificado ICP-Brasil do desenvolvedor: ainda não obtido.
- Consequência: o cadastro/assinatura do pedido no e-Software e a assinatura CAdES real permanecem bloqueados. Não preencher o registro INPI com protocolo fictício nem provisionar chave privada de teste como se fosse certificado válido.

## Ordem prática para o registro no INPI

1. Obter um certificado digital qualificado **e-CPF ICP-Brasil**, emitido por Autoridade Certificadora credenciada. O serviço oficial do INPI informa que Gov.br e outras assinaturas avançadas não são aceitas no e-Software.
2. Conferir a compatibilidade do certificado com o sistema e-Software na lista publicada pelo INPI e manter a chave privada sob controle exclusivo do titular.
3. Criar/validar o cadastro no e-INPI.
4. Preparar a documentação técnica do programa e gerar o resumo hash do material que será identificado no pedido. A guarda e integridade da documentação técnica ficam sob responsabilidade do titular; manter cópia íntegra e versionada do material correspondente ao hash.
5. Emitir a GRU do serviço 730, pagar e guardar o número. A página oficial consultada em 29/11/2026 exibia R$ 210,00; confirmar o valor na tabela/GRU no momento do pagamento, pois pode mudar.
6. Gerar a Declaração de Veracidade (DV) vinculada à GRU, assiná-la com certificado digital qualificado ICP-Brasil e protocolar no e-Software.
7. Acompanhar o pedido e a RPI; guardar protocolo, decisão e certificado eletrônico emitido.

**Importante:** o certificado ICP-Brasil é pré-requisito do próprio pedido INPI, além de ser necessário para os ensaios de assinatura do REP-P. Não envie PFX/P12, senha, PIN ou chave privada pelo chat, issue ou repositório. O certificado deverá ser instalado/configurado diretamente no ambiente privado de assinatura, com fingerprint conferido por canal independente.

Referências oficiais:
- [Solicitar registro de programa de computador — Gov.br/INPI](https://www.gov.br/pt-br/servicos/solicitar-o-registro-de-programa-de-computador)
- [Guia básico de registro de programa de computador — INPI](https://www.gov.br/inpi/pt-br/servicos/programas-de-computador/guia-basico)
- [Perguntas frequentes sobre certificação digital — ITI](https://www.gov.br/iti/pt-br/acesso-a-informacao/perguntas-frequentes/certificacao-digital)
- [Validador oficial de assinaturas — ITI](https://validar.iti.gov.br/)

## Identidade legal e registros

- [ ] Nome/razão social exato do empregador.
- [ ] Tipo e número real do CNPJ ou CPF do empregador, validado pelo titular.
- [ ] CAEPF ou CNO, quando aplicável, identificando qual dos dois é o campo correto.
- [ ] Local real de prestação dos serviços.
- [ ] CPF válido do responsável administrativo, informado diretamente no painel autenticado — nunca em issue, commit, log ou conversa.
- [ ] Nome civil do desenvolvedor pessoa física, CPF e e-mail de contato.
- [ ] Número de registro do programa no INPI. O campo não pode ser preenchido com número de protocolo fictício nem com o identificador do GitHub.
- [ ] Nome e versão finais do PTRP e do REP-P coerentes com os arquivos e o registro INPI.

## Certificado e assinatura digital

- [ ] Certificado ICP-Brasil válido e adequado ao desenvolvedor pessoa física, com uso de assinatura digital.
- [ ] Arquivo PKCS#12/PFX e senha armazenados em secret manager/HSM ou volume privado; nunca no GitHub, frontend, issue ou chat.
- [ ] Fingerprint SHA-256 confirmado por canal independente e fixado na configuração privada.
- [ ] Cadeias ICP-Brasil v5/v12 oficiais, LPA CAdES vigente, assinatura da LPA e PA DER/sidecar atuais, com hashes verificados.
- [ ] OCSP/LCR acessíveis para certificados finais e de ACs.
- [ ] Serviço Java CAdES executado em rede privada com HTTPS, autenticação forte e armazenamento de chaves fora da imagem.
- [ ] Verificação independente da assinatura gerada por ferramenta distinta (por exemplo, OpenSSL/validador ICP-Brasil) e relatório de ensaio arquivado.
- [ ] Perfil PAdES separado para comprovantes individuais; CAdES destacado de AFD/AEJ não é substituto de PAdES.

## Dados de jornada e PTRP

- [x] Histórico versionado de alterações do código de jornada por colaborador: migration 032 registra criação e toda mudança futura de A/B, com instante efetivo, instante de gravação e ator quando autenticado; migration 033 fornece consulta backend-only do último horário anterior ao período e alterações dentro dele; migrations 036 garante que o arquivo histórico permaneça mesmo após remoção cadastral do empregado. A migration não inventa histórico anterior à sua instalação; os horários e pares diários ainda precisam ser integrados ao AEJ.
- [x] Campo opcional de matrícula eSocial (1–30 caracteres) no cadastro do vínculo, com auditoria e RPC restrita a authenticated/admin (migrations 034–035); o exportador emite tipo 06 somente quando há múltiplos vínculos para o mesmo CPF e bloqueia a ausência de matrícula nesse caso.
- [x] Adaptador AEJ para converter o histórico A/B em horários tipo 04 por dia útil/sábado e vincular a primeira entrada ao horário vigente no início do dia, sem inventar jornada dominical.
- [x] Ponte de geração `buildAejV002WithSchedules`: combina o histórico versionado com o serializador AEJ estrito e falha fechado para histórico ausente, jornada dominical indefinida e códigos duplicados; testes de integração puros no CI.
- [x] Criar rota administrativa backend-only de preparação AEJ, consultando empregados, histórico versionado, marcações, matrícula eSocial e estabelecimento no Supabase; identificador numérico de vínculo gerado por banco (migration 037).
- [ ] Concluir classificação de justificativas/ausências/banco de horas e marcações legadas; completar regras configuráveis, jornadas noturnas/feriados e validar ponta a ponta com arquivos de referência. A rota permanece bloqueada para entrega até assinatura real.
- [ ] Trilha formal de tratamento de marcações: manter, desconsiderar, incluir manualmente, motivo, autor, data/hora e relação com o original.
- [ ] Classificação de fonte da marcação conforme AEJ 002 (O/I/P/X/T), sem reclassificar registros antigos automaticamente.
- [ ] Eventos documentados de DSR, faltas não justificadas, banco de horas e folgas compensatórias, com minutos/direção do movimento quando aplicável.
- [ ] Implementação integrada de geração AEJ 002 e Espelho de Ponto, alimentada pelos dados acima e validada com arquivos de referência do MTE.
- [ ] Testes de períodos com jornada atravessando meia-noite, mudança de horário, marcações incompletas, abonos e ajustes.

## HLB e infraestrutura

- [ ] Infraestrutura do processo REP-P sincronizada continuamente com a Hora Legal Brasileira; NTP do Observatório Nacional: 200.20.186.75:123/UDP e 200.20.186.94:123/UDP.
- [ ] Evidência operacional do sincronismo e medição do desvio do relógio do banco que grava clock_timestamp(); não presumir que o relógio do Node prova o relógio do PostgreSQL gerenciado. Referências oficiais: [Observatório Nacional — sincronismo público HLB](https://www.gov.br/observatorio/pt-br/assuntos/areas-de-atuacao/tempo-e-frequencia/acerte-seu-computador-via-internet) e [NTP.br — estrutura e redundância](https://www.ntp.br/conteudo/estrutura/).
- [ ] Monitor externo independente para quedas abruptas e recuperação; evento AFD tipo 6 de indisponibilidade/retorno deve refletir fatos reais.
- [ ] Limitação distribuída de tentativas por IP e identidade no gateway confiável, com IP do cliente obtido somente de proxy explicitamente confiável.
- [ ] Backups automáticos, retenção, cópia externa e ensaio de restauração em ambiente isolado.
- [ ] Alta disponibilidade/redundância e plano de recuperação compatíveis com a ARP.
- [ ] Logs e alertas sem PIN, CPF completo, tokens, chaves, PFX ou conteúdo pessoal desnecessário.

## Validação funcional e documental

- [ ] Teste ponta a ponta com contas Auth reais separadas de administrador e colaborador no staging, sem compartilhar senhas/tokens.
- [ ] Teste de marcação online, idempotência, sequência NSR, bloqueio por PIN, acesso cruzado, justificativas e auditoria.
- [x] Prévia estruturada administrativa do Espelho por empregado/dia, com jornada versionada, marcações, justificativas, minutos, saldo e lacunas; rota protegida e sem inventar marcações. Somente categorias explícitas `atestado` e `folga` que cobrem o dia inteiro e não coexistem com marcações podem ser tratadas como abono interno; categoria genérica `outro`, justificativas parciais ou coexistentes com marcações exigem revisão e não geram saldo automático.
- [ ] Emissão PDF final do Espelho e assinatura PAdES ICP-Brasil; teste do comprovante após cada marcação, acesso automático e extração pelo trabalhador por pelo menos 48 horas.
- [ ] Testes AFD v004 e AEJ 002 com validador independente, assinatura destacada e contagens/registros conferidos.
- [ ] Registro INPI do programa concluído.
- [ ] Revisão jurídica/trabalhista dos fluxos e dos documentos.
- [ ] Atestado Técnico e Termo de Responsabilidade preenchidos e assinados somente após os ensaios e a confirmação de conformidade.
- [ ] Plano de implantação, treinamento do empregador e procedimento de suporte.

## O que já está implementado no repositório

- Backend REP-P isolado, marcações originais imutáveis, NSR por estabelecimento, ledger AFD e trilha de eventos.
- Serializador AFD v004 candidato, bloqueado antes de entrega.
- Assinador Java CAdES com testes sintéticos e verificação OpenSSL no CI, sem certificado ICP-Brasil real provisionado.
- Serializador estrito AEJ 002, adaptador de jornadas versionadas, ponte e rota backend-only de preparação alimentada por dados reais; a rota não entrega arquivos sem assinatura, e bloqueia fontes legadas/justificativas não classificadas. Prévia estruturada do Espelho disponível em rota administrativa, ainda sem PDF/PAdES. Ainda faltam integração completa PTRP e relatórios assinados.
- Rotas administrativas backend-only e painel para cadastrar dados reais do empregador.
- Migrations 001–037 aplicadas no projeto Supabase staging confirmado pelo titular.

## Bloqueios de liberação

- AFD/AEJ não podem ser entregues sem assinatura real e verificação independente.
- A aplicação não pode ser declarada REP-P conforme enquanto os requisitos acima estiverem sem evidência.
- O projeto Supabase conectado é staging; não fazer deploy, merge ou migração para produção sem autorização específica.
- O PR #1 deve permanecer Draft e aberto até a revisão e autorização expressa de merge.


### Apuração interna e justificativas — proteção contra classificação automática

- [x] Corrigida a seleção de justificativas: a apuração mensal conserva todas as justificativas que intersectam cada dia, em vez de escolher silenciosamente a primeira.
- [x] Corrigido o intervalo temporal local: o fim é exclusivo; justificativa encerrada à meia-noite não alcança o dia seguinte.
- [x] Somente justificativa que cobre integralmente o dia local, sem marcações naquele dia, abona a jornada prevista automaticamente.
- [x] Justificativa parcial, sobreposta ou coexistente com marcações exige revisão humana; saldo não é calculado automaticamente.
- [x] Painel e CSV identificam os dias que exigem revisão; testes automatizados em `src/time.test.js`.
- [ ] Classificar formalmente ausências, compensações, DSR, feriados, banco de horas e demais ocorrências segundo a jornada real e documentação trabalhista da empresa antes de liberar AEJ ou apuração para folha.
