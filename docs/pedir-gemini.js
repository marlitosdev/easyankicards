/* =====================================================================
 * O GEMINI FAZENDO OS PEDIDOS AQUI DENTRO (19.330.0)
 *
 * POR QUE EXISTE. Com a chave guardada (jeito-ia.js), a pessoa pede e a resposta chega sozinha: sem copiar nada, sem programa
 * instalado, e também no celular. A lista é a mesma de pedidos.js; aqui está quem faz os pedidos marcados com via: "gemini".
 *
 * CADA PEDIDO VIRA PASSOS (pgPassos). Um passo é uma pergunta à IA e a leitura da resposta:
 *   topicos   um por tópico: o pedido e o leitor de pedir-ia.js
 *   livre     a pergunta, com o que o app sabe e serve para responder; a resposta fica na linha do pedido
 *   revisar   os cartões, o defeito de cada um e o artigo da lei (revisar-cartoes.js, conferir-material.js)
 *   pares     os assuntos repetidos (mesmo-assunto.js), de PG_PARES em PG_PARES
 *   leis      sem IA: o app põe no painel as que faltam (lei-etapas.js)
 * Os mesmos passos servem ao "Copiar e colar" da linha: se o Google recusar, o pedido segue em qualquer outra IA, de onde parou.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pgPassos, pgDados        o que perguntar em cada tipo de pedido   │
 * │ pgRodar, pgFazer         um pedido por vez, até a lista acabar    │
 * │ pgPerguntar, pgAguardar  a pergunta, e a espera quando o Google   │
 * │                          pede para esperar                        │
 * │ pgCancelar, pgDeNovo     os botões da linha                       │
 * │ pgLiberar, pgVirou       chave trocada, ou limite renovado: volta │
 * │ pgCopiar, pgReceber      o mesmo pedido, copiando e colando       │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA ENTRA NO MATERIAL DAQUI: tudo vira proposta, pelos comandos de sempre, e passa pela conferência automática.
 *  2. SEM O "ENTENDI" E SEM A CHAVE, NADA SAI (jeiGemPronto). Vai só o que serve àquele pedido, nunca o material inteiro.
 *  3. NENHUM PEDIDO FICA PRESO NEM SOME CALADO: ou anda, ou a linha diz o motivo e oferece copiar e colar.
 *  4. PASSO ENTREGUE NÃO SE REPETE ("feitos"): tentar de novo continua do que faltava.
 *  5. O TEXTO DO PEDIDO, A RESPOSTA E A CHAVE NÃO VÃO PARA O REGISTRO.
 * ===================================================================== */
const PG_ABA = "g:" + Math.random().toString(36).slice(2, 10);      /* esta aba: é ela que está fazendo */
const PG_BATE = 5000;            /* de quanto em quanto tempo a aba que está fazendo dá sinal */
const PG_VIVO = 90000;           /* outra aba sem sinal há este tempo: parou */
const PG_PARES = 40;             /* pares por pergunta */
const PG_PARES_VEZES = 5;        /* perguntas de pares num pedido só */
const PG_DADOS_MAX = 30000;      /* letras do que o app sabe, numa pergunta livre */
const PG_RESP_MAX = 8000;
/* a pergunta é sobre o estudo da pessoa: só então a agenda e os números dela vão junto */
const PG_ESTUDO = /\b(hoje|amanha|semana|mes|estud\w*|revis\w*|risco|riscos|priori\w*|frac[oa]s?|dificuldade\w*|desempenho|acert\w*|err(?:o|os|ei|ando)|prova|metas?|agenda|plano|cronograma|horas|atras\w*|ritmo|today|tomorrow|week|study|studying|risk|weak|schedule|plan|exam)\b/;
/* recusas que valem para todos os pedidos: insistir no próximo só gastaria tempo */
const PG_BARRA = ["cota", "chave_recusada", "permissao", "modelo", "sem_chave", "rede", "servidor"];
const PG_DA_CHAVE = ["chave_recusada", "permissao", "modelo", "sem_chave"];
let pg = null;          /* o que esta aba faz agora: { id, ini, bate, cancelado, solta, espera: { cod, s } | null, relogio } */
let pgFoi = null;       /* a volta em andamento: os pedidos que já passaram por ela */
let pgCola = null;      /* o "copiar e colar" aberto numa linha: { id, x, falta, texto, st, msg, tipo, ver, valor } */

/* ---------------- em que pé está ---------------- */
function pgDele(p) { return String((p && p.conv) || "").indexOf("g:") === 0; }
function pgViva(p) { return p.conv === PG_ABA ? !!pg && pg.id === p.id : Date.now() - (p.vivo || 0) < PG_VIVO; }
function pgTempo(ms) { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0") + " s"; }
/* o andamento em palavras: "Gemini fazendo… 12 s" */
function pgEstTxt(p) {
  if (!pg || pg.id !== p.id) return t("pg_fazendo", { s: "" }).trim();
  return pg.espera && pg.espera.cod !== "ocupado" ? t("pg_esperando", { s: pg.espera.s }) : t("pg_fazendo", { s: pgTempo(Date.now() - pg.ini) });
}
function pgEsperaTxt(p) { return pg && pg.id === p.id && pg.espera ? t("pg_espera_" + pg.espera.cod) : ""; }
/* o motivo de não ter dado: curto, ao lado do pedido; e o que fazer, embaixo */
function pgErroTxt(p) { const e = p.erro || {}; return t(e.cod === "cota" ? (e.limite === "dia" ? "pg_e_cota_dia" : "pg_e_cota") : "pg_e_" + (e.cod || "app")); }
function pgErroAj(p) {
  const e = p.erro || {}, veio = pdProps(p).length ? t("pd_parou_com") + " " : "";
  return (veio + (e.cod === "cota" ? (e.limite === "dia" ? t("pg_aj_cota_dia") + (jeiGemini() ? " " + t("pg_aj_sozinho") : "") : t("pg_aj_cota")) : PG_DA_CHAVE.indexOf(e.cod) >= 0 ? t("pg_aj_chave") : t("pg_aj"))).trim();
}

/* ---------------- o que perguntar ---------------- */
/* os passos que faltam: [{ k, rot, pedido(), receber(txt, de, fim) → { ids, nota?, continua? } | { erro } } ou { k, direto() }] */
function pgPassos(p) {
  const feitos = new Set(p.feitos || []);
  const L = p.tipo === "topicos" ? (p.alvos || []).map((a) => pgDoTopico(p, a)) : p.tipo === "revisar" ? pgDeRevisar(p) : p.tipo === "pares" ? pgDosPares() : p.tipo === "leis" ? [pgDasLeis(p)] : [pgDaPergunta(p)];
  return L.filter((x) => !feitos.has(x.k));
}
/* sem arquivo para anexar, a fonte é o resumo da pessoa ou o que a IA sabe (e aí o item já nasce com o alerta) */
function pgFonte(p, a) {
  if (p.fonte === "saber" || !piaResumoDe(a.chave)) return "saber";
  return p.fonte === "resumo" || (!(p.partes || {}).resumo && piaResumoDe(a.chave).length >= PIA_RESUMO_MIN) ? "resumo" : "saber";
}
function pgDoTopico(p, a) {
  const ctx = piaContexto(a, p.editalId), fonte = pgFonte(p, a), varios = (p.alvos || []).length > 1;
  return { k: "t:" + matChaveNormal(a.chave), rot: a.topico || a.disciplina,
    pedido: () => piaPedido(ctx, p.partes || {}, fonte, p.dela ? p.texto : ""),
    receber: async (txt, de, fim) => {
      const r = piaLer(txt, ctx);
      if (r.estado !== "ok") return { erro: r.estado };
      const m = await piaMandar(r, fonte, de), av = piaHouve(r, m), cortou = r.cortada || fim === "MAX_TOKENS";
      if (r.falta.length && !cortou) av.push(t("pg_faltou", { f: r.falta.join("; ") }));
      return { ids: m.ids, nota: av.length ? (varios ? ctx.topico + ": " : "") + av.join(" ") : "", continua: cortou ? piaPedidoContinua(r.ctx, r.falta) : "", cortou: (varios ? ctx.topico + ": " : "") + t("pg_cortou") };
    } };
}
/* a pergunta em texto livre */
function pgDaPergunta(p) {
  return { k: "p", rot: "", pedido: () => t("pg_p_livre", { m: t("pg_p_marca"), x: p.texto, d: pgDados(p) }),
    receber: async (txt, de, fim) => {
      const s = pgLimpo(txt);
      if (!s) return { erro: "vazio" };
      if (s.indexOf(t("pg_p_marca")) >= 0) return { erro: "pedido" };
      return { ids: [], nota: (s.length > PG_RESP_MAX ? s.slice(0, PG_RESP_MAX) + "…" : s) + (fim === "MAX_TOKENS" ? "\n" + t("pg_cortou") : "") };
    } };
}
/* o que o app sabe e serve para responder: o tópico citado, com o resumo dele; a agenda e os números, se a pergunta é sobre o estudo */
function pgDados(p) {
  const e = p.editalId ? eacEditalPorId(p.editalId) : null, L = [];
  const poe = (rot, v) => { const s = typeof v === "string" ? v.trim() : JSON.stringify(v); if (s) L.push(t(rot) + "\n" + s); };
  const tenta = (fn) => { try { fn(); } catch (x) { try { reg("ERRO", "pedir ao Gemini: um dado do estudo falhou", (x && x.message) || String(x)); } catch (y) {} } };
  if (e) poe("pg_d_edital", e.nome || "");
  (p.alvos || []).forEach((a) => { poe("pg_d_topico", a.disciplina + " › " + a.topico); poe("pg_d_resumo", piaResumoDe(a.chave).slice(0, PD_RESUMO_MAX)); });
  if (e && PG_ESTUDO.test(cmNormal(p.texto))) {
    tenta(() => { const A = EAC_COMANDOS["plano.agenda"].simular({ edital: e.id }); poe("pg_d_agenda", Object.assign({}, A, { hoje: (A.hoje || []).slice(0, 25), depois: (A.depois || []).slice(0, 15) })); });
    tenta(() => poe("pg_d_numeros", pnDiagnostico(e)));
  }
  return L.join("\n\n").slice(0, PG_DADOS_MAX) || t("pg_d_nada");
}
/* a resposta sai como texto simples na linha do pedido: sem os sinais de formatação */
function pgLimpo(s) {
  return String(semInvisiveis(s) || "").replace(/\r\n?/g, "\n").replace(/^\s*```.*$/gm, "").replace(/^\s*#{1,6}\s+/gm, "").replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/^(\s*)[*+-]\s+/gm, "$1• ").replace(/\n{3,}/g, "\n\n").trim();
}
/* os cartões que precisam de atenção, no formato de correção; cada um leva o defeito e, se houver, o artigo da biblioteca */
function pgDeRevisar(p) {
  const C = rvcPacote(p);
  if (!C.length) return [];
  const texto = t("cnf_p", { n: C.length, l: C.map((x, i) => ["@@ " + (i + 1), t("cnf_p_def") + " " + x.porque.join(" "),
    x.lei ? cnfOrd(t("cnf_p_lei", { a: x.lei.artigo, l: x.lei.nome })) + "\n" + x.lei.texto : "", t("cnf_p_item"), x.texto].filter(Boolean).join("\n")).join("\n\n") });
  return [{ k: "c", rot: "", pedido: () => texto,
    receber: async (txt, de) => {
      if (String(txt || "").trim() === texto.trim()) return { erro: "pedido" };
      const lido = cnfLerCorrecao(txt);
      const edicoes = C.map((x, i) => ({ id: x.id, texto: ceNormalizarResposta(lido[i + 1] || "") })).filter((x) => x.texto.trim() && estBlocos(x.texto).length);
      if (!edicoes.length) return { erro: String(txt || "").trim() ? "nada" : "vazio" };
      const r = await eacExecutar("cartoes.editar", { edicoes }, de), foram = r.ok ? pdItens(r.ids.map(estDe).filter(Boolean)) : 0;
      return { ids: r.ok ? r.ids : [], nota: C.length > foram ? estN("pg_rv_sobrou", C.length - foram) : "" };
    } }];
}
/* os assuntos repetidos entre os editais que ainda não têm avaliação */
function pgDosPares() {
  const foi = new Set([].concat(...asPendentes().map((x) => x.itens.map((it) => it.k)))), T = asPares().filter((x) => !foi.has(x.k)), L = [];
  for (let i = 0; i < T.length && L.length < PG_PARES_VEZES; i += PG_PARES) L.push(T.slice(i, i + PG_PARES));
  return L.map((I, i) => ({ k: "a:" + I[0].cod, rot: L.length > 1 ? t("pg_parte", { a: i + 1, n: L.length }) : "", pedido: () => masPedido(I),
    receber: async (txt, de) => {
      const r = masLer(txt, I);
      if (r.estado !== "ok") return { erro: r.estado };
      const x = await eacExecutar("assuntos.avaliar", { pares: Array.from(r.lidos).map(([codigo, v]) => ({ codigo, resposta: v.r, motivo: v.por || t("pg_sem_motivo") })) }, de);
      const sobra = I.length - r.lidos.size;
      return { ids: x.ok ? x.ids : [], nota: [x.ok ? "" : x.mensagem, sobra ? estN("pg_pares_sobrou", sobra) : ""].filter(Boolean).join(" ") };
    } }));
}
/* as leis que o edital pede e não estão nem na biblioteca nem no painel */
function pgLeis(editalId) {
  const ja = new Set(estPendentes().filter((x) => x.tipo === "lei_nova").map((x) => leaChave((x.dados || {}).nome || "")));
  return leaLacunas(editalId).filter((G) => !ja.has(leaChave(G.rotulo)));
}
function pgDasLeis(p) {
  return { k: "l", rot: "", direto: async () => {
    const leis = pgLeis(p.editalId).slice(0, LEA_MAX).map((G) => ({ nome: String(G.rotulo).slice(0, 200) }));
    if (!leis.length) return { ids: [], nota: t("pg_leis_nada") };
    const r = await eacExecutar("leis.incluir", Object.assign({ leis }, p.editalId ? { edital: p.editalId } : {}), { autor: { tipo: "app" }, pedido: p.id });
    return { ids: r.ok ? r.ids : [], nota: r.ok ? t("pg_leis_ok") : r.mensagem };
  } };
}

/* ---------------- fazer ---------------- */
/* o próximo: o que a pessoa mandou fazer agora (id) ou o primeiro da lista */
function pgProximo(id) {
  const L = pdLer().filter((p) => p.via === "gemini" && ["fila", "parou"].indexOf(pdEstado(p)) >= 0 && !(pgFoi && pgFoi.has(p.id)));
  return L.find((p) => p.id === id) || L[0] || null;
}
/* faz os pedidos, um por vez, até acabar ou até o Google barrar todos. Continua com a janela fechada */
async function pgRodar(id) {
  if (pgFoi || !jeiGemPronto() || !pgProximo(id)) return 0;
  const foi = pgFoi = new Set();
  let n = 0;
  try {
    await bkEsperarDados(); await estCarregar();
    for (let p = pgProximo(id); p && jeiGemPronto(); p = pgProximo()) {
      foi.add(p.id);
      const r = await pgFazer(p);
      if (r === "pronto") n++;
      if (r === "barrado") break;
    }
  } catch (e) { try { reg("ERRO", "pedir ao Gemini: a lista parou", (e && e.stack) || String(e)); } catch (x) {} }
  finally { pgFoi = null; pdChegou(); }
  return n;
}
function pgSegue(c) { if (c.cancelado) throw jurIaErro("cancelado"); }
async function pgFazer(p0) {
  const c = pg = { id: p0.id, ini: Date.now(), bate: Date.now(), cancelado: false, solta: false, espera: null, relogio: 0 };
  try {
    if (p0.tipo === "revisar") await rvcPreparar();
    if (!pdPegar(p0, PG_ABA, { autor: { nome: "Gemini" } }, false)) return "sumiu";
    /* duas abas abertas: fica com quem pegou por último */
    await jeiDormir(80 + Math.random() * 120);
    let p = pdLer().find((x) => x.id === c.id);
    if (!p || p.conv !== PG_ABA) return "outra";
    c.relogio = setInterval(() => pgTique(c), 1000);
    for (const x of pgPassos(p)) {
      pgSegue(c);
      await pgPasso(c, x);
      pdChegou();
    }
    pgSegue(c);
    p = pdLer().find((x) => x.id === c.id);
    if (p) pdPronto(p, (p.notas || []).join("\n"));
    pgCalar();
    return "pronto";
  } catch (e) { return pgFalhou(c, p0, e); }
  finally { clearInterval(c.relogio); if (pg === c) pg = null; pdChegou(); }
}
/* uma pergunta, a leitura e, se preciso, a continuação e a correção */
async function pgPasso(c, x) {
  if (x.direto) return pgAnotar(c.id, x, await x.direto());
  const de = { autor: { tipo: "gemini" }, pedido: c.id }, pedi = x.pedido();
  let veio = await pgPerguntar(c, pedi), r = await x.receber(veio.texto, de, veio.fim);
  /* fora do formato: mais uma vez, antes de desistir */
  if (r.erro) { veio = await pgPerguntar(c, pedi); r = await x.receber(veio.texto, de, veio.fim); }
  if (r.erro) throw jurIaErro("formato", r.erro);
  /* entregue: daqui em diante este passo não se repete, nem se a página fechar */
  pgAnotar(c.id, x, r);
  let ids = r.ids;
  if (r.continua) {
    let mais = null;
    /* se a continuação falhar, o que já veio continua valendo, e a linha avisa */
    try { const m = await pgPerguntar(c, r.continua, [{ pedi, veio: veio.texto }]); mais = await x.receber(m.texto, de, m.fim); } catch (e) { if (c.cancelado) throw e; }
    const veioMais = !!mais && !mais.erro;
    if (veioMais) ids = ids.concat(mais.ids);
    pgAnotar(c.id, x, { nota: [veioMais ? mais.nota : "", !veioMais || mais.continua ? r.cortou : ""].filter(Boolean).join(" ") });
  }
  /* o defeito que a conferência achou volta uma vez para o próprio Gemini (conferir-tela.js) */
  if (ids.length) { pgSegue(c); await cnfAuto(ids); }
  return ids;
}
function pgAnotar(id, x, r) { return pdMudar(id, (y) => { if ((y.feitos || []).indexOf(x.k) < 0) y.feitos = (y.feitos || []).concat(x.k); if (r.nota) y.notas = (y.notas || []).concat(r.nota); }); }

/* pergunta; quando o Google pede para esperar, espera e tenta de novo sozinho */
async function pgPerguntar(c, texto, antes) {
  const vezes = {};
  for (;;) {
    pgSegue(c);
    try { return await jurIaPerguntar(texto, { modulo: "PEDIR", tempo: PREP_IA_TEMPO, antes }); }
    catch (e) {
      const cod = (e && e.codigo) || "app", n = vezes[cod] || 0, s = c.cancelado ? 0 : pgEspera(e, cod, n);
      pgSegue(c);
      if (!s) throw e;
      vezes[cod] = n + 1;
      if (cod !== "ocupado" || !n) { try { reg("PEDIDOS", "Gemini: esperando para tentar de novo", cod + " · " + s + " s · " + (n + 1) + "ª vez" + (e.detalhe ? " · " + e.detalhe : "")); } catch (x) {} }
      await pgAguardar(c, s, cod);
    }
  }
}
/* quantos segundos esperar, ou 0 para desistir. n: quantas vezes já esperou por este motivo */
function pgEspera(e, cod, n) {
  if (cod === "ocupado") return n < 100 ? 3 : 0;
  /* o limite por minuto passa sozinho; o do dia, não */
  if (cod === "cota") return e.limite === "dia" ? 0 : e.espera > 0 && e.espera <= 120 ? (n < 3 ? e.espera + 1 : 0) : n < 1 ? 60 : 0;
  if (cod === "servidor") return [10, 30, 60][n] || 0;
  if (cod === "rede") return n < 1 ? 5 : 0;
  return cod === "sem_resposta" && n < 1 ? 2 : 0;
}
async function pgAguardar(c, s, cod) {
  /* no celular, sair do app derruba a conexão: espera a pessoa voltar à tela */
  const fora = () => cod === "rede" && typeof document !== "undefined" && document.hidden === true;
  for (let i = s; i > 0 || fora(); i--) {
    const era = !!c.espera;
    c.espera = { cod, s: Math.max(i, 1) };
    if (era) pgPintarEst(c); else pdChegou();
    await jeiDormir(1000);
    pgSegue(c);
  }
  c.espera = null;
  pdChegou();
}
/* a cada segundo: o tempo na linha; de vez em quando, o sinal de vida. Pedido tirado, ou pego por outra aba: para */
function pgTique(c) {
  if (pg !== c) return;
  if (Date.now() - c.bate >= PG_BATE) {
    c.bate = Date.now();
    if (!pdMudar(c.id, (x) => (x.conv === PG_ABA ? void (x.vivo = Date.now()) : false))) { const p = pdLer().find((x) => x.id === c.id); if (!p || p.conv !== PG_ABA) return pgLargar(c); }
  }
  pgPintarEst(c);
}
/* "Pedido feito, a resposta chega aqui" já não vale: agora quem fala é a linha do pedido */
function pgCalar() { const m = $("pdMsg"); if (m && !m.hidden && /pia-ok/.test(m.className)) pdDizer(""); }
function pgPintarEst(c) { const el = $("pdEst_" + c.id); if (el) el.textContent = pgEstTxt({ id: c.id }); }
function pgLargar(c) { c.cancelado = true; if (!c.espera) { try { jurIaCancelar(); } catch (e) {} } }
/* não deu: a linha guarda o motivo e oferece os caminhos */
function pgFalhou(c, p0, e) {
  if (c.cancelado) {
    /* a chave foi apagada, ou o uso desligado: o pedido volta à lista como estava */
    if (c.solta) pdMudar(c.id, (x) => { if (x.conv !== PG_ABA) return false; x.estado = "fila"; delete x.conv; });
    return "cancelado";
  }
  const cod = (e && e.codigo) || "app";
  pgCalar();
  pdMudar(c.id, (x) => { if (x.conv && x.conv !== PG_ABA) return false; x.estado = "fila"; delete x.conv; x.erro = { cod, limite: (e && e.limite) || "", em: Date.now() }; });
  try { reg(cod === "app" ? "ERRO" : "PEDIDOS", "Gemini: o pedido não foi feito", p0.tipo + " · " + cod + (e && e.limite ? " (" + e.limite + ")" : "") + " · " + Math.round((Date.now() - c.ini) / 1000) + " s" + (cod === "app" ? " · " + ((e && e.stack) || String(e)) : e.detalhe ? " · " + e.detalhe : "")); } catch (x) {}
  const d = $("dlgPedidos");
  if (!d || !d.open) { try { toastMsg(t("pg_nao_deu", { p: estCorta(p0.texto, 50), m: pgErroTxt({ erro: { cod, limite: e && e.limite } }) }), 7000); } catch (x) {} }
  return PG_BARRA.indexOf(cod) >= 0 ? "barrado" : "falhou";
}

/* ---------------- os botões da linha ---------------- */
/* cancelar: para e tira da lista; o que já chegou fica em Para conferir */
function pgCancelar(id) {
  const p = pdLer().find((x) => x.id === id), veio = p && pdProps(p).length;
  if (pg && pg.id === id) pgLargar(pg);
  if (!pdTirar(id)) { pdPintar(); return false; }
  pdDizer(t(veio ? "pg_cancelou_com" : "pg_cancelou"), "ok");
  return true;
}
/* tentar de novo, ou fazer com o Gemini o que esperava por outro */
function pgDeNovo(id) {
  const p = pdMudar(id, (x) => { if (pdEstado(x) === "fazendo" || x.estado === "pronto") return false; x.via = "gemini"; x.estado = "fila"; delete x.erro; delete x.conv; });
  if (pgCola && pgCola.id === id) pgCola = null;
  if (pgFoi) pgFoi.delete(id);
  pdDizer(""); pdPintar();
  return p ? pgRodar(id) : false;
}
function pgSoltar(serve) {
  const L = pdLer(), V = L.filter((p) => p.erro && serve(p.erro));
  V.forEach((p) => { delete p.erro; });
  if (V.length) pdGravar(L);
  return V.length;
}
/* a chave foi trocada: o que parou por causa dela volta à lista */
function pgLiberar() { return pgSoltar((e) => PG_DA_CHAVE.indexOf(e.cod) >= 0); }
/* o limite zera à meia-noite da Califórnia: virado o dia de lá, o pedido barrado volta à lista sem a pessoa pedir de novo */
function pgDiaG(ms) { try { return new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); } catch (e) { return new Date(ms - 8 * 3600000).toISOString().slice(0, 10); } }
function pgVirou() { const hoje = pgDiaG(Date.now()); return pgSoltar((e) => e.cod === "cota" && pgDiaG(e.em || 0) !== hoje); }
/* a pessoa apagou a chave ou desligou o uso: nada mais sai daqui */
function pgParar() { if (!pg) return false; pg.solta = true; pgLargar(pg); return true; }
/* os botões de cada linha, além do ✖ */
function pgBotoes(p, e) {
  const L = [], de = estCorta(p.texto, 60), bt = (ch, id, fn) => { const b = estBt(t(ch), "btn-min", fn, id + "_" + p.id); b.setAttribute("aria-label", t(ch) + ": " + de); L.push(b); };
  if (e === "pronto" || (e === "fazendo" && !pgDele(p))) return L;
  if (e === "fazendo") { bt("cancel_btn", "btnPgCancelar", () => pgCancelar(p.id)); return L; }
  const meu = p.via === "gemini", colar = pd && pd.jeito === "";
  if (!(pgCola && pgCola.id === p.id) && (meu ? e === "falhou" || !pgFoi : colar)) bt("jei_colar", "btnPgColar", () => pgCopiar(p.id));
  if (e === "falhou" && PG_DA_CHAVE.indexOf((p.erro || {}).cod) >= 0) bt("pg_chave", "btnPgChave", () => { $("dlgPedidos").close(); return jeiAbrir("gemini", { trocar: true }); });
  else if (jeiGemPronto() && (e === "falhou" || (meu ? !pgFoi : pd && pd.jeito === "gemini"))) bt(e === "falhou" ? "pg_de_novo" : meu ? "pg_agora" : "pg_com", "btnPgDeNovo", () => pgDeNovo(p.id));
  return L;
}

/* ---------------- o mesmo pedido, copiando e colando ---------------- */
async function pgCopiar(id) {
  let p = pdLer().find((x) => x.id === id);
  if (!p) { pdPintar(); return false; }
  pdDizer("");
  if (p.tipo === "revisar") { await rvcPreparar(); if (!p.rv) p = pdMudar(id, (x) => { x.rv = rvcEscolher(x).map((y) => y.n.id); }) || p; }
  const L = pgPassos(p), x = L[0];
  if (!x) { pgCola = null; pdPronto(p, (p.notas || []).join("\n")); return true; }
  if (x.direto) { pgAnotar(id, x, await x.direto()); return pgCopiar(id); }
  const c = pgCola = { id, x, falta: L.length, texto: x.pedido(), st: "copiado", msg: "", tipo: "", ver: false, valor: "" };
  let foi = true;
  try { await navigator.clipboard.writeText(c.texto); } catch (e) { foi = false; }
  if (pgCola !== c) return foi;
  c.ver = !foi; c.tipo = foi ? "" : "atencao";
  c.msg = (L.length > 1 && x.rot ? x.rot + ": " : "") + t(foi ? "cnf_copiado" : "cnf_copie_mao");
  pdPintarLista();
  try { $(foi ? "btnPgColarResp" : "pgPedidoTxt").focus(); if (!foi) $("pgPedidoTxt").select(); } catch (e) {}
  try { reg("PEDIDOS", "pedido copiado para outra IA", p.tipo + " · faltam " + L.length + " · " + c.texto.length + " caracteres" + (foi ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return foi;
}
async function pgColar() {
  const c = pgCola;
  if (!c) return null;
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) { txt = null; }
  if (txt === null) { c.st = "colando"; c.ver = false; c.msg = t("pia_cole_aqui"); c.tipo = ""; pdPintarLista(); try { $("pgResposta").focus(); } catch (e) {} return null; }
  return pgReceber(txt);
}
/* a resposta de outra IA: a mesma leitura; acabou este passo, vem o próximo */
async function pgReceber(txt) {
  const c = pgCola;
  if (!c || c.lendo) return null;
  c.lendo = true;
  try {
    const r = await c.x.receber(txt, { autor: { tipo: "colada" }, pedido: c.id }, ""), p0 = pdLer().find((x) => x.id === c.id);
    if (!p0) { pgCola = null; pdPintar(); return r; }
    if (r.erro) {
      c.valor = c.st === "colando" ? String(txt || "") : "";
      c.msg = t(r.erro === "vazio" ? "pia_e_vazio" : r.erro === "pedido" ? "pia_e_pedido" : p0.tipo === "topicos" ? "pia_e_nada" : "pg_e_colado"); c.tipo = "atencao";
      pdPintarLista();
      try { reg("PEDIDOS", "resposta colada não aceita", p0.tipo + " · " + r.erro + " · " + String(txt || "").length + " caracteres"); } catch (e) {}
      return r;
    }
    if (r.continua) r.nota = [r.nota, r.cortou].filter(Boolean).join(" ");
    const p = pgAnotar(c.id, c.x, r) || p0, L = pgPassos(p);
    if (!L.length) { pgCola = null; pdPronto(p, (p.notas || []).join("\n")); return r; }
    /* copiar pede um toque da pessoa: a linha oferece o próximo */
    pgCola = { id: c.id, x: L[0], falta: L.length, texto: "", st: "proximo", msg: t("pg_proximo", { t: L[0].rot, n: L.length }), tipo: "ok", ver: false, valor: "" };
    pdPintar();
    return r;
  } catch (e) {
    try { reg("ERRO", "pedidos: falhou ao ler a resposta colada", (e && e.stack) || String(e)); } catch (x) {}
    c.msg = t("pia_e_falhou", { e: (e && e.message) || String(e) }); c.tipo = "atencao"; pdPintarLista();
    return null;
  } finally { c.lendo = false; }
}
function pgPainelEl() {
  const c = pgCola, el = estEl("div", "cnf-pedido"), x = estBt("✖", "dlg-x", () => { pgCola = null; pdPintarLista(); }, "btnPgColaX"), bs = estEl("div", "cnf-bts");
  x.setAttribute("aria-label", t("help_close"));
  el.append(x, estEl("p", c.tipo === "atencao" ? "cnf-at" : c.tipo === "ok" ? "cnf-ok" : "", c.msg));
  if (c.st === "proximo") bs.append(estBt(t("pg_bt_proximo"), "btn-min btn-min-ok", () => pgCopiar(c.id), "btnPgProximo"));
  else bs.append(estBt(t("cnf_colar"), "btn-min btn-min-ok", () => pgColar(), "btnPgColarResp"), estBt(t("cnf_copiar_de_novo"), "btn-min", () => pgCopiar(c.id), "btnPgCopiarDeNovo"));
  el.append(bs);
  if (c.ver) { const ta = document.createElement("textarea"); ta.id = "pgPedidoTxt"; ta.className = "esr-ajuste"; ta.rows = 5; ta.readOnly = true; ta.value = c.texto; ta.setAttribute("aria-label", t("pia_ver")); el.append(ta); }
  if (c.st === "colando") {
    const ta = document.createElement("textarea");
    ta.id = "pgResposta"; ta.className = "esr-ajuste"; ta.rows = 5; ta.placeholder = t("cnf_colar_ph"); ta.value = c.valor; ta.setAttribute("aria-label", t("cnf_colar_ph"));
    ta.oninput = () => { c.valor = ta.value; };
    ta.onpaste = () => setTimeout(() => pgReceber(ta.value), 0);
    el.append(ta, estBt(t("pia_ler"), "btn-min", () => pgReceber(ta.value), "btnPgLer"));
  }
  return el;
}

/* o que ficou pela metade continua sozinho quando o app abre, se o Gemini ainda é o jeito em uso */
function pgIniciar() {
  setTimeout(() => { try { if (jeiGemini()) pgVirou(); if (jeiGemini() && pgProximo()) { reg("PEDIDOS", "Gemini: continuando o que ficou na lista", ""); pgRodar(); } } catch (e) { try { reg("ERRO", "pedir ao Gemini: não retomou a lista", (e && e.message) || String(e)); } catch (x) {} } }, 4000);
}

if (typeof module !== "undefined" && module.exports) module.exports = { pgPassos, pgDados, pgLimpo, pgEspera, pgRodar, pgFazer, pgProximo, pgCancelar, pgDeNovo, pgLiberar, pgVirou, pgParar, pgCopiar, pgColar, pgReceber, pgLeis, pgIniciar };
