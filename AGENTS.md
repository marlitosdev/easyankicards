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
await eac.executar("questoes.adicionar", { ... })    // escrita: guarda a cópia de antes, aplica, registra
await eac.executar(nome, args, { perguntar: true })  // idem, mas a pessoa vê o resumo e confirma
```

Toda resposta é um objeto. **Nada lança exceção para fora.**

| resposta | quando |
|---|---|
| `{ ok: true, comando, resultado }` | leitura |
| `{ ok: true, comando, simulado: true, resumo, detalhes }` | `eac.simular(...)` |
| `{ ok: true, comando, resumo, resultado }` | escrita aplicada |
| `{ ok: false, comando, erro, mensagem }` | qualquer falha; `erro` é um dos códigos abaixo |

Códigos de erro: `comando_desconhecido`, `argumentos` (faltou, sobrou ou tipo errado — argumento desconhecido é erro,
não é ignorado), `recusado` (o comando olhou e não há o que fazer: texto sem cartão, questões todas repetidas, banco
ainda carregando), `nao_confirmado` (a pessoa cancelou), `sem_copia` (não deu para guardar a cópia de antes, então
nada mudou), `falhou` (o resto, com a mensagem).

### Os comandos (comandos/1)

**Leitura** — não mudam nada:

| comando | argumentos | devolve |
|---|---|---|
| `estado.resumo` | — | versão e os números do app (cartões, editais, questões, leis…) |
| `editais.listar` | — | id, nome, se está aberto, data da prova, quantas disciplinas e tópicos |
| `topicos.listar` | `edital?` (id) | disciplinas e tópicos com peso e **chave** |
| `material.ler` | `disciplina`, `topico` | o resumo e os cartões guardados do tópico |
| `questoes.listar` | `disciplina?`, `topico?`, `banca?`, `tipo?` (`ce`/`me`), `soErradas?`, `soIneditas?`, `busca?`, `limite?` | total e as questões, com gabarito e tentativas |
| `diario.listar` | `de?`, `ate?` (AAAA-MM-DD), `limite?` | sessões de estudo, da mais nova para a mais antiga |
| `cartoes.ler` | — | o texto da bancada e quantos cartões e avisos ele tem |

**Escrita** — só **acrescentam**; passam por simular → cópia de antes → aplicar → registro:

| comando | argumentos | o que faz |
|---|---|---|
| `cartoes.anexar` | `texto` | anexa cartões ao fim da bancada (o mesmo caminho do botão "Colar mais texto") |
| `material.anexarCartoes` | `disciplina`, `topico`, `texto` | anexa cartões ao material do tópico, sem apagar os que já estão lá |
| `questoes.adicionar` | `disciplina`, `topico`, `texto`, `concurso?` | lê as questões e grava no banco, ligadas ao tópico; repetidas não entram |

Fora desta lista **de propósito**: apagar, restaurar backup, chaves de API, mudar configurações. São da tela, com a
pessoa olhando.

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

Edital (para ler, não há comando de escrita ainda):
```
# Nome do concurso | prova: 2027-03-14 | horas: 20
@ Disciplina :: 10q
+ Tópico :: 5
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
extras.

Para um teste de interface, `rodar({ lojaInicial })` de `fumaca.js` carrega o app inteiro e devolve `{ api, janela,
doc }`. Ele **não** roda a inicialização do `index.html`: chame o que precisar (`api.matIniciar()`,
`api.edIniciar()`, `api.hubIniciar()`…). Se o teste tirar cópia de backup, injete uma loja em memória com
`api.bkAntesLojaDefinir(...)`.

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
   do backup, de propósito; não a coloque lá.
5. **Nada se perde em silêncio**: correção que apagaria cartão, "Saiba mais" ou etiqueta é cancelada (invariantes
   I1–I6). Antes de uma mudança grande nos dados, o app guarda uma cópia (`bkGuardarAntes`).

### Adicionar um comando

1. Se a lógica só existe dentro de um clique, tire-a de lá primeiro para uma função de negócio (foi o que aconteceu com
   `bancadaAnexar`, que saiu de `colarMaisTexto`). O comando chama essa função; a tela também. Nunca copie lógica.
2. Registre em `docs/comandos.js` com `eacComando(nome, { descricao, esquema, altera, simular, aplicar })`.
   `simular` diz com números o que vai mudar e pode recusar (`{ recusa: "motivo" }`).
3. Nome de comando é contrato: não renomeie; crie um novo.
4. Mensagens novas em `i18n.js` (pt e en), teste em `tests/comandos.js` e uma linha na tabela acima.

### Próximos passos possíveis (ainda não feitos)

- `estudo.registrar`: depende de tirar a lógica de `confirmarRegistro` (edital-ui.js), que hoje lê os campos da tela.
- Uma "pasta de pedidos" na pasta do backup automático, para uma IA de fora deixar pedidos que o app aplica ao abrir.
- Links diretos (`#cmd=...`) que abrem o app já num comando, com confirmação.
- Expor os mesmos comandos pelo WebMCP do Chrome quando ele sair da fase experimental.
