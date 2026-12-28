# EasyAnkiCards · by MarlitosDev

**Use agora, sem instalar nada:** https://marlitosdev.github.io/easyankicards/

Transforma texto no formato `Frente :: Verso` em baralhos prontos para o Anki, em `.apkg` (dois cliques/um toque e importa sozinho) e `.txt`. Interface em **Português e English**. Funciona no navegador, no celular (instalável como app, offline) e no desktop. Código aberto sob licença MIT.

> EasyAnkiCards turns plain text into ready-to-import Anki decks (.apkg/.txt). PWA — runs in the browser, installable on Android/iPhone, works offline. UI in Portuguese and English. Try it: https://marlitosdev.github.io/easyankicards/

> **Para agentes de IA**: o app tem comandos próprios (`window.eac`, em `docs/comandos.js`) e um guia em [AGENTS.md](AGENTS.md).

## Formato do texto

Um cartão por linha; linha em branco separa cartões; `#` comenta.

```
Pergunta :: Resposta :: tags
A capital da França é {{c1::Paris}}. :: Observação :: geografia
[MC] Qual a correta? :: op1 | op2 correta * | op3 :: explicação :: tags
```

Metadados de cada cartão, em linhas próprias:

```
@ Título no topo do cartão      (linha ACIMA do cartão)
Pergunta :: Resposta :: tags
+ Explicação "Saiba mais" (3 a 15 linhas). O app também aceita "*".
```

O **texto é a única fonte de verdade**: o que você edita na tela é reescrito no texto, e vice-versa.

## Recursos

**Entrada de texto**
- Cole o resultado do prompt de IA ou digite. Botões **Selecionar tudo**, **Copiar tudo**, **Apagar tudo**, **Colar mais texto** (anexa ao final, rola e destaca a primeira linha nova) e **Desfazer última colagem**.
- O botão **"Prompt para criar cartões com IA"** vem antes de "+ Novo cartão" e pulsa enquanto a bancada está vazia — é por onde começar. Gerar cartões a partir de um tópico do material abre o mesmo prompt e devolve a resposta **para dentro desta bancada** (por "Colar mais texto", que só anexa — nunca apaga o que já estava sendo digitado), em vez de uma caixa solta sem prévia; os cartões passam pela mesma verificação, legenda e avisos de sempre antes de irem para o material e para "estudar agora".
- **Auto-save**: o texto é salvo automaticamente no navegador e recuperado ao reabrir — recarregar/fechar não perde nada.
- **Numeração de linhas** ao lado do editor, com os números das linhas problemáticas em vermelho/laranja.
- **Destaque de sintaxe** com **legenda** embaixo do editor. Pinta a estrutura, não o conteúdo: só os marcadores da lacuna (`{{c1::` e `}}`) levam fundo, e o texto dentro leva um sublinhado fino — antes a lacuna inteira ficava colorida e metade da tela virava mancha. Grifos em `::`, lacunas e `[MC]` com o texto real editável por cima — seleção do mouse sempre alinhada; interruptor para desligar.
- Tolerante a texto colado de PDF/Word/IA: recupera quebras de linha no meio do cartão, une pares `Pergunta?` / `Resposta` sem `::`, aceita `@` e `+`/`*` antes ou depois do cartão e separa títulos grudados.
- **Análise automática** enquanto digita. **"Ver no texto"** abre o cartão em um painel ao lado do editor, com o **trecho errado grifado** (o marcador de lista, o `**negrito**`, a lacuna repetida, o 3º campo que virou frase), botão para editar e aplicar ali mesmo, e setas para percorrer todos os problemas. Frentes repetidas abrem em **modo grupo**: os cartões iguais lado a lado, com Recortar e Excluir em cada um, para comparar as explicações e escolher qual fica e o botão **"Corrigir erros"**, que só acende quando há algo a corrigir e abre revisão com antes/depois.
- **"Prompt de correção"**, em duas formas: **só os trechos com erro** (padrão) ou o **texto inteiro**. No modo parcial, cada trecho vai marcado com uma âncora `@@ N` e leva junto o cartão dono e o título — a IA devolve os mesmos trechos com as mesmas âncoras e o botão **"Colar correção da IA"** troca só aqueles blocos, sem encostar no resto do baralho.
- **Eco do prompt**: se a IA devolver junto a própria instrução ("Responda SOMENTE com..."), ela é reconhecida e descartada antes de virar cartão — e o app detecta e remove esse texto se ele já estiver no baralho.
- **Cobertura de conteúdo**: ao colar, o app compara os termos do trecho original com os do trecho devolvido e avisa quando a IA "melhorou" resumindo ("voltou com apenas 41% do conteúdo original. Sumiram: …"). Contagem de cartões não pega isso. Um link mostra quais termos não voltaram, mesmo quando a cobertura está boa — quem sabe se o termo importava é você.
- O aviso de cartão longo **escala com o tamanho**: um cartão de 2.000 caracteres pede ~10 cartões, não dois de 1.000.
- A colagem é **conferida antes de aplicar**: âncora ausente, âncora inventada, trecho vazio, trecho que não forma cartão e trecho que voltou com menos cartões são recusados um a um, com aviso. Dividir um cartão longo em dois é permitido (era o pedido) e a confirmação mostra o saldo antes/depois.
- No cabeçalho, o botão **"Diagnóstico e registro"** serve para relatar problemas: versão, ambiente, o que a última correção fez, o texto da tela, as últimas ações e os erros de JavaScript. Fica tudo só no navegador do usuário; nada é enviado a lugar nenhum.

**Tipos de cartão**
- Básico, **Cloze** (`{{c1::resposta}}`, com marcação de lacuna por seleção), **múltipla escolha em lista** (`[MC]`) e **múltipla escolha na frase** (`{{c1::correta::opção / opção}}`, opções curtas).
- Criação guiada por modelos (P&R, definição, lacuna, lei seca, jurisprudência, múltipla escolha) com **pré-visualização em tempo real**, correta marcada por rádio ⦿ e embaralhar.

**Conferência e edição**
- Bloco muito longo (acima de 600 caracteres) é **cortado na prévia**, com véu no rodapé e botão "Mostrar tudo" — um cartão importado com um artigo inteiro deixa de ocupar a área toda. O corte é só visual: texto e `.apkg` seguem completos.
- Prévia sempre no estilo **"Como no Anki"**, com **múltiplas colunas** (opcional, telas largas), altura ajustável e botão "Ver/Ocultar resposta" por cartão.
- Título do cartão editável direto no cabeçalho da prévia (edição **cirúrgica**: mexe só naquele cartão, grava `@` acima e rola/destaca a linha alterada). Selo em cada cartão indicando se usa **título próprio**, o **título geral** ou nenhum.
- **Frentes repetidas** são agrupadas: um aviso por pergunta, com todas as linhas e um trecho da frente. O botão **"Recortar as repetidas"** mantém a primeira de cada grupo e manda as demais para a gaveta, para você comparar as explicações antes de descartar.
- **Recortar** e **Excluir** cartão direto na prévia, ao lado de "Editar" e "Ocultar resposta". Recortar tira o cartão do texto e guarda numa **bandeja que fica no navegador** — sobrevive a fechar o app; depois é só abrir o baralho certo e clicar em "Colar aqui". O bloco vai inteiro (título `@`, pergunta, resposta, tags e explicações `+`) — é o mesmo formato do editor, então o cartão volta completo em qualquer baralho. A bandeja lista um cartão por linha, com seleção, **Copiar** e **Excluir** individuais, e permite colar ou descartar só os marcados. Ambos são desfazíveis pelo "Desfazer última colagem".
- Edição inline em **campos coloridos** por tipo (frente, verso, saiba mais, título, tags), que crescem com o texto, com os secundários recolhíveis; **conversão de tipo** (básico ↔ cloze ↔ múltipla escolha) com confirmação.

**Revisão de conteúdo** (botão "Revisar cartões")
- A barra tem três grupos com papéis distintos — **Marcar** (critérios, todos com a mesma forma), **Ver** (caixas de seleção com o contador) e as duas ações que levam o trabalho adiante, lado a lado e do mesmo tamanho. O que apenas desfaz virou link discreto.
- Liga o modo de marcação: **caixa "marcar p/ revisão"** por cartão e botões de seleção automática — **Curtos, Sem resposta, Sem pergunta, Longos, Frente repetida** e **Com números/datas/artigos** (maior risco factual).
- Filtro **"Mostrar só os marcados"** para focar e editar no lugar (nada é movido nem apagado).
- Filtro **"Ocultar já revisados"**: some da tela o que já passou por uma rodada (selo verde), deixando visível só o que ainda falta conferir. A marca é por frente do cartão e fica salva no navegador, então sobrevive a edições e ao recarregar; **"Limpar 'já revisados'"** recomeça o ciclo.
- **"Copiar os marcados"** abre uma janela **editável** com o prompt + cartões, em duas versões: *Corrigir forma* (ChatGPT/Claude/Gemini) e *Verificar nas fontes* (Gemini Notebook, prompt curto). Os prompts pedem para **aprimorar os cartões existentes, sem criar novos**.
- **"Colar correção"** substitui os cartões marcados pela versão corrigida da IA (remove os antigos e insere os novos, sem duplicar), com confirmação e possibilidade de desfazer.

**Exportação**
- Nome do baralho e **título geral** definidos na hora de exportar (o geral também aparece no topo do painel direito); subpastas via `::` com destino em tempo real.
- Escolha de **alinhamento** (justificado com separação silábica, ou à esquerda) valendo para a prévia e para o `.apkg`. O bloco "Saiba mais" sai em blocos separados, com o termo em destaque; resposta longa deixa o formato de manchete e vira texto corrido.
- Três **estilos visuais** (Esquematizado, Escuro, Papel) aplicados a todos os cartões do `.apkg`, com campos **"Saiba mais"** (link expansível) e **Título**.
- `.apkg` gerado no aparelho (SQLite/WebAssembly); no celular abre a folha de compartilhamento → AnkiDroid importa direto. Reexportar o mesmo baralho atualiza, não duplica.
- **Um `.apkg` só, com subbaralhos por título.** Cartões com títulos diferentes (ou de disciplinas/tópicos diferentes) exportam num único arquivo, cada um no seu subbaralho (`Baralho::Título`, via `::`, a mesma convenção que já existia para nomear o baralho) — o Anki importa tudo de uma vez, já organizado. Sem título, continua um baralho só, como sempre foi.
- `.txt` com coluna de deck (Anki 23.10+): a pasta é criada na importação.
- **Prompts prontos para IA**, em três formas: completo, curto (Gemini Notebook) e **NotebookLM** — este último já cita a disciplina e o tópico do cartão (ou o Título geral), para a IA responder só com o que está no caderno carregado. Editáveis e salvos.

**Aparência, conforto e confiabilidade**
- Temas Auto / Claro / Escuro / Preto (alto contraste) e seletor de **cor da letra**; controles do cabeçalho padronizados.
- **Diálogos animados** (sem os avisos nativos que travam a aba); confirmação antes de ações destrutivas. No teclado, Enter aperta o botão em foco e Esc fecha só o aviso — e fechar um aviso nunca conta como escolha.
- Dicas em todos os botões (hover no desktop, toque longo no celular) e avisos curtos após cada ação, dizendo o próximo passo.
- Instalável e offline (service worker "rede primeiro": sempre carrega a versão mais recente com internet). **Aviso de atualização inteligente**: só aparece quando há de fato uma versão nova.
- **Contraste conferido por teste**, não por gosto: cada par cor/fundo é medido nos três temas e reprovado abaixo de 4,5:1 — nos dois sentidos, texto sobre painel e rótulo branco sobre botão colorido.
- **Uma cor de ação** (azul) e três papéis de botão: primário, secundário e destrutivo. O verde significa só resultado — gabarito certo, progresso, acerto.

**Estudo (modos Edital, Discursivas, Questões e Material de estudo)**
- **Plano do edital** com peso da disciplina × peso do tópico, agenda da semana (Hoje e Depois), diário e acompanhamento. Vários editais ao mesmo tempo, com filtro, e **editais previstos**, que viram o edital de verdade sem perder o progresso.
- **Meus horários** (opcional): os horários de cada dia da semana. A agenda põe em cada dia só o que cabe neles; sem isso, valem as horas e os dias por semana.
- **Agenda** com filtro de disciplinas em linha fechada e busca, status do tópico em palavras, um botão "estudar" e um `⋮` com os destinos por extenso.
- **Revisão espaçada** em passos de 3, 7, 15, 30, 60 e 90 dias, que adiantam ou atrasam conforme a dificuldade e o acerto; modos avançar, equilibrado e consolidar; **Revisão 360°** para a reta final.
- **Adiar ou dispensar** um tópico pelo motivo: adiado volta sozinho e continua devendo; dispensado sai da conta e ganha faixa própria no medidor.
- **Vínculos entre editais**: o que foi estudado para um concurso aparece no outro, e tópicos repetidos viram uma linha só na agenda, sempre com o seu aceite.
- **Onde estou**: painel do edital, diagnóstico do plano, domínio por assunto, análise do estudo, horas por assunto, edital verticalizado para imprimir e guia do concurso.
- **Material de estudo** com seis marcas coloridas gravadas no texto, dicas, figuras, mapa mental, lei seca, jurisprudência, cartões e questões, todos indexados pela mesma chave do progresso.
- **Cartões estudados no próprio app**, com agendamento, além da exportação para o Anki.
- **Questões**: banco próprio, criação por prompt (do trecho selecionado ou do resumo inteiro) ou a partir de um PDF, rodada que sobrevive a fechar a janela, filtro "só as que errei", caderno de erros e chutes, rascunho a dedo ou mouse, encerrar com o placar parcial e **correção da questão por prompt**, preservando id e histórico.
- **Discursivas**: temas, redação, correção e ritmo da semana.
- **Leis do edital**: o que ele cobra e ainda falta na biblioteca, com o endereço oficial das normas federais mais comuns.
- **Registro de estudo** com tempo, forma, humor e placar de questões — ou só o percentual, para quem não lembra a contagem exata.
- **Lixeira** e desfazer para o que foi apagado ou trocado.

**Pedir à IA**
- Três jeitos: copiar e colar em qualquer IA, o Gemini dentro do app (com a sua chave) ou o Claude do computador, ligado por uma extensão.
- Nos três, a resposta vira proposta em **Para conferir**: você vê como era e como fica, ajusta, aceita ou recusa. Nada entra no material sozinho.

## Estrutura do projeto

```
easyankicards/
├── docs/                  # o app inteiro (PWA) — servido pelo GitHub Pages
│   ├── index.html · app.js · parser.js · anki.js · i18n.js · modos.js
│   ├── manifest.webmanifest · sw.js · icon-192/512.png · .nojekyll
│   ├── mcp/               # o programa e a extensão que ligam o Claude ao app
│   └── img/ · dados/      # imagens da ajuda e catálogos
├── src/easyankicards/     # desktop (janela nativa) + CLI
├── scripts/               # build_exe.bat · extensao.js · catalogo-juris.js
├── tests/                 # casos reais + invariantes (node tests/rodar.js)
├── .github/workflows/     # os mesmos testes, a cada push na main e em cada pull request
├── examples/exemplo.txt
├── AGENTS.md              # guia para agentes de IA e para quem mexe no código
├── DESIGN.md              # regras de aparência
├── PLANO-*.md             # os planos, cada um com a situação no topo
└── iniciar_app.bat · requirements.txt · README.md · LICENSE
```

São mais de cem arquivos `.js` em `docs/`. O nome diz o assunto, e o par `x.js` / `x-ui.js` separa a conta da tela:

| assunto | arquivos |
|---|---|
| cartões | `parser.js`, `anki.js`, `app.js`, `cartao-*.js`, `cartoes-*.js`, `estudo-cartoes.js`, `agendador-cartoes.js`, `revisar-cartoes.js` |
| edital e agenda | `edital*.js`, `editais.js`, `pre-edital.js`, `painel-edital.js`, `foco-do-dia.js`, `horarios*.js`, `fora-da-agenda.js`, `revisao-360.js` |
| acompanhamento | `dominio-*.js`, `analise-estudo.js`, `horas-assunto.js`, `dificuldade.js` |
| vínculos entre editais | `vinculos.js`, `vizinhos.js`, `mesmo-assunto.js` |
| material de estudo | `material.js`, `resumo-*.js`, `grifo.js`, `figuras.js`, `mapa-*.js`, `preparar.js` |
| leis e jurisprudência | `lei-*.js`, `leis-*.js`, `juris*.js` |
| questões e discursivas | `questoes*.js`, `rascunho.js`, `discursiva*.js` |
| IA e agentes | `comandos.js`, `*-comandos.js`, `esteira*.js`, `pedir-*.js`, `pedidos.js`, `conectar-claude.js`, `ponte-mcp.js` |
| dados e segurança | `backup*.js`, `idb-*.js`, `lixeira.js`, `integridade.js`, `registro-tudo.js`, `registro-ia.js` |

Cada módulo tem um cabeçalho "MAPA DO ARQUIVO" e "regras de ouro" de manutenção. Regra principal: **texto do editor é a fonte única**; lógica de negócio em `parser.js`/`anki.js`; tela só em `app.js`; textos visíveis em `i18n.js` (Português e English, com teste de paridade de chaves).

### Uma base de código para tudo

Desde a v6.4 o aplicativo de desktop é uma **janela nativa com a mesma interface** (via pywebview). Com internet, ela abre o site publicado, e por isso está sempre na última versão; sem internet, abre a cópia que ficou guardada do site ou, se o site nunca abriu ali, a cópia local de `docs/`. O que ela tem a mais é importar PDF, Word e Excel. O `core.py`/`cli.py` em Python seguem para automação por linha de comando.

## O bug que sobreviveu a duas correções

Os botões de exportar continuavam aparecendo no modo edital mesmo depois de o
código ser corrigido duas vezes. A causa:

```html
<div style="display:flex" id="rodapeExportar">   <!-- hidden não faz nada -->
```

`hidden` é aplicado por uma regra da folha de estilo do navegador
(`[hidden]{display:none}`), e **um `style` embutido vence qualquer regra de
folha**. O elemento ficava escondido no papel e visível na tela — e como o
código estava certo, cada verificação minha confirmava que estava certo.
O teste S1 agora proíbe `display` embutido nesse elemento.

## O rodízio de disciplinas

Ordenar a semana só por peso agrupa por disciplina: sete horas seguidas de
Direito Administrativo, depois oito de Direito Financeiro. Ninguém estuda
assim, e quem tenta esquece o primeiro bloco antes de chegar ao fim.

A fila passa a fazer **rodízio**: a cada rodada entra o tópico mais pesado de
cada disciplina que ainda tem fila. A ordem por peso continua valendo dentro de
cada disciplina e entre as rodadas; o que muda é que a semana sai misturada.
O teste S3 falha se mais de dois tópicos seguidos forem da mesma disciplina.

## "Peso" quer dizer peso na prova

Duas leituras de peso convivem e é fácil confundi-las:

- o **1 a 5** da disciplina — um multiplicador, não uma quantidade;
- o **peso total na prova** — `Σ (peso da disciplina × peso do tópico)` de
  todos os seus tópicos.

As disciplinas são ordenadas pelo segundo, e cada uma mostra a sua fatia
(`71% da prova`). Direito Constitucional com 26 tópicos e Noções de Direito
Penal com 3 podem ambos estar em "peso 3" e mesmo assim representar fatias
completamente diferentes do que a prova cobra — ordenar pelo 1 a 5 colocaria
os dois lado a lado como se fossem equivalentes.

O empate desempata pelo **mais atrasado**: entre duas disciplinas de fatia
parecida, sobe a menos estudada.

## Backup: um arquivo, e a conferência antes de mexer

`docs/backup.js` monta **um** `.json` com tudo — cartões, editais, progresso,
diário, material de estudo e preferências. Backup dividido é backup que se
restaura pela metade e deixa o app num estado que ninguém conhecia.

Quatro regras que o arquivo existe para garantir:

- **formato versionado** (`backup/1`): campo desconhecido é ignorado, campo
  ausente ganha padrão — é o que permite restaurar hoje um backup de dezembro;
- **o resumo vai dentro do arquivo**, então dá para dizer o que tem num backup
  sem restaurá-lo: a pergunta de quem está com dois arquivos e não sabe qual é;
- **nada muda antes da conferência**: uma tabela item por item com o que o app
  tem agora e o que o arquivo traz, com as linhas que vão encolher em vermelho;
- **tudo-ou-nada**: se falhar no meio, nada foi escrito.

**Qual está mais avançado?** O painel do backup responde ao abrir, e **Comparar e
restaurar** abre todos os backups da pasta (ou os arquivos que você escolher), com o
que cada um acrescenta e o que não tem; o que mais acrescenta vem primeiro. A conta é
pelo conteúdo, e não pela data do arquivo: hora de abrir e retrato do dia não contam.
Com dois aparelhos na mesma pasta, se o outro tem algo que nunca passou por este, o
daqui continua sendo salvo num arquivo à parte até você escolher.

**Trocar de aparelho.** Ao abrir o app, ao voltar a ele e a cada meia hora, uma faixa no
alto avisa se o outro aparelho tem algo que falta neste, com o botão para trazer ou juntar.
Se não deu para conferir (permissão vencida, pasta fora do ar), ela diz isso, em vez de
ficar quieta. O arquivo que o outro salvou à mão na mesma pasta também conta. E a cópia
mais completa não se perde:

- **um nome por aparelho**: se dois aparelhos têm o mesmo nome, o segundo ganha um final
  diferente e avisa, para um não gravar por cima do outro;
- **a cópia do dia com algo que falta no app não é regravada**: isso acontece depois de
  trocar tudo por um arquivo antigo. Ela fica guardada por 30 dias, com "antes" no nome.

O limite é a sincronização: se a nuvem ainda não trouxe o arquivo do outro aparelho, o
app não tem como saber que ele existe.

**Juntar os dois lados.** Quando cada aparelho tem algo que falta no outro, restaurar
trocaria um pelo outro e perderia o trabalho de um deles. **Juntar os dois** fica com
tudo. A janela diz antes o que entra, item por item, e só pergunta quando o mesmo texto
mudou nos dois lados e não dá para guardar as duas mudanças. As proteções:

- **nada do que está aqui some**: antes de gravar, o app relê o resultado item por item;
  se algo daqui fosse sumir, ele recusa a junção e não muda nada;
- **tem volta**: uma cópia completa de antes fica no aparelho, e **voltar ao estado de
  antes** desfaz tudo;
- **tudo-ou-nada**: se o navegador recusar a gravação (sem espaço, por exemplo), tudo
  volta ao que era e a tela diz isso;
- **o backup do outro aparelho não é tocado**: ele recebe o que é daqui quando você abrir
  o app lá e tocar em **Trazer as novidades**.

O que você apagou aqui não volta, desde que o app ache uma cópia antiga deste aparelho
para comparar; sem ela, o que foi apagado pode voltar, e a janela avisa. O que está
escondido da agenda não se soma: é uma escolha, e vale a lista de quem a mudou (a
daqui, se os dois mudaram).

"Salvar na nuvem" não usa credencial nenhuma: no celular abre a folha de
compartilhamento do sistema (Drive, OneDrive, Dropbox); no computador deixa
escolher uma pasta — se for a do Drive, a cópia sobe sozinha. O selo, no
**cabeçalho do app, ao lado do número da versão** (fase de desenvolvimento —
antes ficava dentro de Configurações), mostra de quando é a sua base: verde
até 7 dias, âmbar até 21, vermelho depois disso.

**Backup automático numa pasta.** No Chrome e no Edge do computador (e no celular,
quando o navegador deixa escolher uma pasta), escolha a pasta uma vez e o app grava
sozinho quando há mudança: uma cópia por dia, das últimas sete, mais algumas semanais
e mensais. Cada arquivo é o retrato de um aparelho: **restaurar troca tudo** o que
está aqui pelo que está nele. Para somar o trabalho de dois aparelhos, use **Juntar os
dois**, explicado acima.

## Material de estudo

Cada tópico do edital tem o seu resumo, indexado pela **mesma chave do
progresso** (`disciplina›tópico`) — sem tabela de ligação e sem id novo: se a
chave serve para dizer "estudei isto", serve para dizer "e o que eu estudei foi
isto".

**Colar de fora preserva a formatação.** O texto copiado de uma *página*
(NotebookLM, Gemini) não traz `**` nem `##`: `readText()` devolve o que está
renderizado. A formatação viaja como `text/html`, e é de lá que ela é lida e
convertida — cabeçalhos, negrito, itálico, listas numeradas e tabelas. As
referências numeradas do NotebookLM (`[1]`, `[2, 3]`) são removidas, porque só
fazem sentido dentro dele.

**Marcar não é editar.** No modo leitura, selecionar um trecho e clicar em
*destaque*, *importante* ou *dúvida* grifa sem sair da leitura. A marca é
gravada **no texto** (`==assim==`), então sobrevive ao backup, à exportação e a
qualquer versão futura — em vez de virar uma tabela de posições que quebra
assim que alguém mexe numa vírgula. O limite honesto: a marca encontra a
primeira ocorrência do trecho, então frases funcionam melhor que palavras.

A linha da agenda diz, em palavras e sem clique, o que o tópico tem: `resumo ·
4 cartões · 12 questões · lei seca`. Etiqueta só existe quando há material — a
ausência é a informação, e ícone apagado em toda linha era ruído.

**A chave tolera a grafia.** `matChave` é exata, e um acento de diferença entre
o nome no edital e o nome com que o resumo foi salvo criava duas gavetas: a
agenda procurava na vazia e apagava os indicadores, com o material inteiro do
lado. A busca da agenda pergunta "existe material *deste tópico*?", comparando
sem acento — não "existe exatamente nesta grafia?".

**As marcas coloridas.** Seis cores (`==destaque==`, `==!importante==`,
`==?dúvida==`, `==§lei==`, `==*prova==`, `==~pegadinha==`), gravadas no texto.
Clicar num trecho pintado abre um menu ali mesmo: trocar a cor, tirar a marca,
ver na lista. Apontar é mais simples que descrever — o botão antigo pedia para
a pessoa selecionar o trecho e então adivinhava qual marca remover, sem mostrar
nada antes de apagar.

*Caiu na prova* e *pegadinha* têm painel próprio com contador, e lá dentro cada
trecho traz ver-no-texto, editar e tirar a marca.

**O `*` da marca de prova não é negrito.** `==*` seguido de `**` produz `==***`,
que o leitor não reconhece como marca nenhuma — a marca não pintava e o
"consertar marcação" acendia no primeiro uso do botão. Um espaço separa os dois.


O ciclo fecha com "Virar cartões", que leva o resumo para a bancada já dentro
do prompt de geração: **edital decide o assunto → material guarda o conteúdo →
cartões fixam a memória.**

Cada resumo e cada registro do diário gravam **para qual concurso** foram
feitos. Hoje há um edital só e a marca parece supérflua; ela existe porque
informação que não é gravada na hora não se recupera depois — no dia em que
houver dois planos, os históricos precisam ser separáveis.

## Lei seca

**Espaço para o texto.** A lista de capítulos, no topo do leitor, competia com
o próprio texto da lei por altura vertical: cada linha reaproveitava o botão
"marcar lido" inteiro (`.btn-min`, pensado para caber texto por extenso), e a
caixa acumulava preenchimento em cima de preenchimento. Uma classe compacta
só para esse botão e margens mais justas nas fileiras de botões acima da
lista devolveram espaço de leitura sem tirar nenhuma função.

**"De onde veio esta lei" mentia duas coisas.** O campo de link vinha
preenchido com a URL de uma lei específica (a 4.320) como se fosse resposta
pronta, mesmo editando outra lei — trocado por um texto de exemplo genérico,
sem URL nenhuma. E o campo de data, quando não havia data salva, chutava a
data de hoje: abrir a janela só para corrigir o link e clicar "guardar"
gravava "consultada hoje" mesmo que ninguém tivesse conferido nada — o campo
agora fica vazio até o usuário confirmar de verdade uma data.

**O destaque do artigo, ao saltar de uma citação.** `scrollIntoView` já
centralizava o artigo certo, mas o destaque era uma troca estática de cor de
fundo, sem transição — fácil de não notar o instante exato em que a rolagem
parou no lugar certo. Passou a reaproveitar a mesma animação de contorno
pulsante que a busca do material já usa (`@keyframes matPisca`), com a mesma
guarda de `prefers-reduced-motion` que o app já respeita em outro lugar.

**Nota por artigo.** Nenhum campo assim existia. Cada lei ganhou um mapa
opcional, `notasArtigos`, guardado pelo mesmo mecanismo de merge que já
gravava o resto do registro da lei (`leiGuardar`) — sem tabela nova. No
leitor, cada artigo ganha um botão de nota (vazio: "+ nota"; preenchido: o
próprio texto, curto); um botão "✨ sugerir com IA" monta um prompt com o
texto do artigo e a resposta cai numa caixa editável, revisada antes de
guardar — **a IA sugere, o usuário decide**, a mesma regra que vale para
tese e ementa em jurisprudência. A nota aparece em mais dois lugares: no
título do link de uma citação (`qs-lei-link`), quando resolvido para uma lei
só, e como segunda linha em cada opção do popover de escolher a lei
(`qsUiLeiEscolher`), quando a citação bate em mais de uma — é o que ajuda a
escolher sem precisar abrir as duas.

## Jurisprudência: guardar sem perder o que foi corrigido, e melhorar o resumo

**"+ guardar mais um julgado" reaparecia com o julgado anterior.** `jurEditar`
preenche os campos do formulário diretamente para editar um julgado
existente; voltar ao modo "incluir" depois disso nunca limpava esses campos,
porque só `jurEditar` chamava `jurLimparForm()` — `jurTrocarModo("incluir")`
não chamava. Um julgado novo nascia com o texto do anterior ainda nos campos.
A correção foi uma linha (`if (m === "incluir") jurLimparForm();`), validada
revertendo-a de propósito e confirmando que o teste novo falha sem ela.

**O prompt do 🩹 "completar e conferir" tinha erro de concordância.** "Faltam
1 campo(s)" para um campo só lia mal; a mensagem agora tem duas formas —
singular e plural — escolhidas por uma condição simples, o mesmo padrão de
chave dupla (`_um`) já usado em outros textos do app em vez de um "(s)"
colado.

**Melhorar o resumo, separado de preencher e de corrigir.** O botão "✨
perguntar à IA" já existia, mas serve para **extrair metadados** de uma
ementa colada (tribunal, classe, data) — nunca reescreve nada. "Corrigir
lacunas" (🩹) já aponta campos vazios, também sem reescrever. Faltava mesmo
melhorar a **redação do resumo**, e só do resumo: a tese continua proibida de
ser reescrita, por ser transcrição do tribunal. O botão novo (💡, ao lado da
caixa de resumo) abre uma janela no mesmo formato do "cartão-melhorar" já
existente no app: gera um prompt → copiar → colar a resposta da IA → conferir
antes/depois lado a lado → só então aplicar. Tese e ementa entram no prompt
como contexto, nunca para a IA devolver; "aplicar" escreve o texto novo só na
caixa do formulário — salvar continua exigindo o "Guardar" de sempre, a mesma
regra de "marcar é experimentar" que já vale para os grifos da lei seca.

## Questões

Banco próprio (`eac_questoes`), separado dos cartões: cartão fixa memória,
questão treina julgamento, e misturar os dois faria um contador mentir sobre o
outro.

**Criar.** Duas portas na barra do resumo, cada uma dizendo o que vai levar:
`questões do trecho selecionado (1.331 caracteres)` e `questões do resumo
inteiro (12.548 caracteres)`. Os dois números lado a lado deixam conferir, sem
abrir nada, o que cada caminho manda para a IA. O primeiro fica apagado
enquanto não houver seleção — assim se vê, sem ler, que falta selecionar.

Questões já escritas dentro do resumo (`?> enunciado` / `>> gabarito`) são
detectadas e viram respondíveis com o gabarito oculto.

**Responder.** A rodada sobrevive a fechar a janela, e também a fechar a
pergunta "continuar de onde parou ou recomeçar?": só "recomeçar do zero",
confirmado, descarta a rodada. Dá para pular, embaralhar o que falta, e ligar
**"só as que errei"** no meio da resolução — que não recorta a fila, só muda o
que o "próxima" pula, então desligar devolve a rodada inteira com o placar
intacto. Antes de responder, o histórico daquela questão aparece como placar,
nunca como letra: dizer *qual* alternativa foi marcada da última vez, numa
questão de certo/errado, é contar a resposta.

**Rascunho.** Um papel de lado, recolhido por padrão, com quatro canetas
(preta, azul, vermelha, verde), borracha e desfazer. Funciona a dedo, mouse ou
caneta pelo mesmo caminho de código. O desenho é guardado como **traços**, não
como imagem: um PNG por questão estoura o armazenamento do navegador em poucas
dezenas de rascunhos — sem aviso, derrubando outros dados junto. Cada questão
tem o seu papel, e nada é salvo sem você mandar: sair da questão com rabisco na
tela pergunta antes, por qualquer caminho (próxima, anterior, "ir para",
embaralhar, encerrar, Esc). O que você não guardou ainda espera naquela questão
enquanto o app estiver aberto.

**Encerrar agora (2/5 · 40%).** Fecha a rodada com o placar que estiver e leva
ao registro de estudo. Duas confirmações, porque o gesto é irreversível para a
rodada. Antes só havia responder tudo ou fechar a janela — e fechar não
registrava nada, então a hora de estudo evaporava.

**Melhorar esta questão.** Questão gerada por IA sai torta com frequência, e a
única saída era apagá-la, perdendo junto o histórico e a dica escrita à mão. O
detector nomeia o defeito e o botão se anuncia: *✏️ melhorar esta questão (5
problemas)*. O caso que originou isto tinha cinco de uma vez — a resolução
dentro do enunciado (a questão se responde sozinha), conversa da IA copiada
junto ("Que tal criarmos um simulado?"), cabeçalho de simulado, markdown cru e
emoji.

O prompt não pede "melhore": lista os defeitos **encontrados**, porque "melhore
esta questão" devolve outra versão do mesmo problema — a IA não sabe o que
incomodou. A correção mostra antes e depois lado a lado, e aplicar **mantém o
id, as tentativas e a dica**: é a mesma questão com texto novo.

## Fora da agenda: adiar e dispensar

Há duas situações em que o item certo está na frente e mesmo assim não é o que
fazer agora — e elas *parecem* a mesma coisa, porque as duas tiram o item da
tela. Não são, e a diferença aparece no número que importa: quanto falta
estudar.

| | o que é | o que acontece |
|---|---|---|
| **adiar** | não é a hora (semana cheia, foco em outro concurso) | volta sozinho no prazo e **continua na conta** do que falta |
| **dispensar** | já está coberto (estudei para outro edital, já domino) | **sai da conta**, e as horas aparecem em cor própria |

Tratar as duas como uma só produziria um de dois erros: ou a agenda cobra
eternamente o que já foi visto, ou o plano encolhe cada vez que a semana está
cheia — e a pessoa chega na prova achando que estudou.

Por isso o **motivo decide o tipo**. Ninguém escolhe entre dois botões
parecidos: escolhe-se o porquê, que é o que a pessoa sabe, e a consequência vem
junto. No medidor da semana as horas dispensadas ganham faixa hachurada
própria: não são horas estudadas nem horas perdidas.

## Interface: uma cor de ação, contraste medido

A crítica que originou a v10 estava certa: roxo neon, verde esmeralda, vermelho,
laranja e cinza ao mesmo tempo, e subtextos ilegíveis.

**Contraste medido, não opinado.** No tema preto, o roxo dava 3,33:1 e o cinza
3,93:1 — os "textos apagados". A causa: as cores nasceram como *fundo* de botão
(escuras, com letra branca por cima) e foram reaproveitadas como *cor de texto*.
Cada cor passou a ter um par — a de encher e a de escrever — e um teste calcula
o contraste de todos os pares nos três temas, falhando abaixo de 4,5:1. Nos dois
sentidos: o rótulo branco sobre o fundo colorido também é medido.

**Uma cor de ação.** Verde, azul, roxo e ciano viraram azul. O verde saiu dos
botões e passou a significar exclusivamente resultado — gabarito certo,
progresso, acerto no placar. Botão verde ao lado de gabarito verde era a mesma
cor dizendo duas coisas. Três papéis e só: primário, secundário e destrutivo.

**Ação destrutiva não fica na linha de frente.** "Apagar" em vermelho ao lado de
"responder" atraía mais o olho que a ação principal — e o alvo errado num toque
de celular leva junto o histórico da questão. Foi para um `⋮`, a um toque de
quem o procura e a nenhum de quem não procura.

**A linha da agenda tem três alvos, não seis.** "Estudar" leva ao que o tópico
tem (resumo, ou cartões se não houver resumo, ou a criação se não houver nada);
o `⋮` guarda o resto, e é lá dentro que cabe a palavra escrita por extenso —
"ver os 4 cartões", "responder as 12 questões". Trocar os ícones por rótulos na
própria linha teria piorado: cada linha ficaria três vezes mais alta.

**A disciplina responde uma pergunta só: e agora?** A janela dela traz o
**próximo tópico** — o de maior peso ainda não estudado, ignorando o que foi
adiado. Os seis números de antes (estudados, revisados, porcentagem,
fatia da prova, bolinhas das faixas) não sumiram: foram para "números e
tópicos", que é onde se vai quando a pergunta deixa de ser "e agora?" e passa a
ser "como estou nesta matéria?".

**O filtro de disciplinas é uma linha fechada.** Dezessete disciplinas viravam
dezessete pílulas empilhadas, mais altas que a própria agenda. Agora:
`disciplinas (3 de 17) ▾`, com busca sem acento dentro e um "desmarcar todas"
— porque quem quer ver uma de dezessete não vai clicar em dezesseis.

## Registro de estudo

Registrar pergunta **quanto** e **como**, porque é isso que permite, meses
depois, dizer "você lê muito e resolve pouca questão".

Quem resolveu no papel raramente lembra "34 de 40"; lembra "uns 85%". Um
marcador troca as duas contagens por um campo único de percentual, e o diário
grava *"87% de acerto (sem contagem)"* em vez de fingir uma contagem que não
houve. Campo em branco não vira 0% — "não informei" e "0%" são coisas
diferentes.

O ponto colorido da linha explica a própria cor ao passar o mouse: *"Prioridade:
estudar primeiro. Vem de peso 5 da disciplina × peso 5 do tópico = 25."* Cor sem
legenda é enfeite; com legenda, é o argumento que faz aceitar (ou contestar) a
ordem da agenda.

## Duas réguas: tópicos e peso

Contar tópicos trata Noções de Direito Penal (3 tópicos) e Direito
Constitucional (26) como iguais. O painel mede as duas coisas, e é a
**diferença entre elas** que informa:

| quem estudou | tópicos | peso da prova |
|---|---|---|
| os 4 tópicos leves | 67% | **7%** |
| os 2 tópicos pesados | 33% | **93%** |

Mesma pessoa, mesmo esforço aparente, resultados opostos. Quando a contagem
de tópicos passa 10 pontos à frente do peso, o painel avisa: *"o esforço está
indo para os assuntos mais leves"*.

Cada tópico tem dois estados, marcados pelo usuário: **estudado** (a caixa) e
**revisado** (o botão `R`, que só aparece depois de estudado — não se revisa o
que não se viu). Revisado é um **subconjunto** de estudado, nunca uma soma à
parte, e por isso a barra tem duas camadas em vez de duas barras: verde claro
o estudado, verde escuro o revisado dentro dele.

O progresso salvo no formato antigo (`true`) continua valendo — a migração é
silenciosa, feita na leitura, para ninguém perder o que já marcou.

## Mapa das disciplinas

Um cartão por disciplina, sempre abertos, competia por altura com a agenda da
semana logo acima. O mapa virou **uma tabela só**: peso, quanto já foi feito,
quanto vale na prova, quanto falta e qual atacar primeiro. Mostra as oito
primeiras, com "ver todas", e três **ordens**: por lacuna (o que falta), por
fatia da prova ou pela ordem do próprio edital.

## O painel do edital

Três abas: **Agenda**, que responde "e agora?" e é a do dia a dia; **Plano**,
com horas, prazo e pesos; e **Diagnóstico**, que diz onde está o risco. De lá
saem os pontos fracos, o panorama da prova e a análise do estudo.

Mudar o peso, na janela da disciplina, **reescreve o texto**, nunca um estado
paralelo: enquanto tela e texto puderem divergir, uma das duas está mentindo e
o usuário não tem como saber qual. O teste O6 existe só para isso.

Sobre o registro: não há um log separado do edital, e não deve haver. É um
registro só, com os eventos marcados por prefixo (`EDITAL-TEXTO`,
`EDITAL-PESO`, `EDITAL-PROGRESSO`) — dois registros criariam a pergunta "em
qual deles está?", cuja resposta certa costuma ser "nos dois, e a ordem entre
eles importa". O que faltava era **conseguir filtrar**, e agora o painel de
diagnóstico tem a caixa "mostrar só os eventos do modo em que estou".

## O plano do edital: uma fila, não uma fatia

O primeiro modelo dividia o orçamento **semanal** entre todos os tópicos. Com o
edital real de um usuário — TCE-PE, 231 tópicos, 12h por semana — o resultado
foi 20 minutos para cada um, ou seja **77 horas por semana**: seis vezes o
tempo que existia. Aritmeticamente correto, completamente inútil.

Pior: um teste (`I-E5b`) chegou a fixar esse comportamento como certo, com o
comentário de que "o piso estoura o orçamento de propósito, e isso é honesto".
Era honesto e inútil — um plano que ninguém pode cumprir não informa nada.

O modelo agora é uma **fila ao longo das semanas até a prova**:
`orçamento = semanas × horas/semana`, preenchido em ordem de prioridade. O que
não cabe é contado, nomeado e mostrado — com quantas horas por semana cobririam
tudo. Para o mesmo edital: 108h de orçamento, 108 tópicos cabem, 123 ficam de
fora, seriam necessárias 24h por semana.

Tempo por **faixa**, não proporcional: alta 60min, média 45, baixa 30.
Proporção entre 231 itens produz "8 minutos de Direito Civil", que não é uma
sessão de estudo.

E um detector novo, do mesmo tipo do "cartão preso à prova de origem": **todas
as disciplinas com o mesmo peso**. Foi o que a IA devolveu no caso real — 17
disciplinas, todas com 3 — e como a prioridade é peso da disciplina × peso do
tópico, a disciplina sai da conta e a ordenação vira quase um empate. Formato
válido, priorização inexistente.

## Onde cada botão mora

A regra que resolveu a confusão da barra da bancada: **o que é do dia a dia
fica junto do trabalho; o que é rede de segurança fica em ⚙ Configurações.**
(Até a 19.135 ficava num modo Ferramentas, que foi extinto.)

| botão | onde | por quê |
|---|---|---|
| ⤢ Ampliar | ao lado do editor | usado o tempo todo enquanto se cola texto grande |
| ⟲ Abrir versões guardadas | ⚙ Configurações | rede de segurança, usada em acidente — não é tarefa diária |
| Importar PDF/Word/Excel | ⚙ Configurações, só no desktop | uso ocasional que ocupava o topo da bancada todo dia |
| Aviso de encolhimento | na bancada, quando acontece | é contextual: aparece no instante do acidente e some depois |

E duas regras de linguagem que valem para os três:

- **O aviso explica antes de o usuário clicar.** A barra vermelha trazia só
  dois botões e nenhum contexto — "Recuperar o texto anterior" não diz o que
  aconteceu nem o que se perde. Agora ela tem título com os números reais,
  um parágrafo dizendo o que costuma causar aquilo, e só então as ações.
- **Ação destrutiva confirma; dispensar, não.** Restaurar substitui o editor,
  então o app diz os dois tamanhos e avisa que dá para voltar atrás. Já
  "Foi de propósito" não abre caixa de confirmação: confirmar um "não faça
  nada" ensina a clicar em qualquer diálogo sem ler. Ele mostra onde a cópia
  ficou guardada, que é o que a pessoa vai precisar depois.

## Duas bancadas de IA viraram uma

Gerar cartões a partir de um tópico do material abria uma segunda tela,
separada da Bancada de cartões de verdade: mesmo prompt, mas a resposta da IA
caía numa caixa de texto solta, sem prévia, sem legenda de sintaxe, sem os
avisos de cartão longo ou repetido. Os cartões que saíam de lá eram mais
fracos não porque o prompt fosse pior — é o mesmo texto, com o mesmo
`montarGen()` — e sim porque nunca passavam pelo filtro que a Bancada real já
aplica a tudo.

A correção não duplicou nada: fechar aquela tela leva para a Bancada, com um
aviso de que uma resposta está pendente, e **"Colar mais texto"** — o mesmo
botão de sempre — recebe o que a IA devolveu. Como esse botão só **anexa**
(com uma linha em branco separando o que já havia do que chegou agora), o que
você já estivesse escrevendo na Bancada continua lá; era esse o cuidado que
não podia falhar. Dali em diante os cartões gerados por tópico passam pela
mesma pré-visualização, legenda e avisos de qualquer outro cartão — e ganham
de graça a exportação em `.apkg`/`.txt`, que a tela antiga nunca ofereceu.
Guardar no material só aceita o que já passou por essa verificação; guardando
com sucesso, um botão **"estudar agora"** leva direto para a revisão daquele
tópico.

## Claude no computador: pedir sem copiar e colar

Quem usa o programa **Claude** no computador (a conta gratuita serve) pode ligá-lo
ao app. Ele lê o que você tem aqui e prepara cartões, resumos e questões. Nada entra
no seu material sem o seu aceite: tudo espera em **Para conferir**.

No app, botão **🔌 Agentes** (no alto) › **Claude**:

1. **Baixe a extensão** (`easyankicards.mcpb`).
2. **Instale no Claude**: toque em **Abrir as Extensões no Claude** e siga os quadros
   com imagens. À mão: clique no seu nome (embaixo, à esquerda) › Configurações, escreva
   *extensões* em Procurar e aperte Enter; solte o arquivo na página e clique em Instalar.
3. **Peça**: em **🤖 Pedir à IA**, no alto da tela, escreva o que quer e toque em **Abrir no
   Claude**. O pedido já vai escrito; é só enviar.

Deixe a página do app aberta enquanto o Claude trabalha. A extensão só conversa com
o app aberto no mesmo computador, não usa a internet e não guarda nada. Para tirar,
remova-a na mesma página Extensões do Claude, ou desligue a conexão em **🔌 Agentes ›
Claude**. No celular não funciona.

Quem usa o Claude Code no terminal encontra o caminho por comando em "Avançado", na
mesma janela. **Instale por um jeito só**: com os dois, cada ferramenta aparece duas
vezes no Claude. A janela diz por qual jeito você já instalou e avisa antes de oferecer
o outro.

Em **"Conferir, instalar, atualizar ou remover o conector"**, na mesma janela, escolha a
tarefa e veja o que fazer em cada jeito. A extensão é por cliques. O conector do Claude
Code também se resolve conversando: o app traz o pedido pronto, para copiar ou abrir no
Claude Code deste computador (o chat comum não roda comandos). Ali está também a versão
instalada de cada um e a atual; o conector tem versão própria, diferente da do app.

## Diagnóstico e registro

O relatório **segue o modo**. Ele olhava sempre a bancada de cartões, e com o
edital no ar isso virou mentira: quem relatasse um problema do edital recebia
de volta o texto dos cartões, sem nenhum sinal da troca. Foi assim que a
pergunta "o edital veio completo?" ficou sem resposta — o log tinha o prompt
sendo aberto e mais nada, e o relatório mostrava outra bancada.

Agora o painel declara em cima, por extenso, **de qual bancada é o relatório**,
com linhas, caracteres e eventos; copiar e baixar confirmam no próprio botão
("✓ Copiado") além do aviso passageiro. E o bloco do edital traz as contagens
que respondem à pergunta: disciplinas, tópicos, pesos chutados, linhas não
entendidas, e quantos tópicos cada disciplina recebeu — que é onde se vê um
edital cortado no meio.

`[EDITAL-TEXTO]` registra as contagens a cada mudança real (com pausa, para
digitar não gerar duzentas linhas). O histórico delas é o que mostra o edital
chegando pela metade.

Eram dois links no rodapé que copiavam cegamente para a área de transferência.
Quem clicava não via o que estava levando, e a diferença entre "Diagnóstico" e
"Registro" não estava escrita em lugar nenhum. Agora é **um botão** que abre um
painel: explica cada bloco, **mostra** o relatório com as divisórias e os erros
destacados, e daí você copia ou baixa `.txt`. Uma caixa deixa tirar o texto dos
cartões do relatório, para quem não quer enviar o próprio material.

O quadro **"Registros da IA"** guarda a versão do conector do Claude (a extensão, ou o programa instalado por comando): a que
está em uso, se há uma mais nova, e as anteriores, com o jeito de instalar e de quando até quando. Ele lista também as **30
últimas conexões**: quando, por qual conector, com qual versão do app, quantas leituras e propostas fez, quantos erros deu, se
caiu e voltou, e quando o navegador bloqueou. Cada proposta em "Para conferir" mostra o conector que a enviou. O relatório leva
o mesmo, em "IA E CONEXÃO DO CLAUDE". O conector tem versão própria, que só muda quando ele muda: ser menor que a do app é normal.

O botão saiu do menu de Configurações e foi para o **cabeçalho**, ao lado do
selo da base e do número da versão — junto do resto do que só interessa
durante o desenvolvimento do app, e fora do caminho de quem só quer estudar.
"Leitura automática: N cartões", que reescrevia a mesma área de status a cada
tecla digitada e acabava apagando avisos de outras ações, foi desligada.

Quatro correções de fundo, cada uma nascida de uma falha real:

| | o que mudou | veio de |
|---|---|---|
| **Blocos protegidos** | cada seção do relatório entra num `try`; se uma falhar, o buraco fica anotado e o resto sai | o diagnóstico rodava sem rede — e ele roda exatamente quando as coisas estão quebradas |
| **Eventos que não se descartam** | `ERRO`, `BLOQUEIO`, `APAGAR`, `RESTAURAR` e `TEXTO` ficam no anel; a rotina é que sai | seis `[INICIO]` seguidos empurravam para fora um `[ERRO]` de dias atrás |
| **Código de sessão** | quatro caracteres por abertura, em cada linha do registro | com PWA e navegador abertos juntos, os eventos se intercalavam sem ordem legível |
| **Armazenamento no relatório** | `persist()` concedido?, espaço em uso, versões no histórico | era o dado mais relevante para a perda de 137 cartões, e o único ausente |

E três eventos que faltavam: `EXPORTAR`, `COLAR-EDITOR` e `DIAGNOSTICO`. O
primeiro é o que responde à pergunta que decidiu tudo naquele incidente —
*existia uma cópia fora do app?* — e que o registro, com 134 eventos, não sabia
responder.

`tests/tela.js` cobre o diagnóstico com seis entradas degeneradas (vazio, cloze
sem fechar, só separador, 5.000 caracteres): **um relatório de defeito que falha
junto com o defeito é pior do que nenhum**.

## Modos (barra lateral)

`docs/modos.js` é um **registro**, não um menu com um `if` por botão:

```js
const MODOS = [
  { id: "edital",      secao: "secEdital",      icone: "📋", rotulo: "modo_edital",      pronto: true },
  { id: "cartoes",     secao: "secCartoes",     icone: "🗂", rotulo: "modo_cartoes",     pronto: true },
  { id: "discursivas", secao: "secDiscursivas", icone: "✍", rotulo: "modo_discursivas", pronto: true },
  { id: "questoes",    secao: "secQuestoes",    icone: "❓", rotulo: "modo_questoes",    pronto: true },
  { id: "material",    secao: "secResumos",     icone: "📚", rotulo: "modo_material",
    rotuloCurto: "modo_material_curto", pronto: true },
];
```

Um modo novo é uma entrada aqui mais uma `<section>` no HTML — `app.js`,
`parser.js` e `anki.js` não mudam. Cada entrada aponta a própria seção em vez
de o código procurar por `[data-modo]`: assim o registro é a única fonte da
verdade e dá para saber tudo sobre os modos sem abrir o HTML. `rotuloCurto` é
opcional — só quem precisa de um rótulo mais estreito para caber na fileira
única do celular o declara (hoje só "material"); os outros repetem o rótulo
cheio, e é o CSS, não o JS, que decide qual dos dois mostrar.

Todos os cinco modos deixaram de ser esqueleto: o edital tem plano, agenda,
diário e acompanhamento; o material tem marcas, dicas, lei seca, jurisprudência
e cartões; as questões têm banco, sessão que sobrevive a fechar a janela,
rascunho e correção por prompt; as discursivas têm temas, redação e correção. A regra que o teste K5 protege desde a época do
esqueleto continua valendo: trocar de modo **não encosta no texto do editor**.
Um modo que apagasse o trabalho do outro repetiria o acidente que custou 137
cartões.

**Trilho vertical acima de 760px, fileira única abaixo disso** — mesma
marcação, montada pelo mesmo registro; o breakpoint é 760px porque é o que o
resto do app já usa (lei seca, agenda, diálogos), não mais 900px, que era a
exceção e derrubava notebooks um pouco mais estreitos no modo celular sem
avisar. Um bug de layout apareceu junto com essa correção: a barra usava
`float`, e `position:sticky` só funciona quando o próprio contentor do
elemento tem altura no fluxo normal — um pai flutuante colapsa sem clearfix, e
a barra sumia ao rolar a tela. A troca de `float` por `display:flex` resolveu
as duas coisas de uma vez.

## Onde estudar: a barra que sumia ao rolar

A faixa de modos (Edital/Cartões/Discursivas/Questões/Material) tinha dois
problemas juntos: no computador ela usava `float`, e ao rolar a tela ela
**desaparecia** — `position:sticky` só funciona quando o próprio contentor do
elemento tem altura no fluxo normal, e um pai flutuante colapsa sem
`clearfix`. A inspeção ao vivo (`getBoundingClientRect()` no console) mostrou
a barra com `top:-700` e o contentor com `height:22` — o pai tinha
encolhido para quase nada, e a barra "sticky" flutuava para fora da tela
junto com ele. A troca de `float` por `display:flex` resolveu isso e, de
quebra, simplificou o CSS: um layout flex não precisa da mesma cerimônia de
clearfix que o float exige.

No celular, cinco ícones divididos entre trilho vertical e fileira de abas
conforme a largura já existiam (ver [Modos](#modos-barra-lateral)); o ajuste
aqui foi de acabamento — cores por modo aplicadas de fato (a regra de
"material" e "questões" nunca tinha pegado, por causa de um id antigo
`resumos` que não existe mais no registro) e o breakpoint alinhado ao resto
do app, 760px em vez de 900px.

## O cartão preso à prova de origem

O defeito mais caro que os prompts produziam não era de formato — era de
conteúdo, e passava em toda verificação:

```
Qual a ordem correta das definições da Questão 17?
  :: A ordem correta é a Letra A: (1) Avaliação, (2) Formulação de Agendas
```

Formato impecável. Daqui a dois meses, quando ninguém tem a prova na frente,
não ensina nada: pergunta **onde estava** a resposta, não **o que a coisa é**.
A IA produz isso quando recebe uma lista de questões — preserva com fidelidade
o andaime (número, letra, gabarito) e joga fora o conceito.

Todos os seis prompts passaram a carregar a mesma **regra de ouro**, colocada
ANTES do material (depois dele, perde força): o cartão se explica sozinho, é
proibido citar questão/letra/gabarito, a resposta é o conceito e não a sua
localização, e dividir é **redistribuir** — nunca resumir.

Mas prompt é pedido, não garantia. Por isso existe também um detector, e ele
só aponta: reescrever exige entender o assunto, então o aviso vai marcado como
"precisa da IA", com "Ver no texto" e a crítica por linha dentro do prompt de
correção.

## Histórico do texto

Até a v8.44 o texto do editor morava num **único** slot de `localStorage`,
sobrescrito 400ms depois de qualquer digitação. Selecionar tudo e colar outra
coisa apagava horas de trabalho de forma definitiva — e silenciosa, porque as
duas ações mais destrutivas do app (substituir o texto e "Apagar tudo") eram
justamente as únicas que não geravam evento no registro. Um usuário perdeu 137
cartões assim, e o registro não sabia dizer o que tinha acontecido.

Agora o app guarda uma cópia antes de cada mudança grande (até 12 versões,
teto de ~1,2 MB), o botão **⟲ Abrir versões guardadas**, em ⚙ Configurações, lista e restaura, e um encolhimento
brusco do texto — metade ou menos, em texto de trabalho — levanta uma barra
vermelha oferecendo a versão anterior de volta. `[TEXTO]`, `[APAGAR]` e
`[RESTAURAR]` passaram a aparecer no registro.

Isso é uma rede para acidentes das últimas horas, não um sistema de versões.
O artefato durável continua sendo o `.apkg` exportado e importado no Anki.

## Testes

```
node tests/rodar.js            roda tudo
node tests/um.js edital apkg   roda só os testes citados
node tests/rodar.js --gravar   congela os números atuais em esperado.json
```
(no Windows, dois cliques em `tests\rodar.bat`)

O GitHub roda a suíte inteira a cada push na `main` e em cada pull request, e os testes do conector também no Windows e no Mac (`.github/workflows/testes.yml`).

**Para adicionar um caso**: salve o texto problemático como `tests/casos/NN-nome.txt`. Só isso — as invariantes já passam a valer para ele; rode `--gravar` para congelar os números.

São dois tipos de teste. As **invariantes** valem para qualquer texto e pegam o bug que ninguém imaginou:

| | regra | veio do bug |
|---|---|---|
| I1 | ler um texto nunca quebra o app | — |
| I2 | nenhuma correção apaga cartões | v8.19 |
| I3 | nenhuma correção apaga o "Saiba mais" | v8.22 |
| I6 | nenhuma correção apaga etiquetas | v8.23 |
| I4 | corrigir 2x = corrigir 1x (idempotência) | v8.19 |
| I5 | ida e volta (texto → cartões → texto) não muda nada | — |

Duas invariantes de dado que nasceram do mesmo susto — **perda silenciosa**:
texto vivo (o que está na caixa) e texto gravado (o que está no registro) não
podem divergir, senão a próxima gravação apaga o que a tela mostrava; e nada
sai da tela sem que a pessoa veja o que vai sair, seja marca, questão recusada
por semelhança, ou rascunho ainda não guardado.

A lista de sugestões marca **quem resolve** cada problema, e a marca vem com consequência: todo item de IA sabe dizer em que linha ele acontece ("Ver no texto"), o crachá traz um ícone que explica o caminho, e o botão "Criar prompt de correção" pulsa enquanto houver trabalho que só a IA faz. Detalhe:  o app arruma o que é mecânico (formato, espaço, markdown); dividir um cartão longo ou encurtar uma alternativa é editorial e vai para a IA pelo prompt de correção. Sem essa marca o usuário clica em "Corrigir" esperando que resolva tudo e conclui que o app está quebrado.

Há também um detector para o pior acidente do fluxo: **o prompt colado de volta no lugar do material**. Ele não olha sintaxe — os cartões que a IA gera a partir das próprias regras são formalmente perfeitos — e sim vocabulário. Por isso só avisa e oferece limpar, nunca apaga sozinho: um baralho sobre método de estudo falaria dessas mesmas palavras por direito.

`apkg.js` olha o arquivo que sai, não o app: confere que o alinhamento vai **declarado** no CSS exportado (e não herdado do modelo padrão do Anki, que centraliza tudo), que os conceitos do "Saiba mais" saem em blocos separados, e que o `guid` de cada nota vem do texto que você escreveu — não do HTML gerado. Essa última é a que evita a pior surpresa: enquanto o `guid` saía dos campos já formatados, qualquer melhoria de apresentação mudava a identidade de todos os cartões e reimportar o baralho **duplicava tudo** em vez de atualizar.

`estrutura.js` confere que as tags do HTML fecham na ordem certa e que cada elemento continua dentro do painel a que pertence — uma tag sobrando não quebra nada visivelmente, o navegador "conserta" e o resultado é um pedaço da tela na coluna errada. Com o tempo ele virou o lugar das regras que valem para a tela inteira:

| | regra | veio do bug |
|---|---|---|
| E6 | todo script do `index.html` está no SHELL do `sw.js` | app quebrado offline para quem já tinha instalado |
| E7 | nenhum `<dialog>` ganha `display` sem exigir `[open]` | janelas que não fechavam e se acumulavam embaixo da tela |
| E8 | `[hidden]` vence qualquer `display` de classe | painel que ficava visível apesar de escondido |
| E9 | todo clique ligado no JS aponta para um id que existe no HTML | "virar o trecho em questão" morreu calado: o código do clique continuou inteiro, o botão sumiu do HTML, e o `if ($(id))` engoliu a falta |
| E10 | contraste de texto ≥ 4,5:1 nos três temas, nos dois sentidos | campo de acertos branco no branco; roxo a 3,33:1 no tema preto |
| E11 | fundo de botão sai de um token de papel, nunca de cor fixa | cinco cores de ação escolhidas por gosto |

E9 e E10 pegam a mesma classe de defeito: **o que falha sem dar sintoma**. Um botão que não existe não dá erro no console; uma cor ilegível não quebra nada. Os dois só aparecem quando alguém tenta usar — e reclama.

Rodam junto os testes de interface, num DOM mínimo escrito à mão (sem dependência): `fumaca.js` verifica que o app carrega sem erro, `tela.js` exercita revisão, prompt de correção, bandeja e foco, e mais `material-marcas.js`, `material-dicas-questoes.js`, `questoes.js`, `questoes-ui.js`, `rascunho.js`, `fora-da-agenda.js`, `registro.js`, `edital.js`, `editais.js`, `vinculos.js`, `pre-edital.js`, `cartoes-material.js`, `apkg.js` e `colagem.js`. A lista completa está em `tests/rodar.js`.

**Cada melhoria do DOM simulado revelou um defeito real.** Enquanto `textContent` devolvia só o texto do próprio nó, qualquer painel montado por partes era medido como string vazia. Enquanto `classList` era um no-op, todo comportamento baseado em classe passava sem ser exercido. Enquanto os atributos do HTML eram ignorados, "nasce escondido" era indemonstrável. E enquanto `getContext("2d")` não existia, "desenhei e apareceu" não tinha como ser afirmado. Simulador que mente faz teste que aprova.

**Sabotagem.** Toda regra nova é quebrada de propósito depois de escrita, para confirmar que o teste morde. Foi assim que descobri asserções que passavam sem exercitar nada: `ok(condição, mensagem)` num arquivo cujo helper é `ok(mensagem, condição)` — a mensagem, sendo texto não vazio, era lida como "verdadeiro" e o bloco inteiro aprovava. E um `await` numa promessa que nunca resolvia: o teste travava e **saía com código de sucesso**. Por isso os arquivos têm vigia com prazo, e nenhum espera por promessa que possa pendurar.

Uma verificação de `tela.js` merece destaque, porque nasceu de um erro meu: **todo detector aceso tem de oferecer o seu próprio botão de correção na lista de sugestões**. Na v8.37, ao reescrever o bloco das frentes repetidas, apaguei sem querer todos os itens de correção. O botão geral continuou funcionando, nenhum teste caiu, e o usuário simplesmente deixou de ver *o que* estava errado — a pior classe de defeito, a que não dá sintoma.

O **esperado.json** congela os números de cada caso conhecido e pega a regressão: o bug que já foi corrigido uma vez e voltou. As duas primeiras regras também rodam dentro do app, na rede de segurança que cancela qualquer correção que fosse perder conteúdo.

## Como usar

- **Web/celular (recomendado)**: abra o link, cole o resultado do prompt de IA (ou digite) e exporte. No celular, use "Adicionar à tela inicial" para instalar.
- **Desktop**: `pip install -r requirements.txt` e dois cliques em `iniciar_app.bat`. Executável: `scripts\build_exe.bat` → `release\EasyAnkiCards.exe`. Desde a 19.336.0 os dados ficam guardados ao fechar, em `%LOCALAPPDATA%\EasyAnkiCards` no Windows; antes, a janela abria em modo privado e perdia tudo. São dados separados dos do navegador: para levar de um para o outro, use o backup. Se o título disser "sem internet", o site ainda não abriu ali e o que você fizer fica separado do que verá com internet.
- **Linha de comando**: `python src/easyankicards/cli.py examples/exemplo.txt --deck "Meu Baralho"`.

## Publicação (GitHub Pages)

A pasta `docs/` é servida pelo GitHub Pages. Ao atualizar, suba os arquivos de `docs/` (mantendo o `.nojekyll`). Como o service worker guarda a versão anterior, na primeira vez após publicar pode ser preciso Ctrl+Shift+R (ou desregistrar o service worker em DevTools → Application) uma única vez; depois, o app avisa das novidades sozinho.

## Licença

**MIT** — uso, cópia, modificação e distribuição livres, mantendo o aviso de copyright (veja `LICENSE`). Contribuições são bem-vindas via pull request.
