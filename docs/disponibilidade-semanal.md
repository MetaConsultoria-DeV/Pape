# Disponibilidade semanal × projetos

Cruza a rotina semanal que cada pessoa publica na **Agenda do Meta-App** com os projetos ativos e as respostas do PAPE. Responde a três perguntas: qual equipe está sem tempo, quando dá para reunir a equipe de um projeto e quem pode entrar em um projeto novo.

## Onde aparece

| Tela | O que mostra |
|---|---|
| Dashboard, aba **Disponibilidade** | todos os projetos ativos com um sinal cada, e a carga e o tempo livre de cada pessoa |
| Página do projeto ativo, cartão **Disponibilidade da Equipe** | mapa da semana, melhores horários para reunir (e quem falta em cada um) e a situação de cada pessoa |
| **Novo projeto** e **Editar projeto**, lista de consultores | situação, número de projetos e horas livres ao lado de cada nome |

O filtro **Horário** (`?faixa=`) escolhe quando o tempo livre conta: 8h às 18h (padrão), 8h às 22h ou a semana toda.

Sem a integração ligada, a aba explica o que falta e as outras telas ficam como eram. Com o Meta-App fora do ar, só a parte da disponibilidade avisa; o resto do PAPE funciona.

## Como ligar

No ambiente do PAPE, defina `METAAPP_API_URL` (a base da API do Meta-App, com `/api/v1` no fim) e **uma** das credenciais:

1. **Segredo entre sistemas (recomendado).** `METAAPP_SEGREDO`, com o mesmo valor de `PAPE_SEGREDO` no Meta-App. Depende da rota `/agenda/pape` do Meta-App (branch `feat/agenda-rota-pape`). O passo a passo está em "Publicar no EasyPanel".
2. **Login.** `METAAPP_USUARIO` e `METAAPP_SENHA`. Funciona sem mudar o Meta-App, mas com o login Microsoft ligado só conta **admin** entra por senha. Guardar uma senha de admin aqui dá ao PAPE muito mais poder do que ele precisa: use só para testar.

Tem que ser uma API ligada ao mesmo banco do PAPE: com outro banco, os ids são de outras pessoas e projetos, e o cruzamento sai errado sem nenhum aviso.

Se a aba disser que o Meta-App recusou o acesso ou não respondeu, o motivo exato está no log do servidor do PAPE.

## De onde vem cada dado

| Dado | Fonte |
|---|---|
| pessoas ativas, cargo, coordenação e equipe de cada projeto | Meta-App, `/agenda/pessoas` |
| horários ocupados | Meta-App, `/agenda/ocupacao` |
| projetos ativos (inclusive sem equipe) e gerente | Backend, `/projetos/all` |
| cronograma e conclusão | Backend, `/dashboard/pape`, última resposta de cada projeto |
| equipe, papel e cronograma no cartão da página do projeto | Backend, `/projetos/{id}` (a carga e a agenda de cada pessoa continuam vindo do Meta-App) |

Os dois sistemas usam o mesmo banco, então o cruzamento é pelo id de `membro` e de `projeto_externo`. O nome do projeto só entra se uma resposta do PAPE vier sem o id.

## As regras

Ficam em `lib/disponibilidade.ts`, com testes: `npm test`, com Node 22.18 ou mais novo. Os números são constantes no topo do arquivo, e os textos das telas saem delas.

- **Tempo por projeto:** horas livres na faixa escolhida, divididas por igual entre os projetos ativos da pessoa. É um teto: diz quanto cabe na rotina, não quanto a pessoa dedica.
- **Sobrecarga:** 3 projetos ativos ou mais, o mesmo limite da tela Pessoas e Capacidade do Meta-App. Aqui, projeto que ainda não começou já conta; lá, só a partir da data de início.
- **Pouco tempo:** menos de 4h por semana para cada projeto. *Suposição a validar com a Diretoria de Projetos.* Na equipe, basta a média ficar abaixo disso, ou mais da metade de quem publicou: só a média esconderia um grupo apertado atrás de uma pessoa com a semana livre.
- **Com espaço:** com mais um projeto, a pessoa ainda ficaria em até 2, com 4h ou mais para cada.
- **Horário comum:** 1h seguida em que todos os que publicaram a agenda estão livres. *Suposição a validar.*
- **Menos da metade da equipe publicada:** o tempo e o horário comum não são julgados, e o projeto aparece como "Faltam agendas". Sobrecarga e projeto já concluído não dependem da agenda e continuam aparecendo.

O significado de cada sinal está na própria aba, em "Como cada sinal é calculado".

## O que não é óbvio

- **Quem nunca publicou "não informou".** Isso não conta como livre em lugar nenhum. A lista de quem falta é o ponto de partida para cobrar a publicação.
- **Projeto respondido como "Concluído" e ainda ativo no cadastro** pesa na carga da equipe, aqui e no Meta-App. O sinal "Falta finalizar" aponta esses casos.
- **`projetos_atuais[].id` do `/dashboard/pape` é o id do acompanhamento**, não o do projeto. O cruzamento usa `detalhe.projetos[].projeto_id`.
- **Privacidade:** a descrição dos compromissos nunca sai do Meta-App, e os horários de cada pessoa não vão ao navegador, só totais. Por isso o mapa pede duas agendas: com uma só, seria a rotina daquela pessoa. Quem tem a senha do PAPE, porém, passa a ver a carga e as horas livres de cada um, e quem não pode em cada horário sugerido.
- **Quase sem cache:** cada visita lê a agenda de novo, então quem acabou de publicar já aparece. Cargos e equipes podem levar até 1 minuto, porque o Meta-App guarda essa lista por 60 s: nesse intervalo, um projeto recém-criado pode aparecer como "Sem equipe".
- **Quem sai de um projeto conta nele até o fim do dia.** É assim que o Meta-App lê a data de saída. O PAPE recebe a equipe pronta e não tem como descontar antes.

## Próximo passo: checkout

> Suposição: "checkout" aqui é o fechamento da semana, em que a pessoa diz quanto trabalhou em cada projeto. No Meta-App a palavra já existe com outro sentido (retirada de equipamento, em Ativos).

- **Preenchido no Meta-App.** O PAPE tem um login só para todos e não sabe quem está usando. O Meta-App sabe, e já tem perfil, aviso e celular.
- **Uma tabela própria do Meta-App:** pessoa, projeto (o mesmo `projeto_externo.id`), semana, horas previstas, horas feitas e observação. Uma linha por pessoa, projeto e semana.
- **O PAPE só lê**, pela mesma rota da agenda, e compara três números por projeto: quanto cabia na rotina, quanto foi previsto e quanto foi feito.

Com isso, "Tempo por pessoa" deixa de ser só um teto, e projeto atrasado com equipe folgada passa a aparecer. O lugar de somar é `analisarEquipe`, em `lib/disponibilidade.ts`.

## Publicar no EasyPanel

A ordem importa: primeiro o Meta-App, depois o PAPE. O que cada variável faz está em "Como ligar".

1. **Gere o segredo** (uma vez) e guarde no gerenciador de senhas:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. **Confira o banco.** `DB_HOST` e `DB_NAME` do `metaapp-backend` têm que apontar para o mesmo banco que o Backend do PAPE usa.
3. **Meta-App, serviço `metaapp-backend`:** anote o commit publicado, para poder voltar. Se ele for anterior a 21/12/2026 (`373ce4a`) ou o serviço estiver parado, faça antes o lançamento do `docs/HANDOFF.md` (§3) do Meta-App. Depois, leve o branch `feat/agenda-rota-pape` para o `Master` e do `Master` para a `main`. Em **Environment**, acrescente `PAPE_SEGREDO=<o segredo>`, salve e clique em **Deploy**. Só o backend: esta mudança não mexe no frontend nem cria tabela.
4. **Confira a rota no navegador:** `https://banco-de-dados-metaapp-backend.d86ysa.easypanel.host/api/v1/agenda/pape`

   | Resposta | Significa |
   |---|---|
   | `{"detail":"Segredo inválido."}` | a rota está no ar e recusa quem não tem o segredo |
   | `{"detail":"Not Found"}` | a versão publicada ainda é a antiga |
   | 503 ou "Service is not started" | serviço parado: ligue no EasyPanel |

   Depois teste com o segredo. Tem que aparecer um número de pessoas; 401 é segredo diferente ou vazio, e 500 é erro no banco (veja o log do `metaapp-backend`):

   ```powershell
   (Invoke-RestMethod "https://banco-de-dados-metaapp-backend.d86ysa.easypanel.host/api/v1/agenda/pape" -Headers @{ "x-metaapp-segredo" = "COLE_O_SEGREDO" }).pessoas.Count
   ```

5. **PAPE:** anote o commit publicado e junte o PR na `main`. Em **Environment**, acrescente as linhas abaixo, salve e clique em **Deploy**. Não mexa nas que já existem.

   ```
   METAAPP_API_URL=https://banco-de-dados-metaapp-backend.d86ysa.easypanel.host/api/v1
   METAAPP_SEGREDO=<o mesmo segredo>
   ```

6. **Confira a aba Disponibilidade** com duas ou três pessoas que você conhece: nome, cargo e projetos têm que bater.

| A aba diz | O que fazer |
|---|---|
| que a Agenda ainda não está ligada | falta uma das duas variáveis no PAPE, ou faltou o Deploy depois de salvar |
| que o Meta-App recusou o acesso | os segredos são diferentes, ou `PAPE_SEGREDO` está vazio. Corrija e faça o Deploy de novo |
| que o Meta-App não respondeu | endereço errado (falta `/api/v1`), versão antiga, serviço parado ou erro lá. O motivo está no log do PAPE; se for HTTP 500, no do `metaapp-backend` |

Para desligar, apague `METAAPP_API_URL` e faça o Deploy: o resto do PAPE segue igual. Se a versão nova der problema, crie um branch a partir do commit anotado e aponte o serviço para ele.
