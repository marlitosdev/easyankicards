# Plano — Mostrar ao usuário como a IA trabalha no app

> **Situação em 26/12/2026, conferida no código da 19.340.0; em 27/12, da 19.344.0.** Todas as etapas estão prontas.
>
> | parte | situação | onde, ou o que falta |
> |---|---|---|
> | Etapa 1 pedir e colar | **feito** | 19.296.0 |
> | Etapa 2 o exemplo, as três dicas e "o que a IA pode fazer aqui" | **feito** | 19.340.0, `esteira-aprender.js`. A dica do alerta só aparece quando há um alerta na tela, e quem já decidiu propostas não recebe dicas (o "?" mostra). A pergunta "você leu?" da seção 8 não foi feita: desde a 19.310.0, a proposta grande só entra no aceite em lote depois de aberta |
> | Etapa 3 um toque | **feito** | Gemini direto (`pedir-gemini.js`, 19.330.0) e revisão de cartões (19.329.0); os atalhos da seção 4.5 na 19.344.0 (`pedir-atalhos.js`): ficha do tópico, menu "⋯" da agenda, pasta aberta na biblioteca e tópico sem resumo no Material de estudo |
> | Onde fica "Pedir à IA" | **feito** | 19.343.0: "🤖 Pedir à IA" e "🔌 Agentes" no alto de toda tela, com o 📥 ao lado; em "Para conferir", os três botões saíram do "⋯ Mais" (`fdCabecalho` em `foco-do-dia.js`, `iamPintar` em `conectar-claude.js`) |
> | Etapa 4 agente no navegador | feito de outro jeito | o Claude se liga ao app pela extensão (19.331.0), com `/easyankicards` (19.326.0) |
>
> O texto abaixo é o desenho original e fica como histórico: onde ele diz "hoje", leia "quando o plano foi escrito".

Objetivo: quem nunca ouviu falar em "comando" ou "agente" consegue pedir algo à IA, conferir e aceitar, sem manual.

Escrito em 18/12/2026, sobre a versão 19.295.0 (a esteira). **A Etapa 1 está feita na 19.296.0.**

---

## 1. O problema de hoje

A esteira mostra bem o que **chega**, mas nada no app ensina a fazer **chegar**.

| O que falta | Consequência |
|---|---|
| Nenhum botão inicia um pedido | A esteira abre vazia, e quem a abre não sabe o que fazer |
| Os comandos só funcionam com um agente dentro do navegador | Quem usa ChatGPT, Claude ou Gemini em outra aba fica de fora |
| Nomes técnicos (`material.anexarCartoes`) só existem no guia de agentes | O estudante não sabe o que a IA pode fazer por ele |
| Não há exemplo | A pessoa só entende "como era / como fica" depois do primeiro uso |

Por isso, só escrever uma ajuda não resolve: ela ensinaria algo que a maioria não consegue fazer. O plano junta as duas
coisas: **um jeito simples de pedir** e **a explicação no lugar e na hora em que ela serve**.

---

## 2. A ideia em uma frase

**Peça → Confira → Aceite.** Esses três passos aparecem com as mesmas palavras em todas as telas.

O usuário nunca vê o nome de um comando. Ele vê o que quer fazer:

| O usuário escolhe | O app usa por trás |
|---|---|
| 🃏 Criar cartões de um tópico | `material.anexarCartoes` |
| 📝 Escrever ou completar um resumo | `resumo.escrever` |
| ❓ Criar questões de um tópico | `questoes.adicionar` |
| ✨ Melhorar cartões fracos | `cartoes.editar` |
| 🗂️ Pôr cartões no tópico certo | `cartoes.mover` |
| 🔎 Juntar repetidos e ligar leis (sem IA) | `cartoes.juntarRepetidos`, `leis.ligar` |

---

## 3. Os três jeitos de pedir

| Jeito | Para quem | Como funciona | Situação |
|---|---|---|---|
| **Copiar e colar** | Qualquer IA, sem chave e sem instalar nada | O app monta o pedido; a pessoa cola na IA e traz a resposta de volta | Feito (19.296.0) |
| **Gemini no app** | Quem já guardou a chave | Um toque: o app pede e a resposta cai na esteira | Feito (19.330.0) |
| **Agente no navegador** | Quem usa uma IA que controla o navegador | A pessoa copia uma instrução pronta, e o agente usa os comandos | Feito de outro jeito: o Claude se liga pela extensão (19.331.0) |

Nos três, a resposta passa pela mesma conferência e para na esteira. Nada entra direto.

O primeiro é o principal: serve a todos e custa zero.

---

## 4. As telas

### 4.1 "🤖 Pedir à IA" — a tela nova

**Onde:** botão no topo da esteira. Depois, atalhos nos lugares em que a necessidade aparece (seção 4.5).

```
 🤖 Pedir à IA                                            ✖
 ① Peça   →   ② Confira   →   ③ Aceite

 O que você quer?
 [🃏 Criar cartões] [📝 Resumo] [❓ Questões] [✨ Melhorar cartões]

 De qual tópico?      Receita Federal · Direito Tributário
 ● Obrigação tributária        peso alto · sem cartões   ← sugerido
 ○ Crédito tributário          peso alto · 4 cartões
 ○ escolher outro…

 [📋 Copiar o pedido]   [✨ Pedir ao Gemini]     ver o pedido

 Agora cole na sua IA. Quando ela responder, volte e toque em:
 [📥 Colar a resposta da IA]
```

- O app já sugere o tópico (peso, data da prova e o que falta), então o caminho comum é: **copiar, colar na IA, colar de
  volta, aceitar**.
- O pedido leva o resumo do tópico, as leis ligadas e as perguntas que já existem, para a IA não repetir.
- "Ver o pedido" mostra tudo o que será enviado. Nada pessoal entra: nem nome, nem e-mail, nem diário.
- Se a resposta vier errada, a mensagem diz o que houve e o que fazer: "faltou o verso em 2 cartões", "a resposta veio
  cortada; peça 'continue' à IA", "isto é o pedido, não a resposta".

### 4.2 A esteira vazia ensina

**Onde:** a própria esteira, no lugar do texto de hoje.

```
 Nada para conferir.
 ① Peça à IA    ② Confira como era e como fica    ③ Aceite o que quiser
 [🤖 Pedir à IA]   [👀 Ver um exemplo]   [🔎 Procurar o que arrumar]
```

### 4.3 "Ver um exemplo"

**Onde:** abre na própria esteira, com uma faixa "EXEMPLO: nada aqui vai para o seu material".

Três propostas de mentira: um cartão novo, um cartão reescrito e um com alerta. A pessoa marca, ajusta, aceita e desfaz de
verdade, só que nada é gravado. É o jeito mais rápido de entender, e sem medo de estragar.

### 4.4 A primeira vez

**Onde:** na esteira, quando chega a primeira proposta real.

Três dicas curtas, uma por vez, ao lado do que explicam. "Entendi" passa para a próxima, "pular" encerra.

1. Em "Como era / Como fica": *"À esquerda, o que você tem hoje. À direita, o que a IA propõe."*
2. No alerta ⚠: *"O que é duvidoso já vem desmarcado. Marque só se concordar."*
3. Em "Aceitar": *"Só entra depois deste toque. Dá para desfazer em Decididas."*

Aparecem uma vez só. O "?" da esteira mostra de novo.

### 4.5 Atalhos no lugar certo

| Onde | Quando aparece | O que abre |
|---|---|---|
| Tópico, na agenda e no edital | O tópico não tem cartões | "Pedir cartões à IA", com o tópico já escolhido |
| Biblioteca de cartões | Há cartões fracos | "Melhorar com a IA" |
| Material de estudo | O resumo está vazio | "Pedir resumo à IA" |

Os fluxos atuais ("Preparar o tópico", "Pedir cartões à IA", "Melhorar cartões") **continuam como estão**. O atalho entra
ao lado, não no lugar.

### 4.6 "O que a IA pode fazer aqui"

**Onde:** no "?" da esteira.

| Pode propor | Não pode |
|---|---|
| Cartões, resumos, questões | Aceitar as próprias propostas |
| Melhorar, mover e juntar cartões | Apagar de vez ou restaurar backup |
| Ligar leis aos tópicos | Registrar estudo ou responder questão por você |
| | Escrever texto de lei: você traz o arquivo oficial |
| | Ver ou mudar suas chaves e configurações |

A coluna "Pode" sai da lista real de comandos. Comando novo sem explicação faz o teste falhar, então a ajuda nunca fica
velha.

---

## 5. As etapas

Cada etapa é uma versão com testes, sabotagem e conferência no navegador.

### Etapa 1 · Pedir e colar — FEITA (19.296.0)

- Tela "Pedir à IA": cartões, resumo e questões, juntos ou separados; o tópico que mais precisa já vem marcado.
- De onde a IA tira o conteúdo: o resumo do tópico, o material que você manda junto, ou o que ela já sabe. Neste último,
  tudo chega com alerta e fica fora do "Aceitar tudo sem alerta".
- A primeira linha da resposta diz o tópico: se você trocar de tópico no app, ela vai para o lugar certo.
- A resposta cortada entra até onde veio, com o último item desmarcado, e o app monta o pedido de continuação.
- A esteira vazia mostra os três passos e o botão.
- Falta verificar: uma resposta real de ChatGPT, Claude ou Gemini. Os testes usam respostas escritas para eles.

### Etapa 2 · Aprender fazendo

- O exemplo, as três dicas da primeira vez e "O que a IA pode fazer aqui".

### Etapa 3 · Um toque

- Gemini direto na esteira, com o custo no painel de consumo que já existe.
- Os atalhos da seção 4.5 e "Melhorar cartões".

### Etapa 4 · Agente no navegador

- Botão "Copiar a instrução para o agente", com o que ele deve ler primeiro e as regras.
- Teste com um agente real, do pedido ao aceite. Até lá, esta opção aparece como "experimental".

---

## 6. O formato da resposta

São os mesmos blocos do "Preparar o tópico", com uma linha a mais no começo. Assim há um formato só no app, e a mesma
resposta serve nas duas telas.

```
TOPICO: Direito Tributário › Obrigação tributária
[CARTOES]
## Ramo — Fato gerador
Pergunta :: Resposta
+ Saiba mais
[/CARTOES]
```

Blocos de texto, e não JSON: IAs erram menos, dá para ler a olho nu, e um erro num cartão não derruba a resposta inteira.
O fechamento do bloco mostra se a resposta veio cortada.

---

## 7. Como saber que funcionou

| Medida | Meta |
|---|---|
| Toques no app, do "Pedir à IA" ao aceite | até 5 |
| Primeira vez, sem ler ajuda | chegar ao aceite |
| Resposta com defeito | sempre explica o que houve; nunca entra calada |
| Fluxos atuais de IA | continuam iguais, com os testes de hoje passando |

O registro do app guarda cada etapa (pedido copiado, resposta colada, propostas criadas, aceitas e recusadas). Se alguém
travar, o diagnóstico mostra em que ponto.

---

## 8. Riscos

- **A IA inventa.** Nenhuma tela impede isso. O pedido exige a fonte, e a conferência continua sendo sua.
- **Aceitar sem ler.** "Aceitar tudo" é prático e perigoso. Na Etapa 2, o primeiro aceite em lote de cartões novos
  pergunta se você leu.
- **Telas demais.** O app já tem outros botões de pedido à IA. Depois da Etapa 3, vale medir o uso e decidir se algum
  deles deve ser unido a este. Nada sai sem você decidir.
