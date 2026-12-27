/* =====================================================================
 * PEDIR À IA — peça, confira, aceite (v19.296.0)
 *
 * POR QUE EXISTE. A esteira mostra bem o que CHEGA da IA, mas nada no app fazia chegar: só um agente dentro do navegador
 * sabia usar os comandos. Aqui qualquer IA serve, sem chave: o app escolhe o tópico que mais precisa, monta o pedido, a
 * pessoa cola na IA que preferir e traz a resposta de volta. O que veio vira PROPOSTA na esteira; nada entra direto.
 *
 * O PEDIDO E O LEITOR SÃO OS DO "PREPARAR O TÓPICO" (prepPedido, prepLerResposta): a mesma resposta serve nas duas telas.
 *
 * (19.330.0) O mesmo pedido pode ir direto ao Gemini, sem copiar (pedir-gemini.js usa piaPedido, piaLer e piaMandar), ou para a
 * fila do Claude (pedidos.js). Qual dos três aparece em destaque depende do jeito que a pessoa escolheu (jeito-ia.js).
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ piaTopicos            os tópicos do edital, o que mais precisa 1º │
 * │ piaPedido             o texto que a pessoa cola na IA             │
 * │ piaLer                a resposta → o que veio, de qual tópico     │
 * │ piaMandar             o que veio → propostas (window.eac)         │
 * │ piaAbrir, piaPintar   a tela (dlgPedirIA)                         │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA É GRAVADO DAQUI. A resposta passa pelos comandos e para na esteira, com a mesma conferência de um agente.
 *  2. A RESPOSTA DIZ DE QUAL TÓPICO É (a linha TOPICO). Resposta velha colada no tópico errado vai para o certo.
 *  3. SEM MATERIAL, O ITEM LEVA ALERTA: o que a IA escreveu de memória não entra no "aceitar tudo sem alerta".
 *  4. RESPOSTA COM DEFEITO SEMPRE EXPLICA O QUE HOUVE. Nunca some calada.
 *
 * "eac_pedir_ia" guarda o último pedido copiado (para a volta, mesmo depois de recarregar). FORA DO BACKUP, de propósito:
 * vale horas, e só neste aparelho.
 * ===================================================================== */
const PIA_CHAVE = "eac_pedir_ia";
const PIA_VALE = 3 * 24 * 3600 * 1000;      /* o pedido lembrado vale três dias */
const PIA_PARTES = ["cartoes", "resumo", "questoes"];
const PIA_FONTES = ["resumo", "anexo", "saber"];
const PIA_MOSTRA = 4;                       /* quantos tópicos a tela sugere */
const PIA_RESUMO_MIN = 300;                 /* resumo menor que isto não serve de fonte */
let pia = null;      /* { editalId, T (o tópico), partes, fonte, fonteMao, topicos, busca, verPedido, colando, msg, continua } */

/* ---------------- os tópicos ---------------- */
function piaEditais() { return typeof editais !== "undefined" && Array.isArray(editais) ? editais : []; }
/* todos os tópicos do edital, com o que cada um já tem e a prioridade que o plano dá */
function piaTopicos(editalId) {
  const e = eacEditalPorId(editalId);
  if (!e) return [];
  const pr = new Map();
  try {
    priorizar(lerEdital(e.texto || ""), {}, { ramos: true }).forEach((i) => {
      const k = matChaveNormal(matChave(i.disciplina, i.nome));
      pr.set(k, Math.max(pr.get(k) || 0, i.prioridade || 0));
    });
  } catch (x) { try { reg("ERRO", "pedir à IA: sem a prioridade dos tópicos", (x && x.message) || String(x)); } catch (y) {} }
  const vistos = new Set();
  return EAC_COMANDOS["cobertura.edital"].simular({ edital: e.id }).topicos.filter((x) => !vistos.has(x.chave) && vistos.add(x.chave))
    .map((x) => Object.assign({}, x, { prioridade: pr.get(matChaveNormal(matChave(x.disciplina, x.topico))) || 0 }));
}
function piaFalta(x, partes) { return PIA_PARTES.filter((p) => partes[p] && !x[p]); }
/* primeiro os que não têm o que se quer pedir; entre eles, os que mais valem na prova */
function piaOrdenar(lista, partes) {
  return lista.slice().sort((a, b) => piaFalta(b, partes).length - piaFalta(a, partes).length || b.prioridade - a.prioridade);
}

/* ---------------- o pedido ---------------- */
function piaContexto(T, editalId) {
  const e = editalId ? eacEditalPorId(editalId) : null;
  let ramos = [];
  try { ramos = e ? edRamosDoTopico(e.texto || "", T.disciplina, T.topico) : []; } catch (x) { ramos = []; }
  return { disciplina: T.disciplina, topico: T.topico, chave: T.chave, editalId: e ? e.id : "", concurso: e ? e.nome || "" : "", ramos: ramos || [] };
}
function piaResumoDe(chave) { return String((matObter(chave) || {}).texto || "").trim(); }
/* a fonte que faz sentido sozinha: o resumo do tópico, quando há um e não é ele que se está pedindo */
function piaFonteNatural(chave, partes) { return !partes.resumo && piaResumoDe(chave).length >= PIA_RESUMO_MIN ? "resumo" : jeiGemini() ? "saber" : "anexo"; }
/* o que o tópico já tem, para a IA não repetir */
function piaJaTem(ctx, partes) {
  const L = [], corta = (s, n) => { const x = String(s || "").replace(/\s+/g, " ").trim(); return x.length > n ? x.slice(0, n - 1) + "…" : x; };
  const lista = (rot, itens) => { if (itens.length) L.push(rot + "\n" + itens.map((x) => "- " + x).join("\n")); };
  if (partes.cartoes) lista(t("pia_p_ja_cartoes"), parseText(cqTexto(ctx.chave), []).cards.slice(-60).map((c) => corta(c.front || c.raw, 140)));
  if (partes.questoes) {
    const k = matChaveNormal(ctx.chave);
    lista(t("pia_p_ja_questoes"), qsTodas().filter((q) => matChaveNormal(q.chave) === k).slice(-40).map((q) => corta(q.enunciado, 160)));
  }
  const r = partes.resumo ? piaResumoDe(ctx.chave) : "";
  if (r) L.push(t("pia_p_ja_resumo") + "\n" + r.slice(0, 20000));
  lista(t("pia_p_leis"), leisDoTopico(ctx.chave).map((l) => l.nome || l.id));
  return L.join("\n\n");
}
function piaEndereco(ctx) { return "TOPICO: " + ctx.disciplina + " › " + ctx.topico; }
/* dela: o pedido com as palavras da pessoa, quando ela escreveu um (a quantidade e o recorte que ela quer) */
function piaPedido(ctx, partes, fonte, dela) {
  const semRamos = prepRamosParaPedido(ctx);
  return prepPedido({
    partesEdital: semRamos.partes, outros: semRamos.outros, disciplina: ctx.disciplina, topico: ctx.topico, concurso: ctx.concurso, ramos: ctx.ramos,
    partes, fonte, texto: fonte === "resumo" ? piaResumoDe(ctx.chave) : "",
    tags: matEtiquetasTopico(ctx.disciplina, ctx.topico, ctx.concurso, "resumo"),
    /* (19.309.0) o que o plano diz da disciplina e do tópico (plano-comandos.js): a IA de fora calibra com o mesmo dado do agente */
    sufixo: [piaJaTem(ctx, partes), recParaPedido(ctx.chave, partes), typeof pnContextoIA === "function" ? pnContextoIA(ctx) : "", dela ? t("pia_p_dela", { x: dela }) : "", t("pia_p_fim", { l: piaEndereco(ctx) })].filter(Boolean).join("\n\n"),
  });
}
function piaPedidoContinua(ctx, falta) {
  return t("pia_p_continua", { tp: ctx.topico, f: falta.length ? falta.map((x) => "- " + x).join("\n") : t("pia_p_continua_resto"), l: piaEndereco(ctx) });
}

/* ---------------- a resposta ---------------- */
/* o tópico que a resposta diz ser o dela, se for um tópico conhecido: { T, editalId } ou null */
function piaTopicoDaResposta(s) {
  const m = String(s).match(/^[\s*_#>`-]*T[ÓO]PICO\s*:\s*(.+?)[\s*_`]*$/im);
  if (!m) return null;
  const p = m[1].split(/\s*›\s*/);
  if (p.length < 2) return null;
  const T = eacTopico(p[0], p.slice(1).join(" › "));
  if (!T.conhecido) return null;
  const n = matChaveNormal(T.chave);
  const tem = (e) => lerEdital(e.texto || "").disciplinas.some((d) => d.topicos.some((x) => matChaveNormal(matChaveViva(d.nome, x.nome)) === n));
  const e = piaEditais().find((x) => pia && x.id === pia.editalId && tem(x)) || piaEditais().find(tem);
  return { T, editalId: e ? e.id : "" };
}
/* { estado: "vazio" | "pedido" | "nada" | "ok", ctx, trocou, lido, cartoes, questoes (texto), resumo (texto), falta[], cortada } */
function piaLer(txt, ctx0) {
  let s = String(semInvisiveis(txt) || "").replace(/\r\n?/g, "\n").trim();
  if (!s) return { estado: "vazio" };
  if (/RESPONDA SÓ COM OS BLOCOS|ANSWER ONLY WITH THE BLOCKS/.test(s)) return { estado: "pedido" };
  const dela = piaTopicoDaResposta(s);
  const trocou = !!dela && (!ctx0 || matChaveNormal(dela.T.chave) !== matChaveNormal(ctx0.chave));
  const ctx = trocou ? piaContexto(dela.T, dela.editalId) : ctx0;
  const falta = (s.match(/^\s*FALTA\s*:\s*(.+)$/gim) || []).map((l) => l.replace(/^\s*FALTA\s*:\s*/i, "").trim()).filter((x) => x && !/^(nada|nenhum[ao]?|nothing|none|-)\b\.?$/i.test(x));
  s = s.replace(/^\s*FALTA\s*:.*$/gim, "").replace(/^[\s*_#>`-]*T[ÓO]PICO\s*:.*$/im, "").replace(/^\s*```[a-z]*\s*$/gim, "");
  /* o último bloco aberto não fechou: a resposta parou no meio */
  const marcas = s.match(/\[\s*\/?\s*(?:RAMOS|RESUMO|QUEST(?:OES|ÕES)|CART(?:OES|ÕES))\s*\]/gi) || [];
  const cortada = marcas.length > 0 && marcas[marcas.length - 1].indexOf("/") < 0;
  const l = prepLerResposta(s, ctx, { resumo: true, questoes: true, cartoes: true });
  const ramos = l.ramos || [];
  if (l.semBlocos && !l.questoes.achados.length) {
    l.cartoes = prepLerCartoes(s, ramos, ctx.chave);
    if (!l.cartoes.cartoes.length && !l.cartoes.repetidos && s.length >= PIA_RESUMO_MIN && /^#{1,4}\s/m.test(s)) l.resumo = riaLerResposta(s, ramos, "");
  }
  const blocoQ = prepBloco(s, "QUESTOES") || (/\[\s*QUEST[ÃA]O\s*\]/i.test(s) ? s : "");
  const validos = new Set((ctx.ramos || []).map((r) => r.id));
  const cartoes = l.cartoes.cartoes.map((x) => {
    const c = Object.assign({}, x.card, { tags: (x.card.tags || []).filter((g) => !/^ram_/i.test(g)) });
    return estBlocoComTags(c, x.ramoId && validos.has(x.ramoId) ? [RAM_PREFIXO + x.ramoId] : []);
  });
  const resumo = l.resumo && !l.resumo.vazio && !l.resumo.ehPedido && !l.resumo.ehRamos ? riaAplicarTexto("", l.resumo, "tudo", ramos).trim() : "";
  const tem = cartoes.length || l.questoes.achados.length || resumo || l.cartoes.repetidos;
  /* em qual parte a resposta parou: é o último item dela que pode estar pela metade */
  const ult = cortada ? marcas[marcas.length - 1].toUpperCase() : "";
  return { estado: tem ? "ok" : "nada", ctx, trocou, cartoes, repetidos: l.cartoes.repetidos, questoes: l.questoes.achados.length ? blocoQ : "", nQuestoes: l.questoes.achados.length, resumo,
    naoLidas: l.cartoes.avisos.length + l.questoes.ignoradas.length, falta, cortada, cortadaEm: /CART/.test(ult) ? "cartoes" : /QUEST/.test(ult) ? "questoes" : /RESUMO/.test(ult) ? "resumo" : "" };
}
/* as propostas: uma por tipo, pelo mesmo caminho de um agente. de: { autor, pedido }, quando não é a resposta colada nesta tela */
async function piaMandar(r, fonte, de) {
  const ctx = r.ctx, out = { ids: [], cartoes: 0, questoes: 0, resumo: 0, recusas: [] };
  const base = { disciplina: ctx.disciplina, topico: ctx.topico };
  const extras = { trabalho: t("pia_trab", { tp: ctx.topico }).slice(0, 120), fonte: t("pia_f_curta_" + fonte) };
  const todos = fonte === "saber" ? ["sem_fonte"] : [];
  const manda = async (parte, nome, args) => {
    const x = await eacExecutar(nome, Object.assign({}, base, args, extras), Object.assign({ autor: { tipo: "colada" } }, de, { avisos: { todos, ultimo: r.cortadaEm === parte ? ["cortado"] : [] } }));
    const fora = (x.jaRecusados || []).length;
    if (x.ok) {
      out.ids = out.ids.concat(x.ids); out[parte] = parte === "cartoes" ? x.resumo.cartoes - fora : parte === "questoes" ? x.resumo.novas - fora : 1;
      if (fora) out.recusas.push(t("pia_parte_" + parte) + ": " + estN("eac_ja_recusados", fora));
    }
    else out.recusas.push(t("pia_parte_" + parte) + ": " + x.mensagem);
  };
  if (r.resumo) await manda("resumo", "resumo.escrever", { texto: r.resumo, modo: "acrescentar" });
  if (r.cartoes.length) await manda("cartoes", "material.anexarCartoes", { texto: r.cartoes.join("\n") });
  else if (r.repetidos) out.recusas.push(t("pia_parte_cartoes") + ": " + t("eac_cartoes_repetidos", { n: r.repetidos }));
  if (r.questoes) await manda("questoes", "questoes.adicionar", { texto: r.questoes, concurso: ctx.concurso || undefined });
  return out;
}

/* o que a pessoa precisa saber da resposta, além do que virou proposta */
function piaHouve(r, m) {
  return [r.trocou ? t("pia_outro_topico", { tp: r.ctx.topico }) : "", r.naoLidas ? t("pia_nao_lidas", { n: r.naoLidas }) : "", r.repetidos && r.cartoes.length ? t("pia_repetidos", { n: r.repetidos }) : ""].concat(m.recusas).filter(Boolean);
}

/* ---------------- o último pedido ---------------- */
function piaLembrar() {
  if (pia.leis) { try { localStorage.setItem(PIA_CHAVE, JSON.stringify({ quando: Date.now(), editalId: pia.editalId, leis: [...pia.sel] })); } catch (e) {} return; }
  try { localStorage.setItem(PIA_CHAVE, JSON.stringify({ quando: Date.now(), editalId: pia.editalId, disciplina: pia.T.disciplina, topico: pia.T.topico, partes: pia.partes, fonte: pia.fonte })); } catch (e) {}
}
function piaLembrado() {
  try {
    const v = JSON.parse(localStorage.getItem(PIA_CHAVE) || "null");
    return v && (Array.isArray(v.leis) || (v.disciplina && v.topico)) && Date.now() - v.quando < PIA_VALE ? v : null;
  } catch (e) { return null; }
}
function piaEsquecer() { try { localStorage.removeItem(PIA_CHAVE); } catch (e) {} }

/* ---------------- a tela ---------------- */
function piaDizer(txt, tipo) { pia.msg = txt ? { txt, tipo: tipo || "" } : null; piaPintarMsg(); }
function piaPintarMsg() {
  const el = $("piaMsg");
  if (!el) return;
  el.innerHTML = "";
  el.hidden = !pia.msg;
  if (!pia.msg) return;
  el.className = "pia-msg" + (pia.msg.tipo ? " pia-" + pia.msg.tipo : "");
  el.append(estEl("span", "", pia.msg.txt));
  if (pia.continua) el.append(cpVestir(estBt("", "btn-min", () => piaCopiar(pia.continua, "pia_copiado_continua"), "btnPiaContinua"), t("cp_c_continuacao")));
  if (pia.mandou) el.append(estBt(t("pia_bt_conferir"), "btn-min btn-min-ok", piaIrConferir, "btnPiaConferir"));
}
/* troca o edital: relê os tópicos e escolhe o que mais precisa */
function piaTrocarEdital(id) {
  pia.editalId = id;
  pia.topicos = piaTopicos(id);
  pia.T = null;
  piaEscolher(piaOrdenar(pia.topicos, pia.partes)[0] || null);
}
function piaEscolher(T) {
  pia.T = T;
  if (T && (!pia.fonteMao || (pia.fonte === "resumo" && !piaResumoDe(T.chave)))) pia.fonte = piaFonteNatural(T.chave, pia.partes);
}
/* (19.297.0) "Leis que faltam" (lei-etapas.js) é um pedido à parte: sem tópico nem fonte, com a lista de leis no lugar */
function piaPodePedir() { return !!pia && (pia.leis ? leaPiaParaIa().length > 0 : !!pia.T); }
function piaModoLeis(sim) {
  pia.leis = !!sim; pia.copiado = pia.mandou = pia.colando = pia.verPedido = false; pia.continua = "";
  if (pia.leis) leaPiaCarregar();
  else if (!pia.topicos.length && pia.editalId) piaTrocarEdital(pia.editalId);
}
/* o seletor de edital, quando há mais de um (aoTrocar: o que reler) */
function piaEditalEl(aoTrocar) {
  if (piaEditais().length < 2) return null;
  const sel = document.createElement("select");
  sel.id = "piaEdital"; sel.className = "pia-edital"; sel.setAttribute("aria-label", t("pia_edital"));
  piaEditais().forEach((e) => { const o = document.createElement("option"); o.value = e.id; o.textContent = e.nome || e.id; if (e.id === pia.editalId) o.selected = true; sel.append(o); });
  sel.value = pia.editalId;
  sel.onchange = () => { pia.busca = ""; pia.copiado = false; piaTrocarEdital(sel.value); if (aoTrocar) aoTrocar(); piaDizer(""); piaPintar(); };
  return sel;
}
/* opc.chave: já abre naquele tópico (opc.partes: o que pedir; opc.faltam: marca o que ele não tem); opc.leis: já abre nas leis que faltam (de opc.editalId) */
async function piaAbrir(opc) {
  if (!$("dlgPedirIA")) return false;
  const o = opc || {};
  try { await bkEsperarDados(); } catch (e) { uiAlert((e && e.message) || String(e)); return false; }
  const v = o.chave || o.leis ? null : piaLembrado();
  pia = { editalId: "", T: null, topicos: [], partes: { cartoes: true, resumo: false, questoes: false }, fonte: "anexo", fonteMao: false, busca: "", verPedido: false, colando: false, msg: null, continua: "", mandou: false, copiado: false, leis: false, lacunas: [], sel: new Set(), leisMais: 8 };
  const e = (v && piaEditais().find((x) => x.id === v.editalId)) || eacEditalPorId(o.editalId || "");
  /* (19.344.0) o atalho (pedir-atalhos.js) traz o tipo marcado */
  pia.atalho = o.atalho || null;
  if (o.partes) PIA_PARTES.forEach((p) => { pia.partes[p] = o.partes.indexOf(p) >= 0; });
  if (v && v.partes) pia.partes = { cartoes: !!v.partes.cartoes, resumo: !!v.partes.resumo, questoes: !!v.partes.questoes };
  if (e) {
    piaTrocarEdital(e.id);
    const alvo = matChaveNormal(o.chave || (v ? matChave(v.disciplina, v.topico) : ""));
    const T = alvo && pia.topicos.find((x) => matChaveNormal(x.chave) === alvo || matChaveNormal(matChave(x.disciplina, x.topico)) === alvo);
    if (T && o.faltam) { const F = PIA_PARTES.filter((p) => !T[p]); PIA_PARTES.forEach((p) => { pia.partes[p] = F.length ? F.indexOf(p) >= 0 : p === "cartoes"; }); }
    if (T) piaEscolher(T);
    if (T && v) {
      if (PIA_FONTES.indexOf(v.fonte) >= 0) { pia.fonte = v.fonte; pia.fonteMao = true; }
      pia.copiado = true;
      pia.msg = { txt: t("pia_volta", { tp: T.topico }), tipo: "espera" };
    }
  }
  if (e && (o.leis || (v && v.leis))) {
    await estCarregar();      /* as que já estão no painel não se pedem de novo */
    piaModoLeis(true);
    if (v && v.leis) { pia.sel = new Set(v.leis); pia.copiado = piaPodePedir(); if (pia.copiado) pia.msg = { txt: t("lea_pia_volta"), tipo: "espera" }; else leaPiaCarregar(); }
  }
  piaPintar();
  abrirModal("dlgPedirIA");
  $("piaCorpo").scrollTop = 0;
  try { reg("PEDIR IA", "tela aberta", (pia.leis ? "leis que faltam" : pia.T ? pia.T.topico : "sem tópico") + (v ? " · voltou de um pedido" : "")); } catch (x) {}
  return true;
}
function piaRadio(nome, id, marcado, aoMudar, filhos) {
  const l = estEl("label", "pia-op" + (marcado ? " pia-op-sim" : "")), r = document.createElement("input");
  r.type = "radio"; r.name = nome; r.id = id; r.checked = marcado;
  r.onchange = aoMudar;
  l.append(r, ...filhos);
  return l;
}
function piaPintarTopicos() {
  const cx = $("piaTopicos");
  if (!cx) return;
  cx.innerHTML = "";
  const b = cmNormal(pia.busca);
  let L = piaOrdenar(pia.topicos, pia.partes);
  if (b) L = L.filter((x) => b.split(" ").every((w) => cmNormal(x.disciplina + " " + x.topico).indexOf(w) >= 0));
  const total = L.length;
  L = L.slice(0, PIA_MOSTRA);
  /* o escolhido nunca some da lista */
  if (pia.T && !b && L.indexOf(pia.T) < 0) L = [pia.T].concat(L.slice(0, PIA_MOSTRA - 1));
  L.forEach((x) => {
    const tx = estEl("span", "pia-tx");
    const falta = piaFalta(x, pia.partes), tem = PIA_PARTES.filter((p) => x[p]);
    tx.append(estEl("b", "", x.topico), estEl("span", "pia-sutil", [x.disciplina, falta.length ? t("pia_sem", { l: falta.map((p) => t("pia_sem_" + p)).join(", ") }) : "",
      tem.length ? t("pia_tem", { l: tem.map((p) => (p === "resumo" ? t("pia_tem_resumo") : t("pia_tem_" + p, { n: x[p] }))).join(", ") }) : ""].filter(Boolean).join(" · ")));
    cx.append(piaRadio("piaTopico", "piaT_" + L.indexOf(x), x === pia.T, () => { piaEscolher(x); pia.continua = ""; pia.mandou = pia.copiado = false; piaDizer(""); piaPintar(); }, [tx]));
  });
  if (!L.length) cx.append(estEl("p", "pia-sutil", t("pia_busca_nada")));
  else if (total > L.length) cx.append(estEl("p", "pia-sutil", t("pia_mais", { n: total - L.length })));
}
function piaPintar() {
  const cx = $("piaCorpo");
  if (!cx) return;
  cx.innerHTML = "";
  const tem = !!pia.topicos.length, jeito = jeiAtual();
  jeiUsoPintar("piaUso");
  if ($("piaPassos")) { $("piaPassos").innerHTML = ""; $("piaPassos").append(piaPassosEl(1)); }
  ["btnPiaCopiar", "btnPiaColar"].forEach((id) => { if ($(id)) $(id).disabled = !tem || !piaPodePedir(); });
  /* (19.325.0) o mesmo pedido pode ir para a fila do Claude (pedidos.js) ou, (19.330.0) sem copiar nada, para o Gemini daqui de dentro,
   * que só não lê arquivo: com o material anexado, o caminho é copiar e colar */
  /* quem chegou por um atalho já escolheu o Claude: o botão dele é o do próximo passo */
  const g = jeito === "gemini" && jeiGemPronto(), um = g || (jeito === "claude" && !!pia.atalho), fila = tem && piaPodePedir() && (jeito === "claude" || (g && (pia.leis || pia.fonte !== "anexo")));
  if ($("btnPiaFila")) {
    const b = $("btnPiaFila");
    b.hidden = !fila; b.textContent = t(g ? "pg_bt" : "pd_bt_fila"); b.title = t(g ? "pg_bt_aj" : "pd_bt_fila_aj");
    b.className = "btn " + (fila && um && !pia.copiado ? "btn-azul" : "btn-cinza");
  }
  /* um botão em destaque por vez: o do próximo passo */
  if ($("btnPiaCopiar")) $("btnPiaCopiar").className = "btn " + (pia.copiado || (fila && um) || (pia.leis && !piaPodePedir()) ? "btn-cinza" : "btn-azul");
  if ($("btnPiaColar")) $("btnPiaColar").className = "btn " + (pia.copiado ? "btn-azul" : "btn-cinza");
  if (!tem) { cx.append(estEl("p", "pia-nada", t("pia_sem_edital"))); piaPintarMsg(); return; }
  /* 1. o quê */
  const s1 = estEl("section", "pia-sec"); s1.append(estEl("h4", "", t("pia_q_que")));
  const l1 = estEl("div", "pia-chips");
  PIA_PARTES.forEach((p) => {
    const b = estBt(t("pia_c_" + p), "btn-min pia-chip" + (pia.partes[p] && !pia.leis ? " mat-ligado" : ""), () => {
      if (pia.leis) { piaModoLeis(false); PIA_PARTES.forEach((x) => { pia.partes[x] = x === p; }); if (pia.T) piaEscolher(pia.T); piaDizer(""); piaPintar(); return; }
      const novo = Object.assign({}, pia.partes, { [p]: !pia.partes[p] });
      if (!PIA_PARTES.some((x) => novo[x])) { piaDizer(t("pia_escolha_um"), "atencao"); return; }
      pia.partes = novo;
      if (pia.T && !pia.fonteMao) piaEscolher(pia.T);
      piaPintar();
    }, "btnPiaC_" + p);
    b.setAttribute("aria-pressed", pia.partes[p] && !pia.leis ? "true" : "false");
    l1.append(b);
  });
  const bl = estBt(t("lea_c"), "btn-min pia-chip" + (pia.leis ? " mat-ligado" : ""), async () => { if (pia.leis) return; await estCarregar(); piaModoLeis(true); piaDizer(""); piaPintar(); }, "btnPiaC_leis");
  bl.setAttribute("aria-pressed", pia.leis ? "true" : "false"); bl.title = t("lea_pia_aj");
  l1.append(bl);
  s1.append(l1);
  if (pia.leis) { cx.append(s1); leaPiaPintar(cx); piaPintarFim(cx); piaPintarMsg(); return; }
  /* 2. de qual tópico */
  const s2 = estEl("section", "pia-sec"), c2 = estEl("div", "pia-cab");
  c2.append(estEl("h4", "", t("pia_q_topico")));
  const sel = piaEditalEl();
  if (sel) c2.append(sel);
  const bu = document.createElement("input");
  bu.type = "search"; bu.id = "piaBusca"; bu.className = "pia-busca"; bu.placeholder = t("pia_busca"); bu.value = pia.busca; bu.setAttribute("aria-label", t("pia_busca"));
  bu.oninput = () => { pia.busca = bu.value; piaPintarTopicos(); };
  const tp = estEl("div", "pia-ops"); tp.id = "piaTopicos";
  s2.append(c2, bu, tp);
  /* 3. de onde sai o conteúdo */
  const s3 = estEl("section", "pia-sec"); s3.append(estEl("h4", "", t("pia_q_fonte")));
  const l3 = estEl("div", "pia-ops");
  PIA_FONTES.forEach((f) => {
    if (f === "resumo" && (!pia.T || !piaResumoDe(pia.T.chave))) return;
    const tx = estEl("span", "pia-tx");
    tx.append(estEl("b", "", t("pia_f_" + f)), estEl("span", "pia-sutil", t("pia_f_aj_" + f)));
    l3.append(piaRadio("piaFonte", "piaF_" + f, pia.fonte === f, () => { pia.fonte = f; pia.fonteMao = true; piaPintar(); }, [tx]));
  });
  s3.append(l3);
  cx.append(s1, s2, s3);
  piaPintarFim(cx);
  piaPintarTopicos();
  piaPintarMsg();
}
/* o fim da tela, igual nos dois modos: ver o pedido e a caixa de colar */
function piaPintarFim(cx) {
  if (piaPodePedir()) {
    const pe = estEl("div", "pia-ver");
    pe.append(estBt(t(pia.verPedido ? "pia_esconder" : "pia_ver"), "btn-link", () => { pia.verPedido = !pia.verPedido; piaPintar(); }, "btnPiaVer"));
    if (pia.verPedido) {
      const ta = document.createElement("textarea");
      ta.id = "piaPedidoTxt"; ta.className = "pia-caixa"; ta.rows = 8; ta.readOnly = true; ta.value = piaPedidoAtual();
      pe.append(ta);
    }
    cx.append(pe);
  }
  /* só o resumo, por um atalho: a tela de antes, que escolhe ramos e melhora partes do texto atual, continua a um toque */
  if (pia.atalho && !pia.leis && pia.T && pia.partes.resumo && !pia.partes.cartoes && !pia.partes.questoes)
    cx.append(estBt(t("pat_ramos"), "btn-link pia-ramos", () => { const T = pia.T, ed = pia.editalId; $("dlgPedirIA").close(); return riaAbrirDoTopico(T.disciplina, T.topico, T.chave, { editalId: ed }); }, "btnPiaRamos"));
  if (pia.colando) {
    const s4 = estEl("section", "pia-sec"); s4.append(estEl("h4", "", t("pia_q_colar")));
    const ta = document.createElement("textarea");
    ta.id = "piaResposta"; ta.className = "pia-caixa"; ta.rows = 6; ta.placeholder = t("pia_colar_ph");
    /* colou, leu: sem botão a mais */
    ta.onpaste = () => setTimeout(() => piaReceber(ta.value), 0);
    s4.append(ta, estBt(t("pia_ler"), "btn-min", () => piaReceber(ta.value), "btnPiaLer"));
    cx.append(s4);
  }
}
function piaPedidoAtual() {
  if (pia.leis) return leaPiaPedido();
  return piaPedido(piaContexto(pia.T, pia.editalId), pia.partes, pia.fonte);
}

async function piaCopiar(texto, chaveMsg) {
  if (!piaPodePedir()) return "";
  const txt = texto || piaPedidoAtual();
  let copiou = false;
  try { await navigator.clipboard.writeText(txt); copiou = true; } catch (e) { copiou = false; }
  piaLembrar();
  if (!texto) { pia.continua = ""; pia.mandou = false; }
  pia.copiado = true;
  if (!copiou && !texto) pia.verPedido = true;
  piaPintar();
  if (!copiou && !texto) { try { $("piaPedidoTxt").focus(); $("piaPedidoTxt").select(); } catch (e) {} }
  const n = !pia.leis && pia.fonte === "resumo" && !texto ? piaResumoDe(pia.T.chave).length : 0;
  piaDizer(t(!copiou ? "pia_copie_mao" : chaveMsg || (pia.leis ? "lea_copiado" : pia.fonte === "anexo" ? "pia_copiado_anexo" : "pia_copiado")) + (n > PREP_TEXTO_MAX ? " " + t("prep_fonte_cortada", { n, m: PREP_TEXTO_MAX }) : ""), copiou ? "ok" : "atencao");
  try { reg("PEDIR IA", texto ? "pedido de continuação copiado" : "pedido copiado", (pia.leis ? "leis que faltam: " + leaPiaParaIa().length : pia.T.topico) + " · " + PIA_PARTES.filter((p) => pia.partes[p]).join(", ") + " · fonte: " + pia.fonte + " · " + txt.length + " caracteres" + (copiou ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return txt;
}
async function piaColar() {
  if (!piaPodePedir()) return null;
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) { txt = null; }
  if (txt === null) {
    pia.colando = true; pia.verPedido = false; piaPintar();
    piaDizer(t("pia_cole_aqui"), "espera");
    try { $("piaResposta").scrollIntoView({ block: "nearest" }); $("piaResposta").focus(); } catch (e) {}
    return null;
  }
  return piaReceber(txt);
}
/* a resposta chegou: lê, manda para a esteira e diz o que houve */
let piaOcupado = false;
async function piaReceber(txt) {
  if (pia && pia.leis) return leaPiaReceber(txt);
  if (!pia || !pia.T || piaOcupado) return null;
  piaOcupado = true;
  try {
    pia.continua = ""; pia.mandou = false;
    const r = piaLer(txt, piaContexto(pia.T, pia.editalId));
    if (r.estado !== "ok") {
      pia.colando = pia.colando || r.estado === "nada";
      piaPintar();
      piaDizer(t("pia_e_" + r.estado), "atencao");
      try { reg("PEDIR IA", "resposta não aceita: " + r.estado, String(txt || "").length + " caracteres"); } catch (e) {}
      return r;
    }
    const m = await piaMandar(r, pia.fonte);
    r.mandou = m;
    const partes = [m.cartoes ? t("pia_n_cartoes", { n: m.cartoes }) : "", m.resumo ? t("pia_n_resumo") : "", m.questoes ? t("pia_n_questoes", { n: m.questoes }) : ""].filter(Boolean).join(", ");
    const linhas = [partes ? t("pia_foi", { l: partes, tp: r.ctx.topico }) : t("pia_foi_nada")];
    linhas.push(...piaHouve(r, m));
    if (r.cortada || r.falta.length) { linhas.push(t(r.cortada ? "pia_cortada" : "pia_faltou")); pia.continua = piaPedidoContinua(r.ctx, r.falta); }
    pia.mandou = m.ids.length > 0;
    pia.colando = false;
    try {
      reg("PEDIR IA", "resposta lida", r.ctx.topico + " · " + m.cartoes + " cartão(ões), " + m.questoes + " questão(ões), " + m.resumo + " resumo · " + m.ids.length + " proposta(s)"
        + (r.cortada ? " · cortada" : "") + (r.naoLidas ? " · " + r.naoLidas + " linha(s) não lida(s)" : "") + (m.recusas.length ? " · " + m.recusas.join(" | ") : ""));
    } catch (e) {}
    piaPintar();
    piaDizer(linhas.join(" "), m.ids.length && linhas.length === 1 ? "ok" : "atencao");
    /* tudo certo: um toque a menos, a esteira abre sozinha */
    if (m.ids.length && linhas.length === 1) { piaEsquecer(); await piaIrConferir(); }
    return r;
  } catch (e) {
    try { reg("ERRO", "pedir à IA: falhou ao ler a resposta", (e && e.stack) || String(e)); } catch (x) {}
    piaDizer(t("pia_e_falhou", { e: (e && e.message) || String(e) }), "atencao");
    return null;
  } finally { piaOcupado = false; }
}
async function piaIrConferir() {
  if (!pia.continua) piaEsquecer();
  const txt = pia.msg && pia.msg.txt;
  try { $("dlgPedirIA").close(); } catch (e) {}
  if ($("dlgEsteira") && $("dlgEsteira").open) $("dlgEsteira").close();
  await estAbrir();
  if (txt) { try { toastMsg(txt, 5000); } catch (e) {} }
}

function piaIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnPiaX", () => $("dlgPedirIA").close());
  liga("btnPiaCopiar", () => piaCopiar());
  liga("btnPiaColar", () => piaColar());
}
