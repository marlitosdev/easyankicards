/* =====================================================================
 * DECISÕES — o histórico permanente do que o app sugeriu tirar ou trocar, e do que a pessoa decidiu
 *
 * POR QUE EXISTE. Quando o app propõe excluir algo do seu texto (a limpeza da colagem, o artigo
 * repetido a manter, a redação nova de uma versão) ou quando você pede para apagar, a única coisa
 * que ficava era uma linha no registro: "escolhas confirmadas", com uma contagem. Não dava para
 * saber O QUE seria tirado, POR QUE o app sugeriu, o que você DECIDIU item a item, nem se a sugestão
 * estava errada. Sem isso não há como melhorar as regras — e é isso que este histórico guarda:
 *
 *   quando · versão do app · área · REGRA (nome estável, ex. "colagem.cabecalho") · lei · onde ·
 *   o motivo · o trecho proposto (as linhas que sairiam, por inteiro) · o risco · a decisão
 *   (aceitou / recusou / escolheu outra coisa / sem decisão) e por qual caminho (padrão, manual…).
 *
 * NÃO É O REGISTRO DO APP. O registro é uma janela rolante de eventos curtos (200 e 300 linhas): o
 * que é antigo sai. Este é próprio, guarda até ~2.000 decisões na íntegra e, quando passa disso,
 * DOBRA as mais velhas em contagens por regra (as taxas de recusa continuam valendo), em vez de
 * apagá-las. Fica só neste aparelho; "copiar" e "baixar" levam o histórico para quem for orientar
 * as regras. Cada registro aceita o seu julgamento — "sugestão certa" ou "sugestão errada", com
 * uma frase — que é o dado mais valioso para treinar.
 * ===================================================================== */
const DEC_CHAVE = "eac_decisoes";
const DEC_RESUMO_CHAVE = "eac_decisoes_resumo";
let decMax = 2000;             /* quantas decisões ficam na íntegra */
let decMaxChars = 500000;      /* e quantos caracteres, no máximo, no armazenamento */
let decLista = null;           /* o histórico (em memória, espelho do armazenamento) */
let decResumo = null;          /* as contagens por regra das decisões já dobradas */
let decSeq = 0;
let decFiltro = { area: "", decisao: "" };

/* (19.229.0) O QUE COPIAR/BAIXAR. O histórico inteiro passa de 400 decisões (meio megabyte) e quase sempre só
 * interessa o que aconteceu agora há pouco — a lei que acabou de ser incluída. "24h" e "7d" levam só as decisões
 * desse período (o cabeçalho diz qual, e as contagens por regra são as DO PERÍODO); "tudo" é o de sempre, com as
 * contagens já dobradas. A escolha fica lembrada neste aparelho. */
const DEC_PERIODOS = { "24h": 24 * 3600 * 1000, "7d": 7 * 24 * 3600 * 1000, tudo: 0 };
const DEC_PERIODO_CHAVE = "eac_dec_periodo";
let decPeriodo = "";

/* (19.229.0) A HORA É A LOCAL, não a UTC: o "q" de cada registro continua em ISO (UTC, para ordenar e comparar),
 * mas o que se mostra e o que se exporta para leitura dizem a hora do aparelho — "2026-12-01 21:59:16", com o fuso
 * no cabeçalho. Antes, uma decisão das 21h59 de 1º/12 (Brasília) aparecia como "2026-12-02 00:59" e o arquivo
 * baixado nessa noite saía com a data do dia seguinte. */
function decLocal(q, soData) {
  const d = q instanceof Date ? q : new Date(typeof q === "number" ? q : String(q || ""));
  if (isNaN(d.getTime())) return String(q || "");
  const p2 = (n) => String(n).padStart(2, "0");
  const dia = d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  return soData ? dia : dia + " " + p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds());
}
function decFuso() {
  const m = -new Date().getTimezoneOffset(), a = Math.abs(m);
  return "UTC" + (m >= 0 ? "+" : "-") + String(Math.floor(a / 60)).padStart(2, "0") + ":" + String(a % 60).padStart(2, "0");
}

const DEC_AREAS = ["colagem", "repetidos", "versao", "apagar", "ajuste"];
/* "automatico": o app fez sozinho e a pessoa ainda não decidiu (conta como "sem decisão" nas taxas) */
const DEC_DECISOES = ["aceitou", "recusou", "mudou", "escolheu", "sem_decisao", "automatico"];

/* SÍNCRONA de propósito, com o IndexedDB por baixo (idb-decisoes.js, 17.39.0): antes de
 * migrar (_decCache ainda null) lê o localStorage de sempre; depois, usa a cópia que já
 * está em memória — nunca espera promessa nenhuma.
 * A MIGRAÇÃO PODE TERMINAR DEPOIS que algo já leu daqui (decLista já virou [] ou o que
 * havia no localStorage, o que por si só é "truthy" e passaria batido pelo `if (decLista)
 * return` de sempre). Por isso o cache é conferido PRIMEIRO, a cada chamada, e nunca fica
 * escondido atrás do "já carreguei uma vez" — senão uma leitura muito cedo (antes da
 * promessa da migração resolver) travaria decLista na versão velha para a sessão inteira. */
function decCarregar() {
  /* (19.211.0) O RESUMO POR REGRA É LIDO SEMPRE. Ele só era lido junto da lista do localStorage: com as decisões já no
   * IndexedDB (_decCache), a função voltava antes, decResumo ficava null e a tela de decisões quebrava em
   * decPorRegra ("Cannot convert undefined or null to object", 14 vezes até 26/11, na versão atual). */
  if (!decResumo || typeof decResumo !== "object" || Array.isArray(decResumo)) {
    try { decResumo = JSON.parse(localStorage.getItem(DEC_RESUMO_CHAVE) || "{}"); } catch (e) { decResumo = {}; }
    if (!decResumo || typeof decResumo !== "object" || Array.isArray(decResumo)) decResumo = {};
  }
  if (_decCache) { decLista = _decCache; return; }
  if (decLista) return;
  try { decLista = JSON.parse(localStorage.getItem(DEC_CHAVE) || "[]"); } catch (e) { decLista = []; }
  if (!Array.isArray(decLista)) decLista = [];
}

function decLer() { decCarregar(); return decLista; }

/* volta a ler do armazenamento (depois de restaurar um backup, por exemplo) */
function decRecarregar() { decLista = null; decResumo = null; decCarregar(); }

/* substitui a lista inteira e grava — o mesmo contrato de leisGravarTudo(o), para a
 * restauração de backup (backup.js) poder repor as decisões sem depender do localStorage
 * direto, que pode já não ser onde elas moram. */
function decDefinirTudo(lista) {
  decLista = Array.isArray(lista) ? lista : [];
  return decGravar();
}

function decCortar(s, n) { return String(s == null ? "" : s).replace(/\s+$/, "").slice(0, n); }

/* O registro com todos os campos, e cada texto limitado: o histórico não pode crescer sem fim por
 * causa de UMA sugestão com mil linhas (o cabeçalho repetido a cada página de um PDF, por exemplo) */
function decNormalizar(r) {
  const p = r.proposta || {};
  return Object.assign({ id: "", q: "", v: "", area: "", regra: "", origem: "app", lei: "", ref: "",
    motivo: "", risco: "", decisao: "", via: "", escolha: "", feedback: "", nota: "" }, r, {
    motivo: decCortar(r.motivo, 300),
    lei: decCortar(r.lei, 120),
    ref: decCortar(r.ref, 80),
    proposta: {
      acao: decCortar(p.acao, 60),
      amostra: decCortar(p.amostra, 600),
      depois: decCortar(p.depois, 300),
      n: Number(p.n) || 0,
      linhas: (p.linhas || []).slice(0, 60).map((x) => ({ linha: x.linha, texto: decCortar(x.texto, 300) })),
      alertas: (p.alertas || []).slice(0, 8).map((x) => decCortar(x, 40)),
    },
  });
}

/* uma decisão que sai da lista inteira entra nas contagens da sua regra */
function decDobrar(r) {
  const s = decResumo[r.regra] = decResumo[r.regra]
    || { area: r.area, sug: 0, ace: 0, rec: 0, mud: 0, esc: 0, sem: 0, cer: 0, err: 0 };
  s.sug++;
  if (r.decisao === "aceitou") s.ace++;
  else if (r.decisao === "recusou") s.rec++;
  else if (r.decisao === "mudou") s.mud++;
  else if (r.decisao === "escolheu") s.esc++;
  else s.sem++;
  if (r.feedback === "certa") s.cer++;
  if (r.feedback === "errada") s.err++;
}

function decPodar() {
  while (decLista.length > decMax) decDobrar(decLista.shift());
  let tam = decLista.reduce((s, r) => s + JSON.stringify(r).length, 0);
  while (tam > decMaxChars && decLista.length > 1) {
    const r = decLista.shift();
    tam -= JSON.stringify(r).length;
    decDobrar(r);
  }
}

function decGravar() {
  /* (v19.19.0) ainda chegando do IndexedDB: recusa em silêncio (fica no registro) — gravar agora trocaria o histórico
   * inteiro pelo que está na memória */
  if (typeof idbGuardaPodeGravar === "function" && !idbGuardaPodeGravar("decisoes", true)) return false;
  /* "eac_decisoes_resumo" não migrou (fica pequeno para sempre, ver idb-decisoes.js) — sempre no
   * localStorage. "eac_decisoes" (decLista), depois de migrado, grava em memória na hora e manda a
   * gravação de verdade para o IndexedDB em segundo plano, sem que quem chamou espere por ela. */
  if (_decCache) {
    _decCache = decLista;
    try { localStorage.setItem(DEC_RESUMO_CHAVE, JSON.stringify(decResumo)); } catch (e) {}
    _decGravando = decIdbGravarTudo(_decCache).catch((e) => {
      idbGuardaRecusou("decisoes", e);
      try { uiAlert(t("dec_sem_espaco")); } catch (e2) {}
    });
    return true;
  }
  const tenta = () => {
    localStorage.setItem(DEC_CHAVE, JSON.stringify(decLista));
    localStorage.setItem(DEC_RESUMO_CHAVE, JSON.stringify(decResumo));
  };
  try { tenta(); return true; } catch (e) {}
  /* armazenamento cheio: dobra um quarto do que é mais velho e tenta de novo, uma vez */
  try {
    const n = Math.max(1, Math.floor(decLista.length / 4));
    for (let i = 0; i < n && decLista.length > 1; i++) decDobrar(decLista.shift());
    tenta();
    return true;
  } catch (e) { return false; }
}
/* começa a migração em segundo plano assim que DEC_CHAVE existe — não trava nada */
if (typeof decIdbMigrar === "function") decIdbMigrar();

/* Registra várias decisões numa gravação só. Devolve os ids. */
function decRegistrarLote(regs) {
  decCarregar();
  const ids = [];
  (regs || []).forEach((r) => {
    const n = decNormalizar(r);
    n.id = "d" + Date.now().toString(36) + (decSeq++).toString(36) + Math.random().toString(36).slice(2, 5);
    n.q = new Date().toISOString();
    n.v = typeof VERSAO !== "undefined" ? VERSAO : "";
    decLista.push(n);
    ids.push(n.id);
  });
  if (!ids.length) return ids;
  decPodar();
  decGravar();
  return ids;
}

function decRegistrar(r) { return decRegistrarLote([r])[0]; }

/* "sugestão certa" / "sugestão errada" (feedback vazio = tirar o julgamento), com uma frase opcional */
function decMarcar(id, feedback, nota) {
  decCarregar();
  const r = decLista.filter((x) => x.id === id)[0];
  if (!r) return false;
  r.feedback = feedback === "certa" || feedback === "errada" ? feedback : "";
  if (nota !== undefined) r.nota = decCortar(nota, 300);
  else if (!r.feedback) r.nota = "";
  decGravar();
  return true;
}

/* O RISCO de tirar um texto. Linha que cita artigo, parágrafo, prazo, percentual ou valor pode ser
 * lei de verdade: remover isso por engano é o erro caro. Sem esses sinais, é ruído (cabeçalho de
 * página, número de página) e o risco é baixo. */
const DEC_RE_RISCO = /\bArt(?:igo)?s?\.?\s*\d|§|\bpar[áa]grafo\b|\b\d+\s*(?:dias|anos|meses|horas)\b|\d\s*%|R\$/i;
function decRiscoDoTexto(textos) {
  return (textos || []).some((x) => DEC_RE_RISCO.test(String(x))) ? "alto" : "baixo";
}

/* as contagens por regra: o que está na íntegra + o que já foi dobrado.
 * (19.229.0) Com uma LISTA (as decisões de um período), conta só ela — o que foi dobrado não tem data. */
function decPorRegra(lista) {
  decCarregar();
  const m = {};
  if (!lista) Object.keys(decResumo || {}).forEach((k) => { m[k] = Object.assign({ regra: k }, decResumo[k]); });
  (lista || decLista || []).forEach((r) => {
    const s = m[r.regra] = m[r.regra]
      || { regra: r.regra, area: r.area, sug: 0, ace: 0, rec: 0, mud: 0, esc: 0, sem: 0, cer: 0, err: 0 };
    s.sug++;
    if (r.decisao === "aceitou") s.ace++;
    else if (r.decisao === "recusou") s.rec++;
    else if (r.decisao === "mudou") s.mud++;
    else if (r.decisao === "escolheu") s.esc++;
    else s.sem++;
    if (r.feedback === "certa") s.cer++;
    if (r.feedback === "errada") s.err++;
  });
  return Object.keys(m).map((k) => {
    const s = m[k];
    /* a taxa de RECUSA só conta quem decidiu entre aceitar e recusar: "escolheu" e "sem decisão" ficam de fora */
    const decididas = s.ace + s.rec + s.mud;
    return Object.assign(s, { decididas, taxaRecusa: decididas ? (s.rec + s.mud) / decididas : 0,
      revisar: decididas >= 5 && (s.rec + s.mud) / decididas >= 0.3 });
  }).sort((x, y) => y.sug - x.sug || (x.regra < y.regra ? -1 : 1));
}

function decPeriodoAtual() {
  if (!decPeriodo) { try { decPeriodo = localStorage.getItem(DEC_PERIODO_CHAVE) || ""; } catch (e) {} }
  if (!Object.prototype.hasOwnProperty.call(DEC_PERIODOS, decPeriodo)) decPeriodo = "24h";
  return decPeriodo;
}

function decDefinirPeriodo(p) {
  if (!Object.prototype.hasOwnProperty.call(DEC_PERIODOS, p)) return false;
  decPeriodo = p;
  try { localStorage.setItem(DEC_PERIODO_CHAVE, p); } catch (e) {}
  return true;
}

/* as decisões do período (da mais velha para a mais nova, como na lista); "tudo" (ou um período que não existe) = todas.
 * Registro sem data legível fica de fora de "24h" e "7d" — não há como saber se é recente. */
function decDoPeriodo(p, agora) {
  decCarregar();
  const ms = DEC_PERIODOS[p];
  if (!ms) return decLista.slice();
  const desde = (agora || Date.now()) - ms;
  return decLista.filter((r) => { const q = Date.parse(r.q); return !isNaN(q) && q >= desde; });
}

/* O histórico em linhas de JSON (uma por linha): a primeira é o cabeçalho, com as estatísticas por regra.
 * (19.229.0) Com um período ("24h", "7d"), só as decisões dele; sem período (ou "tudo"), o histórico todo. */
function decExportar(periodo, agora) {
  decCarregar();
  const parcial = !!DEC_PERIODOS[periodo];
  const lista = parcial ? decDoPeriodo(periodo, agora) : decLista;
  const cab = { tipo: "cabecalho", app: typeof VERSAO !== "undefined" ? VERSAO : "", gerado: decLocal(agora || Date.now()), fuso: decFuso(),
    registros: lista.length, regras: decPorRegra(parcial ? lista : undefined) };
  if (parcial) Object.assign(cab, { periodo, desde: decLocal((agora || Date.now()) - DEC_PERIODOS[periodo]), totalNoAparelho: decLista.length });
  /* "quando" = o "q" na hora local, logo depois dele */
  const comQuando = (r) => { const o = {}; Object.keys(r).forEach((k) => { o[k] = r[k]; if (k === "q") o.quando = decLocal(r.q); }); return o; };
  return [JSON.stringify(cab)].concat(lista.map((r) => JSON.stringify(Object.assign({ tipo: "decisao" }, comQuando(r))))).join("\n") + "\n";
}

function decLimpar() {
  decLista = [];
  decResumo = {};
  decGravar();
}

/* ---------------------------------------------------------------------
 * A TELA
 * ------------------------------------------------------------------ */
function decTituloDaRegra(regra) {
  const s = String(regra || "");
  const k = /^colagem\./.test(s) ? "lei_pre_g_" + s.slice(8) : "dec_r_" + s.replace(/\./g, "_");
  const v = t(k);
  return v === k ? s : v;
}

/* (19.229.0) na hora local (era o ISO em UTC cortado) */
function decDataCurta(iso) { return decLocal(iso).slice(0, 16); }

function decRegraEl(s) {
  const el = document.createElement("div");
  el.className = "dec-regra" + (s.revisar ? " dec-regra-alerta" : "");
  const tit = document.createElement("span");
  tit.className = "dec-regra-tit";
  tit.textContent = decTituloDaRegra(s.regra);
  const num = document.createElement("span");
  num.className = "nota";
  num.textContent = t("dec_regra_linha", { s: s.sug, r: s.rec + s.mud, p: Math.round(s.taxaRecusa * 100) })
    + (s.err ? " · " + t("dec_regra_erradas", { n: s.err }) : "");
  el.append(tit, num);
  if (s.revisar) {
    const av = document.createElement("span");
    av.className = "dec-regra-aviso";
    av.textContent = t("dec_regra_alerta");
    el.append(av);
  }
  return el;
}

function decItemEl(r) {
  const it = document.createElement("div");
  it.className = "duv-item dec-item";
  const cab = document.createElement("div");
  cab.className = "duv-titulo";
  cab.textContent = decDataCurta(r.q) + " · " + decTituloDaRegra(r.regra);
  const bd = document.createElement("span");
  bd.className = "dec-badge dec-b-" + r.decisao;
  bd.textContent = t("dec_d_" + r.decisao);
  cab.append(" ", bd);
  if (r.risco) {
    const rk = document.createElement("span");
    rk.className = "dec-risco dec-risco-" + r.risco;
    rk.textContent = t("dec_risco_" + r.risco);
    cab.append(" ", rk);
  }
  it.append(cab);
  const onde = document.createElement("div");
  onde.className = "nota";
  onde.textContent = [r.lei, r.ref, r.origem === "pessoa" ? t("dec_origem_pessoa") : ""].filter(Boolean).join(" · ");
  it.append(onde);
  if (r.motivo) {
    const m = document.createElement("div");
    m.className = "nota";
    m.textContent = t("dec_porque") + " " + r.motivo;
    it.append(m);
  }
  const p = r.proposta || {};
  const det = document.createElement("details");
  det.className = "dec-prop";
  const sm = document.createElement("summary");
  sm.textContent = t("dec_ver_proposta");
  det.append(sm);
  const ac = document.createElement("div");
  ac.className = "nota";
  ac.textContent = [p.acao, p.n ? t("dec_n_itens", { n: p.n }) : "", r.escolha ? t("dec_escolheu", { e: r.escolha }) : ""].filter(Boolean).join(" · ");
  det.append(ac);
  if (p.amostra) { const a = document.createElement("div"); a.className = "dec-trecho"; a.textContent = p.amostra; det.append(a); }
  (p.linhas || []).forEach((x) => {
    const l = document.createElement("div");
    l.className = "dec-trecho";
    l.textContent = t("dec_linha", { l: x.linha }) + " " + x.texto;
    det.append(l);
  });
  if (p.depois) { const d = document.createElement("div"); d.className = "dec-trecho dec-depois"; d.textContent = "→ " + p.depois; det.append(d); }
  if ((p.alertas || []).length) { const a = document.createElement("div"); a.className = "nota"; a.textContent = t("dec_alertas") + " " + p.alertas.join(", "); det.append(a); }
  it.append(det);

  const acoes = document.createElement("div");
  acoes.className = "dec-acoes";
  const fb = (qual, chave) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min dec-fb dec-fb-" + qual + (r.feedback === qual ? " btn-min-ok" : "");
    b.textContent = t(chave);
    b.onclick = () => { decMarcar(r.id, r.feedback === qual ? "" : qual); decPintar(); };
    return b;
  };
  acoes.append(fb("certa", "dec_certa"), fb("errada", "dec_errada"));
  if (r.feedback === "errada") {
    const c = document.createElement("input");
    c.type = "text";
    c.className = "dec-nota mat-busca";
    c.placeholder = t("dec_nota_ph");
    c.value = r.nota || "";
    c.onchange = () => { decMarcar(r.id, "errada", c.value); };
    acoes.append(c);
  }
  it.append(acoes);
  return it;
}

function decPintar() {
  const cx = $("decLista");
  if (!cx) return;
  decCarregar();
  const st = decPorRegra();
  const tot = st.reduce((s, x) => s + x.sug, 0);
  const soma = (k) => st.reduce((s, x) => s + x[k], 0);
  $("decResumo").textContent = tot
    ? t("dec_resumo", { n: tot, a: soma("ace"), r: soma("rec"), m: soma("mud"), s: soma("sem"), e: soma("err") })
    : "";
  /* por regra */
  const rg = $("decRegras");
  rg.innerHTML = "";
  if (st.length) {
    const h = document.createElement("div");
    h.className = "lei-mapa-tit";
    h.textContent = t("dec_regras_tit");
    rg.append(h);
    st.forEach((s) => rg.append(decRegraEl(s)));
  }
  /* filtros */
  const fx = $("decFiltros");
  fx.innerHTML = "";
  [["area", ["", ].concat(DEC_AREAS), (v) => (v ? t("dec_area_" + v) : t("dec_f_todas"))],
   ["decisao", [""].concat(DEC_DECISOES), (v) => (v ? t("dec_d_" + v) : t("dec_d_todas"))]].forEach(([campo, valores, rot]) => {
    valores.forEach((v) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-min" + (decFiltro[campo] === v ? " mat-ligado" : "");
      b.id = "btnDecF_" + campo + "_" + (v || "todas");
      b.textContent = rot(v);
      b.onclick = () => { decFiltro[campo] = v; decPintar(); };
      fx.append(b);
    });
  });
  decPintarPeriodo();
  /* a lista, do mais novo para o mais velho */
  cx.innerHTML = "";
  const todas = decLista.slice().reverse().filter((r) =>
    (!decFiltro.area || r.area === decFiltro.area) && (!decFiltro.decisao || r.decisao === decFiltro.decisao));
  if (!todas.length) {
    const p = document.createElement("p");
    p.className = "nota";
    p.textContent = t(tot ? "dec_vazio_filtro" : "dec_vazio");
    cx.append(p);
    return;
  }
  todas.slice(0, 100).forEach((r) => cx.append(decItemEl(r)));
  if (todas.length > 100) {
    const m = document.createElement("p");
    m.className = "nota";
    m.textContent = t("dec_mais", { n: todas.length - 100 });
    cx.append(m);
  }
}

/* o que copiar/baixar: "últimas 24 h (n)", "últimos 7 dias (n)", "tudo (n)" — e os dois botões dizem o período */
function decPintarPeriodo() {
  const px = $("decPeriodo");
  if (!px) return;
  const atual = decPeriodoAtual();
  px.innerHTML = "";
  const rot = document.createElement("span");
  rot.className = "nota";
  rot.textContent = t("dec_periodo_rot");
  px.append(rot);
  Object.keys(DEC_PERIODOS).forEach((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-min" + (p === atual ? " mat-ligado" : "");
    b.id = "btnDecP_" + p;
    b.textContent = t("dec_periodo_" + p, { n: decDoPeriodo(p).length });
    b.onclick = () => { decDefinirPeriodo(p); decPintarPeriodo(); };
    px.append(b);
  });
  const c = $("btnDecCopiar"), d = $("btnDecBaixar");
  if (c) c.textContent = t("dec_copiar_" + atual);
  if (d) d.textContent = t("dec_baixar_" + atual);
}

function decAbrir() {
  if (!$("dlgDecisoes")) return false;
  decFiltro = { area: "", decisao: "" };
  decPintar();
  abrirModal("dlgDecisoes");
  return true;
}

/* (19.229.0) sem nada no período, avisa em vez de copiar um arquivo só com o cabeçalho */
function decNadaNoPeriodo(p) {
  if (!DEC_PERIODOS[p] || decDoPeriodo(p).length) return false;
  try { uiAlert(t("dec_periodo_vazio_" + p)); } catch (e) {}
  return true;
}

function decCopiar(periodo) {
  const p = periodo || decPeriodoAtual();
  if (decNadaNoPeriodo(p)) return "";
  const txt = decExportar(p);
  const n = decDoPeriodo(p).length;
  const ok = () => { try { toastMsg(t("dec_copiado_n", { n }), 1800); } catch (e) {} };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(ok, () => { try { leiRelatorioMostrar(txt); } catch (e) {} });
      return txt;
    }
  } catch (e) {}
  try { leiRelatorioMostrar(txt); } catch (e) {}
  return txt;
}

function decBaixar(periodo) {
  const p = periodo || decPeriodoAtual();
  if (decNadaNoPeriodo(p)) return "";
  const txt = decExportar(p);
  const sufixo = DEC_PERIODOS[p] ? "-" + p : "";
  try { baixarArquivo(txt, "eac-decisoes-" + decLocal(Date.now(), true) + sufixo + ".jsonl", "application/x-ndjson"); } catch (e) {}
  return txt;
}

/* APAGAR O HISTÓRICO É UMA EXCLUSÃO, e segue a mesma regra: mostra o que se perde */
async function decApagar() {
  decCarregar();
  const st = decPorRegra();
  const n = st.reduce((s, x) => s + x.sug, 0);
  if (!n) return false;
  const ok = await uiConfirm(t("dec_apagar_conf", { n, r: st.length, e: st.reduce((s, x) => s + x.err, 0) }));
  if (!ok) return false;
  decLimpar();
  decPintar();
  return true;
}

function decLigar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnDecCopiar", () => decCopiar());
  liga("btnDecBaixar", () => decBaixar());
  liga("btnDecApagar", () => decApagar());
  liga("btnDecFechar", () => $("dlgDecisoes").close());
  liga("btnDecX", () => $("dlgDecisoes").close());
  liga("btnLeiLogDecisoes", () => decAbrir());
  liga("btnLeiBibDecisoes", () => decAbrir());
}
decLigar();
