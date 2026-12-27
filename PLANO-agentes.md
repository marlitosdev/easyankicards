# Plano — Agentes de IA que trabalham no app

> **Situação em 27/12/2026, conferida no código da 19.342.0.** Etapas 1, 3 e 4 prontas; a 2 em parte; a 5 é futuro.
>
> | parte | situação | onde, ou o que falta |
> |---|---|---|
> | Etapa 1 a esteira | **feito** | 19.295.0 |
> | Etapa 2 cartões | feito de outro jeito | os quatro comandos desenhados não existem; o trabalho é feito por `pedidos.*`, `plano.diagnostico`, `cobertura.edital` e os comandos que propõem |
> | Etapa 3 leis por etapas | **feito** | 19.297.0 |
> | Etapa 4 organizar o resto | **feito** | dados do edital (19.301.0), assuntos repetidos (19.324.0) e, na 19.342.0, tópicos do edital, ramos, virada e pastas |
> | Etapa 5 agente sem a tela, num servidor | futuro |  |
>
> O texto abaixo é o desenho original e fica como histórico: onde ele diz "hoje", leia "quando o plano foi escrito".

Objetivo: um agente cria os cartões, inclui as leis que faltam no edital e organiza o material. **Nenhuma tela, botão
ou fluxo atual sai do app.** O agente passa a usar as mesmas funções que os botões já usam.

Situação medida em 18/12/2026, na versão 19.294.0, sobre uma cópia do backup do dia (só leitura, antes da virada da
Receita). **A Etapa 1 está feita na 19.295.0**; a seção 3 conta como ficou.

---

## 1. O que existia antes da Etapa 1

A camada `window.eac` (`docs/comandos.js`) tem **10 comandos**: 7 leem e 3 escrevem (`cartoes.anexar`,
`material.anexarCartoes`, `questoes.adicionar`). O desenho é bom e fica: descrição, conferência dos argumentos,
simulação, cópia de antes, fila de uma escrita por vez e registro.

| Objetivo | Dá para fazer hoje? | O que falta |
|---|---|---|
| Criar cartões | Em parte | Saber quais tópicos precisam, receber o pedido no padrão do app, etiquetar, recusar repetido |
| Incluir as leis que faltam | Não | O agente não vê a lista de leis nem a do que falta, e não há comando de inclusão |
| Organizar o material | Não | Nenhum comando move, junta, liga ou cria ramos |

### O tamanho do trabalho

| Edital | Tópicos | Sem resumo, cartão nem questão | Leis que faltam |
|---|---|---|---|
| TCE-PE | 232 | 223 | 8 |
| ISS Caruaru | 133 | 97 | 3 |
| SEFAZ Alagoas | 533 | 532 | 5 |
| TJ PB | 125 | 125 | 36 |
| Receita Federal | 260 | 259 | 8 |
| OAB (pré-edital) | 137 | 137 | 7 |

- São 67 faltas de lei, 59 distintas pela identificação do app. Ainda há nomes diferentes para a mesma lei (no TJ PB,
  "Lei 10826" e "Estatuto do Desarmamento"), então o número real é menor.
- A biblioteca de cartões tem 83 grupos de cartões repetidos para resolver.
- 14 das 31 leis estão sem o endereço da fonte.

### Quatro problemas da camada antiga (resolvidos na 19.295.0)

1. **O ponto de volta se perde.** O app guarda só as 3 últimas cópias (`BK_ANTES_MAX = 3`, em `backup.js`) e cada
   comando tira uma. No teste, o 4º comando seguido já tinha apagado a cópia de antes do agente começar.
2. **Cartão repetido entra.** O mesmo texto enviado 5 vezes ao mesmo tópico virou 10 cartões. A tela "Salvar no
   material" recusa repetidos; o comando não.
3. **Cartão entra sem etiqueta** de disciplina, tópico e concurso, que o fluxo "Preparar o tópico" põe.
4. **Cada comando copia o app inteiro** (11 MB). Na simulação em Node foram cerca de 5 s por comando. No navegador o
   tempo precisa ser medido, mas o desperdício é o mesmo.

---

## 2. As funções que já existem e viram comando

### Servem como estão (não dependem da tela)

| Função | Para que serve ao agente |
|---|---|
| `ledModelo`, `ledDispensadas`, `ledDispensar` | O que falta de lei em cada edital, com os tópicos que a citam |
| `lvPendencias`, `lvLigarVarios`, `leiLigar`, `leiDesligar` | Ligar leis aos tópicos |
| `leisLista`, `leiArtigos`, `leiIdentificar`, `leiAcharIgual`, `leiDiagnosticarLei` | Ler a biblioteca e conferir um texto de lei |
| `prepPedido`, `prepLerResposta`, `prepGravar`, `prepDesfazer` | Resumo, questões e cartões de um tópico, com ramos, etiquetas e desfazer |
| `clTopicosDaLei`, `clArtigos`, `clLotes`, `clPrompt`, `clConferirResposta` | Cartões de uma lei, por lote de artigos |
| `covDoEdital`, `covLeiMapa` | Onde faltam cartões, por tópico e por artigo |
| `cqLerBiblioteca`, `cqAgrupar`, `cqResolverLote`, `cqDesfazerLote` | Juntar repetidos, levando o que é só do outro e mandando a sobra à lixeira |
| `gerCriarPasta`, `gerPrevisaoMover`, `gerMover`, `gerMoverGrupos` | Pastas e mudança de cartões, com prévia e desfazer |
| `ramAplicar`, `ramProblemas`, `vkSugeridos`, `vkSugConfirmar` | Ramos do tópico e vínculos entre editais |
| `preCabecalhoVirada`, `preComparar` | Comparar o edital publicado com o previsto |

### Precisam sair de dentro da tela primeiro

| Hoje | Ajuste |
|---|---|
| `leiGravar` (`lei-ui.js`) lê o campo, abre janelas e grava | Separar a análise (`leiAnalisarInclusao`) e a gravação (`leiIncluirAnalisada`). A tela passa a chamar as duas e continua igual |
| `matCartoesLer` (`material.js`) lê `#mcTexto` para achar repetidos | Separar `matCartoesNovos(chave, texto)` |
| `ceConferir` (`cartao-elevar.js`) depende do objetivo escolhido na tela | Receber o objetivo como argumento |
| `vrAplicar` (`edital-ui.js`) mistura janela e gravação | Separar `viradaAplicar(plano)` |

### Precisam ser criadas

- ~~Trabalho com uma cópia e um desfazer só~~ e ~~tela "Agentes"~~: a esteira faz as duas coisas (19.295.0).
- **Fila do que fazer**: a lista do que mais rende agora.
- **Caixa de entrada de arquivos de lei** para o agente.

---

## 3. A esteira (19.295.0) e as regras de segurança

O comando da IA **não grava**: deixa uma proposta na **esteira**. Você vê, por tipo de alteração, **como era** e **como
fica** cada item; marca o que entra, ajusta se quiser, aceita ou recusa. Só o seu aceite muda o material.

**Na tela:** botão "📥 N para conferir" no topo do app.

| Tipo | Como era | Como fica |
|---|---|---|
| Cartões novos | Não existia, ou o parecido que você já tem | O cartão com as etiquetas do tópico |
| Cartões reescritos | O cartão atual | O novo, com o que mudou em destaque |
| Repetidos para juntar | Todos os do grupo | O que fica, já com o que só os outros tinham |
| Mudança de lugar | O tópico atual | O tópico de destino |
| Resumos | O trecho atual | O trecho novo |
| Questões | Não existia, ou a parecida | A questão com gabarito |
| Leis nos tópicos | As leis ligadas | As leis ligadas mais a nova |

- **Alerta nasce desmarcado:** parecido com um que você já tem, resposta diferente, reescrita que perde conteúdo ou
  marcação, tópico fora dos editais, cartão que sai de outro tópico. "Aceitar tudo sem alerta" não leva as propostas com alerta.
- **O original mudou depois da proposta:** o item não entra, e a tela diz por quê.
- **Uma cópia completa por conferência** e um recibo por proposta: "↶ Desfazer", em Decididas, devolve só o que ela
  mudou. Se algo mudou depois, avisa e não passa por cima.
- **"🔎 Procurar o que arrumar"** põe na esteira, sem IA, os repetidos e as leis citadas e não ligadas. Na cópia de
  18/12: 70 grupos de repetidos e 79 ligações de lei.
- **As pendentes vão no backup** e voltam com ele, inclusive em outro aparelho. As decididas ficam no aparelho: o que foi
  aceito já está no material.
- **Fora do alcance da IA:** aceitar propostas, apagar de vez, restaurar backup, chaves, configurações, registrar estudo
  e responder questão. As estatísticas só orientam bem se o registro for seu.
- **O texto da lei nunca é digitado pela IA.** Ela aponta a que falta; o app lê o arquivo oficial.
- Limite honesto: um agente com acesso à página poderia contornar a camada. Estas regras protegem contra erro, não
  contra um agente mal-intencionado.

---

## 4. As etapas

Cada etapa é uma versão, com testes e sabotagem, e pode ser usada sozinha. Tudo o que muda dados passa pela esteira.

### Etapa 1 · A esteira — FEITA (19.295.0)

- Comandos que propõem: `cartoes.anexar`, `material.anexarCartoes`, `cartoes.editar`, `cartoes.mover`,
  `cartoes.juntarRepetidos`, `resumo.escrever`, `questoes.adicionar`, `leis.ligar`.
- Comandos de consulta novos: `cobertura.edital`, `cartoes.listar`, `leis.listar`, `leis.faltantes`, `esteira.listar`.
- **19.296.0:** "🤖 Pedir à IA" leva à esteira também a resposta de uma IA de fora do app (ver `PLANO-mostrar-comandos.md`).
- Corrigido no caminho: o app tratava como repetidos os incisos diferentes de um mesmo artigo (12 de 83 grupos). Valia
  também para a tela "Cartões repetidos".

### Etapa 2 · Cartões

| Comando | O que faz |
|---|---|
| `topico.pedido` | Devolve o pedido do app para o tópico, com ramos, leis ligadas e perguntas que já existem |
| `topico.preparar` | Grava resumo, questões e cartões de uma resposta, com etiquetas e sem repetir |
| `cartoes.pedidoDaLei` / `cartoes.daLei` | O mesmo, por lote de artigos; acusa o artigo que ficou sem cartão |
| `topicos.sugerir` | Os próximos tópicos por data da prova, peso e falta de material |

**Na tela:** tudo chega à esteira, agrupado pelo nome do trabalho.

### Etapa 3 · Leis por etapas e "precisa de você" — FEITA (19.297.0)

**Como ficou**, e o que mudou em relação ao desenho abaixo:

- **Onde fica:** no botão "📥 N para conferir · 🙋 N" do topo. "🙋 Precisa de você" é o primeiro grupo. A lei que falta entra
  por "🤖 Pedir à IA › 📜 Leis que faltam", ou pelo botão "📥 Incluir pelo painel (N)" nas Leis do edital.
- **Quatro passos, e não cinco:** arquivo oficial → o app lê e limpa → você confere → incluída e ligada.
- **O arquivo é sempre entregue por você.** A IA dá só o endereço da página. Um botão recebe vários arquivos de uma vez, e
  cada um vai para a lei que ele é.
- **Trabalho não virou uma ficha à parte.** Cada item leva o nome do `trabalho` e a `etapa`, e `trabalhos.listar` soma tudo.
  Assim não há segunda lista para cuidar, e `trabalho.abrir` ficou desnecessário.
- **Muita decisão, pouca rolagem:** grupos que dobram, seis propostas por vez, só uma aberta, "Uma por vez" (uma decisão na
  tela) e "Deixar para depois".
- **Texto rápido:** "📋 Copiar as decisões" copia o que falta decidir, numerado; o 📋 de cada item copia só ele, com detalhe.
- **Ficou de fora:** a IA opinar nas linhas duvidosas (a pessoa decide, ou usa "Fazer eu mesmo", que tem a ajuda da IA); e as
  leis que alteram outra, que continuam no leitor de leis.

**19.299.0 · o endereço oficial sem IA.** `docs/leis-planalto.js` guarda a página do Planalto de 193 normas federais, cada uma
aberta e conferida (número e ano no título) em 18/12/2026. A lei conhecida chega ao painel com "Abrir www.planalto.gov.br", e
o pedido à IA leva só as outras. Na cópia de 18/12, 50 das 66 faltas já têm endereço. Lei citada pelo nome e pelo número é um pedido só. Lei estadual, municipal, de tribunal ou
de outro ano não recebe endereço: fica a busca, restrita a sites oficiais. `leis.faltantes` devolve `enderecoOficial`.
O app não consegue baixar a página: o Planalto não libera a leitura por outro site.

**O desenho original:**

**O que muda na ideia.** Hoje o painel só guarda propostas prontas. Passa a guardar três coisas, na mesma lista:

| No painel | O que é | O que você faz |
|---|---|---|
| 📥 **Proposta** (já existe) | Está pronto: como era e como fica | Aceita, ajusta ou recusa |
| 🙋 **Precisa de você** (novo) | A IA ou o app parou e não deve adivinhar | Escolhe, escreve, entrega o arquivo ou assume |
| ⏳ **Trabalho** (novo) | Uma tarefa de várias etapas, e em qual está | Acompanha, pausa ou cancela |

**Onde aparece:** no mesmo botão "📥 N para conferir" do topo. "Precisa de você" vem primeiro na lista, porque há um
trabalho parado esperando por ele.

```
 📥 Esteira: o que a IA propõe
 [Para conferir 6]  [🙋 Precisa de você 2]  [Decididas]

 🙋 Lei 5.810/1994 · TJ PB 2026                    etapa 1 de 5
    Achei dois arquivos e não sei qual usar.
    O que já fiz: procurei no Planalto e no site da Assembleia.
    ○ Texto atualizado até 2024     ○ Texto original de 1994
    [Enviar outro arquivo]  [Responder por escrito]
    [✓ Responder e continuar]   [Assumir eu mesmo]   [Deixar para depois]
```

#### As cinco etapas de uma lei

| Etapa | Quem faz | Fica pendente para você quando |
|---|---|---|
| 1. Achar o arquivo oficial | A IA traz o endereço ou o arquivo | Não achou, há duas versões, o site pede login ou o endereço não é oficial |
| 2. Ler e identificar | O app | O nome não bate com a lei pedida, não há número, ou a lei já existe |
| 3. Conferir o texto | O app limpa; a IA opina só nas dúvidas | Há linha duvidosa, artigo repetido sem sugestão ou salto grave de numeração |
| 4. Incluir | **Você aceita** | Sempre: nome, artigos, anexos, começo e fim do texto, o que foi limpo |
| 5. Ligar aos tópicos e às leis que alteram | O app propõe | Sempre, e pode ir junto com o aceite da etapa 4 |

- **O texto da lei nunca é digitado pela IA.** Ela entrega o endereço ou o arquivo; o app lê. O navegador não deixa o
  app baixar sozinho uma página do Planalto: quem usa só copiar e colar abre o link, salva e solta o arquivo no item.
- **"Assumir eu mesmo"** abre a tela que já existe ("Incluir lei", limpeza, repetidos) com o arquivo carregado e na etapa
  em que parou. Nenhuma tela sai do app.
- **Ajustar:** nome, apelido e tópicos se corrigem no próprio item.

**Medido com 4 leis reais do acervo de teste** (duas do Planalto, uma do LegisWeb e um PDF): o app limpou 195 pontos, com 16 de dúvida,
e nenhum artigo repetido ficou sem sugestão nem houve salto grave de numeração. Cada lei levou menos de 1 segundo. Ou
seja, as etapas 2 e 3 andam quase sozinhas; o trabalho humano fica na 1 e na 4. Com leis estaduais e municipais em PDF
ruim, é de esperar mais paradas.

**O tamanho do trabalho:** 56 leis faltando nos 4 editais em andamento (TJ PB 36, Receita 8, OAB 7, SEFAZ 5).

#### Os comandos

| Comando | O que faz |
|---|---|
| `trabalho.abrir` / `trabalhos.listar` | Começa um trabalho com etapas; lista o que está aberto, para outro agente retomar |
| `ajuda.pedir` | Deixa a pergunta: o que tentou, o que precisa, opções, e se aceita texto, arquivo ou endereço |
| `ajuda.ler` | Devolve as respostas ainda não usadas, e o trabalho continua dali |
| `leis.analisar` | Etapas 2 e 3: nome, artigos, dúvidas, se já existe e qual falta atende |
| `leis.incluir` | Etapa 4: a proposta com o texto lido do arquivo e os tópicos |
| `leis.dispensar` | Propõe marcar como desnecessária, com motivo |

#### O que precisa mudar no código

1. `leiGravar` mistura decidir com abrir janela: em quatro pontos (linha única, limpeza, repetidos e "já existe") ela para
   e abre uma tela. Separar em "analisar" (devolve as decisões) e "gravar" (recebe as decisões). As telas passam a usar as
   mesmas duas funções, com um teste que compara o resultado antes e depois.
2. O texto da lei pendente fica guardado à parte da lista (uma lei pode passar de 300 mil letras) e vai no backup.
3. Limites: 1 pergunta por etapa, 20 trabalhos abertos, e a pergunta repetida não entra de novo.

### Etapa 4 · Organizar o resto

`pastas.criar`, `ramos.definir`, `vinculos.sugerir`, `vinculos.confirmar`, `edital.comparar` e `edital.virar`.

#### Dados do edital: feito na 19.301.0

`edital.ler` e `edital.ajustar` (ficha, pontos, notas mínimas e discursiva), com a fonte obrigatória e o grupo "Dados do
edital" no painel. Na virada, onde a ficha da pessoa e o edital publicado discordam, a diferença vai ao painel. A simulação de
qualquer comando passou a mostrar cada item.

#### Tópicos, ramos, virada e pastas: feito na 19.342.0

`edital.topicos`, `ramos.definir`, `edital.virar`, `pastas.listar`, `pastas.criar` e `pastas.guardar`. O que mudou em relação ao desenho:

- `edital.comparar` não existe: `eac.simular("edital.virar")` já compara e não muda nada.
- `vinculos.sugerir` e `vinculos.confirmar` são `assuntos.pares` e `assuntos.avaliar` (19.324.0).
- Tópicos, ramos e virada são do tipo `edital`: agente novo só propõe depois que a pessoa libera. Pastas são um tipo novo, `pasta`, liberado.
- A virada entra inteira ou não entra. Quem quer escolher outro destino para o que é seu abre, do próprio item, a janela da virada.

#### O que mais cabe no painel (levantado no código em 18/12/2026)

Critério: entra o que **pode esperar**, tem **como era e como fica** e hoje obriga a decidir tudo na hora, numa janela.

| Ordem | Onde está hoje | O que iria para o painel | No seu material hoje |
|---|---|---|---|
| 1 | Leis do edital | As que faltam: **feito na 19.297.0** | 56 |
| 2 | "Vínculos sugeridos" entre editais | Cada par "é o mesmo assunto?", com aceite em lote | 22 |
| 3 | Conferir a resposta da IA: "Preparar o tópico", "Melhorar cartões", questões, resumo, jurisprudência | Um botão "Deixar para depois" que manda a conferência ao painel. Não achei, nessas telas, nada que guarde a conferência se o app for fechado no meio | a cada uso |
| 4 | Virar o edital | Os tópicos sem destino certo (o material que ficaria sem tópico); o resto da virada continua na tela dela | 0 |
| 5 | Incluir e atualizar lei | Lei que altera parada na fila, alteração nova apontada pela vigência, lei com nome divergente, duas leis iguais | 0 |
| 6 | Jurisprudência | Julgado escrito de memória ou com campo a conferir | 1 |
| 7 | Ramos do tópico | Divisão sugerida e questões sem ramo | 0 |

Cartões repetidos (70 grupos) e leis citadas sem ligação já estão no painel desde a 19.295.0.

**Não deve ir para o painel:**

- O que é estudo: a revisão do dia, a nota do cartão, responder questão, o que fica fora da agenda.
- O que precisa de resposta imediata: restaurar backup, aviso de perda de dados, apagar.
- A escolha de 1 clique que já se resolve onde está.

Cuidado: painel com tudo vira outra lista que ninguém abre. Por isso ele agrupa por trabalho, põe "Precisa de você" no
topo e mantém o número do botão só com o que espera decisão.

### Etapa 5 · Agente trabalhando sem a tela (futuro: o app num servidor)

Objetivo declarado em 18/12/2026, **para o futuro**: o app hospedado num servidor, operado a distância por agentes ou por
você. Não se constrói agora. O que se faz agora é não criar nada que precise ser refeito:

| Regra desde já | Por que serve ao servidor | Situação |
|---|---|---|
| Comando recebe e devolve só dados (JSON), sem depender de janela | O mesmo comando vira chamada remota (API ou MCP) | Feito, inclusive nas leis |
| Proposta guarda a marca do original e confere antes de gravar | Duas pontas mexendo no mesmo cartão não se atropelam | Feito |
| Decidir duas vezes o mesmo item não faz nada na segunda | Rede falha e repete pedidos | Feito |
| Quem aceita é a pessoa, nunca o agente | No servidor, isso vira permissão de conta | Feito como regra do app |
| Todo item diz quem criou, quem decidiu, em que aparelho e quando | Auditoria, e mais de um agente | Aparelho e hora: feito. Qual agente propôs: feito na 19.313.0, pelo nome que ele declara; a garantia de quem é só vem com login |
| Trabalho guarda a etapa e pode ser retomado por outro | O agente cai ou troca, e nada recomeça | Feito (`trabalhos.listar`, `ajuda.ler`) |

O que o servidor traz e hoje não existe: agente trabalhando com o app fechado, o mesmo material em todos os aparelhos e
aviso no celular quando algo precisa de você. O que ele exige, e por isso é decisão à parte: login, banco de dados,
cópia de segurança do servidor, regra para quando o aparelho estiver sem internet, custo mensal e cuidado com dados
pessoais (LGPD). O app de hoje é um site estático no GitHub Pages, que não guarda nada.

---

## 5. Como seria usar

Você diz ao agente: *"prepare os 5 tópicos mais importantes da Receita"*. Ele:

1. chama `cobertura.edital` e escolhe os 5 de maior peso sem cartões;
2. para cada um, lê o material, escreve os cartões e manda à esteira, com o motivo e a fonte;
3. o app avisa: "📥 5 para conferir";
4. você confere, desmarca o que não quer e aceita; o agente vê o que foi recusado e não repete.

**Condição importante:** os dados moram no navegador onde você usa o app. O agente precisa trabalhar nesse mesmo
navegador; em outro, ele abre um app vazio.

---

## 6. Ordem de uso recomendada

A SEFAZ Alagoas é em 2 dias: nada disto a ajuda. O primeiro uso deve ser o **TJ PB** (24/01/2027, 36 leis faltando e
nenhum tópico com material) e depois a **Receita Federal** (21/03/2027).

Comece pequeno: 5 tópicos, com conferência de todos os cartões, antes de liberar lotes maiores.

## 7. Como saber que nada se perdeu

- A suíte inteira continua passando; os fluxos de incluir lei, salvar cartão e virar edital ganham um teste que compara
  o resultado antes e depois da separação.
- Cada comando novo tem teste de simular sem mudar, recusar, aplicar e desfazer.
- Na 19.295.0, com a cópia de 18/12: 23 propostas aceitas e depois desfeitas, e o material voltou idêntico.
- Conferência no navegador com uma cópia do backup real, medindo o tempo por comando.
