# Ponto Fácil — Loja do Cabeleireiro

Aplicação inicial para tablet, com interface responsiva e base para conexão ao Supabase. A logomarca fornecida foi copiada sem alteração para `public/logo-loja.png`.

## Estado atual

O tablet já registra ponto de verdade. Sem Supabase, os dados ficam no SQLite deste computador, em `data/ponto.sqlite`. Limpar o navegador não apaga as batidas. Há cinco colaboradoras de teste para a tela inicial.

Implementado:
- Cartões da equipe, senha numérica e confirmação da marcação.
- Sequência de segunda a sexta: entrada, almoço, retorno e saída. Sábado: entrada e saída.
- Painel com quem está atrasada, em expediente, no almoço ou além do horário de saída.
- Cadastro, troca de senha, ativar e desativar colaboradora.
- Apuração da jornada A/B: previsto, trabalhado, saldo, hora extra e atraso.
- Abono de atestado ou folga, correção de horário e inclusão de marcação esquecida.
- CSV de batidas e de apuração, no formato que o Excel abre.
- Banco SQLite local e cópia de segurança em JSON.
- Trava depois de 5 senhas erradas.
- Esquema Supabase com PIN só no servidor, para quando o ponto precisar sair deste aparelho.

Ainda fora deste pacote:
- Publicar num endereço da internet e configurar o domínio.
- Exportação nativa `.xlsx` (o CSV já abre no Excel).
- Arquivo do atestado dentro do sistema: a observação fica no ponto e o documento continua guardado na loja.
- Conclusão da adequação REP-P: o trabalho técnico está na branch `feat/rep-p-arp`, mas ainda há requisitos normativos, assinatura ICP-Brasil e validações externas pendentes. O modo SQLite local é somente controle interno.

## Pré-requisitos

- Node.js LTS instalado.
- Projeto Supabase.
- Terminal/linha de comando.

## Rodar localmente

1. Abra um terminal na pasta `ponto-facil-loja`.
2. Execute `npm install`.
3. Execute `npm run dev` e abra o endereço local. Esse comando sobe a página e o banco.
4. No tablet, entre em **Acesso do administrador**, crie a senha e cadastre a equipe.
5. O arquivo do banco é `data/ponto.sqlite`. Em Ajustes dá para baixar uma cópia JSON.

O Supabase é opcional e serve para o mesmo ponto em mais de um aparelho. Copie `.env.example` para `.env`, preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, execute `supabase/schema.sql` no SQL Editor e crie a conta em Authentication. Novas contas recebem `role = 'employee'`; a promoção do administrador inicial deve ser manual, por operador confiável, atribuindo `role = 'admin'` ao UUID confirmado da conta. Nunca habilite promoção automática do primeiro usuário. Não coloque a chave `service_role` no navegador nem em variável `VITE_*`.

## Configuração do banco

O SQL é a base do modo online. Todo usuário criado em Authentication recebe inicialmente `role = 'employee'`; cadastro público nunca concede privilégios administrativos. Para promover o administrador inicial, crie e confirme a conta em Authentication e, por um operador confiável no SQL Editor, atribua `role = 'admin'` somente ao UUID verificado dessa conta. Não habilite autoinscrição pública para administradores nem use metadados editáveis do usuário como autorização. As colaboradoras e as senhas são cadastradas pelo painel: o PIN só existe como hash no banco.

O login administrativo usa Supabase Auth. O fluxo de colaboradora utiliza RPC para validar o PIN e registrar a marcação com horário do servidor. Antes de abrir o sistema à equipe, teste as políticas RLS, a limitação de tentativas, a sequência de marcações e os acessos cruzados.

## Publicar online

O site público é o GitHub Pages: https://arthurg12.github.io/ponto-loja-do-cabelereiro/

Cada push na branch `main` gera o build e publica. O endereço do Supabase e a chave pública ficam em `.env.production`, porque essa chave é feita para ir no navegador. A chave `service_role` não entra no repositório.

## Estado da adequação REP-P

Checklist detalhado de dependências externas, certificado, identidade legal, jornada, HLB e validação: [docs/rep-p-external-prerequisites.md](docs/rep-p-external-prerequisites.md).


A branch `feat/rep-p-arp` é trabalho de adequação em andamento e **não está liberada para uso como REP-P**. A API AFD e a nova rota AEJ permanecem bloqueadas até assinatura CAdES ICP-Brasil real e verificação independente. A preparação AEJ agora carrega dados do Supabase, histórico de jornada e matrícula eSocial, mas falha fechado diante de marcações legadas, justificativas ainda não classificadas ou metadados legais ausentes. Não usar o modo SQLite local como REP-P.

Para executar os testes AEJ: `npm run test:aej`, `npm run test:aej-schedules`, `npm run test:aej-build` e `npm run test:aej-export`. A apuração interna de jornada e justificativas tem testes próprios em `npm run test:time`. Para os demais testes: `npm run test:rep-p`, `npm run test:auth`, `npm run test:afd`, `npm run test:cnpj` e `npm run test:cades`.

## Integração REP-P em desenvolvimento

A branch `feat/rep-p-arp` contém migrations aditivas para a ARP e uma API REP-P isolada do servidor legado SQLite. O processo dedicado é iniciado com `npm run start:rep-p` e executa apenas os endpoints REP-P; ele não importa, inicializa nem semeia o banco SQLite local. O frontend remoto exige `VITE_REP_API_URL` para listar colaboradores (`GET /api/rep-p/employees`), consultar marcações (`POST /api/rep-p/today`) e registrar novas marcações (`POST /api/rep-p/register`). **Se a URL do backend não estiver configurada ou o serviço estiver indisponível, a operação remota falha de forma fechada: não há fallback para as RPCs legadas de marcação.** O modo SQLite local continua separado e não deve ser tratado como REP-P.

Configure no ambiente privado do processo backend:

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: chave privilegiada, exclusivamente no servidor.
- `SUPABASE_ANON_KEY`: chave pública do projeto usada pelo backend para validar access tokens via `auth.getUser`; não substitui nem expõe a service role.
- `REP_COLLECTOR_ID`: identificador estável do coletor/tablet.
- `REP_COLLECTOR_TYPE`: código normativo do coletor: `01` mobile, `02` navegador, `03` desktop, `04` dispositivo eletrônico ou `05` outro. Para o tablet acessado pelo navegador, use `02`.
- `REP_ESTABLISHMENT_ID`: UUID do estabelecimento ativo ao qual este processo REP-P está vinculado.
- `REP_ALLOWED_ORIGIN` ou `REP_ALLOWED_ORIGINS`: origem(ens) exata(s) do frontend. Para várias origens, separe por vírgula.

O painel administrativo usa rotas protegidas por Bearer token: `GET /api/rep-p/admin/session`, `/employees`, `/punches`, `/justifications` e `/establishment`. Cada chamada valida o token no Supabase Auth e exige `profiles.role = 'admin'` no backend antes de consultar dados com `service_role`. As leituras administrativas não dependem de SELECT direto do navegador em `profiles`, `employees`, `punches` ou `time_marks`. A migration `20261129015036_backend_admin_read_grants.sql` concede somente SELECT ao backend em `punches`, `time_marks` e `justifications`, sem DML direto da chave privilegiada.

O endpoint de equipe retorna somente identificador, nome e jornada de colaboradores ativos. As RPCs legadas de listagem, validação de PIN e gravação de marcação não ficam mais acessíveis pelo navegador; a consulta do histórico legado é feita pelo backend com `service_role`.
- `HOST=0.0.0.0` e `PORT`: endereço e porta de escuta do serviço.

O processo oferece `GET /healthz` para verificação de vida e `GET /readyz` para verificar se as variáveis obrigatórias estão configuradas. A API aceita somente JSON, limita o corpo a 16 KiB, aplica CORS por allowlist e não habilita cookies ou sessão administrativa. O processo deve ser executado como serviço Node persistente, atrás de HTTPS, com reinício automático e logs protegidos.

No build do frontend, configure `VITE_REP_API_URL` com a URL pública do backend. A chave privilegiada jamais pode ser colocada em `.env.production`, variável `VITE_*`, código do navegador ou repositório. Não compartilhe essa chave no chat.

O cadastro administrativo coleta CPF e valida os dígitos verificadores. A função de registro valida PIN e CPF, preserva o snapshot do CPF, o código normativo do coletor e o indicador on-line/off-line, controla a sequência prevista e aloca NSR por estabelecimento em transação. CPFs antigos podem continuar vazios, mas a marcação REP-P fica bloqueada até o cadastro válido. O hash do registro tipo 7 usa a concatenação dos campos fixos 1–7 formatados e o hash anterior tipo 7, identificado como `afd-v004-fixed-concat-candidate-v1`. A Portaria enumera os campos, mas não explicita literalmente a serialização dos bytes; por isso, a versão permanece candidata e não libera ainda a exportação legal do AFD. A migration `202611260004_read_employee_time_marks.sql` adiciona a leitura do próprio dia por PIN exclusivamente via backend. A gravação original é feita em `time_marks`; a tabela legada `punches` permanece separada nesta fase. A migration `202611260003_assign_employee_establishment.sql` também vincula automaticamente novos funcionários ao único estabelecimento ativo; se houver mais de um, a inclusão falha de forma segura.


**Leitura integrada nesta etapa:** a tela de conferência consulta também as marcações REP-P por um endpoint backend que valida novamente o PIN. Os relatórios administrativos combinam `punches` legados e `time_marks` por rotas backend-only que validam a sessão e o papel administrativo antes de usar leitura read-only da `service_role`. A tela de ajustes identifica os registros REP-P pelo NSR e não oferece alteração/anulação direta, pois as marcações originais são imutáveis. As migrations `202611270012_employee_afd_events.sql` e `202611270017_employee_afd_responsible_cpf.sql` registram eventos AFD tipo 5 (empregados), com CPF do responsável e do empregado, e a migration `202611270013_employer_afd_type2.sql` registra tipo 2 (identificação do empregador), com NSR compartilhado e trilha imutável na mesma transação. O tipo 2 exige CPF válido do administrador responsável e possui RPCs protegidas; o painel administrativo agora inclui a aba **Empregador** para cadastrar o CPF do responsável e os dados legais do estabelecimento por RPCs administrativas protegidas. Os dados reais ainda precisam ser informados pelo titular; nenhum dado foi inventado ou preenchido automaticamente. A migration `202611270014_afd_clock_adjustments.sql` adiciona a RPC administrativa `admin_adjust_rep_clock`, que registra o tipo 4 com instantes anterior/posterior, formato DH normativo (segundos fixos `00`), fuso, CPF do responsável e NSR compartilhado. Ela não altera o relógio físico nem comprova sincronismo HLB: a integração com um controlador confiável e a fonte do Observatório Nacional ainda estão pendentes. A migration `202611270015_rep_service_availability_events.sql` registra eventos AFD tipo 6: o backend grava 07 ao iniciar e 08 no encerramento gracioso, com NSR compartilhado. A prontidão fica bloqueada até confirmar o evento 07. Quedas abruptas ainda exigem monitor externo, e o evento 02 depende de sensor real de retorno de energia. Também permanece pendente o fluxo formal de tratamento/AEJ.

**Limitação importante:** usar `clock_timestamp()` não comprova, por si só, sincronização nem rastreabilidade da Hora Legal Brasileira (HLB). Antes de qualquer uso como REP-P, o servidor e o banco precisam estar em infraestrutura com sincronização HLB documentada e monitorada, variação dentro do limite normativo, controles operacionais e testes. O módulo inicial de serialização e validação estrutural AFD v004 está em `server/afd-v004.js`, com CRC-16/KERMIT e validação da cadeia SHA-256 candidata; a rota autenticada de preparação do AFD existe, mas a entrega permanece bloqueada; o serviço Java CAdES está implementado e testado com vetores sintéticos, porém ainda não foi provisionado com artefatos/certificado reais nem integrado à liberação. Comprovante legal, AEJ e PTRP continuam pendentes. Portanto, esta integração é uma etapa técnica de desenvolvimento, não uma declaração de conformidade legal.

As migrations em `supabase/migrations/` devem ser aplicadas em ordem, primeiro em um projeto de teste e após backup. Não execute em produção sem validar o schema, os usuários/estabelecimento e os registros existentes.

A análise detalhada dos requisitos e das lacunas identificadas nos leiautes oficiais de 31/07/2026 está em [docs/rep-p-compliance-gap-analysis.md](docs/rep-p-compliance-gap-analysis.md). Ela deve ser tratada como checklist de engenharia, não como declaração de conformidade.

## Jornadas previstas

- Jornada A: segunda a sexta 08:00–12:00 e 13:00–17:00; sábado 08:00–12:00.
- Jornada B: segunda a sexta 09:00–13:00 e 14:00–18:00; sábado 09:00–13:00.

A apuração de horas não deve ser usada para folha de pagamento até ser implementada e validada de acordo com a jornada real, feriados, convenção coletiva e regras trabalhistas aplicáveis. Justificativas parciais, sobrepostas ou coexistentes com marcações ficam sinalizadas para revisão humana; somente justificativas que cobrem o dia local inteiro, sem marcações naquele dia, zeram a jornada prevista. O sistema não presume compensação nem banco de horas.

## Aviso importante

Esta versão é para controle interno e desenvolvimento. Não é apresentada como sistema legalmente homologado/certificado de registro eletrônico de ponto. Proteja dados pessoais, especialmente documentos médicos. A foto de perfil não é reconhecimento facial. Não use biometria nesta versão.

## Validação de cadeia SHA-256 em exportações por período

O serializador AFD v004 aceita `initialPreviousType7Hash` ao gerar ou validar um arquivo cujo primeiro registro tipo 7 continua uma cadeia iniciada antes do período exportado. O valor deve ser o hash SHA-256 do registro tipo 7 imediatamente anterior ao primeiro registro tipo 7 incluído no arquivo. Se não houver registro anterior, omita o parâmetro.

A exportação deve obter esse hash-semente diretamente do `rep_ledger`, no mesmo estabelecimento e antes do início do período. Nunca aceite a semente enviada pelo navegador. A ausência de hash, uma versão legada ou divergência na cadeia deve bloquear a geração.

O vetor de referência SQL/Node usado nos testes produz `ae9d6fb9ce501d6ab4626c7df591de4682880817b1cdde141b9c1ab1e5de5c4d`. Ele confirma que as duas implementações atuais concordam para o caso testado; não substitui validação formal independente do algoritmo e do leiaute pelo MTE.

A rota protegida GET /api/rep-p/afd?start=AAAA-MM-DD&end=AAAA-MM-DD exige Bearer token validado pelo Supabase Auth e perfil administrativo. O estabelecimento é fixado exclusivamente por REP_ESTABLISHMENT_ID; o cliente não escolhe o estabelecimento. O backend valida o histórico completo de hashes tipo 7, rejeita hashes legados/divergentes, limita o período a 31 dias e prepara os registros diretamente do rep_ledger com paginação. Configure SUPABASE_ANON_KEY no ambiente privado do backend para validar o token. A rota ainda responde 503 após a preparação: embora o assinador Java CAdES esteja implementado, faltam provisionamento real da LPA/PA e raízes ICP-Brasil v5/v12, certificado real do desenvolvedor, validação independente e integração ponta a ponta. Nenhum arquivo sem assinatura é liberado.

## Requisito de assinatura ICP-Brasil

O MTE exige assinatura CAdES destacada em .p7s para o AFD e determina que ela seja produzida pelo fabricante/desenvolvedor com certificado ICP-Brasil válido. O DOC-ICP-15.01 do ITI exige, entre outros, os atributos assinados contentType, messageDigest, signingCertificate/signingCertificateV2 e sigPolicyId. Portanto, gerar CMS/CAdES genérico ou apenas usar a opção -cades do OpenSSL não comprova atendimento à política ICP-Brasil: a política de assinatura vigente também precisa ser aplicada e validada.

A consulta oficial de 27/11/2026 indica a LPA CAdES com atualização prevista para 01/01/2027. A política AD-RB CAdES 2.4 está vigente, com OID `2.16.76.1.7.1.1.2.4`; para essa versão, o DOC-ICP-15.03 v9.1 determina as raízes ICP-Brasil v5 e v12. O assinador Java implementa atualmente RSA/SHA-256 e ECDSA/SHA-256 (com os tamanhos mínimos normativos); SHA-512 e Ed25519/Ed448 ainda não foram implementados. O serviço valida CMS da LPA, hashes, `nextUpdate`, política, cadeia e revogação com artefatos externos provisionados. Ainda é necessário ensaiar com a LPA/PA oficiais e raízes v5/v12 atuais, certificado ICP-Brasil real do desenvolvedor e uma segunda implementação independente. A chave privada/certificado deve permanecer em ambiente privado de assinatura, nunca no navegador ou no repositório.

A implementação e os limites atuais do serviço privado Java CAdES ICP-Brasil, incluindo provisionamento, proteção da chave, contrato interno e critérios de liberação, estão em [docs/rep-p-cades-signing-architecture.md](docs/rep-p-cades-signing-architecture.md). O documento não ativa a assinatura: o endpoint continua bloqueado até validação com artefatos e certificado reais.


### Cliente interno do assinador CAdES (ainda não conectado à exportação)

O módulo `server/cades-signer-client.js` implementa o contrato HTTPS para um assinador privado: envia os bytes exatos do AFD, vincula a resposta ao SHA-256, exige fingerprint do desenvolvedor, OID e versão autorizados, validade da política e atualização da LPA, hash da LPA e atestados explícitos de verificação CMS, atributos CAdES, cadeia, revogação e identidade do desenvolvedor. O módulo rejeita falhas, timeout, respostas incompletas e divergências. Os testes estão em `server/cades-signer-client.test.js` e são executados por `npm run test:cades`.

**Limite deliberado:** este módulo valida o contrato/atestado retornado pelo serviço, mas não implementa CMS/CAdES nem substitui verificação criptográfica independente. A revisão do Demoiselle Signer 4.6.2 identificou que seu `PolicyValidator` interpreta a LPA e verifica período, `nextUpdate` e revogação da política, mas não comprova a assinatura CMS da própria LPA nem a integridade do DER contra essa assinatura; o serviço Java deverá fazer essas verificações separadamente. O serviço Java está construído e possui testes automatizados (incluindo verificação CMS independente com OpenSSL), mas ainda não foi testado com LPA/PA e certificado reais. O cliente não está conectado à rota pública AFD; configurar variáveis não libera exportação. Não inserir token, certificado ou chave no repositório.

**Ressalva operacional adicional do Demoiselle 4.6.2:** as notas de versão informam que a validação do hash da política no `CAdESChecker` fica desabilitada por padrão por compatibilidade. O serviço Java atual recalcula e confere os hashes provisionados do DER e do PKCS#7 da LPA, valida a assinatura CMS da LPA e aplica a cadeia/revogação; a validação real desses artefatos continua pendente. A versão também carrega automaticamente as cadeias disponíveis no classpath, inclusive homologação; o pacote de produção não pode incluir dependências `chain-icp-brasil-homolog` ou `chain-iti-homolog`. Esses controles foram adicionados à arquitetura em `docs/rep-p-cades-signing-architecture.md`. A documentação também registra as fontes oficiais de LPA e cadeia ICP-Brasil e a ordem de confiança: trust anchor aprovado fora do repositório, validação CMS da LPA, conferência de hashes, cadeia/revogação e só então interpretação do ASN.1.

### Exportação AEJ em desenvolvimento

A rota administrativa `GET /api/rep-p/aej?start=AAAA-MM-DD&end=AAAA-MM-DD` exige Bearer token de administrador e limita o período a 31 dias. O backend consulta somente dados do estabelecimento configurado, resolve os vínculos por `employees.aej_link_id` (ID numérico estável gerado pelo banco), carrega o histórico de jornadas versionado e a matrícula eSocial. A rota prepara o arquivo em memória, mas sempre responde 503 até existir assinatura CAdES detached real e verificação independente.

A preparação bloqueia exportação quando encontra marcações legadas ou justificativas no período, sequências diárias ímpares ou não suportadas, fonte/coletor divergente, horário sem histórico ou configuração legal incompleta. Não converte justificativas automaticamente em ausências ou banco de horas.

Configure no ambiente privado, somente após confirmação documental: `REP_AEJ_REP_ID`, `REP_AEJ_INPI_REGISTRATION`, `REP_AEJ_PTRP_NAME`, `REP_AEJ_PTRP_VERSION`, `REP_AEJ_DEVELOPER_ID_TYPE`, `REP_AEJ_DEVELOPER_DOCUMENT`, `REP_AEJ_DEVELOPER_NAME`, `REP_AEJ_DEVELOPER_EMAIL`; CAEPF e CNO somente quando aplicáveis (`REP_AEJ_CAEPF`, `REP_AEJ_CNO`). Nunca use dados de exemplo em produção.

### Espelho de Ponto — prévia administrativa

A rota `GET /api/rep-p/admin/espelho?start=AAAA-MM-DD&end=AAAA-MM-DD` exige administrador e gera uma prévia estruturada (JSON) por empregado e dia, com jornada contratual versionada, marcações originais/legadas, justificativas, minutos trabalhados, atrasos, saldo e dias incompletos/sem marcação. O período é limitado a 31 dias. Não inventa batidas ausentes e não declara o relatório assinado. A assinatura PAdES ICP-Brasil, a emissão PDF final e o acesso/extração pelo trabalhador por pelo menos 48 horas continuam pendentes.
