/* ===================================================================
 * GERENCIADOR DE CARTÕES
 *
 * Os cartões moram em vários lugares (o texto de cada tópico do material,
 * a bancada, a bandeja de recortes) e cada tela mostra um pedaço, um por
 * vez: "N cartões" de um tópico, o estudo de uma pilha, a lista do que
 * acabou de ser colado. Nenhuma deixava ver a biblioteca inteira, buscar,
 * filtrar por defeito ou repetição, e agir em vários cartões de uma vez.
 *
 * Aqui: uma árvore de pastas (disciplina › tópico, como os baralhos do
 * Anki), busca, filtros, prévia do cartão como ele vai ficar, e ações em
 * lote — mover, apagar (lixeira), editar e melhorar. Sem armazenamento
 * novo: tudo é lido e gravado no texto de cada tópico, pelas mesmas
 * funções do resto do app, e a última ação pode ser desfeita.
 * Esta versão cobre o material. (A bancada tem exportação própria.)
 * =================================================================== */
const GER_LIM = { visiveis: 60 };
const GER_FILTROS = ["todos", "abaixo", "repetidos", "sem_artigo", "basico", "cloze", "mc"];
const GER_CHAVE_RECIBO = "eac_ger_recibo";
const GER_CHAVE_PASTAS = "eac_ger_pastas";
const GER_CHAVE_AGRUPAR = "eac_ger_agrupar";
const GER_CHAVE_VAZIAS = "eac_ger_ocultar_vazias";
const GER_CHAVE_ORDEM = "eac_ger_ordem";
/* (19.356.0) O QUE ESTÁ ABERTO NA ÁRVORE fica lembrado entre as sessões: as pastas abertas da visão por edital (gerAbertos,
 * com os ramos), as raízes já vistas (raiz nova nasce aberta, como antes) e as disciplinas fechadas da visão por disciplina
 * (gerFechados). Vale só para este aparelho, como as outras escolhas de exibição: fica fora do backup. */
const GER_CHAVE_ABERTOS = "eac_ger_abertos";
const GER_ABERTOS_MAX = 3000;
const GER_ORDENS = ["prova", "nome", "cartoes", "cadastro"];
let gerOrdem = "prova";
/* (19.241.0) A ORDEM DAS DISCIPLINAS, à parte da dos editais. Padrão: o PESO na prova (a fatia do plano, a mesma conta da
 * Cobertura, do Domínio e das horas — montarPlano().fatiaFina), como no resto do app; ou a ordem do edital, o nome, o
 * número de cartões. Fica lembrada. */
const GER_CHAVE_ORDEM_DISC = "eac_ger_ordem_disc";
const GER_ORDENS_DISC = ["peso", "edital", "nome", "cartoes"];
let gerOrdemDisc = "peso";
let gerOcultarVazias = false;

/* A explicação de CADA controle das duas janelas (o gerenciador e a de nova pasta): id → chave do texto.
 * O teste confere que todo botão do HTML está aqui, para botão novo nunca nascer sem explicação. */
const GER_DICAS = {
  btnGerModoGerenciar: "ger_tip_modo_gerenciar", btnGerModoExportar: "ger_tip_modo_exportar", btnGerDesfazerExport: "ger_tip_desfazer_export",
  btnGerX: "ger_tip_x", btnGerAbaPastas: "ger_tip_aba_pastas", btnGerAbaCartoes: "ger_tip_aba_cartoes", btnGerAbaPrevia: "ger_tip_aba_previa",
  btnGerEstudar: "est_tip_estudar", btnGerCobertura: "cov_tip_abrir", btnGerAjuda: "ger_tip_ajuda", btnGerFerrMais: "ger_tip_ferr_mais", btnGerDominio: "dom_tip_abrir", gerOrdenar: "ger_tip_ordenar", gerOrdenarDisc: "ger_tip_ordenar_disc", btnGerAmpliar: "ger_tip_ampliar", gerAgrupar: "ger_tip_agrupar", btnGerNovaPasta: "ger_tip_nova_pasta", btnGerPrevMover: "ger_tip_prev_mover", btnGerArvOpc: "ger_tip_arv_opc", btnGerAbrirTodos: "ger_tip_abrir_todos", btnGerFecharTodos: "ger_tip_fechar_todos", gerFiltro: "ger_tip_filtro",
  btnGerMarcar: "ger_tip_marcar", btnGerLimpar: "ger_tip_limpar", btnGerMarcarTodos: "ger_tip_marcar_todos", btnGerMarcarFracos: "ger_tip_marcar_fracos", btnGerIaFracos: "pat_fracos_tip", btnGerMarcarAvaliados: "cav_tip_marcar_ger", btnGerMarcarLacunas: "ger_tip_marcar_lacunas",
  btnGerMais: "ger_tip_mais", btnGerEditar: "ger_tip_editar", btnGerPreApagar: "ger_tip_lixeira",
  btnGerEditSalvar: "ger_tip_edit_salvar", btnGerEditCancelar: "ger_tip_edit_cancelar",
  btnGerMsgDesfazer: "ger_tip_msg_desfazer", btnGerMover: "ger_tip_mover", btnGerApagar: "ger_tip_apagar",
  btnGerMelhorar: "ger_tip_melhorar", btnGerDesfazer: "ger_tip_desfazer", btnGerFechar: "ger_tip_fechar",
  btnGerNpOk: "ger_tip_np_ok", btnGerNpCancelar: "ger_tip_np_cancelar", gerNpEdital: "ger_tip_np_edital",
  btnGerClassificar: "ger_tip_classificar", btnGerExportar: "ger_tip_exportar", btnGerRamos: "ger_tip_ramos", btnGerClMover: "ger_tip_cl_mover", btnGerClFechar: "ger_tip_cl_fechar",
  gerClEdital: "ger_tip_cl_edital", gerClGerais: "ger_tip_cl_gerais",
  btnGerExpApkg: "pac_tip_apkg", btnGerExpTxt: "pac_tip_txt", gerExpSemRaiz: "pac_tip_sem_raiz",
  gerExpComEdital: "pac_tip_com_edital", gerExpRamos: "pac_tip_ramos", gerExpSemRep: "pac_tip_sem_rep", gerExpSemFracos: "pac_tip_sem_fracos",
  gerExpEstilo: "style_hint", btnGerExpCopiarCaminho: "copy_path_tooltip", gerExpTitulo: "title_hint", btnGerExpTituloDeck: "ger_tip_exp_titulo_deck", btnGerExpDesfazerNomes: "ger_tip_exp_arv_desfazer", gerExpVazios: "pac_tip_vazios", btnGerExpMover: "pac_tip_mover_marcados", btnGerLimparCoresExport: "ger_tip_cor_limpar",
  btnGerCriar: "ger_tip_criar", btnGerCriarX: "ger_tip_criar_x", btnGerCriarPedido: "ger_tip_criar_copiar", btnGerCriarGuardar: "ger_tip_criar_guardar",
  btnGerCriarBancada: "ger_tip_criar_bancada", btnGerCriarDesfazer: "ger_tip_criar_desfazer",
};

/* Árvore disciplina › tópico, com contagem. */
/* `vazias`: pastas criadas aqui que ainda não têm cartão — sem elas a árvore (montada só dos cartões)
 * nunca mostraria uma pasta nova. */
function gerArvore(notas, vazias) {
  const d = new Map();
  (notas || []).forEach((n) => {
    const nd = n.disciplina || "—", nt = n.topico || "—";
    if (!d.has(nd)) d.set(nd, { disciplina: nd, total: 0, topicos: new Map() });
    const x = d.get(nd); x.total++;
    if (!x.topicos.has(n.chave)) x.topicos.set(n.chave, { topico: nt, chave: n.chave, total: 0 });
    x.topicos.get(n.chave).total++;
  });
  (vazias || []).forEach((p) => {
    const nd = p.disciplina || "—";
    if (!d.has(nd)) d.set(nd, { disciplina: nd, total: 0, topicos: new Map() });
    const x = d.get(nd);
    if (!x.topicos.has(p.chave)) x.topicos.set(p.chave, { topico: p.topico || "—", chave: p.chave, total: 0, vazia: true });
  });
  const cmp = (a, b) => String(a).localeCompare(String(b), "pt");
  return [...d.values()].sort((a, b) => cmp(a.disciplina, b.disciplina)).map((x) => ({
    disciplina: x.disciplina, total: x.total,
    topicos: [...x.topicos.values()].sort((a, b) => cmp(a.topico, b.topico)),
  }));
}

/* Quais cartões (índices) passam pela pasta, pela busca e pelo filtro.
 * `pasta`: null (tudo) | { disciplina } | { chave }. */
function gerFiltrar(notas, o) {
  const opc = o || {};
  const q = cqNormal(opc.busca || "");
  const filtro = opc.filtro || "todos";
  let rep = null;
  if (filtro === "repetidos") {
    rep = new Set();
    cqAgrupar(notas.map((n) => n.card)).forEach((g) => g.forEach((i) => rep.add(i)));
  }
  const saida = [];
  notas.forEach((n, i) => {
    const p = opc.pasta;
    if (p && p.chaves && !p.chaves.has(n.chave)) return;
    if (p && p.chave && n.chave !== p.chave) return;
    if (p && p.ramo) {
      const id = ramIdDoCartao(n.card);
      if (p.ramo === RAM_GERAL) { if (id && p.conhecidos && p.conhecidos.has(id)) return; }
      else if (id !== p.ramo) return;
    }
    if (p && !p.chave && !p.chaves && p.disciplina && (n.disciplina || "—") !== p.disciplina) return;
    const c = n.card;
    if (filtro === "abaixo" && !ceAbaixo(c)) return;
    if (filtro === "avaliados" && !(typeof cavDe === "function" && cavDe(n))) return;
    if (filtro === "repetidos" && !rep.has(i)) return;
    if (filtro === "sem_artigo" && ceDefeitos(c).indexOf("sem_artigo") < 0) return;
    if (filtro === "basico" && c.kind !== "basic") return;
    if (filtro === "cloze" && c.kind !== "cloze") return;
    if (filtro === "mc" && c.kind !== "mc") return;
    if (q) {
      const hay = cqNormal([c.front, c.back, c.more, (c.ownTags || []).join(" "), n.disciplina, n.topico].join(" "));
      if (hay.indexOf(q) < 0) return;
    }
    saida.push(i);
  });
  return saida;
}

/* ---- ações (puras em relação à tela) ---- */

function gerTexto(chave) { return cqTexto(chave); }

/* Guarda o texto de antes/depois dos tópicos tocados: é o que permite desfazer. */
function gerMontarRecibo(antes, extra) {
  const itens = Object.keys(antes).filter((ch) => antes[ch] !== gerTexto(ch)).map((ch) => ({
    chave: ch, antes: antes[ch], depois: gerTexto(ch),
    disciplina: (matResumos[ch] || {}).disciplina, topico: (matResumos[ch] || {}).topico }));
  return { quando: new Date().toISOString(), itens, edital: (extra && extra.edital) || undefined };
}
function gerRegistrar(antes, extra) {
  const rec = gerMontarRecibo(antes, extra);
  try { if (rec.itens.length || rec.edital) localStorage.setItem(GER_CHAVE_RECIBO, JSON.stringify(rec)); } catch (e) {}
  return rec.itens.length;
}

/* há o que desfazer? (cartões movidos/apagados/etiquetados OU o texto do edital, quando só os ramos mudaram) */
function gerTemRecibo() {
  const rec = gerRecibo();
  return !!(rec && ((rec.itens && rec.itens.length) || rec.edital));
}

function gerRecibo() {
  try { return JSON.parse(localStorage.getItem(GER_CHAVE_RECIBO) || "null"); } catch (e) { return null; }
}

/* Só desfaz o tópico que continua como a ação o deixou. */
function gerDesfazerUltima() {
  const r = gerDesfazerRecibo(gerRecibo());
  if (!r.pulados && r.desfeitos) { try { localStorage.removeItem(GER_CHAVE_RECIBO); } catch (e) {} }
  return r;
}
/* (19.342.0) o mesmo, com o recibo de quem chama: a esteira guarda o de cada proposta, e não só o da última ação */
function gerDesfazerRecibo(rec) {
  if (!rec || !(rec.itens || rec.edital)) return { desfeitos: 0, pulados: 0 };
  let desfeitos = 0, pulados = 0;
  /* o texto do edital (ramos): só volta se continua como a ação o deixou */
  if (rec.edital) {
    const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.id === rec.edital.id);
    if (ed && ed.texto === rec.edital.depois) {
      ed.texto = rec.edital.antes;
      /* a tela junto: o que vem abaixo repinta a agenda, e repintar grava no edital o texto que está na tela */
      try { if (typeof editalAtual !== "undefined" && editalAtual === ed.id && $("editalTexto")) $("editalTexto").value = ed.texto; } catch (e) {}
      /* Q0 — a marca de estudado, o diário e o histórico de renomeações voltam junto com os ramos */
      const rr = rec.edital.ramos;
      if (rr) {
        const dia = typeof edDiario !== "undefined" ? edDiario : [];
        edDesfazerMigracaoRamos(ed.progresso || (ed.progresso = {}), dia, rr.mig);
        if (rr.migAberto && typeof edProgresso !== "undefined" && edProgresso !== ed.progresso) edDesfazerMigracaoRamos(edProgresso, [], rr.migAberto);
        if (ed.ramosHist) ed.ramosHist = ed.ramosHist.slice(0, rr.histAntes || 0);
        if (rr.qs && rr.qs.length && typeof qsDesfazerRamo === "function") qsDesfazerRamo(rr.qs);
        if (rr.jur && rr.jur.length && typeof jurDesfazerRamo === "function") jurDesfazerRamo(rr.jur);
        /* Q4 — renomeação feita no texto: o retrato dos ramos volta ao de antes (a pergunta reaparece) */
        if (rr.base) ed.ramosBase = rr.base;
        /* T5 — o título da seção do resumo volta ao nome antigo (só se o resumo continua como a ação o deixou) */
        if (rr.resumo && typeof matObter === "function") {
          const rm = matObter(rr.resumo.chave);
          if (rm && rm.texto === rr.resumo.depois) matGravar(rr.resumo.chave, rr.resumo.antes, { disciplina: rm.disciplina, topico: rm.topico });
        }
        try { if (rr.mig && rr.mig.diario && rr.mig.diario.length && typeof salvarDiario === "function") salvarDiario(); } catch (e) {}
        try { if (typeof editalAtual !== "undefined" && editalAtual === ed.id && typeof edProgresso !== "undefined") localStorage.setItem("eac_edital_progresso", JSON.stringify(edProgresso)); } catch (e) {}
      }
      try { edSalvarLista(); } catch (e) {}
      try { if (typeof editalAtual !== "undefined" && editalAtual === ed.id && $("editalTexto")) { $("editalTexto").value = ed.texto; edRender(); } } catch (e) {}
      desfeitos++;
    } else pulados++;
  }
  const itensDoRecibo = rec.itens || [];
  itensDoRecibo.forEach((it) => {
    if (gerTexto(it.chave) !== it.depois) { pulados++; return; }
    cqVersaoBancada("antes de desfazer a última ação", [it.chave]);
    cqGravar(it.chave, it.antes, { disciplina: it.disciplina, topico: it.topico });
    desfeitos++;
  });
  try { matReg("cartoes", "gerenciador: última ação desfeita", desfeitos + " tópico(s), " + pulados + " pulado(s)"); } catch (e) {}
  return { desfeitos, pulados };
}

function gerFrenteChave(linha) { return cmNormal(String(linha).split("::")[0]); }

/* ---- pastas criadas aqui ----
 * Um tópico do material só existe quando tem texto ou cartão. Para a pessoa poder criar a pasta ANTES de
 * ter o que pôr nela, as pastas novas ficam numa lista própria (eac_ger_pastas) e aparecem na árvore
 * como vazias; quando o primeiro cartão chega, o tópico nasce no material (o mesmo que "Salvar no
 * material" já faz com disciplina e tópico livres). Nada do edital é tocado. */
function gerPastasCriadas() {
  try {
    const l = JSON.parse(localStorage.getItem(GER_CHAVE_PASTAS) || "[]");
    return Array.isArray(l) ? l.filter((x) => x && x.chave && x.topico) : [];
  } catch (e) { return []; }
}
function gerPastasGravar(l) {
  try { localStorage.setItem(GER_CHAVE_PASTAS, JSON.stringify(l.slice(-300))); } catch (e) {}
}
/* as criadas aqui que NÃO têm cartão agora (as com cartão já aparecem sozinhas) */
function gerPastasVazias(notas) {
  const com = new Set((notas || []).map((n) => n.chave));
  return gerPastasCriadas().filter((p) => !com.has(p.chave));
}

/* De onde vêm disciplina e tópico de um destino: Bancada, tópico do material ou pasta criada aqui. */
function gerPastaInfo(ch) {
  if (cqEhBancada(ch)) return { disciplina: t("cq_bancada_disc"), topico: t("cq_bancada_top") };
  const r = matResumos[ch];
  if (r) return { disciplina: r.disciplina, topico: r.topico };
  const p = gerPastasCriadas().find((x) => x.chave === ch);
  if (p) return { disciplina: p.disciplina, topico: p.topico };
  const v = gerVirtuais.get(ch);
  return v ? { disciplina: v.disciplina, topico: v.topico } : null;
}

/* Nomes: espaços arrumados; "›" trocado (é o separador da chave) e "::" (é nível de baralho no Anki). */
function gerLimparNome(s) {
  return String(s || "").replace(/›/g, "-").replace(/\s*::\s*/g, " - ").replace(/\s+/g, " ").trim();
}

/* Cria a pasta (só o registro): devolve { ok, chave, nome, existe } ou { ok:false, motivo }. */
function gerCriarPasta(disciplina, topico, edital) {
  const d = gerLimparNome(disciplina), tp = gerLimparNome(topico);
  const ed = edital ? (typeof editais !== "undefined" ? editais : []).find((e) => e.nome === edital) : null;
  if (!d || !tp) return { ok: false, motivo: "vazia" };
  if (d.length > 80 || tp.length > 120) return { ok: false, motivo: "longa" };
  const alvo = matChaveNormal(matChave(d, tp));
  const criadas = gerPastasCriadas();
  const jaCriada = criadas.find((x) => matChaveNormal(x.chave) === alvo);
  const viva = matChaveViva(d, tp);
  const noMaterial = !!matResumos[viva];
  const chave = jaCriada ? jaCriada.chave : viva;
  const nome = (ed ? ed.nome + " › " : "") + d + " › " + tp;
  /* tópico que JÁ é do plano deste edital: a pasta já existe (é a virtual) */
  if (ed) {
    let plano = [];
    try { plano = lerEdital(ed.texto || "").disciplinas; } catch (e) { plano = []; }
    const doPlano = [];
    plano.forEach((pd) => pd.topicos.forEach((pt) => { if (matChaveNormal(matChave(pd.nome, pt.nome)) === alvo) doPlano.push([pd.nome, pt.nome]); }));
    if (doPlano.length) return { ok: true, existe: true, chave: matChaveViva(doPlano[0][0], doPlano[0][1]), nome, plano: true };
  }
  /* já visível na árvore: tem cartão, ou já foi criada aqui */
  const comCartao = noMaterial && String(matResumos[viva].cartoes || "").trim();
  if (jaCriada || comCartao) return { ok: true, existe: true, chave, nome };
  criadas.push({ chave, disciplina: noMaterial ? (matResumos[viva].disciplina || d) : d, topico: noMaterial ? (matResumos[viva].topico || tp) : tp, edital: ed ? ed.nome : "", criada: new Date().toISOString() });
  gerPastasGravar(criadas);
  try { matReg("cartoes", "gerenciador: pasta criada", nome); } catch (e) {}
  return { ok: true, existe: false, chave, nome };
}

/* Só remove pasta VAZIA criada aqui (nunca mexe em cartão nem em tópico do material). */
function gerRemoverPastaVazia(chave) {
  const tem = cqLerBiblioteca().some((n) => n.chave === chave);
  if (tem) return false;
  const l = gerPastasCriadas();
  const nova = l.filter((x) => x.chave !== chave);
  if (nova.length === l.length) return false;
  gerPastasGravar(nova);
  try { matReg("cartoes", "gerenciador: pasta vazia removida", chave); } catch (e) {}
  return true;
}

/* Move os cartões para o tópico `destChave`. O bloco (com @ e +) vai como
 * está; pergunta que o destino já tem NÃO é duplicada — o cartão fica onde
 * estava e é contado à parte. Devolve { movidos, repetidos, naoAchou }. */
function gerMoverNucleo(notas, destChave, concurso, dest, antes, r) {
  const guarda = (ch) => { if (!(ch in antes)) { antes[ch] = gerTexto(ch); cqVersaoBancada("antes de mover cartões", [ch]); } };
  guarda(destChave);
  const livre = gerPastasCriadas().some((x) => x.chave === destChave);
  notas.forEach((n) => {
    if (n.chave === destChave) return;
    guarda(n.chave);
    const jaTem = new Set(gerTexto(destChave).split("\n").filter((l) => !/^\s*[@+*]/.test(l)).map(gerFrenteChave).filter(Boolean));
    if (jaTem.has(gerFrenteChave(n.card.raw || n.card.front))) { r.repetidos++; return; }
    const saida = {};
    const novo = mcTextoSemCartao(gerTexto(n.chave), n.card, saida);
    if (novo === null) { r.naoAchou++; return; }
    cqGravar(n.chave, novo, { disciplina: n.disciplina, topico: n.topico });
    const at = gerTexto(destChave).replace(/\s*$/, "");
    /* o edital só entra quando o tópico ainda NÃO tem dono: um tópico pertence a um edital só (é o que o
     * "Salvar no material de estudo" também faz), e gravar de novo trocaria o dono de quem já estava lá */
    const meta = { disciplina: dest.disciplina, topico: dest.topico };
    if (livre) meta.pastaLivre = true;
    if (concurso && !cqEhBancada(destChave) && !(matResumos[destChave] || {}).concurso) meta.concurso = concurso;
    cqGravar(destChave, (at ? at + "\n" : "") + saida.bloco, meta);
    r.movidos++;
  });
}

function gerMover(notas, destChave, concurso, info) {
  const dest = info || gerPastaInfo(destChave);
  const r = { movidos: 0, repetidos: 0, naoAchou: 0 };
  if (!dest) return r;
  const antes = {};
  gerMoverNucleo(notas, destChave, concurso, dest, antes, r);
  gerRegistrar(antes);
  try { matReg("cartoes", "gerenciador: cartões movidos", r.movidos + " para " + (dest.topico || destChave) + ", " + r.repetidos + " repetido(s)"); } catch (e) {}
  return r;
}

/* Vários destinos numa ação só (a classificação pelo edital): UM recibo, então "desfazer" volta tudo. */
function gerMoverGrupos(grupos, concurso) {
  const r = { movidos: 0, repetidos: 0, naoAchou: 0, topicos: 0 };
  const antes = {};
  (grupos || []).forEach((g) => {
    const antesN = r.movidos;
    gerMoverNucleo(g.notas, g.chave, concurso, { disciplina: g.disciplina, topico: g.topico }, antes, r);
    if (r.movidos > antesN) r.topicos++;
  });
  gerRegistrar(antes);
  try { matReg("cartoes", "gerenciador: classificados pelo edital", r.movidos + " cartões em " + r.topicos + " tópicos, " + r.repetidos + " repetido(s)"); } catch (e) {}
  return r;
}

/* O que o mover vai fazer, ANTES de fazer: quantos vão de fato, quantos o destino já tem (esses ficam
 * onde estão) e quantos já estão na pasta de destino. */
function gerPrevisaoMover(notas, destChave) {
  const validos = (notas || []).filter((n) => n.chave !== destChave);
  const jaTem = new Set(gerTexto(destChave).split("\n").filter((l) => !/^\s*[@+*]/.test(l)).map(gerFrenteChave).filter(Boolean));
  const repetidos = validos.filter((n) => jaTem.has(gerFrenteChave(n.card.raw || n.card.front))).length;
  return { validos, repetidos, vao: validos.length - repetidos, jaNoDestino: (notas || []).length - validos.length };
}

/* Apaga (para a lixeira, que restaura no mesmo lugar). */
function gerApagar(notas) {
  const antes = {};
  let apagados = 0, naoAchou = 0;
  notas.forEach((n) => {
    if (!(n.chave in antes)) { antes[n.chave] = gerTexto(n.chave); cqVersaoBancada("antes de apagar cartões", [n.chave]); }
    const saida = {};
    const novo = mcTextoSemCartao(gerTexto(n.chave), n.card, saida);
    if (novo === null) { naoAchou++; return; }
    cqGravar(n.chave, novo, { disciplina: n.disciplina, topico: n.topico });
    apagados++;
    try {
      lixJogar({ tipo: "cartao", via: cqViaLixeira(n.chave), rotulo: String(n.card.front || "").slice(0, 90),
        onde: [n.disciplina, n.topico].filter(Boolean).join(" · "),
        dados: { chave: n.chave, disciplina: n.disciplina, topico: n.topico, bloco: saida.bloco, linha: saida.linha, sep: saida.sep } });
    } catch (e) {}
  });
  gerRegistrar(antes);
  try { matReg("cartoes", "gerenciador: cartões apagados", apagados + " para a lixeira"); } catch (e) {}
  return { apagados, naoAchou };
}

/* Troca o texto do cartão (com @ e +). Recusa texto que não vira cartão. */
function gerEditar(nota, texto) {
  let cs = [];
  try { cs = parseText(String(texto || ""), []).cards; } catch (e) {}
  if (!cs.length) return { ok: false, motivo: "sem_cartao" };
  const antes = { [nota.chave]: gerTexto(nota.chave) };
  const novo = ceSubstituir(antes[nota.chave], nota.card, texto);
  if (novo === null) return { ok: false, motivo: "nao_achou" };
  cqVersaoBancada("antes de editar um cartão", [nota.chave]);
  cqGravar(nota.chave, novo, { disciplina: nota.disciplina, topico: nota.topico });
  gerRegistrar(antes);
  try { matReg("cartoes", "gerenciador: cartão editado", String(nota.card.front || "").slice(0, 60)); } catch (e) {}
  return { ok: true, cartoes: cs.length };
}

/* ---- a tela ---- */
let gerNotas = [], gerVis = [], gerPasta = null, gerSel = new Set(), gerFoco = -1,
  gerMostrando = GER_LIM.visiveis, gerFechados = new Set(), gerEditando = false;
/* a visão da árvore: "edital" (Edital › Disciplina › Tópico) ou "disciplina" (a de antes) */
let gerAgrupar = "disciplina", gerAbertos = new Set(), gerVirtuais = new Map(), gerDestinoConcurso;
/* MODO EXPORTAÇÃO ("Montar pacote" dentro da Biblioteca) — reaproveita a MESMA árvore/lista do modo
 * "gerenciar", mas marcar aqui não move nem apaga nada de verdade: só escolhe o que entra no pacote.
 * gerSelExport é por CHAVE de tópico (ao contrário de gerSel, que é por posição na lista filtrada —
 * teria que ser refeito toda vez que a pessoa trocasse de pasta). Esvazia ao trocar de modo/reabrir. */
let gerModo = "gerenciar", gerSelExport = new Set();
/* arrastar um tópico em modo exportação (B2): reorganiza só o pacote, nunca a Biblioteca —
 * mesma Map chave→{disciplina,topico,edital} e mesmo "compara destino, não chave" de pacote.js
 * (pacMoverPara/F2). Esvazia ao trocar de modo/reabrir, junto com gerSelExport. */
let gerMoverParaExport = new Map();
/* os nomes que a pessoa deu às pastas NESTA exportação (ver pacAplicarRenomear em pacote.js) e a pasta cujo nome está
 * sendo editado agora (chave = caminho original; "" = a raiz). Nada disto grava na Biblioteca. */
let gerRenomearExport = new Map(), gerEditandoNome = null, gerFocoNomeArv = null;
/* o cartão ARRASTADO da lista para outra pasta, só nesta exportação: chave = pacChaveCartao(n) → { disciplina, topico, edital }.
 * Separa só ESSE cartão dos irmãos do tópico (tem prioridade sobre o arrasto do tópico). Nunca grava na Biblioteca. */
let gerCartaoMoverParaExport = new Map();
/* R5: marcadores de cor TEMPORÁRIOS nos cartões da lista, só para lembrar o que já foi mexido: chave = pacChaveCartao(n) → id de
 * GR_CORES (am/vd/rs/az). Puramente visual — não entra no arquivo, não interage com mover/renomear, nunca grava na Biblioteca. */
let gerCorExport = new Map();
const GER_CHAVE_GRANDE = "eac_ger_grande";

function gerEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

/* marcar/desmarcar UM tópico para o pacote (modo exportação) */
function gerMarcarExport(chave, ligar) { ligar ? gerSelExport.add(chave) : gerSelExport.delete(chave); }

/* troca entre "gerenciar" (move/apaga/edita de verdade) e "exportar" (só marca pastas pro pacote) —
 * cada modo esquece a marcação do outro, pra nunca vazar um "mover" de verdade a partir de uma
 * marcação feita pensando em exportar, nem vice-versa. */
function gerAlternarModo(modo) {
  if ((modo !== "gerenciar" && modo !== "exportar") || modo === gerModo) return;
  gerModo = modo;
  gerSel = new Set();
  gerSelExport = new Set();
  gerMoverParaExport = new Map(); gerCartaoMoverParaExport = new Map(); gerCorExport = new Map();
  gerRenomearExport = new Map(); gerEditandoNome = null;
  try {
    $("btnGerModoGerenciar").setAttribute("aria-selected", String(modo === "gerenciar"));
    $("btnGerModoExportar").setAttribute("aria-selected", String(modo === "exportar"));
  } catch (e) {}
  gerPintar();
  /* no telefone o painel de exportar mora na aba da "Prévia" (rotulada "Pacote" em modo exportar): ao trocar de modo
   * a pessoa começa pelas pastas; quem já chega com pastas marcadas vai direto ao painel (gerVistaExportar). */
  if (gerEhCelular()) gerVista("pastas");
}

/* ---- arrastar um TÓPICO em modo exportação (B2): reorganiza só o pacote (gerMoverParaExport),
 * nunca a Biblioteca — porta o mesmo padrão de pacote.js (F2): compara DESTINO (disciplina/
 * tópico/edital), não chave, nos alvos (soltar num tópico já igual ao que se está arrastando é
 * inválido/no-op); a pílula que acompanha o ponteiro e o destaque verde/vermelho são os MESMOS
 * do arrastar real (.ger-ghost/.ger-alvo/.ger-alvo-no, CSS global). Arrasta-se uma pasta inteira (da árvore)
 * ou UM cartão (da lista). ---- */
let gerArrastoExport = null, gerGhostExport = null;

/* onde um tópico VAI nesta exportação: o arrasto, se houve algum, senão o lugar natural dele. */
function gerDestinoExport(chave, edital) {
  const mov = gerMoverParaExport.get(chave);
  if (mov) return mov;
  const info = gerPastaInfo(chave);
  return { disciplina: (info && info.disciplina) || "", topico: (info && info.topico) || "", edital: edital || "" };
}

/* o caminho (sem raiz — o "Montar pacote" dentro da Biblioteca ainda não tem um nome de baralho
 * raiz próprio, isso é da B3) de um tópico já considerando um eventual arrasto desta exportação. */
function gerCaminhoExport(chave, edital) {
  const d = gerDestinoExport(chave, edital);
  return [d.edital, d.disciplina, d.topico].filter(Boolean).join(" › ");
}

function gerIniciarArrastoExport(ev, chave, edital) {
  if (!chave) { if (ev && ev.preventDefault) ev.preventDefault(); return; }
  const efetivo = gerDestinoExport(chave, edital);
  gerArrastoExport = { tipo: "topico", chave, disciplina: efetivo.disciplina, topico: efetivo.topico, edital: efetivo.edital || "" };
  gerComecarGhostExport(t("ger_arrastando_pasta"), ev.dataTransfer);
}

/* a pílula que acompanha o ponteiro (mesma do arrastar real) */
function gerComecarGhostExport(texto, dt) {
  try {
    dt.effectAllowed = "move";
    dt.setData("text/plain", texto);
    const g = document.createElement("div");
    g.className = "ger-ghost"; g.textContent = texto;
    document.body.append(g);
    gerGhostExport = g;
    if (dt.setDragImage) dt.setDragImage(g, 14, 14);
  } catch (e) {}
}

/* o Map do tipo de arrasto em andamento: a pasta inteira (gerMoverParaExport) ou UM cartão (gerCartaoMoverParaExport) */
function gerMoverParaDoTipo(tipo) { return tipo === "cartao" ? gerCartaoMoverParaExport : gerMoverParaExport; }

/* arrastar UM cartão da lista: separa só ele dos irmãos. O destino de partida é o do próprio cartão (se já foi arrastado),
 * senão o ATUAL da pasta dele (já considerando um arrasto da pasta inteira) — e não o original. */
function gerIniciarArrastoCartaoExport(ev, n) {
  if (!n) { if (ev && ev.preventDefault) ev.preventDefault(); return; }
  const ed = gerEditalDoContexto() || (gerAgrupar === "edital" ? gerEditalDeChave(n.chave) : "");
  const chaveCartao = pacChaveCartao(n);
  const efetivo = gerCartaoMoverParaExport.get(chaveCartao) || gerDestinoExport(n.chave, ed);
  gerArrastoExport = { tipo: "cartao", chave: chaveCartao, disciplina: efetivo.disciplina, topico: efetivo.topico, edital: efetivo.edital || "" };
  gerComecarGhostExport(t("ger_arrastando_cartao"), ev.dataTransfer);
}

function gerFimArrastoExport() {
  gerArrastoExport = null;
  try { if (gerGhostExport && gerGhostExport.parentNode) gerGhostExport.parentNode.removeChild(gerGhostExport); } catch (e) {}
  gerGhostExport = null;
}

function gerMarcarAlvoExport(ev, el, ok) {
  if (ok && ev && ev.preventDefault) ev.preventDefault();
  try { if (ev && ev.dataTransfer) ev.dataTransfer.dropEffect = ok ? "move" : "none"; } catch (e) {}
  if (el && el.classList) { el.classList.toggle("ger-alvo", ok); el.classList.toggle("ger-alvo-no", !ok); }
}

function gerSobreTopExport(ev, discAlvo, topicoAlvo, editalAlvo, el) {
  if (!gerArrastoExport) return;
  const mesmo = gerArrastoExport.disciplina === discAlvo && gerArrastoExport.topico === topicoAlvo && gerArrastoExport.edital === (editalAlvo || "");
  gerMarcarAlvoExport(ev, el, !mesmo);
}

/* soltar num TÓPICO: o de origem passa a ir para o MESMO baralho do de destino (mescla) */
function gerSoltarTopExport(ev, discAlvo, topicoAlvo, editalAlvo) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const origem = gerArrastoExport;
  gerFimArrastoExport();
  if (!origem || (origem.disciplina === discAlvo && origem.topico === topicoAlvo && origem.edital === (editalAlvo || ""))) return;
  gerMoverParaDoTipo(origem.tipo).set(origem.chave, { disciplina: discAlvo, topico: topicoAlvo, edital: editalAlvo || "" });
  gerPintarArvore(); gerPintarLista(); gerPintarPrevia();
}

function gerSobreDiscExport(ev, discAlvo, editalAlvo, el) {
  if (!gerArrastoExport) return;
  gerMarcarAlvoExport(ev, el, !(gerArrastoExport.disciplina === discAlvo && gerArrastoExport.edital === (editalAlvo || "")));
}

/* soltar numa DISCIPLINA: muda só a disciplina (o tópico mantém o próprio nome) */
function gerSoltarDiscExport(ev, discAlvo, editalAlvo) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const origem = gerArrastoExport;
  gerFimArrastoExport();
  if (!origem || (origem.disciplina === discAlvo && origem.edital === (editalAlvo || ""))) return;
  gerMoverParaDoTipo(origem.tipo).set(origem.chave, { disciplina: discAlvo, topico: origem.topico, edital: editalAlvo || "" });
  gerPintarArvore(); gerPintarLista(); gerPintarPrevia();
}

function gerSobreRaizExport(ev, editalAlvo, el) {
  if (!gerArrastoExport) return;
  gerMarcarAlvoExport(ev, el, gerArrastoExport.edital !== (editalAlvo || ""));
}

/* soltar na RAIZ (edital, "sem edital" ou bancada): muda só o dono (edital) */
function gerSoltarRaizExport(ev, editalAlvo) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const origem = gerArrastoExport;
  gerFimArrastoExport();
  if (!origem || origem.edital === (editalAlvo || "")) return;
  gerMoverParaDoTipo(origem.tipo).set(origem.chave, { disciplina: origem.disciplina, topico: origem.topico, edital: editalAlvo || "" });
  gerPintarArvore(); gerPintarLista(); gerPintarPrevia();
}

/* ---- R4: "Mover os marcados para…" — o mesmo destino do arrastar, aplicado de uma vez a TODAS as pastas marcadas
 * para o pacote. Existe porque arrastar uma a uma não escala e em tela de toque não dá para arrastar. Só vale para
 * este arquivo (grava em gerMoverParaExport); a Biblioteca não muda. ---- */
let gerDestinosCache = [];

/* os destinos possíveis: edital (raiz), disciplina e tópico, com o caminho completo no nome; a Bancada nunca é destino */
function gerExpDestinosLista() {
  const out = [];
  if (gerExpTemEditais()) {
    gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => {
      if (r.tipo === "bancada") return;
      const editalR = r.tipo === "edital" ? (r.concurso || "") : "";
      out.push({ tipo: "raiz", edital: editalR, nome: r.nome });
      r.filhos.forEach((d) => {
        if (d.tipo !== "disc") return;
        out.push({ tipo: "disc", disciplina: d.nome, edital: editalR, nome: r.nome + " › " + d.nome });
        d.filhos.forEach((tp) => out.push({ tipo: "top", chave: tp.chave, disciplina: d.nome, topico: tp.topico, edital: editalR, nome: r.nome + " › " + d.nome + " › " + tp.topico }));
      });
    });
    return out;
  }
  gerArvore(gerNotas).forEach((d) => {
    const tops = d.topicos.filter((tp) => tp.chave !== CQ_BANCADA);
    if (!tops.length) return;
    out.push({ tipo: "disc", disciplina: d.disciplina, edital: "", nome: d.disciplina });
    tops.forEach((tp) => out.push({ tipo: "top", chave: tp.chave, disciplina: d.disciplina, topico: tp.topico, edital: "", nome: d.disciplina + " › " + tp.topico }));
  });
  return out;
}

function gerPintarDestinosMoverExport() {
  const sel = $("gerExpMoverSel");
  if (!sel) return;
  const antes = gerDestinosCache[sel.selectedIndex] ? gerDestinosCache[sel.selectedIndex].nome : null;
  gerDestinosCache = gerExpDestinosLista();
  sel.innerHTML = "";
  gerDestinosCache.forEach((d) => {
    const o = document.createElement("option");
    o.textContent = d.nome;
    sel.append(o);
  });
  const i = antes === null ? -1 : gerDestinosCache.findIndex((d) => d.nome === antes);
  if (i >= 0) sel.selectedIndex = i;
  const marcados = [...gerSelExport].filter((c) => c !== CQ_BANCADA).length;
  const vazio = !marcados || !gerDestinosCache.length;
  sel.disabled = vazio;
  $("btnGerExpMover").disabled = vazio;
}

/* aplica UM destino a TODAS as pastas marcadas; devolve quantas mudaram de lugar (a que já é o destino, ou já está lá, não conta) */
function gerMoverMarcadosParaExport(dest) {
  if (!dest) return 0;
  let n = 0;
  gerSelExport.forEach((chave) => {
    if (chave === CQ_BANCADA) return;
    const atual = gerDestinoExport(chave, gerEditalDeChave(chave));
    const base = dest.tipo === "top" ? { disciplina: dest.disciplina, topico: dest.topico, edital: dest.edital || "" }
      : dest.tipo === "disc" ? { disciplina: dest.disciplina, topico: atual.topico, edital: dest.edital || "" }
      : { disciplina: atual.disciplina, topico: atual.topico, edital: dest.edital || "" };
    if (base.disciplina === atual.disciplina && base.topico === atual.topico && base.edital === (atual.edital || "")) return;
    gerMoverParaExport.set(chave, base);
    n++;
  });
  if (n) { gerPintarArvore(); gerPintarLista(); gerPintarPrevia(); }
  return n;
}

/* ---- B3: painel de opções de exportação + exportar de verdade, dentro do mesmo diálogo.
 * O MOTOR é o de docs/pacote.js (pacMontar/pacCartoes/pacNomeArquivo) — aqui só se monta `opc`
 * a partir do estado do gerenciador (gerNotas/gerSelExport/gerMoverParaExport) e se chama as
 * mesmas funções que pacExportar já usa (buildApkg/exportTxtString/entregar). ---- */

/* o edital "dono" de uma pasta (real ou virtual) — usado para "pasta do edital" quando a
 * marcação (gerSelExport) não guarda, por chave, sob qual raiz da árvore ela foi marcada
 * (diferente de pacEditalDe, que guarda isso por não ter outra fonte).
 * LIMITAÇÃO CONHECIDA: a chave do tópico não leva o edital (disciplina›tópico). Se dois editais têm um tópico de mesmo nome,
 * é UM registro só, e ele sai sempre sob o edital DONO (o que o gravou primeiro) — mesmo que a pessoa o tenha marcado sob
 * a raiz do outro. Para mandá-lo para o outro edital neste arquivo, arraste-o (ou use "Mover os marcados para…"). */
function gerEditalDeChave(ch) {
  const r = matResumos[ch];
  if (r && r.concurso) return r.concurso;
  const v = gerVirtuais.get(ch);
  return (v && v.concurso) || "";
}

function gerExpTemEditais() { return typeof editais !== "undefined" && Array.isArray(editais) && editais.length > 0; }

function gerExpSemRaizAtivo() { return !!($("gerExpSemRaiz") && $("gerExpSemRaiz").checked); }

/* "sem nome vira EasyAnkiCards" — igual a pacRaizAtual, a prévia tem de mostrar exatamente o
 * que vai para o arquivo. */
function gerExpRaizAtual() { return String(($("gerExpNome") || {}).value || "").trim() || "EasyAnkiCards"; }

/* Os tópicos do PLANO dos editais que ainda não têm cartão (Map chave → { edital, disciplina, topico }): com "incluir baralhos
 * vazios" saem como baralhos vazios — a estrutura do edital pronta para encher no Anki. */
function gerExpInfoVazios() {
  const info = new Map();
  if (!gerExpTemEditais()) return info;
  gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => {
    r.filhos.forEach((d) => (d.tipo === "disc" ? d.filhos : [d]).forEach((tp) => {
      if (tp.tipo === "top" && tp.vazia && !info.has(tp.chave)) {
        info.set(tp.chave, { edital: r.tipo === "edital" ? r.concurso : "", disciplina: d.tipo === "disc" ? d.nome : "", topico: tp.topico });
      }
    }));
  });
  return info;
}

function gerExpOpcoes() {
  const editalDe = new Map();
  gerSelExport.forEach((ch) => editalDe.set(ch, gerEditalDeChave(ch)));
  return {
    semRepetidos: $("gerExpSemRep").checked, semFracos: $("gerExpSemFracos").checked,
    comEdital: $("gerExpComEdital").checked, comRamos: $("gerExpRamos").checked,
    vazios: $("gerExpVazios").checked && gerExpTemEditais(), info: $("gerExpVazios").checked ? gerExpInfoVazios() : new Map(),
    editalDe, moverPara: gerMoverParaExport, cartaoMoverPara: gerCartaoMoverParaExport, renomear: gerRenomearExport,
  };
}

/* o alvo (ver ALVO_EXPORT_PADRAO em app.js) para desenhar a prévia de estilo e o aviso do
 * título impresso no topo DENTRO deste painel, em vez de em #dlgExport. */
const GER_EXP_ALVO_ESTILO = { estilo: "gerExpEstilo", box: "gerExpStylePreview", hint: "gerExpStyleHintTxt",
  aviso: "gerExpAvisoTopo", avTit: "gerExpAvisoTopoTitulo", avTxt: "gerExpAvisoTopoTexto",
  avDemoLbl: "gerExpAvisoTopoDemoLbl", avDemo: "gerExpAvisoTopoDemo", avTags: "gerExpAvisoTopoTags" };

function gerPintarExport() {
  const cx = $("gerExpCx");
  if (!cx) return;
  $("gerExpOpcEdital").hidden = !gerExpTemEditais();
  previewEstilo(GER_EXP_ALVO_ESTILO);
  const p = pacMontar(gerNotas, gerSelExport, gerExpOpcoes());
  $("gerExpResumo").textContent = p.itens.length || p.vazios.length
    ? t("pac_previa", { n: p.itens.length, k: p.decks.size, r: p.ignRep, f: p.ignFracos }) + (p.vazios.length ? " " + t("pac_previa_vazios", { v: p.vazios.length }) : "")
    : t("pac_previa_vazia");
  const decksCx = $("gerExpDecks");
  decksCx.innerHTML = "";
  const raiz = gerExpSemRaizAtivo() ? "" : gerExpRaizAtual();
  /* d vazio = cartoes que caem direto na raiz (a Bancada) */
  [...p.decks.entries()].slice(0, 12).forEach(([d, n]) => decksCx.append(gerEl("div", "cq-onde", ([raiz, d.replace(/::/g, " › ")].filter(Boolean).join(" › ") || "—") + " — " + n)));
  if (p.decks.size > 12) decksCx.append(gerEl("div", "cq-onde", t("pac_mais_decks", { n: p.decks.size - 12 })));
  $("btnGerExpApkg").disabled = !(p.itens.length || p.vazios.length);
  $("btnGerExpTxt").disabled = !p.itens.length;
  gerPintarDestinosMoverExport();
  gerPintarArvoreAnki(p);
  return p;
}

/* Aviso de cartão suspeito (os `.issues` que o parser põe no cartão: lacuna aberta, resposta curta
 * demais etc.) ANTES de gerar o arquivo — só dos cartões que de fato entram (p.itens, já sem os
 * repetidos/fracos deixados de fora). Mesmo espírito de validar() (app.js), que é presa ao texto
 * do editor e por isso não serve aqui. `confirmar`: só para teste (o padrão é uiConfirm). */
async function gerExpConfirmarSuspeitos(itens, confirmar) {
  const ruins = (itens || []).filter((n) => n.card.issues && n.card.issues.length);
  if (!ruins.length) return true;
  const linhas = [];
  ruins.forEach((n) => n.card.issues.forEach((i) => linhas.push("• " + [n.disciplina, n.topico].filter(Boolean).join(" › ") + ", " + t("card_line") + " " + n.card.line + ": " + i)));
  const resumo = linhas.slice(0, 6).join("\n") + (linhas.length > 6 ? "\n" + t("ger_exp_suspeitos_mais", { n: linhas.length - 6 }) : "");
  return (confirmar || uiConfirm)(t("ger_exp_suspeitos", { n: ruins.length, resumo }));
}

/* ---- H2: "Como vai ficar no Anki" — a hierarquia dos baralhos, com os nomes editáveis (só neste arquivo) ---- */

/* dá (ou tira) o nome novo de uma pasta; igual ao original, vazio ou só "::" = volta ao nome de antes */
function gerRenomearNo(chave, texto) {
  const original = String(chave).split("::").pop();
  const partes = pacLimparNomeRenomeado(texto);
  const novo = partes.join("::");
  if (!partes.length || novo === original) gerRenomearExport.delete(chave);
  else gerRenomearExport.set(chave, novo);
}

function gerEditarNomeArv(chave) { gerEditandoNome = chave; gerPintarExport(); }

function gerConfirmarNomeArv(chave, texto) {
  if (gerEditandoNome !== chave) return;
  gerEditandoNome = null;
  if (chave === "") {
    /* a raiz: é o mesmo campo "Nome do baralho raiz" (e fica lembrado, como sempre) */
    const v = String(texto || "").trim();
    if (v) { $("gerExpNome").value = v; try { localStorage.setItem("eac_deck", v); } catch (e) {} }
  } else gerRenomearNo(chave, texto);
  gerPintarExport();
}

function gerCancelarNomeArv() { gerEditandoNome = null; gerPintarExport(); }

function gerLinhaArv(cx, no, prof, ehRaiz) {
  const lin = gerEl("div", "ger-arv-linha");
  lin.style.paddingLeft = (prof * 14) + "px";
  lin.append(gerEl("span", "ger-arv-ico", ehRaiz ? "🗂️" : "📁"));
  const fixa = ehRaiz && gerExpSemRaizAtivo();
  if (fixa) {
    lin.append(gerEl("span", "ger-arv-fixo", t("ger_exp_arv_sem_raiz")));
  } else if (gerEditandoNome === no.chave) {
    const inp = gerEl("input", "ger-arv-edit");
    inp.type = "text";
    inp.value = ehRaiz ? gerExpRaizAtual() : no.novo;
    inp.setAttribute("aria-label", t(ehRaiz ? "ger_tip_exp_arv_raiz" : "ger_tip_exp_arv_nome"));
    inp.onkeydown = (ev) => {
      if (!ev) return;
      if (ev.key === "Enter") { if (ev.preventDefault) ev.preventDefault(); gerConfirmarNomeArv(no.chave, inp.value); }
      else if (ev.key === "Escape") { if (ev.preventDefault) ev.preventDefault(); gerCancelarNomeArv(); }
    };
    inp.onblur = () => gerConfirmarNomeArv(no.chave, inp.value);
    lin.append(inp);
    gerFocoNomeArv = inp;
  } else {
    const b = gerEl("button", "ger-arv-nome", ehRaiz ? gerExpRaizAtual() : no.novo.replace(/::/g, " › "));
    b.type = "button";
    b.title = t(ehRaiz ? "ger_tip_exp_arv_raiz" : "ger_tip_exp_arv_nome");
    b.onclick = () => gerEditarNomeArv(no.chave);
    lin.append(b);
  }
  lin.append(gerEl("span", "ger-arv-cont", "(" + no.total + ")"));
  if (!ehRaiz) {
    if (no.renomeado) {
      lin.append(gerEl("span", "ger-arv-era", t("ger_exp_arv_era", { n: no.nome })));
      const des = gerEl("button", "pac-desfazer-mov", t("pac_desfazer_move"));
      des.type = "button";
      des.title = t("ger_tip_exp_arv_desfazer_um");
      des.onclick = (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); gerRenomearExport.delete(no.chave); gerPintarExport(); };
      lin.append(des);
    }
    if (no.niveis > 1) lin.append(gerEl("span", "ger-arv-tag", t("ger_exp_arv_niveis", { n: no.niveis })));
    if (no.mescla) lin.append(gerEl("span", "ger-arv-tag ger-arv-aviso", t("ger_exp_arv_mescla")));
  }
  cx.append(lin);
  no.filhos.forEach((f) => gerLinhaArv(cx, f, prof + 1, false));
}

function gerPintarArvoreAnki(p) {
  const cx = $("gerExpArvoreAnki");
  if (!cx) return;
  cx.innerHTML = "";
  $("btnGerExpDesfazerNomes").hidden = gerRenomearExport.size === 0;
  gerFocoNomeArv = null;
  if (!p.itens.length && !p.vazios.length) return;
  gerLinhaArv(cx, pacArvoreDecks(p.origens, gerRenomearExport), 0, true);
  if (gerFocoNomeArv) { try { gerFocoNomeArv.focus(); if (gerFocoNomeArv.select) gerFocoNomeArv.select(); } catch (e) {} }
}

/* deps: só para teste (o padrão usa o buildApkg e a entrega do app) — mesmo padrão de pacExportar. */
async function gerAcaoExportar(formato, deps) {
  const d = deps || {};
  const construir = d.construir || buildApkg;
  const entrega = d.entregar || entregar;
  const p = pacMontar(gerNotas, gerSelExport, gerExpOpcoes());
  /* só baralhos vazios (estrutura do edital pronta) é um .apkg válido; o .txt não leva baralho sem cartão */
  if (!p.itens.length && !(formato !== "txt" && p.vazios.length)) return { ok: false };
  if (!(await gerExpConfirmarSuspeitos(p.itens, d.confirmar))) {
    $("gerExpMsg").textContent = t("ger_exp_cancelado");
    return { ok: false, cancelado: true };
  }
  const raizNome = gerExpRaizAtual();
  const raizDeck = gerExpSemRaizAtivo() ? "" : raizNome;
  const cards = pacCartoes(p.itens, $("gerExpComEdital").checked, $("gerExpRamos").checked, gerMoverParaExport, gerCartaoMoverParaExport, gerRenomearExport);
  try {
    if (formato === "txt") {
      const txt = exportTxtString({ cards }, raizDeck);
      await entrega(new TextEncoder().encode(txt), pacNomeArquivo(raizNome) + ".txt", "text/plain");
    } else {
      const bytes = await construir(cards, raizDeck, $("gerExpEstilo").value, tituloCartao(), $("selAlinha").value, p.vazios);
      await entrega(bytes, pacNomeArquivo(raizNome) + ".apkg", "application/octet-stream");
    }
    $("gerExpMsg").textContent = t("pac_feito", { f: pacNomeArquivo(raizNome) + "." + (formato === "txt" ? "txt" : "apkg"), n: p.itens.length, k: p.decks.size });
    try { reg("EXPORTAR", pacNomeArquivo(raizNome) + "." + formato, p.itens.length + " cartões em " + p.decks.size + " baralhos (biblioteca, modo exportar)"); } catch (e) {}
    return { ok: true, n: p.itens.length, k: p.decks.size };
  } catch (e) {
    $("gerExpMsg").textContent = t("pac_erro", { e: String(e && e.message || e) });
    return { ok: false, erro: e };
  }
}

function gerCalcular() {
  gerNotas = cqLerBiblioteca();
  gerRefiltrar();
}

/* A marcação e o foco são por POSIÇÃO na lista de agora: qualquer mudança da lista (pasta, busca,
 * filtro, depois de uma ação) zera a marcação — senão as marcas apontariam para OUTROS cartões.
 * O foco vai para o primeiro cartão, para a prévia nunca ficar em branco. */
function gerRefiltrar() {
  gerVis = gerFiltrar(gerNotas, { pasta: gerPasta, busca: $("gerBusca").value, filtro: $("gerFiltro").value });
  gerMostrando = GER_LIM.visiveis;
  gerSel = new Set(); gerEditando = false;
  gerFoco = gerVis.length ? 0 : -1;
}

/* ---- visão por EDITAL: Edital › Disciplina › Tópico ----
 * Fonte das pastas: o plano de cada edital (lerEdital — inclui os tópicos SEM cartão, como pastas vazias
 * que só viram tópico do material quando chega o primeiro cartão) + o que já está no material, agrupado
 * pelo `concurso` gravado no tópico (o mesmo campo que "Salvar no material de estudo" preenche). A chave
 * do tópico é a mesma nos dois caminhos (matChaveViva): mover aqui == salvar por lá. */
function gerNomesDoEdital(ed) {
  const s = new Set();
  if (ed && ed.nome) s.add(cqNormal(ed.nome));
  try { const c = lerEdital((ed && ed.texto) || "").cfg.concurso; if (c) s.add(cqNormal(c)); } catch (e) {}
  return s;
}

/* Situação da prova de um edital, para ordenar: quem tem prova marcada vem primeiro (a mais próxima na frente, mesmo que
 * ainda longe), depois os sem data, e por último os já ENCERRADOS (o que acabou há menos tempo vem antes). */
function gerSituacaoEdital(ed) {
  try { if (typeof edSituacao === "function") return edSituacao(ed); } catch (e) {}
  return { grupo: "sem_data", dias: null };
}
function gerChaveProva(sit) {
  if (sit && sit.dias !== null && sit.dias !== undefined) return [0, sit.dias];
  if (sit && sit.grupo === "encerrado") return [2, sit.desde || 0];
  return [1, 0];
}
/* Ordena {raizes} (editais) e, nas ordens "nome" e "cartoes", também disciplinas e tópicos de dentro. */
/* (19.241.0) as disciplinas de um edital (ou da lista por disciplina), na ordem escolhida; as sem peso vão para o fim */
function gerOrdenarDiscs(discs, ord) {
  const o = GER_ORDENS_DISC.indexOf(ord) >= 0 ? ord : gerOrdemDisc;
  const nome = (x) => String(x.nome || x.disciplina || "");
  const nomeCmp = (a, b) => nome(a).localeCompare(nome(b), "pt");
  const ordem = (x) => (x.ordem == null ? 1e6 : x.ordem);
  const peso = (x) => (x.peso == null ? -1 : x.peso);
  if (o === "nome") discs.sort(nomeCmp);
  else if (o === "cartoes") discs.sort((a, b) => (b.total - a.total) || nomeCmp(a, b));
  else if (o === "edital") discs.sort((a, b) => (ordem(a) - ordem(b)) || nomeCmp(a, b));
  else discs.sort((a, b) => (peso(b) - peso(a)) || (ordem(a) - ordem(b)) || nomeCmp(a, b));
  return discs;
}
function gerOrdemDiscPadrao() {
  let v = "";
  try { v = localStorage.getItem(GER_CHAVE_ORDEM_DISC) || ""; } catch (e) {}
  return GER_ORDENS_DISC.indexOf(v) >= 0 ? v : "peso";
}
function gerTrocarOrdemDisc(v) {
  gerOrdemDisc = GER_ORDENS_DISC.indexOf(v) >= 0 ? v : "peso";
  try { localStorage.setItem(GER_CHAVE_ORDEM_DISC, gerOrdemDisc); } catch (e) {}
  if ($("gerOrdenarDisc")) $("gerOrdenarDisc").value = gerOrdemDisc;
  gerPintarArvore(); gerPintarDestinos();
}
/* o peso de cada disciplina pelo nome, para a lista "por disciplina" (sem edital na árvore): a MAIOR fatia entre os
 * editais em andamento em que ela aparece */
function gerPesosPorDisciplina() {
  const out = {};
  const lista = (typeof editais !== "undefined" && Array.isArray(editais)) ? editais : [];
  lista.forEach((ed) => {
    try {
      if (typeof edSituacao === "function" && edSituacao(ed).grupo === "encerrado") return;
      const lido = lerEdital(ed.texto || "");
      const pl = typeof montarPlano === "function" ? montarPlano(lido, {}) : null;
      const f = (pl && pl.fatiaFina) || {};
      Object.keys(f).forEach((nome) => { const k = cqNormal(nome); if (out[k] == null || f[nome] > out[k]) out[k] = Number(f[nome]); });
    } catch (e) {}
  });
  return out;
}
function gerOrdenarEditais(doEdital, ord) {
  const nomeCmp = (a, b) => String(a.nome || a.topico || "").localeCompare(String(b.nome || b.topico || ""), "pt");
  if (ord === "nome") doEdital.sort(nomeCmp);
  else if (ord === "cartoes") doEdital.sort((a, b) => (b.total - a.total) || nomeCmp(a, b));
  else if (ord === "cadastro") doEdital.sort((a, b) => a.cad - b.cad);
  else doEdital.sort((a, b) => {
    const ka = gerChaveProva(a.sit), kb = gerChaveProva(b.sit);
    return (ka[0] - kb[0]) || (ka[1] - kb[1]) || (a.cad - b.cad);
  });
  if (ord === "nome" || ord === "cartoes") {
    const cmp = ord === "nome" ? nomeCmp : (a, b) => (b.total - a.total) || nomeCmp(a, b);
    /* (19.241.0) as DISCIPLINAS têm a ordem delas (gerOrdenarDiscs); aqui, só os tópicos */
    doEdital.forEach((r) => { r.filhos.forEach((d) => d.filhos.sort(cmp)); });
  }
}

function gerModeloEditais(notas, vazias) {
  const virtuais = new Map();
  const cont = new Map();
  (notas || []).forEach((n) => cont.set(n.chave, (cont.get(n.chave) || 0) + 1));
  /* quantos cartões de cada RAMO (etiqueta ram_<id>) em cada tópico */
  const contRamo = new Map();
  (notas || []).forEach((n) => {
    const id = ramIdDoCartao(n.card);
    if (!id) return;
    if (!contRamo.has(n.chave)) contRamo.set(n.chave, new Map());
    const mm = contRamo.get(n.chave); mm.set(id, (mm.get(id) || 0) + 1);
  });
  const lista = (typeof editais !== "undefined" && Array.isArray(editais)) ? editais : [];
  const eds = lista.map((ed) => ({ ed, nomes: gerNomesDoEdital(ed), id: "ed:" + ed.id }));
  const raizes = new Map(), doEdital = [], semEdital = [];
  const raiz = (id, nome, tipo, concurso) => {
    if (!raizes.has(id)) {
      const r = { tipo, id, nome, concurso, total: 0, chaves: new Set(), filhos: [], _discs: new Map() };
      raizes.set(id, r);
      (tipo === "edital" ? doEdital : semEdital).push(r);
    }
    return raizes.get(id);
  };
  const noDisc = (root, disciplina) => {
    const nome = disciplina || "—", k = cqNormal(nome);
    let d = root._discs.get(k);
    if (!d) {
      d = { tipo: "disc", id: root.id + "|" + k, nome, disciplina: nome, total: 0, chaves: new Set(), filhos: [], _tops: new Map() };
      root._discs.set(k, d); root.filhos.push(d);
    }
    return d;
  };
  const noTop = (root, disc, chave, nomeTopico, extra) => {
    if (disc._tops.has(chave)) return disc._tops.get(chave);
    const tp = Object.assign({ tipo: "top", chave, topico: nomeTopico || "—", total: cont.get(chave) || 0, concurso: root.concurso }, extra);
    tp.vazia = tp.total === 0;
    disc._tops.set(chave, tp); disc.filhos.push(tp);
    disc.total += tp.total; disc.chaves.add(chave); root.total += tp.total; root.chaves.add(chave);
    return tp;
  };
  /* 1. os editais, na ordem da lista, com o plano completo */
  eds.forEach((e) => {
    const root = raiz(e.id, e.ed.nome || "—", "edital", e.ed.nome || "");
    let plano = [], fatia = {};
    try {
      const lido = lerEdital(e.ed.texto || "");
      plano = lido.disciplinas;
      /* (19.241.0) quanto cada disciplina vale na prova (a fatia do plano) */
      try { const pl = typeof montarPlano === "function" ? montarPlano(lido, {}) : null; fatia = (pl && pl.fatiaFina) || {}; } catch (x) { fatia = {}; }
    } catch (err) { plano = []; }
    plano.forEach((d, iDisc) => {
      const disc = noDisc(root, d.nome);
      if (disc.ordem == null) disc.ordem = iDisc;
      if (fatia[d.nome] != null && !d.inativa) disc.peso = Number(fatia[d.nome]);
      d.topicos.forEach((tp) => {
        const chave = matChaveViva(d.nome, tp.nome);
        const no = noTop(root, disc, chave, tp.nome, { virtual: !cont.get(chave) });
        no.plano = { editalId: e.ed.id, disciplina: d.nome, topico: tp.nome };
        if (tp.ramos && tp.ramos.length && !no.ramos) {
          const mm = contRamo.get(chave) || new Map();
          const conhecidos = new Set(tp.ramos.map((rm) => rm.id));
          no.ramos = tp.ramos.map((rm) => ({ tipo: "ramo", id: root.id + "|rm|" + chave + "|" + rm.id, ramoId: rm.id, nome: rm.nome, peso: rm.peso,
            herdado: rm.herdado, nota: rm.nota, abs: rm.abs, chave, concurso: root.concurso, total: mm.get(rm.id) || 0, conhecidos }));
          const soma = no.ramos.reduce((a, x) => a + x.total, 0);
          no.semRamo = Math.max(0, no.total - soma);
          no.conhecidos = conhecidos;
        }
        if (!virtuais.has(chave)) virtuais.set(chave, { disciplina: d.nome, topico: tp.nome, concurso: e.ed.nome || "" });
        const dono = (matResumos[chave] || {}).concurso;
        if (dono && !e.nomes.has(cqNormal(dono))) no.compartilhado = dono;
      });
    });
  });
  /* 2. os cartões: cada um vai para o edital do tópico dele (ou para "Sem edital") */
  const banca = { tipo: "bancada", id: "bancada", nome: t("cq_bancada_disc"), total: 0, chaves: new Set(), filhos: [] };
  (notas || []).forEach((n) => {
    if (cqEhBancada(n.chave)) {
      if (!banca.filhos.length) {
        banca.filhos.push({ tipo: "top", chave: CQ_BANCADA, topico: t("cq_bancada_top"), total: cont.get(CQ_BANCADA) || 0, vazia: false, concurso: undefined });
        banca.total = cont.get(CQ_BANCADA) || 0; banca.chaves.add(CQ_BANCADA);
      }
      return;
    }
    const c = (matResumos[n.chave] || {}).concurso || "";
    const dono = c ? eds.find((e) => e.nomes.has(cqNormal(c))) : null;
    const root = dono ? raizes.get(dono.id) : raiz("sem:" + cqNormal(c), c || t("ger_sem_edital"), "sem", "");
    noTop(root, noDisc(root, n.disciplina), n.chave, n.topico);
  });
  /* 3. pastas criadas aqui (sem cartão ainda) ficam em "Sem edital" */
  (vazias || []).forEach((p) => {
    const dono = p.edital ? eds.find((e) => e.nomes.has(cqNormal(p.edital))) : null;
    const root = dono ? raizes.get(dono.id) : raiz("sem:", t("ger_sem_edital"), "sem", "");
    noTop(root, noDisc(root, p.disciplina), p.chave, p.topico, { livre: true });
  });
  semEdital.sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt"));
  doEdital.forEach((r) => {
    const i = eds.findIndex((e) => e.id === r.id);
    r.cad = i; r.sit = gerSituacaoEdital(eds[i].ed);
  });
  gerOrdenarEditais(doEdital, gerOrdem);
  doEdital.concat(semEdital).forEach((r) => gerOrdenarDiscs(r.filhos));
  const roots = (banca.filhos.length ? [banca] : []).concat(doEdital, semEdital);
  roots.forEach((r) => { delete r._discs; r.filhos.forEach((d) => { delete d._tops; }); });
  return { roots, virtuais };
}

/* =====================================================================
 * (19.273.0) O RAMO NA BIBLIOTECA: além de quantos cartões, COMO eles estão
 *
 * Ao abrir os ramos de um tópico, cada ramo (e o geral do tópico) diz, na própria linha:
 *  · a COBERTURA — a mesma faixa da tela Cobertura (sem cartão / pouco / ok / excesso), pelo peso do ramo;
 *  · "🔁 N p/ revisar" — os cartões vencidos na agenda; tocar abre o estudo só com eles;
 *  · "retém X%" — das últimas notas dos cartões do ramo, quantas foram "lembrei" (a mesma conta do Domínio; com
 *    poucas respostas, mais apagado e a dica diz que o número ainda balança);
 *  · "+N pelo artigo" — cartões do geral do tópico que citam artigos da faixa do ramo; tocar os liga a ele (com o
 *    mesmo aviso, recibo e desfazer de soltar cartões no ramo). O app acha; a pessoa confirma.
 * Só é calculado para o tópico com os ramos abertos (não pesa na árvore inteira).
 * ===================================================================== */
const gerRamCovMemo = { notas: null, porEd: new Map() };
function gerRamCobertura(editalId) {
  if (!editalId || typeof covDoEdital !== "function") return null;
  if (gerRamCovMemo.notas !== gerNotas) { gerRamCovMemo.notas = gerNotas; gerRamCovMemo.porEd = new Map(); }
  if (gerRamCovMemo.porEd.has(editalId)) return gerRamCovMemo.porEd.get(editalId);
  let cov = null;
  try {
    const ed = (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).find((e) => e.id === editalId);
    cov = ed ? covDoEdital(ed, gerNotas) : null;
  } catch (e) { cov = null; }
  gerRamCovMemo.porEd.set(editalId, cov);
  return cov;
}
/* Map ramoId (ou RAM_GERAL) → { notas, devidas, novos, ret, faixa, cartoesCov, alvo, pelaLei } */
function gerRamDados(tp) {
  const out = new Map();
  if (!tp || !tp.ramos) return out;
  const conhecidos = tp.conhecidos || new Set(tp.ramos.map((r) => r.ramoId));
  const vazio = () => ({ notas: [], devidas: [], novos: 0, regs: [], ret: null, faixa: "", cartoesCov: 0, alvo: 0, pelaLei: [] });
  tp.ramos.forEach((r) => out.set(r.ramoId, vazio()));
  out.set(RAM_GERAL, vazio());
  const regs = typeof estcLerJSON === "function" ? estcLerJSON(ESTC_CH_REGS, {}) : {};
  const agora = Date.now();
  const ramosLei = tp.ramos.map((r) => ({ id: r.ramoId, nome: r.nome, nota: r.nota || "" }));
  const temFaixa = typeof ramFaixasDoRamo === "function" && ramosLei.some((r) => ramFaixasDoRamo(r).length);
  (gerNotas || []).forEach((n) => {
    if (n.chave !== tp.chave) return;
    const id = ramIdDoCartao(n.card);
    const k = id && conhecidos.has(id) ? id : RAM_GERAL;
    const d = out.get(k);
    d.notas.push(n);
    let devida = false;
    try {
      estcUnidades([{ nota: n, pos: 0 }]).forEach((u) => {
        const r = regs[u.id];
        if (!r) { d.novos++; return; }
        d.regs.push(r);
        if (r.due != null && r.due <= agora) devida = true;
      });
    } catch (e) {}
    if (devida) d.devidas.push(n);
    /* o cartão SEM etiqueta de ramo que cita artigo da faixa de um ramo: sugerido para ele */
    if (!id && temFaixa) {
      let p = null;
      try { p = typeof ramRamoDoCartaoPorArtigo === "function" ? ramRamoDoCartaoPorArtigo(n.card, ramosLei, tp.chave) : null; } catch (e) { p = null; }
      if (p && out.has(p.id)) out.get(p.id).pelaLei.push(n);
    }
  });
  out.forEach((d) => { d.ret = typeof domRetencao === "function" ? domRetencao(d.regs) : null; });
  const cov = tp.plano ? gerRamCobertura(tp.plano.editalId) : null;
  if (cov) {
    let tc = null;
    (cov.disciplinas || []).forEach((dd) => (dd.topicos || []).forEach((x) => { if (!tc && x.chave === tp.chave) tc = x; }));
    (tc ? tc.ramos || [] : []).forEach((f) => { const d = out.get(f.ramoId); if (d) { d.faixa = f.faixa; d.cartoesCov = f.cartoes; d.alvo = f.alvo; } });
  }
  return out;
}
/* os sinais na linha do ramo */
function gerRamDadosEl(li, rm, d) {
  if (!d) return;
  const cx = gerEl("span", "ger-ram-dados");
  const parar = (ev) => { try { if (ev && ev.stopPropagation) ev.stopPropagation(); if (ev && ev.preventDefault) ev.preventDefault(); } catch (e) {} };
  if (d.faixa) {
    const c = gerEl("span", "ger-ram-cov ger-ram-cov-" + d.faixa);
    c.append(gerEl("span", "ger-ram-cov-ponto cov-f-" + d.faixa), gerEl("span", "", t("cov_f_" + d.faixa)));
    c.title = t("ger_ram_cov_tip", { n: d.cartoesCov, a: d.alvo });
    cx.append(c);
  }
  if (d.devidas.length) {
    const b = gerEl("span", "ger-ram-dev", t("ger_ram_dev", { n: d.devidas.length }));
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    b.title = t("ger_ram_dev_tip", { n: d.devidas.length });
    b.onclick = (ev) => {
      parar(ev);
      try { matReg("estudo", "biblioteca: revisar os vencidos de um ramo", rm.nome + " · " + d.devidas.length); } catch (e) {}
      return typeof estcAbrirLista === "function" ? estcAbrirLista(d.devidas, { rotulo: rm.nome }) : false;
    };
    cx.append(b);
  }
  if (d.ret && d.ret.respostas) {
    const p = Math.round(d.ret.pct);
    const r = gerEl("span", "ger-ram-ret" + (d.ret.valido ? "" : " ger-ram-ret-fraca"), t("ger_ram_ret", { p }));
    r.title = t(d.ret.valido ? "ger_ram_ret_tip" : "ger_ram_ret_tip_pouco", { p, n: d.ret.respostas, m: DOM.minRespostas });
    cx.append(r);
  }
  if (d.pelaLei.length) {
    const b = gerEl("span", "ger-ram-art", t("ger_ram_art", { n: d.pelaLei.length }));
    b.setAttribute("role", "button");
    b.tabIndex = 0;
    b.title = t("ger_ram_art_tip", { n: d.pelaLei.length, f: (typeof ramFaixaTexto === "function" ? ramFaixaTexto(rm) : "") || rm.nota || "" });
    b.onclick = (ev) => {
      parar(ev);
      try { matReg("cartoes", "biblioteca: ligar ao ramo os cartões que citam a faixa dele", rm.nome + " · " + d.pelaLei.length); } catch (e) {}
      return gerConfirmarRamo(d.pelaLei, rm);
    };
    cx.append(b);
  }
  if (cx.children && cx.children.length) { li.className += " ger-ramo-com-dados"; li.append(cx); }
}

/* a linha de UM tópico (pasta): usada pelas duas visões */
/* a linha de um RAMO do tópico (ou o "geral do tópico"): clicar lista os cartões dele; soltar cartões aqui os liga a ele */
function gerLinhaRamo(cx, rm, concurso, dados, dentro) {
  const geral = rm.ramoId === RAM_GERAL;
  const peso = !geral && !rm.herdado ? " ★" + (rm.abs > 0 ? rm.abs + (rm.unidade === "p" ? "p" : "q") : rm.peso) : "";
  const ativo = !!gerPasta && gerPasta.chave === rm.chave && gerPasta.ramo === rm.ramoId;
  const li = gerEl("div", "ger-pasta ger-ramo" + (geral ? " ger-ramo-geral" : "") + (rm.total === 0 ? " ger-vazia" : "") + (ativo ? " ger-atual" : (dentro ? " ger-incluido" : "")),
    "↳ " + rm.nome + " (" + rm.total + ")" + peso);
  li.title = geral ? t("ger_tip_ramo_geral") : t("ger_tip_ramo", { r: rm.nome }) + (rm.nota ? " — " + rm.nota : "");
  li.onclick = () => { gerPasta = { chave: rm.chave, ramo: rm.ramoId, conhecidos: rm.conhecidos, concurso: concurso || rm.concurso }; gerRefiltrar(); gerPintar(); };
  li.ondragover = (ev) => gerSobreAlvo(ev, rm.chave, li, true);
  li.ondragleave = () => gerSaiuAlvo(li);
  li.ondrop = (ev) => gerSoltarRamo(ev, rm);
  /* (19.273.0) cobertura, vencidos, retenção e os cartões que citam a faixa */
  try { gerRamDadosEl(li, rm, dados); } catch (e) {}
  cx.append(li);
}

/* `dentro`: a pasta aberta é uma pasta ACIMA deste tópico (a disciplina, o edital): o tópico está entre os escolhidos */
function gerLinhaTopico(cx, tp, concurso, dentro) {
  /* "ocultar pastas vazias": some só o que não tem cartão e não é a pasta aberta agora */
  if (gerOcultarVazias && !tp.total && !(gerPasta && gerPasta.chave === tp.chave)) return;
  const marca = tp.compartilhado ? " ↔" : "";
  const li = gerEl("div", "ger-pasta ger-top" + (tp.vazia ? " ger-vazia" : "") + (gerPasta && gerPasta.chave === tp.chave ? (gerPasta.ramo ? " ger-trilha" : " ger-atual") : (dentro ? " ger-incluido" : "")), tp.topico + " (" + tp.total + ")" + marca);
  /* tópico COM ramos: uma seta abre e fecha os ramos dele */
  const idRamos = "rm|" + tp.chave + "|" + (concurso || "");
  const ramosAbertos = !!tp.ramos && gerAbertos.has(idRamos);
  const exportando = gerModo === "exportar";
  const movidaExport = exportando && gerMoverParaExport.has(tp.chave);
  if (tp.ramos || exportando) {
    li.textContent = "";
    if (exportando) {
      const ckExp = gerEl("input"); ckExp.type = "checkbox"; ckExp.checked = gerSelExport.has(tp.chave);
      ckExp.title = t("ger_tip_marcar_exportar");
      ckExp.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); };
      ckExp.onchange = () => { gerMarcarExport(tp.chave, ckExp.checked); gerPintarArvore(); gerPintarPrevia(); };
      li.append(ckExp);
    }
    if (tp.ramos) {
      const seta = gerEl("span", "ger-seta", ramosAbertos ? "▾" : "▸");
      seta.title = t("ger_tip_seta_ramos");
      seta.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); ramosAbertos ? gerAbertos.delete(idRamos) : gerAbertos.add(idRamos); gerPintarArvore(); };
      li.append(seta);
    }
    li.append(gerEl("span", "", (tp.ramos ? " " : "") + tp.topico + " (" + tp.total + ")" + marca));
    if (movidaExport) {
      li.append(gerEl("span", "pac-caminho pac-caminho-movido", gerCaminhoExport(tp.chave, concurso)));
      const des = gerEl("button", "pac-desfazer-mov", t("pac_desfazer_move"));
      des.type = "button";
      des.title = t("ger_tip_desfazer_export_um");
      des.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); gerMoverParaExport.delete(tp.chave); gerPintarArvore(); gerPintarPrevia(); };
      li.append(des);
    }
  }
  if (!exportando && tp.total) gerNumsAnki(li, tp.topico, [tp.chave]);
  li.onclick = () => { gerPasta = { chave: tp.chave, concurso: concurso }; if (tp.ramos && !ramosAbertos) gerAbertos.add(idRamos); gerRefiltrar(); gerPintar(); };
  li.title = tp.compartilhado ? t("ger_tip_compartilhado", { e: tp.compartilhado })
    : t(tp.vazia ? (tp.virtual ? "ger_tip_pasta_edital_vazia" : "ger_tip_pasta_vazia") : "ger_tip_pasta");
  if (tp.vazia && !tp.virtual) {
    const x = gerEl("span", "ger-x", " ✕");
    x.title = t("ger_pasta_remover");
    x.setAttribute("role", "button");
    x.onclick = (ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      gerRemoverPastaVazia(tp.chave);
      if (gerPasta && gerPasta.chave === tp.chave) gerPasta = null;
      gerRefiltrar(); gerPintar(); gerPintarDestinos();
    };
    li.append(x);
  } else if (!tp.vazia) {
    /* a pasta inteira é arrastável: leva todos os cartões dela */
    li.draggable = true;
    if (exportando) {
      li.ondragstart = (ev) => gerIniciarArrastoExport(ev, tp.chave, concurso);
      li.ondragend = gerFimArrastoExport;
    } else {
      li.ondragstart = (ev) => gerIniciarArrastoPasta(ev, tp.chave);
      li.ondragend = gerFimArrasto;
    }
  }
  if (exportando) {
    const efetivo = gerDestinoExport(tp.chave, concurso);
    li.ondragover = (ev) => gerSobreTopExport(ev, efetivo.disciplina, efetivo.topico, efetivo.edital, li);
    li.ondragleave = () => gerSaiuAlvo(li);
    li.ondrop = (ev) => gerSoltarTopExport(ev, efetivo.disciplina, efetivo.topico, efetivo.edital);
  } else {
    li.ondragover = (ev) => gerSobreAlvo(ev, tp.chave, li);
    li.ondragleave = () => gerSaiuAlvo(li);
    li.ondrop = (ev) => gerSoltar(ev, tp.chave, concurso);
  }
  cx.append(li);
  if (ramosAbertos) {
    let dados = null;
    if (!exportando) { try { dados = gerRamDados(tp); } catch (e) { dados = null; } }
    tp.ramos.forEach((rm) => gerLinhaRamo(cx, rm, concurso, dados && dados.get(rm.ramoId), dentro));
    if (tp.semRamo > 0) gerLinhaRamo(cx, { ramoId: RAM_GERAL, nome: t("ger_ramo_geral"), total: tp.semRamo, chave: tp.chave, concurso, conhecidos: tp.conhecidos, herdado: true }, concurso, dados && dados.get(RAM_GERAL), dentro);
  }
}

/* um nó da árvore por edital (edital, disciplina ou tópico). `edital` é o dono (concurso) da
 * RAIZ atual, herdado pelos filhos disc — só usado em modo exportação, para soltar numa
 * disciplina saber de qual edital ela é (nós "disc" não guardam isso, só os "top"/raiz). */
/* (19.356.0) `dentro`: um nó acima deste é a pasta aberta; tudo o que está debaixo dela é marcado como escolhido. */
function gerPintarNo(cx, no, edital, dentro) {
  if (no.tipo === "top") { gerLinhaTopico(cx, no, no.concurso, dentro); return; }
  const aberto = gerAbertos.has(no.id);
  const ativa = !!gerPasta && gerPasta.id === no.id;
  const cab = gerEl("div", "ger-pasta " + (no.tipo === "disc" ? "ger-disc" : "ger-ed") + (ativa ? " ger-atual" : (dentro ? " ger-incluido" : (gerTrilhaIds.has(no.id) ? " ger-trilha" : ""))));
  const seta = gerEl("span", "ger-seta", aberto ? "▾" : "▸");
  seta.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); aberto ? gerAbertos.delete(no.id) : gerAbertos.add(no.id); gerPintarArvore(); };
  seta.title = t("ger_tip_seta");
  cab.append(seta);
  if (gerModo === "exportar") {
    const chaves = [...no.chaves];
    const marcadas = chaves.filter((c) => gerSelExport.has(c)).length;
    const ckExp = gerEl("input"); ckExp.type = "checkbox";
    ckExp.checked = chaves.length > 0 && marcadas === chaves.length;
    ckExp.indeterminate = marcadas > 0 && marcadas < chaves.length;
    ckExp.title = t("ger_tip_marcar_exportar");
    ckExp.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); };
    ckExp.onchange = () => { chaves.forEach((c) => gerMarcarExport(c, ckExp.checked)); gerPintarArvore(); gerPintarPrevia(); };
    cab.append(ckExp);
  }
  cab.append(gerEl("span", "", " " + no.nome + " (" + no.total + ")"));
  /* (19.241.0) quanto a disciplina vale na prova (a mesma fatia da Cobertura e do Domínio) */
  if (no.tipo === "disc" && no.peso != null) { const pz = gerEl("span", "ger-disc-peso", t("ger_disc_vale", { p: pctProva(no.peso) })); pz.title = t("ger_disc_vale_tip"); cab.append(pz); }
  if (ativa) gerSeloTodos(cab, no.chaves ? no.chaves.size : 0);
  if (no.tipo === "edital" && no.sit) {
    const s = no.sit;
    let rot, cls;
    if (s.dias !== null && s.dias !== undefined) { rot = s.dias === 0 ? t("ger_prova_hoje") : t("ger_prova_dias", { n: s.dias }); cls = s.grupo === "proximo" ? "ger-prova-prox" : "ger-prova-longe"; }
    else if (s.grupo === "encerrado") { rot = t("ger_prova_enc"); cls = "ger-prova-enc"; cab.className += " ger-enc"; }
    else { rot = t("ger_prova_sem"); cls = "ger-prova-longe"; }
    cab.append(gerEl("span", "ger-prova " + cls, rot));
  }
  gerNumsAnki(cab, no.nome, no.chaves);
  cab.title = t(no.tipo === "disc" ? "ger_tip_disciplina" : (no.tipo === "edital" ? "ger_tip_edital" : (no.tipo === "bancada" ? "ger_tip_bancada" : "ger_tip_sem_edital")));
  cab.onclick = () => { gerPasta = { chaves: no.chaves, id: no.id, disciplina: no.tipo === "disc" ? no.disciplina : undefined }; if (!aberto) gerAbertos.add(no.id); gerRefiltrar(); gerPintar(); };
  if (gerModo === "exportar") {
    if (no.tipo === "disc") {
      cab.ondragover = (ev) => gerSobreDiscExport(ev, no.nome, edital, cab);
      cab.ondragleave = () => gerSaiuAlvo(cab);
      cab.ondrop = (ev) => gerSoltarDiscExport(ev, no.nome, edital);
    } else {
      /* raiz de edital, "sem edital" ou bancada: soltar aqui muda so' o dono (edital) do topico */
      const editalDaRaiz = no.tipo === "edital" ? (no.concurso || "") : "";
      cab.ondragover = (ev) => gerSobreRaizExport(ev, editalDaRaiz, cab);
      cab.ondragleave = () => gerSaiuAlvo(cab);
      cab.ondrop = (ev) => gerSoltarRaizExport(ev, editalDaRaiz);
    }
  } else {
    cab.ondragover = (ev) => gerSobreNo(ev, no.id);
    cab.ondragleave = () => { if (gerHoverTimer) { clearTimeout(gerHoverTimer); gerHoverTimer = null; } };
  }
  cx.append(cab);
  if (aberto) no.filhos.forEach((f) => gerPintarNo(cx, f, edital, dentro || ativa));
}

/* (19.356.0) O SELO DA PASTA ESCOLHIDA: "✓ os N tópicos" na linha da disciplina (ou do edital) aberta, para não restar dúvida de
 * que a lista mostra todos os tópicos dela; os tópicos debaixo dela acendem juntos (ger-incluido). Tópico escolhido sozinho: só ele. */
function gerSeloTodos(cab, n) {
  if (!(n > 0)) return;
  const s = gerEl("span", "ger-sel-todos", t(n === 1 ? "ger_sel_todos_um" : "ger_sel_todos", { n }));
  s.title = t("ger_sel_todos_tip");
  cab.append(s);
}

let gerTrilhaIds = new Set();
/* (19.357.0) OS NÚMEROS DO ANKI AO LADO DE CADA PASTA: novos que entram hoje (azul), aprendendo (vermelho) e para revisar
 * hoje (verde), para a pessoa escolher o que estudar ANTES de abrir a lista. A conta é de estcResumoPorChave (só lê a
 * agenda) e é feita uma vez por desenho da árvore; a pasta de cima soma os tópicos dela. Fora no modo exportar. Tocar
 * nos números mostra o detalhe (já estudados, a última resposta, os difíceis); no computador, a dica mostra o mesmo. */
let gerResumos = null;
function gerResumoDe(chaves) {
  if (!gerResumos) return null;
  const r = agdResumoVazio(); r.fora = 0;
  let achou = false;
  (chaves || []).forEach((ch) => { const x = gerResumos.porChave.get(ch); if (x) { agdSomarResumo(r, x); r.fora += x.fora || 0; achou = true; } });
  return achou ? r : null;
}
function gerResumoTexto(nome, r) {
  const hoje = agdNovosHoje(r.nunca, gerResumos ? gerResumos.restam : 0);
  const pct = r.total ? Math.round((r.estudados / r.total) * 100) : 0;
  const linhas = [nome,
    t("ger_anki_tip_total", { n: r.total, e: r.estudados, p: pct }),
    t("ger_anki_tip_novos", { n: r.nunca, h: hoje }),
    t("ger_anki_tip_hoje", { a: r.aprender, r: r.revisar, d: r.emDia })];
  if (r.estudados) linhas.push(t("ger_anki_tip_ultima", { a: r.ultima[0], b: r.ultima[1], c: r.ultima[2], d: r.ultima[3] })
    + (r.semHistorico ? " · " + t("ger_anki_tip_sem", { n: r.semHistorico }) : ""));
  if (r.dificeis || r.travados) linhas.push(t("ger_anki_tip_dificeis", { n: r.dificeis, l: r.travados }));
  if (r.fora) linhas.push(t("ger_anki_tip_fora", { n: r.fora }));
  return linhas.join("\n");
}
function gerNumsAnki(el, nome, chaves) {
  const r = gerResumoDe(chaves);
  if (!r || !(r.total || r.fora)) return;
  const cx = gerEl("span", "ger-anki");
  const hoje = agdNovosHoje(r.nunca, gerResumos.restam);
  [["novos", hoje], ["aprender", r.aprender], ["revisar", r.revisar]].forEach(([k, n]) => {
    /* o número vai num atributo e o CSS o desenha: o texto da linha continua só o nome da pasta (quem lê a árvore pelo
     * texto, os testes e o arrastar, não muda) */
    const sp = gerEl("span", "ger-anki-n ger-anki-" + k + (n ? "" : " ger-anki-zero"));
    sp.setAttribute("data-n", String(n));
    cx.append(sp);
  });
  cx.setAttribute("aria-label", t("ger_anki_aria", { n: hoje, a: r.aprender, r: r.revisar }));
  const texto = gerResumoTexto(nome, r);
  cx.title = texto;
  cx.setAttribute("role", "button");
  cx.onclick = (ev) => { try { if (ev && ev.stopPropagation) ev.stopPropagation(); } catch (e) {} uiAlert(texto); };
  /* (19.359.0) a linha guarda à direita o lugar dos números (ger-com-anki): eles ficam numa coluna só, na altura do nome, e
   * não descem para uma linha própria quando o nome e os selos quebram */
  el.className += " ger-com-anki";
  el.append(cx);
}

function gerPintarArvore() {
  const cx = $("gerArvore");
  cx.innerHTML = "";
  gerEstadoGravar();
  /* (v18.69.0) as pastas ACIMA da aberta (edital, disciplina; o tópico, quando o aberto é um ramo) */
  try { gerTrilhaIds = new Set(gerCaminhoDaPasta().slice(0, -1).map((p) => p.id).filter(Boolean)); } catch (e) { gerTrilhaIds = new Set(); }
  cx.classList.toggle("ger-modo-edital", gerAgrupar === "edital");
  try { $("btnGerDesfazerExport").hidden = gerModo !== "exportar" || (gerMoverParaExport.size === 0 && gerCartaoMoverParaExport.size === 0); } catch (e) {}
  gerResumos = null;
  if (gerModo !== "exportar") { try { gerResumos = estcResumoPorChave(gerNotas); } catch (e) { gerResumos = null; } }
  if (gerResumos && gerResumos.porChave.size) {
    const cab = gerEl("div", "ger-anki-cab");
    const cols = gerEl("span", "ger-anki");
    [["novos", "ger_anki_novos"], ["aprender", "ger_anki_aprender"], ["revisar", "ger_anki_revisar"]].forEach(([k, ch]) => {
      const sp = gerEl("span", "ger-anki-n ger-anki-" + k); sp.setAttribute("data-n", t(ch)); cols.append(sp);
    });
    cab.append(cols);
    cab.title = t("ger_anki_cab_tip");
    cx.append(cab);
  }
  const tudo = gerEl("div", "ger-pasta" + (!gerPasta ? " ger-atual" : ""), t("ger_todos", { n: gerNotas.length }));
  if (gerResumos) gerNumsAnki(tudo, t("ger_todos", { n: gerNotas.length }), gerResumos.porChave.keys());
  tudo.onclick = () => { gerPasta = null; gerRefiltrar(); gerPintar(); if (gerEhCelular()) gerVista("cartoes"); };
  cx.append(tudo);
  if (gerAgrupar === "edital") {
    const m = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas));
    gerVirtuais = m.virtuais;
    m.roots.forEach((r) => gerPintarNo(cx, r, r.tipo === "edital" ? (r.concurso || "") : ""));
    return;
  }
  gerVirtuais = new Map();
  const arv = gerArvore(gerNotas, gerPastasVazias(gerNotas));
  if (gerOrdem === "cartoes") {
    arv.forEach((d) => d.topicos.sort((a, b) => (b.total - a.total) || String(a.topico).localeCompare(String(b.topico), "pt")));
  }
  /* (19.241.0) as disciplinas: pela ordem escolhida (padrão, o peso na prova) */
  const pesos = gerPesosPorDisciplina();
  arv.forEach((d, i) => { d.nome = d.disciplina; d.peso = pesos[cqNormal(d.disciplina)]; d.ordem = i; });
  gerOrdenarDiscs(arv);
  arv.forEach((d) => {
    const aberto = !gerFechados.has(d.disciplina);
    const ativa = gerPasta && !gerPasta.chave && !gerPasta.chaves && gerPasta.disciplina === d.disciplina;
    const cab = gerEl("div", "ger-pasta ger-disc" + (ativa ? " ger-atual" : ""));
    const seta = gerEl("span", "ger-seta", aberto ? "▾" : "▸");
    seta.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); aberto ? gerFechados.add(d.disciplina) : gerFechados.delete(d.disciplina); gerPintarArvore(); };
    cab.append(seta);
    if (gerModo === "exportar") {
      const chaves = d.topicos.map((x) => x.chave);
      const marcadas = chaves.filter((c) => gerSelExport.has(c)).length;
      const ckExp = gerEl("input"); ckExp.type = "checkbox";
      ckExp.checked = chaves.length > 0 && marcadas === chaves.length;
      ckExp.indeterminate = marcadas > 0 && marcadas < chaves.length;
      ckExp.title = t("ger_tip_marcar_exportar");
      ckExp.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); };
      ckExp.onchange = () => { chaves.forEach((c) => gerMarcarExport(c, ckExp.checked)); gerPintarArvore(); gerPintarPrevia(); };
      cab.append(ckExp);
    }
    cab.append(gerEl("span", "", " " + d.disciplina + " (" + d.total + ")"));
    if (d.peso != null) { const pz = gerEl("span", "ger-disc-peso", t("ger_disc_vale", { p: pctProva(d.peso) })); pz.title = t("ger_disc_vale_tip"); cab.append(pz); }
    if (ativa) gerSeloTodos(cab, d.topicos.length);
    gerNumsAnki(cab, d.disciplina, d.topicos.map((x) => x.chave));
    cab.title = t("ger_tip_disciplina");
    seta.title = t("ger_tip_seta");
    cab.onclick = () => { gerPasta = { disciplina: d.disciplina }; if (!aberto) gerFechados.delete(d.disciplina); gerRefiltrar(); gerPintar(); };
    if (gerModo === "exportar") {
      cab.ondragover = (ev) => gerSobreDiscExport(ev, d.disciplina, "", cab);
      cab.ondragleave = () => gerSaiuAlvo(cab);
      cab.ondrop = (ev) => gerSoltarDiscExport(ev, d.disciplina, "");
    } else {
      cab.ondragover = (ev) => { gerSobreDisciplina(ev, d.disciplina); };
      cab.ondragleave = () => { if (gerHoverTimer) { clearTimeout(gerHoverTimer); gerHoverTimer = null; } };
    }
    cx.append(cab);
    if (aberto) d.topicos.forEach((tp) => gerLinhaTopico(cx, tp, undefined, ativa));
  });
}

/* O caminho da pasta aberta agora: [{tipo: "ed"|"disc"|"top"|"ramo", nome}] — vazio quando é "todos os cartões". */
function gerCaminhoDaPasta() {
  const p = gerPasta;
  if (!p) return [];
  const tipoDe = (no) => (no.tipo === "disc" ? "disc" : (no.tipo === "top" ? "top" : (no.tipo === "ramo" ? "ramo" : "ed")));
  const roots = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots;
  const nomeRamo = (tp) => {
    if (!p.ramo) return null;
    if (p.ramo === RAM_GERAL) return t("ger_ramo_geral");
    const rm = (tp.ramos || []).find((x) => x.ramoId === p.ramo);
    return rm ? rm.nome : String(p.ramo);
  };
  const acha = (no, trilha) => {
    const aqui = trilha.concat([no]);
    if (p.id && no.id === p.id) return aqui;
    if (no.tipo === "top" && p.chave && no.chave === p.chave) return aqui;
    for (const f of no.filhos || []) { const r = acha(f, aqui); if (r) return r; }
    return null;
  };
  let achado = null;
  if (p.chave && p.concurso) {
    const raiz = roots.find((r) => r.concurso === p.concurso);
    if (raiz) achado = acha(raiz, []);
  }
  for (let i = 0; !achado && i < roots.length; i++) achado = acha(roots[i], []);
  if (achado) {
    /* (v18.69.0) cada nível leva à SUA pasta (o caminho é clicável); a trilha acende na árvore */
    const pastaDe = (no) => (no.tipo === "top" ? { chave: no.chave, concurso: no.concurso }
      : { chaves: no.chaves, id: no.id, disciplina: no.tipo === "disc" ? no.disciplina : undefined });
    const out = achado.map((no) => ({ tipo: tipoDe(no), nome: no.nome || no.topico || "", pasta: pastaDe(no), id: no.id }));
    const fim = achado[achado.length - 1];
    const rn = fim.tipo === "top" ? nomeRamo(fim) : null;
    if (rn) out.push({ tipo: "ramo", nome: rn });
    return out;
  }
  /* pasta sem lugar no modelo (ex.: por disciplina) */
  if (p.chave) { const i = gerPastaInfo(p.chave); return i ? [{ tipo: "disc", nome: i.disciplina || "—" }, { tipo: "top", nome: i.topico || "—" }] : []; }
  if (p.disciplina) return [{ tipo: "disc", nome: p.disciplina }];
  return [];
}

/* (v18.69.0) ONDE ESTOU, como TÍTULO do painel de cartões — não como fileira de pílulas parecidas com botões:
 * em cima, pequeno, o caminho até a pasta (cada nível clicável, para subir); embaixo, grande, a pasta aberta e
 * quantos cartões ela mostra. A faixa tem a cor da pasta acesa na árvore (a "aba conectada"). */
function gerPintarOnde() {
  const cx = $("gerOnde");
  if (!cx) return;
  cx.innerHTML = "";
  const cam = gerCaminhoDaPasta();
  const rot = { ed: "ger_onde_ed", disc: "ger_onde_disc", top: "ger_onde_top", ramo: "ger_onde_ramo" };
  const trilha = gerEl("div", "ger-onde-trilha");
  trilha.append(gerEl("span", "ger-onde-ico", "📂"));
  const linha = gerEl("div", "ger-onde-linha");
  if (!cam.length) linha.append(gerEl("span", "ger-onde-chip ger-onde-todos ger-onde-fim", t("ger_onde_todos")));
  cam.forEach((p, i) => {
    const ultimo = i === cam.length - 1;
    if (ultimo) {
      const c = gerEl("span", "ger-onde-chip ger-onde-" + p.tipo + " ger-onde-fim", p.nome);
      c.title = t(rot[p.tipo]) + ": " + p.nome;
      linha.append(c);
      return;
    }
    const b = gerEl("button", "ger-onde-chip ger-onde-" + p.tipo + " ger-onde-link", p.nome);
    b.type = "button";
    b.id = "gerOndeNivel_" + i;
    b.title = t("ger_onde_ir", { n: p.nome });
    if (p.pasta) b.onclick = () => { gerPasta = p.pasta; if (p.id) gerAbertos.add(p.id); gerRefiltrar(); gerPintar(); };
    trilha.append(b, gerEl("span", "ger-onde-sep", "›"));
  });
  linha.append(gerEl("span", "ger-onde-n", t("ger_onde_n", { n: gerVis.length })));
  if (cam.length > 1) cx.append(trilha);
  else { const ic = gerEl("span", "ger-onde-ico", "📂"); linha.insertBefore(ic, linha.firstChild); }
  cx.append(linha);
  cx.title = cam.map((p) => p.nome).join(" › ") || t("ger_onde_todos");
}

function gerPintarLista() {
  const cx = $("gerLista");
  cx.innerHTML = "";
  gerPintarOnde();
  $("gerResumo").textContent = gerNotas.length
    ? t("ger_resumo", { v: gerVis.length, n: gerNotas.length }) : t("cq_sem_cartoes");
  const exportando = gerModo === "exportar";
  $("btnGerLimparCoresExport").hidden = !exportando || gerCorExport.size === 0;
  /* modo exportação: marcar é na ÁRVORE (pasta inteira), não cartão a cartão na lista — esta
   * barra inteira (marcar/limpar/marcar todos/fracos/lacunas/classificar/ramos) é só do modo
   * "gerenciar"; "exportar esta pasta" (atalho pro Montar pacote separado) também não faz sentido
   * já estando em modo exportação. */
  ["btnGerMarcar", "btnGerLimpar", "btnGerMarcarTodos", "btnGerMarcarFracos", "btnGerMarcarAvaliados", "btnGerMarcarLacunas",
   "btnGerFerrMais", "btnGerIaFracos", "btnGerClassificar", "btnGerExportar", "btnGerRamos"].forEach((id) => { $(id).hidden = true; });
  if (!exportando) {
    $("btnGerMarcarTodos").textContent = t("ger_marcar_todos", { n: gerVis.length });
    const nFracos = gerVisFracos().length, nLacunas = gerVisLacunas().length;
    $("btnGerMarcarFracos").textContent = t("ger_marcar_fracos", { n: nFracos });
    $("btnGerMarcarFracos").hidden = nFracos === 0;
    /* (19.344.0) com uma pasta aberta: os fracos dela, num pedido só (pedir-atalhos.js) */
    $("btnGerIaFracos").textContent = t("pat_fracos", { n: nFracos });
    $("btnGerIaFracos").hidden = !gerPasta || nFracos === 0;
    if ($("btnGerMarcarAvaliados")) { const nAv = gerVisAvaliados().length; $("btnGerMarcarAvaliados").textContent = t("cav_marcar_ger", { n: nAv }); $("btnGerMarcarAvaliados").hidden = nAv === 0; }
    $("btnGerMarcarLacunas").textContent = t("ger_marcar_lacunas", { n: nLacunas });
    $("btnGerMarcarLacunas").hidden = nLacunas === 0;
    $("btnGerExportar").hidden = !gerPasta;
    $("btnGerRamos").hidden = !gerContextoRamos();
    const naBancada = !!gerPasta && (gerPasta.chave === CQ_BANCADA || gerPasta.id === "bancada");
    $("btnGerClassificar").hidden = !(naBancada && typeof editais !== "undefined" && editais.length && gerBancadaNotas().length);
    $("btnGerMarcarTodos").hidden = gerVis.length <= 1;
    $("btnGerMarcar").hidden = false; $("btnGerLimpar").hidden = false; $("btnGerFerrMais").hidden = false;
  }
  if ($("btnGerCriar")) $("btnGerCriar").hidden = !gerCriarInfo();
  /* trocou de pasta (ou de modo): o painel de criar era de outro tópico */
  if (gerCriar && (!gerCriarInfo() || gerCriarInfo().chave !== gerCriar.chave)) gerCriarFechar();
  const pastaVazia = !!(gerPasta && gerPasta.chave && !gerNotas.some((n) => n.chave === gerPasta.chave));
  if (pastaVazia) {
    cx.append(gerEl("p", "nota", t("ger_pasta_vazia")));
    const info = gerPastaInfo(gerPasta.chave);
    if (info && info.disciplina && info.topico) {
      const bc = gerEl("button", "btn-min btn-min-ok", t("hor_criar")); bc.type = "button";
      /* (v18.37.0) criar AQUI, sem sair da Biblioteca */
      bc.onclick = () => gerCriarAbrir();
      cx.append(bc);
    }
  }
  else if (gerNotas.length && !gerVis.length) cx.append(gerEl("p", "nota", t("ger_nenhum")));
  gerVis.slice(0, gerMostrando).forEach((idx, pos) => {
    const n = gerNotas[idx];
    const lin = gerEl("div", "ger-item ger-tp-" + (n.card.kind === "cloze" ? "cloze" : (n.card.kind === "mc" ? "mc" : "basic")) + (pos === gerFoco ? " ger-foco" : ""));
    const corpo = gerEl("div", "ger-corpo");
    corpo.append(gerEl("div", "ger-f", cqTrecho(cqRevelado(n.card), 140)));
    corpo.append(gerEl("div", "ger-v", cqTrecho(n.card.back, 120)));
    const onde = gerEl("div", "cq-onde");
    const tp = n.card.kind === "cloze" ? "cloze" : (n.card.kind === "mc" ? "mc" : "basic");
    onde.append(gerEl("span", "ger-tipo ger-tipo-" + tp, t("ger_tipo_" + tp)), ceSelo(ceNivel(n.card)));
    /* (19.240.0) a SUA avaliação do cartão (feita no estudo), à parte do nível automático */
    try { const av = typeof cavDe === "function" ? cavDe(n) : null; if (av) { const s = gerEl("span", "ger-cav", t("cav_selo_curto", { m: cavMotivosTxt(av) }) + (cavEhFora(av) ? " · " + t("cav_fora_curto") : "")); s.title = (av.obs ? av.obs + " — " : "") + (cavEhFora(av) ? t("cav_fora_tip") : t("cav_selo_tip")); onde.append(s); } } catch (e) {}
    /* (19.181.0) o aviso do mapa: este cartão toca num galho marcado como errado/duvidoso ou a corrigir */
    try {
      const pr = typeof mmCartaoProblemas === "function" ? mmCartaoProblemas(n) : [];
      if (pr.length) {
        const s = gerEl("span", "ger-mm-aviso", t("mmc_selo"));
        s.title = pr.map((x) => t("mmc_tipo_" + x.tipo) + " «" + x.label + "»" + (x.nota ? " — " + x.nota : "")).join("\n");
        onde.append(s);
      }
    } catch (e) {}
    /* dentro de UM tópico o "onde" é sempre o mesmo: só aparece quando a lista mistura pastas */
    if (!(gerPasta && gerPasta.chave)) onde.append(gerEl("span", "ger-onde-lin", [n.disciplina, n.topico].filter(Boolean).join(" · ")));
    corpo.append(onde);
    if (exportando) {
      /* modo exportação: marcar é na árvore, por pasta inteira; aqui cada cartão se arrasta SOZINHO para outra pasta */
      const chaveCartao = pacChaveCartao(n);
      const mov = gerCartaoMoverParaExport.get(chaveCartao);
      if (mov) {
        corpo.append(gerEl("div", "pac-caminho pac-caminho-movido", [mov.edital, mov.disciplina, mov.topico].filter(Boolean).join(" › ")));
        const des = gerEl("button", "pac-desfazer-mov", t("pac_desfazer_move"));
        des.type = "button";
        des.title = t("ger_tip_desfazer_cartao_exp");
        des.onclick = (ev) => { if (ev) { ev.preventDefault && ev.preventDefault(); ev.stopPropagation && ev.stopPropagation(); } gerCartaoMoverParaExport.delete(chaveCartao); gerPintarArvore(); gerPintarLista(); gerPintarPrevia(); };
        corpo.append(des);
      }
      const cor = gerCorExport.get(chaveCartao);
      if (cor) lin.className += " ger-cor-" + cor;
      const cores = gerEl("div", "ger-cores");
      GR_CORES.forEach((c) => {
        const bol = gerEl("button", "ger-cor-bol gr-" + c.id + (cor === c.id ? " sel" : ""));
        bol.type = "button";
        bol.title = t("ger_tip_cor_marcar", { c: t(c.i18n) });
        bol.setAttribute("aria-pressed", cor === c.id ? "true" : "false");
        bol.onclick = (ev) => {
          if (ev && ev.stopPropagation) ev.stopPropagation();
          gerCorExport.get(chaveCartao) === c.id ? gerCorExport.delete(chaveCartao) : gerCorExport.set(chaveCartao, c.id);
          gerPintarLista();
        };
        cores.append(bol);
      });
      corpo.append(cores);
      lin.append(corpo);
      lin.draggable = true;
      lin.ondragstart = (ev) => gerIniciarArrastoCartaoExport(ev, n);
      lin.ondragend = gerFimArrastoExport;
    } else {
      const ck = gerEl("input"); ck.type = "checkbox"; ck.checked = gerSel.has(pos);
      ck.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); };
      ck.onchange = () => { ck.checked ? gerSel.add(pos) : gerSel.delete(pos); gerPintarAcoes(); };
      ck.title = t("ger_tip_caixa");
      lin.append(ck, corpo);
      lin.draggable = true;
      /* (v18.71.0) com o dedo segurando o cartão, o arrastar NATIVO do navegador (que o celular e o Windows com tela de
       * toque também iniciam ao segurar) não pode começar: ele mandava "cancelar" ao arrasto do dedo, o cartão "na mão"
       * se perdia, e soltar na pasta não fazia nada — sem aviso */
      lin.ondragstart = (ev) => { if (gerToque) { if (ev && ev.preventDefault) ev.preventDefault(); return; } gerIniciarArrasto(ev, pos); };
      lin.ondragend = () => { if (!gerToque) gerFimArrasto(); };
      /* (v18.70.0) com o dedo: segurar um instante pega o cartão; deslizar até a pasta; soltar */
      lin.onpointerdown = (ev) => gerToqueInicio(ev, pos, lin);
      lin.oncontextmenu = (ev) => { if (gerToque && ev && ev.preventDefault) ev.preventDefault(); };
    }
    lin.onclick = () => { gerFoco = pos; gerEditando = false; gerPintar(); if (gerEhCelular()) gerVista("previa"); };
    lin.title = t(exportando ? "ger_tip_arrastar_cartao_exp" : "ger_tip_linha");
    cx.append(lin);
  });
  $("btnGerMais").hidden = gerVis.length <= gerMostrando;
}

function gerPintarPrevia() {
  if (gerModo === "exportar") {
    $("btnGerAbaPrevia").textContent = t("ger_aba_pacote");
    $("gerExpCx").hidden = false;
    $("gerPrevia").hidden = true;
    $("gerPreAcoes").hidden = true;
    $("gerEditorCx").hidden = true;
    gerPintarExport();
    return;
  }
  $("btnGerAbaPrevia").textContent = t("ger_aba_previa");
  $("gerExpCx").hidden = true;
  const cx = $("gerPrevia");
  cx.hidden = false;
  cx.innerHTML = "";
  const idx = gerFoco >= 0 ? gerVis[gerFoco] : undefined;
  const n = idx === undefined ? null : gerNotas[idx];
  $("gerEditorCx").hidden = !(n && gerEditando);
  $("gerPreAcoes").hidden = !n;
  if (!n) { cx.append(gerEl("p", "nota", t("ger_previa_vazia"))); return; }
  try { renderCartaoEstilizado(cx, n.card, true, { estudo: false, tituloPadrao: n.topico || "" }); } catch (e) { cx.append(gerEl("pre", "", cardToLine(n.card))); }
  /* as citações de lei do cartão viram links, como no resumo (v18.27.0) */
  if (typeof citLigarEm === "function" && typeof estcCitBase === "function") {
    const base = estcCitBase(n);
    base.aoVoltar = () => { try { if ($("dlgGerCartoes") && $("dlgGerCartoes").open) gerPintarPrevia(); } catch (e) {} };
    try { citLigarEm(cx, base); } catch (e) {}
    /* corrigir um vínculo errado e ligar à mão o que a leitura automática não achou — a mesma ferramenta das
     * questões e do resumo, aqui na prévia da Biblioteca (v19.31.0) */
    if (typeof citVincBarra === "function") {
      const barra = citVincBarra(base, () => cx, (typeof base.textoTodo === "function" ? base.textoTodo() : ""));
      if (barra) cx.append(barra);
    }
  }
  const def = ceDefeitos(n.card);
  const nivel = gerEl("div", "cq-onde");
  nivel.append(ceSelo(ceNivel(n.card)));
  if (def.length) nivel.append(document.createTextNode(" " + t("ce_falta", { x: def.map((d) => t("ce_def_" + d)).join(" · ") })));
  cx.append(nivel);
  /* (19.240.0) a SUA avaliação: o motivo, a observação e "tirar a marca" */
  try {
    const av = typeof cavDe === "function" ? cavDe(n) : null;
    if (av) {
      const box = gerEl("div", "ger-cav-prev");
      box.append(gerEl("span", "ger-cav", t("cav_selo_curto", { m: cavMotivosTxt(av) })));
      /* (19.244.0) marcado como errado: fora da agenda até ser corrigido */
      if (cavEhFora(av)) { const f = gerEl("span", "ger-cav-fora", t("cav_fora")); f.id = "gerCavFora"; f.title = t("cav_fora_tip"); box.append(f); }
      if (av.obs) box.append(gerEl("span", "ger-cav-obs", "“" + av.obs + "”"));
      const b = gerEl("button", "btn-min", t("cav_tirar")); b.type = "button"; b.id = "btnGerCavTirar"; b.title = t("cav_tirar_tip");
      b.onclick = () => { cavTirar(n); try { gerPintar(); } catch (e) {} };
      box.append(b);
      cx.append(box);
    }
  } catch (e) {}
}

/* Duas barras: com NADA marcado, um rodapé fino (total e desfazer); com cartões marcados, a barra
 * de ações sobe (mover, apagar, elevar). Antes o seletor de destino ocupava o rodapé o tempo todo. */
function gerPintarAcoes() {
  /* modo exportação: nenhuma ação REAL (mover/apagar/editar) pode disparar — marcar aqui só escolhe
   * o que entra no pacote (gerSelExport), não mexe em gerSel. */
  const k = gerModo === "exportar" ? 0 : gerSel.size;
  $("gerSel").textContent = t("ger_sel", { n: k });
  ["btnGerApagar", "btnGerMover", "btnGerMelhorar"].forEach((id) => { $(id).disabled = !k; });
  $("btnGerMelhorar").textContent = k > CE_LIM.lote ? t("ger_elevar_de", { n: CE_LIM.lote, k }) : t("ger_elevar", { n: k });
  $("gerAcoes").hidden = !k;
  $("gerTotal").textContent = t("ger_total", { n: gerNotas.length });
  $("btnGerEditar").disabled = gerModo === "exportar" || gerFoco < 0;
  $("btnGerPreApagar").disabled = gerModo === "exportar" || gerFoco < 0;
  if ($("btnGerPrevMover")) $("btnGerPrevMover").disabled = gerModo === "exportar" || gerFoco < 0;
  if (gerModo === "exportar") { try { $("btnGerEstudar").hidden = true; } catch (e) {} }
  else if (typeof estcRotulo === "function") estcRotulo();
  const tem = gerTemRecibo();
  $("btnGerDesfazer").hidden = !tem;
  if (!tem) $("btnGerMsgDesfazer").hidden = true;
  if (!k) gerFecharDestinos();
}

/* O aviso do que acabou de acontecer, com "desfazer" ao lado (a mesma última ação do rodapé). */
function gerAviso(texto, comDesfazer) {
  $("gerMsg").textContent = texto || "";
  $("gerMsgCx").hidden = !texto;
  $("btnGerMsgDesfazer").hidden = !(comDesfazer && gerTemRecibo());
}

/* ---- destino: um seletor com busca (o <select> nativo estourava a tela) ---- */
function gerDestinosLista() {
  const banca = { ch: CQ_BANCADA, nome: [t("cq_bancada_disc"), t("cq_bancada_top")].join(" › ") };
  if (gerAgrupar === "edital") {
    const out = [banca];
    gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => {
      if (r.tipo === "bancada") return;
      r.filhos.forEach((d) => d.filhos.forEach((tp) => {
        out.push({ ch: tp.chave, concurso: r.tipo === "edital" ? r.concurso : undefined,
          nome: (r.tipo === "edital" ? [r.nome, d.nome, tp.topico] : [d.nome, tp.topico]).join(" › ") });
      }));
    });
    return out;
  }
  const vivos = Object.keys(matResumos).map((ch) => ({ ch, r: matResumos[ch] })).filter((x) => x.r && (x.r.disciplina || x.r.topico));
  const tem = new Set(vivos.map((x) => x.ch));
  gerPastasCriadas().forEach((p) => { if (!tem.has(p.chave)) vivos.push({ ch: p.chave, r: { disciplina: p.disciplina, topico: p.topico } }); });
  return [banca].concat(vivos
    .sort((a, b) => String((a.r.disciplina || "") + (a.r.topico || "")).localeCompare(String((b.r.disciplina || "") + (b.r.topico || "")), "pt"))
    .map((x) => ({ ch: x.ch, nome: [x.r.disciplina, x.r.topico].filter(Boolean).join(" › ") })));
}
function gerNomeDestino(ch, concurso) {
  const l = gerDestinosLista();
  const d = l.find((x) => x.ch === ch && (concurso === undefined || x.concurso === concurso)) || l.find((x) => x.ch === ch);
  return d ? d.nome : String(ch);
}

function gerFecharDestinos() {
  const p = $("gerPop");
  if (p) p.hidden = true;
}

function gerPintarDestinosLista() {
  const q = cqNormal($("gerPopBusca").value || "");
  const cx = $("gerPopLista");
  cx.innerHTML = "";
  const itens = gerDestinosLista().filter((d) => !q || cqNormal(d.nome).indexOf(q) >= 0);
  if (!itens.length) cx.append(gerEl("p", "nota", t("ger_pop_vazio")));
  itens.slice(0, 80).forEach((d) => {
    const b = gerEl("div", "ger-pop-item", d.nome);
    b.setAttribute("role", "option");
    b.title = t("ger_tip_destino", { d: d.nome });
    b.onclick = () => gerEscolherDestino(d.ch, d.concurso);
    cx.append(b);
  });
  if (itens.length > 80) cx.append(gerEl("p", "nota", t("ger_pop_mais", { n: itens.length - 80 })));
  return itens;
}

function gerAbrirDestinos() {
  if (!gerSel.size) return;
  const p = $("gerPop");
  if (!p.hidden) { gerFecharDestinos(); return; }
  $("gerPopBusca").value = "";
  gerPintarDestinosLista();
  p.hidden = false;
  try { $("gerPopBusca").focus(); } catch (e) {}
}

/* Escolheu o destino na lista: já pergunta e move. */
function gerEscolherDestino(ch, concurso) {
  $("gerDestino").value = ch;
  gerDestinoConcurso = concurso;
  gerFecharDestinos();
  return gerAcaoMover();
}

function gerPintarDestinos() {
  const sel = $("gerDestino");
  sel.innerHTML = "";
  gerDestinosLista().forEach((x) => {
    const o = document.createElement("option");
    o.value = x.ch; o.textContent = x.nome;
    sel.append(o);
  });
}

/* ---- AS ABAS DO TELEFONE (pastas / cartões / prévia): só valem em tela estreita; em tela larga as três colunas seguem lado a lado ---- */
let gerVistaAtual = "pastas", gerVistaPasta = "null", gerCelularForcado = null;
function gerEhCelular() {
  if (gerCelularForcado !== null) return gerCelularForcado;
  try { return !!(typeof window !== "undefined" && window.matchMedia && window.matchMedia("(max-width:760px)").matches); } catch (e) { return false; }
}
function gerVista(v) {
  if (["pastas", "cartoes", "previa"].indexOf(v) < 0) return gerVistaAtual;
  gerVistaAtual = v;
  const dlg = $("dlgGerCartoes");
  if (dlg && dlg.classList) {
    ["pastas", "cartoes", "previa"].forEach((x) => dlg.classList.toggle("ger-v-" + x, x === v));
  }
  [["btnGerAbaPastas", "pastas"], ["btnGerAbaCartoes", "cartoes"], ["btnGerAbaPrevia", "previa"]].forEach(([id, x]) => {
    const b = $(id); if (b) b.setAttribute("aria-selected", x === v ? "true" : "false");
  });
  return v;
}
/* escolher uma pasta leva aos cartões (só no telefone); tocar num cartão leva à prévia (no clique do próprio cartão) */
function gerVistaDecidir() {
  const ab = $("btnGerAbaCartoes");
  if (ab) ab.textContent = t("ger_aba_cartoes", { n: gerVis.length });
  const chave = JSON.stringify(gerPasta || null);
  const mudouPasta = chave !== gerVistaPasta;
  gerVistaPasta = chave;
  if (!gerEhCelular()) return;
  if (mudouPasta && gerPasta) gerVista("cartoes");
}
function gerPintar() { gerPintarArvore(); gerPintarLista(); gerPintarPrevia(); gerPintarAcoes(); gerVistaDecidir(); }

function gerMarcados() { return [...gerSel].sort((a, b) => a - b).map((pos) => gerNotas[gerVis[pos]]).filter(Boolean); }

async function gerAcaoApagar(lista) {
  const ms = Array.isArray(lista) ? lista : gerMarcados();
  if (!ms.length) return;
  if (!(await uiConfirm(t("ger_conf_apagar", { n: ms.length })))) return;
  const r = gerApagar(ms);
  gerCalcular(); gerPintarDestinos(); gerPintar();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_feito_apagar", { n: r.apagados, m: r.naoAchou }), true);
}

/* o botão "lixeira" da prévia: só o cartão aberto */
function gerAcaoApagarAberto() {
  const idx = gerFoco >= 0 ? gerVis[gerFoco] : undefined;
  if (idx === undefined) return Promise.resolve();
  return gerAcaoApagar([gerNotas[idx]]);
}

/* Mover {ms} para {dest}: mostra o que vai acontecer (quantos vão, quantos o destino já tem) e só
 * move se você confirmar. É o que o botão "Mover para…" e o arrastar-e-soltar chamam. */
async function gerConfirmarMover(ms, dest, concurso, aoMover) {
  if (!ms || !ms.length || !dest) return;
  const prev = gerPrevisaoMover(ms, dest);
  if (!prev.validos.length) { gerAviso(t("ger_mover_mesmo"), false); return; }
  const msg = t("ger_conf_mover", { n: prev.validos.length, d: gerNomeDestino(dest, concurso) })
    + (prev.repetidos ? "\n\n" + t("ger_conf_mover_rep", { r: prev.repetidos }) : "");
  if (!(await uiConfirm(msg))) return;
  const r = gerMover(prev.validos, dest, concurso);
  gerCalcular(); gerPintar();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_feito_mover", { n: r.movidos, m: r.repetidos, k: r.naoAchou }), true);
  /* (19.45.0) quem pediu de fora da lista (o player de estudo) segue de onde estava */
  if (typeof aoMover === "function") { try { aoMover(r); } catch (e) {} }
}

async function gerAcaoMover() {
  return gerConfirmarMover(gerMarcados(), $("gerDestino").value, gerDestinoConcurso);
}

/* ---- arrastar e soltar (mouse) ----
 * Arrastar um cartão MARCADO leva todos os marcados; um não marcado leva só ele. Soltar numa pasta da
 * árvore pergunta e move (o mesmo mover do botão, com o mesmo desfazer). Em tela de toque o navegador
 * não arrasta: lá vale o botão "Mover para…". */
let gerArrasto = null, gerHoverTimer = null, gerGhost = null;

function gerNotasDoArrasto(pos) {
  if (gerSel.has(pos)) return gerMarcados();
  const n = gerNotas[gerVis[pos]];
  return n ? [n] : [];
}

function gerIniciarArrasto(ev, pos) {
  return gerComecarArrasto(ev, gerNotasDoArrasto(pos), pos);
}

/* Arrastar uma PASTA (linha da árvore) leva todos os cartões dela, com ou sem filtro na lista. */
function gerIniciarArrastoPasta(ev, chave) {
  return gerComecarArrasto(ev, gerNotas.filter((n) => n.chave === chave), -1);
}

function gerComecarArrasto(ev, ms, pos) {
  if (!ms.length) { if (ev && ev.preventDefault) ev.preventDefault(); return; }
  gerArrasto = { notas: ms, pos };
  const texto = ms.length === 1 ? t("ger_arrastando_1") : t("ger_arrastando", { n: ms.length });
  try {
    const dt = ev.dataTransfer;
    dt.effectAllowed = "move";
    dt.setData("text/plain", texto);
    /* a pílula que acompanha o ponteiro: quantos cartões estão indo */
    const g = document.createElement("div");
    g.className = "ger-ghost"; g.textContent = texto;
    document.body.append(g);
    gerGhost = g;
    if (dt.setDragImage) dt.setDragImage(g, 14, 14);
  } catch (e) {}
  try { $("dlgGerCartoes").classList.add("ger-arrastando"); } catch (e) {}
  gerPintarMarcaArrasto(true);
  gerArrastoInfo(t("ger_soltar_fora_info"), "");
}

/* as linhas que estão sendo arrastadas ficam esmaecidas */
function gerPintarMarcaArrasto(ligar) {
  const cx = $("gerLista");
  Array.from(cx.children || []).forEach((el, i) => {
    if (el.classList) el.classList.toggle("ger-indo", !!ligar && !!gerArrasto && gerArrasto.notas.some((n) => n === gerNotas[gerVis[i]]));
  });
}

function gerFimArrasto() {
  gerArrasto = null;
  if (gerHoverTimer) { clearTimeout(gerHoverTimer); gerHoverTimer = null; }
  try { if (gerGhost && gerGhost.parentNode) gerGhost.parentNode.removeChild(gerGhost); } catch (e) {}
  gerGhost = null;
  try { $("dlgGerCartoes").classList.remove("ger-arrastando"); } catch (e) {}
  gerPintarMarcaArrasto(false);
  gerArrastoInfo("", "");
  const filhos = Array.from($("gerArvore").children || []);
  filhos.forEach((el) => { if (el.classList) el.classList.remove("ger-alvo", "ger-alvo-no"); });
}

/* só é alvo uma pasta que receba ALGUM dos cartões (soltar na própria pasta não faz nada) */
function gerAlvoValido(chave) {
  return !!gerArrasto && !!chave && gerArrasto.notas.some((n) => n.chave !== chave);
}

function gerSobreAlvo(ev, chave, el, aceitaMesma) {
  if (!gerArrasto) return;
  const ok = aceitaMesma ? !!chave : gerAlvoValido(chave);
  if (ok && ev && ev.preventDefault) ev.preventDefault();    /* é o preventDefault que permite soltar */
  try { if (ev && ev.dataTransfer) ev.dataTransfer.dropEffect = ok ? "move" : "none"; } catch (e) {}
  if (el && el.classList) { el.classList.toggle("ger-alvo", ok); el.classList.toggle("ger-alvo-no", !ok); }
  /* (v18.71.0) diz, ANTES de soltar, para onde o cartão vai */
  gerArrastoInfo(ok ? t("ger_soltar_em", { d: gerNomeDaLinha(el) || gerNomeDestino(chave) }) : t("ger_ja_aqui"), ok ? "ok" : "no");
}

function gerSaiuAlvo(el) {
  if (el && el.classList) el.classList.remove("ger-alvo", "ger-alvo-no");
  if (gerArrasto) gerArrastoInfo(t("ger_soltar_fora_info"), "");
}

/* (v18.71.0) A FAIXA "SOLTAR EM: …": fixa no pé da janela durante o arrasto (dedo ou mouse), na cor do que vai
 * acontecer — verde: solta e move para ali; cinza: já está nesta pasta; âmbar: disciplina (abra e solte num tópico) */
function gerArrastoInfo(texto, tipo) {
  const el = $("gerArrastoInfo");
  if (!el) return;
  el.hidden = !texto;
  el.textContent = texto || "";
  el.className = "ger-arrasto-info" + (tipo ? " " + tipo : "");
  if (gerToque && gerToque.ghost) gerToque.ghost.textContent = (gerToque.ghostBase || gerToque.ghost.textContent) + (texto ? " → " + texto : "");
}
/* o nome de uma linha da árvore, sem a contagem e as marcas ("↳ Ramo (3) ★5" → "Ramo") */
function gerNomeDaLinha(el) {
  if (!el) return "";
  return String(el.textContent || "").replace(/^[\s▸▾↳]+/, "").replace(/\s*\(\d+\).*$/, "").trim();
}

/* Disciplina fechada não mostra os tópicos: segurando o cartão em cima dela por um instante, ela abre. */
function gerSobreDisciplina(ev, disc) {
  if (gerArrasto) gerArrastoInfo(t("ger_soltar_disc_info"), "disc");
  if (!gerArrasto || !gerFechados.has(disc)) return;
  if (ev && ev.preventDefault) ev.preventDefault();
  if (gerHoverTimer) clearTimeout(gerHoverTimer);
  gerHoverTimer = setTimeout(() => { gerHoverTimer = null; gerFechados.delete(disc); gerPintarArvore(); }, 600);
}

/* o mesmo, na visão por edital: nó fechado abre ao segurar o cartão em cima */
function gerSobreNo(ev, id) {
  if (gerArrasto) gerArrastoInfo(t("ger_soltar_disc_info"), "disc");
  if (!gerArrasto || gerAbertos.has(id)) return;
  if (ev && ev.preventDefault) ev.preventDefault();
  if (gerHoverTimer) clearTimeout(gerHoverTimer);
  gerHoverTimer = setTimeout(() => { gerHoverTimer = null; gerAbertos.add(id); gerPintarArvore(); }, 600);
}

/* soltar cartões num RAMO: liga-os a ele (os de outro tópico são movidos para o tópico do ramo) */
function gerSoltarRamo(ev, rm) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const ms = gerArrasto && gerArrasto.notas;
  gerFimArrasto();
  if (!ms) { gerAviso(t("ger_arrasto_perdido"), false); return Promise.resolve(); }
  return gerConfirmarRamo(ms, rm);
}

async function gerConfirmarRamo(ms, rm, aoMover) {
  if (!ms || !ms.length) return;
  const geral = rm.ramoId === RAM_GERAL;
  const fora = ms.filter((n) => n.chave !== rm.chave).length;
  const msg = t(geral ? "ger_conf_ramo_geral" : "ger_conf_ramo", { n: ms.length, r: rm.nome })
    + (fora ? "\n\n" + t("ger_conf_ramo_fora", { f: fora }) : "");
  if (!(await uiConfirm(msg))) return;
  const r = ramAtribuir(ms, rm.chave, geral ? "" : rm.ramoId, rm.concurso);
  gerCalcular(); gerAbrirCaminhoDe(rm.chave); gerPintar(); gerPintarDestinos();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_feito_ramo", { n: r.ligados, m: r.movidos }), true);
  if (typeof aoMover === "function") { try { aoMover(r); } catch (e) {} }
}

function gerSoltar(ev, chave, concurso) {
  if (ev && ev.preventDefault) ev.preventDefault();
  const ms = gerArrasto && gerArrasto.notas;
  gerFimArrasto();
  /* (v18.71.0) o arrasto se perdeu no caminho (o sistema o cancelou): avisa em vez de não fazer nada */
  if (!ms) { gerAviso(t("ger_arrasto_perdido"), false); return Promise.resolve(); }
  if (!chave) return Promise.resolve();
  return gerConfirmarMover(ms, chave, concurso);
}

/* =====================================================================
 * ARRASTAR COM O DEDO (v18.70.0)
 *
 * O pedido: "colocar o dedo sobre o cartão e deslizar até o local
 * desejado, tal qual as pastas do Windows" — no celular, no tablet e no
 * notebook com tela de toque. O arrastar do navegador (HTML5) só existe
 * com mouse. Aqui, com Pointer Events:
 *  · SEGURAR um instante (≈0,4 s) pega o cartão (o celular vibra) — mexer
 *    o dedo antes disso é rolar a lista, como sempre;
 *  · uma pílula acompanha o dedo; a pasta debaixo dele acende; segurar
 *    sobre uma disciplina fechada a abre; perto da borda, a árvore rola;
 *  · no celular (pastas e cartões em abas), passar sobre a aba "Pastas"
 *    abre a árvore no meio do arrasto;
 *  · SOLTAR numa pasta pergunta e move — o MESMO caminho do arrastar com
 *    mouse (os tratadores da própria linha da árvore), com o mesmo
 *    desfazer. Soltar fora de uma pasta não faz nada.
 * ===================================================================== */
const GER_TOQUE_SEGURAR = 380, GER_TOQUE_FOLGA = 10, GER_TOQUE_BORDA = 48;
let gerToque = null, gerToqueFimEm = 0;
const gerSobe = (el, f) => { for (let e = el; e; e = e.parentNode) { try { if (f(e)) return e; } catch (x) {} } return null; };
function gerToqueInicio(ev, pos, el) {
  if (!ev || ev.pointerType === "mouse" || gerModo === "exportar") return false;
  gerToqueCancelar();
  const t0 = { pos, el, x: ev.clientX, y: ev.clientY, ativo: false, alvo: null, timer: null, abaTimer: null, rolar: null, ghost: null };
  gerToque = t0;
  /* rolar a página enquanto o cartão está "na mão" estragaria o arrasto: só nesse caso o toque não rola */
  t0.bloqueia = (e) => { if (gerToque === t0 && t0.ativo && e && e.cancelable && e.preventDefault) e.preventDefault(); };
  try { el.addEventListener("touchmove", t0.bloqueia, { passive: false }); } catch (e) {}
  /* (v18.71.0) enquanto o dedo está no cartão, ele não é "arrastável" para o navegador (volta ao soltar) */
  if (el && el.draggable) { t0.voltaDraggable = true; try { el.draggable = false; } catch (e) {} }
  t0.timer = setTimeout(() => gerToquePegar(t0), GER_TOQUE_SEGURAR);
  return true;
}
function gerToquePegar(t0) {
  if (!t0 || gerToque !== t0 || t0.ativo) return false;
  const ms = gerNotasDoArrasto(t0.pos);
  if (!ms.length) { gerToqueCancelar(); return false; }
  t0.ativo = true;
  gerComecarArrasto({ dataTransfer: null, preventDefault() {} }, ms, t0.pos);
  const g = document.createElement("div");
  g.className = "ger-ghost ger-ghost-toque";
  g.textContent = (ms.length === 1 ? t("ger_arrastando_1") : t("ger_arrastando", { n: ms.length }))
    + " · " + t(gerEhCelular() && gerVistaAtual !== "pastas" ? "ger_toque_dica_cel" : "ger_toque_dica");
  try { ($("dlgGerCartoes") || document.body).append(g); } catch (e) {}
  t0.ghost = g;
  t0.ghostBase = g.textContent;
  gerArrastoInfo(t("ger_soltar_fora_info"), "");
  gerToquePosGhost(t0);
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
  try { if (typeof setInterval === "function") t0.rolar = setInterval(() => gerToqueRolar(t0), 60); } catch (e) {}
  return true;
}
function gerToquePosGhost(t0) {
  if (!t0 || !t0.ghost || !t0.ghost.style) return;
  t0.ghost.style.left = Math.round(t0.x + 14) + "px";
  t0.ghost.style.top = Math.round(t0.y - 64) + "px";   /* acima do dedo: o nome da pasta sob ele fica à vista */
}
function gerToqueMover(ev) {
  const t0 = gerToque;
  if (!t0 || !ev) return;
  const x = ev.clientX, y = ev.clientY;
  if (!t0.ativo) {
    /* mexeu antes de pegar: é rolagem, não arrasto */
    if (Math.abs(x - t0.x) > GER_TOQUE_FOLGA || Math.abs(y - t0.y) > GER_TOQUE_FOLGA) gerToqueCancelar();
    return;
  }
  if (ev.cancelable && ev.preventDefault) ev.preventDefault();
  t0.x = x; t0.y = y;
  gerToquePosGhost(t0);
  const hit = ev._alvo || (typeof document.elementFromPoint === "function" ? document.elementFromPoint(x, y) : null);
  /* celular: a aba "Pastas" abre a árvore no meio do arrasto */
  const aba = gerSobe(hit, (e) => e.id === "btnGerAbaPastas");
  if (aba && gerVistaAtual !== "pastas") {
    if (!t0.abaTimer) t0.abaTimer = setTimeout(() => { t0.abaTimer = null; if (gerToque === t0) gerVista("pastas"); }, 450);
  } else if (!aba && t0.abaTimer) { clearTimeout(t0.abaTimer); t0.abaTimer = null; }
  const row = gerSobe(hit, (e) => /(^|\s)ger-pasta(\s|$)/.test(String(e.className || "")));
  if (row !== t0.alvo) {
    try { if (t0.alvo && t0.alvo.ondragleave) t0.alvo.ondragleave({}); } catch (e) {}
    t0.alvo = row;
    if (!row) gerArrastoInfo(t("ger_soltar_fora_info"), "");
  }
  try { if (row && row.ondragover) row.ondragover({ preventDefault() {}, dataTransfer: null }); } catch (e) {}
}
/* perto da borda de cima ou de baixo da árvore, ela rola sozinha */
function gerToqueRolar(t0) {
  if (!t0 || !t0.ativo || gerToque !== t0) return;
  const col = $("gerArvore") && $("gerArvore").parentNode;
  if (!col || !col.getBoundingClientRect) return;
  const r = col.getBoundingClientRect();
  if (!r || !r.height || t0.x < r.left || t0.x > r.right) return;
  if (t0.y < r.top + GER_TOQUE_BORDA) col.scrollTop -= 14;
  else if (t0.y > r.bottom - GER_TOQUE_BORDA) col.scrollTop += 14;
}
function gerToqueLimpar(t0) {
  if (!t0) return;
  if (t0.timer) clearTimeout(t0.timer);
  if (t0.abaTimer) clearTimeout(t0.abaTimer);
  try { if (t0.rolar) clearInterval(t0.rolar); } catch (e) {}
  try { t0.el.removeEventListener("touchmove", t0.bloqueia); } catch (e) {}
  if (t0.voltaDraggable) { try { t0.el.draggable = true; } catch (e) {} }
  try { if (t0.ghost && t0.ghost.parentNode) t0.ghost.parentNode.removeChild(t0.ghost); } catch (e) {}
}
function gerToqueFim(ev) {
  const t0 = gerToque;
  if (!t0) return null;
  gerToque = null;
  gerToqueLimpar(t0);
  if (!t0.ativo) return null;
  gerToqueFimEm = Date.now();
  if (ev && ev.preventDefault) ev.preventDefault();
  const alvo = t0.alvo;
  try { if (alvo && alvo.ondragleave) alvo.ondragleave({}); } catch (e) {}
  if (alvo && alvo.ondrop) return alvo.ondrop({ preventDefault() {}, dataTransfer: null });
  gerFimArrasto();
  /* (v18.71.0) soltou numa disciplina/edital (que não recebe cartão) ou fora das pastas: diz o que fazer */
  gerAviso(t(alvo ? "ger_soltar_disc" : "ger_soltar_fora"), false);
  return null;
}
function gerToqueCancelar() {
  const t0 = gerToque;
  if (!t0) return;
  gerToque = null;
  gerToqueLimpar(t0);
  if (t0.ativo) gerFimArrasto();
}

/* =====================================================================
 * MOVER PELA PRÉVIA, E A JANELA DE DESTINO (v18.70.0)
 *
 * Vendo um cartão, "📁 mover para…" abre uma janela com as pastas (os
 * últimos destinos em cima, busca, itens grandes para o dedo); escolher a
 * pasta PERGUNTA antes ("Mover 1 cartão para …?") e move — o mesmo mover
 * de sempre, com desfazer.
 * ===================================================================== */
const GER_CHAVE_DEST_RECENTES = "eac_ger_dest_recentes";
let gerDestNotas = null;
let gerDestAoMover = null;   /* (19.45.0) o que fazer depois de mover (o player de estudo continua) */
function gerDestRecentes() {
  try { const v = JSON.parse(localStorage.getItem(GER_CHAVE_DEST_RECENTES) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function gerDestLembrar(ch, concurso, ramo) {
  const l = gerDestRecentes().filter((x) => !(x.ch === ch && (x.concurso || "") === (concurso || "") && (x.ramo || "") === (ramo || "")));
  l.unshift({ ch, concurso: concurso || "", ramo: ramo || "" });
  try { localStorage.setItem(GER_CHAVE_DEST_RECENTES, JSON.stringify(l.slice(0, 5))); } catch (e) {}
}
/* =====================================================================
 * (19.46.0) A JANELA "MOVER PARA…" COM A HIERARQUIA À VISTA
 *
 * O relato: "não fica clara a hierarquia entre pastas e tópicos; não dá para reorganizar por edital; deve priorizar
 * os editais mais próximos". A lista era uma tira só — cada tópico repetindo "Edital › Disciplina" em letra miúda,
 * os ramos sempre abertos com o mesmo peso dos tópicos, a Bancada no meio e tudo em ordem alfabética. Agora:
 *  · FICHAS DE EDITAL no topo, pela prova mais próxima ("prova em 32 dias"); sem data depois; prova passada por
 *    último, esmaecida. Vem marcado o edital do cartão (ou o da prova mais próxima); "todos" mostra cada edital
 *    com o seu cabeçalho;
 *  · a DISCIPLINA é um cabeçalho que abre e fecha, preso no topo enquanto a lista rola (a do cartão já vem aberta);
 *    o TÓPICO é a linha que se escolhe; os RAMOS ficam recolhidos num "▸ 4 ramos" (abertos só no tópico do cartão);
 *  · "Últimos destinos" em cima; a busca filtra tópico, disciplina e ramo e abre o que achou;
 *  · a Bancada saiu da lista: é um botão no rodapé;
 *  · setas ↑↓ andam pelas opções; Enter escolhe.
 * ===================================================================== */
let gerDestEd = "";              /* a ficha marcada: id do edital, "*" (todos) */
let gerDestAbertas = new Set();  /* disciplinas abertas (id do nó) */
let gerDestRamosAb = new Set();  /* tópicos com os ramos à mostra (raiz|chave) */
let gerDestModelo = null;        /* as raízes (editais e "sem edital"), lidas uma vez por abertura */

function gerDestRaizes() {
  let roots = [];
  try { roots = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots; } catch (e) { roots = []; }
  const eds = roots.filter((r) => r.tipo === "edital");
  eds.forEach((r) => { if (!r.sit) r.sit = { grupo: "sem_data", dias: null }; });
  eds.sort((a, b) => { const ka = gerChaveProva(a.sit), kb = gerChaveProva(b.sit); return (ka[0] - kb[0]) || (ka[1] - kb[1]) || ((a.cad || 0) - (b.cad || 0)); });
  return eds.concat(roots.filter((r) => r.tipo === "sem"));
}

/* "prova em 32 dias" · "prova hoje" · "prova há 10 dias" · "sem data" · "" (sem edital) */
function gerDestProvaTxt(r) {
  if (r.tipo !== "edital") return "";
  const sit = r.sit || {};
  if (sit.dias === 0) return t("ger_dest_prova_hoje");
  if (sit.dias !== null && sit.dias !== undefined) return t("ger_dest_prova_em", { n: sit.dias });
  if (sit.grupo === "encerrado") return t("ger_dest_prova_foi", { n: sit.desde || 0 });
  return t("ger_dest_prova_sem");
}

function gerDestAbrir(notas, opc) {
  const ms = (notas || []).filter(Boolean);
  if (!ms.length || !$("dlgGerDestino")) return false;
  gerDestNotas = ms;
  gerDestAoMover = (opc && opc.aoMover) || null;
  $("gerDestTit").textContent = ms.length === 1 ? t("ger_dest_tit_1") : t("ger_dest_tit", { n: ms.length });
  const de = [...new Set(ms.map((n) => n.chave))];
  $("gerDestDe").textContent = t("ger_dest_de", { d: de.length === 1 ? gerNomeDestino(de[0]) : t("ger_dest_varias", { n: de.length }) });
  $("gerDestBusca").value = "";
  gerDestModelo = gerDestRaizes();
  /* o ponto de partida: o edital do cartão (o de prova mais próxima, se ele está em vários) e a disciplina dele aberta */
  const aqui = new Set(de);
  /* o tópico pode estar em dois editais (o mesmo "Receita Pública"): vale o edital gravado no tópico, se houver */
  const concDe = cqNormal(((matResumos[de[0]] || {}).concurso) || "");
  const temCh = (r) => r.tipo === "edital" && de.some((ch) => r.chaves && r.chaves.has(ch));
  const mesmoNome = (r) => { const x = cqNormal(r.concurso || ""); return !!concDe && !!x && (x === concDe || x.indexOf(concDe) === 0 || concDe.indexOf(x) === 0); };
  const dono = gerDestModelo.find((r) => temCh(r) && mesmoNome(r)) || gerDestModelo.find(temCh);
  const primeiro = gerDestModelo.find((r) => r.tipo === "edital");
  gerDestEd = dono ? dono.id : primeiro ? primeiro.id : "*";
  gerDestAbertas = new Set();
  gerDestRamosAb = new Set();
  gerDestModelo.forEach((r) => (r.filhos || []).forEach((d) => (d.filhos || []).forEach((tp) => {
    if (aqui.has(tp.chave)) { gerDestAbertas.add(d.id); gerDestRamosAb.add(r.id + "|" + tp.chave); }
  })));
  /* nada aberto (cartão da Bancada): abre a 1ª disciplina do edital marcado */
  if (!gerDestAbertas.size) {
    const r0 = gerDestModelo.find((r) => r.id === gerDestEd) || gerDestModelo[0];
    if (r0 && r0.filhos && r0.filhos[0]) gerDestAbertas.add(r0.filhos[0].id);
  }
  gerDestPintar();
  abrirModal("dlgGerDestino");
  try { $("gerDestBusca").focus(); } catch (e) {}
  return true;
}
/* (v18.72.0) os destinos da janela: os tópicos de sempre e, debaixo de cada um, os RAMOS dele (do plano do edital) —
 * mover direto para um ramo, sem arrastar até a linha dele */
function gerDestinosComRamos() {
  const base = gerDestinosLista();
  const ramosDe = new Map();
  try {
    gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => (r.filhos || []).forEach((d) => (d.filhos || []).forEach((tp) => {
      if (tp.ramos && tp.ramos.length) ramosDe.set(tp.chave + "|" + (r.tipo === "edital" ? r.concurso || "" : ""), tp.ramos);
    })));
  } catch (e) {}
  const out = [];
  base.forEach((d) => {
    out.push(d);
    const rs = ramosDe.get(d.ch + "|" + (d.concurso || "")) || ramosDe.get(d.ch + "|");
    (rs || []).forEach((rm) => out.push({ ch: d.ch, concurso: d.concurso, nome: d.nome + " › ↳ " + rm.nome, ramo: rm }));
  });
  return out;
}

/* as fichas dos editais (só quando há mais de uma raiz para escolher) */
function gerDestPintarFichas() {
  const cx = $("gerDestEds");
  if (!cx) return;
  cx.innerHTML = "";
  const rs = gerDestModelo || [];
  cx.hidden = rs.length < 2;
  if (cx.hidden) return;
  const ficha = (id, nome, sub, cls) => {
    const b = gerEl("button", "ger-dest-ed" + (cls ? " " + cls : "") + (gerDestEd === id ? " sel" : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", gerDestEd === id ? "true" : "false");
    b.append(gerEl("span", "ger-dest-ed-nome", nome));
    if (sub) b.append(gerEl("span", "ger-dest-ed-sub", sub));
    b.onclick = () => { gerDestEd = id; gerDestPintar(); };
    cx.append(b);
  };
  rs.forEach((r) => ficha(r.id, r.nome, gerDestProvaTxt(r),
    r.tipo !== "edital" ? "ger-dest-ed-sem" : r.sit && r.sit.grupo === "encerrado" ? "ger-dest-ed-passou" : r.sit && r.sit.dias !== null && r.sit.dias !== undefined ? "ger-dest-ed-prox" : ""));
  ficha("*", t("ger_dest_todos"), "", "ger-dest-ed-todos");
}

function gerDestPintar() {
  const cx = $("gerDestLista");
  if (!cx) return [];
  if (!gerDestModelo) gerDestModelo = gerDestRaizes();
  gerDestPintarFichas();
  cx.innerHTML = "";
  const q = cqNormal($("gerDestBusca").value || "");
  const aqui = new Set((gerDestNotas || []).map((n) => n.chave));
  const todosAqui = (ch) => aqui.size === 1 && aqui.has(ch);
  const saida = [];
  let nItem = 0;
  const item = (d, pre, comCaminho) => {
    const aquiMesmo = !d.ramo && todosAqui(d.ch);
    const b = gerEl("button", "ger-dest-item" + (d.ramo ? " ger-dest-ramo" : "") + (aquiMesmo ? " ger-dest-aqui" : ""));
    b.type = "button";
    b.id = pre === "gerDestRec_" ? pre + d.i : pre + (nItem++);
    if (comCaminho && d.cam) b.append(gerEl("span", "ger-dest-cam", d.cam));
    const nome = gerEl("span", "ger-dest-nome", (d.ramo ? "↳ " + d.ramo.nome : d.nome) + (aquiMesmo ? " — " + t("ger_dest_aqui") : ""));
    b.append(nome);
    if (d.total !== undefined && !d.ramo) b.append(gerEl("span", "ger-dest-n", t(d.total === 1 ? "ger_dest_n_1" : "ger_dest_n", { n: d.total })));
    if (d.ramo) b.title = t("ger_dest_ramo_tip", { r: d.ramo.nome });
    b.disabled = aquiMesmo;
    b.onclick = () => (d.ramo ? gerDestEscolherRamo(d.ramo) : gerDestEscolher(d.ch, d.concurso));
    saida.push(d);
    return b;
  };
  const conc = (r) => (r.tipo === "edital" ? r.concurso : undefined);

  /* 1. os últimos destinos (sem busca) */
  if (!q) {
    const rec = [];
    gerDestRecentes().forEach((x, i) => {
      for (const r of gerDestModelo) {
        if (r.tipo === "edital" && (x.concurso || "") !== (r.concurso || "")) continue;
        for (const dsc of r.filhos || []) {
          const tp = (dsc.filhos || []).find((y) => y.chave === x.ch);
          if (!tp) continue;
          const rm = x.ramo ? (tp.ramos || []).find((z) => z.ramoId === x.ramo) : null;
          if (x.ramo && !rm) continue;
          rec.push({ i: rec.length, ch: tp.chave, concurso: conc(r), nome: tp.topico, ramo: rm, total: tp.total, cam: [r.tipo === "edital" ? r.nome : "", dsc.nome].concat(rm ? [tp.topico] : []).filter(Boolean).join(" › ") });
          return;
        }
      }
    });
    if (rec.length) {
      cx.append(gerEl("p", "ger-dest-sec", t("ger_dest_recentes")));
      rec.slice(0, 3).forEach((d) => cx.append(item(d, "gerDestRec_", true)));
    }
  }

  /* 2. as raízes no escopo da ficha: disciplina (cabeçalho que abre e fecha) › tópico › ramos */
  const rs = (gerDestModelo || []).filter((r) => gerDestEd === "*" || r.id === gerDestEd || (gerDestModelo.length < 2));
  const casa = (x) => !q || cqNormal(x).indexOf(q) >= 0;
  let algum = false;
  rs.forEach((r) => {
    const blocos = [];
    (r.filhos || []).forEach((dsc) => {
      const discCasa = q && casa(dsc.nome);
      const tops = (dsc.filhos || []).map((tp) => {
        const ramos = (tp.ramos || []).filter((rm) => rm.ramoId !== RAM_GERAL);
        const rCasa = q ? ramos.filter((rm) => casa(rm.nome)) : [];
        const ok = !q || discCasa || casa(tp.topico) || rCasa.length;
        return ok ? { tp, ramos, rCasa } : null;
      }).filter(Boolean);
      if (tops.length) blocos.push({ dsc, tops });
    });
    if (!blocos.length) return;
    algum = true;
    if (gerDestEd === "*" && rs.length > 1) {
      const h = gerEl("p", "ger-dest-sec ger-dest-raiz", r.nome);
      const pv = gerDestProvaTxt(r);
      if (pv) h.append(gerEl("span", "ger-dest-ed-sub", " · " + pv));
      cx.append(h);
    }
    blocos.forEach(({ dsc, tops }) => {
      const aberta = !!q || gerDestAbertas.has(dsc.id);
      const cab = gerEl("button", "ger-dest-disc" + (aberta ? " aberta" : ""));
      cab.type = "button";
      cab.setAttribute("aria-expanded", aberta ? "true" : "false");
      cab.append(gerEl("span", "ger-dest-disc-seta", aberta ? "▾" : "▸"), gerEl("span", "ger-dest-disc-nome", dsc.nome),
        gerEl("span", "ger-dest-n", t(tops.length === 1 ? "ger_dest_ntop_1" : "ger_dest_ntop", { n: tops.length })));
      cab.onclick = () => { if (gerDestAbertas.has(dsc.id)) gerDestAbertas.delete(dsc.id); else gerDestAbertas.add(dsc.id); gerDestPintar(); };
      cx.append(cab);
      if (!aberta) return;
      tops.forEach(({ tp, ramos, rCasa }) => {
        const linha = gerEl("div", "ger-dest-top");
        linha.append(item({ ch: tp.chave, concurso: conc(r), nome: tp.topico, total: tp.total }, "gerDestItem_"));
        const kR = r.id + "|" + tp.chave;
        const abertos = ramos.length && (gerDestRamosAb.has(kR) || rCasa.length);
        if (ramos.length) {
          const bt = gerEl("button", "ger-dest-ramos-bt", (abertos ? "▾ " : "▸ ") + t(ramos.length === 1 ? "ger_dest_nramos_1" : "ger_dest_nramos", { n: ramos.length }));
          bt.type = "button";
          bt.setAttribute("aria-expanded", abertos ? "true" : "false");
          bt.title = t("ger_dest_ramos_tip", { t: tp.topico });
          bt.onclick = () => { if (gerDestRamosAb.has(kR)) gerDestRamosAb.delete(kR); else gerDestRamosAb.add(kR); gerDestPintar(); };
          linha.append(bt);
        }
        cx.append(linha);
        if (abertos) (q && rCasa.length && !casa(tp.topico) ? rCasa : ramos).forEach((rm) => cx.append(item({ ch: tp.chave, concurso: conc(r), nome: rm.nome, ramo: rm }, "gerDestItem_")));
      });
    });
  });
  if (!algum) cx.append(gerEl("p", "nota", q ? t("ger_pop_vazio") : t("ger_dest_vazio")));

  /* a Bancada, no rodapé (só quando algum cartão ainda não está nela) */
  const bb = $("btnGerDestBancada");
  if (bb) {
    bb.hidden = !(gerDestNotas || []).some((n) => !cqEhBancada(n.chave));
    bb.onclick = () => gerDestEscolher(CQ_BANCADA);
  }
  return saida;
}

/* ↑↓ andam pelas opções (busca incluída); Enter no campo escolhe a primeira */
function gerDestTeclas(ev) {
  const lista = $("gerDestLista");
  if (!ev || !lista) return false;
  const bts = Array.from(lista.querySelectorAll("button:not([disabled])") || []);
  if (!bts.length) return false;
  const i = bts.indexOf(document.activeElement);
  if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
    const j = ev.key === "ArrowDown" ? (i < 0 ? 0 : Math.min(bts.length - 1, i + 1)) : (i <= 0 ? -1 : i - 1);
    if (ev.preventDefault) ev.preventDefault();
    if (j < 0) { try { $("gerDestBusca").focus(); } catch (e) {} } else { try { bts[j].focus(); } catch (e) {} }
    return true;
  }
  if (ev.key === "Enter" && ev.target === $("gerDestBusca")) {
    const prim = bts.find((b) => /\bger-dest-item\b/.test(b.className));
    if (prim) { if (ev.preventDefault) ev.preventDefault(); prim.onclick(); return true; }
  }
  return false;
}

function gerDestEscolher(ch, concurso) {
  const ms = gerDestNotas;
  gerDestNotas = null;
  try { if ($("dlgGerDestino").open) $("dlgGerDestino").close(); } catch (e) {}
  if (!ms || !ms.length) return Promise.resolve();
  gerDestLembrar(ch, concurso);
  const ao = gerDestAoMover; gerDestAoMover = null;
  return gerConfirmarMover(ms, ch, concurso, ao);
}
/* escolheu um RAMO: liga os cartões a ele (os de outro tópico vão para o tópico do ramo) — pergunta antes */
function gerDestEscolherRamo(rm) {
  const ms = gerDestNotas;
  gerDestNotas = null;
  try { if ($("dlgGerDestino").open) $("dlgGerDestino").close(); } catch (e) {}
  if (!ms || !ms.length || !rm) return Promise.resolve();
  gerDestLembrar(rm.chave, rm.concurso, rm.ramoId);
  const ao = gerDestAoMover; gerDestAoMover = null;
  return gerConfirmarRamo(ms, rm, ao);
}
/* o cartão da prévia */
function gerPrevMover() {
  if (gerFoco < 0 || gerModo === "exportar") return false;
  const n = gerNotas[gerVis[gerFoco]];
  return n ? gerDestAbrir([n]) : false;
}

function gerAcaoEditar() {
  if (gerFoco < 0) return;
  const idx = gerVis[gerFoco];
  gerEditando = true;
  $("gerEditor").value = cardToLine(gerNotas[idx].card);
  gerPintarPrevia();
}

function gerAcaoSalvarEdicao() {
  const idx = gerFoco >= 0 ? gerVis[gerFoco] : undefined;
  if (idx === undefined) return;
  const idsAntes = typeof estcIdsDoCard === "function" ? estcIdsDoCard(gerNotas[idx].card) : [];
  const notaEd = gerNotas[idx];
  const r = gerEditar(notaEd, $("gerEditor").value);
  if (!r.ok) { uiAlert(t(r.motivo === "sem_cartao" ? "ger_edit_sem_cartao" : "ger_edit_nao_achou")); return; }
  let cardNovo = null;
  try { cardNovo = parseText(String($("gerEditor").value || ""), []).cards[0] || null; } catch (e) {}
  /* o histórico de estudo acompanha o cartão editado (o guid nasce do texto, e o texto mudou) */
  try { const novo = parseText(String($("gerEditor").value || ""), []).cards[0]; if (novo && idsAntes.length) estcMigrarAgenda(idsAntes, estcIdsDoCard(novo)); } catch (e) {}
  gerCalcular(); gerPintar();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_feito_editar"), true);
  /* (19.45.0) a edição veio do player de estudo: ele reabre no mesmo cartão, já com o texto novo */
  if (typeof estcAposEditar === "function") estcAposEditar(notaEd, cardNovo);
}

function gerAcaoMelhorar() {
  const ms = gerMarcados();
  if (!ms.length) return;
  const pasta = gerPasta;
  $("dlgGerCartoes").close();
  /* (v19.13.0) fechar o Melhorar volta para cá, na mesma pasta */
  ceAbrir({ notas: ms.slice(0, CE_LIM.lote), volta: { pasta } });
}

async function gerAcaoDesfazer() {
  if (!(await uiConfirm(t("ger_conf_desfazer")))) return;
  const r = gerDesfazerUltima();
  gerCalcular(); gerPintarDestinos(); gerPintar();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_desfeito", { n: r.desfeitos, m: r.pulados }), false);
}

/* Janela maior: o botão alterna entre o tamanho normal e quase a tela toda, e a escolha fica
 * lembrada. (O canto da janela também dá para arrastar.) */
function gerGrandeLer() {
  try { return localStorage.getItem(GER_CHAVE_GRANDE) === "1"; } catch (e) { return false; }
}
function gerAplicarTamanho(grande) {
  const d = $("dlgGerCartoes");
  d.classList.toggle("ger-grande", !!grande);
  if (!grande) { try { d.style.width = ""; d.style.height = ""; } catch (e) {} }
  $("btnGerAmpliar").textContent = t(grande ? "ger_reduzir" : "ger_ampliar");
  $("btnGerAmpliar").setAttribute("aria-pressed", grande ? "true" : "false");
}
function gerAmpliar() {
  const grande = !$("dlgGerCartoes").classList.contains("ger-grande");
  try { localStorage.setItem(GER_CHAVE_GRANDE, grande ? "1" : "0"); } catch (e) {}
  gerAplicarTamanho(grande);
}

/* "＋ Nova pasta": uma janelinha com a disciplina (já preenchida com a da pasta aberta, com as existentes
 * como sugestão) e o nome da pasta. Erro de nome aparece DENTRO dela, sem fechar. (O uiPrompt antigo não
 * usa showModal e ficava invisível por baixo do gerenciador.) */
/* o edital da pasta aberta (para a pasta nova nascer dentro dele): raiz/disciplina do edital ou tópico dele */
function gerEditalDoContexto() {
  if (!gerPasta) return "";
  const m = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas));
  if (gerPasta.id) {
    const r = m.roots.find((x) => x.tipo === "edital" && (gerPasta.id === x.id || gerPasta.id.indexOf(x.id + "|") === 0));
    return r ? r.concurso : "";
  }
  if (gerPasta.chave) {
    if (gerPasta.concurso && m.roots.some((x) => x.tipo === "edital" && x.concurso === gerPasta.concurso && x.chaves.has(gerPasta.chave))) return gerPasta.concurso;
    const r = m.roots.find((x) => x.tipo === "edital" && x.chaves.has(gerPasta.chave));
    return r ? r.concurso : "";
  }
  return "";
}

/* disciplinas sugeridas: as que já existem + as do plano do edital escolhido */
function gerPreencherDiscsNp() {
  const banca = t("cq_bancada_disc");
  const dl = $("gerNpDiscLista");
  dl.innerHTML = "";
  const nomes = [];
  gerArvore(gerNotas, gerPastasVazias(gerNotas)).forEach((d) => nomes.push(d.disciplina));
  const ed = (typeof editais !== "undefined" ? editais : []).find((e) => e.nome === $("gerNpEdital").value);
  if (ed) { try { lerEdital(ed.texto || "").disciplinas.forEach((d) => nomes.push(d.nome)); } catch (e) {} }
  const vistos = new Set();
  nomes.filter((d) => d && d !== "—" && d !== banca).forEach((d) => {
    const k = cqNormal(d);
    if (vistos.has(k)) return;
    vistos.add(k);
    const o = document.createElement("option");
    o.value = d;
    dl.append(o);
  });
}

function gerAbrirNovaPasta() {
  const atual = gerPasta && gerPasta.chave ? gerPastaInfo(gerPasta.chave) : (gerPasta ? { disciplina: gerPasta.disciplina } : null);
  const sel = $("gerNpEdital");
  sel.innerHTML = "";
  const o0 = document.createElement("option");
  o0.value = ""; o0.textContent = t("ger_np_sem_edital");
  sel.append(o0);
  (typeof editais !== "undefined" ? editais : []).forEach((e) => {
    const o = document.createElement("option");
    o.value = e.nome; o.textContent = e.nome;
    sel.append(o);
  });
  const ctx = gerEditalDoContexto();
  sel.value = (typeof editais !== "undefined" ? editais : []).some((e) => e.nome === ctx) ? ctx : "";
  const banca = t("cq_bancada_disc");
  $("gerNpDisc").value = (atual && atual.disciplina && atual.disciplina !== banca) ? atual.disciplina : "";
  $("gerNpTop").value = "";
  $("gerNpErro").textContent = "";
  gerPreencherDiscsNp();
  abrirModal("dlgGerNovaPasta");
  try { ($("gerNpDisc").value ? $("gerNpTop") : $("gerNpDisc")).focus(); } catch (e) {}
}

function gerConfirmarNovaPasta() {
  const r = gerCriarPasta($("gerNpDisc").value, $("gerNpTop").value, $("gerNpEdital").value);
  if (!r.ok) { $("gerNpErro").textContent = t(r.motivo === "longa" ? "ger_np_longa" : "ger_np_vazia"); return r; }
  $("dlgGerNovaPasta").close();
  gerPasta = { chave: r.chave };
  gerCalcular(); gerAbrirCaminhoDe(r.chave); gerPintarDestinos(); gerPintar();
  gerAviso(t(r.existe ? "ger_np_existe" : "ger_np_criada", { n: r.nome }), false);
  return r;
}

/* abre (na visão por edital) o edital e a disciplina onde está a pasta, para ela aparecer */
function gerAbrirCaminhoDe(chave) {
  gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => {
    r.filhos.forEach((d) => {
      const tops = d.tipo === "disc" ? d.filhos : [d];
      if (tops.some((tp) => tp.chave === chave)) { gerAbertos.add(r.id); if (d.tipo === "disc") gerAbertos.add(d.id); }
    });
  });
}

/* ---- classificar a Bancada pelo edital ----
 * A MESMA sugestão do "Salvar no material de estudo" (cmClassificarLocal: etiquetas do cartão × tópicos do
 * edital), só que aqui a pessoa vê o resultado por tópico antes de mover, e desfaz tudo de uma vez. */
function gerBancadaNotas() { return gerNotas.filter((n) => cqEhBancada(n.chave)); }

function gerClassificar(notas, ed, comGerais) {
  const itens = cmClassificarLocal(notas.map((n) => n.card), cmPlanoDoEdital(ed));
  const mapa = new Map(), semPista = [], soDisciplina = [];
  itens.forEach((x, i) => {
    const n = notas[i];
    if (!x.sugestao) { semPista.push(n); return; }
    const gerais = x.sugestao.topico === CM_GERAL;
    if (gerais && !comGerais) { soDisciplina.push(n); return; }
    const chave = matChaveViva(x.sugestao.disciplina, x.sugestao.topico);
    if (!mapa.has(chave)) mapa.set(chave, { chave, disciplina: x.sugestao.disciplina, topico: x.sugestao.topico, gerais, notas: [] });
    mapa.get(chave).notas.push(n);
  });
  const grupos = [...mapa.values()];
  return { grupos, semPista, soDisciplina, total: notas.length, classificados: grupos.reduce((s, g) => s + g.notas.length, 0) };
}

function gerClEdital() {
  return (typeof editais !== "undefined" ? editais : []).find((e) => e.id === $("gerClEdital").value) || null;
}

function gerPintarClassificar() {
  const ed = gerClEdital();
  const cx = $("gerClLista");
  cx.innerHTML = "";
  if (!ed) { $("gerClResumo").textContent = t("ger_cl_sem_edital"); $("btnGerClMover").disabled = true; return null; }
  const c = gerClassificar(gerBancadaNotas(), ed, $("gerClGerais").checked);
  $("gerClResumo").textContent = t("ger_cl_resumo", { t: c.total, c: c.classificados, g: c.grupos.length, d: c.soDisciplina.length, s: c.semPista.length });
  c.grupos.forEach((g) => {
    cx.append(gerEl("div", "ger-cl-item", g.disciplina + " › " + g.topico + " — " + g.notas.length));
  });
  $("btnGerClMover").disabled = !c.classificados;
  return c;
}

function gerAbrirClassificar() {
  const lista = (typeof editais !== "undefined" ? editais : []);
  if (!lista.length) { gerAviso(t("ger_cl_sem_edital"), false); return; }
  if (!gerBancadaNotas().length) { gerAviso(t("ger_cl_sem_cartoes"), false); return; }
  const sel = $("gerClEdital");
  sel.innerHTML = "";
  lista.forEach((e) => {
    const o = document.createElement("option");
    o.value = e.id; o.textContent = e.nome;
    sel.append(o);
  });
  const ctx = gerEditalDoContexto();
  const dono = lista.find((e) => e.nome === ctx) || lista.find((e) => e.id === (typeof editalAtual !== "undefined" ? editalAtual : null)) || lista[0];
  sel.value = dono.id;
  $("gerClGerais").checked = false;
  gerPintarClassificar();
  abrirModal("dlgGerClassificar");
}

function gerConfirmarClassificar() {
  const ed = gerClEdital();
  if (!ed) return null;
  const c = gerClassificar(gerBancadaNotas(), ed, $("gerClGerais").checked);
  if (!c.classificados) { $("gerClResumo").textContent = t("ger_cl_nada"); return null; }
  $("dlgGerClassificar").close();
  const r = gerMoverGrupos(c.grupos, ed.nome);
  gerCalcular(); gerPintar(); gerPintarDestinos();
  try { matRender(); } catch (e) {}
  gerAviso(t("ger_cl_feito", { n: r.movidos, k: r.topicos, r: r.repetidos, s: c.semPista.length + c.soDisciplina.length }), true);
  return r;
}

/* "Exportar esta pasta": abre o montador de pacote já com a pasta (edital, disciplina ou tópico) marcada */
function gerChavesDaPasta() {
  if (!gerPasta) return { chaves: [], edital: "" };
  if (gerPasta.chaves) {
    const r = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.find((x) => gerPasta.id === x.id || String(gerPasta.id).indexOf(x.id + "|") === 0);
    return { chaves: [...gerPasta.chaves], edital: r && r.tipo === "edital" ? r.concurso : "" };
  }
  if (gerPasta.chave) return { chaves: [gerPasta.chave], edital: gerEditalDoContexto() };
  if (gerPasta.disciplina) return { chaves: [...new Set(gerNotas.filter((n) => (n.disciplina || "—") === gerPasta.disciplina).map((n) => n.chave))], edital: "" };
  return { chaves: [], edital: "" };
}

/* telefone: com pastas já marcadas o painel de exportar (aba "Pacote") é o que se quer ver; sem nenhuma, as pastas */
function gerVistaExportar() { if (gerEhCelular()) gerVista(gerSelExport.size ? "previa" : "pastas"); }

function gerExportarPasta() {
  const p = gerChavesDaPasta();
  if (!p.chaves.length) { gerAviso(t("ger_exp_nada"), false); return null; }
  gerAlternarModo("exportar");
  p.chaves.forEach((c) => gerMarcarExport(c, true));
  /* A RAIZ NÃO PODE DUPLICAR O EDITAL. Com UM edital só (o caso de "exportar esta pasta" de um concurso), a raiz
   * óbvia é o nome dele e "pasta do edital" fica DESLIGADA — ele já está na raiz, ligar de novo daria
   * "Edital::Edital::…". Sem edital único, volta ao padrão de sempre (raiz salva, pasta do edital ligada). */
  if (p.edital) {
    $("gerExpNome").value = p.edital;
    $("gerExpComEdital").checked = false;
  } else {
    try { $("gerExpNome").value = (typeof nomeDeck === "function" && nomeDeck()) || "EasyAnkiCards"; } catch (e) { $("gerExpNome").value = "EasyAnkiCards"; }
    $("gerExpComEdital").checked = gerExpTemEditais();
  }
  gerPintarArvore(); gerPintarPrevia();
  gerVistaExportar();
  return p;
}

/* "Exportar .txt" / "Exportar .apkg" do rodapé da bancada: abrem a Biblioteca em modo exportar com a
 * Bancada já marcada (o formato — .apkg ou .txt — se escolhe nos botões do painel). Sem nenhum cartão
 * na bancada, avisa em vez de abrir um painel vazio (o que o botão sempre fez). */
function gerExportarBancada() {
  if (!cqLerBiblioteca().some((n) => n.chave === CQ_BANCADA)) { uiAlert(t("none_msg")); return null; }
  gerAbrir();
  gerAlternarModo("exportar");
  gerMarcarExport(CQ_BANCADA, true);
  gerPintarArvore(); gerPintarPrevia();
  gerVistaExportar();
  return true;
}

/* o tópico do PLANO de um edital que está aberto na lista (é dele que os ramos são lidos e escritos) */
function gerContextoRamos() {
  if (!gerPasta || !gerPasta.chave) return null;
  const pref = gerEditalDoContexto();
  let achado = null;
  gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.forEach((r) => {
    if (r.tipo !== "edital") return;
    r.filhos.forEach((d) => (d.filhos || []).forEach((tp) => {
      if (tp.chave === gerPasta.chave && tp.plano && (!achado || r.concurso === pref)) achado = Object.assign({ chave: tp.chave, concurso: r.concurso }, tp.plano);
    }));
  });
  return achado;
}

function gerAbrirRamos() {
  const ctx = gerContextoRamos();
  if (!ctx) return false;
  ctx.depois = (r) => {
    gerCalcular(); gerAbertos.add("rm|" + ctx.chave + "|" + ctx.concurso); gerAbrirCaminhoDe(ctx.chave); gerPintar();
    try { matRender(); } catch (e) {}
    gerAviso(t("ram_salvo", { n: r.ramos.length, c: r.retag }) + (r.marcas ? " " + t("ram_salvo_marcas", { n: r.marcas }) : ""), true);
  };
  return ramAbrirEditor(ctx);
}

/* marca TODOS os cartões da lista de agora (não só os 60 à vista): é o "mover todos desta pasta" */
function gerVisComCriterio(teste) {
  return gerVis.reduce((acc, idx, pos) => { if (teste(gerNotas[idx].card)) acc.push(pos); return acc; }, []);
}
function gerVisFracos() { return typeof ceAbaixo === "function" ? gerVisComCriterio(ceAbaixo) : []; }
/* (19.240.0) os que VOCÊ marcou no estudo como cartão com problema */
function gerVisAvaliados() { return typeof cavDe !== "function" ? [] : gerVis.reduce((acc, idx, pos) => { if (cavDe(gerNotas[idx])) acc.push(pos); return acc; }, []); }
function gerVisLacunas() { return gerVisComCriterio((c) => c && c.kind === "cloze"); }

function gerMarcarTodos() {
  gerSel = new Set(gerVis.map((_, i) => i));
  gerPintarLista(); gerPintarAcoes();
}
function gerMarcarPor(posicoes) {
  gerSel = new Set(posicoes);
  gerPintarLista(); gerPintarAcoes();
}

function gerAgruparPadrao() {
  let v = "";
  try { v = localStorage.getItem(GER_CHAVE_AGRUPAR) || ""; } catch (e) {}
  if (v === "edital" || v === "disciplina") return v;
  return (typeof editais !== "undefined" && Array.isArray(editais) && editais.length) ? "edital" : "disciplina";
}

/* abre as raízes (edital, sem edital, bancada) e deixa as disciplinas fechadas: um edital tem dezenas de tópicos.
 * (19.356.0) Com o estado de uma sessão anterior, volta como a pessoa deixou; só a raiz que ela nunca viu nasce aberta. */
let gerRaizesVistas = new Set(), gerEstadoPronto = false;
function gerAbrirRaizes() {
  const raizes = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots.map((r) => r.id);
  const salvo = gerEstadoLer();
  gerEstadoPronto = true;
  if (!salvo) { gerAbertos = new Set(raizes); gerRaizesVistas = new Set(raizes); return; }
  gerAbertos = new Set(salvo.abertos);
  gerRaizesVistas = new Set(salvo.raizes);
  raizes.forEach((id) => { if (!gerRaizesVistas.has(id)) { gerAbertos.add(id); gerRaizesVistas.add(id); } });
}

/* (19.356.0) o abrir e fechar da árvore, lido e gravado em GER_CHAVE_ABERTOS. Grava a cada pintura da árvore: toda seta, clique
 * e "abrir todos" passa por ela. Nada disso é dado de estudo: falhar ao gravar só faz a árvore voltar ao padrão. */
function gerEstadoLer() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(GER_CHAVE_ABERTOS) || "null"); } catch (e) { o = null; }
  if (!o || typeof o !== "object") return null;
  const lista = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === "string") : []);
  return { abertos: lista(o.abertos), raizes: lista(o.raizes), fechadas: lista(o.fechadas) };
}
function gerEstadoGravar() {
  /* antes da primeira leitura desta sessão, o que está na memória é o vazio do começo: gravar apagaria o que ficou salvo */
  if (!gerEstadoPronto) return;
  const corta = (set) => [...set].slice(-GER_ABERTOS_MAX);
  const o = { abertos: corta(gerAbertos), raizes: corta(gerRaizesVistas), fechadas: corta(gerFechados) };
  try { localStorage.setItem(GER_CHAVE_ABERTOS, JSON.stringify(o)); } catch (e) {}
}
function gerFechadasSalvas() {
  const salvo = gerEstadoLer();
  return new Set(salvo ? salvo.fechadas : []);
}

/* (19.356.0) "abrir todos" e "fechar todos", no painel "⚙ exibir". Na visão por edital, abrir todos abre os editais e as
 * disciplinas (os tópicos aparecem; os ramos de cada tópico continuam como estavam), e fechar todos fecha as disciplinas e os
 * ramos, deixando os editais abertos: as disciplinas ficam à vista, uma por linha. Na visão por disciplina, abre ou fecha todas. */
function gerAbrirTodos(abrir) {
  if (gerAgrupar === "edital") {
    const m = gerModeloEditais(gerNotas, gerPastasVazias(gerNotas));
    const raizes = m.roots.map((r) => r.id);
    if (abrir) {
      const visita = (no) => { if (no.tipo === "top" || no.tipo === "ramo") return; gerAbertos.add(no.id); (no.filhos || []).forEach(visita); };
      m.roots.forEach(visita);
    } else {
      gerAbertos = new Set(raizes);
    }
    raizes.forEach((id) => gerRaizesVistas.add(id));
  } else if (abrir) {
    gerFechados = new Set();
  } else {
    gerFechados = new Set(gerArvore(gerNotas, gerPastasVazias(gerNotas)).map((d) => d.disciplina));
    gerAbertos = new Set([...gerAbertos].filter((id) => String(id).indexOf("rm|") !== 0));
  }
  gerPintarArvore();
}

function gerOrdemPadrao() {
  let v = "";
  try { v = localStorage.getItem(GER_CHAVE_ORDEM) || ""; } catch (e) {}
  return GER_ORDENS.indexOf(v) >= 0 ? v : "prova";
}
function gerTrocarOrdem(v) {
  gerOrdem = GER_ORDENS.indexOf(v) >= 0 ? v : "prova";
  try { localStorage.setItem(GER_CHAVE_ORDEM, gerOrdem); } catch (e) {}
  $("gerOrdenar").value = gerOrdem;
  gerPintarArvore(); gerPintarDestinos();
}

function gerTrocarAgrupar(v) {
  gerAgrupar = v === "edital" ? "edital" : "disciplina";
  try { localStorage.setItem(GER_CHAVE_AGRUPAR, gerAgrupar); } catch (e) {}
  $("gerAgrupar").value = gerAgrupar;
  gerPasta = null; gerFechados = gerFechadasSalvas(); gerDestinoConcurso = undefined;
  gerCalcular(); gerAbrirRaizes(); gerPintarDestinos(); gerPintar();
}

/* =====================================================================
 * CRIAR CARTÕES SEM SAIR DA BIBLIOTECA (v18.37.0)
 *
 * "Criar" levava à bancada: a Biblioteca fechava e, depois de salvar, não
 * havia caminho de volta — a pessoa perdia a pasta e o fio. Agora, na pasta
 * do tópico: (1) copiar o pedido (o MESMO da bancada: com o resumo e os
 * cartões que o tópico já tem, para não repetir); (2) colar a resposta,
 * conferir na prévia (marcar/desmarcar; os que o tópico já tem vêm avisados)
 * e guardar — com o mesmo recibo e desfazer do "Salvar no material". Os
 * novos aparecem na lista já MARCADOS, prontos para Melhorar ou Estudar.
 * A bancada continua a um toque ("ferramentas completas na bancada").
 * ===================================================================== */
let gerCriar = null;

function gerCriarInfo() {
  if (gerModo !== "gerenciar" || !gerPasta || !gerPasta.chave || cqEhBancada(gerPasta.chave)) return null;
  const info = gerPastaInfo(gerPasta.chave);
  return info && info.disciplina && info.topico ? { disciplina: info.disciplina, topico: info.topico, chave: gerPasta.chave } : null;
}

function gerCriarConcurso(c) {
  const r = (typeof matResumos === "object" && matResumos[c.chave]) || {};
  return r.concurso || (gerPasta && gerPasta.concurso) || (typeof concursoAtual === "function" ? concursoAtual().nome : "");
}

function gerCriarAbrir() {
  const info = gerCriarInfo();
  if (!info || !$("gerCriarBox")) return false;
  gerCriar = Object.assign({}, info, { lidos: [] });
  const esc = typeof pcEscolhaLer === "function" ? pcEscolhaLer() : { tipo: "rico", qtd: "auto" };
  const st = $("gerCriarTipo"), sq = $("gerCriarQtd");
  st.innerHTML = ""; sq.innerHTML = "";
  (typeof PC_TIPOS !== "undefined" ? PC_TIPOS : ["rico"]).forEach((k) => { const o = document.createElement("option"); o.value = k; o.textContent = t("pc_tipo_op_" + k); st.append(o); });
  (typeof PC_QTDS !== "undefined" ? PC_QTDS : ["auto"]).forEach((k) => { const o = document.createElement("option"); o.value = k; o.textContent = k === "auto" ? t("pc_qtd_op_auto") : k; sq.append(o); });
  st.value = esc.tipo; sq.value = esc.qtd;
  $("gerCriarTit").textContent = t("ger_criar_tit", { t: info.topico });
  $("gerCriarPedidoMsg").textContent = "";
  $("gerCriarPedidoTxt").hidden = true;
  $("gerCriarResp").value = "";
  $("gerCriarFeito").textContent = "";
  $("btnGerCriarDesfazer").hidden = true;
  gerCriarPintar();
  $("gerCriarBox").hidden = false;
  if (typeof gerEhCelular === "function" && gerEhCelular()) gerVista("cartoes");
  try { matReg("cartoes", "criar cartões na Biblioteca", info.disciplina + " › " + info.topico); } catch (e) {}
  return true;
}

function gerCriarFechar() {
  gerCriar = null;
  if ($("gerCriarBox")) $("gerCriarBox").hidden = true;
}

function gerCriarPedido() {
  const c = gerCriar;
  if (!c) return "";
  if (typeof pcEscolhaGuardar === "function") pcEscolhaGuardar($("gerCriarTipo").value, $("gerCriarQtd").value);
  const p = bancAlvoTextoPrompt({ disciplina: c.disciplina, topico: c.topico, chave: c.chave, concurso: gerCriarConcurso(c) });
  c.pedido = p;
  $("gerCriarPedidoTxt").value = p;
  $("gerCriarPedidoTxt").hidden = false;
  $("gerCriarPedidoMsg").textContent = t("ger_criar_copiado");
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(p).catch(() => { $("gerCriarPedidoMsg").textContent = t("ger_criar_copiar_mao"); }); else $("gerCriarPedidoMsg").textContent = t("ger_criar_copiar_mao"); } catch (e) { $("gerCriarPedidoMsg").textContent = t("ger_criar_copiar_mao"); }
  try { matReg("cartoes", "pedido do tópico copiado (Biblioteca)", c.topico + " · " + p.length + " caracteres"); } catch (e) {}
  return p;
}

/* lê a resposta: os cartões, e quais o tópico já tem (o mesmo critério do salvar: a frente) */
function gerCriarLer() {
  const c = gerCriar;
  if (!c) return { est: "vazio" };
  const raw = String($("gerCriarResp").value || "").trim();
  if (!raw) { c.lidos = []; return { est: "vazio", msg: t("ger_criar_sem_vazio") }; }
  if (c.pedido && raw.slice(0, 120) === String(c.pedido).trim().slice(0, 120)) { c.lidos = []; return { est: "erro", msg: t("ger_criar_sem_pedido") }; }
  let cards = [];
  try { cards = (parseText(raw).cards || []).filter((x) => x && String(x.front || "").trim()); } catch (e) { cards = []; }
  if (!cards.length) { c.lidos = []; return { est: "erro", msg: t("ger_criar_sem_nada") }; }
  const conc = gerCriarConcurso(c);
  const antes = String(((typeof matResumos === "object" && matResumos[c.chave]) || {}).cartoes || "");
  const jaTem = new Set(antes.split("\n").filter((l) => !/^\s*[@+]/.test(l)).map((l) => cmNormal(l.split("::")[0])).filter(Boolean));
  c.lidos = cards.map((card) => {
    const f = cmNormal(cmLinhaCartao(card, conc).split("::")[0]);
    const rep = jaTem.has(f);
    jaTem.add(f);
    return { card, rep, marcado: !rep };
  });
  const r = c.lidos.filter((x) => x.rep).length;
  return { est: "ok", msg: t("ger_criar_sem_ok", { n: c.lidos.length, r }) };
}

function gerCriarPintar() {
  const c = gerCriar;
  if (!c) return;
  const e = gerCriarLer();
  const sem = $("gerCriarSem");
  sem.textContent = e.msg || "";
  sem.className = "nota jur-cita-sem " + (e.est === "ok" ? "ok" : e.est === "erro" ? "erro" : "");
  const cx = $("gerCriarPrevia");
  cx.innerHTML = "";
  (c.lidos || []).forEach((x, i) => {
    const it = gerEl("label", "ger-criar-item" + (x.rep ? " rep" : ""));
    const ck = document.createElement("input");
    ck.type = "checkbox";
    ck.checked = x.marcado;
    ck.id = "gerCriarCk_" + i;
    ck.onchange = () => { x.marcado = ck.checked; gerCriarPintarGuardar(); };
    const tx = gerEl("div", "ger-criar-txt");
    tx.append(gerEl("div", "ger-f", cqTrecho(cqRevelado(x.card), 160)), gerEl("div", "ger-v", cqTrecho(x.card.back, 120)));
    it.append(ck, tx);
    if (x.rep) it.append(gerEl("span", "ger-criar-tag", t("ger_criar_ja")));
    cx.append(it);
  });
  gerCriarPintarGuardar();
}
function gerCriarPintarGuardar() {
  const c = gerCriar;
  const n = c ? (c.lidos || []).filter((x) => x.marcado).length : 0;
  const b = $("btnGerCriarGuardar");
  b.hidden = !(c && (c.lidos || []).length);
  b.disabled = !n;
  b.textContent = t("ger_criar_guardar", { n });
}

function gerCriarGuardar() {
  const c = gerCriar;
  if (!c) return null;
  const marcados = (c.lidos || []).filter((x) => x.marcado);
  if (!marcados.length) return null;
  const destino = { disciplina: c.disciplina, topico: c.topico };
  const rec = cmAplicar(marcados.map((x) => ({ card: x.card, destino })), gerCriarConcurso(c), matGravarCartoes);
  try { cmReciboGuardar(rec); } catch (e) {}
  try { matReg("cartoes", "cartões criados na Biblioteca", c.topico + " · " + rec.novos + " novos, " + rec.repetidos + " já existiam"); } catch (e) {}
  const frentes = new Set(marcados.map((x) => cqNormal(cqRevelado(x.card))));
  gerCalcular();
  /* os novos, já MARCADOS na lista: prontos para Melhorar ou Estudar */
  gerVis.forEach((idx, pos) => { const n = gerNotas[idx]; if (n && frentes.has(cqNormal(cqRevelado(n.card)))) gerSel.add(pos); });
  gerPintarDestinos(); gerPintar();
  try { if (typeof matRenderLista === "function") matRenderLista(); } catch (e) {}
  $("gerCriarResp").value = "";
  c.lidos = [];
  gerCriarPintar();
  $("gerCriarFeito").textContent = t(rec.novos ? "ger_criar_feito" : "ger_criar_nada_novo", { n: rec.novos, r: rec.repetidos });
  $("btnGerCriarDesfazer").hidden = !rec.novos;
  return rec;
}

async function gerCriarDesfazer() {
  await cmDesfazerUltimo();
  gerCalcular(); gerPintarDestinos(); gerPintar();
  if ($("btnGerCriarDesfazer")) $("btnGerCriarDesfazer").hidden = true;
  if ($("gerCriarFeito")) $("gerCriarFeito").textContent = "";
}

/* "ferramentas completas na bancada": leva a resposta já colada, e a bancada sabe voltar para cá (B2) */
function gerCriarNaBancada() {
  const c = gerCriar;
  if (!c) return false;
  const raw = String($("gerCriarResp").value || "").trim();
  bancAlvoDefinir(c.disciplina, c.topico);
  if (raw && $("editor")) {
    /* o texto de EXEMPLO da bancada não é da pessoa: é trocado, senão "Salvar neste tópico" levaria os cartões de exemplo junto */
    const atual = String($("editor").value || "");
    const v = atual.trim() === String(t("example")).trim() ? "" : atual.replace(/\s+$/, "");
    $("editor").value = (v ? v + "\n\n" : "") + raw + "\n";
    try { $("editor").dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
  }
  return true;
}

function gerAbrir() {
  gerPasta = null; gerFechados = gerFechadasSalvas(); gerDestinoConcurso = undefined;
  gerModo = "gerenciar"; gerSelExport = new Set(); gerMoverParaExport = new Map(); gerCartaoMoverParaExport = new Map(); gerCorExport = new Map(); gerRenomearExport = new Map(); gerEditandoNome = null;
  try { $("btnGerModoGerenciar").setAttribute("aria-selected", "true"); $("btnGerModoExportar").setAttribute("aria-selected", "false"); } catch (e) {}
  try { $("gerExpNome").value = (typeof nomeDeck === "function" && nomeDeck()) || "EasyAnkiCards"; } catch (e) { $("gerExpNome").value = "EasyAnkiCards"; }
  $("gerExpSemRaiz").checked = false;
  $("gerExpVazios").checked = false;
  $("gerExpComEdital").checked = gerExpTemEditais();
  $("gerExpEstilo").value = $("selEstiloPainel").value;
  $("gerExpTitulo").value = tituloGeral();
  $("gerExpMsg").textContent = "";
  gerAgrupar = gerAgruparPadrao();
  $("gerAgrupar").value = gerAgrupar;
  try { gerOcultarVazias = localStorage.getItem(GER_CHAVE_VAZIAS) === "1"; } catch (e) { gerOcultarVazias = false; }
  $("gerOcultarVazias").checked = gerOcultarVazias;
  gerOrdem = gerOrdemPadrao();
  $("gerOrdenar").value = gerOrdem;
  gerOrdemDisc = gerOrdemDiscPadrao();
  if ($("gerOrdenarDisc")) $("gerOrdenarDisc").value = gerOrdemDisc;
  $("gerBusca").value = ""; $("gerFiltro").value = "todos"; gerAviso("", false);
  gerFecharDestinos();
  gerVistaPasta = "null";
  try { const f = $("btnGerFerrMais").parentNode; f.className = "ger-ferr"; $("btnGerFerrMais").setAttribute("aria-expanded", "false"); } catch (e) {}
  /* (v18.68.0) o "⚙ exibir" também abre fechado */
  try { $("gerArvOpc").hidden = true; $("btnGerArvOpc").setAttribute("aria-expanded", "false"); } catch (e) {}
  gerVista("pastas");
  gerCalcular(); gerAbrirRaizes(); gerPintarDestinos(); gerPintar();
  gerAplicarTamanho(gerGrandeLer());
  dicasDosBotoes(GER_DICAS);
  abrirModal("dlgGerCartoes");
  try { matReg("cartoes", "gerenciador aberto", gerNotas.length + " cartões"); } catch (e) {}
}

/* Expande, na árvore, o caminho até o tópico (edital › disciplina › tópico), para a pasta aparecer à vista. */
function gerAbrirCaminho(chave) {
  if (gerAgrupar !== "edital") {
    const r = matResumos[chave];
    if (r && r.disciplina) gerFechados.delete(r.disciplina);
    return;
  }
  const acha = (no, trilha) => {
    if (no.tipo === "top") return no.chave === chave ? trilha : null;
    for (const f of no.filhos || []) { const r = acha(f, trilha.concat(no.id)); if (r) return r; }
    return null;
  };
  for (const raiz of gerModeloEditais(gerNotas, gerPastasVazias(gerNotas)).roots) {
    const tr = acha(raiz, []);
    if (tr) { tr.forEach((id) => gerAbertos.add(id)); return; }
  }
}

/* A PORTA DA AGENDA: abre a biblioteca JÁ na pasta do tópico e, com `estudar`, começa direto pelo player. */
function gerAbrirNoTopico(disciplina, topico, opt) {
  const o = opt || {};
  const chave = matChaveViva(disciplina, topico);
  gerAbrir();
  const r = matResumos[chave];
  gerPasta = { chave, concurso: (r && r.concurso) || undefined };
  gerAbrirCaminho(chave);
  gerRefiltrar(); gerPintar();
  if (gerEhCelular()) gerVista("cartoes");
  try { const a = document.querySelector("#gerArvore .ger-atual"); if (a && a.scrollIntoView) a.scrollIntoView({ block: "center" }); } catch (e) {}
  if (o.estudar && gerVis.length && typeof estcAbrir === "function") estcAbrir({ retomar: true });
}

if (typeof document !== "undefined" && $("btnGerCartoes")) {
  $("btnGerCartoes").onclick = gerAbrir;
  if ($("btnBancaGer")) $("btnBancaGer").onclick = gerAbrir;
  if ($("btnPacote")) $("btnPacote").onclick = () => { gerAbrir(); gerAlternarModo("exportar"); };
  $("btnTxt").onclick = gerExportarBancada;
  $("btnApkg").onclick = gerExportarBancada;
  dicasDosBotoes({ btnGerCartoes: "ger_btn_aj", btnBancaGer: "ger_btn_aj" });
  $("btnGerFechar").onclick = () => $("dlgGerCartoes").close();
  $("btnGerX").onclick = () => $("dlgGerCartoes").close();
  /* ajuda em folha própria (telefone) e o menu ⋯ dos botões secundários da lista */
  $("btnGerAjuda").onclick = () => abrirModal("dlgGerAjuda");
  $("btnGerAjudaX").onclick = () => $("dlgGerAjuda").close();
  $("btnGerAjudaOk").onclick = () => $("dlgGerAjuda").close();
  /* (v18.70.0) o dedo: mover e soltar valem em qualquer ponto da janela; o clique que sobra do soltar não abre o cartão */
  const dlgG = $("dlgGerCartoes");
  if (dlgG && dlgG.addEventListener && !dlgG._toqueLigado) {
    dlgG._toqueLigado = true;
    dlgG.addEventListener("pointermove", (ev) => gerToqueMover(ev), { passive: false });
    dlgG.addEventListener("pointerup", (ev) => gerToqueFim(ev));
    dlgG.addEventListener("pointercancel", () => gerToqueCancelar());
    dlgG.addEventListener("click", (ev) => { if (Date.now() - gerToqueFimEm < 450) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  }
  if ($("btnGerPrevMover")) $("btnGerPrevMover").onclick = () => gerPrevMover();
  if ($("gerDestBusca")) $("gerDestBusca").oninput = () => gerDestPintar();
  if ($("dlgGerDestino") && $("dlgGerDestino").addEventListener) $("dlgGerDestino").addEventListener("keydown", (ev) => { try { gerDestTeclas(ev); } catch (e) {} });
  ["btnGerDestFechar", "btnGerDestX"].forEach((id) => { if ($(id)) $(id).onclick = () => { gerDestNotas = null; $("dlgGerDestino").close(); }; });
  /* (v18.68.0) agrupar, ordenar e ocultar vazias moram num painel "⚙ exibir": três linhas a menos acima da árvore */
  if ($("btnGerArvOpc")) $("btnGerArvOpc").onclick = () => {
    const p = $("gerArvOpc");
    p.hidden = !p.hidden;
    $("btnGerArvOpc").setAttribute("aria-expanded", p.hidden ? "false" : "true");
  };
  if ($("btnGerAbrirTodos")) $("btnGerAbrirTodos").onclick = () => gerAbrirTodos(true);
  if ($("btnGerFecharTodos")) $("btnGerFecharTodos").onclick = () => gerAbrirTodos(false);
  $("btnGerFerrMais").onclick = () => {
    const f = $("btnGerFerrMais").parentNode;
    const aberto = String(f.className).indexOf("ger-ferr-aberto") < 0;
    f.className = "ger-ferr" + (aberto ? " ger-ferr-aberto" : "");
    $("btnGerFerrMais").setAttribute("aria-expanded", aberto ? "true" : "false");
  };
  $("btnGerModoGerenciar").onclick = () => gerAlternarModo("gerenciar");
  $("btnGerModoExportar").onclick = () => gerAlternarModo("exportar");
  $("btnGerDesfazerExport").onclick = () => { gerMoverParaExport = new Map(); gerCartaoMoverParaExport = new Map(); gerPintarArvore(); gerPintarLista(); gerPintarPrevia(); };
  $("gerExpNome").oninput = () => {
    try { localStorage.setItem("eac_deck", $("gerExpNome").value); } catch (e) {}
    gerPintarExport();
  };
  $("gerExpSemRaiz").onchange = gerPintarExport;
  $("gerExpComEdital").onchange = gerPintarExport;
  $("gerExpRamos").onchange = gerPintarExport;
  $("gerExpSemRep").onchange = gerPintarExport;
  $("gerExpSemFracos").onchange = gerPintarExport;
  $("gerExpVazios").onchange = gerPintarExport;
  $("gerExpEstilo").onchange = () => aplicarEstilo($("gerExpEstilo").value);
  $("gerExpTitulo").oninput = () => {
    setTituloGeral($("gerExpTitulo").value);
    if (modoPrevia() === "anki") preview();
  };
  $("btnGerExpTituloDeck").onclick = () => {
    const partes = gerExpRaizAtual().split("::").map((x) => x.trim()).filter(Boolean);
    setTituloGeral(partes.length ? partes[partes.length - 1] : "");
    if (modoPrevia() === "anki") preview();
  };
  $("btnGerExpCopiarCaminho").onclick = async () => {
    await navigator.clipboard.writeText(gerExpRaizAtual());
    $("btnGerExpCopiarCaminho").textContent = t("copy_path_done");
    setTimeout(() => { $("btnGerExpCopiarCaminho").textContent = t("copy_path_btn"); }, 2000);
  };
  $("btnGerLimparCoresExport").onclick = () => { gerCorExport = new Map(); gerPintarLista(); };
  $("btnGerExpMover").onclick = () => {
    const dest = gerDestinosCache[$("gerExpMoverSel").selectedIndex];
    const n = gerMoverMarcadosParaExport(dest);
    $("gerExpMsg").textContent = n ? t("pac_mover_feito", { n, d: dest.nome }) : "";
  };
  $("btnGerExpDesfazerNomes").onclick = () => { gerRenomearExport = new Map(); gerEditandoNome = null; gerPintarExport(); };
  $("btnGerExpApkg").onclick = () => gerAcaoExportar("apkg");
  $("btnGerExpTxt").onclick = () => gerAcaoExportar("txt");
  $("btnGerAbaPastas").onclick = () => gerVista("pastas");
  $("btnGerAbaCartoes").onclick = () => gerVista("cartoes");
  $("btnGerAbaPrevia").onclick = () => gerVista("previa");
  $("gerBusca").oninput = () => { gerRefiltrar(); gerPintar(); };
  $("gerFiltro").onchange = () => { gerRefiltrar(); gerPintar(); };
  $("btnGerMais").onclick = () => { gerMostrando += GER_LIM.visiveis; gerPintarLista(); flashBotao($("btnGerMais")); };
  $("btnGerMarcar").onclick = () => { gerSel = new Set(gerVis.slice(0, gerMostrando).map((_, i) => i)); gerPintarLista(); gerPintarAcoes(); flashBotao($("btnGerMarcar")); };
  $("btnGerLimpar").onclick = () => { gerSel = new Set(); gerPintarLista(); gerPintarAcoes(); flashBotao($("btnGerLimpar")); };
  $("btnGerMarcarTodos").onclick = () => { gerMarcarTodos(); flashBotao($("btnGerMarcarTodos")); };
  $("btnGerMarcarFracos").onclick = () => { gerMarcarPor(gerVisFracos()); flashBotao($("btnGerMarcarFracos")); };
  if ($("btnGerMarcarAvaliados")) $("btnGerMarcarAvaliados").onclick = () => { gerMarcarPor(gerVisAvaliados()); flashBotao($("btnGerMarcarAvaliados")); };
  $("btnGerMarcarLacunas").onclick = () => { gerMarcarPor(gerVisLacunas()); flashBotao($("btnGerMarcarLacunas")); };
  $("btnGerNovaPasta").onclick = gerAbrirNovaPasta;
  $("gerNpEdital").onchange = gerPreencherDiscsNp;
  $("btnGerClassificar").onclick = gerAbrirClassificar;
  $("btnGerExportar").onclick = gerExportarPasta;
  $("btnGerRamos").onclick = gerAbrirRamos;
  $("gerClEdital").onchange = gerPintarClassificar;
  $("gerClGerais").onchange = gerPintarClassificar;
  $("btnGerClMover").onclick = gerConfirmarClassificar;
  $("btnGerClFechar").onclick = () => $("dlgGerClassificar").close();
  $("gerAgrupar").onchange = () => gerTrocarAgrupar($("gerAgrupar").value);
  $("gerOrdenar").onchange = () => gerTrocarOrdem($("gerOrdenar").value);
  if ($("gerOrdenarDisc")) $("gerOrdenarDisc").onchange = () => gerTrocarOrdemDisc($("gerOrdenarDisc").value);
  $("gerOcultarVazias").onchange = () => {
    gerOcultarVazias = !!$("gerOcultarVazias").checked;
    try { localStorage.setItem(GER_CHAVE_VAZIAS, gerOcultarVazias ? "1" : "0"); } catch (e) {}
    gerPintarArvore();
  };
  $("btnGerNpOk").onclick = gerConfirmarNovaPasta;
  $("btnGerNpCancelar").onclick = () => $("dlgGerNovaPasta").close();
  ["gerNpDisc", "gerNpTop"].forEach((id) => {
    $(id).onkeydown = (ev) => { if (ev && ev.key === "Enter") { if (ev.preventDefault) ev.preventDefault(); gerConfirmarNovaPasta(); } };
  });
  $("btnGerApagar").onclick = gerAcaoApagar;
  $("btnGerMover").onclick = () => (gerEhCelular() ? gerDestAbrir(gerMarcados()) : gerAbrirDestinos());
  $("gerPopBusca").oninput = gerPintarDestinosLista;
  $("gerPopBusca").onkeydown = (ev) => {
    if (!ev) return;
    if (ev.key === "Escape") { ev.stopPropagation && ev.stopPropagation(); ev.preventDefault && ev.preventDefault(); gerFecharDestinos(); }
    else if (ev.key === "Enter") { ev.preventDefault && ev.preventDefault(); const it = gerPintarDestinosLista(); if (it.length) gerEscolherDestino(it[0].ch, it[0].concurso); }
  };
  $("btnGerAmpliar").onclick = gerAmpliar;
  $("btnGerPreApagar").onclick = gerAcaoApagarAberto;
  $("btnGerMsgDesfazer").onclick = gerAcaoDesfazer;
  if ($("btnGerCriar")) $("btnGerCriar").onclick = () => gerCriarAbrir();
  if ($("btnGerCriarX")) $("btnGerCriarX").onclick = () => gerCriarFechar();
  if ($("btnGerCriarPedido")) $("btnGerCriarPedido").onclick = () => gerCriarPedido();
  if ($("gerCriarResp")) $("gerCriarResp").oninput = () => gerCriarPintar();
  if ($("btnGerCriarGuardar")) $("btnGerCriarGuardar").onclick = () => gerCriarGuardar();
  if ($("btnGerCriarDesfazer")) $("btnGerCriarDesfazer").onclick = () => gerCriarDesfazer();
  if ($("btnGerCriarBancada")) $("btnGerCriarBancada").onclick = () => gerCriarNaBancada();
  if (typeof document.addEventListener === "function") {
    document.addEventListener("mousedown", (ev) => {
      const p = $("gerPop");
      if (!p || p.hidden) return;
      const alvo = ev && ev.target;
      const dentro = (e) => { for (let x = e; x; x = x.parentNode) { if (x === p || x === $("btnGerMover")) return true; } return false; };
      if (!dentro(alvo)) gerFecharDestinos();
    });
  }
  $("btnGerEditar").onclick = () => { gerAcaoEditar(); flashBotao($("btnGerEditar")); };
  $("btnGerEditSalvar").onclick = gerAcaoSalvarEdicao;
  $("btnGerEditCancelar").onclick = () => {
    gerEditando = false; gerPintarPrevia();
    if (typeof estcAposEditar === "function") estcAposEditar(null, null);
  };
  $("btnGerMelhorar").onclick = gerAcaoMelhorar;
  $("btnGerIaFracos").onclick = () => patFracos(gerVisFracos().map((pos) => gerNotas[gerVis[pos]]), gerPasta);
  $("btnGerDesfazer").onclick = gerAcaoDesfazer;
}
