/* =====================================================================
 * A IA NA REVISÃO DA COLAGEM (19.232.0)
 *
 * O PEDIDO: "onde está o botão de pedir ajuda para a IA decidir o que precisa ser feito? Criar uma interface de
 * correção onde a IA ajude o usuário a corrigir as lacunas e erros apontados ou os pontos que precisem de ajuste."
 *
 * COMO, SEM PÔR A LEI EM RISCO (a mesma regra dos artigos repetidos, 19.225.0):
 *  · a IA NÃO reescreve a lei. Ela recebe os PONTOS PARA CONFERIR e as SUGESTÕES da limpeza, cada um com as linhas
 *    numeradas do texto, e só ESCOLHE entre as ações que o app já tem: aplicar ou não cada sugestão; separar, manter ou
 *    descartar cada anexo; e, para cada ponto, dizer se dá para seguir, se é preciso olhar a fonte oficial ou o que
 *    corrigir à mão;
 *  · cada resposta traz a EVIDÊNCIA: o número da linha e um trecho copiado do texto. O app confere se o trecho está
 *    mesmo ali (até 3 linhas para cima ou para baixo, no texto colado ou no limpo). Só a sugestão com evidência
 *    conferida entra em "usar todas as conferidas"; a outra pede "usar mesmo assim", uma por uma;
 *  · apagar linha com cara de texto de lei (19.232.0, riscoLei) nunca entra no "usar todas": só uma a uma;
 *  · o que foi decidido pela IA vai para o histórico de decisões com o caminho "ia".
 * ===================================================================== */
const LPI_ACOES = { APLICAR: true, NAO_APLICAR: false, SEPARAR: "separar", MANTER: "manter", DESCARTAR: "descartar" };
const LPI_ACOES_PONTO = ["SEGUIR", "CONFERIR_NO_ORIGINAL", "CORRIGIR_A_MAO"];
/* os grupos que vão à IA (as trocas seguras — grafia, letras, invisíveis — não precisam dela), na ordem do risco */
const LPI_GRUPOS = ["cabecalho", "sumario", "pagina", "anexo", "tachado", "remissao", "quebra"];
const LPI_MAX_SUGESTOES = 40;

function lpiEstado(c) {
  const x = c || (typeof leiPreCtx !== "undefined" ? leiPreCtx : null);
  if (!x) return {};
  x.ia = x.ia || { aberto: false, resp: "", res: null, aplicadas: {} };
  return x.ia;
}
/* a linha como vai no pedido: sem quebras, cortada, e sem as aspas « » que delimitam a evidência */
function lpiLinha(s, max) {
  const x = String(s == null ? "" : s).replace(/\s+/g, " ").trim().replace(/«/g, "‹").replace(/»/g, "›");
  return x.length > (max || 180) ? x.slice(0, max || 180) + "…" : x;
}
function lpiTrecho(L, nums, marca, rotulo) {
  return nums.filter((n) => n >= 1 && n <= L.length && String(L[n - 1]).trim())
    .map((n) => "[" + rotulo + "] " + n + (marca[n] ? " ▸ " : " | ") + lpiLinha(L[n - 1])).join("\n");
}
/* as linhas vivas mais próximas de n, para cima (d<0) ou para baixo */
function lpiVizinhas(L, n, d, q) {
  const out = [];
  for (let k = n + d; k >= 1 && k <= L.length && out.length < q; k += d) if (String(L[k - 1]).trim()) out.push(k);
  return d < 0 ? out.reverse() : out;
}

/* as sugestões que vão à IA: as que apagam ou mudam a estrutura, as de risco primeiro */
function lpiSugestoes(c) {
  const ms = ((c && c.pre && c.pre.mudancas) || []).filter((m) => LPI_GRUPOS.indexOf(m.grupo) >= 0);
  return ms.slice().sort((a, b) => ((b.riscoLei || []).length ? 1 : 0) - ((a.riscoLei || []).length ? 1 : 0)
    || LPI_GRUPOS.indexOf(a.grupo) - LPI_GRUPOS.indexOf(b.grupo) || a.linhas[0] - b.linhas[0]).slice(0, LPI_MAX_SUGESTOES);
}
function lpiSugestaoTexto(c, m, L) {
  const marca = {};
  let nums = [];
  if (m.grupo === "anexo") {
    const a = m.linhas[0], b = m.linhas[1];
    marca[a] = true;
    const corpo = [];
    for (let k = a; k <= b && corpo.length < 4; k++) if (String(L[k - 1] || "").trim()) corpo.push(k);
    const fim = [];
    for (let k = b; k > a && fim.length < 2; k--) if (String(L[k - 1] || "").trim() && corpo.indexOf(k) < 0) fim.unshift(k);
    nums = lpiVizinhas(L, a, -1, 2).concat(corpo, fim, lpiVizinhas(L, b, 1, 2));
    return "anexo «" + lpiLinha(m.titulo || "", 100) + "» · linhas " + a + "–" + b + " (" + (b - a + 1) + " linhas)\n" + lpiTrecho(L, nums, marca, "colado");
  }
  if (m.grupo === "quebra") {
    const pares = (m.pares || []).slice(0, 4);
    pares.forEach((p) => { marca[p[1]] = true; nums.push(p[0], p[1]); });
    return t("lei_pre_item_quebra", { n: m.ocorrencias }) + " (os " + pares.length + " primeiros pares)\n" + lpiTrecho(L, nums, marca, "colado");
  }
  const alvo = (m.linhas || []).slice(0, 4);
  alvo.forEach((n) => { marca[n] = true; });
  nums = lpiVizinhas(L, alvo[0], -1, 1).concat(alvo, lpiVizinhas(L, alvo[alvo.length - 1], 1, 1));
  const tot = (m.linhas || []).length;
  return t("lei_pre_g_" + m.grupo) + " · " + tot + " linha(s)" + (tot > 4 ? " (as 4 primeiras abaixo)" : "")
    + ((m.riscoLei || []).length ? " · ATENÇÃO: " + m.riscoLei.length + " linha(s) com cara de texto de lei" : "") + "\n" + lpiTrecho(L, nums, marca, "colado");
}

/* os pontos para conferir do texto como ficaria (o "como vai ficar" e a numeração, com o trecho de cada um) */
function lpiPontos(c) {
  let res, arts;
  try {
    res = leiAplicarPreprocesso(c.texto, c.pre.mudancas, c.decisoes);
    arts = leiLerLei(res.texto, { recusados: c.ajRec }).artigos;
  } catch (e) { return { lista: [], limpo: [] }; }
  const limpo = String(res.texto || "").split("\n");
  const lista = [];
  try {
    /* (19.235.0) o ponto com linha (as conferências da árvore) leva o trecho, como os da numeração */
    leiComoConferencias(c, res, arts).conferir.filter((p) => p.tipo !== "numeracao").forEach((p) => {
      const n = Number(p.linha) || 0;
      const marca = {}; if (n) marca[n] = true;
      const nums = n ? lpiVizinhas(limpo, n, -1, 3).concat([n], lpiVizinhas(limpo, n, 1, 2)) : [];
      lista.push({ tipo: p.tipo, texto: leiComoTexto(p), trecho: n ? lpiTrecho(limpo, nums, marca, "limpo") : "" });
    });
  } catch (e) {}
  try {
    if (arts.length >= LEI_NUMERACAO_MIN_ARTIGOS && !c.semNumeracao && !leiEhAlteradora(c.texto)) {
      const num = leiNumeracao(arts);
      leiNumeracaoLinhas(num.problemas).forEach((q, i) => {
        const p = num.problemas[i];
        const n = Number(p && p.linha) || 0;
        const marca = {}; if (n) marca[n] = true;
        const nums = n ? lpiVizinhas(limpo, n, -1, 3).concat([n], lpiVizinhas(limpo, n, 1, 2)) : [];
        lista.push({ tipo: "numeracao", texto: q.texto, trecho: lpiTrecho(limpo, nums, marca, "limpo") });
      });
    }
  } catch (e) {}
  return { lista: lista.slice(0, 20), limpo };
}

function lpiPedido(c0) {
  const c = c0 || leiPreCtx;
  if (!c || !c.pre) return "";
  const L = String(c.texto || "").split("\n");
  const sugs = lpiSugestoes(c);
  const total = ((c.pre && c.pre.mudancas) || []).filter((m) => LPI_GRUPOS.indexOf(m.grupo) >= 0).length;
  const P = lpiPontos(c);
  const atual = (m) => {
    const d = (c.decisoes || {})[m.id];
    return m.grupo === "anexo" ? String(d || "separar").toUpperCase() : (d ? "APLICAR" : "NAO_APLICAR");
  };
  const sugTxt = sugs.map((m) => "[SUGESTAO " + m.id + "] — escolha atual: " + atual(m) + "\n" + lpiSugestaoTexto(c, m, L)).join("\n\n")
    + (total > sugs.length ? "\n\n(… e mais " + (total - sugs.length) + " sugestões do mesmo tipo, que não vieram neste pedido)" : "");
  const pTxt = P.lista.length ? P.lista.map((p, i) => "[PONTO " + (i + 1) + "] " + p.texto + (p.trecho ? "\n" + p.trecho : "")).join("\n\n") : t("lpi_sem_pontos");
  const formato = (sugs.length ? "[SUGESTAO " + sugs[0].id + "]\nACAO: " + (sugs[0].grupo === "anexo" ? "SEPARAR | MANTER | DESCARTAR" : "APLICAR | NAO_APLICAR") + " | INCERTO\nMOTIVO: uma frase\nEVIDENCIA: " + (sugs[0].grupo === "anexo" ? sugs[0].linhas[0] : sugs[0].linhas[0]) + " «trecho copiado exatamente»\n" : "")
    + (P.lista.length ? "[PONTO 1]\nACAO: SEGUIR | CONFERIR_NO_ORIGINAL | CORRIGIR_A_MAO | INCERTO\nDIAGNOSTICO: uma ou duas frases (se CORRIGIR_A_MAO: o que mudar, onde)\nEVIDENCIA: 123 «trecho copiado exatamente»\nFONTE: (opcional) o endereço oficial consultado\n" : "") + "[FIM]";
  return t("lpi_pedido", { lei: (typeof leiDupIaNomeLei === "function" ? leiDupIaNomeLei(c) : ""), formato, pontos: pTxt, sugestoes: sugTxt || t("lpi_sem_sugestoes") });
}

/* um trecho citado está perto da linha dita (até 3 para cima ou para baixo) no texto colado ou no limpo? */
function lpiAchou(linhasA, linhasB, n, trecho) {
  const perto = (L) => {
    if (!L || !L.length) return "";
    const a = Math.max(1, n - 3), b = Math.min(L.length, n + 3);
    return leiDupIaNorm(L.slice(a - 1, b).join(" ")).replace(/[«»‹›]/g, "");
  };
  return leiDupIaAchou(perto(linhasA), trecho) || leiDupIaAchou(perto(linhasB), trecho);
}
/* A RESPOSTA → { sugs: [{id, m, acao, valor, motivo, evid, evidOk, erro}], pontos: [{n, acao, diag, evid, evidOk, fonte}], erro } */
function lpiLer(resp, c0) {
  const c = c0 || leiPreCtx;
  const s = String(resp || "").replace(/\r/g, "");
  const out = { sugs: [], pontos: [], erro: "" };
  const re = /^[\s>*_#-]*\[\s*(SUGEST[ÃA]O|PONTO)\s+([^\]\s]+)\s*\]/gim;
  const marcas = [];
  let m;
  while ((m = re.exec(s)) !== null) marcas.push({ tipo: /^P/i.test(m[1]) ? "ponto" : "sug", chave: m[2].trim(), ini: m.index, corpo: m.index + m[0].length });
  if (!marcas.length) { out.erro = "formato"; return out; }
  const A = String(c.texto || "").split("\n");
  let B = [];
  try { B = String(leiAplicarPreprocesso(c.texto, c.pre.mudancas, c.decisoes).texto || "").split("\n"); } catch (e) { B = []; }
  marcas.forEach((mk, i) => {
    let bloco = s.slice(mk.corpo, i + 1 < marcas.length ? marcas[i + 1].ini : s.length);
    const f = bloco.search(/^\s*\[FIM\]/im);
    if (f >= 0) bloco = bloco.slice(0, f);
    const campo = (nome) => { const r = bloco.match(new RegExp("^[\\s>*_#-]*" + nome + "[\\s*_]*[:=]\\s*(.+)$", "im")); return r ? r[1].replace(/[*_]+$/g, "").trim() : ""; };
    /* a primeira ação conhecida da linha ("NÃO APLICAR", "Corrigir à mão (…)" → NAO_APLICAR, CORRIGIR_A_MAO) */
    const acaoCru = campo("A[ÇC][ÃA]O").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[\s-]+/g, "_");
    const am = acaoCru.match(/NAO_APLICAR|APLICAR|SEPARAR|MANTER|DESCARTAR|SEGUIR|CONFERIR_NO_ORIGINAL|CORRIGIR_A_MAO|INCERTO/);
    const acao = am ? am[0] : acaoCru;
    const evid = [];
    const ie = bloco.search(/^[\s>*_#-]*EVID[ÊE]NCIA/im);
    if (ie >= 0) {
      let ev = bloco.slice(ie).replace(/^[^:=]*[:=]/, "");
      const fe = ev.search(/^[\s>*_#-]*(?:FONTE|MOTIVO|DIAGN[ÓO]STICO|A[ÇC][ÃA]O)[\s*_]*[:=]/im);
      if (fe >= 0) ev = ev.slice(0, fe);
      const rx = /(\d{1,6})\s*[:|\-–]?\s*[«"“]([^»"”]{3,})[»"”]/g;
      let e;
      while ((e = rx.exec(ev)) !== null && evid.length < 6) evid.push({ n: Number(e[1]), t: e[2].trim() });
    }
    evid.forEach((e) => { e.ok = lpiAchou(A, B, e.n, e.t); });
    const evidOk = evid.length > 0 && evid.every((e) => e.ok);
    if (mk.tipo === "sug") {
      const mud = ((c.pre && c.pre.mudancas) || []).filter((x) => x.id === mk.chave)[0];
      const r = { id: mk.chave, m: mud || null, acao, valor: undefined, motivo: campo("MOTIVO").slice(0, 400), evid, evidOk, erro: "" };
      if (!mud) r.erro = "id";
      else if (/^INCERT/.test(acao)) r.acao = "INCERTO";
      else if (!(acao in LPI_ACOES) || (mud.grupo === "anexo") !== (typeof LPI_ACOES[acao] === "string")) r.erro = "acao";
      else r.valor = LPI_ACOES[acao];
      out.sugs.push(r);
    } else {
      const n = parseInt(mk.chave, 10);
      out.pontos.push({ n: isNaN(n) ? 0 : n, acao: LPI_ACOES_PONTO.indexOf(acao) >= 0 ? acao : (/^INCERT/.test(acao) ? "INCERTO" : ""),
        diag: campo("DIAGN[ÓO]STICO").slice(0, 600), fonte: campo("FONTE").slice(0, 300), evid, evidOk });
    }
  });
  return out;
}

/* usar a escolha da IA para uma sugestão (forcar = "usar mesmo assim", sem evidência conferida) */
function lpiUsar(id, forcar) {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c || !st.res) return false;
  const r = st.res.sugs.filter((x) => x.id === id)[0];
  if (!r || r.erro || r.valor === undefined || !r.m) return false;
  if (!r.evidOk && !forcar) return false;
  c.decisoes[id] = r.valor;
  st.aplicadas[id] = r.valor;
  try { leiReg("gravar", "revisão da colagem: escolha da IA usada", id + " → " + r.acao + (r.evidOk ? " · evidência confere" : " · MESMO ASSIM (evidência não confere)")); } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  return true;
}
/* as conferidas de uma vez — menos apagar linha com cara de lei, que vai uma a uma */
function lpiUsarTodas() {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c || !st.res) return 0;
  let n = 0;
  st.res.sugs.forEach((r) => {
    if (r.erro || r.valor === undefined || !r.m || !r.evidOk) return;
    if ((r.m.riscoLei || []).length && r.valor === true) return;
    if (c.decisoes[r.id] === r.valor) { st.aplicadas[r.id] = r.valor; return; }
    c.decisoes[r.id] = r.valor;
    st.aplicadas[r.id] = r.valor;
    n++;
  });
  try { leiReg("gravar", "revisão da colagem: escolhas conferidas da IA usadas", n + " mudança(s)"); } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  try { toastMsg(t("lpi_usadas", { n }), 4000); } catch (e) {}
  return n;
}
function lpiLerResposta() {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c) return null;
  st.res = lpiLer(st.resp, c);
  st.aberto = true;
  try {
    const ok = st.res.sugs.filter((r) => r.evidOk && !r.erro).length;
    leiReg("gravar", "revisão da colagem: resposta da IA lida", st.res.erro ? "formato não reconhecido"
      : st.res.sugs.length + " sugestão(ões) (" + ok + " com evidência conferida) · " + st.res.pontos.length + " ponto(s)");
  } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  return st.res;
}
function lpiCopiar() {
  const txt = lpiPedido(leiPreCtx);
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  try { toast("lpi_copiado"); } catch (e) {}
  try { leiReg("gravar", "revisão da colagem: pedido à IA copiado", txt.length + " caracteres"); } catch (e) {}
  return txt;
}
function lpiAbrir() {
  const st = lpiEstado(leiPreCtx);
  st.aberto = true;
  if (typeof leiPrePintar === "function") leiPrePintar();
  /* no centro: no alto, o topo fixo da revisão (os números, o mapa) cobriria o título do painel */
  try { const el = $("leiPreIaPainel"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); } catch (e) {}
  return true;
}

/* O PAINEL: o pedido (copiar ou mandar ao Gemini), a caixa da resposta e, lida, o que a IA disse de cada item */
function lpiEl(c) {
  const st = lpiEstado(c);
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const det = el("details", "lei-pre-ia");
  det.id = "leiPreIaPainel";
  det.open = !!st.aberto;
  det.ontoggle = () => { st.aberto = det.open; };
  det.append(el("summary", "lei-pre-ia-sm", t("lpi_sm")));
  det.append(el("p", "nota", t("lpi_aj")));
  const ac = el("div", "lei-pre-ia-acoes");
  const cp = el("button", "btn-min", t("lpi_copiar"));
  cp.type = "button"; cp.id = "btnLpiCopiar";
  cp.onclick = () => lpiCopiar();
  ac.append(cp);
  if (typeof jurIaBotao === "function") {
    try { ac.append(jurIaBotao({ id: "lpiGm", pedido: () => lpiPedido(leiPreCtx), destino: "lpiResp", busca: true, rotulo: "revisão da colagem", modulo: "LEI", depois: () => lpiLerResposta() })); } catch (e) {}
  }
  det.append(ac);
  const ta = el("textarea", "lei-pre-ia-resp");
  ta.id = "lpiResp";
  ta.rows = 4;
  ta.placeholder = t("lpi_ph");
  ta.value = st.resp || "";
  ta.oninput = () => { st.resp = ta.value; };
  const ler = el("button", "btn-min btn-min-ok", t("lpi_ler"));
  ler.type = "button"; ler.id = "btnLpiLer";
  ler.onclick = () => lpiLerResposta();
  det.append(ta, ler);
  if (st.res) det.append(lpiResEl(c, st));
  return det;
}
function lpiResEl(c, st) {
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const box = el("div", "lei-pre-ia-res");
  box.id = "lpiRes";
  const r = st.res;
  if (r.erro) { box.append(el("p", "lei-pre-ia-alerta", t("lpi_r_formato"))); return box; }
  const conferidas = r.sugs.filter((x) => !x.erro && x.valor !== undefined && x.evidOk && !((x.m.riscoLei || []).length && x.valor === true)
    && c.decisoes[x.id] !== x.valor);
  if (conferidas.length) {
    const bt = el("button", "btn-min btn-min-ok", t("lpi_usar_todas", { n: conferidas.length }));
    bt.type = "button"; bt.id = "btnLpiUsarTodas";
    bt.onclick = () => lpiUsarTodas();
    box.append(bt);
  }
  const ev = (lst) => {
    const d = el("div", "lei-pre-ia-ev");
    lst.forEach((e) => d.append(el("div", e.ok ? "lei-pre-ia-ok" : "lei-pre-ia-alerta", (e.ok ? "✓ " : "✗ ") + t(e.ok ? "lpi_ev_ok" : "lpi_ev_nao", { n: e.n }) + " «" + e.t.slice(0, 160) + "»")));
    if (!lst.length) d.append(el("div", "lei-pre-ia-alerta", "✗ " + t("lpi_ev_sem")));
    return d;
  };
  r.pontos.forEach((p) => {
    const it = el("div", "lei-pre-ia-item");
    it.id = "lpiPonto_" + p.n;
    it.append(el("div", "lei-pre-ia-tit", t("lpi_ponto", { n: p.n }) + " — " + t("lpi_acao_" + (p.acao || "INCERTO").toLowerCase())));
    if (p.diag) it.append(el("div", "", p.diag));
    if (p.fonte) it.append(el("div", "nota", t("lpi_fonte", { f: p.fonte })));
    it.append(ev(p.evid));
    box.append(it);
  });
  r.sugs.forEach((x) => {
    const it = el("div", "lei-pre-ia-item");
    it.id = "lpiSug_" + String(x.id).replace(/[^A-Za-z0-9]/g, "_");
    const rot = x.m ? t("lei_pre_g_" + x.m.grupo) + " (" + (x.m.grupo === "anexo" ? x.m.linhas[0] + "–" + x.m.linhas[1] : x.m.linhas.slice(0, 3).join(", ") + (x.m.linhas.length > 3 ? "…" : "")) + ")" : x.id;
    it.append(el("div", "lei-pre-ia-tit", rot + " → " + (x.erro ? t("lpi_r_" + x.erro) : t("lpi_acao_" + String(x.acao).toLowerCase()))));
    if (x.motivo) it.append(el("div", "", x.motivo));
    it.append(ev(x.evid));
    if (!x.erro && x.valor !== undefined && x.m) {
      const usada = st.aplicadas[x.id] !== undefined && c.decisoes[x.id] === st.aplicadas[x.id];
      if (usada) it.append(el("div", "lei-pre-ia-ok", "✓ " + t("lpi_usada")));
      else if (c.decisoes[x.id] === x.valor) it.append(el("div", "lei-pre-ia-ok", "✓ " + t("lpi_ja")));
      else {
        const risco = (x.m.riscoLei || []).length && x.valor === true;
        const b = el("button", "btn-min" + (x.evidOk && !risco ? " btn-min-ok" : ""), t(x.evidOk ? "lpi_usar" : "lpi_usar_mesmo"));
        b.type = "button"; b.id = "btnLpiUsar_" + String(x.id).replace(/[^A-Za-z0-9]/g, "_");
        b.onclick = () => lpiUsar(x.id, !x.evidOk);
        if (risco) it.append(el("div", "lei-pre-ia-alerta", t("lpi_risco")));
        it.append(b);
      }
    }
    box.append(it);
  });
  if (!r.pontos.length && !r.sugs.length) box.append(el("p", "lei-pre-ia-alerta", t("lpi_r_vazio")));
  return box;
}
/* chamada pela pintura da revisão (leiPrePintar), com o "como vai ficar" que ela já calculou */
function lpiPintar(c, como) {
  const cx = $("leiPreIa");
  if (!cx || !c || !c.pre) return null;
  cx.innerHTML = "";
  const tem = lpiSugestoes(c).length > 0 || !!(como && (como.conferir || []).length);
  cx.hidden = !tem;
  if (tem) cx.append(lpiEl(c));
  const b = $("btnLeiPreIa");
  if (b) { b.hidden = !tem; b.onclick = () => lpiAbrir(); }
  return tem;
}
