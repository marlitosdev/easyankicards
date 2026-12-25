/* =====================================================================
 * A CONFERÊNCIA NA TELA "Para conferir", E A CORREÇÃO PELA IA (19.328.0)
 *
 * conferir-material.js acha os defeitos; aqui mora o que a pessoa vê e faz com eles:
 *   cnfFaixaEl      "O app conferiu 14 cartões: 12 prontos, 2 precisam de você", no alto da proposta
 *   cnfExtras       no item com problema: a explicação, o artigo da lei ao lado e os botões
 *   cnfLinhaEl      o item pronto numa linha, com o que foi conferido nele
 *   cnfPedir        o item volta para a IA com o defeito dito: pelo Gemini, se está ligado, ou copiando e colando
 *   cnfPreparo      "Preparar o tópico": o que está bom é gravado, o que tem problema vai para "Para conferir"
 *   esteira.corrigir   o agente conserta a própria proposta, antes de a pessoa ver
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA SAI DO APARELHO SEM A PESSOA TER LIGADO O GEMINI. Sem ele, o pedido é copiado e ela escolhe a IA.
 *  2. A CORREÇÃO AUTOMÁTICA É UMA SÓ. Se não resolveu, o item fica com a pessoa, dizendo que a IA já tentou.
 *  3. O ARTIGO SUGERIDO É PALPITE: a tela diz "talvez", e só a pessoa troca.
 * ===================================================================== */
const CNF_IA_TEMPO = 120000;
const CNF_LOTE = 15;                /* itens por pedido de correção */
let cnfPed = null;                  /* { id, ks, item, texto, st: "indo" | "copiado" | "colando", msg, tipo } */
let cnfAbertos = new Set();         /* os prontos que a pessoa abriu: "proposta|item" */

function cnfTem(p) { return !!p && p.estado === "pendente" && !!CNF_TIPOS[p.tipo] && p.itens.some((it) => it.conf); }
function cnfVendo(p, it) { return cnfAbertos.has(p.id + "|" + it.k); }
/* (19.330.0) ligado no "Preparar o tópico" ou no "Pedir à IA" (jeito-ia.js) */
function cnfGemini() { try { return prepIaPronta() || jeiGemPronto(); } catch (e) { return false; } }
function cnfReqTxt(f) { return t("cnf_f_" + f); }

/* ---------------- a faixa ---------------- */
function cnfFaixaEl(p) {
  const el = estEl("div", "cnf"), com = p.itens.filter(estComAlerta).length, n = p.itens.length;
  el.setAttribute("role", "status");
  el.append(estEl("b", "", estN("cnf_fx_" + p.tipo, n)));
  if (n - com) el.append(estEl("span", "cnf-ok", "✓ " + estN("cnf_prontos", n - com)));
  if (com) el.append(estEl("span", "cnf-at", "⚠ " + estN("cnf_precisam", com)));
  const cor = p.itens.filter((it) => (it.corrigido || []).length).length;
  const arts = p.itens.reduce((s, it) => s + ((it.conf || {}).n || 0), 0), sem = Array.from(new Set([].concat(...p.itens.map((it) => (it.conf || {}).sem || []))));
  const L = [cor ? estN("cnf_fx_cor", cor) : "", arts ? estN("cnf_fx_art", arts) : "", sem.length ? t(sem.length === 1 ? "cnf_fx_sem1" : "cnf_fx_sem", { n: sem.length, l: sem.slice(0, 3).join(", ") }) : ""].filter(Boolean);
  if (L.length) {
    const s = estEl("small", "", L.join(" · "));
    if (sem.length) s.append(" ", estBt(t("cnf_incluir"), "btn-link", () => cnfIncluirLei(), "btnCnfLei_" + p.id));
    el.append(s);
  }
  const ks = p.itens.filter(cnfConserta).map((it) => it.k);
  if (ks.length > 1 && !(cnfPed && cnfPed.id === p.id && !cnfPed.item)) {
    const b = estBt(t("cnf_pedir_todos", { n: Math.min(ks.length, CNF_LOTE) }), "btn-min", () => cnfPedir(p.id, ks.slice(0, CNF_LOTE), false), "btnCnfTodos_" + p.id);
    b.title = t(cnfGemini() ? "cnf_pedir_aj_g" : "cnf_pedir_aj");
    el.append(b);
  }
  if (cnfPed && cnfPed.id === p.id && !cnfPed.item) el.append(cnfPainelEl());
  return el;
}
/* (fraco não é errado) os que só têm este defeito podem entrar de uma vez, sem um toque por cartão */
function cnfFracosBt(p) {
  const L = p.itens.filter((it) => (it.avisos || []).length && it.avisos.every((a) => a.c === "fraco") && !it.impedido);
  if (L.length < 2) return null;
  const sim = L.every((it) => estEscolha(p, it) === "sim");
  const b = estBt(t(sim ? "cnf_fracos_nao" : "cnf_fracos", { n: L.length }), "btn-min", () => { L.forEach((it) => estMarcar(p, it, !sim)); estPintarLista(); try { $("btnCnfFracos_" + p.id).focus(); } catch (e) {} }, "btnCnfFracos_" + p.id);
  b.title = t("cnf_fracos_aj");
  return b;
}
/* a biblioteca abre por cima; na volta, o que esperava é conferido de novo */
function cnfIncluirLei() {
  leiNovaAbrir();
  const d = $("dlgLeiNova");
  if (d && d.addEventListener) d.addEventListener("close", async () => { try { if (await cnfRever()) toastMsg(t("cnf_revi"), 5000); } catch (e) {} estPintar(); }, { once: true });
}

/* ---------------- os selos ---------------- */
function cnfLeiCurta(l) { const s = String(l || "").trim(); return s.length > 48 ? s.slice(0, 46).trim() + "…" : s; }
function cnfSelosEl(it, todos) {
  const c = it.conf || {}, L = [], selo = (x, ok) => L.push(estEl("span", "esr-selo" + (ok ? " esr-selo-ok" : ""), x));
  if (todos && it.forma === "cartao") selo("✓ " + t("cnf_s_forma"), true);
  if (todos && it.forma === "questao") selo("✓ " + t("cnf_s_q"), true);
  if (todos) (c.ok || []).slice(0, 2).forEach((x) => selo("✓ " + cnfOrd(t("cnf_s_art", { a: x.a, l: cnfLeiCurta(x.l) })), true));
  if (todos && c.n > 2) selo("✓ " + t("cnf_s_mais", { n: c.n - Math.min(2, (c.ok || []).length) }), true);
  if (todos && c.igual) selo("✓ " + t("cnf_s_igual"), true);
  if (todos) (c.sem || []).slice(0, 2).forEach((x) => selo("? " + t("cnf_s_sem", { l: cnfLeiCurta(x) })));
  if ((it.corrigido || []).length) selo(t("cnf_s_cor", { x: it.corrigido.map((x) => t("cnf_d_" + x)).join(", ") }));
  return L;
}
/* o item pronto, numa linha */
function cnfLinhaEl(p, it) {
  const el = estEl("div", "cnf-lin"), b = estBlocos(it.depois)[0], tx = it.forma === "cartao" && b ? ceFrenteNua(b.card) : it.depois;
  el.append(estEl("span", "", estCorta(tx, 180)), estBt(t("cnf_ver"), "btn-min", () => { cnfAbertos.add(p.id + "|" + it.k); estPintarLista(); }, "btnCnfVer_" + p.id + "_" + it.k));
  const s = estEl("div", "esr-selos"), v = estEscolha(p, it);
  if (v !== "sim") s.append(estEl("span", "esr-aviso", t(v === "nao" ? "cnf_l_nao" : "cnf_l_dep")));
  s.append(...cnfSelosEl(it, true));
  el.append(s);
  const rv = rvcRazaoTxt(it);
  if (rv) el.append(estEl("p", "esr-sutil rvc-porque", rv));
  return el;
}

/* ---------------- o item com problema ---------------- */
function cnfLista(L) { return (L || []).filter(Boolean).map((x) => "“" + x + "”").join(", "); }
/* a frase que explica cada defeito */
function cnfPorQue(a) { return cnfOrd(cnfFrase(a)); }
function cnfFrase(a) {
  if (a.c === "fraco") return t("cnf_x_fraco", { x: (a.f || []).map(cnfReqTxt).join("; ") });
  if (a.c === "art_nao_existe") return t("cnf_x_art", { l: a.l, u: a.u }) + (a.s ? " " + t("cnf_x_art_s", { s: a.s }) : "");
  if (a.c === "lei_difere") {
    const d = (a.dif || []).filter((x) => x.q).slice(0, 3), f = (a.falta || []).concat((a.dif || []).filter((x) => !x.q).map((x) => x.a));
    return [t("cnf_x_difere"), d.length ? d.map((x) => t(x.a ? "cnf_x_troca" : "cnf_x_a_mais", { q: x.q, a: x.a })).join("; ") + "." : "", f.length ? t("cnf_x_falta", { x: cnfLista(f) }) : "", t("cnf_x_antiga")].filter(Boolean).join(" ");
  }
  if (a.c === "lei_outro_art") return t("cnf_x_outro", { a: a.a, s: a.s });
  if (a.c === "q_defeito") return (a.d || []).map((x) => t("cnf_q_" + x)).join(" ");
  return "";
}
/* o que o item com problema mostra a mais: { porque, lei: [elementos], ruins: [frases a marcar], botoes } */
function cnfExtras(p, it) {
  const meus = (it.avisos || []).filter(cnfMeu);
  if (!meus.length) return null;
  const out = { ruins: [] }, pq = estEl("div", "cnf-pq");
  meus.forEach((a) => pq.append(estEl("p", "", cnfPorQue(a))));
  if (it.tentou) pq.append(estEl("p", "esr-sutil", t("cnf_tentou")));
  out.porque = pq;
  const lei = cnfLeiDoItem(it);
  if (lei) {
    const tx = estEl("div", "esr-valor", lei.texto), certas = [].concat(...meus.filter((a) => a.c === "lei_difere").map((a) => (a.dif || []).map((x) => x.a).concat(a.falta || [])));
    cnfMarcar(tx, certas, "cnf-certo");
    out.lei = [estEl("div", "esr-rot", cnfOrd(t(lei.talvez ? "cnf_lei_talvez" : "cnf_lei_rot", { a: lei.num, l: cnfLeiNome(lei.lei) }))), tx];
  }
  meus.forEach((a) => { if (a.c === "lei_difere") out.ruins.push(...(a.dif || []).map((x) => x.q)); if (a.c === "art_nao_existe" || a.c === "lei_outro_art") out.ruins.push("art. " + a.a, "artigo " + a.a, "arts. " + a.a); });
  const bs = estEl("div", "cnf-bts"), chave = p.id + "_" + it.k, imp = !!estImpedimento(p, it);
  const troca = it.forma === "cartao" && !imp ? meus.find((a) => a.s && cnfTrocaArtigo(it.depois, a)) : null;
  if (troca) bs.append(estBt(cnfOrd(t("cnf_trocar", { s: troca.s })), "btn-min", () => cnfTrocar(p.id, it.k, troca), "btnCnfTroca_" + chave));
  if (cnfConserta(it) && !imp) { const b = estBt(t("cnf_pedir"), "btn-min", () => cnfPedir(p.id, [it.k], true), "btnCnfIa_" + chave); b.title = t(cnfGemini() ? "cnf_pedir_aj_g" : "cnf_pedir_aj"); b.disabled = !!(cnfPed && cnfPed.st === "indo"); bs.append(b); }
  if (it.forma === "cartao" && !imp) bs.append(estBt(t("est_ajustar"), "btn-min esr-bt-ajuste", () => { estAjustando = p.id + "|" + it.k; estPintarLista(); }));
  const la = meus.find((a) => a.lei);
  if (la) bs.append(estBt(t("cnf_abrir"), "btn-min", () => leiAbrirNoArtigo("", "", la.lei, la.s || la.a), "btnCnfArt_" + chave));
  out.botoes = estEl("div", "cnf-acoes");
  out.botoes.append(bs);
  if (cnfPed && cnfPed.id === p.id && cnfPed.item && cnfPed.ks[0] === it.k) out.botoes.append(cnfPainelEl());
  return out;
}
/* marca as frases dentro do que já está desenhado, sem mudar o texto */
function cnfMarcar(el, frases, cls) {
  const L = Array.from(new Set((frases || []).map((x) => String(x || "").trim()).filter((x) => x.length > 2 && !cnfPalavras(x).every((y) => CNF_LEVES.has(y.n))))).sort((a, b) => b.length - a.length);
  if (!L.length || !el || !el.childNodes) return el;
  const re = new RegExp("(?<![A-Za-zÀ-ÿ0-9])(?:" + L.map((x) => cnfPalavras(x).map((y) => y.x).join("[^A-Za-zÀ-ÿ0-9]+")).join("|") + ")(?![A-Za-zÀ-ÿ0-9])", "gi");
  const anda = (no) => Array.from(no.childNodes || []).forEach((f) => {
    if (f.nodeType === 1) { if (!/esr-rot|esr-tags|esr-caminho/.test(f.className || "")) anda(f); return; }
    if (f.nodeType !== 3 || !f.parentNode) return;
    const s = String(f.nodeValue || "");
    re.lastIndex = 0;
    if (!re.test(s)) return;
    re.lastIndex = 0;
    const cx = document.createDocumentFragment();
    let i = 0, m;
    while ((m = re.exec(s))) { if (m.index > i) cx.append(document.createTextNode(s.slice(i, m.index))); cx.append(estEl("mark", cls, m[0])); i = re.lastIndex; }
    if (i < s.length) cx.append(document.createTextNode(s.slice(i)));
    f.parentNode.replaceChild(cx, f);
  });
  anda(el);
  return el;
}
/* "art. 105" → "art. 31", só na citação que está errada; "" quando não há o que trocar */
function cnfTrocaArtigo(texto, a) {
  const cs = leiCitacoesNoTexto(texto).filter((c) => leiNumNormal(c.num) === leiNumNormal(a.a)).sort((x, y) => y.ini - x.ini);
  let s = String(texto), n = 0;
  cs.forEach((c) => {
    const tr = s.slice(c.ini, c.fim), i = tr.indexOf(c.numCru || c.num);
    if (i < 0) return;
    /* o inciso e o parágrafo eram do artigo errado: saem junto */
    const fim = i + (c.numCru || c.num).length, resto = tr.slice(fim), rot = c.rotulo ? resto.lastIndexOf(c.rotulo) : -1;
    const liga = rot >= 0 ? " " + (resto.slice(0, rot).match(/(?:d[aoe]s?\s+)?$/i) || [""])[0] : "";
    s = s.slice(0, c.ini) + tr.slice(0, i) + (/^[1-9]$/.test(a.s) ? a.s + "º" : a.s) + (rot >= 0 ? liga + resto.slice(rot) : "") + s.slice(c.fim);
    n++;
  });
  return n ? s : "";
}
async function cnfTrocar(id, k, a) {
  const p = estDe(id), it = p && p.itens.find((x) => x.k === k), novo = it ? cnfTrocaArtigo(it.depois, a) : "";
  if (!novo || !(await estAjustar(id, k, novo))) { try { toastMsg(t("cnf_troca_nao"), 5000); } catch (e) {} return false; }
  try { reg("CONFERIR", "artigo trocado pela pessoa", a.a + " → " + a.s + " · " + a.l); } catch (e) {}
  cnfDepoisDoAjuste(id, k);
  return true;
}
/* o ajuste guardado: diz se resolveu, e o que ainda falta */
function cnfDepoisDoAjuste(id, k) {
  const p = estDe(id), it = p && p.itens.find((x) => x.k === k);
  if (it) {
    if (it.avisos.length) estMarcar(p, it, false); else { estMarcar(p, it, true); }
    try { toastMsg(it.avisos.length ? t("cnf_aj_falta", { x: it.avisos.map(estAvisoTxt).join("; ") }) : t("cnf_aj_ok"), 5000); } catch (e) {}
  }
  estPintar();
}

/* ---------------- pedir a correção à IA ---------------- */
function cnfDosKs(p, ks) { return ks.map((k) => p.itens.find((x) => x.k === k)).filter(Boolean); }
function cnfPainelEl() {
  const c = cnfPed, el = estEl("div", "cnf-pedido"), x = estBt("✖", "dlg-x", () => { cnfPed = null; estPintarLista(); }, "btnCnfPedX");
  x.setAttribute("aria-label", t("help_close"));
  if (c.st === "indo") { el.append(estEl("p", "", "⏳ " + estN("cnf_indo", c.ks.length)), estBt(t("cancel_btn"), "btn-min", () => { try { jurIaCancelar(); } catch (e) {} }, "btnCnfCancelar")); return el; }
  el.append(x, estEl("p", c.tipo === "erro" ? "cnf-at" : "", c.msg));
  const bs = estEl("div", "cnf-bts");
  bs.append(estBt(t("cnf_colar"), "btn-min btn-min-ok", () => cnfColar(), "btnCnfColar"), estBt(t("cnf_copiar_de_novo"), "btn-min", () => cnfCopiar(), "btnCnfCopiar"));
  el.append(bs);
  if (c.verPedido) { const ta = document.createElement("textarea"); ta.id = "cnfPedidoTxt"; ta.className = "esr-ajuste"; ta.rows = 5; ta.readOnly = true; ta.value = c.texto; el.append(ta); }
  if (c.st === "colando") {
    const ta = document.createElement("textarea");
    ta.id = "cnfResposta"; ta.className = "esr-ajuste"; ta.rows = 5; ta.placeholder = t("cnf_colar_ph");
    ta.onpaste = () => setTimeout(() => cnfReceber(ta.value), 0);
    el.append(ta, estBt(t("pia_ler"), "btn-min", () => cnfReceber(ta.value), "btnCnfLer"));
  }
  return el;
}
/* item: um só, e o painel abre embaixo dele */
async function cnfPedir(id, ks, item) {
  const p = estDe(id);
  if (!p || p.estado !== "pendente" || (cnfPed && cnfPed.st === "indo")) return null;
  cnfPed = { id, ks: ks.slice(), item: !!item, texto: cnfPedido(cnfDosKs(p, ks)), st: "copiado", msg: "", tipo: "" };
  if (cnfGemini()) return cnfPeloGemini(false);
  return cnfCopiar();
}
async function cnfCopiar() {
  const c = cnfPed;
  if (!c) return false;
  let foi = false;
  try { await navigator.clipboard.writeText(c.texto); foi = true; } catch (e) { foi = false; }
  if (cnfPed !== c) return foi;
  c.verPedido = !foi; c.tipo = "";
  c.msg = t(foi ? "cnf_copiado" : "cnf_copie_mao");
  try { reg("CONFERIR", "pedido de correção " + (foi ? "copiado" : "mostrado"), c.ks.length + " item(ns) · " + c.texto.length + " caracteres"); } catch (e) {}
  estPintarLista();
  return foi;
}
async function cnfColar() {
  let txt = null;
  try { txt = await navigator.clipboard.readText(); } catch (e) { txt = null; }
  if (txt === null) { if (cnfPed) { cnfPed.st = "colando"; estPintarLista(); try { $("cnfResposta").focus(); } catch (e) {} } return null; }
  return cnfReceber(txt);
}
/* a resposta chegou, colada ou pelo Gemini: troca o que melhorou e diz o que houve */
async function cnfReceber(txt, quem) {
  const c = cnfPed;
  if (!c) return null;
  const lido = cnfLerCorrecao(txt), nums = Object.keys(lido);
  const erro = (ch) => { c.st = c.st === "colando" ? "colando" : "copiado"; c.msg = t(ch); c.tipo = "erro"; estPintarLista(); return null; };
  if (String(txt || "").trim() === c.texto.trim()) return erro("cnf_e_pedido");
  /* um item só: a IA às vezes esquece a linha @@ */
  if (!nums.length && c.ks.length === 1 && String(txt || "").trim()) lido[1] = String(txt).trim();
  else if (!nums.length) return erro("cnf_e_nada");
  const trocas = c.ks.map((k, i) => ({ k, texto: lido[i + 1] })).filter((x) => x.texto);
  const r = await cnfCorrigir(c.id, trocas, quem || "colada");
  if (r.fora) { cnfPed = null; estPintar(); return r; }
  const p = estDe(c.id);
  r.feitos.forEach((k) => { const it = p.itens.find((x) => x.k === k); if (it) estMarcar(p, it, !it.avisos.length); });
  const nao = c.ks.length - r.feitos.length;
  cnfPed = null;
  if (estVisivelNaTela()) estPintar();
  const msg = [r.feitos.length ? estN("cnf_r_ok", r.feitos.length) : "", nao ? estN("cnf_r_nao", nao) : ""].filter(Boolean).join(" ");
  try { toastMsg(msg, 6000); } catch (e) {}
  return Object.assign(r, { msg });
}
function estVisivelNaTela() { const d = $("dlgEsteira"); return !!(d && d.open); }
async function cnfPeloGemini(auto) {
  const c = cnfPed;
  c.st = "indo";
  if (estVisivelNaTela()) estPintarLista();
  try { reg("CONFERIR", "Gemini: correção pedida" + (auto ? " (automática)" : ""), c.ks.length + " item(ns) · " + c.texto.length + " caracteres"); } catch (e) {}
  try {
    const r = await jurIaPerguntar(c.texto, { modulo: "CONFERIR", tempo: CNF_IA_TEMPO });
    if (cnfPed !== c) return null;
    c.st = "copiado";
    return await cnfReceber(r.texto, "Gemini");
  } catch (e) {
    const cod = (e && e.codigo) || "rede";
    try { reg("CONFERIR", "Gemini: correção falhou", cod + (e && e.detalhe ? " · " + e.detalhe : "")); } catch (x) {}
    if (cnfPed !== c) return null;
    /* não deu pelo Gemini: o pedido continua ali, para copiar */
    c.st = "copiado"; c.tipo = "erro"; c.msg = t("jur_ia_erro_" + cod) + " " + t("cnf_e_gemini");
    if (auto) cnfPed = null;
    if (estVisivelNaTela()) estPintarLista();
    return null;
  }
}
/* a correção automática: só do que o Gemini acabou de escrever, com ele ligado, e uma vez por item */
async function cnfAuto(ids) {
  if (!cnfGemini()) return 0;
  let n = 0;
  for (const id of ids) {
    const p = estDe(id);
    if (!p || p.estado !== "pendente" || cnfPed) continue;
    const ks = p.itens.filter((it) => cnfConserta(it) && !it.tentou).map((it) => it.k).slice(0, CNF_LOTE);
    if (!ks.length) continue;
    cnfPed = { id, ks, item: false, texto: cnfPedido(cnfDosKs(p, ks)), st: "copiado", msg: "", tipo: "" };
    const r = await cnfPeloGemini(true);
    if (!r) break;
    n += r.feitos.length;
  }
  return n;
}

/* ---------------- Preparar o tópico ---------------- */
/* separa o que foi lido: { bons, ruins: { cartoes, questoes, resumo }, lista: [{ onde, motivo, txt }], n } */
function cnfPreparo(lido, ctx) {
  const cx = cnfContexto(ctx.chave), ruins = { cartoes: [], questoes: [], resumo: null }, lista = [];
  const poe = (onde, L, txt) => lista.push({ onde, motivo: L.map(estAvisoTxt).join("; "), txt: estCorta(txt, 160) });
  const c = lido.cartoes.cartoes.filter((x) => {
    const r = cnfCartao(x.card, cx);
    if (!r.avisos.length) return true;
    ruins.cartoes.push(x); poe(t("prep_h_cartoes"), r.avisos, ceFrenteNua(x.card));
    return false;
  });
  const q = lido.questoes.achados.filter((x) => {
    const r = cnfQuestao(x, cx);
    if (!r.avisos.length) return true;
    ruins.questoes.push(x); poe(t("prep_h_questoes"), r.avisos, x.enunciado);
    return false;
  });
  let resumo = lido.resumo;
  if (resumo && !resumo.vazio && !resumo.ehPedido && !resumo.ehRamos) {
    const tx = riaAplicarTexto("", resumo, "tudo", lido.ramos || ctx.ramos || []), r = cnfResumo("", tx, cx);
    if (r.avisos.length) { ruins.resumo = tx.trim(); poe(t("prep_h_resumo"), r.avisos, ""); resumo = null; }
  }
  return { bons: Object.assign({}, lido, { cartoes: Object.assign({}, lido.cartoes, { cartoes: c }), questoes: Object.assign({}, lido.questoes, { achados: q }), resumo }),
    ruins, lista, n: ruins.cartoes.length + ruins.questoes.length + (ruins.resumo ? 1 : 0) };
}
/* o que tem problema vira proposta: { ids, n, recusas } */
async function cnfPreparoMandar(ruins, ctx, daIa) {
  const out = { ids: [], n: 0, recusas: [] }, base = { disciplina: ctx.disciplina, topico: ctx.topico, trabalho: t("pia_trab", { tp: ctx.topico }).slice(0, 120), motivo: t("cnf_prep_motivo") };
  const manda = async (nome, args, n) => {
    const x = await eacExecutar(nome, Object.assign({}, base, args), { autor: { tipo: daIa ? "gemini" : "colada" } });
    if (x.ok) { out.ids.push(...x.ids); out.n += n - (x.jaRecusados || []).length; } else out.recusas.push(x.mensagem);
  };
  if (ruins.resumo) await manda("resumo.escrever", { texto: ruins.resumo, modo: "acrescentar" }, 1);
  if (ruins.cartoes.length) await manda("material.anexarCartoes", { texto: ruins.cartoes.map((x) => {
    const c = Object.assign({}, x.card, { tags: (x.card.tags || []).filter((g) => !/^ram_/i.test(g)) });
    return estBlocoComTags(c, x.ramoId && (ctx.ramos || []).some((r) => r.id === x.ramoId) ? [RAM_PREFIXO + x.ramoId] : []);
  }).join("\n") }, ruins.cartoes.length);
  if (ruins.questoes.length) await manda("questoes.adicionar", { texto: ruins.questoes.map(cnfQuestaoTexto).join("\n\n"), concurso: ctx.concurso || undefined }, ruins.questoes.length);
  return out;
}
/* desfazer o preparo tira também as propostas dele que ainda esperam */
function cnfPreparoDesfazer(ids) {
  return estMudar((lista) => { for (let i = lista.length - 1; i >= 0; i--) if (ids.indexOf(lista[i].id) >= 0 && lista[i].estado === "pendente") lista.splice(i, 1); return true; });
}

/* ---------------- o agente ---------------- */
/* o que o agente recebe com a proposta: o que está pronto e o que ele mesmo pode consertar */
function cnfRetorno(ids, autor) {
  const P = ids.map(estDe).filter((p) => p && CNF_TIPOS[p.tipo]);
  if (!P.length) return {};
  const itens = [].concat(...P.map((p) => p.itens.map((it) => ({ p, it })))), ruins = itens.filter((x) => x.it.avisos.some((a) => cnfMeu(a) || a.c === "leitor"));
  const sem = Array.from(new Set([].concat(...itens.map((x) => (x.it.conf || {}).sem || []))));
  const conf = { itens: itens.length, comDefeito: ruins.length };
  if (sem.length) conf.leisForaDaBiblioteca = sem.slice(0, 10);
  if (ruins.length && autor && autor.tipo === "agente") {
    conf.defeitos = ruins.slice(0, 20).map((x) => {
      const lei = cnfLeiDoItem(x.it, 1200), o = { proposta: x.p.id, k: x.it.k, item: estCorta(x.it.depois, 160), defeito: x.it.avisos.filter((a) => cnfMeu(a) || a.c === "leitor").map((a) => estMaiuscula(estAvisoTxt(a)) + ". " + cnfPorQue(a)).join(" ").trim() };
      if (lei) o.lei = { nome: cnfLeiNome(lei.lei), artigo: lei.num, texto: lei.texto, palpite: lei.talvez };
      return o;
    });
    if (ruins.some((x) => cnfConserta(x.it))) conf.oQueFazer = t("cnf_ag_fazer");
  }
  return { conferencia: conf };
}
eacComando("esteira.corrigir", {
  titulo: "Consertar uma proposta que ele mesmo fez", mexe: true,
  descricao: "Conserta itens de uma proposta sua que ainda espera a pessoa (cartões e questões), quando 'conferencia.defeitos' apontou problema. Mande o item inteiro, no mesmo formato. Só entra o que ficou melhor; faça uma vez só.",
  esquema: { type: "object", required: ["proposta", "itens"], properties: {
    proposta: { type: "string", description: "id da proposta" },
    itens: { type: "array", maxItems: 40, items: { type: "object", required: ["k", "texto"], properties: { k: { type: "string", description: "o k do item em conferencia.defeitos" }, texto: { type: "string", maxLength: 20000 } } } } } },
  simular: async ({ proposta, itens }, quem) => {
    await bkEsperarDados(); await estCarregar();
    const p = estDe(proposta), a = (quem && quem.autor) || {};
    if (!p || p.estado !== "pendente") throw new Error(t("cnf_ag_nao_espera", { id: proposta }));
    if (!p.autor || p.autor.tipo !== "agente" || a.tipo !== "agente" || agChave(p.autor.nome) !== agChave(a.nome)) throw new Error(t("cnf_ag_nao_sua"));
    const cansou = itens.filter((x) => { const it = p.itens.find((y) => y.k === x.k); return it && it.tentou >= 2; });
    if (cansou.length === itens.length) throw new Error(t("cnf_ag_chega"));
    if (quem.simular) return { corrigiria: itens.length };
    const r = await cnfCorrigir(proposta, itens.filter((x) => cansou.indexOf(x) < 0), a.nome);
    if (estVisivelNaTela()) estPintar();
    return { corrigidos: r.feitos, naoMelhoraram: r.iguais, naoLidos: r.naoLidos, aindaComDefeito: (estDe(proposta) || { itens: [] }).itens.filter(cnfConserta).map((x) => x.k) };
  },
});
