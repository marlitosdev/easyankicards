# Plano — Agentes de IA que trabalham no app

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

### Etapa 3 · Leis que faltam

| Comando | O que faz |
|---|---|
| `leis.analisar` | Lê o arquivo e diz nome, artigos, falhas de numeração, se já existe e qual falta atende |
| `leis.incluir` | Propõe a lei lida do arquivo e a ligação aos tópicos que a citam |
| `leis.dispensar` | Propõe marcar como desnecessária, com motivo |

A proposta nasce com alerta quando: o nome não bate com a lei pedida, há salto grave de numeração, há artigo
repetido, a lei já existe, ou o endereço não é oficial.
**Na tela:** "📥 Arquivos para incluir" na Biblioteca de leis, aceitando vários arquivos de uma vez. Serve para o
agente e para você.

### Etapa 4 · Organizar o resto

`pastas.criar`, `ramos.definir`, `vinculos.sugerir`, `vinculos.confirmar`, `edital.comparar` e `edital.virar`.

### Etapa 5 · Agente trabalhando sem a tela (decidir depois)

Uma pasta de pedidos ao lado do backup automático: o agente deixa os arquivos, o app mostra ao abrir e você aceita. Só
vale a pena se o uso pelo navegador se mostrar limitado.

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
