# Guia para agentes (IA) no EasyAnkiCards

Este arquivo é para quem mexe no app **sem ser a pessoa**: um agente de código que vai editar o repositório, ou uma IA
que vai **usar** o app aberto no navegador. As duas partes estão abaixo. O README conta o produto; este guia conta o
que um agente precisa saber para não quebrar nada.

---

## Parte 1 — Usar o app por comandos (`window.eac`)

Desde a v19.280.0 o app tem uma porta própria para agentes, em `docs/comandos.js`. Ela existe para que uma IA não
precise clicar na tela nem chamar funções internas (são mais de 5 mil, e mudam de nome).

```js
eac.comandos()                                       // a lista: nome, descrição, se altera, esquema JSON dos argumentos
eac.descrever("questoes.adicionar")                  // um só
await eac.executar("topicos.listar")                 // leitura: devolve direto
await eac.simular("questoes.adicionar", { ... })     // escrita: diz o que VAI mudar, sem mudar nada
await eac.executar("questoes.adicionar", { ... })    // escrita: deixa uma PROPOSTA na esteira; nada muda ainda
await eac.executar(nome, args, { perguntar: true })  // idem, e já abre a esteira para a pessoa
eac.permissoes("Claude")                             // o que este agente pode propor (e como a pessoa libera o resto)
```

**Desde a v19.295.0, escrever é propor.** O comando põe a proposta na **esteira** (`docs/esteira.js`), a tela que o botão
"📥 N para conferir", no topo do app, abre. Lá a pessoa vê, por tipo de alteração, **como era** e **como fica** cada
item, marca o que entra, ajusta o texto se quiser, aceita ou recusa, e pode desfazer depois. O agente não tem como
aceitar a própria proposta. Para saber o que foi decidido, use `esteira.listar`; não proponha de novo o que foi recusado.

Uma IA **fora** do navegador chega à mesma esteira pela tela "🤖 Pedir à IA" (`docs/pedir-ia.js`, v19.296.0): a pessoa copia
o pedido, cola na IA e traz a resposta. Quem está no navegador usa os comandos abaixo, não essa tela.

Todo comando que propõe aceita também `motivo` (por que propõe), `fonte` (de onde tirou), `trabalho` (o nome do pedido) e
`etapa` (em que ponto ele está). A pessoa lê isso antes de decidir: preencha sempre.

**Diga quem você é** (v19.313.0): `agente: "Claude"` nos argumentos (ou `{ agente: "Claude" }` no terceiro parâmetro, que
serve também para leitura). Cada proposta mostra o autor (🤖 o agente, 📋 a resposta colada em "Pedir à IA", ⚙️ o próprio
app) e o painel filtra por ele. Na tela **🔌 Agentes** (botão no alto, v19.343.0) a pessoa escolhe, por nome, que tipos de
proposta cada agente pode deixar. Agente novo começa com tudo permitido menos `edital` e `lei_nova`. Proposta de tipo
bloqueado não entra: volta `sem_permissao`, e a tela pergunta à pessoa se quer liberar; depois de liberado, mande de novo.
Antes de um trabalho grande, consulte `eac.permissoes(nome)`. O nome é declarado, sem login: não use o nome de outro agente.

**Por MCP, de fora do navegador** (v19.314.0). O programa `docs/mcp/eac-mcp.js` (Node, sem dependências) é um servidor
MCP por stdio: o agente o abre, e ele espera o app em `ws://127.0.0.1:47321` (só aceita a origem do app). No app, a pessoa
prepara tudo em 🔌 Agentes (no alto) › Claude, em três passos; enquanto conectado, o topo mostra "🔌 <agente> conectado". Cada
comando vira uma ferramenta com `_` no lugar do ponto (`editais_listar`, `material_anexarCartoes`), com o mesmo esquema;
há também `app_estado` (chame primeiro) e `app_simular` (`{ comando, argumentos }`). O nome do agente é o `clientInfo` do
`initialize`, e as permissões da tela Agentes valem do mesmo jeito. A resposta é o mesmo objeto de `eac.executar`, em
texto JSON; `isError` quando `ok` é falso.

Várias conversas ao mesmo tempo dividem a conexão (v19.322.0): a primeira cópia do programa fica com a porta e as outras
entram por ela. Cada proposta sai com o nome de quem pediu. Se a conversa que tinha a porta fechar, outra assume em
segundos; um pedido de escrita interrompido nessa hora pode ter chegado: confira antes de repetir. Na tela, cada uma é uma
**conexão** (v19.350.0), porque o programa Claude pode abrir duas para uma conversa só; não escreva ali que isso é pendência.

**Dois jeitos de instalar.** O principal é a **extensão do Claude** (v19.331.0), `docs/mcp/easyankicards.mcpb`: a pessoa baixa,
arrasta para a página Extensões do programa Claude e clica em Instalar. Não pede Node nem comando, e serve a conta gratuita.
A janela "Preparar o Claude" abre essa página com `claude://claude.ai/settings/desktop/extensions` (lido no Claude 20.3155; a
ajuda oficial não cita o endereço) e mostra o caminho inteiro em quadros, com telas em `docs/img`. Trocou uma tela? Cubra nome,
e-mail e caminhos de pasta com cor cheia, nunca com desfoque, e salve o PNG sem dados extras: `tests/conectar-claude.js` confere.
Dentro dela vai o mesmo `eac-mcp.js`, mais `comandos.json`: a lista de ferramentas aparece no Claude mesmo com o app fechado, e
chamar uma delas explica como abrir o app. Com o app aberto vale a lista dele. O outro jeito é por comando, para quem usa o
Claude Code no terminal (na janela, em "Avançado"):

```powershell
iwr -UseBasicParsing "https://marlitosdev.github.io/easyankicards/mcp/eac-mcp.js" -OutFile "$env:USERPROFILE\Downloads\eac-mcp.js"   # baixar ou atualizar
claude mcp add --scope user easyankicards -- node "$env:USERPROFILE\Downloads\eac-mcp.js"
node "$env:USERPROFILE\Downloads\eac-mcp.js" --config    # o trecho para o claude_desktop_config.json
```

**Conferir, instalar, atualizar ou remover** (v19.345.0): na mesma janela, `CNC_FAZ` (`conectar-claude.js`) traz, por tarefa, o que
fazer na extensão (cliques) e no Claude Code (um pedido pronto com o comando dentro). O app só orienta, não remove nada. Mudou o
`--scope` ou o nome em `pmTextoCode`? Mude também `CNC_TIRAR_CMD`: o teste C15f cobra. "Já removi um" esquece o que o app lembrava dos
dois jeitos (`eac_mcp_jeitos`); sem isso, o aviso de "instalado duas vezes" duraria até 7 dias.

O Claude pede licença à pessoa mostrando o **título** de cada ferramenta ("Ver os editais", "Propor questões") e se ela só lê
(`annotations.readOnlyHint`). Quem propõe ou grava qualquer coisa no app não se diz só leitura.

O app abre o Claude com o pedido já escrito (`claude://…?q=…`, em `cncLink`). Nada é enviado sozinho: quem envia é a pessoa.

**Parou? Pergunte, não adivinhe** (v19.297.0). `ajuda.pedir` deixa a pergunta em "🙋 Precisa de você", o primeiro grupo do
painel. A pessoa responde quando puder (uma opção, um texto, um arquivo ou "eu resolvo isto") e o agente lê com `ajuda.ler`,
inclusive em outra sessão. `trabalhos.listar` diz em que pé está cada `trabalho`, para retomar de onde parou.

Toda resposta é um objeto. **Nada lança exceção para fora.**

| resposta | quando |
|---|---|
| `{ ok: true, comando, resultado }` | leitura |
| `{ ok: true, comando, simulado: true, resumo, detalhes, previa }` | `eac.simular(...)`; `previa.propostas` traz cada item com o lugar, como era, como fica e os alertas (confira antes de propor) |
| `{ ok: true, comando, proposto: true, ids, resumo, mensagem }` | proposta na esteira, esperando a pessoa |
| `{ ok: false, comando, erro, mensagem }` | qualquer falha; `erro` é um dos códigos abaixo |

Códigos de erro: `comando_desconhecido`, `argumentos` (faltou, sobrou ou tipo errado — argumento desconhecido é erro,
não é ignorado), `recusado` (o comando olhou e não há o que propor: texto sem cartão, tudo repetido, texto igual ao que
já existe, proposta que já está na esteira, dados ainda carregando), `esteira_cheia` (mais de 300 propostas esperando),
`sem_permissao` (a pessoa bloqueou este tipo de proposta para este agente; `eac.simular` responde com `permitido: false`),
`falhou` (o resto, com a mensagem).

### Os comandos (comandos/2)

**Leitura** — não mudam nada:

| comando | argumentos | devolve |
|---|---|---|
| `estado.resumo` | — | versão, os números do app (cartões, editais, questões, leis…) e `cartoesParaRevisar: { total, motivos }` |
| `editais.listar` | — | id, nome, se está aberto, data da prova, quantas disciplinas e tópicos |
| `edital.ler` | `edital?` (id) | ficha (com a regra `zerar`: tirar zero em uma disciplina elimina?), data da prova, quanto cada disciplina vale, blocos com nota mínima, formato da discursiva e o que `falta` |
| `topicos.listar` | `edital?` (id) | disciplinas (peso e quanto `vale` na prova) e tópicos com peso e **chave** |
| `material.ler` | `disciplina`, `topico` | o resumo e os cartões guardados do tópico |
| `questoes.listar` | `disciplina?`, `topico?`, `banca?`, `tipo?` (`ce`/`me`), `soErradas?`, `soIneditas?`, `busca?`, `limite?` | total e as questões, com gabarito e tentativas |
| `diario.listar` | `de?`, `ate?` (AAAA-MM-DD), `limite?` | sessões de estudo, da mais nova para a mais antiga |
| `cartoes.ler` | — | o texto da bancada e quantos cartões e avisos ele tem |
| `cobertura.edital` | `edital?`, `disciplina?`, `falta?` (`tudo`/`resumo`/`cartoes`/`questoes`/`leis`) | o que cada tópico já tem e o que falta (depois do `plano.diagnostico`) |
| `cartoes.listar` | `disciplina?`, `topico?`, `busca?`, `nivel?` (`fraco`/`medio`/`bom`), `pular?`, `limite?` | os cartões com **id**, texto, o que falta em cada um e a `marca` que a pessoa pôs no estudo |
| `plano.agenda` | `edital?`, `periodo?` (`hoje`/`semana`) | a agenda que a pessoa vê, na ordem da tela: a meta da semana e os tópicos de **hoje** e de **depois**, cada um com o tipo (`novo`/`revisao`/`vencida`/`fraco`/`andamento`), o dia sugerido (`diaSugerido`, o mesmo da visão Semana; `null` = não cabe nesta semana), os minutos, quanto vale na prova, o porquê e o ramo por onde começar. Com "Meus horários" montados (`horarios.js`), cada dia da semana traz `horarios` (`["19:00-21:00"]`), e o tópico dividido em mais de um dia traz `partes` (`data`, `minutos`) |
| `plano.diagnostico` | `edital?` | o diagnóstico do plano: prova, tempo planejado × ritmo real, esforço × peso, cada disciplina (vale, estudado, falta, peso alto parado, acerto, domínio, tempo recente) e os **riscos**, do grave para o leve, com a frase e os dados: **comece por aqui** |
| `leis.listar` | — | as leis guardadas e os tópicos a que estão ligadas |
| `leis.faltantes` | `edital?` | as leis que o edital cobra e não estão na biblioteca |
| `leis.analisar` | `proposta` ou `lei` (id) | o que o app leu da lei: artigos, anexos, dúvidas e alertas; nunca o texto |
| `esteira.listar` | `estado?`, `trabalho?` | as propostas e o que a pessoa decidiu |
| `esteira.corrigir` | `proposta`, `itens: [{ k, texto }]` (até 40) | conserta itens de uma proposta **sua** que ainda espera, quando `conferencia.defeitos` apontou problema; só entra o que ficou melhor |
| `esteira.resultado` | `ids?`, `trabalho?`, `limite?` | item por item: `entrou`, `entrou_ajustado` (com `textoFinal`), `recusado` (com `motivo`), `depois` ou `esperando` |
| `menu.ver` | — | o menu em texto (`texto`, para mostrar como veio) e as `opcoes` numeradas, cada uma com a `ferramenta` e os `dados` |
| `pedidos.listar` | — | a fila de pedidos da pessoa, em que pé está cada um, e as `sugestoes` (com `codigo`) |
| `pedidos.criar` | `texto` ou `sugestao` (`agenda`/`revisar`/`pares`/`leis`/`hoje`); `topicos?`, `entregar?` (`cartoes`/`resumo`/`questoes`), `edital?`, `depois?` | registra o pedido feito na conversa e devolve o que fazer e o contexto; não muda o material. Em `topicos`, `topico` só é dispensado para revisar cartões |
| `pedidos.proximo` | — | pega o próximo da fila: `pedido`, `comoFazer`, `topicos` (com o que já existe e o que foi recusado), `cartoes` (no pedido de revisar) ou `fim: true` |
| `pedidos.concluir` | `pedido`, `resposta` | entrega a resposta que a pessoa lê no app; devolve `continuar` e, na revisão de cartões, `aindaParaRever` (ofereça o próximo lote) |
| `registros.resumo` | `dias?` | os erros e avisos agrupados, com versões e o `id` da última vez; **comece por aqui** para investigar um problema |
| `registros.listar` | `gravidade?` (`tudo`/`problemas`/`erros`), `assunto?`, `busca?`, `dias?`, `desde?`, `ate?`, `versao?`, `sessao?`, `perto?` (id) + `minutos?`, `telas?`, `antesDe?`, `limite?` (até 200) | os eventos do registro do app |
| `assuntos.pares` | `limite?` (até 200) | os pares de tópicos que se repetem entre os editais em andamento e esperam resposta: `codigo`, os dois lados, por que o app desconfiou e o `criterio`; os sem avaliação vêm primeiro (`faltaAvaliar`) |
| `pastas.listar` | — | as pastas de cartões criadas pela pessoa, as de leis e julgados e, para cada lei e julgado, o `id` e as pastas em que está |
| `melhorias.listar` | `estado?` (`aberta`/`resolvida`/`todas`), `tela?` | o que a pessoa anotou das telas |
| `melhorias.ler` | `id` | uma melhoria com o relatório da tela |
| `ajuda.ler` | `trabalho?`, `todas?` | as respostas da pessoa ainda não lidas (ler marca como lida) |
| `trabalhos.listar` | — | cada trabalho: o que espera, o que precisa da pessoa, o que foi aceito ou recusado, a última etapa |

**Escrita** — todas viram proposta na esteira; aceitam também `motivo`, `fonte`, `trabalho`, `etapa` e `agente`:

| comando | argumentos | o que propõe |
|---|---|---|
| `cartoes.anexar` | `texto` | cartões novos no fim da bancada |
| `material.anexarCartoes` | `disciplina`, `topico`, `texto` | cartões novos no tópico, já com as etiquetas dele |
| `cartoes.editar` | `edicoes: [{ id, texto }]` (até 200) | texto novo para cartões que existem |
| `cartoes.mover` | `ids`, `disciplina`, `topico` | mudar cartões de tópico |
| `cartoes.juntarRepetidos` | `disciplina?`, `limite?` | juntar repetidos no mais completo; os outros vão para a lixeira |
| `resumo.escrever` | `disciplina`, `topico`, `texto`, `modo?` (`acrescentar`/`substituir`) | resumo novo, acréscimo ou troca |
| `questoes.adicionar` | `disciplina`, `topico`, `texto`, `concurso?` | questões novas, ligadas ao tópico |
| `edital.ajustar` | `fonte` (obrigatória), `edital?`, `ficha?`, `pesos?: [{ disciplina, vale }]`, `blocos?: [{ nome, minimo, disciplinas }]`, `discursiva?` | corrigir dados do edital pelo documento oficial; não mexe em tópicos, data da prova nem progresso |
| `edital.topicos` | `fonte` (obrigatória), `edital?`, `incluir?: [{ disciplina, topico, peso?, motivo?, vale? }]`, `mudar?: [{ disciplina, topico, novoNome?, novaDisciplina?, peso?, motivo? }]`, `tirar?: [{ disciplina, topico }]` | tópicos que entram, mudam ou saem do plano; `vale` só para disciplina nova |
| `ramos.definir` | `edital?`, `topicos: [{ disciplina, topico, ramos: [{ nome, peso?, nota?, era? }] }]` (até 40) | a lista inteira de ramos de cada tópico; `era` é o nome de hoje do ramo que muda de nome |
| `edital.virar` | `texto` e `fonte` (obrigatórios), `edital?` | trocar o plano previsto pelo edital publicado, de uma vez |
| `pastas.criar` | `pastas: [{ disciplina, topico }]` (até 40) | pastas de cartões fora dos editais, vazias |
| `pastas.guardar` | `pasta`, `leis?`, `julgados?` (ids de `pastas.listar`) | leis e julgados numa pasta livre, criada se não existir |
| `leis.ligar` | nada, ou `edital`, ou `lei` + `disciplina` + `topico` | ligar leis da biblioteca aos tópicos que as citam |
| `leis.incluir` | `leis: [{ nome, endereco?, observacao? }]` (até 40), `edital?` | a lei que falta, à espera do arquivo oficial que a pessoa entrega |
| `leis.dispensar` | `leis` (nomes), `edital?` | tirar leis da lista das que faltam |
| `assuntos.avaliar` | `pares: [{ codigo, resposta, motivo }]` (até 200; `mesmo`/`parte`/`diferente`) | a resposta de cada par de `assuntos.pares`; a pessoa corrige o que quiser antes de aceitar, e o que ela já respondeu não muda |
| `ajuda.pedir` | `pergunta`, `tentei?`, `opcoes?` (até 6), `onde?` | nada: pergunta à pessoa e espera |

O que o app confere sozinho: o que já existe não entra; cartão ou questão parecidos com um que a pessoa já tem, reescrita
que perde conteúdo e tópico fora dos editais nascem **desmarcados**, com o alerta à vista; e, na hora do aceite, o item
cujo original mudou é pulado. O `id` de um cartão muda quando o cartão muda: leia de novo antes de editar.

**A conferência automática** (v19.328.0, `docs/conferir-material.js`). Cartões, questões e resumos são conferidos antes de a pessoa
ver: cartão fraco, artigo que não existe na lei guardada, trecho de "Literalidade" que não é igual ao da lei, questão malformada. Na
simulação, o defeito aparece em `previa` (`alertas`); na proposta, em `conferencia: { itens, comDefeito, leisForaDaBiblioteca,
defeitos: [{ proposta, k, item, defeito, lei: { nome, artigo, texto, palpite } }] }`. Simule antes e mande já certo; o que ainda
vier em `defeitos`, conserte **uma vez** com `esteira.corrigir`. Não invente artigo: sem certeza, tire a citação. Lei fora da
biblioteca não vira defeito, fica como "não conferido".

Um trabalho bem feito (v19.309.0): `plano.diagnostico` (onde está o risco) → `cobertura.edital` (o que falta) → escolher poucos tópicos
das disciplinas em risco → `material.ler` → `material.anexarCartoes` com
`motivo` e `fonte` → esperar a decisão → `esteira.resultado` com os `ids` da proposta.

**O que foi recusado não volta igual** (v19.319.0, `docs/recusas.js`). O app lembra cada item recusado e o motivo. Reenviado sem
mudança, ele fica de fora e volta em `jaRecusados: [{ item, motivo }]`, na simulação e na proposta; se só havia itens assim, a
resposta é `recusado`. Corrija o que o motivo aponta: a versão nova entra normalmente. O texto final dos itens que a pessoa ajustou
(`textoFinal`) mostra como ela prefere.

**Revisar cartões** (v19.329.0, `docs/revisar-cartoes.js`). O app acha sozinho os cartões que precisam de atenção, nesta ordem: marcados
como errados, diferentes da lei guardada, com outra marca da pessoa, errados muitas vezes, fracos. Para trabalhar neles, use
`pedidos.criar` com `sugestao: "revisar"` (ou com as palavras da pessoa: "melhore os cartões de X"). X é procurado em tudo o que
está guardado, não só no edital aberto; em `topicos`, sem `topico` vale a disciplina toda. Não achou, ou não há o que rever ali:
`criado: false`, com `temParaRever` (onde há) — nunca os cartões de outro assunto. A resposta traz até 15 em
`cartoes: [{ id, disciplina, topico, texto, porque, lei: { nome, artigo, texto, talvez } }]`; proponha todos numa chamada de
`cartoes.editar`. Quando a pessoa aceita, a marca do cartão sai. O cartão que volta sem proposta, ou é recusado, duas vezes
deixa de ser oferecido.

**Os pedidos** (v19.325.0, `docs/pedidos.js`). A pessoa junta pedidos na janela "Pedir à IA"; o agente faz: `pedidos.proximo` → o que
está em `comoFazer`, com o contexto que já vem junto → as propostas → `pedidos.concluir`, até `continuar: false` ou `fim: true`. Aí
**pare**: não fique esperando pedidos novos. Pedido feito na conversa do agente segue o mesmo caminho: `pedidos.criar` com as palavras
da pessoa registra, mostra na tela dela e devolve o mesmo contexto. As propostas nascem ligadas ao pedido sozinhas. No Claude Code, o
programa oferece o comando `/mcp__easyankicards__pedidos` (no menu `/`, "easyankicards:pedidos").

**A ajuda de "Para conferir"** (v19.340.0, `docs/esteira-aprender.js`). O "?" da esteira traz um exemplo (três cartões de mentira, só na
memória), as dicas da primeira vez e "O que a IA pode fazer aqui". Comando novo que propõe precisa de uma frase em `APR_PODE`: sem ela
o teste `esteira-aprender` falha. Com o exemplo aberto, o que você propõe entra na fila de verdade.

**O jeito de pedir** (v19.330.0, `docs/jeito-ia.js`, `docs/pedir-gemini.js`). A pessoa escolhe entre copiar e colar, o Gemini dentro do
app (com a chave dela) e o agente conectado. A lista é a mesma: os pedidos com `via: "gemini"` são feitos pelo próprio app, e
`pedidos.proximo` não os entrega enquanto ele trabalha; o que o Gemini não conseguiu fazer (estado `falhou`) o agente pode pegar, e
continua do que faltava (`jaEntregue`). Tudo o que ele entrega vira proposta, com o autor `gemini`.

**Atalhos do "Pedir à IA"** (v19.344.0, `docs/pedir-atalhos.js`). `patAbrir` abre a mesma janela com o tópico e o tipo marcados (ficha,
"⋯" da agenda, Material de estudo); `patFracos` pede a revisão dos cartões fracos da pasta aberta na biblioteca. Um pedido `revisar`
pode trazer `so`, os ids dos cartões apontados pela pessoa: aí são só eles (`rvcEscolher`).

**O /easyankicards** (v19.326.0, `docs/menu-agente.js`). Uma skill do Claude Code, gravada por `eac-mcp.js --skill` (apagada por
`--tirar-skill`): chama `menu.ver`, mostra o texto que o app monta na hora e leva a escolha para `pedidos.criar`. O arquivo não lista
opções, para não envelhecer; ao mudar o texto da skill, mude no programa e suba a `VERSAO` dele com o `PM_PROG`. A pessoa aprende a
usá-lo em 🔌 Agentes › Claude › "Como usar o /easyankicards" (`docs/ajuda-skill.js`, v19.327.0).

**Avaliar os assuntos repetidos** (v19.324.0, `docs/assuntos-comandos.js`): `assuntos.pares` → `material.ler` só nos tópicos em que o nome não
basta → `assuntos.avaliar` com todos os pares de uma vez. `mesmo` tira uma linha da agenda da pessoa: na dúvida, `parte`.

**Investigar um problema do app** (v19.320.0, `docs/registros-comandos.js`): `registros.resumo` → o problema com
`aconteceNaVersaoAtual: true` → `registros.listar` com `perto: <id>`, que traz o que houve antes e depois, na ordem. Cada evento é
`{ id, quando, nivel, assuntos, origem, tipo, mensagem, detalhe, versao, sessao, vezes?, primeiraVez? }`: `quando` é a hora local com
o fuso, `sessao` é uma abertura do app e `nivel` é `erro`, `aviso`, `info` ou `detalhe`. O registro tem limite: antes de concluir que
algo nunca aconteceu, veja `guarda` no resumo. `conexaoDoClaude`, no resumo, diz a versão do conector (o programa que liga o agente ao
app), se há uma mais nova, as que já passaram por este aparelho e, em `conexoes`, as 10 últimas conexões, com leituras, propostas,
erros por código e quedas (`docs/registro-ia.js`). E-mail, CPF, telefone e chaves saem mascarados.

Corrigir um edital pelo documento oficial: `edital.ler` → comparar com o PDF → `edital.ajustar` só com o que muda:
```js
await eac.executar("edital.ajustar", { fonte: "Edital 1/2026, itens 2.1 e 12", ficha: { salario: "R$ 22.921,71" },
  discursiva: { pontos: 60, objetiva: 220, minimo: "50%", linhas: "20-30", corrigida: 120, disciplinas: ["Direito Tributário"] } })
```
`vale` é `"24p"` (pontos), `"10q"` (questões) ou `1` a `5`, a mesma medida em todas. A discursiva entra inteira ou não entra.

**Tópicos, ramos, virada e pastas** (v19.342.0, `docs/topicos-comandos.js`, `docs/pastas-comandos.js`).
- `topicos.listar` → comparar com o documento → `edital.topicos` só com o que muda. Tópico que muda de nome leva o progresso, o diário,
  o resumo, os cartões, as leis, os julgados, as questões e os vínculos; se outro edital também o tem, o material fica no nome antigo e
  os dois nomes são ligados. Tópico que sai deixa tudo guardado. Para mudar o nome, use `mudar`, nunca tirar e incluir.
- Em `ramos.definir`, o ramo que não vier sai do tópico. Ramo com nome novo e sem `era` é outro ramo: o que era do antigo não vai.
- O edital previsto foi publicado: `eac.simular("edital.virar")` compara sem mudar nada (`ficam`, `mudam`, `novos`, `saem`, `daPessoa` com o
  destino de cada coisa, `fichaDiferente`). O que mudou de nome vai no fim do texto, em `= Disciplina :: Tópico => Disciplina :: Tópico`. Na
  virada fica a ficha da pessoa; o que estiver em `fichaDiferente` proponha depois, com `edital.ajustar`.
- A pasta de um edital é automática: para a lei entrar nela, ligue a lei a um tópico (`leis.ligar`).

Fora desta lista **de propósito**: aceitar propostas, apagar de vez, restaurar backup, registrar estudo ou responder
questão no lugar da pessoa, chaves de API e configurações. **Texto de lei não se digita nem se resume de memória**:
`leis.faltantes` diz qual falta, `leis.incluir` leva o nome e o endereço da página oficial ao painel (não há argumento para o
texto), a pessoa entrega o arquivo ali, e o app lê, limpa, confere e liga aos tópicos (`docs/lei-etapas.js`).

### Os formatos de texto (o protocolo com a IA)

O app já conversa com IA por texto; os comandos usam os mesmos formatos.

Cartões (bancada e material):
```
Pergunta :: Resposta :: tags
A capital da França é {{c1::Paris}}. :: Observação :: geografia
@ Título no topo do cartão      (linha acima do cartão)
+ Explicação "Saiba mais"       (linha abaixo do cartão)
```

Questões (`questoes.adicionar`):
```
? CE :: FGV :: A anterioridade nonagesimal se aplica ao imposto de renda.
= E :: O IR é exceção à noventena.

? ME :: CEBRASPE :: Qual tributo ...?
A) ...
B) ...
= B :: comentário
```

Edital (os dados mudam por `edital.ajustar`, os tópicos por `edital.topicos` e os ramos por `ramos.definir`):
```
# Nome do concurso | prova: 2027-03-14 | horas: 20
@ Disciplina :: 10q
+ Tópico :: 5
++ Ramo :: 3
```

### A chave de um tópico

Tudo que é "do tópico" (material, questões, diário) se liga pela chave `disciplina›tópico` em minúsculas
(`matChave(d, t)` em `material.js`). `topicos.listar` devolve a chave pronta; use os nomes exatamente como ele dá.

---

## Parte 2 — Mexer no código

### Rodar os testes

```
node tests/rodar.js
```

Sem dependências (o DOM é simulado à mão em `tests/fumaca.js`). Tem de terminar em **"Tudo certo"**. Leva alguns
minutos. Teste novo: crie `tests/<nome>.js` exportando `testes()` (devolve a lista de falhas) e registre em
`tests/rodar.js` — a linha `const xP = await comVigia(...)`, o `xP`/`xT` no `Promise.all` e uma linha na lista de
extras. Para rodar só alguns: `node tests/um.js mcp-conversas extensao`.

O GitHub roda a suíte inteira a cada push na `main` e em cada pull request, e os testes do conector também no Windows e no
Mac (`.github/workflows/testes.yml`). Lá o computador está **em inglês e em UTC**: teste não supõe o idioma, o fuso nem o dia
da semana (a data da tela é "24/12" aqui e "12/24" lá). O que falhou aparece como anotação da rodada, sem precisar de login.

Para um teste de interface, `rodar({ lojaInicial })` de `fumaca.js` carrega o app inteiro e devolve `{ api, janela,
doc }`. Ele **não** roda a inicialização do `index.html`: chame o que precisar (`api.matIniciar()`,
`api.edIniciar()`, `api.hubIniciar()`…). Se o teste tirar cópia de backup, injete uma loja em memória com
`api.bkAntesLojaDefinir(...)`.

O programa de desktop tem teste próprio, com a janela de verdade (`python tests/desktop.py`; no GitHub, roda no Windows). O navegador
guarda os dados por endereço: não mude `PORTA_LOCAL` nem volte ao modo privado em `src/easyankicards/app.py`. Para saber se o
app abriu, não pergunte pela capa da abertura: ela some 0,4 s depois.

### Como o app é montado

- PWA estática em `docs/`, publicada pelo GitHub Pages. Sem bundler: o `index.html` carrega ~100 `<script>` clássicos,
  em ordem, e tudo vive no escopo global. O desktop é uma janela (pywebview) que carrega a mesma pasta.
- Os dados ficam **só no navegador**: chaves `eac_*` no localStorage e bancos no IndexedDB (questões, leis, julgados…).
  Não há servidor.
- Lógica separada da tela, quase sempre em pares: `edital.js` / `edital-ui.js`, `lei-seca.js` / `lei-ui.js`,
  `questoes.js` / `questoes-ui.js`, `parser.js` / `app.js`. Função de negócio não lê campo de tela.
- Cada arquivo abre com "MAPA DO ARQUIVO" e "REGRAS DE OURO". Leia antes de mexer.

### Regras que os testes cobram

1. **Versão em três lugares, juntos**: `VERSAO` em `docs/app.js`, `CACHE` e `SW_VERSION` em `docs/sw.js`, e o
   `aberturaVersao` no `docs/index.html`. Mensagem de commit: `19.280.0: o que mudou`.
2. **Script novo** no `index.html` também entra no `SHELL` do `sw.js` (senão o app quebra offline) e no `ARQUIVOS` de
   `tests/fumaca.js`.
3. **Todo texto visível** vem de `docs/i18n.js`, com a mesma chave em `pt` e em `en` (há teste de paridade).
4. **Backup**: chave nova de dados entra em `BK_CHAVES` (`backup.js`). A chave da IA (`eac_chave_gemini`) fica **fora**
   do backup, de propósito; não a coloque lá. Também valem só para o aparelho o jeito de pedir (`eac_pia_jeito`), o aceite do
   aviso do Google (`eac_pia_gemini_ok`), a lista de pedidos (`eac_pedidos`) e tudo o que começa com `eac_mcp_` (a conexão com o
   Claude) e as dicas já vistas de "Para conferir" (`eac_est_dicas`). Nenhuma chave vai para o registro.
   A comparação entre backups (`backup-comparar.js`) trata toda chave nova como trabalho da pessoa. Se ela muda sozinha, ponha em
   `BKC_SOZINHAS`, ou dois aparelhos iguais vão parecer diferentes; se é uma lista de itens sem `id`, diga em `BKC_QUEM` os campos
   que identificam cada um; se é uma escolha que vale inteira, e não itens para somar (o que está escondido da agenda), ponha em
   `BKC_ESCOLHAS`.
   Quem regrava o app inteiro usa `bkGravarConferido`, que confere e desfaz. Gaveta nova no IndexedDB abre por `idbGuardaComecar`,
   avisa a gravação recusada com `idbGuardaRecusou` e entra em `bkAguardarGravacoes`: sem isso, o app não sabe que não salvou.
5. **Nada se perde em silêncio**: correção que apagaria cartão, "Saiba mais" ou etiqueta é cancelada (invariantes
   I1–I6). Antes de uma mudança grande nos dados, o app guarda uma cópia (`bkGuardarAntes`).
6. **A extensão do Claude em dia**: mudou `docs/mcp/eac-mcp.js`, `docs/icon-512.png` ou a definição de um comando (nome, título,
   descrição, esquema)? Rode `node scripts/extensao.js` e inclua `docs/mcp/easyankicards.mcpb` no commit.
   `tests/extensao.js` reprova enquanto ela estiver velha. A versão do programa e o `PM_PROG` de `docs/ponte-mcp.js` andam
   juntos; `PM_MIN` só sobe quando o programa antigo deixa de servir, porque aí a pessoa é avisada para instalar de novo.

7. **Juntar dois backups** (`backup-juntar.js`; as garantias e o modo de juntar cada coisa estão no cabeçalho). O resultado parte do
   que o app tem e só ganha; antes de gravar, `bkjConferir` relê tudo, item por item, e recusa se algo daqui sumiu ou mudou sem a
   janela dizer. Não afrouxe a prova para um caso passar: conserte a junção.
   - Chave nova: o que é estado de um dia vai em `BKJ_POR_DATA` (vale o mais novo, inteiro); o que soma, em `BKJ_SOMAM`; o texto que
     a pessoa deve escolher, em `BKJ_PERGUNTA`.
   - O backup leva, fora de `dados`: `aparelho`; `aparelho_id`, o código que diz se um arquivo com o meu nome é meu
     (`backup-aparelhos.js`); `linhagem`, os arquivos de onde este app já veio; `descartados`, o que já foi visto e
     não ficou igual aqui; `desfeitos`, o que um restauro desfez. A cópia de partida (`bkcBase`) nunca é mais nova que o arquivo do
     outro nem uma cópia desfeita: com a base errada, o que o outro fez pareceria apagado aqui.
   - A hora do arquivo (`gerado`) vem de `bkaRelogio()`. Nos backups de antes da 19.335.0 a origem só existe no registro ("chaves, de
     <hora> · <nome>", que `bkcRestaurosDoRegistro` lê). Hoje o registro de um restauro diz "do arquivo de", de propósito: a origem
     já vai na `linhagem`, e o texto não pode ser lido como uma segunda.
   - No edital, `planoEm` é quando o plano mudou, e `tocado` é o último uso (abrir já conta). Para saber qual plano é o mais novo, use
     `planoEm`.
   - Mexeu aqui? Rode também `node tests/juntar-sorteio.js 5000 [semente]`: dois aparelhos trabalham ao acaso e se juntam, e a
     conferência não usa o motor.

8. **Fechar uma pergunta não é escolher.** Esc, toque fora e o voltar do celular respondem `false` em `uiEscolha` e `uiConfirm`.
   Compare a resposta com os valores que você ofereceu (`if (r !== "continuar" && r !== "recomecar") return;`) e nunca deixe o
   resto cair na opção que apaga: era assim que a rodada de questões sumia. As teclas dos avisos ficam num lugar só, `_uiTecla`
   (`app.js`); não ligue outro Enter ou Esc para eles. Quem cobra: `tests/avisos-teclado.js` e `tests/rodada-nao-some.js`.

9. **Tirar a questão da tela passa por `qsUiSairDaQuestao`** (`questoes-ui.js`), seja por botão, tecla ou menu: é ela que
   pergunta do desenho por guardar. Caminho novo entra na lista do bloco R8 de `tests/rascunho.js`.

10. **Conta que se repete na mesma tela passa por `daPintura`** (`edital.js`). Quem desenha (`hubRender`, `hubPintarAgenda`, `edRender`,
   `matRender`, `fdTrocaPintar`) roda dentro de `naPintura`; ali dentro, `lerEdital`, `qsContarDoTopico` e `vkAcervoDoTopico` fazem a conta
   uma vez, e tudo some no fim do desenho. O que vem de lá é compartilhado: copie antes de alterar. Tela nova que lista tópicos entra em
   `naPintura`. Quem cobra: `tests/desempenho.js`.

### Adicionar um comando

1. Se a lógica só existe dentro de um clique, tire-a de lá primeiro para uma função de negócio (foi o que aconteceu com
   `bancadaAnexar`, que saiu de `colarMaisTexto`). O comando chama essa função; a tela também. Nunca copie lógica.
2. Registre em `docs/comandos.js` com `eacComando(nome, { titulo, descricao, esquema, altera, tipo, simular, conferir,
   aplicar, desfazer })`. `titulo` é obrigatório e é para a pessoa: "Ver…" ou "Ler…" para quem só lê, "Propor…" para quem
   propõe. Comando de leitura que grava algo no app (a fila de pedidos, "lida") leva `mexe: true`. `simular` devolve `{ resumo, planos: [{ titulo, onde, itens, dados }] }` ou recusa
   (`{ recusa: "motivo" }`); `conferir` diz se o item ainda vale na hora do aceite; `aplicar` devolve o recibo que
   `desfazer` usa. Cada item tem `antes` e `depois`, e `forma` diz como a esteira o desenha (quem não é
   "como era / como fica" registra o próprio desenho em `estDesenhos`). `precisa(p)` põe o item em "Precisa de você";
   `umaAUma: true` o deixa fora do aceite em lote; `liso: true` no item mostra o "como fica" sem marcar diferenças; `rodape(p, item)` devolve um botão para o pé do item, que abre a janela onde a pessoa
   decide com mais opções.
3. Nome de comando é contrato: não renomeie; crie um novo.
4. Mensagens novas em `i18n.js` (pt e en), teste em `tests/comandos.js` e `tests/esteira.js`, uma linha na tabela acima e
   `node scripts/extensao.js`.

### Próximos passos possíveis (ainda não feitos)

- Uma "pasta de pedidos" na pasta do backup automático, para uma IA de fora deixar pedidos que o app aplica ao abrir.
- Links diretos (`#cmd=...`) que abrem o app já num comando, com confirmação.
- Expor os mesmos comandos pelo WebMCP do Chrome quando ele sair da fase experimental.
