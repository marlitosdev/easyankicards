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
/* (19.245.0) "art. 521 a cada débito…" com "art." MINÚSCULO no começo da linha nunca abre artigo: é citação no meio da
 * frase, a junção é certa. Não vai à IA (na CGIBS 6 ela recusou as 29 e a lei ganhou 28 artigos falsos). */
function lpiCerta(m) { return m && m.grupo === "remissao" && m.motivo === "minuscula"; }
/* (19.246.0) SÓ O QUE TEM DÚVIDA vai à IA (pedido curto = resposta melhor): fora a junção certa, a troca segura sem
 * linha com cara de lei (página, tachado) e a junção em bloco das linhas partidas (uma escolha só, que o app confere) */
function lpiVaiIa(m) {
  if (!m || LPI_GRUPOS.indexOf(m.grupo) < 0 || lpiCerta(m) || m.grupo === "quebra") return false;
  const seg = typeof leiPreGravidade === "function" ? leiPreGravidade(m.grupo) === "segura" : (m.grupo === "pagina" || m.grupo === "tachado");
  return !seg || (m.riscoLei || []).length > 0;
}
function lpiSugestoes(c) {
  const ms = ((c && c.pre && c.pre.mudancas) || []).filter(lpiVaiIa);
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
  const total = ((c.pre && c.pre.mudancas) || []).filter(lpiVaiIa).length;
  const P = lpiPontos(c);
  const atual = (m) => {
    const d = (c.decisoes || {})[m.id];
    return m.grupo === "anexo" ? String(d || "separar").toUpperCase() : (d ? "APLICAR" : "NAO_APLICAR");
  };
  /* (19.245.0) o que cada ação FAZ, dito em cada sugestão: sem isto "APLICAR" numa remissão era ambíguo */
  const efeito = (m) => t("lpi_efeito_" + m.grupo) !== "lpi_efeito_" + m.grupo ? t("lpi_efeito_" + m.grupo) + "\n" : "";
  const sugTxt = sugs.map((m) => "[SUGESTAO " + m.id + "] — escolha atual: " + atual(m) + "\n" + efeito(m) + lpiSugestaoTexto(c, m, L)
    + (m.grupo === "remissao" && m.depois ? "\nSE APLICAR, FICA: «" + lpiLinha(m.depois, 260) + "»" : "")).join("\n\n")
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
      else if (lpiCerta(mud) && /^NAO_APLICAR/.test(acao)) r.erro = "certa";   /* a junção certa não se recusa pela IA */
      else if (!lpiVaiIa(mud) && !lpiCerta(mud)) r.erro = "nao_pedida";        /* (19.246.0) o que não foi perguntado não muda */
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

/* =====================================================================
 * (19.245.0) A ESCOLHA DA IA QUE PIORA A LEI NÃO ENTRA SOZINHA
 *
 * O relato (Resolução CGIBS 6): a IA marcou NAO_APLICAR nas 29 junções "art. 521 a cada débito…" — as evidências
 * conferiam (o trecho existia), o "usar todas" aceitou, e a lei foi de 617 artigos e nenhum ponto para 645 artigos, 40
 * problemas de numeração e um "LIVRO I" repetido. Conferir a evidência prova que a IA leu o texto, não que acertou.
 * Agora, antes de usar, o app calcula o "como vai ficar" com e sem as escolhas: o grupo de escolhas que deixa a lei com
 * mais pontos para conferir (pesados: grave ≫ aviso ≫ leve, mais o número de problemas de numeração) fica de fora,
 * dito no item, com "usar mesmo assim".
 * ===================================================================== */
const LPI_PESO = { grave: 1000, aviso: 30, leve: 1 };
function lpiNota(c, dec) {
  try {
    const res = leiAplicarPreprocesso(c.texto, c.pre.mudancas, dec);
    const arts = leiLerLei(res.texto, { recusados: c.ajRec }).artigos;
    const conf = leiComoConferencias(Object.assign({}, c, { decisoes: dec }), res, arts).conferir || [];
    const num = (conf.filter((p) => p.tipo === "numeracao")[0] || {}).n || 0;
    return { pontos: conf.reduce((a, p) => a + (LPI_PESO[p.gravidade] || 1), 0) + num, num,
      graves: conf.filter((p) => p.gravidade === "grave").length, n: conf.length, arts: arts.length };
  } catch (e) { return null; }
}
function lpiPiora(antes, depois) { return !!(antes && depois && depois.pontos > antes.pontos); }
function lpiPioraTxt(a, b) {
  return t("lpi_piora", { a: a.n, b: b.n, na: a.num, nb: b.num, aa: a.arts, ab: b.arts });
}

/* usar a escolha da IA para uma sugestão (forcar = "usar mesmo assim", sem evidência conferida; apesar = mesmo piorando) */
function lpiUsar(id, forcar, apesar) {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c || !st.res) return false;
  const r = st.res.sugs.filter((x) => x.id === id)[0];
  if (!r || r.erro || r.valor === undefined || !r.m) return false;
  if (!r.evidOk && !forcar) return false;
  st.piora = st.piora || {};
  if (!apesar) {
    const dec = Object.assign({}, c.decisoes, { [id]: r.valor });
    const a = lpiNota(c, c.decisoes), b = lpiNota(c, dec);
    if (lpiPiora(a, b)) {
      st.piora[id] = lpiPioraTxt(a, b);
      try { leiReg("gravar", "revisão da colagem: escolha da IA NÃO usada (pioraria a lei)", id + " → " + r.acao + " · " + st.piora[id]); } catch (e) {}
      if (typeof leiPrePintar === "function") leiPrePintar();
      try { toastMsg(t("lpi_piora_toast"), 4000); } catch (e) {}
      return false;
    }
  }
  delete st.piora[id];
  c.decisoes[id] = r.valor;
  st.aplicadas[id] = r.valor;
  try { leiReg("gravar", "revisão da colagem: escolha da IA usada", id + " → " + r.acao + (r.evidOk ? " · evidência confere" : " · MESMO ASSIM (evidência não confere)") + (apesar ? " · MESMO PIORANDO" : "")); } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  return true;
}
/* as conferidas de uma vez — menos apagar linha com cara de lei, que vai uma a uma; e menos o GRUPO que piora a lei */
/* (19.247.0) A TRIAGEM, sem mudar nada: das escolhas conferidas, quais entram e quais pioram a lei (o porquê de cada
 * uma). Roda ao LER a resposta — o placar e o "usar todas" já nascem sem as que piorariam — e de novo no "usar todas". */
function lpiTriar(c, st) {
  const piora = {};
  const cand = st.res.sugs.filter((r) => {
    if (r.erro || r.valor === undefined || !r.m || !r.evidOk) return false;
    if ((r.m.riscoLei || []).length && r.valor === true) return false;
    return c.decisoes[r.id] !== r.valor;
  });
  const com = (lista) => { const d = Object.assign({}, c.decisoes); lista.forEach((r) => { d[r.id] = r.valor; }); return d; };
  const antes = cand.length ? lpiNota(c, c.decisoes) : null;
  let usar = cand;
  const tudo = cand.length ? lpiNota(c, com(cand)) : null;
  if (lpiPiora(antes, tudo)) {
    /* quem piora: grupo a grupo, sobre o estado de agora */
    const grupos = [...new Set(cand.map((r) => r.m.grupo))];
    const ruins = {};
    grupos.forEach((g) => {
      const doG = cand.filter((r) => r.m.grupo === g);
      const nota = lpiNota(c, com(doG));
      if (lpiPiora(antes, nota)) { ruins[g] = true; doG.forEach((r) => { piora[r.id] = lpiPioraTxt(antes, nota); }); }
    });
    usar = cand.filter((r) => !ruins[r.m.grupo]);
    /* ainda pior juntando os que sobraram (um grupo só piora com outro): nada entra sozinho */
    if (usar.length && lpiPiora(antes, lpiNota(c, com(usar)))) {
      const n2 = lpiNota(c, com(usar));
      usar.forEach((r) => { piora[r.id] = lpiPioraTxt(antes, n2); });
      usar = [];
    }
  }
  return { cand, usar, piora, antes, tudo };
}
function lpiUsarTodas() {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c || !st.res) return 0;
  st.res.sugs.forEach((r) => { if (!r.erro && r.valor !== undefined && r.m && r.evidOk && c.decisoes[r.id] === r.valor) st.aplicadas[r.id] = r.valor; });
  const tr = lpiTriar(c, st);
  st.piora = tr.piora;
  const cand = tr.cand, usar = tr.usar, antes = tr.antes, tudo = tr.tudo;
  /* o desfazer: as escolhas como estavam antes deste "usar todas" */
  if (usar.length) st.desfazer = { dec: Object.assign({}, c.decisoes), apl: Object.assign({}, st.aplicadas) };
  usar.forEach((r) => { c.decisoes[r.id] = r.valor; st.aplicadas[r.id] = r.valor; });
  const n = usar.length, fora = cand.length - n;
  try { leiReg("gravar", "revisão da colagem: escolhas conferidas da IA usadas", n + " mudança(s)" + (fora ? " · " + fora + " NÃO usada(s): piorariam a lei (" + lpiPioraTxt(antes, tudo) + ")" : "")); } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  try { toastMsg(fora ? t("lpi_usadas_piora", { n, f: fora }) : t("lpi_usadas", { n }), fora ? 6000 : 4000); } catch (e) {}
  return n;
}
/* volta as escolhas ao que eram antes do último "usar todas" */
function lpiDesfazer() {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c || !st.desfazer) return false;
  c.decisoes = Object.assign({}, st.desfazer.dec);
  st.aplicadas = Object.assign({}, st.desfazer.apl);
  st.desfazer = null;
  try { leiReg("gravar", "revisão da colagem: escolhas da IA desfeitas", "as escolhas voltaram ao que eram antes"); } catch (e) {}
  if (typeof leiPrePintar === "function") leiPrePintar();
  try { toastMsg(t("lpi_desfeito"), 3000); } catch (e) {}
  return true;
}
function lpiLerResposta() {
  const c = leiPreCtx;
  const st = lpiEstado(c);
  if (!c) return null;
  st.res = lpiLer(st.resp, c);
  st.aberto = true;
  st.colar = false;
  /* (19.247.0) a triagem já na leitura: o que pioraria a lei nasce de fora do placar e do "usar todas" */
  try { st.piora = st.res.erro ? {} : lpiTriar(c, st).piora; } catch (e) { st.piora = {}; }
  st.previa = null;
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
  const st = lpiEstado(leiPreCtx);
  const primeira = !st.copiado;
  st.copiado = true;
  try { navigator.clipboard.writeText(txt); } catch (e) {}
  try { toast("lpi_copiado"); } catch (e) {}
  try { leiReg("gravar", "revisão da colagem: pedido à IA copiado", txt.length + " caracteres"); } catch (e) {}
  /* o passo 2 passa a ser o destacado */
  if (primeira && typeof leiPrePintar === "function") leiPrePintar();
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

/* =====================================================================
 * (19.246.0) O PAINEL DA IA EM ELEMENTOS, NÃO EM PARÁGRAFOS
 *
 * O RELATO: "a janela poderia ser maior e a interface melhor, o excesso de texto dificulta". O painel era um parágrafo
 * de explicação, a caixa da resposta sempre aberta e, lida a resposta, uma lista corrida com cada item, a prova e a
 * ação em texto. Agora:
 *  · OS 3 PASSOS desenhados (1 pedir → 2 colar → 3 usar), o de agora destacado;
 *  · O PLACAR: pontos para conferir, problemas de numeração e artigos — agora → se usar as escolhas da IA, cada número
 *    verde (melhora), vermelho (piora) ou neutro;
 *  · OS SELOS: quantas a IA quer mudar, quantas já estão em uso, quantas concordam com a escolha atual, quantas
 *    piorariam a lei, quantas ela não soube e quantas o app recusou — cada uma com a sua cor;
 *  · cada item numa linha (selo, onde, o que a IA quer, o botão); o motivo e a prova a um toque ("✓ prova");
 *  · o que já está como a IA sugere e as respostas recusadas ficam em blocos recolhidos; a caixa da resposta some
 *    depois de lida ("colar outra resposta" a traz de volta).
 * ===================================================================== */
const LPI_SELOS = { muda: "↔", piora: "⚠", incerto: "?", usada: "✓", concorda: "=", erro: "✗" };
const LPI_ORDEM = ["muda", "piora", "incerto", "usada", "concorda", "erro"];
function lpiClasse(c, st, x) {
  if (x.erro) return "erro";
  if (x.acao === "INCERTO" || x.valor === undefined || !x.m) return "incerto";
  if (st.aplicadas[x.id] !== undefined && c.decisoes[x.id] === st.aplicadas[x.id]) return "usada";
  if (c.decisoes[x.id] === x.valor) return "concorda";
  if ((st.piora || {})[x.id]) return "piora";
  return "muda";
}
function lpiEl(c) {
  const st = lpiEstado(c);
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const det = el("details", "lei-pre-ia");
  det.id = "leiPreIaPainel";
  det.open = !!st.aberto;
  det.ontoggle = () => { st.aberto = det.open; };
  det.append(el("summary", "lei-pre-ia-sm", t("lpi_sm")));
  /* os 3 passos */
  const passo = st.res ? 3 : (st.copiado || st.resp ? 2 : 1);
  const ps = el("ol", "lei-pre-ia-passos");
  ps.id = "lpiPassos";
  ["lpi_passo_1", "lpi_passo_2", "lpi_passo_3"].forEach((k, i) => {
    const n = i + 1;
    const li = el("li", "lei-pre-ia-passo" + (n < passo ? " feito" : n === passo ? " atual" : ""));
    li.append(el("span", "lei-pre-ia-passo-n", n < passo ? "✓" : String(n)), el("span", "", t(k)));
    ps.append(li);
  });
  det.append(ps, el("p", "nota lei-pre-ia-aj", t("lpi_aj")));
  const ac = el("div", "lei-pre-ia-acoes");
  const cp = el("button", "btn-min" + (passo === 1 ? " btn-min-ok" : ""), t("lpi_copiar"));
  cp.type = "button"; cp.id = "btnLpiCopiar";
  cp.onclick = () => lpiCopiar();
  ac.append(cp);
  if (typeof jurIaBotao === "function") {
    try { ac.append(jurIaBotao({ id: "lpiGm", pedido: () => { st.copiado = true; return lpiPedido(leiPreCtx); }, destino: "lpiResp", busca: true, rotulo: "revisão da colagem", modulo: "LEI", depois: () => lpiLerResposta() })); } catch (e) {}
  }
  const caixa = !st.res || st.colar;
  if (!caixa) {
    const outra = el("button", "btn-min", t("lpi_outra"));
    outra.type = "button"; outra.id = "btnLpiOutra";
    outra.onclick = () => { st.colar = true; if (typeof leiPrePintar === "function") leiPrePintar(); };
    ac.append(outra);
  }
  det.append(ac);
  if (caixa) {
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
  }
  if (st.res) det.append(lpiResEl(c, st));
  return det;
}
/* O PLACAR: agora → se usar as escolhas conferidas (guardado enquanto as escolhas não mudam: são duas leituras da lei) */
function lpiPlacarEl(c, st, conferidas, el) {
  const box = el("div", "lei-pre-ia-placar");
  box.id = "lpiPlacar";
  const chave = JSON.stringify(c.decisoes) + "|" + conferidas.map((x) => x.id + "=" + x.valor).join(",");
  if (!st.previa || st.previa.chave !== chave) {
    const a = lpiNota(c, c.decisoes);
    let b = null;
    if (conferidas.length) { const d = Object.assign({}, c.decisoes); conferidas.forEach((x) => { d[x.id] = x.valor; }); b = lpiNota(c, d); }
    st.previa = { chave, a, b };
  }
  const a = st.previa.a, b = st.previa.b;
  if (!a) return box;
  box.append(el("span", "lei-pre-ia-placar-rot", t(b ? "lpi_placar_se" : "lpi_placar_agora", { n: conferidas.length })));
  /* menor = melhor (true), ou só diferente (null: o número de artigos) */
  const num = (rot, va, vb, menorMelhor) => {
    const mudou = vb != null && vb !== va;
    const cls = !mudou ? "igual" : menorMelhor === null ? "neutro" : (vb < va ? "melhor" : "pior");
    const p = el("span", "lei-pre-ia-num " + cls);
    p.append(el("b", "", String(va) + (mudou ? " → " + vb : "")), el("span", "", rot));
    box.append(p);
  };
  num(t("lpi_placar_pontos"), a.n, b && b.n, true);
  num(t("lpi_placar_num"), a.num, b && b.num, true);
  num(t("lpi_placar_arts"), a.arts, b && b.arts, null);
  return box;
}
function lpiResEl(c, st) {
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const box = el("div", "lei-pre-ia-res");
  box.id = "lpiRes";
  const r = st.res;
  if (r.erro) { box.append(el("p", "lei-pre-ia-alerta", t("lpi_r_formato"))); return box; }
  const piora = st.piora || {};
  const conferidas = r.sugs.filter((x) => !x.erro && x.valor !== undefined && x.evidOk && !((x.m.riscoLei || []).length && x.valor === true)
    && c.decisoes[x.id] !== x.valor && !piora[x.id]);
  const grupos = {};
  r.sugs.forEach((x) => { const k = lpiClasse(c, st, x); (grupos[k] = grupos[k] || []).push(x); });
  /* os selos */
  const selos = el("div", "lei-pre-ia-selos");
  selos.id = "lpiSelos";
  LPI_ORDEM.forEach((k) => { const n = (grupos[k] || []).length; if (n) selos.append(el("span", "lei-pre-ia-selo " + k, LPI_SELOS[k] + " " + n + " " + t("lpi_selo_" + k))); });
  if (r.pontos.length) selos.append(el("span", "lei-pre-ia-selo ponto", "◎ " + r.pontos.length + " " + t("lpi_selo_pontos")));
  box.append(selos);
  /* o placar e as ações */
  box.append(lpiPlacarEl(c, st, conferidas, el));
  const acoes = el("div", "lei-pre-ia-acoes");
  if (conferidas.length) {
    const bt = el("button", "btn-min btn-min-ok", t("lpi_usar_todas", { n: conferidas.length }));
    bt.type = "button"; bt.id = "btnLpiUsarTodas";
    bt.onclick = () => lpiUsarTodas();
    acoes.append(bt);
  }
  if (st.desfazer) {
    const bd = el("button", "btn-min", t("lpi_desfazer"));
    bd.type = "button"; bd.id = "btnLpiDesfazer"; bd.title = t("lpi_desfazer_tip");
    bd.onclick = () => lpiDesfazer();
    acoes.append(bd);
  }
  if (conferidas.length || st.desfazer) box.append(acoes);
  const nPiora = (grupos.piora || []).length;
  if (nPiora) { const av = el("p", "lei-pre-ia-alerta", t("lpi_piora_resumo", { n: nPiora })); av.id = "lpiPioraResumo"; box.append(av); }
  const idDe = (id) => String(id).replace(/[^A-Za-z0-9]/g, "_");
  /* a prova (e o motivo) a um toque */
  const prova = (motivo, evid, ok) => {
    const d = el("details", "lei-pre-ia-prova");
    const curto = motivo ? " · " + (motivo.length > 90 ? motivo.slice(0, 89) + "…" : motivo) : "";
    d.append(el("summary", ok ? "lei-pre-ia-ok" : "lei-pre-ia-alerta", (ok ? "✓ " : "✗ ") + t("lpi_prova") + curto));
    if (motivo && motivo.length > 90) d.append(el("div", "", motivo));
    const ev = el("div", "lei-pre-ia-ev");
    evid.forEach((e) => ev.append(el("div", e.ok ? "lei-pre-ia-ok" : "lei-pre-ia-alerta", (e.ok ? "✓ " : "✗ ") + t(e.ok ? "lpi_ev_ok" : "lpi_ev_nao", { n: e.n }) + " «" + e.t.slice(0, 160) + "»")));
    if (!evid.length) ev.append(el("div", "lei-pre-ia-alerta", "✗ " + t("lpi_ev_sem")));
    d.append(ev);
    return d;
  };
  const item = (x, k) => {
    const it = el("div", "lei-pre-ia-item " + k);
    it.id = "lpiSug_" + idDe(x.id);
    const lin = el("div", "lei-pre-ia-lin");
    it.append(lin);
    lin.append(el("span", "lei-pre-ia-selo " + k, LPI_SELOS[k]));
    const rot = x.m ? t("lei_pre_g_" + x.m.grupo) + " · " + t("lpi_linhas", { l: x.m.grupo === "anexo" ? x.m.linhas[0] + "–" + x.m.linhas[1] : x.m.linhas.slice(0, 3).join(", ") + (x.m.linhas.length > 3 ? "…" : "") }) : x.id;
    lin.append(el("span", "lei-pre-ia-onde", rot), el("span", "lei-pre-ia-quer", "→ " + (x.erro ? t("lpi_r_" + x.erro) : t("lpi_acao_" + String(x.acao).toLowerCase()))));
    if (k === "usada") lin.append(el("span", "lei-pre-ia-ok", "✓ " + t("lpi_usada")));
    else if (k === "concorda") lin.append(el("span", "lei-pre-ia-ok", "✓ " + t("lpi_ja")));
    else if (k === "piora") {
      const b = el("button", "btn-min", t("lpi_usar_apesar"));
      b.type = "button"; b.id = "btnLpiApesar_" + idDe(x.id);
      b.onclick = () => lpiUsar(x.id, true, true);
      lin.append(b);
    } else if (k === "muda") {
      const risco = (x.m.riscoLei || []).length && x.valor === true;
      const b = el("button", "btn-min" + (x.evidOk && !risco ? " btn-min-ok" : ""), t(x.evidOk ? "lpi_usar" : "lpi_usar_mesmo"));
      b.type = "button"; b.id = "btnLpiUsar_" + idDe(x.id);
      b.onclick = () => lpiUsar(x.id, !x.evidOk);
      lin.append(b);
      if (risco) it.append(el("div", "lei-pre-ia-alerta", t("lpi_risco")));
    }
    if (k === "piora") it.append(el("div", "lei-pre-ia-alerta", "⚠ " + t("lpi_nao_usada_piora") + " " + piora[x.id]));
    it.append(prova(x.motivo, x.evid, x.evidOk));
    return it;
  };
  ["muda", "piora", "incerto"].forEach((k) => (grupos[k] || []).forEach((x) => box.append(item(x, k))));
  r.pontos.forEach((p) => {
    const it = el("div", "lei-pre-ia-item ponto");
    it.id = "lpiPonto_" + p.n;
    it.append(el("div", "lei-pre-ia-tit", "◎ " + t("lpi_ponto", { n: p.n }) + " — " + t("lpi_acao_" + (p.acao || "INCERTO").toLowerCase())));
    if (p.diag) it.append(el("div", "", p.diag));
    if (p.fonte) it.append(el("div", "nota", t("lpi_fonte", { f: p.fonte })));
    it.append(prova("", p.evid, p.evidOk));
    box.append(it);
  });
  /* recolhidos: o que já está como a IA sugere; as respostas recusadas */
  const bloco = (ks, chave, id) => {
    const xs = [];
    ks.forEach((k) => (grupos[k] || []).forEach((x) => xs.push([x, k])));
    if (!xs.length) return;
    const d = el("details", "lei-pre-ia-bloco");
    d.id = id;
    d.append(el("summary", "", t(chave, { n: xs.length })));
    xs.forEach(([x, k]) => d.append(item(x, k)));
    box.append(d);
  };
  bloco(["usada", "concorda"], "lpi_bloco_ok", "lpiBlocoOk");
  bloco(["erro"], "lpi_bloco_erro", "lpiBlocoErro");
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
