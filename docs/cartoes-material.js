/* =====================================================================
 * SALVAR CARTÕES NO MATERIAL DE ESTUDO
 *
 * Até aqui o cartão saía do app e não voltava: virava .apkg e sumia para
 * dentro do Anki. Na hora de revisar um tópico, o material tinha o resumo
 * e não tinha as perguntas que aquele resumo gerou — que é justamente o
 * que se quer reler antes da prova.
 *
 * O depósito já existia (matResumos[chave].cartoes, desde a v8.62); o que
 * faltava era o caminho até ele, e a decisão de PARA QUAL tópico cada
 * cartão vai.
 *
 * Três degraus, do barato ao caro:
 *   1. as etiquetas do próprio cartão      (grátis, instantâneo)
 *   2. a IA lendo o conteúdo               (só o que sobrou)
 *   3. "assuntos gerais da disciplina"     (o resto, sem palpite)
 *
 * Nada é gravado sem a sua conferência — mesmo o degrau 1, porque
 * etiqueta errada é tão fácil de escrever quanto etiqueta certa.
 * ===================================================================== */

const CM_GERAL = "(assuntos gerais)";

function cmNormal(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/* A CHAVE DO TÓPICO É A DO MATERIAL — não uma parecida.
 *
 * Esta função normalizava agressivamente (sem acento, sem pontuação) e
 * matChave() apenas passa para minúsculas. Resultado: "Lei Federal nº
 * 4.320/1964" virava "lei federal n 4 320 1964" aqui e "lei federal nº
 * 4.320/1964" lá. Todo tópico com acento ou pontuação recebia DUAS gavetas,
 * e os cartões gravados iam para a que a agenda e o editor nunca abrem.
 *
 * cmNormal continua existindo — mas só para COMPARAR nomes, nunca para
 * endereçar. Comparar quer tolerância; endereçar quer exatidão. */
function cmChave(disciplina, topico) {
  if (typeof matChave === "function") return matChave(disciplina, topico);
  return String(disciplina + "›" + topico).toLowerCase();
}

/* A gaveta "assuntos gerais" de cada disciplina. Precisa de chave própria
 * e improvável: se fosse "geral", um edital com um tópico chamado "Geral"
 * despejaria os cartões soltos em cima de um tópico real. */
function cmChaveGeral(disciplina) {
  return cmChave(disciplina, CM_GERAL);
}

/* ------------------------------------------------------------------
 * DEGRAU 1 — as etiquetas do cartão
 * O app já escreve etiquetas como "Direito Financeiro::Restos a pagar";
 * quem gerou o cartão a partir de um tópico tem essa informação de graça.
 * ------------------------------------------------------------------ */
function cmClassificarLocal(cards, plano) {
  /* NADA AQUI É APLICADO. Tudo o que esta função produz é SUGESTÃO.
   *
   * Na v8.76 ela preenchia o destino direto, e o resultado com 843 cartões
   * reais foi ruim: casar nome de tópico dentro das etiquetas acerta muito
   * quando o tópico tem nome longo e específico, e erra em silêncio quando
   * ele é curto e genérico — um edital com "Bens", "Ação" ou "Governança"
   * atrai cartão de qualquer matéria. Sugerir 500 destinos e aplicá-los
   * todos é o mesmo que não perguntar nada.
   *
   * As etiquetas NÃO chegam aqui como foram escritas. Medi com o leitor do
   * próprio app:
   *   "Direito Financeiro::Restos a pagar" → tags [] (foi parar no VERSO)
   *   "Direito Financeiro"                 → ["Direito", "Financeiro"]
   *   "Direito_Financeiro Restos_a_pagar"  → ["Direito_Financeiro", ...]
   * Comparar etiqueta a etiqueta com o nome do tópico, como eu fazia,
   * errava em todos esses casos. O jeito que sobrevive é juntar tudo numa
   * frase só, trocar "_" por espaço, e procurar o NOME dentro dela.
   *
   * A busca é por palavra inteira e prefere o nome mais LONGO: "Bens" não
   * pode ganhar de "Bens públicos" só por aparecer dentro dele. */
  const cabe = (agulha, palheiro) => {
    if (!agulha) return false;
    const k = palheiro.indexOf(agulha);
    if (k < 0) return false;
    const antes = k === 0 ? " " : palheiro[k - 1];
    const dep = k + agulha.length >= palheiro.length ? " " : palheiro[k + agulha.length];
    return /\s/.test(antes) && /\s/.test(dep);
  };

  const tops = (plano || []).map((i) => ({ i, n: cmNormal(i.nome) }))
    .sort((a, b) => b.n.length - a.n.length);
  const discs = [];
  (plano || []).forEach((i) => {
    if (!discs.some((d) => d.nome === i.disciplina))
      discs.push({ nome: i.disciplina, n: cmNormal(i.disciplina) });
  });
  discs.sort((a, b) => b.n.length - a.n.length);

  return (cards || []).map((c, k) => {
    const bruto = (c.tags || []).concat([c.titulo || ""]).join(" ");
    /* cmNormal já troca "_" e ":" por espaço (tudo que não é letra ou
     * número vira espaço) — não repito isso aqui: código defensivo que
     * nenhuma sabotagem consegue quebrar é código que mente sobre o que
     * está protegendo. */
    const palheiro = " " + cmNormal(bruto) + " ";

    const top = tops.find((x) => cabe(x.n, palheiro));
    if (top) {
      return { card: c, n: k, destino: null,
               sugestao: { disciplina: top.i.disciplina, topico: top.i.nome },
               via: "etiqueta" };
    }
    /* etiqueta que casa com a DISCIPLINA mas não com o tópico já resolve
     * metade: o cartão vai para os assuntos gerais dela, não para o limbo */
    const d = discs.find((x) => cabe(x.n, palheiro));
    if (d) {
      return { card: c, n: k, destino: null,
               sugestao: { disciplina: d.nome, topico: CM_GERAL },
               via: "etiqueta_disciplina" };
    }
    return { card: c, n: k, destino: null, sugestao: null, via: "sem_pista" };
  });
}

/* Manda para "(assuntos gerais)" de UMA disciplina escolhida.
 *
 * A versão anterior usava cmPlano[0].disciplina — a PRIMEIRA do edital — e
 * o comentário dizia "a disciplina mais provável", o que era falso. No
 * edital do TCE-PE a primeira é Língua Portuguesa, e foi para lá que
 * foram parar as perguntas sobre Orçamento Base Zero. */
function cmParaGerais(itens, disciplina, soSemDestino) {
  if (!disciplina) return 0;
  let n = 0;
  (itens || []).forEach((x) => {
    if (soSemDestino !== false && x.destino) return;
    x.destino = { disciplina, topico: CM_GERAL };
    x.via = "manual";
    n++;
  });
  return n;
}

/* ------------------------------------------------------------------
 * DEGRAU 2 — o prompt
 * Leva SÓ os cartões sem destino e a lista de tópicos. Sem datas, sem
 * pesos, sem o resto do edital: quanto menor a tarefa, melhor a resposta.
 * ------------------------------------------------------------------ */
function cmPrompt(itens, plano, nomeEdital, parte) {
  const cartoes = (itens || []).map((x) =>
    "[" + (x.n + 1) + "] " + String(x.card.front || "").slice(0, 180)).join("\n");
  const topicos = (plano || []).map((i) => "- " + i.disciplina + " > " + i.nome).join("\n");
  const txt = t("cm_prompt", { edital: nomeEdital || "", cartoes, topicos, geral: CM_GERAL });
  /* (19.355.0) a parte de um pedido dividido diz qual é, no alto: a IA responde só aquela, e quem cola sabe de onde veio */
  if (!parte || !(parte.de > 1)) return txt;
  return t("cm_prompt_parte", { k: parte.k, de: parte.de, n: (itens || []).length }) + "\n\n" + txt;
}

/* ------------------------------------------------------------------
 * (19.355.0) O PEDIDO EM PARTES
 * Com centenas de cartões sem destino, um pedido só ficava enorme: a IA cortava a resposta no meio, ou respondia só os
 * primeiros. Acima de CM_PARTE cartões o pedido vai em partes, na ordem da lista. A numeração continua a da tela ([1],
 * [2]…), única em todas as partes: a resposta de uma parte nunca acerta o cartão de outra.
 * ------------------------------------------------------------------ */
const CM_PARTE = 40;

/* os números (x.n) de cada parte, na ordem da lista */
function cmPartes(itens, max) {
  const tam = Math.max(1, max || CM_PARTE);
  const lista = (itens || []).map((x) => x.n);
  const partes = [];
  for (let i = 0; i < lista.length; i += tam) partes.push(lista.slice(i, i + tam));
  return partes;
}

/* de qual parte é cada cartão que a resposta classificou: { índice da parte: quantos } */
function cmPartesDaResposta(achados, partes) {
  const onde = {};
  (partes || []).forEach((p, k) => p.forEach((n) => { onde[n] = k; }));
  const conta = {};
  (achados || []).forEach((a) => {
    const k = onde[a.n];
    if (k === undefined) return;
    conta[k] = (conta[k] || 0) + 1;
  });
  return conta;
}

/* (19.355.0) A PROTEÇÃO DA COLAGEM. Repetido parte a parte, o engano mais comum é colar o PEDIDO (o que acabou de ir
 * para a área de transferência) na caixa da resposta. O pedido tem a lista dos cartões ("[12] Pergunta…") e a linha do
 * formato ("~ <número…"); a resposta tem linhas "~ 12 :: …". marca: a primeira linha do pedido, no idioma da tela.
 *   ehPedido  é o pedido, sem nenhuma linha de resposta: não há o que aplicar
 *   junto     o pedido veio junto com a resposta (a conversa inteira copiada): vale só o que é resposta */
function cmConferirPedido(txt, marca) {
  const s = String(txt || "");
  const linhas = s.split(/\r?\n/);
  const cartoes = linhas.filter((l) => /^\s*\[\d+\]\s/.test(l)).length;
  const respostas = linhas.filter((l) => /^\s*~\s*\d+\s*::/.test(l)).length;
  const m = String(marca || "").trim().slice(0, 40);
  const temMarca = !!(m && s.indexOf(m) >= 0);
  const temFormato = /^\s*~\s*</m.test(s);
  const pareceP = temMarca || (cartoes >= 2 && temFormato) || (cartoes >= 3 && !respostas);
  return { ehPedido: pareceP && !respostas, junto: pareceP && respostas > 0, respostas };
}

/* "~ 3 :: Direito Financeiro > Restos a pagar" */
function cmLerResposta(txt, itens, plano) {
  const porNome = {};
  (plano || []).forEach((i) => { porNome[cmNormal(i.nome)] = i; });
  const porDisc = {};
  (plano || []).forEach((i) => { porDisc[cmNormal(i.disciplina)] = i.disciplina; });
  const porNumero = {};
  (itens || []).forEach((x) => { porNumero[x.n + 1] = x; });

  const achados = [], ignoradas = [];
  String(txt || "").split("\n").forEach((l, li) => {
    const bruta = l.trim();
    if (!bruta) return;
    if (!/^~/.test(bruta)) { ignoradas.push({ linha: li + 1, txt: bruta.slice(0, 60) }); return; }
    const p = bruta.replace(/^~\s*/, "").split("::").map((x) => x.trim());
    const num = parseInt(p[0], 10);
    const item = porNumero[num];
    if (!item) { ignoradas.push({ linha: li + 1, txt: bruta.slice(0, 60), motivo: "cartao_inexistente" }); return; }

    const alvo = String(p[1] || "");
    const nomeTop = alvo.split(">").pop().trim();
    const nomeDisc = alvo.indexOf(">") >= 0 ? alvo.split(">")[0].trim() : "";
    const top = porNome[cmNormal(nomeTop)];
    if (top) { achados.push({ n: item.n, destino: { disciplina: top.disciplina, topico: top.nome }, via: "ia" }); return; }
    /* a IA pode dizer só a disciplina, ou mandar para os gerais — as duas
     * são respostas válidas e melhores que inventar um tópico */
    const soDisc = porDisc[cmNormal(nomeDisc)];
    const discPeloTopico = porDisc[cmNormal(nomeTop)];
    /* a IA dizer só a disciplina é resposta válida e honesta */
    if (discPeloTopico && !nomeDisc) {
      achados.push({ n: item.n, destino: { disciplina: discPeloTopico, topico: CM_GERAL }, via: "ia_geral" });
      return;
    }
    /* a IA dizer uma disciplina real e um tópico que NÃO existe é outra
     * coisa: ela inventou. Vai para os gerais igual, mas com o nome
     * inventado à mostra na conferência — redirecionar em silêncio
     * esconderia exatamente o erro que a conferência existe para pegar. */
    if (soDisc) {
      achados.push({ n: item.n, destino: { disciplina: soDisc, topico: CM_GERAL },
                     via: "ia_inventou", inventado: nomeTop });
      return;
    }
    ignoradas.push({ linha: li + 1, txt: bruta.slice(0, 60), motivo: "topico_inexistente" });
  });
  return { achados, ignoradas };
}

/* ------------------------------------------------------------------
 * GRAVAR
 * Cada cartão vira uma linha no formato do app, com o concurso como
 * ETIQUETA — assim a marca viaja com o cartão, aparece na revisão e
 * sobrevive à exportação de volta para o Anki.
 * ------------------------------------------------------------------ */
/* O "::" separa os campos do material, então sobra-se um "::" solto dentro do
 * texto vira " — ". MAS o "::" DENTRO de uma lacuna ({{c1::resposta::dica}}) é
 * da lacuna, não do material: trocá-lo estraga o cartão ("{{c1 — resposta}}" não
 * é lacuna nenhuma, e o cartão vira texto solto). Só se mexe fora das lacunas. */
function cmCampo(s) {
  return String(s || "").split(/(\{\{c\d+::[\s\S]*?\}\})/).map((p, i) => (i % 2 ? p : p.replace(/\s*::\s*/g, " — ")))
    .join("").replace(/\r?\n+/g, " ").trim();
}

function cmLinhaCartao(c, concurso) {
  /* O "::" é o separador de campos do material. Qualquer "::" que sobre
   * dentro do texto OU das etiquetas cria um campo a mais, e o leitor do
   * próprio app devolve o cartão mutilado — testei: com a etiqueta
   * hierárquica "Direito Financeiro::Restos a pagar", o cartão voltava com
   * tags ["TCE-PE_2026"] e a disciplina PERDIDA. A hierarquia do Anki é
   * bonita, mas aqui ela custa o dado; então vira "_". */
  const limpa = cmCampo;
  const achata = (tg) => String(tg).replace(/::/g, "_").replace(/\s+/g, "_");
  const tags = (c.tags || []).map(achata).filter(Boolean);
  const marca = "concurso_" + String(concurso || "").replace(/\s+/g, "_");
  if (concurso && tags.indexOf(marca) < 0) tags.push(marca);
  return limpa(c.front) + " :: " + limpa(c.back) + (tags.length ? " :: " + tags.join(" ") : "");
}

/* O CARTÃO INTEIRO, NÃO SÓ A LINHA.
 * "@ título" (acima) e "+ saiba mais" (abaixo) eram jogados fora ao gravar no
 * material — por isso o cartão do botão "N cartões" perdia a trilha e a
 * explicação que o da bancada mantém. Devolve as linhas do bloco, na ordem em
 * que o leitor do app as espera. MC continua degradando para Básico (as
 * alternativas não cabem numa linha só). */
function cmExtrasCartao(c) {
  const um = cmCampo;
  const antes = [], depois = [];
  const tit = um(c && c.titulo);
  if (tit) antes.push("@ " + tit);
  String((c && c.more) || "").split(/<br\s*\/?>|\r?\n/i).forEach((l) => {
    const x = um(l).replace(/^\+\s*/, "");
    if (x) depois.push("+ " + x);
  });
  return { antes, depois };
}

function cmBlocoCartao(c, concurso) {
  const e = cmExtrasCartao(c);
  return e.antes.concat([cmLinhaCartao(c, concurso)], e.depois);
}

/* Idempotente: salvar duas vezes o mesmo lote não duplica nada. A
 * comparação é pela FRENTE do cartão, que é o que identifica a pergunta —
 * o verso pode ter sido corrigido no meio do caminho. */
/* Grava e devolve um RECIBO: exatamente quais linhas foram acrescentadas
 * em cada tópico. Sem isto não existe desfazer — e a primeira coisa que
 * aconteceu no uso real foi 843 cartões irem para o lugar errado sem
 * caminho de volta. */
function cmAplicar(destinos, concurso, gravar) {
  const porChave = {};
  (destinos || []).forEach((d) => {
    if (!d || !d.destino) return;
    const ch = d.destino.topico === CM_GERAL
      ? cmChaveGeral(d.destino.disciplina)
      : cmChave(d.destino.disciplina, d.destino.topico);
    (porChave[ch] = porChave[ch] || { destino: d.destino, itens: [] }).itens.push(d);
  });

  let novos = 0, repetidos = 0, topicos = 0;
  const recibo = [];
  Object.keys(porChave).forEach((ch) => {
    const g = porChave[ch];
    const antes = (typeof matResumos === "object" && matResumos[ch]
      && matResumos[ch].cartoes) || "";
    const jaTem = new Set(antes.split("\n")
      .filter((l) => !/^\s*[@+]/.test(l))
      .map((l) => cmNormal(l.split("::")[0])).filter(Boolean));

    const linhas = [];
    g.itens.forEach((d) => {
      const bloco = cmBlocoCartao(d.card, concurso);
      const frente = cmNormal(cmLinhaCartao(d.card, concurso).split("::")[0]);
      if (jaTem.has(frente)) { repetidos++; return; }
      jaTem.add(frente);
      bloco.forEach((l) => linhas.push(l));
      novos++;
    });
    if (!linhas.length) return;
    topicos++;
    recibo.push({ chave: ch, linhas: linhas.slice(),
                  disciplina: g.destino.disciplina, topico: g.destino.topico });
    const texto = (antes ? antes.replace(/\s*$/, "") + "\n" : "") + linhas.join("\n");
    gravar(ch, texto, { disciplina: g.destino.disciplina,
                        topico: g.destino.topico, concurso: concurso || "" });
  });
  return { novos, repetidos, topicos, recibo, concurso: concurso || "",
           quando: new Date().toISOString() };
}

/* DESFAZER: tira do material exatamente as linhas do recibo, e só elas.
 * Não apaga o tópico nem toca no que já estava lá antes — inclusive o que
 * você escreveu à mão entre a gravação e o arrependimento. */
function cmDesfazer(recibo, gravar, lerAtual) {
  let removidas = 0, topicos = 0;
  ((recibo && recibo.recibo) || []).forEach((r) => {
    const atual = lerAtual(r.chave);
    if (!atual) return;
    /* Conta as ocorrências: uma linha "+ …" igual à de OUTRO cartão que já
     * estava lá não pode sair junto — só o tanto que o recibo gravou. */
    const fora = new Map();
    r.linhas.forEach((l) => fora.set(l, (fora.get(l) || 0) + 1));
    /* De trás para a frente: o que o recibo gravou foi acrescentado no fim. */
    const sobrou = atual.split("\n").reverse().filter((l) => {
      const n = fora.get(l) || 0;
      if (!n) return true;
      fora.set(l, n - 1);
      removidas++; return false;
    }).reverse();
    if (sobrou.length === atual.split("\n").length) return;
    topicos++;
    gravar(r.chave, sobrou.join("\n").replace(/^\s+|\s+$/g, ""),
           { disciplina: r.disciplina, topico: r.topico });
  });
  return { removidas, topicos };
}

/* Quanto de cada degrau — para o cabeçalho da conferência dizer, antes de
 * qualquer trabalho, o que vai dar trabalho. */
function cmContar(itens) {
  const c = { etiqueta: 0, etiqueta_disciplina: 0, ia: 0, ia_geral: 0,
              ia_inventou: 0, manual: 0, sem_pista: 0 };
  (itens || []).forEach((x) => { c[x.via] = (c[x.via] || 0) + 1; });
  c.comDestino = (itens || []).filter((x) => x.destino).length;
  c.comSugestao = (itens || []).filter((x) => !x.destino && x.sugestao).length;
  c.total = (itens || []).length;
  return c;
}
