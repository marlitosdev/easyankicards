/* =====================================================================
 * APRENDER A USAR "Para conferir" (19.340.0) — a Etapa 2 do PLANO-mostrar-comandos.md
 *
 * POR QUE EXISTE. "Como era / como fica" só se entende depois do primeiro uso, e ninguém quer aprender mexendo no próprio
 * material. Aqui mora o que ensina, no lugar e na hora em que serve:
 *   aprExemploAbrir    o EXEMPLO: três cartões de mentira, na própria tela, para aceitar, ajustar, recusar e desfazer
 *   aprDicas           as TRÊS DICAS da primeira vez, uma por vez, ao lado do que explicam
 *   aprAjudaAbrir      o "?" da tela: o exemplo, as dicas de novo e O QUE A IA PODE FAZER AQUI
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. O EXEMPLO NÃO TOCA NA FILA. Ele vive em aprEx, só na memória: este arquivo não chama estMudar, estAceitar, estRecusar,
 *     estAjustar nem grava material. O que um agente propuser enquanto o exemplo está aberto entra na fila de verdade.
 *  2. O QUE A IA PODE sai da lista real de comandos (EAC_COMANDOS). Comando novo sem frase em APR_PODE derruba o teste, e na
 *     tela aparece com o próprio título: a ajuda nunca diz menos do que a IA pode.
 *  3. CADA DICA APARECE UMA VEZ, e só quando o que ela explica está na tela. Quem já decidiu propostas antes não as vê; o "?"
 *     mostra de novo. O que já foi visto fica só neste aparelho (eac_est_dicas), como a tela cheia.
 * ===================================================================== */
const APR_CH = "eac_est_dicas", APR_TODAS = "123";
/* o que cada comando que propõe quer dizer para quem estuda; dois comandos com a mesma frase viram uma linha */
const APR_PODE = {
  "cartoes.anexar": "cartoes", "material.anexarCartoes": "cartoes", "cartoes.editar": "melhorar", "cartoes.mover": "mover",
  "cartoes.juntarRepetidos": "juntar", "resumo.escrever": "resumo", "questoes.adicionar": "questoes", "edital.ajustar": "edital",
  "edital.topicos": "topicos", "ramos.definir": "ramos", "edital.virar": "virar", "pastas.criar": "pasta", "pastas.guardar": "pasta",
  "leis.ligar": "ligar", "leis.incluir": "lei_falta", "leis.dispensar": "lei_dispensa", "assuntos.avaliar": "assuntos", "ajuda.pedir": "perguntar",
};
const APR_NAO_PODE = ["aceitar", "apagar", "estudar", "lei", "chaves"];
let aprEx = null;              /* o exemplo aberto: { P: propostas, aba, faixa, ajustando, vistas } */
let aprMostradas = new Set();  /* as dicas que já apareceram nesta abertura */
let aprDicaEl = null;

/* ---------------- O EXEMPLO ---------------- */
function aprPropostas() {
  const onde = t("apr_ex_onde"), it = (k, depois, mais) => Object.assign({ k, forma: "cartao", antes: "", depois: t(depois), avisos: [], marcado: true }, mais);
  return [
    { id: "exemplo1", tipo: "cartao_alterado", estado: "pendente", onde, motivo: t("apr_ex_motivo"), itens: [it("a", "apr_ex_a_depois", { antes: t("apr_ex_a_antes") })] },
    { id: "exemplo2", tipo: "cartao_novo", estado: "pendente", onde, motivo: "", itens: [it("b", "apr_ex_b"),
      it("c", "apr_ex_c", { avisos: [{ c: "parecido" }], marcado: false, parecido: { onde, bloco: t("apr_ex_a_antes") } })] },
  ];
}
/* a proposta só com os itens num estado: "" (espera), "sim" (entrou) ou "nao" (recusado) */
function aprParte(p, st) { return Object.assign({}, p, { itens: p.itens.filter((it) => (it.st || "") === st) }); }
function aprPartes(sts) { return [].concat(...aprEx.P.map((p) => sts.map((st) => ({ p: aprParte(p, st), st })))).filter((x) => x.p.itens.length); }
function aprTitulo(p) { return t(({ cartao_alterado: "est_tit_edita", cartao_novo: "est_tit_novo" })[p.tipo] + (p.itens.length === 1 ? "1" : p.tipo === "cartao_novo" ? "s" : ""), { n: p.itens.length }); }

async function aprExemploAbrir() {
  if (!$("dlgEsteira")) return false;
  if (!$("dlgEsteira").open) await estAbrir();
  aprEx = { P: aprPropostas(), aba: "espera", faixa: null, ajustando: "", vistas: "" };
  aprEx.P.forEach((p) => { delete estMarc[p.id]; });
  estUm = false; estMenu(false);
  estPintar();
  try { $("estLista").scrollTop = 0; } catch (e) {}
  try { reg("ESTEIRA", "exemplo aberto", estAgora().length + " de verdade esperando"); } catch (e) {}
  return true;
}
function aprExemploSair() {
  aprEx = null;
  estPintar();
  try { $("estLista").scrollTop = 0; $("btnEstAjuda").focus(); } catch (e) {}
  try { reg("ESTEIRA", "exemplo fechado", ""); } catch (e) {}
}
/* os que entram e os recusados mudam de estado; o resto continua esperando */
function aprDecidir(id, sim, nao) {
  const p = aprEx.P.find((x) => x.id === id);
  p.itens.forEach((it) => { if (sim.indexOf(it.k) >= 0) it.st = "sim"; else if (nao.indexOf(it.k) >= 0) it.st = "nao"; });
  aprEx.faixa = { id, sim, nao }; aprEx.ajustando = "";
  estPintar();
  try { $("estLista").scrollTop = 0; } catch (e) {}
}
function aprDesfazer(id, ks) {
  aprEx.P.find((x) => x.id === id).itens.forEach((it) => { if (ks.indexOf(it.k) >= 0) it.st = ""; });
  aprEx.faixa = null;
  estPintar();
}
function aprAjustar(it, texto) {
  const b = estBlocos(texto);
  if (!b.length) { try { toastMsg(t("eac_sem_cartoes"), 4500); } catch (e) {} return false; }
  it.depois = b.map((x) => x.bloco).join("\n"); it.ajustado = true; aprEx.ajustando = "";
  estPintarLista();
  return true;
}
function aprItemEl(p, it, st) {
  const el = estEl("div", "esr-item"), cab = estEl("div", "esr-item-cab"), vivo = !st;
  it.avisos.forEach((a) => cab.append(estEl("b", "esr-aviso esr-aviso-tit", "⚠ " + estMaiuscula(estAvisoTxt(a)))));
  if (it.ajustado) cab.append(estEl("span", "esr-selo", t("est_ajustado")));
  if (cab.children.length) el.append(cab);
  const [a, d, soNovo] = estLados(p, it), g = estEl("div", "esr-lados" + (soNovo ? " esr-so-novo" : ""));
  const la = estEl("div", "esr-lado esr-era"), ld = estEl("div", "esr-lado esr-fica");
  la.append(estEl("div", "esr-rot", t("est_era")), a);
  ld.append(estEl("div", "esr-rot", t("est_fica")));
  if (vivo && aprEx.ajustando === it.k) {
    const ta = document.createElement("textarea"), l = estEl("div", "esr-acoes");
    ta.className = "esr-ajuste"; ta.rows = 5; ta.value = it.depois; ta.id = "aprAjuste"; ta.setAttribute("aria-label", t("est_ajustar"));
    l.append(estBt(t("est_aj_guardar"), "btn-min btn-min-ok", () => aprAjustar(it, ta.value), "btnAprAjGuardar"), estBt(t("cancel_btn"), "btn-min", () => { aprEx.ajustando = ""; estPintarLista(); }));
    ld.append(ta, l);
  } else {
    ld.append(d);
    if (vivo) ld.append(estBt(t("est_ajustar"), "btn-min esr-bt-ajuste", () => { aprEx.ajustando = it.k; estPintarLista(); }, "btnAprAj_" + it.k));
  }
  g.append(la, ld); el.append(g);
  if (vivo && p.itens.length > 1) el.append(estEscolhaEl(p, it));
  return el;
}
function aprPropEl(p, st) {
  const el = estEl("section", "esr-prop"), l1 = estEl("div", "esr-prop-l1"), cab = estEl("div", "esr-prop-cab apr-cab"), tx = estEl("span", "esr-prop-tx"), tit = estEl("span", "esr-prop-tit"), ac = estEl("div", "esr-acoes");
  const ks = p.itens.map((it) => it.k), varios = p.itens.length > 1;
  tit.append(estEl("b", "", aprTitulo(p)), estEl("span", "esr-autor esr-autor-ag", t("apr_ex_autor")));
  tx.append(tit, estOndeEl("esr-onde", p.onde, "span"));
  cab.append(estIconeEl(p.tipo, "esr-ic esr-ic-prop"), tx);
  if (st) cab.append(estEl("span", "esr-selo esr-" + (st === "sim" ? "aplicada" : "recusada"), t(st === "sim" ? "rec_s_entrou" : "rec_s_recusado")));
  if (st) ac.append(estBt(t(st === "sim" ? "est_desfazer" : "est_voltar"), "btn-min", () => aprDesfazer(p.id, ks), "btnAprDes_" + p.id + "_" + st));
  else if (!varios) ac.append(estBt(t("est_aceitar"), "btn-min btn-min-ok", () => aprDecidir(p.id, ks, []), "btnEstAc_" + p.id), estBt(t("est_recusar"), "btn-min", () => aprDecidir(p.id, [], ks), "btnEstRec_" + p.id));
  l1.append(cab); if (ac.children.length) l1.append(ac);
  el.append(l1);
  if (p.motivo && !st) el.append(estEl("div", "esr-motivo", t("est_motivo", { m: p.motivo })));
  p.itens.forEach((it) => el.append(aprItemEl(p, it, st)));
  if (!st && varios) { const b = estEl("div", "esr-barra apr-barra"); b.id = "aprBarra"; el.append(b); }
  return el;
}
/* a barra de quem tem vários itens: as mesmas palavras da de verdade (esteira-decidir.js) */
function aprBarraPintar() {
  const cx = $("aprBarra"), x = aprPartes([""]).find((y) => y.p.itens.length > 1);
  if (!cx || !x) return;
  const p = x.p, c = estConta(p), tx = estEl("div", "esr-barra-tx"), ac = estEl("div", "esr-barra-bts");
  cx.innerHTML = "";
  tx.setAttribute("aria-live", "polite");
  tx.append(estEl("b", "", estBarraTexto(p, c)), estEl("span", "esr-sutil", estEfeito(p, c.sim, 0)));
  const ok = estBt(estBarraBotao(p, c), "btn btn-azul", () => aprDecidir(p.id, estEscolhidos(p), estEscolhidos(p, "nao")), "btnEstAc_" + p.id);
  ok.disabled = !(c.sim + c.nao);
  ac.append(ok); cx.append(tx, ac);
}
function aprFaixaEl() {
  const f = aprEx.faixa;
  if (!f) return null;
  const el = estEl("div", "esr-faixa"), L = [];
  if (f.sim.length) L.push("✓ " + estEntrou("cartao_novo", f.sim.length));
  if (f.nao.length) L.push(estN("est_bl_nao", f.nao.length));
  el.setAttribute("role", "status");
  el.append(estEl("span", "esr-faixa-tx", L.concat(t("apr_ex_mentira")).join(" ")), estBt(t("est_desfazer"), "btn-min", () => aprDesfazer(f.id, f.sim.concat(f.nao)), "btnAprFxDes"));
  return el;
}
function aprPintarLista() {
  const cx = $("estLista"), topo = cx.scrollTop, espera = aprEx.aba === "espera", L = aprPartes(espera ? [""] : ["sim", "nao"]), fx = espera ? aprFaixaEl() : null;
  cx.innerHTML = "";
  if (fx) cx.append(fx);
  L.forEach((x) => cx.append(aprPropEl(x.p, x.st)));
  if (!L.length) {
    const v = estEl("div", "esr-nada");
    if (espera) {
      const bts = estEl("div", "apr-bts");
      bts.append(estBt(t("pia_titulo"), "btn btn-azul", () => { aprExemploSair(); return pdAbrir(); }, "btnAprPedir"), estBt(t("apr_ex_de_novo"), "btn-min", aprExemploAbrir, "btnAprDeNovo"));
      v.append(piaPassosEl(0), estEl("p", "", t("apr_ex_fim")), bts);
    } else v.append(estEl("p", "", t("est_nada_hist")));
    cx.append(v);
  }
  cx.scrollTop = topo;
  estPintarPe();
}
/* chamada por estPintar: true = a tela é a do exemplo, já pintada; false = segue a de verdade */
function aprPintar() {
  const d = $("dlgEsteira");
  if (d && d.classList) d.classList.toggle("apr-exemplo", !!aprEx);
  if (!aprEx) return false;
  const fx = $("estFiltros"), conta = (sts) => aprPartes(sts).length, n = estAgora().length;
  $("estResumo").textContent = t("apr_ex_faixa");
  fx.innerHTML = "";
  [["espera", "est_aba_espera", [""]], ["feito", "est_aba_feito", ["sim", "nao"]]].forEach(([v, ch, sts]) =>
    fx.append(estBt(t(ch, { n: conta(sts) }), "btn-min" + (aprEx.aba === v ? " mat-ligado" : ""), () => { aprEx.aba = v; aprEx.faixa = null; aprEx.ajustando = ""; estPintar(); }, "btnAprAba_" + v)));
  /* o que chegou de verdade enquanto isso não fica escondido */
  fx.append(estBt(n ? estN("apr_ex_sair_n", n) : t("apr_ex_sair"), "btn-min esr-modo", aprExemploSair, "btnAprSair"));
  ["estChips", "estAutores", "btnEstPedir", "btnEstSugerir"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  aprPintarLista();
  return true;
}
/* chamada por estPintarPe: o rodapé e os itens do "⋯ Mais" são da fila de verdade, e ficam de fora do exemplo */
function aprPe() {
  if (!aprEx) return false;
  ["btnEstTudo", "estBarra", "estRodape", "btnEstCopiar", "btnEstBaixar"].forEach((id) => { if ($(id)) $(id).hidden = true; });
  if ($("dlgEsteira").classList) $("dlgEsteira").classList.remove("esr-decidindo");
  aprBarraPintar();
  aprDicas();
  return true;
}

/* ---------------- AS TRÊS DICAS ---------------- */
/* o que já foi visto: null = nunca começou. Sem onde guardar, conta como visto: melhor calar do que repetir sempre */
function aprLer() { try { return localStorage.getItem(APR_CH); } catch (e) { return APR_TODAS; } }
function aprGravar(v) { try { localStorage.setItem(APR_CH, v); } catch (e) {} }
function aprJunta(v, ns) { return APR_TODAS.split("").filter((n) => String(v || "").indexOf(n) >= 0 || ns.indexOf(n) >= 0).join(""); }
/* ao abrir a tela: sai do exemplo, o que apareceu da outra vez não volta, e a primeira proposta liga as dicas */
function aprAoAbrir() {
  aprEx = null;
  let v = aprLer();
  if (v !== null && aprMostradas.size) { v = aprJunta(v, Array.from(aprMostradas)); aprGravar(v); }
  aprMostradas = new Set();
  if (v === null && estLista.length) aprGravar(estLista.some((p) => p.estado !== "pendente") ? APR_TODAS : "");
}
function aprVistas() { return aprEx ? aprEx.vistas : aprLer() === null ? APR_TODAS : aprLer(); }
/* onde cada dica se encosta; null = o que ela explica não está na tela agora */
function aprAlvo(n) {
  const cx = $("estLista");
  if (n === "1") { const e = cx.querySelector(".esr-era"); return e ? { pai: e.parentNode.parentNode, antes: e.parentNode } : null; }
  if (n === "2") { const a = cx.querySelector(".esr-aviso-tit"); return a ? { pai: a.parentNode.parentNode, antes: a.parentNode.nextSibling } : null; }
  const aberta = (id) => { const p = estDe(id); return !!aprEx || (!!p && !estDesenhos[p.tipo] && estEstaAberta(p)); };
  const b = [cx, $("estBarra")].map((r) => (r ? Array.from(r.querySelectorAll("button")) : []).find((x) => /^btnEstAc_/.test(x.id || "") && aberta(x.id.slice(9)))).find(Boolean);
  return b ? { pai: b.parentNode.parentNode, antes: null, botao: b } : null;
}
function aprDicas() {
  if (aprDicaEl) { aprDicaEl.remove(); aprDicaEl = null; }
  if ((aprEx ? aprEx.aba : estAba) !== "espera") return null;
  const v = aprVistas(), faltam = APR_TODAS.split("").filter((n) => v.indexOf(n) < 0);
  for (const n of faltam) {
    const a = aprAlvo(n);
    if (!a) continue;
    const el = estEl("div", "apr-dica"), tx = estEl("p", ""), ac = estEl("div", "apr-bts");
    el.id = "aprDica"; el.setAttribute("role", "note"); el.dataset.n = n;
    tx.append(estEl("b", "", t("apr_dica")), " ", estEl("span", "", t("apr_dica" + n)));
    ac.append(estBt(t("apr_entendi"), "btn-min btn-min-ok", () => aprEntendi(n), "btnAprEntendi"));
    if (faltam.length > 1) ac.append(estBt(t("apr_pular"), "btn-min", () => aprEntendi(APR_TODAS), "btnAprPular"));
    el.append(tx, ac);
    if (a.antes) a.pai.insertBefore(el, a.antes); else a.pai.append(el);
    aprDicaEl = el;
    if (!aprEx) aprMostradas.add(n);
    return n;
  }
  return null;
}
/* o que se aprendeu no exemplo vale também na tela de verdade */
function aprEntendi(ns) {
  const L = String(ns).split("");
  if (aprEx) aprEx.vistas = aprJunta(aprEx.vistas, L);
  aprGravar(aprJunta(aprLer(), L));
  const a = aprAlvo("3"), prox = aprDicas();
  try { if (prox) $("btnAprEntendi").focus(); else if (a) a.botao.focus(); } catch (e) {}
  try { reg("ESTEIRA", L.length > 1 ? "dicas puladas" : "dica entendida", aprEx ? "no exemplo" : ""); } catch (e) {}
}
/* de novo, a pedido: na proposta que está esperando; sem nenhuma que sirva, no exemplo */
function aprDicasDeNovo() {
  $("dlgEstAjuda").close();
  aprMostradas = new Set();
  const serve = (p) => !estDesenhos[p.tipo] && p.tipo !== "repetido", p = aprEx ? null : estAgora().find((x) => serve(x) && estAbertas.has(x.id)) || estAgora().find(serve);
  if (!p) return aprExemploAbrir();
  aprGravar("");
  estAba = "espera"; estFiltro = ""; estAutor = ""; estUm = false;
  estAbertas = new Set([p.id]); estGrAbertos.add(estGrupo(p));
  estPintar(); estRolarPara(p.id);
  return true;
}

/* ---------------- O "?" : O QUE A IA PODE FAZER AQUI ---------------- */
/* [{ icone, texto }], na ordem de APR_PODE; o comando ainda sem frase vem logo antes da pergunta, que fecha a lista */
function aprPode() {
  const L = [], ja = new Set(), ordem = Object.keys(APR_PODE), o = (n) => (ordem.indexOf(n) < 0 ? ordem.length - 1.5 : ordem.indexOf(n));
  Object.keys(EAC_COMANDOS).filter((n) => EAC_COMANDOS[n].altera).sort((a, b) => o(a) - o(b)).forEach((n) => {
    const c = EAC_COMANDOS[n], texto = APR_PODE[n] ? t("apr_p_" + APR_PODE[n]) : c.titulo;
    if (ja.has(texto)) return;
    ja.add(texto); L.push({ icone: estIcone(c.tipo) || "•", texto });
  });
  return L;
}
function aprAjudaPintar() {
  const li = (ic, tx) => { const e = estEl("li", ""), i = estEl("span", "esr-ic", ic); i.setAttribute("aria-hidden", "true"); e.append(i, estEl("span", "", tx)); return e; };
  $("aprPassos").innerHTML = ""; $("aprPodeL").innerHTML = ""; $("aprNaoL").innerHTML = "";
  $("aprPassos").append(piaPassosEl(0));
  aprPode().forEach((x) => $("aprPodeL").append(li(x.icone, x.texto)));
  APR_NAO_PODE.forEach((k) => $("aprNaoL").append(li("✕", t("apr_n_" + k))));
}
function aprAjudaAbrir() {
  if (!$("dlgEstAjuda")) return false;
  estMenu(false);
  aprAjudaPintar();
  abrirModal("dlgEstAjuda");
  try { reg("ESTEIRA", "ajuda aberta", ""); } catch (e) {}
  return true;
}
function aprIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnEstAjuda", aprAjudaAbrir);
  liga("btnAprX", () => $("dlgEstAjuda").close());
  liga("btnAprExemplo", () => { $("dlgEstAjuda").close(); return aprExemploAbrir(); });
  liga("btnAprDicas", aprDicasDeNovo);
  liga("btnAprAgentes", () => { $("dlgEstAjuda").close(); return agAbrir(); });
}
if (typeof module !== "undefined" && module.exports) module.exports = { aprPode, aprExemploAbrir, aprDicas, aprAjudaAbrir, aprIniciar };
