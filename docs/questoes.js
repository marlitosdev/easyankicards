/* =====================================================================
 * QUESTÕES — arquivo próprio
 *
 * Por que arquivo próprio, e não dentro da gaveta do tópico como o resumo,
 * os cartões e a lei seca: uma questão de "Princípios orçamentários" da FGV
 * serve para o TCE-PE e serve para o ISS Caruaru. Presa ao tópico de um
 * edital, ela teria de ser duplicada a cada concurso novo — e duplicata é
 * onde o estudo começa a mentir sobre o quanto foi feito.
 *
 * Cada questão guarda a CHAVE do tópico (disciplina›tópico, a mesma regra de
 * endereçamento do material), então continua sendo possível perguntar "as
 * questões deste resumo" sem que ela pertença ao resumo.
 *
 * FORMATO CANÔNICO (o que a IA devolve e o que o app lê)
 *
 *   ? CE :: FGV :: Enunciado da afirmação a julgar
 *   = C :: Comentário explicando por que está certa
 *
 *   ? ME :: Cebraspe :: Enunciado da pergunta
 *   A) primeira opção
 *   B) segunda opção
 *   C) terceira opção
 *   = B :: Comentário explicando a resposta
 *
 * CE = certo/errado (gabarito "C" ou "E").
 * ME = múltipla escolha (gabarito é a letra).
 * A banca é opcional: deixar vazio é resposta honesta, inventar não é.
 * ===================================================================== */

const QS_CHAVE_LOJA = "eac_questoes";
const QS_TIPOS = ["ce", "me"];
let qsBanco = [];

function qsNormal(s) {
  return String(s == null ? "" : s)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
}

/* (19.171.0) CÓDIGO QUE NÃO É TEXTO, NAS QUESTÕES. A tela de questões não desenha "$…$": o que a IA escreveu em
 * código aparece cru — "$\rightarrow$" no meio do exemplo, "R\$ 180 milhões" (o cifrão escapado do Markdown). O
 * símbolo solto vira o próprio símbolo (matTexSoSimbolo, o mesmo do resumo) e "\$" vira "$". Fórmula de verdade fica.
 * Devolve { x, n }: o texto e quantas trocas. */
function qsTextoSemCodigo(s) {
  let x = String(s == null ? "" : s);
  let n = 0;
  if (x.indexOf("$") < 0) return { x, n };
  if (typeof matTexConverterTexto === "function" && x.indexOf("$\\") >= 0) {
    const cv = matTexConverterTexto(x, "simbolos"); n += cv.simb || 0; x = cv.texto;
  }
  x = x.replace(/\\\$/g, () => { n++; return "$"; });
  return { x, n };
}
/* as questões já gravadas, uma vez ao carregar: { questoes, trocas } */
function qsLimparCodigoBanco() {
  let questoes = 0, trocas = 0;
  (qsBanco || []).forEach((q) => {
    let mudou = 0;
    ["enunciado", "comentario"].forEach((c) => {
      if (typeof q[c] !== "string") return;
      const r = qsTextoSemCodigo(q[c]); if (r.n) { q[c] = r.x; mudou += r.n; }
    });
    (Array.isArray(q.opcoes) ? q.opcoes : []).forEach((o) => {
      if (!o || typeof o.txt !== "string") return;
      const r = qsTextoSemCodigo(o.txt); if (r.n) { o.txt = r.x; mudou += r.n; }
    });
    if (mudou) { questoes++; trocas += mudou; }
  });
  return { questoes, trocas };
}
function qsLimparCodigoEGravar() {
  const r = qsLimparCodigoBanco();
  if (!r.questoes) return r;
  if (qsSalvar()) { try { matReg("questao", "código trocado por símbolo nas questões gravadas", r.trocas + " troca(s) em " + r.questoes + " questão(ões)"); } catch (e) {} }
  return r;
}

function qsCarregar(lerLoja) {
  /* (v19.18.0) moram no IndexedDB: chegam em segundo plano — até lá, gravar é recusado (ver idb-questoes.js) */
  if (!lerLoja && typeof qsNoIdb === "function" && qsNoIdb()) {
    qsBanco = [];
    /* (19.39.0) e REDESENHA a tela de Questões quando chegam: ela era montada antes, vazia ("Nenhuma questão
     * ainda"), e só se refazia ao mexer num filtro — com 595 questões no banco */
    qsIdbCarregar((v) => {
      qsBanco = v;
      /* (19.171.0) a limpeza do código grava DEPOIS que o carregamento termina (antes disso gravar é recusado) */
      Promise.resolve().then(() => { try { qsLimparCodigoEGravar(); } catch (e) {} });
      try { if (typeof qsUiRender === "function") qsUiRender(); } catch (e) {}
      try { if (typeof qsUiPintarBotaoResumo === "function") qsUiPintarBotaoResumo(); } catch (e) {}
    });
    return qsBanco;
  }
  let cru = null;
  if (lerLoja) cru = lerLoja(QS_CHAVE_LOJA);
  else { try { cru = localStorage.getItem(QS_CHAVE_LOJA); } catch (e) { cru = null; } }
  try {
    const v = JSON.parse(cru || "[]");
    qsBanco = Array.isArray(v) ? v : [];
  } catch (e) { qsBanco = []; }
  /* (19.171.0) o código que não é texto, nas questões já gravadas (só no carregamento do app, não na leitura de um backup) */
  if (!lerLoja) { try { qsLimparCodigoEGravar(); } catch (e) {} }
  /* ainda no localStorage, e o navegador tem IndexedDB: muda de casa em segundo plano (só apaga daqui conferido) */
  if (!lerLoja && typeof qsIdbMigrar === "function" && qsIdbSuportado()) qsIdbMigrar();
  return qsBanco;
}

/* (v19.18.0) GRAVAR NÃO FALHA MAIS CALADO. O catch vazio daqui deixava sumir, sem aviso, a questão nova ou a resposta
 * quando o localStorage enchia. Agora a falha vai ao registro e avisa (uma vez por sessão, para não virar enxurrada). */
let qsAvisouFalha = false;
function qsAvisarFalha(chaveI18n, detalhe) {
  try { reg("ERRO", "questões: gravação não feita", detalhe || chaveI18n); } catch (e) {}
  if (qsAvisouFalha) return;
  qsAvisouFalha = true;
  try { uiAlert(t(chaveI18n)); } catch (e) {}
}
function qsSalvar(gravar, chave) {
  const txt = JSON.stringify(qsBanco);
  if (gravar) { gravar(QS_CHAVE_LOJA, txt); return true; }
  if (typeof qsNoIdb === "function" && qsNoIdb()) {
    /* ainda não chegaram do IndexedDB: gravar agora trocaria TODAS as questões pelas poucas que estão na memória */
    if (qsEsperandoIdb || qsFalhouLer) { qsAvisarFalha("qs_ainda_carregando", "ainda carregando do IndexedDB"); return false; }
    qsIdbGravar(txt);
  } else {
    try { localStorage.setItem(QS_CHAVE_LOJA, txt); }
    catch (e) { qsAvisarFalha("qs_sem_espaco", (e && e.name) || "erro"); return false; }
  }
  /* mesma ponte do material: sem ela, a questão recém-criada só aparecia
   * na agenda depois de recarregar a página */
  try { if (typeof edAvisarMudanca === "function") edAvisarMudanca(chave); }
  catch (e) {}
  return true;
}

function qsTodas() { return qsBanco; }

let qsSeq = 0;
function qsNovoId() {
  qsSeq++;
  return "q" + Date.now().toString(36) + qsSeq.toString(36);
}

/* ---------------------------------------------------------------------
 * O PROMPT
 *
 * O trabalho da IA é TRANSFORMAR o que já está no resumo, não inventar
 * matéria nova: um texto que já é questão vira questão respondível; um
 * texto corrido vira questões sobre o que ele afirma. O que ele não diz,
 * a IA não deve supor.
 * ------------------------------------------------------------------- */
/* PROMPT PARA UM CADERNO COM FONTES CARREGADAS (NotebookLM e afins).
 *
 * A diferença que justifica um prompt separado: ali a IA já tem o
 * material e responde ancorada nele. O prompt genérico pede "gere
 * questões sobre este texto" e não manda texto nenhum — no caderno isso
 * desperdiça a única vantagem real do lugar, e ainda deixa a porta
 * aberta para a IA responder de memória, que é como entram no banco as
 * questões com contexto errado.
 *
 * Aqui as instruções são o contrário: SÓ o que está nas fontes, e a
 * citação de onde saiu dentro do comentário — que é o que permite,
 * meses depois, conferir a questão contra o material em vez de
 * acreditar nela. */
function qsPromptCaderno(ctx) {
  const c = ctx || {};
  return t("qs_prompt_caderno", {
    disciplina: c.disciplina || "?",
    topico: c.topico || "?",
    concurso: c.concurso || "?",
  });
}

function qsPrompt(texto, ctx) {
  const c = ctx || {};
  const out = t("qs_prompt", {
    disciplina: c.disciplina || "?",
    topico: c.topico || "?",
    concurso: c.concurso || "?",
    texto: String(texto || "").slice(0, 12000),
  });
  /* Q2 — pedido a partir de um RAMO: a IA fica sabendo que as questões são SÓ dele */
  return c.ramoNome ? qsPromptComRamo(out, c.ramoNome) : out;
}
/* (v18.84.0) OS RAMOS ORIENTAM O PEDIDO.
 * Com ramos marcados, a IA distribui as questões entre eles e diz a qual cada uma pertence (linha RAMO:), e a questão
 * já nasce ligada ao ramo. Sem ramos, ela pode SUGERIR a divisão — os nomes voltam como ramos a criar. O bloco entra
 * antes do FORMATO, no prompt comum e no do caderno. */
function qsPromptComRamos(prompt, ramos, sugerir) {
  const lista = (ramos || []).filter((r) => r && r.nome);
  if (!lista.length && !sugerir) return prompt;
  const bloco = lista.length
    ? t("qs_prompt_ramos", { lista: lista.map((r) => "- " + r.nome + (r.foco ? " — " + t("qs_prompt_ramos_foco", { f: r.foco }) : "")).join("\n") })
    : t("qs_prompt_ramos_sugerir");
  const s = String(prompt);
  const m = s.match(/\n\n(?:FORMATO|FORMAT)\b/);
  if (!m) return s + "\n\n" + bloco;
  return s.slice(0, m.index) + "\n\n" + bloco + s.slice(m.index);
}
/* (v18.84.0) O PLANO DE EXTRAÇÃO.
 * Material de fora (aula, PDF, caderno) é grande e a IA tende a tirar questão do começo e parar. Com o plano, ela
 * primeiro percorre o material e escreve o CAMINHO — ramo a ramo, os assuntos que viram questão — e depois segue esse
 * caminho, marcando RAMO: e ASSUNTO: em cada questão. O app lê o plano, mostra o que já tem questão e monta o pedido
 * da continuação com o que falta. */
function qsPromptComPlano(prompt) {
  const bloco = t("qs_prompt_plano");
  const s = String(prompt);
  const m = s.match(/\n\n(?:FORMATO|FORMAT)\b/);
  if (!m) return s + "\n\n" + bloco;
  return s.slice(0, m.index) + "\n\n" + bloco + s.slice(m.index);
}
/* o assunto sem o "onde está" (parênteses ou travessão no fim), para comparar */
function qsAssuntoChave(a) {
  return qsNormal(String(a || "").replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+[—–-]\s+.*$/, "")).replace(/\s+/g, " ").trim();
}
/* o bloco [PLANO] da resposta: [{ ramo, assunto }] e os ramos "sem conteúdo no material" */
function qsLerPlano(txt) {
  const s = String(txt || "");
  const out = { itens: [], semConteudo: [], tem: false };
  const re = /\[\s*PLANO\s*\]([\s\S]*?)(?:\[\s*\/\s*PLANO\s*\]|(?=\[\s*QUEST[ÃA]O\s*\])|$)/gi;
  let m;
  while ((m = re.exec(s))) {
    out.tem = true;
    let ramo = "";
    m[1].split(/\r?\n/).forEach((l0) => {
      const l = l0.trim();
      if (!l) return;
      const mr = l.match(/^RAMO\s*:\s*(.*)$/i);
      if (mr) {
        const partes = mr[1].split(/\s+[—–-]\s+/);
        ramo = partes[0].trim();
        if (partes.length > 1 && /sem conte[úu]do|no content|not covered/i.test(partes.slice(1).join(" "))) out.semConteudo.push(ramo);
        return;
      }
      const mi = l.match(/^(?:[-*•]|\d+[.)])\s*(.+)$/);
      if (mi && mi[1].trim()) out.itens.push({ ramo, assunto: mi[1].trim(), chave: qsAssuntoChave(mi[1]) });
    });
  }
  return out;
}
/* a resposta sem o plano e sem as linhas FALTA: (que não são questão) */
function qsTirarPlano(txt) {
  return String(txt || "")
    .replace(/\[\s*PLANO\s*\][\s\S]*?(?:\[\s*\/\s*PLANO\s*\]|(?=\[\s*QUEST[ÃA]O\s*\])|$)/gi, "\n")
    .replace(/^\s*FALTA\s*:.*$/gim, "");
}
/* quais assuntos do plano já têm questão (pelo ASSUNTO: escrito; um contém o outro também vale) */
function qsPlanoCobertura(plano, questoes) {
  const chaves = (questoes || []).map((q) => qsAssuntoChave(q.assunto)).filter(Boolean);
  const casa = (k) => !!k && chaves.some((c) => c === k || (Math.min(c.length, k.length) >= 6 && (c.indexOf(k) >= 0 || k.indexOf(c) >= 0)));
  const itens = ((plano && plano.itens) || []).map((it) => Object.assign({}, it, { feito: casa(it.chave) }));
  return { itens, feitos: itens.filter((x) => x.feito).length, faltam: itens.filter((x) => !x.feito) };
}
function qsPromptContinuar(faltam) {
  return t("qs_prompt_continuar", { lista: (faltam || []).map((x) => "- " + (x.ramo ? x.ramo + " › " : "") + x.assunto).join("\n") });
}
/* o nome escrito pela IA → o ramo do tópico (mesmo id do nome; tolera numeração, aspas e "Ramo —" na frente) */
function qsRamoPorNome(nome, ramos) {
  const limpo = String(nome || "").replace(/^\s*(?:ramo\s*[:—–-]\s*)?/i, "").replace(/^\s*\d+[.)]\s*/, "")
    .replace(/^["“'«]+|["”'»]+$/g, "").trim();
  if (!limpo || /^[(\[]?\s*(vazio|nenhum|none|empty|—|-)\s*[)\]]?$/i.test(limpo)) return { nome: "" };
  const id = typeof edRamoId === "function" ? edRamoId(limpo) : limpo.toLowerCase();
  const r = (ramos || []).find((x) => x && (x.id === id || (typeof edRamoId === "function" && edRamoId(x.nome) === id)));
  return r ? { id: r.id, nome: r.nome } : { nome: limpo };
}
/* liga as questões lidas aos ramos pelo RAMO: escrito; nome que não é ramo fica como SUGESTÃO (ramoSugerido) */
function qsAplicarRamosLidos(achados, ramos) {
  (achados || []).forEach((q) => {
    if (q.ramoTxt === undefined) return;
    const r = qsRamoPorNome(q.ramoTxt, ramos);
    delete q.ramoTxt;
    if (r.id) { q.ramo = r.id; q.ramoNome = r.nome; delete q.ramoSugerido; }
    else if (r.nome) q.ramoSugerido = r.nome;
  });
  return achados;
}
/* acrescenta a linha do ramo logo depois da linha do tópico do CONTEXTO (PT "Tópico:", EN "Topic:") */
function qsPromptComRamo(prompt, ramoNome) {
  const linha = t("qs_prompt_ramo_linha", { r: ramoNome });
  const m = String(prompt).match(/\n(?:Tópico|Topic): [^\n]*/);
  if (!m) return prompt + "\n\n" + linha;
  const fim = m.index + m[0].length;
  return prompt.slice(0, fim) + "\n" + linha + prompt.slice(fim);
}

/* ---------------------------------------------------------------------
 * LER A RESPOSTA
 *
 * Tolerante na entrada, rígido na saída — a mesma postura do leitor de
 * cartões. O que não der para entender vai para "ignoradas" COM o motivo,
 * em vez de virar uma questão pela metade que só aparece meses depois, no
 * meio de um simulado, quando não dá mais para saber o que se perdeu.
 * ------------------------------------------------------------------- */
/* TUDO NUMA LINHA SÓ TAMBÉM É RESPOSTA VÁLIDA.
 *
 * O formato pede um campo por linha, mas a IA — e a área de transferência
 * de alguns chats — devolve o bloco inteiro numa linha:
 *   "[QUESTAO] TIPO: CE BANCA: FGV ENUNCIADO: … GABARITO: C COMENTARIO: … [/QUESTAO]"
 * O leitor só olhava o COMEÇO da linha, então via o "[QUESTAO]" e jogava o
 * resto fora: treze questões perfeitas viravam treze "sem enunciado e sem
 * gabarito". O conteúdo estava certo; a exigência é que era rígida demais.
 *
 * Aqui a linha é reaberta nos rótulos, antes de qualquer leitura. Rótulo é
 * marca inequívoca — não se confunde com texto corrido —, então dá para
 * cortar por ele sem risco de partir um enunciado ao meio.
 */
function qsAbrirCampos(txt) {
  return String(txt || "")
    .replace(/\s*\[\s*\/\s*QUEST[ÃA]O\s*\]\s*/gi, "\n[/QUESTAO]\n")
    .replace(/\s*\[\s*QUEST[ÃA]O\s*\]\s*/gi, "\n[QUESTAO]\n")
    /* NÃO consumir a quebra de linha depois dos dois-pontos.
     * Com "\\s*" ali, um campo vazio ("BANCA:" sozinho na linha) engolia a
     * quebra seguinte e grudava o campo de baixo dentro dele — a banca
     * vazia virava "BANCA: ENUNCIADO: …" e o enunciado sumia. */
    .replace(/(^|[^\S\n])(TIPO|RAMO|ASSUNTO|BANCA|ENUNCIADO|GABARITO|COMENT[ÁA]RIO)[ \t]*:[ \t]*/gim,
             (mm, antes, nome) => "\n" + nome.toUpperCase() + ": ")
    .replace(/\n{3,}/g, "\n\n");
}

/* (19.116.0) A TABELA NUMA LINHA SÓ. A cópia de alguns chats junta a questão inteira numa linha, e a tabela vem
 * "| P | Q | ~Q→P | |---|---|---| | V | V | F | | V | F | x |". O separador "---" diz quantas colunas são; com ele, as
 * células são repartidas em linhas (a célula vazia entre duas linhas, "| |", é a emenda) e cada linha da tabela vai
 * para a sua linha de texto. Sem o separador, nada muda. */
function qsTabelaEmLinhas(txt) {
  const s = String(txt || "");
  if (s.indexOf("|") < 0 || !/-{3,}/.test(s)) return s;
  return s.split("\n").map((linha) => linha.replace(/\|(?:[^|\n]*\|){3,}/g, (corrida, onde, tudo) => {
    const cels = corrida.slice(1, -1).split("|");
    const ehSep = (c) => /^\s*:?-{3,}:?\s*$/.test(c);
    const iSep = cels.findIndex(ehSep);
    if (iSep < 0) return corrida;
    let n = 0;
    while (iSep + n < cels.length && ehSep(cels[iSep + n])) n++;
    /* o cabeçalho: as n células antes do separador (pulando a emenda vazia, se houver) */
    let fimCab = iSep;
    if (fimCab > 0 && !cels[fimCab - 1].trim() && fimCab - 1 >= n) fimCab--;
    const iniCab = fimCab - n;
    if (iniCab < 0 || n < 1) return corrida;
    const linhas = [cels.slice(iniCab, fimCab), cels.slice(iSep, iSep + n)];
    let atualL = [];
    for (let k = iSep + n; k < cels.length; k++) {
      const c = cels[k];
      if (!atualL.length && !c.trim()) continue;          /* a emenda entre duas linhas */
      atualL.push(c);
      if (atualL.length === n) { linhas.push(atualL); atualL = []; }
    }
    if (atualL.length) return corrida;                    /* sobrou célula: não é a tabela que parece */
    const antes = cels.slice(0, iniCab).join("|").trim();
    const fmtL = (cs) => "| " + cs.map((c) => c.trim()).join(" | ") + " |";
    const ok = linhas.map(fmtL).join("\n");
    const pre = onde > 0 && !/\n$/.test(tudo.slice(0, onde)) ? "\n" : "";
    const pos = onde + corrida.length < tudo.length ? "\n" : "";
    return (antes ? "| " + antes + " |" : "") + pre + ok + pos;
  })).join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+(?=\S)/g, "\n");
}

function qsLerResposta(txt, ctx) {
  const c = ctx || {};
  const achados = [];
  const ignoradas = [];
  /* (v19.10.0) os invisíveis de quem copia de outro site saem antes de ler (ver semInvisiveis, app.js) */
  let base = typeof semInvisiveis === "function" ? semInvisiveis(txt) : txt;
  /* (19.171.0) o símbolo que a IA escreveu em código ("$\rightarrow$") vira o próprio símbolo antes de ler — o mesmo
   * do resumo (matTexSoSimbolo): não é fórmula, e a questão é lida e copiada fora do app. Fórmula de verdade fica. */
  const semCod = qsTextoSemCodigo(base);
  const simb = semCod.n;
  base = semCod.x;
  const linhas = qsAbrirCampos(base).split("\n");
  let atual = null;

  const fechar = () => {
    if (!atual) return;
    /* (19.116.0) a tabela que chegou numa linha só (a cópia do chat junta tudo): uma linha por linha da tabela */
    atual.enunciado = qsTabelaEmLinhas(atual.enunciado);
    atual.comentario = qsTabelaEmLinhas(atual.comentario);
    /* opções escritas dentro do próprio enunciado: "… ? A) uma B) outra" */
    qsSepararOpcoesInline(atual);
    /* O CONTEÚDO MANDA, NÃO O RÓTULO.
     * A IA às vezes escreve "? CE" e entrega opções A/B/C. Se a correção
     * viesse depois da conferência, uma questão perfeitamente boa era
     * recusada por "gabarito não é C nem E" — jogando fora o trabalho por
     * causa de uma etiqueta. */
    if (atual.tipo === "ce" && atual.opcoes.length >= 2) atual.tipo = "me";
    if (atual.tipo === "me" && !atual.opcoes.length) atual.tipo = "ce";
    const problemas = [];
    if (!atual.enunciado) problemas.push("sem_enunciado");
    if (!atual.gabarito) problemas.push("sem_gabarito");
    if (atual.tipo === "me") {
      if (atual.opcoes.length < 2) problemas.push("poucas_opcoes");
      else if (!atual.opcoes.some((o) => o.letra === atual.gabarito)) {
        problemas.push("gabarito_fora_das_opcoes");
      }
    }
    if (atual.tipo === "ce" && atual.gabarito
        && atual.gabarito !== "C" && atual.gabarito !== "E") {
      problemas.push("gabarito_nao_e_C_nem_E");
    }
    delete atual._lendoComentario;
    if (problemas.length) {
      ignoradas.push({ linha: atual.linha,
                       txt: String(atual.enunciado || "").slice(0, 70),
                       motivo: problemas.join("+") });
    } else {
      achados.push(atual);
    }
    atual = null;
  };

  /* CAMPOS NOMEADOS — o formato que a IA deve devolver.
   * A primeira versão pedia uma linha compacta ("? CE :: banca :: …") e
   * confiava em pontuação para separar as partes. Funciona quando a IA
   * colabora e falha em silêncio quando ela põe um "::" no meio do
   * enunciado. Com o campo dito pelo nome, cada pedaço chega rotulado e
   * não há o que adivinhar.
   * O formato antigo continua sendo aceito: respostas já copiadas por aí
   * não podem parar de funcionar. */
  const CAMPOS = {
    tipo: /^TIPO\s*:\s*(.*)$/i,
    ramo: /^RAMO\s*:\s*(.*)$/i,
    assunto: /^ASSUNTO\s*:\s*(.*)$/i,
    banca: /^BANCA\s*:\s*(.*)$/i,
    enunciado: /^ENUNCIADO\s*:\s*(.*)$/i,
    gabarito: /^GABARITO\s*:\s*(.*)$/i,
    comentario: /^COMENT[ÁA]RIO\s*:\s*(.*)$/i,
  };
  let campoAberto = "";

  linhas.forEach((l0, li) => {
    const l = l0.trim();
    /* linha em branco ENCERRA o comentário. Sem isso, a despedida da IA
     * ("Espero ter ajudado!") virava parte do gabarito comentado — o mesmo
     * defeito que os cartões já tiveram com o prompt vazando para dentro
     * do cartão. */
    if (!l) { if (atual) atual._lendoComentario = false; return; }
    if (/^-{3,}$/.test(l)) { if (atual) atual._lendoComentario = false; return; }

    /* abre uma questão nova no formato nomeado */
    if (/^\[QUEST[ÃA]O\]?/i.test(l) || /^QUEST[ÃA]O\s*\d*\s*$/i.test(l)) {
      fechar();
      campoAberto = "";
      atual = {
        id: qsNovoId(), tipo: "ce", enunciado: "", opcoes: [], gabarito: "",
        comentario: "", banca: "",
        disciplina: c.disciplina || "", topico: c.topico || "",
        chave: c.chave || "", concurso: c.concurso || "",
        origem: "prompt", linha: li + 1,
      };
      return;
    }
    if (/^\[\/QUEST[ÃA]O\]$/i.test(l)) { fechar(); campoAberto = ""; return; }

    let achouCampo = false;
    Object.keys(CAMPOS).forEach((k) => {
      if (achouCampo) return;
      const mm = l.match(CAMPOS[k]);
      if (!mm) return;
      achouCampo = true;
      if (!atual) {
        atual = {
          id: qsNovoId(), tipo: "ce", enunciado: "", opcoes: [], gabarito: "",
          comentario: "", banca: "",
          disciplina: c.disciplina || "", topico: c.topico || "",
          chave: c.chave || "", concurso: c.concurso || "",
          origem: "prompt", linha: li + 1,
        };
      }
      const v = String(mm[1] || "").trim();
      /* TIPO é dica, não decisão: quem manda é o conteúdo — tem opções, é
       * múltipla escolha; não tem, é certo/errado. A IA erra o rótulo com
       * frequência e acerta o conteúdo. O campo continua sendo LIDO para
       * não sobrar como linha solta dentro do enunciado. */
      if (k === "tipo") atual.tipo = qsNormal(v).indexOf("ce") === 0 ? "ce" : "me";
      else if (k === "gabarito") atual.gabarito = v.toUpperCase().slice(0, 1);
      /* o ramo escrito é um NOME: vira ligação depois, quando se sabe os ramos do tópico */
      else if (k === "ramo") atual.ramoTxt = v;
      else atual[k] = v;
      campoAberto = k;
    });
    if (achouCampo) return;

    if (/^\?/.test(l)) {
      fechar();
      campoAberto = "";
      const p = l.replace(/^\?\s*/, "").split("::").map((x) => x.trim());
      const tipo = qsNormal(p[0]).replace(/[^a-z]/g, "");
      let banca = "", enunciado = "";
      /* "? CE :: banca :: enunciado", mas a banca pode faltar e aí são dois
       * campos. Contar as partes é mais gentil do que exigir um "::" vazio
       * de quem escreve à mão. */
      if (p.length >= 3) { banca = p[1]; enunciado = p.slice(2).join(" :: "); }
      else { enunciado = p.slice(1).join(" :: "); }
      atual = {
        id: qsNovoId(),
        tipo: QS_TIPOS.indexOf(tipo) >= 0 ? tipo : "me",
        enunciado: enunciado.trim(),
        opcoes: [], gabarito: "", comentario: "",
        banca: banca.trim(),
        disciplina: c.disciplina || "", topico: c.topico || "",
        chave: c.chave || "", concurso: c.concurso || "",
        origem: "prompt", linha: li + 1,
      };
      return;
    }

    const mo = l.match(/^([A-Ea-e])\s*[).\-]\s+(.+)$/);
    if (mo && atual && !atual.gabarito) {
      campoAberto = "";
      atual.opcoes.push({ letra: mo[1].toUpperCase(), txt: mo[2].trim() });
      return;
    }

    if (/^=/.test(l) && atual) {
      const p = l.replace(/^=\s*/, "").split("::");
      atual.gabarito = String(p[0] || "").trim().toUpperCase().slice(0, 1);
      atual.comentario = p.slice(1).join("::").trim();
      atual._lendoComentario = true;
      return;
    }

    /* continuação de um campo nomeado que ocupou mais de uma linha.
     * (19.116.0) A QUEBRA DE LINHA FICA: juntar com espaço achatava a tabela-verdade ("P | Q | ~Q→P V | V | F") e os
     * itens I, II, III do enunciado num parágrafo só. */
    if (atual && campoAberto && (campoAberto === "enunciado" || campoAberto === "comentario")) {
      atual[campoAberto] = (atual[campoAberto] ? atual[campoAberto] + "\n" : "") + l;
      return;
    }
    if (atual && atual._lendoComentario) {
      /* só continua o comentário se a frase estava PENDURADA. Um comentário
       * que já terminou em ponto não pede continuação — o que vem depois é
       * outra coisa, e outra coisa tem de aparecer na conferência em vez de
       * entrar de carona no gabarito. */
      if (/[.!?:;]["»)\]]?$/.test(atual.comentario)) {
        atual._lendoComentario = false;
        ignoradas.push({ linha: li + 1, txt: l.slice(0, 70), motivo: "fora_de_questao" });
        return;
      }
      atual.comentario = (atual.comentario ? atual.comentario + " " : "") + l;
      return;
    }
    if (atual && !atual.gabarito && !atual.opcoes.length) {
      atual.enunciado = (atual.enunciado ? atual.enunciado + "\n" : "") + l;
      return;
    }
    ignoradas.push({ linha: li + 1, txt: l.slice(0, 70), motivo: "fora_de_questao" });
  });
  fechar();

  /* Q2 — criadas a partir de um RAMO: já nascem ligadas a ele */
  if (c.ramo) achados.forEach((q) => { q.ramo = c.ramo; q.ramoNome = c.ramoNome || ""; delete q.ramoTxt; });
  else qsAplicarRamosLidos(achados, c.ramos || []);
  return { achados, ignoradas, simb };
}

/* =====================================================================
 * D1 — QUESTÕES QUE JÁ ESTÃO ESCRITAS NO RESUMO
 *
 * Boa parte do material já vem em forma de questão, com a resposta logo
 * abaixo. Lendo assim não há teste nenhum: a resposta chega antes de a
 * pergunta terminar. Aqui elas são ENCONTRADAS no texto — sem IA, sem
 * reescrever nada.
 *
 * Conservador de propósito: exige o PAR cabeçalho + resposta. Um sozinho
 * não vira questão. Material didático é cheio de pergunta retórica seguida
 * de explicação, e transformar isso em questão esconderia texto que a
 * pessoa quer ler corrido.
 * ===================================================================== */
const QS_CAB = /^\s*[-*•]?\s*(?:\*\*)?\s*Quest[ãa]o\b\s*(\d+)?\s*(?:\(([^)]*)\))?\s*:?\s*(?:\*\*)?\s*(.*)$/i;
const QS_RESP = /^\s*[-*•]?\s*(?:\*\*)?\s*(?:Resposta|Gabarito)\s*:?\s*(.*)$/i;

function qsSemMarcacao(s) {
  /* tira também o "#" de título: material de estudo escreve as questões
   * como "#### **Questão 1: …**", e sem remover o cabeçalho de markdown o
   * detector não reconhecia nenhuma delas. */
  return String(s == null ? "" : s)
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/\*\*|__|_|==[!?§*~]?/g, "").trim();
}

/* "… ? A) uma B) outra C) terceira" numa linha só.
 * Precisa rodar também no FIM do bloco: as opções costumam vir na linha
 * seguinte ao cabeçalho, e checar só no cabeçalho deixava a questão como
 * certo/errado com um gabarito "B" que não existia em opção nenhuma. */
function qsSepararOpcoesInline(bloco) {
  if (!bloco || bloco.opcoes.length) return bloco;
  const partes = String(bloco.enunciado || "").split(/(?=\b[A-E]\)\s)/);
  if (partes.length < 3) return bloco;
  bloco.enunciado = partes[0].trim();
  partes.slice(1).forEach((p) => {
    const mm = p.match(/^([A-E])\)\s*(.*)$/);
    if (mm) bloco.opcoes.push({ letra: mm[1], txt: mm[2].trim() });
  });
  return bloco;
}

function qsNoTexto(txt, opts) {
  const solto = !!(opts && opts.solto);
  const linhas = String(txt || "").split("\n");
  const blocos = [];
  let aberto = null;
  let gabDe = null;      /* questão cujo comentário está sendo lido da seção de gabaritos */

  linhas.forEach((l, i) => {
    const cru = qsSemMarcacao(l);

    const mc = cru.match(QS_CAB);
    if (mc) {
      /* SEÇÃO "GABARITO COMENTADO", à parte.
       * Muito material separa as questões das respostas: primeiro a lista de
       * questões, depois um bloco "GABARITO COMENTADO" onde cada linha é
       * "Questão 1: Gabarito B" seguida da fundamentação. Essas linhas
       * COMEÇAM com "Questão", então eram lidas como um cabeçalho novo — e
       * a questão lá de cima ficava sem gabarito e era recusada.
       * Aqui, "Questão N: Gabarito X" volta para a questão N. */
      /* guarda a questão ainda aberta ANTES de tratar a linha de gabarito:
       * senão ela é descartada aqui e o gabarito dela, que vem logo abaixo,
       * não encontra dono. */
      const guardarAberta = () => {
        if (!aberto) return;
        qsSepararOpcoesInline(aberto);
        aberto.fim = i - 1;
        aberto.tipo = aberto.opcoes.length ? "me" : "ce";
        aberto.completa = false;
        blocos.push(aberto);
        aberto = null;
      };
      const mg = String(mc[3] || "").match(
        /^Gabarito\s*:?\s*([A-E]|Certo|Errado|Sim|N[ãa]o|Verdadeiro|Falso)\b[.,]?\s*(.*)$/i);
      if (mg && mc[1]) {
        guardarAberta();
        const dono = blocos.filter((b) => b.num === mc[1] && !b.gabarito)[0];
        if (dono) {
          const g = qsNormal(mg[1]);
          dono.gabarito = /^[a-e]$/.test(g) ? g.toUpperCase()
            : (/^(sim|certo|verdadeiro)/.test(g) ? "C" : "E");
          dono.comentario = [dono.comentario, mg[2]].filter(Boolean).join(" ").trim();
          dono.completa = !!(dono.gabarito && dono.enunciado);
          gabDe = dono;                 /* as linhas seguintes são a fundamentação */
          return;
        }
      }
      /* cabeçalho novo antes de a resposta chegar: o anterior não era uma
       * questão completa, e questão sem gabarito não dá para responder */
      /* GUARDA A ANTERIOR MESMO SEM RESPOSTA.
       * Ela era descartada em silêncio, e por isso a seção "GABARITO
       * COMENTADO" mais abaixo não tinha a quem entregar o gabarito. Fica
       * como incompleta — e a seção de gabaritos a completa. */
      guardarAberta();
      gabDe = null;
      aberto = {
        ini: i, num: mc[1] || "",
        /* o parêntese NÃO é necessariamente a banca: "(FGV - Juiz)" é, mas
         * "(Questão de Pegadinha)" e "(FGV - Adaptada)" não são. Guardo o
         * texto inteiro como rótulo e deixo a banca para confirmação — o
         * detector não tem como saber, e chutar viraria etiqueta errada
         * em cima de questão certa. */
        rotulo: (mc[2] || "").trim(),
        enunciado: mc[3] || "", opcoes: [], gabarito: "", comentario: "",
      };
      qsSepararOpcoesInline(aberto);
      return;
    }
    /* fundamentação do gabarito, na seção à parte */
    if (!aberto && gabDe) {
      if (!cru) { gabDe = null; return; }
      gabDe.comentario = (gabDe.comentario ? gabDe.comentario + " " : "")
        + cru.replace(/^\s*(?:\*\*)?\s*Fundamenta[çc][ãa]o\s*(?:\*\*)?\s*:?\s*/i, "");
      return;
    }
    if (!aberto) {
      /* MODO SOLTO — texto de prova já pronto, sem a palavra "Questão".
       * Cada questão se fecha sozinha no "Gabarito:" (abaixo), então a
       * linha que vem logo depois de um bloco fechado — ou o começo do
       * texto — já é o começo da próxima. Não precisa de rótulo nenhum. */
      if (solto && cru) {
        const mp = cru.match(/^\(([^)]*)\)\s*(.*)$/);
        aberto = { ini: i, num: "", rotulo: mp ? mp[1].trim() : "",
          enunciado: (mp ? mp[2] : cru).trim(), opcoes: [], gabarito: "", comentario: "" };
        qsSepararOpcoesInline(aberto);
      }
      return;
    }

    /* opção em linha própria */
    const mo = cru.match(/^([A-Ea-e])\s*[).]\s+(.+)$/);
    if (mo && !aberto.gabarito) {
      aberto.opcoes.push({ letra: mo[1].toUpperCase(), txt: mo[2].trim() });
      return;
    }

    /* MODO SOLTO — "Comentário:" é campo PRÓPRIO, sempre ANTES do gabarito
     * (o formato "Questão"/QS_RESP só conhece comentário como o resto da
     * própria linha do gabarito). Acumula até a linha "Gabarito:" fechar o
     * bloco: o comentário real costuma vir em vários parágrafos, um por
     * alternativa descartada. */
    if (solto) {
      const mcm = cru.match(/^\s*Coment[áa]rio\s*:?\s*(.*)$/i);
      if (mcm) {
        aberto.comentario = (aberto.comentario ? aberto.comentario + " " : "") + mcm[1].trim();
        return;
      }
      if (aberto.comentario && !QS_RESP.test(cru) && cru) {
        aberto.comentario = aberto.comentario + " " + cru;
        return;
      }
    }

    const mr = cru.match(QS_RESP);
    if (mr) {
      const resto = mr[1] || "";
      /* "GABARITO COMENTADO" é TÍTULO de seção, não resposta.
       * Começa com "Gabarito", então era engolido como se fosse a resposta
       * da questão aberta acima — e a palavra "COMENTADO" ia parar dentro
       * do comentário dela. */
      if (!resto || /^(comentad[oa]s?|das quest[õo]es|comentado das quest[õo]es)$/i
          .test(resto.trim())) {
        return;
      }
      /* "Letra E" tanto quanto "E": alguns cursinhos escrevem por extenso. */
      const porLetra = resto.match(/^(?:Letra\s+)?([A-Ea-e])\b[.)]?\s*(.*)$/i);
      const porPalavra = resto.match(/^(Sim|N[ãa]o|Certo|Errado|Verdadeiro|Falso)\b[.,]?\s*(.*)$/i);
      if (aberto.opcoes.length && porLetra) {
        aberto.gabarito = porLetra[1].toUpperCase();
        aberto.comentario = [aberto.comentario, porLetra[2]].filter(Boolean).join(" ").trim();
      } else if (porPalavra) {
        const p0 = qsNormal(porPalavra[1]);
        aberto.gabarito = /^(sim|certo|verdadeiro)/.test(p0) ? "C" : "E";
        aberto.comentario = [aberto.comentario, porPalavra[2]].filter(Boolean).join(" ").trim();
      } else {
        /* resposta sem gabarito reconhecível: não dá para responder, então
         * não vira questão — mas o bloco fica registrado como incompleto
         * para poder ser mostrado na importação com o motivo. */
        aberto.comentario = [aberto.comentario, resto].filter(Boolean).join(" ").trim();
      }
      qsSepararOpcoesInline(aberto);
      aberto.fim = i;
      aberto.tipo = aberto.opcoes.length ? "me" : "ce";
      aberto.completa = !!(aberto.gabarito && aberto.enunciado);
      blocos.push(aberto);
      aberto = null;
      return;
    }

    /* linha corrida logo abaixo do enunciado: continuação dele */
    if (!aberto.opcoes.length && !aberto.gabarito && cru) {
      aberto.enunciado = (aberto.enunciado ? aberto.enunciado + " " : "") + cru;
    }
  });
  if (aberto) {
    qsSepararOpcoesInline(aberto);
    aberto.fim = linhas.length - 1;
    aberto.tipo = aberto.opcoes.length ? "me" : "ce";
    aberto.completa = false;
    blocos.push(aberto);
  }
  return blocos;
}

/* converte os blocos achados no texto para o mesmo formato das questões
 * geradas pela IA, para poderem entrar no banco pelo mesmo caminho */
function qsDeBlocos(blocos, ctx) {
  const c = ctx || {};
  return (blocos || []).filter((b) => b.completa).map((b) => Object.assign({
    id: qsNovoId(),
    tipo: b.tipo, enunciado: b.enunciado,
    opcoes: b.opcoes.slice(), gabarito: b.gabarito, comentario: b.comentario,
    banca: "", rotulo: b.rotulo,
    disciplina: c.disciplina || "", topico: c.topico || "",
    chave: c.chave || "", concurso: c.concurso || "",
    origem: "texto",
  }, c.ramo ? { ramo: c.ramo, ramoNome: c.ramoNome || "" } : {}));
}

/* ---------------------------------------------------------------------
 * GRAVAR — com recibo, e sem duplicar
 * ------------------------------------------------------------------- */
function qsIgual(a, b) {
  return qsNormal(a.enunciado) === qsNormal(b.enunciado)
    && (a.chave || "") === (b.chave || "");
}

/* =====================================================================
 * PARECIDA COM ALGUMA QUE JÁ EXISTE?
 *
 * Antes a duplicata era descartada na gravação, calada. O registro dizia
 * "6 repetidas" — um número sem cara: não dava para saber quais, nem
 * contra o que, nem se a decisão estava certa. Perder trabalho em silêncio
 * é pior do que gravar duplicata, porque a duplicata dá para apagar depois
 * e o que sumiu ninguém procura.
 *
 * Esta função só APONTA. Quem decide é quem está olhando.
 * ===================================================================== */
function qsPalavras(s) {
  return qsNormal(s).replace(/[^\wà-ÿ ]/g, " ").split(/\s+/)
    .filter((w) => w.length > 3);
}

function qsParecenca(a, b) {
  const pa = qsPalavras(a), pb = qsPalavras(b);
  if (!pa.length || !pb.length) return 0;
  const setB = {};
  pb.forEach((w) => { setB[w] = 1; });
  let juntas = 0;
  const vistas = {};
  pa.forEach((w) => { if (setB[w] && !vistas[w]) { juntas++; vistas[w] = 1; } });
  const total = new Set(pa.concat(pb)).size;
  return total ? juntas / total : 0;
}

/* devolve { como, existente, score } ou null */
function qsSemelhante(nova, lista) {
  const base = lista || qsBanco;
  const en = qsNormal(nova.enunciado);
  let melhor = null;
  base.forEach((v) => {
    if (qsNormal(v.enunciado) === en) {
      const mesmoTopico = (v.chave || "") === (nova.chave || "");
      const como = mesmoTopico ? "igual" : "igual_outro_topico";
      if (!melhor || como === "igual") melhor = { como, existente: v, score: 1 };
      return;
    }
    const s = qsParecenca(v.enunciado, nova.enunciado);
    if (s >= 0.8 && (!melhor || (melhor.score < s && melhor.como !== "igual"))) {
      melhor = { como: "parecida", existente: v, score: s };
    }
  });
  return melhor;
}

function qsAplicar(lista, gravar) {
  /* (19.117.0) O LOTE: as questões gravadas de uma vez (o mesmo pedido colado) levam a mesma marca — é por ela que a
   * biblioteca mostra "as que eu criei agora", apaga todas juntas ou refaz o tópico */
  const lote = "L" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const novas = [];
  let repetidas = 0;
  const recusadas = [];
  (lista || []).forEach((q) => {
    /* "_forcar" é a decisão de quem viu as duas lado a lado e disse para
     * gravar assim mesmo. Sem isso, a escolha da pessoa seria desfeita
     * aqui embaixo, o que é pior do que nunca ter perguntado. */
    if (!q._forcar && qsBanco.some((v) => qsIgual(v, q))) {
      repetidas++;
      recusadas.push({ enunciado: q.enunciado, motivo: "ja_existe" });
      return;
    }
    const limpa = {
      id: q.id || qsNovoId(),
      tipo: q.tipo === "ce" ? "ce" : "me",
      enunciado: String(q.enunciado || "").trim(),
      opcoes: (q.opcoes || []).map((o) => ({ letra: o.letra, txt: o.txt })),
      gabarito: String(q.gabarito || "").toUpperCase().slice(0, 1),
      comentario: String(q.comentario || "").trim(),
      disciplina: q.disciplina || "", topico: q.topico || "",
      chave: q.chave || "", concurso: q.concurso || "", banca: q.banca || "",
      origem: q.origem || "manual",
      /* sem campo de dica aqui: nada cria questao JA com dica — ela nasce
       * depois, pelo botao, via qsGravarDica. Guardar o campo na gravacao
       * seria linha que nenhuma sabotagem consegue quebrar. */
      criado: new Date().toISOString(),
      lote,
      tentativas: [],
    };
    /* Q1 — a questão pode nascer já ligada a um RAMO do tópico */
    if (q.ramo) { limpa.ramo = String(q.ramo); limpa.ramoNome = String(q.ramoNome || ""); }
    /* (19.125.0) os trechos da FONTE de onde a questão saiu (a impressão "f" e os índices): a cobertura conta por eles */
    if (q.trechos && Array.isArray(q.trechos.i) && q.trechos.i.length) limpa.trechos = { f: String(q.trechos.f || ""), i: q.trechos.i.slice(0, 6).map((x) => +x || 0) };
    qsBanco.push(limpa);
    novas.push(limpa);
  });
  qsSalvar(gravar, novas.length ? novas[0].chave : "");
  return { novas: novas.length, repetidas, recusadas,
           ids: novas.map((x) => x.id), lote: novas.length ? lote : "" };
}

/* (19.117.0) DE QUE CRIAÇÃO É ESTA QUESTÃO. As gravadas a partir desta versão trazem a marca; as de antes são agrupadas
 * pelo minuto em que foram gravadas, no mesmo tópico e com a mesma origem — o que, na prática, é a mesma colagem. */
function qsLoteDe(q) {
  if (!q) return "";
  if (q.lote) return String(q.lote);
  const quando = String(q.criado || "").slice(0, 16);
  if (!quando) return "";
  return "~" + qsChaveNormal(q.chave || "") + "|" + quando + "|" + (q.origem || "");
}
/* as criações, da mais nova para a mais velha: {id, quando, n, chave, disciplina, topico, ramo, ramoNome} */
function qsLotes(lista) {
  const por = {};
  (lista || qsBanco).forEach((q) => {
    const id = qsLoteDe(q);
    if (!id) return;
    const g = por[id] || (por[id] = { id, quando: q.criado || "", n: 0, chave: q.chave || "", disciplina: q.disciplina || "", topico: q.topico || "", ramos: {} });
    g.n++;
    if (String(q.criado || "") < String(g.quando || "")) g.quando = q.criado;
    if (q.ramo) g.ramos[q.ramo] = q.ramoNome || q.ramo;
  });
  return Object.keys(por).map((k) => {
    const g = por[k];
    const rs = Object.keys(g.ramos);
    /* um ramo só: refazer volta nele; vários (ou nenhum): o tópico inteiro */
    if (rs.length === 1) { g.ramo = rs[0]; g.ramoNome = g.ramos[rs[0]]; }
    delete g.ramos;
    return g;
  }).sort((a, b) => String(b.quando).localeCompare(String(a.quando)));
}
/* apagar várias de uma vez (uma gravação só); cada uma vai para a lixeira, para poder voltar */
function qsApagarVarias(ids, gravar) {
  const alvo = {};
  (ids || []).forEach((id) => { alvo[id] = true; });
  const apagadas = qsBanco.filter((q) => alvo[q.id]);
  if (!apagadas.length) return 0;
  qsBanco = qsBanco.filter((q) => !alvo[q.id]);
  qsSalvar(gravar);
  apagadas.forEach((q) => {
    try {
      lixJogar({ tipo: "questao", via: "banco", rotulo: String(q.enunciado || "").slice(0, 90),
        onde: [q.disciplina, q.topico].filter(Boolean).join(" · "), dados: { q } });
    } catch (e) {}
  });
  return apagadas.length;
}

function qsDesfazer(recibo, gravar) {
  if (!recibo || !recibo.ids) return 0;
  const antes = qsBanco.length;
  qsBanco = qsBanco.filter((q) => recibo.ids.indexOf(q.id) < 0);
  qsSalvar(gravar);
  return antes - qsBanco.length;
}

/* A DICA É SUA, e é outra coisa que o comentário.
 * O comentário explica por que o gabarito é aquele — vem da questão. A dica
 * é o que VOCÊ escreveu para não errar de novo: o macete, o jeito de
 * lembrar, o erro que já cometeu aqui. Guardar as duas juntas apagaria essa
 * diferença, e é a sua que costuma ser a que faz a questão parar de cair. */
function qsGravarDica(id, texto, gravar) {
  const q = qsBanco.filter((x) => x.id === id)[0];
  if (!q) return null;
  const limpo = String(texto || "").trim();
  /* salvar vazio APAGA a dica que existia: vai para a lixeira (lixeira.js) */
  if (!limpo && q.dica) {
    try {
      lixJogar({ tipo: "dica", via: "questao", motivo: "vazio", rotulo: String(q.dica).slice(0, 80),
        onde: String(q.enunciado || "").slice(0, 60), dados: { id: q.id, texto: q.dica, enunciado: String(q.enunciado || "").slice(0, 120) } });
    } catch (e) {}
  }
  if (limpo) q.dica = limpo; else delete q.dica;
  q.tocado = new Date().toISOString();
  qsSalvar(gravar);
  return limpo || null;
}

function qsDicaDeQuestao(id) {
  const q = qsBanco.filter((x) => x.id === id)[0];
  return (q && q.dica) || "";
}

function qsApagar(id, gravar) {
  const antes = qsBanco.length;
  const apagada = qsBanco.filter((q) => q.id === id)[0];
  qsBanco = qsBanco.filter((q) => q.id !== id);
  qsSalvar(gravar);
  /* a questão inteira, com as respostas e a dica, vai para a lixeira (lixeira.js) */
  if (apagada) {
    try {
      lixJogar({ tipo: "questao", via: "banco", rotulo: String(apagada.enunciado || "").slice(0, 90),
        onde: [apagada.disciplina, apagada.topico].filter(Boolean).join(" · "), dados: { q: apagada } });
    } catch (e) {}
  }
  return antes - qsBanco.length;
}

/* ---------------------------------------------------------------------
 * ESCOLHER O QUE RESPONDER
 * ------------------------------------------------------------------- */
const QS_SEM_TOPICO = "__sem_topico__";
function qsFiltrar(f) {
  const o = f || {};
  return qsBanco.filter((q) => {
    /* (19.117.0) as de uma criação só */
    if (o.lote && qsLoteDe(q) !== o.lote) return false;
    /* (19.39.0) "sem tópico": as que não estão ligadas a tópico nenhum */
    if (o.chave === QS_SEM_TOPICO) { if (String(q.chave || "").trim()) return false; }
    else if (o.chave && q.chave !== o.chave
        && qsChaveNormal(q.chave) !== qsChaveNormal(o.chave)) return false;
    /* CONJUNTO de chaves — é assim que "só as questões deste edital"
     * funciona sem que o banco de questões precise saber o que é um
     * edital. Quem sabe montar a lista é a tela; aqui só se filtra. */
    if (o.chaves && o.chaves.length) {
      const k = qsChaveNormal(q.chave || "");
      if (!k || o.chaves.indexOf(k) < 0) return false;
    }
    if (o.disciplina && qsNormal(q.disciplina) !== qsNormal(o.disciplina)) return false;
    if (o.concurso && qsNormal(q.concurso) !== qsNormal(o.concurso)) return false;
    if (o.banca && qsNormal(q.banca) !== qsNormal(o.banca)) return false;
    if (o.tipo && q.tipo !== o.tipo) return false;
    /* Q1 — só as de um ramo ("_sem" = as do tópico que ainda não têm ramo) */
    if (o.ramo === "_sem" && q.ramo) return false;
    if (o.ramo && o.ramo !== "_sem" && q.ramo !== o.ramo) return false;
    if (o.soIneditas && (q.tentativas || []).length) return false;
    if (o.soErradas) {
      const ts = q.tentativas || [];
      if (!ts.length || !qsPedeRevisao(ts[ts.length - 1])) return false;
    }
    if (o.caderno && !qsNoCaderno(q)) return false;
    if (o.busca && qsNormal(q.enunciado).indexOf(qsNormal(o.busca)) < 0) return false;
    return true;
  });
}

/* quantas questões cada tópico tem — é o que põe o número no botão dentro
 * do resumo sem varrer o banco a cada desenho */
/* A conta por tópico não pode depender de acento nem de caixa.
 * "direito financeiro›leis orçamentárias" e "…›leis orcamentarias" são o
 * mesmo tópico para quem estuda, e eram dois no contador: metade das
 * questões ficava fora da conta e o atalho da agenda mentia o número.
 * Guarda as duas formas — a exata e a normalizada — para quem pergunta com
 * qualquer uma achar. */
function qsChaveNormal(ch) { return qsNormal(ch); }

function qsContarPorChave() {
  const m = {};
  qsBanco.forEach((q) => {
    if (!q.chave) return;
    m[q.chave] = (m[q.chave] || 0) + 1;
    const n = qsChaveNormal(q.chave);
    if (n !== q.chave) m[n] = (m[n] || 0) + 1;
  });
  /* quem consulta por uma forma tem de achar o total das duas */
  Object.keys(m).forEach((k) => {
    const n = qsChaveNormal(k);
    if (n !== k && m[n] !== undefined) m[k] = m[n];
  });
  return m;
}

/* quantas questões existem para este tópico, com a mesma tolerância */
/* =====================================================================
 * O QUE ESTRAGA UMA QUESTÃO GERADA POR IA
 *
 * O caso que originou isto veio inteiro numa questão só, e vale mais
 * que qualquer regra abstrata:
 *
 *   "* *Contexto*: O Município Alfa aprovou lei majorando o ISS…
 *    * *Resolução*: A vinculação é inconstitucional. Viola o princípio
 *    da não vinculação (Art. 167, IV). --- 🩷 Que tal criarmos um
 *    simulado focado nas pegadinhas que a FGV costuma aplicar?
 *    Excelente! Preparei um Simulado Seletivo de Alto Nível com 5
 *    questões inéditas… Tente responder mentalmente antes de conferir
 *    o gabarito comentado. --- SIMULADO DE FINANÇAS PÚBLICAS: ART. 167"
 *
 * Cinco defeitos diferentes ali dentro:
 *   1. a RESOLUÇÃO dentro do enunciado — a questão se responde sozinha;
 *   2. a CONVERSA da IA copiada junto ("Que tal…", "Excelente!");
 *   3. o CABEÇALHO do simulado virou parte do enunciado;
 *   4. markdown cru ("* *Contexto*:") e separadores "---";
 *   5. emoji.
 *
 * Detectar isso é o que permite dizer À IA o que consertar, em vez de
 * pedir "melhore" e receber outra versão do mesmo problema. */
const QS_DEFEITOS = [
  { id: "resolucao", re: /(^|\n|\s)\**\s*(resolu[çc][ãa]o|resposta|gabarito|solu[çc][ãa]o|coment[áa]rio)\s*\**\s*:/i },
  { id: "conversa", re: /(que tal|excelente!|preparei|vamos l[áa]|espero que|bons estudos|segue abaixo|aqui est[ãa]o|tente responder|antes de conferir|logo abaixo)/i },
  { id: "cabecalho", re: /(simulado|bateria de quest[õo]es|lista de exerc[íi]cios|quest[õo]es in[ée]ditas)\s*(de|sobre|:)/i },
  { id: "markdown", re: /(\*\*|^\s*\*\s|\n\s*\*\s|^#{1,6}\s|\n#{1,6}\s|^\s*---\s*$|\n\s*---\s*\n)/ },
  { id: "emoji", re: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u },
  { id: "longo", re: null },
  { id: "varias", re: /(\n|\s)\d+\s*[).]\s+[A-ZÀ-Ú].{40,}(\n|\s)\d+\s*[).]\s+/ },
];

/* TROCAR O TEXTO DE UMA QUESTÃO, MANTENDO A QUESTÃO.
 * Apagar e recriar seria mais curto e perderia o que mais importa numa
 * questão já respondida: as tentativas (o histórico de acertos e erros)
 * e a dica escrita à mão. O id é a identidade; o resto é conteúdo. */
function qsSubstituir(id, campos, gravar) {
  const q = qsBanco.filter((x) => x.id === id)[0];
  if (!q || !campos) return false;
  const antes = { enunciado: q.enunciado, gabarito: q.gabarito };
  ["enunciado", "opcoes", "gabarito", "comentario", "banca"].forEach((k) => {
    if (campos[k] !== undefined && campos[k] !== null && campos[k] !== "") q[k] = campos[k];
  });
  q.corrigida = { q: new Date().toISOString(), antes };
  qsSalvar(gravar);
  return true;
}

function qsDefeitos(q) {
  if (!q) return [];
  const en = String(q.enunciado || "");
  const achados = [];
  QS_DEFEITOS.forEach((d) => {
    if (d.id === "longo") {
      /* 900 caracteres é o dobro de um enunciado longo de banca. Acima
       * disso quase sempre há mais de uma questão colada, ou texto que
       * não é da questão. */
      if (en.length > 900) achados.push({ id: "longo", n: en.length });
      return;
    }
    if (d.re && d.re.test(en)) achados.push({ id: d.id });
  });
  /* gabarito que não combina com o tipo é defeito de estrutura, não de
   * texto: uma CE com gabarito "B" não tem como ser respondida */
  const gab = String(q.gabarito || "").toUpperCase();
  if (q.tipo === "ce" && gab && gab !== "C" && gab !== "E") {
    achados.push({ id: "gab_ce", g: gab });
  }
  if (q.tipo !== "ce" && gab && !(q.opcoes || []).some((o) => o.letra === gab)) {
    achados.push({ id: "gab_me", g: gab });
  }
  return achados;
}

/* =====================================================================
 * Q1 — A QUESTÃO E O RAMO
 *
 * A questão guardava só a chave do tópico: "as questões do ramo" era um PALPITE pelas palavras do nome do ramo no
 * enunciado. Agora ela pode guardar o ramo (q.ramo = o id do ramo, o mesmo de edRamoId) e o nome dele no momento da
 * ligação (q.ramoNome — é o que permite dizer "era do ramo X" se o ramo for apagado, e religar se ele voltar).
 * Opcionais: sem eles, a questão é "do tópico inteiro", como sempre foi.
 * ===================================================================== */
const qsMesmoTopico = (q, chave) => !!chave && (q.chave === chave || qsChaveNormal(q.chave || "") === qsChaveNormal(chave));

/* liga (ou, com ramo "", desliga) várias questões a um ramo. Devolve o recibo para o desfazer. */
/* =====================================================================
 * (v18.56.0) MOVER A QUESTÃO PARA OUTRO TÓPICO
 *
 * "Criar forma de mover a questão para outro tópico, caso o usuário ache
 * que está no tópico errado." Troca disciplina, tópico e a chave do tópico
 * (e o concurso, quando o destino diz); o ramo antigo não vale no tópico
 * novo e sai — a não ser que o destino traga um. Histórico de respostas,
 * dica, grifos e rascunho são da QUESTÃO (pelo id) e vão junto. Devolve o
 * recibo (o que havia antes), para desfazer.
 * ===================================================================== */
/* =====================================================================
 * (v18.58.0) O TEMPO ATIVO DA RODADA
 *
 * Era o relógio desde o começo da rodada (até 4 h) — e a rodada fica
 * guardada com a janela fechada: um intervalo, uma ida ao material, o dia
 * seguinte, tudo virava "estudo". Agora: a soma dos intervalos entre as
 * respostas (e da última até agora), cada um limitado a QS_TEMPO_TETO_MIN
 * — pausa longa conta só o teto. Rodada antiga, sem a hora de cada
 * resposta, devolve uma estimativa (medido:false), que o registro mostra
 * como sugestão em vez de afirmar.
 * ===================================================================== */
const QS_TEMPO_TETO_MIN = 8;
function qsTempoAtivo(s, agora) {
  const sess = s || qsSessao;
  if (!sess || !(sess.respondidas || []).length) return { min: 0, medido: false };
  const fim = typeof agora === "number" ? agora : Date.now();
  const teto = QS_TEMPO_TETO_MIN * 60000;
  const ems = sess.respondidas.map((r) => r.em).filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (ems.length !== sess.respondidas.length) {
    /* rodada de antes desta versão: estimativa por questão, sem passar do relógio */
    const relogio = Math.max(1, Math.round((fim - new Date(sess.comecou).getTime()) / 60000));
    return { min: Math.max(1, Math.min(relogio, Math.round(sess.respondidas.length * 2.5))), medido: false };
  }
  let ms = 0, ant = new Date(sess.comecou).getTime();
  if (!(ant > 0)) ant = ems[0];
  ems.concat([fim]).forEach((x) => { ms += Math.max(0, Math.min(teto, x - ant)); ant = x; });
  return { min: Math.max(1, Math.round(ms / 60000)), medido: true };
}

function qsMover(ids, dest, gravar) {
  if (!dest || !dest.disciplina || !dest.topico) return [];
  const quer = new Set(ids || []);
  const chave = typeof matChave === "function" ? matChave(dest.disciplina, dest.topico) : (dest.disciplina + "›" + dest.topico).toLowerCase();
  const recibo = [];
  qsBanco.forEach((q) => {
    if (!quer.has(q.id)) return;
    if (qsChaveNormal(q.chave || "") === qsChaveNormal(chave) && (q.ramo || "") === (dest.ramo || "")) return;
    const ant = { id: q.id, disciplina: q.disciplina, topico: q.topico, chave: q.chave, concurso: q.concurso, ramo: q.ramo, ramoNome: q.ramoNome, movida: q.movida };
    recibo.push(ant);
    q.disciplina = dest.disciplina;
    q.topico = dest.topico;
    q.chave = chave;
    if (dest.concurso) q.concurso = dest.concurso;
    if (dest.ramo) { q.ramo = String(dest.ramo); q.ramoNome = String(dest.ramoNome || ""); }
    else { delete q.ramo; delete q.ramoNome; }
    q.movida = { q: new Date().toISOString(), de: [ant.disciplina, ant.topico].filter(Boolean).join(" › ") };
  });
  if (recibo.length) qsSalvar(gravar);
  return recibo;
}
/* volta o que qsMover fez (campo que não existia antes volta a não existir) */
function qsDesfazerMover(recibo, gravar) {
  const por = new Map((recibo || []).map((r) => [r.id, r]));
  let n = 0;
  qsBanco.forEach((q) => {
    const r = por.get(q.id);
    if (!r) return;
    ["disciplina", "topico", "chave", "concurso", "ramo", "ramoNome", "movida"].forEach((k) => {
      if (r[k] === undefined) delete q[k]; else q[k] = r[k];
    });
    n++;
  });
  if (n) qsSalvar(gravar);
  return n;
}

function qsLigarRamo(ids, ramo, ramoNome, gravar) {
  const quer = new Set(ids || []);
  const recibo = [];
  qsBanco.forEach((q) => {
    if (!quer.has(q.id)) return;
    recibo.push({ id: q.id, ramo: q.ramo, ramoNome: q.ramoNome });
    if (ramo) { q.ramo = String(ramo); q.ramoNome = String(ramoNome || ""); }
    else { delete q.ramo; delete q.ramoNome; }
  });
  if (recibo.length) qsSalvar(gravar);
  return recibo;
}
/* volta o que qsLigarRamo / qsMigrarRamos fizeram */
function qsDesfazerRamo(recibo, gravar) {
  const por = new Map((recibo || []).map((r) => [r.id, r]));
  let n = 0;
  qsBanco.forEach((q) => {
    const r = por.get(q.id);
    if (!r) return;
    if (r.ramo === undefined) delete q.ramo; else q.ramo = r.ramo;
    if (r.ramoNome === undefined) delete q.ramoNome; else q.ramoNome = r.ramoNome;
    n++;
  });
  if (n) qsSalvar(gravar);
  return n;
}
/* quantas questões do tópico estão em cada ramo: { idDoRamo: n, _sem: n } */
function qsContarPorRamo(chave) {
  const m = { _sem: 0 };
  qsBanco.forEach((q) => {
    if (!qsMesmoTopico(q, chave)) return;
    const k = q.ramo || "_sem";
    m[k] = (m[k] || 0) + 1;
  });
  return m;
}
/* o ramo foi renomeado (mapa id antigo → id novo) ou apagado (→ ""): as questões do tópico acompanham. Apagado: a
 * questão volta a ser do tópico inteiro, mas GUARDA o nome do ramo (ramoNome). nomes: { idNovo: "Nome novo" }. */
function qsMigrarRamos(chave, mapa, nomes, gravar) {
  const pares = new Map(Array.from(mapa instanceof Map ? mapa.entries() : Object.entries(mapa || {})).filter(([de, para]) => de && de !== para));
  const recibo = [];
  if (!pares.size) return recibo;
  qsBanco.forEach((q) => {
    if (!q.ramo || !pares.has(q.ramo) || !qsMesmoTopico(q, chave)) return;
    recibo.push({ id: q.id, ramo: q.ramo, ramoNome: q.ramoNome });
    const para = pares.get(q.ramo);
    if (para) { q.ramo = para; if (nomes && nomes[para]) q.ramoNome = nomes[para]; }
    else delete q.ramo;
  });
  if (recibo.length) qsSalvar(gravar);
  return recibo;
}

function qsContarDoTopico(chave) {
  const n = qsChaveNormal(chave);
  /* (19.349.0) no meio de uma pintura, a conta de todos os tópicos se faz uma vez (daPintura, edital.js) */
  if (typeof pinturaAtual !== "undefined" && pinturaAtual) {
    return daPintura("questoes", "", () => {
      const m = new Map();
      qsBanco.forEach((q) => { const k = qsChaveNormal(q.chave); m.set(k, (m.get(k) || 0) + 1); });
      return m;
    }).get(n) || 0;
  }
  return qsBanco.filter((q) => q.chave === chave || qsChaveNormal(q.chave) === n).length;
}

/* questões sem tópico nenhum: existem, mas não aparecem em contador de
 * tópico algum. Sem isto elas somem da vista e a soma nunca fecha. */
function qsSemTopico() { return qsBanco.filter((q) => !q.chave); }

function qsBancas() {
  const s = {};
  qsBanco.forEach((q) => { if (q.banca) s[q.banca] = 1; });
  return Object.keys(s).sort();
}

function qsDisciplinas() {
  const s = {};
  qsBanco.forEach((q) => { if (q.disciplina) s[q.disciplina] = 1; });
  return Object.keys(s).sort();
}

/* ---------------------------------------------------------------------
 * RESPONDER
 *
 * O gabarito só aparece DEPOIS de escolher. Mostrar antes transforma o
 * teste em leitura — que é exatamente o que a pessoa já fez no resumo.
 * ------------------------------------------------------------------- */
let qsSessao = null;

/* =====================================================================
 * O CHUTE (v18.80.0)
 *
 * Acertar no chute não é saber. Marcado ANTES de ver o gabarito (depois
 * de ver que acertou, a cabeça racionaliza que "sabia"), o acerto fica
 * gravado com chute:true na tentativa. Na rodada ele é acerto (o placar
 * diz quantos foram no chute); em tudo que mede DOMÍNIO — o domínio dos
 * assuntos, o acerto do tópico que mexe no plano, o acerto dos ramos e da
 * disciplina, o mapa da lei — vale só 1/4 de acerto. E a questão volta
 * no "só as que errei ou chutei". Um lugar só diz quanto vale.
 * ===================================================================== */
const QS_PESO_CHUTE = 0.25;
function qsValorAcerto(tt) {
  if (!tt || !tt.acertou) return 0;
  return tt.chute ? QS_PESO_CHUTE : 1;
}
/* errou ou chutou: a que pede revisão */
function qsPedeRevisao(tt) { return !!tt && (!tt.acertou || !!tt.chute); }

/* =====================================================================
 * (19.172.0) O CADERNO DE ERROS E CHUTES
 *
 * Errar por não saber e acertar no chute pedem a mesma coisa: voltar à questão. O "só as que errei" já olhava a última
 * tentativa; o caderno guarda a questão até ela estar DOMINADA, porque um acerto só depois do erro ainda pode ter
 * sido memória da última vez:
 *  · entra quando alguma tentativa foi erro ou chute;
 *  · sai sozinha com QS_CADERNO_DOMINA acertos seguidos sem chute ("dominada");
 *  · sai quando você a tira à mão ("✓ tirar do caderno") — e volta se você errar ou chutar de novo depois disso.
 * ===================================================================== */
const QS_CADERNO_DOMINA = 2;
/* { dentro, motivo ("nunca" | "dominada" | "tirada" | ""), seguidos (acertos sem chute no fim), errou, chute } */
function qsCadernoEstado(q) {
  const ts = (q && q.tentativas) || [];
  if (!ts.some(qsPedeRevisao)) return { dentro: false, motivo: "nunca", seguidos: 0 };
  let seguidos = 0;
  for (let k = ts.length - 1; k >= 0 && ts[k].acertou && !ts[k].chute; k--) seguidos++;
  const ult = ts[ts.length - 1];
  if (q.cadernoFora && !ts.some((x) => String(x.q || "") > String(q.cadernoFora) && qsPedeRevisao(x))) {
    return { dentro: false, motivo: "tirada", seguidos };
  }
  if (seguidos >= QS_CADERNO_DOMINA) return { dentro: false, motivo: "dominada", seguidos };
  return { dentro: true, motivo: "", seguidos, errou: !ult.acertou, chute: !!(ult.acertou && ult.chute) };
}
function qsNoCaderno(q) { return qsCadernoEstado(q).dentro; }
function qsCadernoTirar(id, gravar) {
  const q = qsBanco.find((x) => x.id === id);
  if (!q) return false;
  q.cadernoFora = new Date().toISOString();
  qsSalvar(gravar, q.chave);
  return true;
}
function qsCadernoDevolver(id, gravar) {
  const q = qsBanco.find((x) => x.id === id);
  if (!q || !q.cadernoFora) return false;
  delete q.cadernoFora;
  qsSalvar(gravar, q.chave);
  return true;
}
/* o BIZU: só as suas dicas das questões do caderno, por disciplina e tópico — a lista de assertivas corrigidas para a
 * semana da prova. [{ disciplina, topico, itens: [{ id, dica, enunciado }] }] */
function qsBizu(lista) {
  const grupos = new Map();
  (lista || []).forEach((q) => {
    const dica = String((q && q.dica) || "").trim();
    if (!dica) return;
    const k = (q.disciplina || "") + "›" + (q.topico || "");
    if (!grupos.has(k)) grupos.set(k, { disciplina: q.disciplina || "", topico: q.topico || "", itens: [] });
    grupos.get(k).itens.push({ id: q.id, dica, resumo: qsBizuResumo(dica), enunciado: String(q.enunciado || "").replace(/\s+/g, " ").slice(0, 140) });
  });
  return Array.from(grupos.values()).sort((a, b) => a.disciplina.localeCompare(b.disciplina) || a.topico.localeCompare(b.topico));
}
function qsBizuTexto(grupos) {
  const NL = String.fromCharCode(10);
  return (grupos || []).map((g) => [g.disciplina + (g.topico ? " — " + g.topico : "")].concat(g.itens.map((x) => "• " + (x.resumo || x.dica))).join(NL)).join(NL + NL);
}
/* (19.274.0) A LINHA DO BIZU. Muita "dica" é o comentário inteiro que a IA devolveu (títulos, negrito, listas, fórmulas,
 * a oferta de simulado no fim) — no bizu isso virava um paredão de texto cru. O bizu é para ler na véspera: uma linha
 * por questão. Ordem: a linha marcada como "Dica:" / "Bizu:" / "Macete:"; depois "Ponto de prova" / "Pegadinha";
 * sem marca, a primeira frase que diz alguma coisa (pula "A alternativa B está correta.", "Gabarito: Errado",
 * "Análise da Questão"). A dica curta, escrita por você, sai inteira. */
const QS_BIZU_MAX = 240;
function qsBizuLinhaLimpa(l) {
  return String(l || "").replace(/\{\{c\d+::([\s\S]*?)\}\}/g, (m, x) => x.split("::")[0])
    .replace(/<[^>]+>/g, " ").replace(/\*\*|__|==[!?§*~@]?|`/g, "").replace(/\$\$?|\\[\[\]()]/g, "")
    .replace(/\[(?:[\w-]+\.)+[a-z]{2,}\]/gi, "").replace(/^\s*#+\s*/, "").replace(/^\s*>\s*/, "")
    .replace(/^\s*(?:[•*\-–]|\d+[.)])\s+/, "").replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF]\uFE0F?\s*/u, "")
    .replace(/\s+/g, " ").trim();
}
function qsBizuCorta(s) {
  s = String(s || "").trim();
  if (s.length <= QS_BIZU_MAX) return s;
  const c = s.slice(0, QS_BIZU_MAX);
  const fim = c.lastIndexOf(" ");
  return (fim > QS_BIZU_MAX * 0.6 ? c.slice(0, fim) : c).replace(/[\s,;:.—-]+$/, "") + "…";
}
function qsBizuResumo(dica) {
  const NL = String.fromCharCode(10);
  const linhas = String(dica || "").replace(/\r/g, "").split(NL).map(qsBizuLinhaLimpa).filter((l) => l && !/^[-—_=*]{3,}$/.test(l));
  if (!linhas.length) return "";
  if (linhas.length === 1 && linhas[0].length <= QS_BIZU_MAX) return linhas[0];
  /* uma marca na própria linha ("Dica: …") ou sozinha, com o texto na linha de baixo */
  const marca = (re) => {
    for (let i = 0; i < linhas.length; i++) {
      const m = linhas[i].match(re);
      if (!m) continue;
      const resto = String(m[1] || "").trim();
      if (resto.length >= 15) return resto;
      if (!resto && linhas[i + 1] && linhas[i + 1].length >= 15) return linhas[i + 1];
    }
    return "";
  };
  const achou = marca(/^(?:dica|bizu|macete)\b[^:]{0,20}:\s*(.*)$/i)
    || marca(/^(?:dica|bizu|macete)\s*$/i)
    || marca(/^(?:ponto de prova|ponto[- ]chave|alerta de prova|pegadinha[^:]{0,40}|resumo para memoriza\w*)\s*:?\s*(.*)$/i);
  if (achou) return qsBizuCorta(achou);
  /* sem marca: a primeira frase com conteúdo */
  const vazia = /^(?:o\s+)?gabarito\b|^(?:a|esta)\s+(?:alternativa|assertiva|quest[ãa]o)\b.{0,40}\best[áa]\s+(?:\w+\s+)?(?:correta|incorreta|certa|errada|certo|errado)\b|^o\s+item\s+est[áa]|^an[áa]lise\b|^coment[áa]rio\b|^identificad[oa]\b|^fundamenta[çc][ãa]o\b|^por que\b|^aqui est[áa]|^veja\b|^resposta\b|^(?:certo|errado|correta|incorreta)\b/i;
  for (const l of linhas) {
    /* título solto ("O Princípio da Não Afetação", "Análise das Alternativas"): curto e sem ponto final */
    if (l.length < 90 && !/[.!?:;…]["”»)]?$/.test(l)) continue;
    const frases = l.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú"“(])/);
    for (const f of frases) {
      if (f.length < 40 || vazia.test(f) || /[?]$/.test(f)) continue;
      return qsBizuCorta(f);
    }
  }
  return qsBizuCorta(linhas[0]);
}

/* =====================================================================
 * A QUESTÃO IRMÃ (v18.81.0)
 *
 * Errou (ou acertou no chute) uma questão do art. 150 da CF: a revisão
 * que mostra se o ponto ficou é OUTRA questão do mesmo artigo — não a
 * mesma (essa você lembra a resposta), e não já em seguida (acabou de ler
 * o comentário: acertaria pela memória de dez segundos). Por isso a irmã
 * entra 5 questões adiante na rodada, com um selo dizendo de onde veio.
 *
 * O ARTIGO DE CADA QUESTÃO sai da mesma decisão dos links (citação no
 * enunciado, no comentário ou no gabarito, com o vínculo fixado e a lei do
 * tópico — leiResolverCitacao). Sem artigo em comum, vale o mesmo RAMO.
 * Mais perto: o mesmo inciso/parágrafo; depois, as nunca respondidas; as
 * que você também errou por último.
 * ===================================================================== */
const QS_IRMA_PASSO = 5;
const qsMemoArtigos = new Map();
/* (19.188.0) o trecho logo depois da citação nomeia esta lei? Pelo apelido ("CTN", "LRF") ou pela parte descritiva do
 * nome ("Código Tributário Nacional" de "Lei 5.172/1966 - Código Tributário Nacional") */
function qsNomeiaLei(depois, lei) {
  if (!lei) return false;
  const tx = " " + qsSemAcento(String(depois || "")).replace(/\s+/g, " ") + " ";
  const nome = String(lei.nome || "");
  const desc = (nome.split(/\s+[-–—]\s+/)[1] || nome.replace(/^.*?\d[\d.]*\/\d{2,4}\s*/, "")).trim();
  const cands = [lei.apelido, desc].map((x) => qsSemAcento(String(x || "")).replace(/\s+/g, " ").trim()).filter((x) => x.length >= 3);
  return cands.some((x) => (x.length <= 6 ? new RegExp("[^a-z0-9]" + x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^a-z0-9]").test(tx) : tx.indexOf(x) >= 0));
}
/* (19.271.0) QUESTÃO DE PROVA: a que traz na origem o ano da prova ("FGV/SEFAZ-AM/2022", "CEBRASPE - Auditor/2020") — a
 * que veio do PDF da aula, do caderno ou de uma prova colada. A escrita pela IA ("FGV", no estilo da banca) conta no seu
 * desempenho, mas não na incidência: ela mede o que a IA escreveu, não o que a banca cobrou. O campo "concurso" não
 * entra (é o edital em que a questão foi encaixada, e o nome dele costuma ter o ano). */
function qsEhDeProva(q) {
  if (!q) return false;
  if (q.prova === true) return true;
  return /(^|[^\d])(19[89]\d|20[0-4]\d)([^\d]|$)/.test(String(q.banca || ""));
}
function qsArtigosDaQuestao(q) {
  if (!q || typeof leiCitacoesNoTexto !== "function" || typeof leiResolverCitacao !== "function") return [];
  const txt = [q.enunciado, q.comentario, q.gabarito].filter(Boolean).join(" \n ");
  const marca = q.chave + "|" + txt.length;
  const ja = qsMemoArtigos.get(q.id);
  if (ja && ja.marca === marca) return ja.arts;
  let cits = [];
  try { cits = leiCitacoesNoTexto(txt); } catch (e) { cits = []; }
  try { if (typeof citVinculosAplicar === "function") cits = citVinculosAplicar(txt, cits, q.chave); } catch (e) {}
  let lista = [], dt = [];
  try { lista = leisLista(); dt = q.chave ? leisDoTopico(q.chave) : []; } catch (e) {}
  const arts = [];
  const vistos = {};
  cits.forEach((c) => {
    const res = c.leiId ? { lei: lista.find((x) => x.id === c.leiId) } : leiResolverCitacao(c, lista, dt);
    if (!res || !res.lei) return;
    /* (19.188.0) COMO a lei foi decidida — "vinculo" (você fixou), "alteradora", "nomeada" (o texto diz a lei), "deduzida"
     * (a lei dita antes no parágrafo) ou "topico" (o texto NÃO diz a lei: é a do tópico, que tem o artigo) — e o TRECHO
     * de onde saiu. Sem isso, "Art. 55" aparecia na fuga sem dizer de qual lei nem de qual questão. */
    let como = c.leiId ? "vinculo" : res.via === "alteradora" ? "alteradora" : c.rotulo ? "nomeada" : res.deduzida ? "deduzida" : "topico";
    const ini = Number.isFinite(c.ini) ? c.ini : -1, fim = Number.isFinite(c.fim) ? c.fim : -1;
    /* o nome por extenso logo depois ("art. 128 do Código Tributário Nacional") também é a lei escrita, mesmo quando a
     * leitura da citação não o pega como rótulo: aí ela é "nomeada", não suposta */
    if ((como === "topico" || como === "deduzida") && fim >= 0 && qsNomeiaLei(txt.slice(fim, fim + 70), res.lei)) como = "nomeada";
    const trecho = ini >= 0 ? (ini > 70 ? "…" : "") + txt.slice(Math.max(0, ini - 70), Math.min(txt.length, fim + 70)).replace(/\s+/g, " ").trim() + (fim + 70 < txt.length ? "…" : "") : "";
    const nums = (c.artigos && c.artigos.length) ? c.artigos.map((a) => ({ num: a.num, numCru: a.numCru || a.num })) : [{ num: c.num, numCru: c.numCru || c.num }];
    nums.forEach((n) => {
      const k = res.lei.id + ":" + leiNumNormal(n.num);
      if (!vistos[k]) { vistos[k] = { chave: k, leiId: res.lei.id, num: leiNumNormal(n.num), numCru: n.numCru, sub: [], como, trecho, citado: c.texto || "" }; arts.push(vistos[k]); }
      (c.incisos || []).concat(c.paragrafos || []).forEach((s) => { if (vistos[k].sub.indexOf(s) < 0) vistos[k].sub.push(s); });
    });
  });
  qsMemoArtigos.set(q.id, { marca, arts });
  return arts;
}
/* o nome curto da lei para o selo ("CTN", "CF"…) */
function qsLeiCurta(leiId) {
  let l = null;
  try { l = leiDe(leiId); } catch (e) { l = null; }
  if (!l) return "";
  const ap = String(l.apelido || "").split(/\s+/).filter(Boolean)[0];
  if (ap) return ap;
  try { const s = leiSiglasDoNome(l.nome) || []; if (s[0]) return s[0]; } catch (e) {}
  return String(l.nome || "").slice(0, 40);
}
function qsRotuloArtigo(a) { return "art. " + a.numCru + (qsLeiCurta(a.leiId) ? " " + t("qs_irma_da") + " " + qsLeiCurta(a.leiId) : ""); }
/* (19.118.1) O ASSUNTO PARECIDO, quando não há lei em comum.
 * A rodada real do PCASP: 12 de 13 questões citam "MCASP, Aula 06, p. 16" — não é lei, não há artigo — e todas são do
 * mesmo ramo. A regra do "mesmo ramo" empatava todas, e a irmã era sempre a mesma (a primeira do banco), errasse-se a
 * da Equação 4 ou a do 5º nível. Agora, sem artigo, a irmã é a questão do mesmo tópico que mais divide os TERMOS do
 * enunciado e do comentário ("dotação", "classe 5", "despesa orçamentária"), pesados pela raridade no tópico: o que
 * toda questão do tópico diz ("PCASP", "MCASP") não conta. O rótulo diz quais termos ligaram as duas. */
const QS_PARADAS = new Set(("para pela pelo pelos pelas como mais menos sobre entre ainda pois porque quando onde qual quais cujo cuja cujos cujas "
  + "este esta estes estas esse essa esses essas isso isto aquele aquela aquilo seus suas nossa nosso dele dela deles delas "
  + "numa numas nuns umas sendo serao seria seriam sera deve devem pode podem poderá podera conforme acordo segundo item itens "
  + "afirmativa assertiva questao questoes certo errado correta correto corretas corretos incorreta incorreto julgue julgar material "
  + "aula pagina paginas exemplo forma caso casos assim tambem apenas todo toda todos todas cada outro outra outros outras mesmo mesma "
  + "mesmos mesmas haver havera sobre desde ante apos ate contra perante tais tanto quanto muito muita muitos muitas seja sejam "
  + "estar esta estao estava foram fora sera ser sao nao sim pelo pela demais exclusivamente exatamente expressamente sempre nunca "
  + "regra regras geral dado dados enunciado comentario gabarito alternativa alternativas resposta somente quanto ainda "
  + "aplicado aplicada setor publico publica ambito respectiva respectivo respectivas respectivos apresenta apresentam pertence "
  + "pertencem possibilidade valida valido entendimento opcao opcoes anterior posterior seguinte seguintes preconizado preconizada "
  + "estabelecido estabelecida previsto prevista utilizacao utilizado utilizada relativo relativa relativos relativas referente "
  + "referentes considerado considerada considera consideram trata tratam refere referem dispoe dispoem determina determinam "
  + "elas eles dentro fora acima abaixo antes depois logo entao enquanto").split(/\s+/));
/* no RÓTULO, só o que parece assunto: palavra com jeito de verbo ou particípio ("registram", "aplicado") liga as duas
 * questões na conta, mas não diz a ninguém qual é o ponto */
function qsTermoDeRotulo(vis) {
  const n = qsSemAcento(vis);
  return /\d/.test(n) || !/(?:am|em|ar|er|ir|ou|ava|avam|ando|endo|indo|ado|ados|ada|adas|ido|idos|ida|idas)$/.test(n);
}
const qsMemoTermos = new Map();
function qsSemAcento(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
function qsTermosDaQuestao(q) {
  const txt = [q.enunciado, q.comentario].filter(Boolean).join(" \n ");
  const marca = txt.length;
  const ja = qsMemoTermos.get(q.id);
  if (ja && ja.marca === marca) return ja.termos;
  const termos = qsTermosDeTexto(txt);
  qsMemoTermos.set(q.id, { marca, termos });
  return termos;
}
/* (19.124.0) as palavras de um TEXTO qualquer — a mesma leitura, para medir a cobertura contra a fonte (cobertura-fonte.js) */
function qsTermosDeTexto(txt) {
  const pal = String(txt || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const termos = new Map();
  const num = (w) => /^\d{1,3}[oaº]?$/.test(w);
  const base = (w) => { const n = qsSemAcento(w); return n.length >= 6 && /s$/.test(n) ? n.slice(0, -1) : n; };
  const ok = (w) => { const n = qsSemAcento(w); return n.length >= 4 && !/^\d+$/.test(n) && !QS_PARADAS.has(n); };
  pal.forEach((w, k) => {
    if (ok(w) && !termos.has(base(w))) termos.set(base(w), w);
    /* "classe 5", "5º nível": a palavra com o número ao lado vira um termo só */
    const v = pal[k + 1];
    if (v && ok(w) && num(v)) { const n = v.replace(/[oaº]$/, ""); const tk = base(w) + " " + n; if (!termos.has(tk)) termos.set(tk, w + " " + n); }
    /* número ANTES da palavra só quando é ordinal ("5º nível"): "1 Ativo + 2 Passivo" juntaria o número errado */
    if (v && /^\d{1,3}[oaº]$/.test(w) && ok(v)) { const n = w.replace(/[oaº]$/, ""); const tk = base(v) + " " + n; if (!termos.has(tk)) termos.set(tk, w + " " + v); }
  });
  return termos;
}
/* as do mesmo tópico, ordenadas pela parecença com q: [{ q, sim, termos (os que ligam, os mais raros primeiro) }] */
function qsParecidasNoTopico(q, cands) {
  const doTopico = (x) => x.chave === q.chave || (typeof qsChaveNormal === "function" && qsChaveNormal(x.chave) === qsChaveNormal(q.chave));
  const pool = (cands || []).filter(doTopico);
  if (!pool.length) return [];
  const docs = [q].concat(pool).map(qsTermosDaQuestao);
  const N = docs.length;
  const df = new Map();
  docs.forEach((d) => d.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1)));
  /* termo que está em mais da metade do tópico não distingue nada */
  const idf = (k) => { const n = df.get(k) || 0; return n > Math.max(2, N * 0.5) ? 0 : Math.log((N + 1) / n); };
  const massa = (d) => { let s = 0; d.forEach((_, k) => { s += idf(k); }); return s; };
  const mq = massa(docs[0]);
  if (!mq) return [];
  const out = [];
  pool.forEach((x, i) => {
    const d = docs[i + 1];
    const comuns = [];
    let s = 0;
    docs[0].forEach((vis, k) => { if (d.has(k) && idf(k) > 0) { s += idf(k); comuns.push([k, vis, idf(k)]); } });
    const mx = massa(d);
    if (comuns.length < 2 || !mx) return;
    const sim = s / Math.sqrt(mq * mx);
    if (sim < 0.08) return;
    comuns.sort((a, b) => (/ /.test(b[0]) ? 1 : 0) - (/ /.test(a[0]) ? 1 : 0) || b[2] - a[2] || b[0].length - a[0].length);
    const rot = comuns.filter((c) => qsTermoDeRotulo(c[1]));
    out.push({ q: x, sim, termos: (rot.length ? rot : comuns).map((c) => c[1]) });
  });
  return out.sort((a, b) => b.sim - a.sim);
}

/* as irmãs de q no banco, da mais próxima à mais distante: [{ q, artigo (o rótulo), pontos }] */
function qsIrmasDe(q, banco, opc) {
  const o = opc || {};
  const fora = o.excluir || new Set();
  const bs = (banco || qsBanco || []).filter((x) => x && x.id !== q.id && !fora.has(x.id));
  const meus = qsArtigosDaQuestao(q);
  const out = [];
  if (meus.length) {
    bs.forEach((x) => {
      const deles = qsArtigosDaQuestao(x);
      let pontos = 0, comum = null;
      meus.forEach((a) => {
        const b = deles.find((y) => y.chave === a.chave);
        if (!b) return;
        let p = 10;
        if (a.sub.length && a.sub.some((s) => b.sub.indexOf(s) >= 0)) p += 25;
        if (p > pontos) { pontos = p; comum = a; }
      });
      if (!comum) return;
      const ts = x.tentativas || [];
      if (!ts.length) pontos += 10;
      else if (qsPedeRevisao(ts[ts.length - 1])) pontos += 5;
      out.push({ q: x, artigo: qsRotuloArtigo(comum), pontos });
    });
  }
  /* (19.118.1) sem artigo em comum: o assunto parecido, no mesmo tópico */
  if (!out.length) {
    let par = [];
    try { par = qsParecidasNoTopico(q, bs); } catch (e) { par = []; }
    par.forEach((p) => {
      const ts = p.q.tentativas || [];
      const bonus = (!ts.length ? 3 : qsPedeRevisao(ts[ts.length - 1]) ? 2 : 0) + (q.ramo && p.q.ramo === q.ramo ? 1 : 0);
      out.push({ q: p.q, artigo: t("qs_irma_assunto", { t: p.termos.slice(0, 2).join(" · ") }), pontos: Math.round(p.sim * 100) + bonus, assunto: true });
    });
  }
  if (!out.length && q.ramo) {
    bs.filter((x) => x.ramo === q.ramo && (x.chave === q.chave || (typeof qsChaveNormal === "function" && qsChaveNormal(x.chave) === qsChaveNormal(q.chave))))
      .forEach((x) => {
        const ts = x.tentativas || [];
        out.push({ q: x, artigo: t("qs_irma_ramo"), pontos: 3 + (!ts.length ? 10 : qsPedeRevisao(ts[ts.length - 1]) ? 5 : 0) });
      });
  }
  return out.sort((a, b) => b.pontos - a.pontos);
}
/* as irmãs possíveis para a questão da vez (fora as já respondidas nesta rodada) */
function qsIrmasDaAtual() {
  const q = qsAtual();
  if (!q || !qsSessao) return [];
  const fora = new Set(qsSessao.respondidas.map((r) => r.id));
  /* (19.118.1) UMA IRMÃ POR ERRO: a que já foi agendada para OUTRA questão não é oferecida de novo — agendá-la outra
   * vez trocava a origem dela e a primeira questão perdia o selo e o "desfazer" (as duas erradas da rodada do PCASP
   * recebiam a mesma irmã) */
  Object.keys(qsSessao.irmas || {}).forEach((id) => { if (qsSessao.irmas[id].origem !== q.id) fora.add(id); });
  return qsIrmasDe(q, qsBanco, { excluir: fora });
}

/* (19.118.1) a melhor irmã JÁ VEM logo adiante nesta rodada? então não há o que agendar: diz quando ela vem */
function qsIrmaJaVem(irmas) {
  if (!qsSessao || !irmas || !irmas.length) return null;
  const top = irmas[0];
  const pos = qsSessao.fila.findIndex((x, k) => k > qsSessao.i && x.id === top.q.id);
  const adiante = pos - qsSessao.i;
  return pos > 0 && adiante <= QS_IRMA_PASSO ? { id: top.q.id, artigo: top.artigo, adiante } : null;
}
/* AGENDAR: a melhor irmã vira a "passo"-ésima questão a partir da atual (1 = a próxima); se já estava mais adiante, muda de lugar */
function qsAgendarIrma(passo, gravar) {
  const q = qsAtual();
  if (!q || !qsSessao) return null;
  const irmas = qsIrmasDaAtual();
  if (!irmas.length) return null;
  const esc = irmas[0];
  const fila = qsSessao.fila;
  const ja = fila.findIndex((x, k) => k > qsSessao.i && x.id === esc.q.id);
  if (ja >= 0) fila.splice(ja, 1);
  const pos = Math.min(fila.length, qsSessao.i + Math.max(1, passo === undefined ? QS_IRMA_PASSO : passo));
  fila.splice(pos, 0, esc.q);
  qsSessao.irmas = qsSessao.irmas || {};
  qsSessao.irmas[esc.q.id] = { origem: q.id, artigo: esc.artigo };
  qsSessaoGravar(gravar);
  return { id: esc.q.id, pos, artigo: esc.artigo, adiante: pos - qsSessao.i };
}
/* a irmã já agendada a partir de q (para não agendar duas e para desfazer) */
function qsIrmaAgendadaDe(origemId) {
  if (!qsSessao || !qsSessao.irmas) return null;
  const id = Object.keys(qsSessao.irmas).find((k) => qsSessao.irmas[k].origem === origemId);
  if (!id) return null;
  const pos = qsSessao.fila.findIndex((x) => x.id === id);
  return { id, pos, artigo: qsSessao.irmas[id].artigo, adiante: pos - qsSessao.i };
}
function qsIrmaDesfazer(origemId, gravar) {
  const ag = qsIrmaAgendadaDe(origemId);
  if (!ag) return false;
  if (ag.pos > qsSessao.i && !qsSessao.respondidas.some((r) => r.id === ag.id)) qsSessao.fila.splice(ag.pos, 1);
  delete qsSessao.irmas[ag.id];
  qsSessaoGravar(gravar);
  return true;
}
const QS_SESSAO_LOJA = "eac_qs_sessao";

/* =====================================================================
 * A SESSÃO SOBREVIVE A FECHAR A JANELA
 *
 * As TENTATIVAS sempre ficaram guardadas em cada questão — o histórico de
 * acertos nunca se perdeu. O que sumia era a sessão: onde você parou e
 * quais já tinha feito nesta rodada. Fechar e reabrir jogava de volta na
 * primeira, com 31 questões pela frente de novo, e as já respondidas
 * voltavam a aparecer.
 *
 * Guardar só a ORDEM DOS IDS, não as questões: se uma for apagada ou
 * corrigida no meio do caminho, quem manda é o banco, e a fila se refaz
 * com o que existe agora.
 * ===================================================================== */
function qsSessaoGravar(gravar) {
  if (!qsSessao) return;
  const dado = {
    escopo: qsSessao.escopo || "",
    ids: qsSessao.fila.map((x) => x.id),
    i: qsSessao.i,
    respondidas: qsSessao.respondidas,
    comecou: qsSessao.comecou,
    /* SE JÁ FOI LANÇADA NO DIÁRIO. Sem este campo aqui, qualquer
     * gravação seguinte (responder mais uma, embaralhar) apagaria a
     * marca e a rodada voltaria a ser oferecida — pedindo um segundo
     * lançamento das mesmas horas. */
    registrada: !!qsSessao.registrada,
    /* (v18.81.0) as irmãs agendadas: o selo e o desfazer sobrevivem a fechar a janela */
    irmas: qsSessao.irmas || {},
    tocado: new Date().toISOString(),
  };
  const txt = JSON.stringify(dado);
  if (gravar) { gravar(QS_SESSAO_LOJA, txt); return; }
  try { localStorage.setItem(QS_SESSAO_LOJA, txt); } catch (e) {}
}

function qsSessaoLer(lerLoja) {
  let cru = null;
  if (lerLoja) cru = lerLoja(QS_SESSAO_LOJA);
  else { try { cru = localStorage.getItem(QS_SESSAO_LOJA); } catch (e) { cru = null; } }
  try {
    const v = JSON.parse(cru || "null");
    return v && Array.isArray(v.ids) ? v : null;
  } catch (e) { return null; }
}

function qsSessaoApagar(gravar) {
  if (gravar) { gravar(QS_SESSAO_LOJA, ""); return; }
  try { localStorage.removeItem(QS_SESSAO_LOJA); } catch (e) {}
}

/* =====================================================================
 * A RODADA TERMINADA NÃO PODE SUMIR ANTES DE SER REGISTRADA
 *
 * O DEFEITO, relatado com a rodada inteira perdida: respondidas as 32
 * de 32, a tela apagava a sessão guardada — "já terminou, não há o que
 * retomar". Quem fechasse sem registrar perdia o placar da rodada, e
 * reabrindo era jogado numa rodada NOVA, do zero, sem nenhum caminho de
 * volta para lançar a hora estudada. Uma hora de estudo evaporava por
 * causa de um botão não tocado.
 *
 * O erro de projeto está em confundir DUAS perguntas diferentes:
 *   · "sobrou questão para responder?"  → continuar de onde parei
 *   · "esta rodada já virou estudo lançado?" → registrar
 *
 * Enquanto a resposta à segunda for não, a rodada continua existindo —
 * mesmo com tudo respondido. Ela só é apagada quando o estudo é
 * registrado, ou quando a pessoa descarta na cara dela.
 *
 * "terminada" diz qual das duas coisas a tela deve oferecer.
 * ===================================================================== */
/* (19.117.2) A MESMA RODADA, POR OUTRA PORTA. O escopo diz por onde se entrou ("o tópico", "o recorte do tópico",
 * "a agenda"); as mesmas 13 questões abertas por outra porta tinham outro escopo — a rodada pela metade (7 de 13) não
 * era oferecida e a nova era gravada POR CIMA dela, sem perguntar. Agora as mesmas questões são a mesma rodada. */
function qsMesmasQuestoes(a, b) {
  const x = (a || []).slice().sort(), y = (b || []).slice().sort();
  return x.length > 0 && x.length === y.length && x.every((id, i) => id === y[i]);
}
function qsSessaoDoEscopo(s, escopo, ids) {
  return !!s && (!escopo || s.escopo === escopo || qsMesmasQuestoes(s.ids, ids));
}

function qsSessaoRetomavel(escopo, lerLoja, ids) {
  const s = qsSessaoLer(lerLoja);
  if (!qsSessaoDoEscopo(s, escopo, ids)) return null;
  const vivas = s.ids.filter((id) => qsBanco.some((x) => x.id === id));
  if (!vivas.length) return null;
  const feitas = (s.respondidas || []).filter((r) => vivas.indexOf(r.id) >= 0);
  /* JÁ REGISTRADA é o único caso em que não há nada a oferecer: o
   * trabalho já está lançado, e reabrir a mesma rodada só produziria
   * uma segunda contagem das mesmas horas. */
  if (s.registrada) return null;
  if (!feitas.length) return null;      /* nem começou: nada a retomar */
  return { total: vivas.length, feitas: feitas.length,
           certas: feitas.filter((r) => r.acertou).length,
           comecou: s.comecou, escopo: s.escopo,
           terminada: feitas.length >= vivas.length };
}

/* Marca a rodada como já lançada no diário. A partir daqui ela pode ser
 * apagada sem prejuízo — e não é mais oferecida ao reabrir. */
function qsSessaoRegistrada(gravar) {
  /* A MARCA VAI NOS DOIS LUGARES, e o teste pegou isto: escrevendo só
   * no armazenamento, a sessão EM MEMÓRIA continuava com
   * "registrada: false", e a primeira gravação seguinte — voltar uma
   * questão, embaralhar, responder mais uma — sobrescrevia a marca com
   * o valor velho. A rodada voltava a pedir lançamento, e aceitar
   * contaria as mesmas horas duas vezes.
   *
   * É a mesma armadilha que o app já documentou noutros pontos: um
   * estado guardado em dois lugares diverge no primeiro descuido. Aqui
   * a memória é a fonte da gravação, então ela tem de ser a primeira a
   * saber. */
  if (qsSessao) qsSessao.registrada = true;
  /* (19.117.2) o bloco do histórico também: rodada registrada não é oferecida para recuperar */
  try {
    const b = typeof qhDaRodada === "function" && qsSessao ? qhDaRodada(qsSessao.comecou) : null;
    if (b) qhMarcar(b.id, "registrada", gravar);
  } catch (e) {}
  const s = qsSessaoLer();
  if (!s) return !!qsSessao;
  s.registrada = true;
  const txt = JSON.stringify(s);
  if (gravar) { gravar(QS_SESSAO_LOJA, txt); return true; }
  try { localStorage.setItem(QS_SESSAO_LOJA, txt); } catch (e) {}
  return true;
}

function qsSessaoRetomar(escopo, lerLoja, gravar, ids) {
  const s = qsSessaoLer(lerLoja);
  if (!qsSessaoDoEscopo(s, escopo, ids)) return null;
  const fila = s.ids.map((id) => qsBanco.filter((x) => x.id === id)[0])
    .filter(Boolean);
  if (!fila.length) return null;
  const respondidas = (s.respondidas || [])
    .filter((r) => fila.some((x) => x.id === r.id));
  qsSessao = { fila, i: Math.max(0, Math.min(fila.length, s.i || 0)),
               respondidas, comecou: s.comecou || new Date().toISOString(),
               registrada: !!s.registrada,
               irmas: s.irmas || {},
               escopo: s.escopo || escopo || "" };
  /* cai na primeira ainda não respondida: retomar é continuar de onde
   * parou, não voltar para uma que já foi feita */
  const feito = {};
  respondidas.forEach((r) => { feito[r.id] = 1; });
  const proxima = fila.findIndex((x) => !feito[x.id]);
  if (proxima >= 0) qsSessao.i = proxima;
  qsSessaoGravar(gravar);
  try { if (typeof qhReligar === "function") qhReligar(qsSessao.comecou); } catch (e) {}
  return qsSessao;
}

/* (19.117.2) A RODADA QUE FOI SUBSTITUÍDA, REFEITA PELO HISTÓRICO.
 * Cada resposta fica na própria questão (tentativas) e cada rodada deixa um bloco no histórico (eac_qs_hist) com as
 * questões e o instante em que começou. Quando uma rodada nova toma o lugar de outra pela metade, as respostas da
 * velha são as tentativas daquelas questões entre o começo dela e o começo da rodada seguinte. Só oferece o bloco:
 * das mesmas questões, não terminado, com respostas, dos últimos 7 dias, e não registrado, descartado nem já
 * recuperado. Não devolve as que a rodada de agora já tem. */
function qsSessaoRecuperavel(ids, atual) {
  if (typeof qhLerGravado !== "function" || !ids || !ids.length) return null;
  const hist = qhLerGravado();
  const tAtual = atual && atual.comecou ? new Date(atual.comecou).getTime() : 0;
  const jaTem = {};
  ((atual && atual.respondidas) || []).forEach((r) => { jaTem[r.id] = 1; });
  const corte = Date.now() - 7 * 86400000;
  const cands = hist.filter((b) => !b.fim && !b.registrada && !b.descartada && !b.recuperada && (b.feitas || 0) > 0
      && qsMesmasQuestoes(b.ids, ids) && new Date(b.q).getTime() >= corte
      && (!tAtual || Math.abs(new Date(b.q).getTime() - tAtual) >= 5000))
    .sort((a, b) => String(b.q).localeCompare(String(a.q)));
  for (const b of cands) {
    const ini = new Date(b.q).getTime();
    /* a janela acaba quando outra rodada com alguma destas questões começou */
    const depois = hist.filter((x) => new Date(x.q).getTime() > ini + 1000 && (x.ids || []).some((id) => ids.indexOf(id) >= 0))
      .map((x) => new Date(x.q).getTime());
    const fim = depois.length ? Math.min.apply(null, depois) : Date.now() + 1;
    const respondidas = [];
    ids.forEach((id) => {
      if (jaTem[id]) return;
      const q = qsBanco.filter((x) => x.id === id)[0];
      if (!q) return;
      const tt = (q.tentativas || []).filter((t) => { const m = new Date(t.q).getTime(); return m >= ini && m < fim; });
      if (!tt.length) return;
      const t0 = tt[0];
      const r = { id, resp: t0.resp, acertou: !!t0.acertou, em: new Date(t0.q).getTime() };
      if (t0.chute) r.chute = true;
      respondidas.push(r);
    });
    if (respondidas.length) {
      return { bloco: b.id, quando: b.q, respondidas,
               feitas: respondidas.length, certas: respondidas.filter((r) => r.acertou).length };
    }
  }
  return null;
}

/* junta as respostas recuperadas à rodada de agora (que já tem de estar aberta) e marca o bloco velho */
function qsSessaoJuntarRecuperadas(rec, gravar) {
  if (!qsSessao || !rec || !rec.respondidas) return 0;
  const tem = {};
  qsSessao.respondidas.forEach((r) => { tem[r.id] = 1; });
  const novas = rec.respondidas.filter((r) => !tem[r.id] && qsSessao.fila.some((q) => q.id === r.id));
  novas.forEach((r) => qsSessao.respondidas.push(Object.assign({}, r, { recuperada: true })));
  qsSessao.respondidas.sort((a, b) => (a.em || 0) - (b.em || 0));
  const feito = {};
  qsSessao.respondidas.forEach((r) => { feito[r.id] = 1; });
  const prox = qsSessao.fila.findIndex((q) => !feito[q.id]);
  qsSessao.i = prox >= 0 ? prox : qsSessao.fila.length;
  qsSessaoGravar(gravar);
  try { if (typeof qhMarcar === "function") qhMarcar(rec.bloco, "recuperada", gravar); } catch (e) {}
  try { if (typeof qhAtualizar === "function") qhAtualizar(qsPlacar(), { gravar }); } catch (e) {}
  return novas.length;
}

/* Acrescenta ao FIM as que ainda não estão na fila. É o que permite criar
 * questões novas no meio do caminho sem recomeçar. */
function qsSessaoAcrescentar(lista, gravar) {
  if (!qsSessao) return 0;
  const tem = {};
  qsSessao.fila.forEach((x) => { tem[x.id] = 1; });
  const novas = (lista || []).filter((x) => x && !tem[x.id]);
  novas.forEach((x) => qsSessao.fila.push(x));
  if (novas.length) qsSessaoGravar(gravar);
  return novas.length;
}

/* Embaralha SÓ o que ainda não foi respondido, e a partir da posição
 * atual: mexer no que já passou mudaria o histórico da rodada. */
function qsEmbaralharRestantes(sorte, gravar) {
  if (!qsSessao) return 0;
  const feito = {};
  qsSessao.respondidas.forEach((r) => { feito[r.id] = 1; });
  const ini = qsSessao.i;
  const cabeca = qsSessao.fila.slice(0, ini);
  const resto = qsSessao.fila.slice(ini);
  const pendentes = resto.filter((x) => !feito[x.id]);
  const jaFeitas = resto.filter((x) => feito[x.id]);
  for (let i = pendentes.length - 1; i > 0; i--) {
    const j = Math.floor((sorte ? sorte() : Math.random()) * (i + 1));
    const tmp = pendentes[i]; pendentes[i] = pendentes[j]; pendentes[j] = tmp;
  }
  qsSessao.fila = cabeca.concat(pendentes, jaFeitas);
  qsSessaoGravar(gravar);
  return pendentes.length;
}

function qsSessaoIniciar(lista, opcoes) {
  const o = opcoes || {};
  const fila = (lista || []).slice();
  if (o.embaralhar) {
    for (let i = fila.length - 1; i > 0; i--) {
      const j = Math.floor((o.sorte ? o.sorte() : Math.random()) * (i + 1));
      const tmp = fila[i]; fila[i] = fila[j]; fila[j] = tmp;
    }
  }
  qsSessao = { fila, i: 0, respondidas: [], comecou: new Date().toISOString(),
               escopo: o.escopo || "",
               /* DE ONDE ESTA RODADA VEIO. Uma segunda passada só nas
                * erradas é outra rodada, com placar próprio — misturar o
                * acerto dela no placar da primeira apagaria justamente a
                * informação que se foi buscar: quanto você acertava ANTES
                * de rever. */
               repescagem: !!o.repescagem,
               deRodada: o.deRodada || null };
  qsSessaoGravar(o.gravar);
  return qsSessao;
}

/* As que você errou nesta rodada, na ordem em que apareceram. Só as
 * ERRADAS: pular as que não deu tempo de responder seria repescar o que
 * nunca foi tentado, que é outra coisa — e essas continuam na fila
 * original, esperando. */
function qsErradasDaSessao() {
  if (!qsSessao) return [];
  const ids = {};
  qsSessao.respondidas.forEach((x) => { if (qsPedeRevisao(x)) ids[x.id] = 1; });
  return qsSessao.fila.filter((q) => ids[q.id]);
}

function qsSessaoAtual() { return qsSessao; }

function qsAtual() {
  if (!qsSessao || qsSessao.i >= qsSessao.fila.length) return null;
  return qsSessao.fila[qsSessao.i];
}

function qsJaRespondida() {
  const q = qsAtual();
  if (!q || !qsSessao) return null;
  return qsSessao.respondidas.filter((x) => x.id === q.id)[0] || null;
}

function qsResponder(escolha, gravar, opc) {
  const q = qsAtual();
  if (!q) return null;
  if (qsJaRespondida()) return null;   /* uma resposta por passagem */
  const resp = String(escolha || "").toUpperCase().slice(0, 1);
  const acertou = resp === String(q.gabarito || "").toUpperCase();
  const chute = !!(opc && opc.chute);
  q.tentativas = q.tentativas || [];
  const tent = { q: new Date().toISOString(), resp, acertou };
  if (chute) tent.chute = true;
  q.tentativas.push(tent);
  const rr = { id: q.id, resp, acertou, em: Date.now() };
  if (chute) rr.chute = true;
  qsSessao.respondidas.push(rr);
  qsSalvar(gravar);
  qsSessaoGravar(gravar);
  /* (19.122.0) o fato entra no livro: vale mesmo que a questão seja apagada depois (fatos.js) */
  try { if (typeof fatoGravar === "function") fatoGravar(fatoDeResposta(q, tent)); } catch (e) {}
  /* o bloco em andamento acompanha a cada resposta: assim uma rodada
   * abandonada guarda o que chegou a ser feito, em vez de ficar zerada */
  try {
    if (typeof qhAtualizar === "function") qhAtualizar(qsPlacar(), { gravar });
  } catch (e) {}
  return { acertou, gabarito: q.gabarito, comentario: q.comentario, resp, chute };
}

/* (19.186.0) UMA RESPOSTA FORA DE RODADA (a fuga rápida): entra no histórico da questão como qualquer outra, com a
 * origem — é o que deixa o caderno ver que ela foi dominada (2 acertos seguidos). Não mexe na rodada em andamento. */
function qsTentativaAvulsa(id, escolha, origem, gravar) {
  const q = qsBanco.find((x) => x.id === id);
  if (!q) return null;
  const resp = String(escolha || "").toUpperCase().slice(0, 1);
  if (!resp) return null;
  const tent = { q: new Date().toISOString(), resp, acertou: resp === String(q.gabarito || "").toUpperCase() };
  if (origem) tent.origem = origem;
  q.tentativas = (q.tentativas || []).concat([tent]);
  qsSalvar(gravar, q.chave);
  try { if (typeof fatoGravar === "function") fatoGravar(fatoDeResposta(q, tent)); } catch (e) {}
  return tent;
}

/* "foi chute" DEPOIS do gabarito (ou "não foi"): corrige a tentativa desta passagem — a última da questão — e a rodada */
function qsMarcarChute(sim, gravar) {
  const q = qsAtual();
  const r = qsJaRespondida();
  if (!q || !r) return null;
  const ts = q.tentativas || [];
  const ult = ts[ts.length - 1];
  [ult, r].forEach((x) => { if (!x) return; if (sim) x.chute = true; else delete x.chute; });
  qsSalvar(gravar);
  qsSessaoGravar(gravar);
  /* o mesmo fato, corrigido (a mesma identidade: não vira dois) */
  try { if (ult && typeof fatoGravar === "function") fatoGravar(fatoDeResposta(q, ult)); } catch (e) {}
  try { if (typeof qhAtualizar === "function") qhAtualizar(qsPlacar(), { gravar }); } catch (e) {}
  return !!sim;
}

/* ============ SÓ AS QUE ERREI (ou ainda não respondi) ============
 *
 * Segunda passagem numa lista de 40 questões: 34 já foram e estão
 * certas, e a pessoa quer voltar nas 6 que ficaram. Sem isto, é
 * apertar "próxima" 34 vezes olhando gabarito que já sabe.
 *
 * O filtro NÃO mexe na fila. Recortar a lista pareceria mais simples,
 * mas jogaria fora a ordem e o histórico da rodada — e desligar o
 * filtro não teria como devolver o que foi cortado. Aqui ele só muda
 * quais questões o "próxima" PULA, e por isso liga e desliga no meio
 * da resolução sem perder nada. */
function qsInteressaNoFiltro(q) {
  if (!qsSessao || !q) return true;
  const r = qsSessao.respondidas.filter((x) => x.id === q.id)[0];
  return !r || qsPedeRevisao(r);
}

function qsFiltroFalhas(ligado, gravar) {
  if (!qsSessao) return false;
  qsSessao.soFalhas = !!ligado;
  /* LIGAR RECOMEÇA A VARREDURA DO TOPO.
   * Continuar de onde estava parecia menos intrusivo, mas o botão diz
   * "só as que errei (6)" e entregaria só as que estivessem ADIANTE do
   * ponto atual — o número da tela prometendo uma coisa e o "próxima"
   * fazendo outra. Do topo, a passagem cobre as seis. */
  if (qsSessao.soFalhas) {
    let i = 0;
    while (i < qsSessao.fila.length && !qsInteressaNoFiltro(qsSessao.fila[i])) i++;
    qsSessao.i = i;
  }
  qsSessaoGravar(gravar);
  return qsSessao.soFalhas;
}

function qsFiltroFalhasLigado() { return !!(qsSessao && qsSessao.soFalhas); }

/* quantas ainda interessam ao filtro, para o botão poder dizer o número */
function qsQuantasFalhas() {
  if (!qsSessao) return 0;
  return qsSessao.fila.filter((q) => qsInteressaNoFiltro(q)).length;
}

/* =====================================================================
 * ONDE ESTOU NA FILA — QUE NÃO É QUANTAS EU RESPONDI
 *
 * O DEFEITO: o cabeçalho dizia "1 de 32" e não mudava ao pular nem ao
 * voltar. A conta era "respondidas + 1", ou seja, o PROGRESSO. Com zero
 * respondidas ele diz "1 de 32" esteja você na primeira questão ou na
 * décima — e pular, que é justamente o gesto de andar sem responder,
 * não mexia em nada.
 *
 * São duas informações diferentes e as duas importam: em que questão
 * estou (muda ao andar) e quantas já respondi (muda ao responder).
 * Espremidas num número só, a primeira some.
 * ===================================================================== */
function qsPosicao() {
  if (!qsSessao || !qsSessao.fila.length) return { pos: 0, total: 0 };
  const total = qsSessao.fila.length;
  /* qsSessao.i pode valer fila.length quando a rodada acabou — ali não
   * há questão nenhuma, e anunciar "33 de 32" seria pior que nada */
  const i = Math.max(0, Math.min(total - 1, qsSessao.i));
  return { pos: i + 1, total };
}

function qsAndar(n, gravar) {
  if (!qsSessao) return null;
  const passo = n || 1;
  let i = Math.max(0, Math.min(qsSessao.fila.length, qsSessao.i + passo));
  if (qsSessao.soFalhas) {
    const dir = passo < 0 ? -1 : 1;
    while (i > 0 && i < qsSessao.fila.length
           && !qsInteressaNoFiltro(qsSessao.fila[i])) i += dir;
    /* andando para trás e não sobrou nada antes: fica onde dá, sem
     * cair no índice 0 de uma questão que o filtro esconde */
    if (i < 0) i = 0;
    if (i > qsSessao.fila.length) i = qsSessao.fila.length;
  }
  qsSessao.i = i;
  qsSessaoGravar(gravar);
  return qsAtual();
}

/* PULAR: anda sem responder. A questão continua pendente e volta a
 * aparecer numa próxima passagem — pular não é errar. */
function qsPular(gravar) {
  if (!qsSessao) return null;
  const q = qsAtual();
  if (q) qsSessao.pulou = (qsSessao.pulou || []).concat([q.id]);
  return qsAndar(1, gravar);
}

/* quantas ainda faltam responder nesta sessão */
function qsPendentes() {
  if (!qsSessao) return [];
  const feito = {};
  qsSessao.respondidas.forEach((r) => { feito[r.id] = 1; });
  return qsSessao.fila.filter((x) => !feito[x.id]);
}

function qsPlacar() {
  if (!qsSessao) return { total: 0, feitas: 0, certas: 0, pct: 0 };
  const feitas = qsSessao.respondidas.length;
  const certas = qsSessao.respondidas.filter((x) => x.acertou).length;
  const chutes = qsSessao.respondidas.filter((x) => x.acertou && x.chute).length;
  return { total: qsSessao.fila.length, feitas, certas, chutes,
           pct: feitas ? Math.round((certas / feitas) * 100) : 0 };
}

function qsDesempenho(lista) {
  const ls = lista || qsBanco;
  let feitas = 0, certas = 0;
  ls.forEach((q) => {
    (q.tentativas || []).forEach((tt) => { feitas++; if (tt.acertou) certas++; });
  });
  return { questoes: ls.length, feitas, certas,
           pct: feitas ? Math.round((certas / feitas) * 100) : null };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    qsNormal, qsCarregar, qsSalvar, qsTodas, qsPrompt, qsPromptCaderno, qsLerResposta,
    qsAplicar, qsDesfazer, qsApagar, qsFiltrar, qsContarPorChave, qsBancas, qsLoteDe, qsLotes, qsApagarVarias,
    qsDisciplinas, qsSessaoIniciar, qsAtual, qsResponder, qsAndar, qsPlacar,
    qsDesempenho, qsSessaoAtual, qsJaRespondida, qsNoTexto, qsDeBlocos,
    qsGravarDica, qsDicaDeQuestao, qsContarDoTopico, qsSemTopico, qsChaveNormal,
    qsSemelhante, qsParecenca, qsIgual, qsAbrirCampos, qsErradasDaSessao,
    qsSessaoGravar, qsSessaoLer, qsSessaoApagar, qsSessaoRetomavel,
    qsSessaoRegistrada, qsPosicao,
    qsSessaoRetomar, qsSessaoAcrescentar, qsEmbaralharRestantes,
    qsPular, qsPendentes,
    qsSemMarcacao,
  };
}
