/* =====================================================================
 * (19.89.0) CARTÕES DE UMA LEI — a partir da biblioteca de leis, pela bancada
 *
 * O que já existia: "virar cartões" em CADA artigo (lei-ui.js, leiClozeAbrir), o "🃏 N" no artigo que tem cartão, o filtro
 * "sem cartão" do mapa e o ranking dos artigos que caem nas questões (leiRanking). O que faltava: um caminho que comece
 * na LEI inteira e diga por onde começar. Com o backup: o CTN tinha 69 artigos citados nas questões e 36 deles sem
 * cartão; a CF, 36 e 20; a Lei 4.320, 16 e 10 — e ninguém ia abrir artigo por artigo.
 *
 * A ESTRATÉGIA (a mesma para toda lei já guardada):
 *  1. QUAL LEI: a ligada a tópico do edital com prova mais perto e mais peso, e com mais artigos que caem sem cartão;
 *  2. QUAIS ARTIGOS, nesta ordem: os que as SUAS questões citam (os que você erra primeiro) e os marcados "caiu na prova";
 *     os que o PRÓPRIO EDITAL cita no tópico ou nos subtópicos ("Art. 150, I e § 1º, CF"); os dos capítulos cujo título
 *     bate com o assunto do tópico. Revogados e os que já têm cartão ficam fora. Nada indica? a ordem da lei;
 *  3. EM LOTES de até 8 artigos (ou ~6.000 caracteres) por pedido: o que a IA faz bem e o que se confere de uma vez;
 *  4. NA BANCADA DE SEMPRE: o pedido sai pelo tópico-alvo (banca-alvo.js), a resposta é colada na caixa, conferida na
 *     prévia e salva com "Salvar neste tópico"; depois, "próximo lote". As regras do pedido são as do "virar cartões"
 *     (lacuna no que a banca troca, texto literal, a etiqueta do artigo em cada cartão).
 * O edital entra na EXTRAÇÃO: o tópico decide para onde vão os cartões e quais artigos vêm marcados, e o pedido diz à IA
 * o assunto e os subtópicos (para escolher o que esconder), sem deixar a IA pular artigo por conta própria.
 * ===================================================================== */
const CL = { lote: 8, loteChars: 6000, preMax: 40 };
const CL_FRACAS = new Set(["direito", "direitos", "lei", "leis", "federal", "complementar", "codigo", "decreto", "nocoes", "geral",
  "gerais", "sobre", "artigo", "artigos", "disposicoes", "normas", "regras", "titulo", "capitulo", "secao", "conceito",
  "conceitos", "aspectos", "principais", "acordo", "termos", "relativas", "relativos", "segundo", "pelos", "pelas", "entre"]);
function clNorm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim(); }

/* os tópicos do edital ligados à lei (com o edital, os dias e o peso); a mesma chave em dois editais fica uma vez */
function clTopicosDaLei(l) {
  const chs = ((l && l.topicos) || []).map((c) => leisChaveComparavel(c));
  const porChave = {};
  ((typeof editais !== "undefined" && editais) || []).forEach((E) => {
    let r = null, sit = null;
    try { r = lerEdital(E.texto || ""); } catch (e) { return; }
    try { sit = typeof edSituacao === "function" ? edSituacao(E) : null; } catch (e) { sit = null; }
    (r.disciplinas || []).forEach((d) => (d.topicos || []).forEach((tp) => {
      const ch = leisChaveComparavel(matChave(d.nome, tp.nome));
      if (chs.indexOf(ch) < 0) return;
      const x = { disciplina: d.nome, topico: tp.nome, chave: matChaveViva(d.nome, tp.nome), edital: E.id, editalNome: E.nome || (r.cfg || {}).concurso || "",
        dias: sit && sit.dias != null ? sit.dias : null, encerrado: !!(sit && sit.grupo === "encerrado"), peso: Number(tp.peso) || 0,
        foco: [tp.nome, tp.motivo || ""].concat((tp.ramos || []).map((m) => (m.nome || "") + " " + (m.nota || ""))).join("\n"),
        ramos: (tp.ramos || []).map((m) => m.nome).filter(Boolean) };
      const ant = porChave[ch];
      const melhor = (a) => (a.encerrado ? 1e6 : 0) + (a.dias == null || a.dias < 0 ? 1e5 : a.dias);
      if (!ant || melhor(x) < melhor(ant)) porChave[ch] = x;
    }));
  });
  return Object.keys(porChave).map((k) => porChave[k])
    .sort((a, b) => (a.encerrado - b.encerrado) || ((a.dias == null ? 1e5 : a.dias) - (b.dias == null ? 1e5 : b.dias)) || (b.peso - a.peso));
}

/* os artigos que o texto do tópico cita (nome, motivo, subtópicos e as notas deles) e que são DESTA lei */
function clArtigosCitados(texto, l) {
  const out = new Set();
  let cits = [];
  try { cits = leiCitacoesNoTexto(texto) || []; } catch (e) { cits = []; }
  const lista = typeof leisLista === "function" ? leisLista() : [];
  cits.forEach((c) => {
    let res = null;
    try { res = c.leiId ? { lei: { id: c.leiId } } : leiResolverCitacao(c, lista, [l]); } catch (e) { res = null; }
    if (!res || !res.lei || res.lei.id !== l.id) return;
    const nums = c.artigos && c.artigos.length ? c.artigos.map((a) => a.num) : [c.num];
    nums.forEach((n) => { if (n != null && n !== "") out.add(typeof leiNumNormal === "function" ? leiNumNormal(n) : String(n)); });
  });
  return out;
}
/* as palavras do assunto que distinguem (as que estão no nome da lei não distinguem nada dentro dela) */
function clPalavrasDoTopico(tp, l) {
  if (!tp) return [];
  const daLei = new Set(clNorm(l && l.nome).split(" "));
  const ws = clNorm([tp.topico].concat(tp.ramos || []).join(" ")).split(" ")
    .filter((w) => w.length >= 5 && !CL_FRACAS.has(w) && !daLei.has(w) && !/^\d+$/.test(w));
  return Array.from(new Set(ws));
}

/* A CHAVE DE CADA ARTIGO: o número; "#2", "#3"… quando ele se repete no mesmo texto (a CF guardada com o ADCT recomeça
 * a numeração: dois "Art. 1º" não podem dividir a mesma caixinha nem o mesmo lugar no lote) */
function clComChave(arts) {
  const vistos = {};
  return arts.map((a) => { const n0 = String(a.num); vistos[n0] = (vistos[n0] || 0) + 1; return Object.assign({}, a, { chave: vistos[n0] > 1 ? n0 + "#" + vistos[n0] : n0 }); });
}
/* os artigos da lei com o que se sabe de cada um, para o tópico escolhido */
function clArtigos(l, tp) {
  const arts = clComChave(leiArtigosEfetivos(l));
  let mp = new Map();
  try { mp = leiCartoesPorArtigo(l); } catch (e) { mp = new Map(); }
  const rk = {};
  try { leiRanking(l.id).forEach((r) => { rk[r.num] = r; }); } catch (e) {}
  const citados = tp ? clArtigosCitados(tp.foco || "", l) : new Set();
  const palavras = clPalavrasDoTopico(tp, l);
  return arts.map((a, i) => {
    const r = rk[a.num] || {};
    const cam = clNorm([].concat(a.caminho || a.divisao || []).join(" "));
    const citado = citados.has(String(a.num)) || citados.has(typeof leiNumNormal === "function" ? leiNumNormal(a.num) : a.num);
    const tema = !!(palavras.length && cam && palavras.some((w) => cam.indexOf(w) >= 0));
    const questoes = r.questoes || 0, erros = r.erros || 0, prova = r.prova || 0;
    return { num: a.chave, numLei: a.num, rotulo: a.rotulo, ementa: a.ementa || "", divisao: a.divisao || "", texto: a.texto, ordem: i,
      rev: leiArtigoRevogado(a), nCart: (mp.get(a.num) || []).length, questoes, erros, prova, citado, tema,
      score: questoes * 3 + erros * 2 + prova * 4 + (citado ? 8 : 0) + (tema ? 3 : 0) };
  });
}
/* a marcação inicial: o que tem motivo, sem cartão, até 40; nada com motivo? os primeiros sem cartão, na ordem da lei */
function clPreSelecao(arts) {
  const cand = arts.filter((a) => !a.rev && !a.nCart);
  let sel = cand.filter((a) => a.score > 0).sort((a, b) => b.score - a.score || a.ordem - b.ordem);
  if (!sel.length) sel = cand;
  return new Set(sel.slice(0, CL.preMax).map((a) => a.num));
}
/* os lotes: os mais importantes primeiro; dentro do lote, na ordem da lei */
function clLotes(arts, sel) {
  const escolhidos = arts.filter((a) => sel.has(a.num)).sort((a, b) => b.score - a.score || a.ordem - b.ordem);
  const lotes = [];
  let cur = [], chars = 0;
  escolhidos.forEach((a) => {
    const tam = String(a.texto || "").length;
    if (cur.length && (cur.length >= CL.lote || chars + tam > CL.loteChars)) { lotes.push(cur); cur = []; chars = 0; }
    cur.push(a); chars += tam;
  });
  if (cur.length) lotes.push(cur);
  return lotes.map((lt) => lt.sort((a, b) => a.ordem - b.ordem).map((a) => a.num));
}

/* o pedido de um lote: as regras do "virar cartões", com o assunto do edital e a etiqueta de cada artigo */
function clPrompt(l, tp, nums) {
  const arts = clComChave(leiArtigosEfetivos(l));
  const blocos = nums.map((n) => arts.find((a) => a.chave === String(n))).filter(Boolean).map((a) => {
    const limpo = a.revogacao || a.revogado ? { texto: a.texto } : leiSemDispositivosRevogados(a.texto);
    return "### " + a.rotulo + " — etiqueta: " + leiEtiquetaDe(l, a) + "\n" + limpo.texto;
  });
  return t("cl_prompt", { lei: l.nome || "—", d: tp ? tp.disciplina : "—", tp: tp ? tp.topico : "—",
    ramos: tp && tp.ramos && tp.ramos.length ? tp.ramos.join("; ") : "—", n: blocos.length, artigos: blocos.join("\n\n") });
}

/* ---------------- o painel (dlgLeiCartoes) ---------------- */
let clEst = { passo: 1, leiId: "", topico: "", sel: null, arts: null, resumo: null, busca: "", filtro: "todas", buscaArt: "", ui: null };
function clResumoLei(l) {
  const arts = leiArtigosEfetivos(l);
  const vig = arts.filter((a) => !leiArtigoRevogado(a));
  const nums = new Set(vig.map((a) => a.num));
  let mp = new Map();
  try { mp = leiCartoesPorArtigo(l); } catch (e) { mp = new Map(); }
  let rk = [];
  try { rk = leiRanking(l.id); } catch (e) { rk = []; }
  /* números distintos: o mesmo número repetido no texto não conta dois cartões */
  const comCart = new Set(vig.filter((a) => mp.has(a.num)).map((a) => String(a.num))).size;
  const caem = rk.filter((r) => nums.has(r.num));
  const semCartCaem = caem.filter((r) => !mp.has(r.num)).length;
  const tops = clTopicosDaLei(l);
  const ativo = tops.find((x) => !x.encerrado && x.dias != null && x.dias >= 0) || null;
  const prioridade = semCartCaem * 3 + (ativo ? ativo.peso * 4 + Math.max(0, 120 - ativo.dias) / 6 : 0) + (tops.length ? 2 : 0) + (vig.length > comCart ? 1 : 0);
  return { id: l.id, nome: l.nome || "", vig: vig.length, comCart, caem: caem.length, semCartCaem, tops, ativo, prioridade };
}
function clAbrir(leiId) {
  clEst = { passo: leiId ? 2 : 1, leiId: leiId || "", topico: "", sel: null, arts: null, resumo: clEst.resumo,
    busca: clEst.busca || "", filtro: clEst.filtro || "todas", buscaArt: "", ui: null };
  abrirModal("dlgLeiCartoes");
  clCheiaTrocar(clCheiaPreferida(), false);
  clRender();
  if (!clEst.resumo) clCalcularResumos();
}

/* (19.89.1) TELA CHEIA E O ✖ NO CANTO — o mesmo par das bibliotecas de resumos e de julgados. A escolha fica lembrada;
 * fechar (✖, Esc ou fora) sai da tela cheia do navegador junto. */
const CL_CH_CHEIA = "eac_cl_cheia";
function clCheiaPreferida() { try { return localStorage.getItem(CL_CH_CHEIA) === "1"; } catch (e) { return false; } }
function clCheiaTrocar(sim, lembrar) {
  const dlg = $("dlgLeiCartoes");
  if (!dlg) return false;
  const quer = sim === undefined ? !dlg.classList.contains("cl-cheia") : !!sim;
  dlg.classList.toggle("cl-cheia", quer);
  const b = $("btnClCheia");
  if (b) { b.textContent = t(quer ? "dom_cheia_sair" : "dom_cheia"); if (b.setAttribute) b.setAttribute("aria-pressed", String(quer)); }
  if (quer) { if (lembrar && typeof telaCheiaPedir === "function") telaCheiaPedir("leicart", () => { if (dlg.classList.contains("cl-cheia")) clCheiaTrocar(false, false); }); }
  else if (typeof telaCheiaSair === "function") telaCheiaSair("leicart");
  if (lembrar) { try { localStorage.setItem(CL_CH_CHEIA, quer ? "1" : "0"); } catch (e) {} }
  return quer;
}
function clFechar() {
  const dlg = $("dlgLeiCartoes");
  if (dlg && dlg.open) dlg.close();
  if (typeof telaCheiaSair === "function") telaCheiaSair("leicart");
}
/* a conta de todas as leis leva ~2 s com 16 leis e 1.000 cartões: vai lei por lei, repintando, sem travar a tela */
function clCalcularResumos() {
  const leis = typeof leisLista === "function" ? leisLista() : [];
  const res = {};
  clEst.resumo = { pronto: false, porId: res };
  let i = 0;
  const um = () => {
    if (i >= leis.length) { clEst.resumo.pronto = true; if (clEst.passo === 1) clPintarListaLeis(); return; }
    try { res[leis[i].id] = clResumoLei(leis[i]); } catch (e) {}
    i++;
    if (clEst.passo === 1 && (i % 4 === 0)) clPintarListaLeis();
    setTimeout(um, 0);
  };
  um();
}
function clRender() {
  const cx = $("clCorpo");
  if (!cx) return;
  cx.innerHTML = "";
  if (clEst.passo === 2 && clEst.leiId) clPintarArtigos(cx); else clPintarLeis(cx);
}
function clEl(tag, cls, txt) { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }

function clPintarLeis(cx) {
  const el = clEl;
  const leis = typeof leisLista === "function" ? leisLista() : [];
  cx.append(el("div", "cl-passo-tit", t("cl_p1_tit")));
  const est = el("details", "ds-info");
  est.append(el("summary", "", "ⓘ " + t("cl_estrategia_tit")));
  const ol = el("ol", "cl-estrategia");
  [1, 2, 3, 4].forEach((k) => ol.append(el("li", "", t("cl_estrategia_" + k))));
  est.append(ol);
  cx.append(est);
  if (!leis.length) { cx.append(el("p", "nota", t("cl_sem_leis"))); return; }
  /* (19.89.1) O FILTRO: a busca (nome, número com ou sem ponto, tópico) e três recortes */
  const barra = el("div", "cl-busca-barra");
  const q = document.createElement("input");
  q.type = "search"; q.id = "clBusca"; q.className = "ds-sel cl-busca"; q.placeholder = t("cl_busca_ph"); q.value = clEst.busca || "";
  q.setAttribute("aria-label", t("cl_busca_ph"));
  q.oninput = () => { clEst.busca = q.value; clPintarListaLeis(); };
  barra.append(q);
  const chips = el("div", "cl-chips");
  chips.setAttribute("role", "group");
  barra.append(chips);
  cx.append(barra);
  const calc = el("p", "nota cl-calc");
  const lista = el("div", "cl-leis");
  lista.id = "clLeisLista";
  cx.append(calc, lista);
  clEst.ui = { chips, calc, lista };
  clPintarListaLeis();
}

/* o que a busca e o recorte deixam (a busca casa todas as palavras; "4320" acha "4.320") */
function clLeisFiltradas(leis, R) {
  const dig = (x) => clNorm(String(x || "").replace(/(\d)[.\s](?=\d)/g, "$1"));
  const q = dig(clEst.busca || "");
  return leis.filter((l) => {
    const r = R[l.id];
    if (clEst.filtro === "edital" && !(r && r.tops.length)) return false;
    if (clEst.filtro === "caem" && !(r && r.semCartCaem)) return false;
    if (!q) return true;
    const alvo = dig([l.nome, l.apelido, l.especie, l.numero, l.ano].concat(r ? r.tops.map((x) => x.disciplina + " " + x.topico) : []).join(" "));
    return q.split(" ").every((w) => alvo.indexOf(w) >= 0);
  });
}
function clPintarListaLeis() {
  const ui = clEst.ui;
  if (!ui || clEst.passo !== 1) return;
  const el = clEl;
  const leis = typeof leisLista === "function" ? leisLista() : [];
  const R = (clEst.resumo && clEst.resumo.porId) || {};
  const pronto = !!(clEst.resumo && clEst.resumo.pronto);
  ui.calc.textContent = pronto ? "" : t("cl_calculando", { n: Object.keys(R).length, t: leis.length });
  ui.calc.hidden = pronto;
  /* os recortes, com quantas leis cada um tem */
  ui.chips.innerHTML = "";
  const conta = (f) => leis.filter((l) => { const r = R[l.id]; return f === "todas" || (f === "edital" ? !!(r && r.tops.length) : !!(r && r.semCartCaem)); }).length;
  [["todas", "cl_f_todas"], ["edital", "cl_f_edital"], ["caem", "cl_f_caem"]].forEach(([f, k]) => {
    const b = el("button", "ds-pend cl-chip" + (clEst.filtro === f ? " ativo" : ""), t(k, { n: conta(f) }));
    b.type = "button"; b.id = "clF_" + f;
    b.setAttribute("aria-pressed", clEst.filtro === f ? "true" : "false");
    b.onclick = () => { clEst.filtro = f; clPintarListaLeis(); };
    ui.chips.append(b);
  });
  ui.lista.innerHTML = "";
  const ordem = leis.slice().sort((a, b) => ((R[b.id] || {}).prioridade || 0) - ((R[a.id] || {}).prioridade || 0) || String(a.nome).localeCompare(String(b.nome)));
  const topo = pronto ? ordem.find((l) => R[l.id] && R[l.id].prioridade > 0) : null;
  const vis = clLeisFiltradas(ordem, R);
  if (!vis.length) { ui.lista.append(el("p", "nota", t("cl_busca_nada"))); return; }
  vis.forEach((l) => {
    const r = R[l.id];
    const ehTopo = !!(topo && topo.id === l.id);
    const b = el("button", "cl-lei" + (ehTopo ? " cl-lei-top" : ""));
    b.type = "button"; b.id = "clLei_" + l.id;
    const tit = el("span", "cl-lei-nome", l.nome || "?");
    if (ehTopo) tit.append(el("span", "cl-lei-selo", t("cl_comece")));
    b.append(tit);
    if (r) {
      const info = [];
      info.push(t("cl_info_cart", { c: r.comCart, v: r.vig }));
      if (r.semCartCaem) info.push(t("cl_info_caem", { n: r.semCartCaem }));
      info.push(r.ativo ? t("cl_info_top", { tp: r.ativo.topico, e: typeof edNomeCurtoConcurso === "function" ? edNomeCurtoConcurso(r.ativo.editalNome) : r.ativo.editalNome, d: r.ativo.dias })
        : r.tops.length ? t("cl_info_top_enc", { tp: r.tops[0].topico }) : t("cl_info_sem_top"));
      b.append(el("span", "cl-lei-info", info.join(" · ")));
      const pct = r.vig ? Math.round((r.comCart / r.vig) * 100) : 0;
      const barra = el("span", "cl-lei-barra"); const f = el("span", "cl-lei-fill"); f.style.width = pct + "%"; barra.append(f);
      b.append(barra);
    } else b.append(el("span", "cl-lei-info", "…"));
    b.onclick = () => { clEst.passo = 2; clEst.leiId = l.id; clEst.topico = ""; clEst.sel = null; clEst.arts = null; clEst.buscaArt = ""; clEst.ui = null; clRender(); };
    ui.lista.append(b);
  });
}

/* todos os tópicos dos editais em andamento, para a lei que não está ligada a nenhum */
function clTodosTopicos() {
  const out = [];
  ((typeof editais !== "undefined" && editais) || []).forEach((E) => {
    let r = null, sit = null;
    try { r = lerEdital(E.texto || ""); sit = typeof edSituacao === "function" ? edSituacao(E) : null; } catch (e) { return; }
    if (sit && sit.grupo === "encerrado") return;
    (r.disciplinas || []).forEach((d) => (d.topicos || []).forEach((tp) => out.push({ disciplina: d.nome, topico: tp.nome,
      chave: matChaveViva(d.nome, tp.nome), edital: E.id, editalNome: E.nome || "", dias: sit && sit.dias != null ? sit.dias : null,
      encerrado: false, peso: Number(tp.peso) || 0, foco: [tp.nome, tp.motivo || ""].concat((tp.ramos || []).map((m) => (m.nome || "") + " " + (m.nota || ""))).join("\n"),
      ramos: (tp.ramos || []).map((m) => m.nome).filter(Boolean) })));
  });
  return out;
}

function clPintarArtigos(cx) {
  const el = clEl;
  const l = leiDe(clEst.leiId);
  if (!l) { clEst.passo = 1; clPintarLeis(cx); return; }
  const volta = el("button", "btn-min", "◀ " + t("cl_outras"));
  volta.type = "button"; volta.id = "btnClVoltar";
  volta.onclick = () => { clEst.passo = 1; clEst.ui = null; clRender(); };
  cx.append(volta, el("div", "cl-passo-tit", t("cl_p2_tit", { l: l.nome || "?" })));
  /* o tópico do edital que recebe os cartões */
  const ligados = clTopicosDaLei(l);
  const opcoes = ligados.length ? ligados : clTodosTopicos();
  if (!clEst.topico && opcoes.length) clEst.topico = opcoes[0].chave;
  const tp = opcoes.find((x) => x.chave === clEst.topico) || null;
  const lt = el("label", "cl-campo");
  lt.append(el("span", "", t(ligados.length ? "cl_topico" : "cl_topico_escolha")));
  const s = document.createElement("select"); s.className = "ds-sel"; s.id = "clTopico";
  opcoes.forEach((x) => { const o = document.createElement("option"); o.value = x.chave; o.textContent = x.disciplina + " › " + x.topico + (x.editalNome ? " — " + x.editalNome : ""); s.append(o); });
  s.value = clEst.topico;
  s.onchange = () => { clEst.topico = s.value; clEst.sel = null; clEst.arts = null; clRender(); };
  lt.append(s);
  cx.append(lt);
  if (!ligados.length) cx.append(el("p", "nota", t("cl_sem_ligacao")));
  if (!tp) { cx.append(el("p", "nota", t("cl_sem_topico"))); return; }
  if (tp.ramos.length) cx.append(el("p", "nota cl-foco", t("cl_foco", { tp: tp.topico, r: tp.ramos.slice(0, 6).join("; ") + (tp.ramos.length > 6 ? "…" : "") })));
  /* os artigos */
  if (!clEst.arts) { clEst.arts = clArtigos(l, tp); clEst.sel = clPreSelecao(clEst.arts); }
  const arts = clEst.arts, sel = clEst.sel;
  const vig = arts.filter((a) => !a.rev);
  const nRev = arts.length - vig.length;
  /* atalhos de marcação */
  const fx = el("div", "cl-filtros");
  const atalho = (id, rot, fn) => { const b = el("button", "btn-min", rot); b.type = "button"; b.id = id; b.onclick = () => { clEst.sel = new Set(fn().map((a) => a.num)); clRender(); }; fx.append(b); };
  atalho("btnClSug", t("cl_m_sug"), () => vig.filter((a) => clPreSelecao(arts).has(a.num)));
  atalho("btnClCaem", t("cl_m_caem"), () => vig.filter((a) => (a.questoes || a.prova) && !a.nCart));
  atalho("btnClFoco", t("cl_m_foco"), () => vig.filter((a) => (a.citado || a.tema) && !a.nCart));
  atalho("btnClSemCart", t("cl_m_semcart"), () => vig.filter((a) => !a.nCart));
  atalho("btnClNenhum", t("cl_m_nenhum"), () => []);
  cx.append(fx);
  const lotes = clLotes(arts, sel);
  const resumo = el("p", "cl-resumo", t("cl_resumo", { n: sel.size, l: lotes.length, v: vig.length, c: vig.filter((a) => a.nCart).length }) + (nRev ? " " + t("cl_rev_fora", { n: nRev }) : ""));
  resumo.id = "clResumo";
  cx.append(resumo);
  /* (19.89.1) a busca de artigos: número ou palavra do texto; esconder não desmarca */
  const qa = document.createElement("input");
  qa.type = "search"; qa.id = "clArtBusca"; qa.className = "ds-sel cl-busca"; qa.placeholder = t("cl_busca_art_ph"); qa.value = clEst.buscaArt || "";
  qa.setAttribute("aria-label", t("cl_busca_art_ph"));
  cx.append(qa);
  /* a lista, por divisão da lei */
  const lista = el("div", "cl-arts");
  const grupos = [];
  let div = null, grupo = null;
  vig.forEach((a) => {
    if (a.divisao !== div || !grupo) { div = a.divisao; grupo = { cab: div ? el("div", "cl-div", div) : null, itens: [] }; grupos.push(grupo); if (grupo.cab) lista.append(grupo.cab); }
    const lb = el("label", "cl-art" + (a.nCart ? " cl-art-tem" : ""));
    grupo.itens.push({ lb, alvo: clNorm(a.rotulo + " " + String(a.numLei || a.num) + " " + a.ementa + " " + String(a.texto || "").slice(0, 600)) });
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.id = "clArt_" + a.num; cb.checked = sel.has(a.num);
    cb.onchange = () => { if (cb.checked) sel.add(a.num); else sel.delete(a.num); const ls = clLotes(arts, sel); const r0 = $("clResumo"); if (r0) r0.textContent = t("cl_resumo", { n: sel.size, l: ls.length, v: vig.length, c: vig.filter((x) => x.nCart).length }); const b0 = $("btnClComecar"); if (b0) b0.disabled = !sel.size; };
    const tx = el("span", "cl-art-tx");
    tx.append(el("strong", "", a.rotulo), el("span", "cl-art-em", " " + a.ementa.slice(0, 110)));
    const sinais = [];
    if (a.questoes) sinais.push(t("cl_s_q", { n: a.questoes, e: a.erros }));
    if (a.prova) sinais.push(t("cl_s_prova"));
    if (a.citado) sinais.push(t("cl_s_citado"));
    else if (a.tema) sinais.push(t("cl_s_tema"));
    if (a.nCart) sinais.push(t("cl_s_tem", { n: a.nCart }));
    if (sinais.length) tx.append(el("span", "cl-art-sin", sinais.join(" · ")));
    lb.append(cb, tx);
    lista.append(lb);
  });
  cx.append(lista);
  const filtrarArts = () => {
    const q = clNorm(clEst.buscaArt || "");
    const ws = q ? q.split(" ") : [];
    grupos.forEach((g) => {
      let algum = false;
      g.itens.forEach((x) => { const v = !ws.length || ws.every((w) => x.alvo.indexOf(w) >= 0); x.lb.hidden = !v; if (v) algum = true; });
      if (g.cab) g.cab.hidden = !algum;
    });
  };
  qa.oninput = () => { clEst.buscaArt = qa.value; filtrarArts(); };
  filtrarArts();
  const ir = el("button", "btn btn-azul", "");
  ir.type = "button"; ir.id = "btnClComecar"; ir.disabled = !sel.size; cpVestir(ir, t("cp_c_lote", { k: 1 }));
  ir.onclick = () => clComecar(l, tp);
  const rod = el("div", "cl-rodape");
  rod.append(ir, el("span", "nota", t("cl_comecar_aj")));
  cx.append(rod);
}

/* começar: a bancada aponta para o tópico, com a lei e os lotes; o pedido do lote 1 já vai copiado */
function clComecar(l, tp) {
  const lotes = clLotes(clEst.arts || [], clEst.sel || new Set());
  if (!lotes.length || !tp) return false;
  /* (19.239.0) CARTÕES DE ANTES na bancada: o que fazer com eles vem ANTES de começar (banca-alvo.js, bancHerdados) */
  const h = typeof bancHerdados === "function" ? bancHerdados() : null;
  if (h) return clComecarComHerdados(l, tp, lotes, h);
  return clComecarJa(l, tp, lotes);
}
async function clComecarComHerdados(l, tp, lotes, h) {
  if (h.salvo) {
    clFechar();
    bancHerdadosTirar("cartões de antes (já salvos em " + h.onde + "), ao começar os lotes de " + (l.nome || ""));
    try { toastMsg(t("bh_lote_salvos", { n: h.n, o: h.onde }), 4500); } catch (e) {}
    return clComecarJa(l, tp, lotes);
  }
  /* a sugestão: com as etiquetas deste tópico ou DESTA lei ("9999-art…"), são daqui */
  let etqLei = "";
  try { const a0 = clComChave(leiArtigosEfetivos(l))[0]; etqLei = a0 ? String(leiEtiquetaDe(l, a0)).replace(/(art)[^\s]*$/i, "$1") : ""; } catch (e) { etqLei = ""; }
  const txt = String(($("editor") || {}).value || "");
  const daLei = !!etqLei && txt.split("\n").filter((x) => /::/.test(x) && x.indexOf(etqLei) >= 0).length * 2 > h.n;
  const daqui = daLei || bancHerdadosSaoDaqui(tp.disciplina, tp.topico);
  const onde = tp.disciplina + " › " + tp.topico;
  const salvar = { valor: "salvar", rot: t("bh_lote_salvar", { t: tp.topico }) };
  const outros = { valor: "classificar", rot: t("bh_lote_classificar") };
  (daqui ? salvar : outros).classe = "btn-verde";
  const ir = await uiEscolha(t("bh_lote_tit", { n: h.n, l: l.nome || "" }) + "\n\n" + t(daqui ? "bh_lote_sug_aqui" : "bh_lote_sug_outros", { t: onde }) + "\n\n" + t("bh_lote_esc"),
    (daqui ? [salvar, outros] : [outros, salvar]).concat([{ valor: "tirar", rot: t("bh_lote_tirar") }]));
  try { leiReg("cartoes", "cartões de uma lei: bancada com cartões de antes", (l.nome || "") + " · " + h.n + " cartões · escolha: " + (ir || "—") + (daqui ? " (pareciam deste tópico)" : "")); } catch (e) {}
  if (ir === "salvar") {
    clFechar();
    bancAlvoDefinir(tp.disciplina, tp.topico, { semHerdados: true });
    await bancAlvoSalvar();
    if (!(bancAlvo && bancAlvo.salvo && bancAlvo.salvo.impressao === h.impressao)) return false;
    bancHerdadosTirar("cartões de antes salvos em " + onde + ", ao começar os lotes");
    return clComecarJa(l, tp, lotes);
  }
  if (ir === "classificar") {
    clFechar();
    if (typeof cmAbrir === "function") cmAbrir();
    try { toastMsg(t("bh_lote_depois"), 6000); } catch (e) {}
    return false;
  }
  if (ir === "tirar") {
    bancHerdadosTirar("cartões de antes (não salvos), ao começar os lotes de " + (l.nome || ""));
    return clComecarJa(l, tp, lotes);
  }
  return false;
}
function clComecarJa(l, tp, lotes) {
  clFechar();
  /* (19.239.0) a bancada com o texto de exemplo começa vazia: o lote 1 não pode nascer com "3 cartões" que não são dele */
  try { const ed0 = $("editor"); if (ed0 && typeof bancVigiaEhExemplo === "function" && bancVigiaEhExemplo(ed0.value)) { ed0.value = ""; if (typeof autoSalvar === "function") autoSalvar(); if (typeof preview === "function") preview(); } } catch (e) {}
  bancAlvoDefinir(tp.disciplina, tp.topico, { semHerdados: true });
  bancAlvo.lei = { id: l.id, nome: l.nome || "", lotes, k: 0, tp: { disciplina: tp.disciplina, topico: tp.topico, ramos: tp.ramos } };
  try { localStorage.setItem(BANC_ALVO_CHAVE, JSON.stringify(bancAlvo)); } catch (e) {}
  try { leiReg("cartoes", "cartões de uma lei: lotes montados", (l.nome || "") + " · " + lotes.length + " lote(s) · " + lotes.reduce((a, x) => a + x.length, 0) + " artigo(s)"); } catch (e) {}
  bancAlvoPintar();
  bancAlvoPrompt();
  return true;
}
/* o pedido do lote atual (banca-alvo.js chama quando o alvo tem lei) */
function clPromptDoAlvo(a) {
  const l = leiDe(a.lei.id);
  if (!l) return t("cl_lei_sumiu");
  const tp = Object.assign({ disciplina: a.disciplina, topico: a.topico, ramos: [] }, a.lei.tp || {});
  return clPrompt(l, tp, a.lei.lotes[a.lei.k] || []);
}
/* =====================================================================
 * (19.239.0) O LOTE GUIADO — copiar → colar → salvar → próximo, num trilho só
 *
 * A bancada com uma lei em lotes era difícil de operar: dois passo-a-passos ao mesmo tempo (1-2-3 na caixa laranja e
 * ①②③④ na página), o "① De onde vêm os cartões?" entre a caixa e a caixa de colar (a origem já estava escolhida), o
 * passo 2 só como texto, dois "salvar" (caixa e rodapé), o "próximo lote" numa janela que aparecia depois de salvar ou
 * num botão pequeno, e nada dizendo quais lotes já foram salvos nem de que lote era o pedido copiado. Repetido 16 vezes
 * numa lei grande, isso vira erro: colar o PEDIDO no lugar da resposta, colar a resposta de outro lote, pular um lote
 * sem salvar. Agora, com uma lei na bancada:
 *  · UM TRILHO na caixa do tópico: ① copiar o pedido do lote → ② colar a resposta da IA → ③ conferir e salvar → ▶ o
 *    próximo lote. Cada passo diz se foi feito (e quando, e de qual lote); o da vez tem a marca "você está aqui" e é o
 *    ÚNICO botão principal. O mesmo botão aparece no rodapé fixo: a próxima ação está sempre no mesmo lugar;
 *  · OS LOTES COMO FICHAS (1…16): ✓ o salvo, destacado o atual; tocar numa leva a ela;
 *  · PROTEÇÕES: o pedido colado na caixa da resposta é recusado; a resposta de outro lote (pelas etiquetas dos artigos,
 *    que o pedido manda pôr em cada cartão) pede confirmação ao colar e ao salvar; trocar de lote com cartões não
 *    salvos pede confirmação; "colar" com cartões não salvos na bancada pergunta se substitui ou junta;
 *  · o "① De onde vêm os cartões?" some enquanto há lei na bancada (a origem é o lote), e a caixa de colar e a prévia
 *    dizem de que lote são.
 * O pedido continua o mesmo (a lei, o tópico, o texto inteiro de cada artigo e as regras): o passo ① diz isso, para
 * ninguém achar que precisa explicar a lei à IA.
 * ===================================================================== */
function clRotulosDoLote(l, nums) {
  const arts = clComChave(leiArtigosEfetivos(l || {}));
  return (nums || []).map((n) => { const a = arts.find((x) => x.chave === String(n)); return a ? a.rotulo : "Art. " + n; });
}
/* a etiqueta de cada artigo de cada lote: { etiqueta: índice do lote } (a mesma que o pedido manda pôr no cartão) */
function clEtiquetasDosLotes(L) {
  const l = leiDe(L.id);
  const mapa = {}, rot = {};
  if (!l) return { mapa, rot };
  const arts = clComChave(leiArtigosEfetivos(l));
  (L.lotes || []).forEach((lote, k) => lote.forEach((n) => {
    const a = arts.find((x) => x.chave === String(n));
    if (!a) return;
    let e = "";
    try { e = leiEtiquetaDe(l, a); } catch (x) { e = ""; }
    if (e) { mapa[e] = k; rot[e] = a.rotulo; }
  }));
  return { mapa, rot };
}
/* O QUE FOI COLADO (ou está na bancada), diante do lote atual:
 *   ehPedido   é o PEDIDO (o texto que vai para a IA), não a resposta;
 *   n          quantos cartões (linhas com "::");
 *   doLote     os artigos DESTE lote que têm cartão; faltam: os que não têm;
 *   outros     { índice do lote: [rótulos] } dos cartões de OUTRO lote; maisDe: o lote que mais aparece
 *   semEtq     quantos cartões sem a etiqueta de nenhum artigo dos lotes (não dá para dizer de onde são) */
function clConferirResposta(txt, L) {
  const s = String(txt || "");
  const r = { ehPedido: false, n: 0, doLote: [], faltam: [], outros: {}, maisDe: -1, semEtq: 0 };
  const marcaPedido = String(t("cl_prompt")).split("\n")[0].slice(0, 40);
  r.ehPedido = (marcaPedido && s.indexOf(marcaPedido) >= 0) || (/^###\s.+ — etiqueta:/m.test(s) && /\{\{c1::termo\}\}/.test(s));
  const linhas = s.split("\n").filter((x) => /::/.test(x) && !/^\s*#/.test(x));
  r.n = linhas.length;
  /* (19.239.3) o cartão sem a linha "+ Saiba mais" logo abaixo (a regra 11 do pedido): a IA às vezes a esquece */
  const todas = s.split("\n");
  r.semMais = 0;
  todas.forEach((x, i) => {
    if (!/::/.test(x) || /^\s*[#+]/.test(x)) return;
    let k = i + 1;
    while (k < todas.length && !todas[k].trim()) k++;
    if (!(k < todas.length && /^\s*\+\s*\S/.test(todas[k]))) r.semMais++;
  });
  /* (19.240.0) as regras 12–14 do pedido: frente curta, lacuna curta, no máximo 2 lacunas em frente longa */
  r.frenteLonga = 0; r.lacunaLonga = 0; r.lacunasDemais = 0;
  linhas.forEach((x) => {
    /* o "::" de dentro das lacunas ({{c1::…::dica}}) não separa campo */
    const protegido = String(x).replace(/\{\{[^}]*\}\}/g, (m) => m.replace(/::/g, "\u0001"));
    const frente = String(protegido.split("::")[0] || "").replace(/\u0001/g, "::");
    const nua = frente.replace(/\{\{c\d+::([^}]*?)(?:::[^}]*)?\}\}/g, "$1").trim();
    const lacs = (frente.match(/\{\{c\d+::[^}]*\}\}/g) || []).map((y) => y.slice(2, -2).replace(/^c\d+::/, "").split("::")[0]);
    if (nua.length > 350) r.frenteLonga++;
    if (nua.length > 200 && lacs.length > 2) r.lacunasDemais++;
    /* o número também por extenso ("1,3% (um inteiro e três décimos por cento)") não conta o extenso */
    r.lacunaLonga += lacs.filter((y) => y.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean).length > 5).length;
  });
  if (!L || r.ehPedido) return r;
  const { mapa, rot } = clEtiquetasDosLotes(L);
  const etqs = Object.keys(mapa).sort((a, b) => b.length - a.length);
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const res = etqs.map((e) => ({ e, re: new RegExp("(^|[\\s:;,])" + esc(e) + "(?=$|[\\s:;,])") }));
  const vistos = {};
  linhas.forEach((ln) => {
    const achou = res.filter((x) => x.re.test(ln));
    if (!achou.length) { r.semEtq++; return; }
    achou.forEach((x) => { vistos[x.e] = true; });
  });
  const k = L.k;
  const doLote = Object.keys(vistos).filter((e) => mapa[e] === k);
  r.doLote = doLote.map((e) => rot[e]);
  Object.keys(vistos).filter((e) => mapa[e] !== k).forEach((e) => { (r.outros[mapa[e]] = r.outros[mapa[e]] || []).push(rot[e]); });
  const meus = Object.keys(mapa).filter((e) => mapa[e] === k);
  r.faltam = r.n ? meus.filter((e) => !vistos[e]).map((e) => rot[e]) : [];
  let mx = 0;
  Object.keys(r.outros).forEach((j) => { if (r.outros[j].length > mx) { mx = r.outros[j].length; r.maisDe = Number(j); } });
  return r;
}
/* a resposta é de OUTRO lote: nenhum cartão deste, algum de outro */
function clEhDeOutroLote(c) { return !!c && !c.ehPedido && c.n > 0 && !c.doLote.length && c.maisDe >= 0; }

/* onde o lote está: o passo da vez e o que já foi feito */
function clGuiaEstado() {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return null;
  const ed = $("editor");
  const txt = ed ? String(ed.value || "") : "";
  /* o texto de EXEMPLO da bancada vazia ("# Exemplo… Paris") não são cartões do lote */
  const exemplo = typeof bancVigiaEhExemplo === "function" && bancVigiaEhExemplo(txt);
  const nB = exemplo ? 0 : (typeof bancAlvoContarBancada === "function" ? bancAlvoContarBancada() : 0);
  const salvo = bancAlvo.salvo || null;
  const igual = !!(salvo && salvo.lote === L.k && txt.trim() && salvo.impressao === bancAlvoImpressao(txt));
  const feito = (L.feitos || {})[L.k] || null;
  const copiado = !!(L.copiado && L.copiado.k === L.k);
  let passo;
  if (feito && (!nB || igual)) passo = "fim";
  else if (nB > 0) passo = 3;
  else if (copiado) passo = 2;
  else passo = 1;
  return { L, k: L.k, n: L.lotes.length, nB, igual, feito, copiado, passo, conf: nB ? clConferirResposta(txt, L) : null,
    salvos: Object.keys(L.feitos || {}).length };
}
/* a ação principal da vez (a mesma no trilho e no rodapé) */
function clGuiaAcao(st) {
  if (!st) return null;
  if (st.passo === 1) return { rot: t("clg_p1_bt", { k: st.k + 1 }), cp: t("cp_c_lote", { k: st.k + 1 }), fn: clGuiaCopiar, cor: "btn-azul" };
  if (st.passo === 2) return { rot: t("clg_p2_bt"), fn: clGuiaColar, cor: "btn-azul" };
  if (st.passo === 3) return { rot: t("clg_p3_bt", { n: st.nB, k: st.k + 1 }), fn: () => bancAlvoSalvar(), cor: "btn-verde" };
  /* (19.240.0) o próximo é o primeiro lote AINDA NÃO SALVO (depois deste; senão, desde o começo) — não o vizinho já feito */
  const prox = clProximoPendente(st.L);
  if (prox >= 0) return { rot: t("clg_fim_prox", { k: prox + 1 }), fn: () => clIrLoteComCuidado(prox), cor: "btn-azul" };
  return { rot: t("cm_estudar_agora"), fn: () => { if (bancAlvo) estcEstudarTopico(bancAlvo.disciplina, bancAlvo.topico); }, cor: "btn-verde" };
}
function clHora(ms) { return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }

/* a faixa da lei dentro do tópico-alvo: o trilho do lote */
function clPintarNoAlvo() {
  const box = $("bancAlvoLei");
  if (!box) return;
  box.innerHTML = "";
  const L = bancAlvo && bancAlvo.lei;
  box.hidden = !L;
  clGuiaBancada(!!L);
  if (!L) return;
  /* as leis ainda chegando do IndexedDB (ao abrir o app): sem a lei, o trilho não sabe de que lote são os cartões da
   * bancada — pinta agora e tenta de novo daqui a pouco (algumas vezes, no máximo) */
  if (!leiDe(L.id)) {
    clPintarNoAlvo.tentativas = (clPintarNoAlvo.tentativas || 0) + 1;
    if (clPintarNoAlvo.tentativas <= 20 && typeof setTimeout === "function") setTimeout(() => { try { if (bancAlvo && bancAlvo.lei) bancAlvoPintar(); } catch (e) {} }, 300);
  } else clPintarNoAlvo.tentativas = 0;
  const l = leiDe(L.id) || {};
  const st = clGuiaEstado();
  const rot = clRotulosDoLote(l, L.lotes[L.k]);
  const el = clEl;
  const guia = el("div", "cl-guia");
  guia.id = "clGuia";
  /* o cabeçalho: a lei, o lote, o progresso */
  const cab = el("div", "cl-guia-cab");
  cab.append(el("div", "cl-guia-lei", t("cl_alvo", { l: L.nome, k: L.k + 1, n: L.lotes.length })),
    el("div", "cl-guia-prog", t("clg_prog", { s: st.salvos, n: st.n })));
  guia.append(cab);
  /* as fichas dos lotes */
  const fichas = el("div", "cl-guia-lotes");
  fichas.setAttribute("role", "group");
  fichas.setAttribute("aria-label", t("clg_lotes_rot"));
  L.lotes.forEach((lote, j) => {
    const fe = (L.feitos || {})[j];
    const b = el("button", "cl-guia-ficha" + (fe ? " feito" : "") + (j === L.k ? " atual" : ""), (fe ? "✓ " : "") + (j + 1));
    b.type = "button"; b.id = "btnClFicha_" + j;
    b.title = t(fe ? "clg_ficha_feito" : "clg_ficha", { k: j + 1, a: clRotulosDoLote(l, lote).join(", "), h: fe ? clHora(fe.em) : "" });
    if (j === L.k) b.setAttribute("aria-current", "step");
    b.onclick = () => { if (j !== L.k) clIrLoteComCuidado(j); };
    fichas.append(b);
  });
  guia.append(fichas, el("div", "cl-guia-arts", t("clg_arts", { k: L.k + 1, a: rot.join(", ") })));
  /* o que aconteceu com os cartões do lote de antes (a troca esvaziou a bancada) */
  const lp = L.limpou;
  if (lp && lp.para === L.k && !st.nB) {
    const av = el("div", "cl-guia-limpou" + (lp.salvos ? "" : " cl-guia-limpou-nao"));
    av.id = "clGuiaLimpou";
    av.setAttribute("role", lp.salvos ? "status" : "alert");
    av.append(el("div", "", lp.salvos
      ? t("clg_limpou_ok", { n: lp.n, k: lp.de + 1, t: lp.onde, j: L.k + 1 })
      : t("clg_limpou_nao", { n: lp.n, k: lp.de + 1 })));
    if (!lp.salvos && lp.txt) {
      const b = el("button", "btn-min btn-min-ok", t("clg_limpou_voltar", { k: lp.de + 1, n: lp.n }));
      b.type = "button"; b.id = "btnClVoltarLote";
      b.onclick = clVoltarComCartoes;
      av.append(b);
    }
    guia.append(av);
  }
  /* os três passos */
  const acao = clGuiaAcao(st);
  const ol = el("ol", "cl-guia-passos");
  const passo = (num, tit, aj, bt, ok, aviso) => {
    const fase = st.passo === "fim" ? "feito" : num < st.passo ? "feito" : num === st.passo ? "atual" : "espera";
    const li = el("li", "cl-guia-passo " + fase);
    li.id = "clPasso" + num;
    if (fase === "atual") li.setAttribute("aria-current", "step");
    li.append(el("span", "cl-guia-n", fase === "feito" ? "✓" : String(num)));
    const corpo = el("div", "cl-guia-corpo");
    const tt = el("div", "cl-guia-tit", tit);
    if (fase === "atual") tt.append(el("span", "cl-guia-aqui", t("clg_aqui")));
    corpo.append(tt);
    if (fase === "atual" && aj) corpo.append(el("div", "cl-guia-ajuda", aj));
    const linha = el("div", "cl-guia-acao");
    if (bt) {
      const b = el("button", fase === "atual" ? "btn " + bt.cor : "btn-min", bt.rot);
      b.type = "button"; b.id = bt.id;
      if (bt.cp) cpVestir(b, bt.cp);
      b.onclick = bt.fn;
      linha.append(b);
    }
    if (ok) linha.append(el("span", "cl-guia-ok", ok));
    corpo.append(linha);
    if (aviso) corpo.append(el("div", "cl-guia-aviso", aviso));
    li.append(corpo);
    ol.append(li);
  };
  const cop = L.copiado;
  passo(1, t("clg_p1_tit", { k: L.k + 1 }), t("clg_p1_aj", { n: rot.length }),
    { id: "btnClCopiar", rot: t("clg_p1_bt", { k: L.k + 1 }), cp: t("cp_c_lote", { k: L.k + 1 }), fn: clGuiaCopiar, cor: "btn-azul" },
    st.copiado ? t("clg_p1_ok", { k: L.k + 1, h: clHora(cop.em) }) : "",
    cop && cop.k !== L.k && !st.nB ? t("clg_p1_outro", { j: cop.k + 1, k: L.k + 1 }) : "");
  let ok2 = "", av2 = "";
  if (st.nB) {
    const c = st.conf;
    ok2 = t("clg_p2_ok", { n: st.nB }) + (c && c.doLote.length ? " · " + t("clg_p2_arts", { a: c.doLote.join(", ") }) : "");
    const avs = [];
    if (c && clEhDeOutroLote(c)) avs.push(t("clg_p2_outro", { j: c.maisDe + 1, a: c.outros[c.maisDe].join(", "), k: L.k + 1 }));
    else if (c && Object.keys(c.outros).length) avs.push(t("clg_p2_misto", { a: [].concat(...Object.keys(c.outros).map((j) => c.outros[j])).join(", ") }));
    if (c && c.faltam.length && c.doLote.length) avs.push(t("clg_p2_faltam", { a: c.faltam.join(", ") }));
    if (c && c.semMais) avs.push(t("clg_p2_sem_mais", { n: c.semMais, t: c.n }));
    if (c && (c.frenteLonga || c.lacunaLonga || c.lacunasDemais)) {
      const p = [];
      if (c.frenteLonga) p.push(t("clg_p2_frente_longa", { n: c.frenteLonga }));
      if (c.lacunaLonga) p.push(t("clg_p2_lacuna_longa", { n: c.lacunaLonga }));
      if (c.lacunasDemais) p.push(t("clg_p2_lacunas_demais", { n: c.lacunasDemais }));
      avs.push(t("clg_p2_tamanho", { x: p.join("; ") }));
    }
    av2 = avs.join(" ");
  }
  passo(2, t("clg_p2_tit"), t("clg_p2_aj"), { id: "btnClColar", rot: t("clg_p2_bt"), fn: clGuiaColar, cor: "btn-azul" }, ok2, av2);
  const fe = st.feito;
  passo(3, t("clg_p3_tit", { k: L.k + 1 }), t("clg_p3_aj", { t: bancAlvo.disciplina + " › " + bancAlvo.topico }),
    { id: "btnClSalvar", rot: st.nB ? t("clg_p3_bt", { n: st.nB, k: L.k + 1 }) : t("clg_p3_bt0", { k: L.k + 1 }), fn: () => bancAlvoSalvar(), cor: "btn-verde" },
    fe ? t("clg_p3_ok", { k: L.k + 1, h: clHora(fe.em), n: fe.novos }) : "");
  const b3 = ol.querySelector ? ol.querySelector("#btnClSalvar") : null;
  if (b3 && !st.nB) b3.disabled = true;
  guia.append(ol);
  /* o lote salvo: o próximo passo, grande, no mesmo lugar */
  if (st.passo === "fim") {
    const fim = el("div", "cl-guia-prox");
    fim.id = "clGuiaProx";
    fim.setAttribute("role", "status");
    const prox = clProximoPendente(L);
    if (prox >= 0) {
      fim.append(el("div", "cl-guia-prox-txt", t("clg_fim_ok", { k: L.k + 1, n: fe.novos, t: bancAlvo.topico })));
      const b = el("button", "btn " + acao.cor + " btn-g", acao.rot);
      b.type = "button"; b.id = "btnClProximo";
      b.onclick = acao.fn;
      fim.append(b);
    } else {
      /* (19.240.0) O FIM DA LEI DIZ O QUE ACONTECEU E O QUE FAZER. Antes era "✓ Todos os 16 lotes… estão salvos" e
       * "estudar agora": ninguém sabia se precisava exportar, se tinha de "sair deste tópico" ou se ia perder o que
       * criou. Agora: onde estão os cartões (e quantos), que não precisa exportar nem salvar de novo, e as três saídas. */
      const criados = Object.keys(L.feitos || {}).reduce((s, j) => s + ((L.feitos[j] || {}).novos || 0), 0);
      let total = 0;
      try { total = matContarCartoes(bancAlvo.chave); } catch (e) { total = 0; }
      fim.append(el("div", "cl-guia-prox-tit", t("clg_fim_tudo_tit", { n: st.n })),
        el("div", "cl-guia-prox-txt", t("clg_fim_tudo_txt", { c: criados, t: bancAlvo.disciplina + " › " + bancAlvo.topico, total })),
        el("div", "cl-guia-prox-txt", t("clg_fim_o_que")));
      const bts = el("div", "cl-guia-acao");
      const mk = (rot, cls, id, fn, tip) => { const b = el("button", cls, rot); b.type = "button"; b.id = id; if (tip) b.title = tip; b.onclick = fn; return b; };
      bts.append(mk(t("clg_fim_estudar"), "btn btn-verde btn-g", "btnClFimEstudar", () => { if (bancAlvo) estcEstudarTopico(bancAlvo.disciplina, bancAlvo.topico); }, t("clg_fim_estudar_tip")),
        mk(t("clg_fim_bib"), "btn-min", "btnClFimBib", () => { if (typeof bancAlvoVoltar === "function" && typeof gerAbrirNoTopico === "function" && bancAlvo) gerAbrirNoTopico(bancAlvo.disciplina, bancAlvo.topico); }, t("clg_fim_bib_tip")),
        mk(t("clg_fim_encerrar"), "btn-min", "btnClFimEncerrar", () => clEncerrarLei(), t("clg_fim_encerrar_tip")));
      fim.append(bts, el("div", "cl-guia-ajuda", t("clg_fim_anki")));
    }
    guia.append(fim);
  }
  box.append(guia);
}
/* "Sair deste tópico" NO MEIO DOS LOTES: o progresso da lei (quais lotes foram salvos) não volta — pergunta antes */
async function clSairComCuidado() {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return true;
  const st = clGuiaEstado();
  const salvos = Object.keys(L.feitos || {}).length;
  const resto = L.lotes.length - salvos;
  if (resto <= 0 && !(st && st.nB && !st.igual)) return true;
  return uiConfirm(t("clg_sair_conf", { s: salvos, n: L.lotes.length, r: resto, l: L.nome || "" })
    + (st && st.nB && !st.igual ? "\n\n" + t("clg_sair_conf_bancada", { n: st.nB }) : ""));
}
/* o primeiro lote ainda não salvo depois do atual (ou, sem nenhum depois, desde o começo); -1 = todos salvos */
function clProximoPendente(L) {
  if (!L || !L.lotes) return -1;
  const feito = (j) => !!(L.feitos && L.feitos[j]);
  for (let j = L.k + 1; j < L.lotes.length; j++) if (!feito(j)) return j;
  for (let j = 0; j < L.lotes.length; j++) if (j !== L.k && !feito(j)) return j;
  return feito(L.k) ? -1 : L.k;
}
/* ENCERRAR A CRIAÇÃO: todos os lotes salvos — a bancada esvazia (o que está nela já está no tópico; fica nas Versões)
 * e sai dos lotes. Cartões não salvos na bancada: pergunta antes. */
async function clEncerrarLei() {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return false;
  const st = clGuiaEstado();
  if (st && st.nB && !st.igual && !(await uiConfirm(t("clg_fim_encerrar_conf", { n: st.nB })))) return false;
  const onde = bancAlvo.disciplina + " › " + bancAlvo.topico;
  const criados = Object.keys(L.feitos || {}).reduce((s, j) => s + ((L.feitos[j] || {}).novos || 0), 0);
  const ed = $("editor");
  if (ed && ed.value.trim()) {
    try { if (typeof guardarVersao === "function") guardarVersao("ao encerrar os lotes de " + (L.nome || "")); } catch (e) {}
    const antes = ed.value;
    ed.value = "";
    try { textoAnterior = ""; } catch (e) {}
    try { localStorage.removeItem("eac_texto"); } catch (e) {}
    try { if (typeof bancVigiaLimpou === "function") bancVigiaLimpou("criação dos lotes de " + (L.nome || "") + " encerrada", antes); } catch (e) {}
    try { if (typeof preview === "function") preview(); } catch (e) {}
  }
  try { leiReg("cartoes", "cartões de uma lei: criação encerrada", (L.nome || "") + " · " + criados + " cartões em " + onde); } catch (e) {}
  bancAlvoSair();
  try { toastMsg(t("clg_t_encerrado", { c: criados, t: onde }), 5000); } catch (e) {}
  return true;
}
/* a bancada com uma lei: o "de onde vêm" some, a caixa de colar e a prévia dizem o lote, o rodapé mostra a próxima ação */
function clGuiaBancada(lei) {
  const L = lei && bancAlvo && bancAlvo.lei;
  const p1 = $("bancPasso1");
  if (p1) p1.hidden = !!L;
  /* (19.240.0) com tudo salvo, "encerrar a criação" (no trilho) faz o papel do "Sair deste tópico" */
  const sair = $("btnBancAlvoSair");
  if (sair) sair.hidden = !!(L && clProximoPendente(L) < 0 && (L.feitos || {})[L.k]);
  const k = L ? L.k + 1 : 0;
  const troca = (padrao, lote, txt) => { const a = $(padrao), b = $(lote); if (a) a.hidden = !!L; if (b) { b.hidden = !L; b.textContent = L ? txt : ""; } };
  troca("editorLabel", "editorLabelLote", t("clg_editor_label", { k }));
  troca("previewLabel", "previewLabelLote", t("clg_prev_label", { k }));
  ["bancAlvoPassos", "bancAlvoFeito"].forEach((id) => { const e = $(id); if (e && L) e.hidden = true; });
  if ($("bancAlvoPassos") && !L) $("bancAlvoPassos").hidden = false;
  const pv = $("bancAlvoPromptVer");
  const sm = pv && pv.querySelector ? pv.querySelector("summary") : null;
  if (sm) sm.textContent = L ? t("clg_prompt_ver", { k }) : t("banc_alvo_prompt_ver");
}
/* o rodapé com uma lei: a mesma ação principal do trilho (banca-alvo.js chama) */
function clGuiaRodape() {
  const st = clGuiaEstado();
  const b = $("btnSalvarMaterial");
  if (!st || !b) return false;
  const a = clGuiaAcao(st);
  /* (19.312.0) o passo de copiar usa o botão único; os outros passos voltam ao rótulo da vez */
  b.className = "btn " + a.cor;
  if (a.cp) cpVestir(b, a.cp);
  else { b.textContent = a.rot; b.removeAttribute("aria-label"); b.removeAttribute("data-cp-comp"); }
  b.title = "";
  b.disabled = false;
  b.onclick = a.fn;
  const n = $("rodPassoN"), tt = $("rodPassoTit");
  if (n) n.textContent = "▶";
  if (tt) tt.textContent = t("clg_rod_tit");
  const v = $("btnSalvarMaterialVarios");
  if (v) v.hidden = true;
  return true;
}
function clGuiaRodapeDesfazer() {
  const b = $("btnSalvarMaterial");
  if (b) b.className = "btn btn-verde";
  const n = $("rodPassoN"), tt = $("rodPassoTit");
  if (n) n.textContent = "4";
  if (tt) tt.textContent = t("banc_p4_tit");
}

/* ① copiar o pedido do lote */
function clGuiaCopiar() {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return false;
  bancAlvoPrompt();
  return true;
}
/* ② colar a resposta da IA: lê a área de transferência, confere e põe na bancada */
async function clGuiaColar() {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return false;
  let txt = "";
  try { txt = await navigator.clipboard.readText(); }
  catch (e) { await uiAlert(t("clg_e_nega")); try { $("editor").focus(); } catch (x) {} return false; }
  return clGuiaReceber(txt);
}
/* o texto que chegou (do botão ou de um teste): confere e põe na bancada; devolve true se entrou */
async function clGuiaReceber(txt) {
  const L = bancAlvo && bancAlvo.lei;
  if (!L) return false;
  if (!String(txt || "").trim()) { await uiAlert(t("clg_e_vazio")); return false; }
  const c = clConferirResposta(txt, L);
  if (c.ehPedido) {
    try { matReg("cartoes", "lote da lei: o pedido foi colado no lugar da resposta (recusado)", L.nome + " · lote " + (L.k + 1)); } catch (e) {}
    await uiAlert(t("clg_e_pedido"));
    return false;
  }
  if (!c.n && !(await uiConfirm(t("clg_e_sem")))) return false;
  if (clEhDeOutroLote(c) && !(await uiConfirm(t("clg_e_outro", { j: c.maisDe + 1, a: c.outros[c.maisDe].join(", "), k: L.k + 1, b: clRotulosDoLote(leiDe(L.id), L.lotes[L.k]).join(", ") })))) return false;
  const ed = $("editor");
  if (!ed) return false;
  const st = clGuiaEstado();
  let novo = String(txt).replace(/^\s+/, "");
  if (st && st.nB && !st.igual) {
    const ir = await uiEscolha(t("clg_e_bancada", { n: st.nB }), [
      { valor: "trocar", rot: t("clg_e_trocar_bt"), classe: "btn-verde" }, { valor: "juntar", rot: t("clg_e_juntar_bt") }, { valor: "nao", rot: t("cancel_btn") }]);
    if (ir === "juntar") novo = ed.value.replace(/\s+$/, "") + "\n\n" + novo;
    else if (ir !== "trocar") return false;
  }
  try { if (typeof marcarDesfazer === "function") marcarDesfazer("undo_paste", ed.value); } catch (e) {}
  if (ed.value.trim()) { try { if (typeof guardarVersao === "function") guardarVersao("antes de colar a resposta do lote " + (L.k + 1)); } catch (e) {} }
  ed.value = novo;
  try { if (typeof autoSalvar === "function") autoSalvar(); } catch (e) {}
  try { if (typeof preview === "function") preview(); } catch (e) {}
  try { if (typeof genPendente !== "undefined" && genPendente) { genPendente = false; if (typeof pintarAvisoGeracaoPendente === "function") pintarAvisoGeracaoPendente(); } } catch (e) {}
  try { matReg("cartoes", "lote da lei: resposta colada", L.nome + " · lote " + (L.k + 1) + " · " + c.n + " cartões · " + c.doLote.length + " artigo(s) do lote" + (c.faltam.length ? " · faltam " + c.faltam.join(", ") : "")); } catch (e) {}
  try { toastMsg(t("clg_t_colado", { k: L.k + 1, n: c.n }), 2600); } catch (e) {}
  bancAlvoPintar();
  return true;
}
/* COLAR À MÃO na caixa (Ctrl+V): o pedido é recusado; a resposta de outro lote pede confirmação */
function clGuardaColagem(ev) {
  const L = bancAlvo && bancAlvo.lei;
  if (!L || !ev) return;
  let txt = "";
  try { txt = (ev.clipboardData || (typeof window !== "undefined" && window.clipboardData)).getData("text"); } catch (e) { txt = ""; }
  if (!txt) return;
  const c = clConferirResposta(txt, L);
  const ed = ev.target || $("editor");
  if (c.ehPedido) {
    ev.preventDefault(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    try { matReg("cartoes", "lote da lei: o pedido foi colado no lugar da resposta (recusado)", L.nome + " · lote " + (L.k + 1)); } catch (e) {}
    uiAlert(t("clg_e_pedido"));
    return;
  }
  if (clEhDeOutroLote(c)) {
    ev.preventDefault(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    const ini = ed.selectionStart, fim = ed.selectionEnd;
    uiConfirm(t("clg_e_outro", { j: c.maisDe + 1, a: c.outros[c.maisDe].join(", "), k: L.k + 1, b: clRotulosDoLote(leiDe(L.id), L.lotes[L.k]).join(", ") })).then((sim) => {
      if (!sim) return;
      const v = String(ed.value || "");
      try { if (typeof marcarDesfazer === "function") marcarDesfazer("undo_paste", v); } catch (e) {}
      ed.value = v.slice(0, ini || 0) + txt + v.slice(fim == null ? v.length : fim);
      try { if (typeof autoSalvar === "function") autoSalvar(); } catch (e) {}
      try { if (typeof preview === "function") preview(); } catch (e) {}
      bancAlvoPintar();
    });
  }
}
/* trocar de lote com cartões que ainda não foram salvos: pergunta antes */
async function clIrLoteComCuidado(k) {
  const st = clGuiaEstado();
  if (st && st.nB && !st.igual && !(await uiConfirm(t("clg_e_sair_lote", { n: st.nB, k: st.k + 1, j: k + 1 })))) return false;
  return clIrLote(k);
}
/* trocar de lote limpa a bancada (com versão guardada: dá para recuperar) e copia o pedido do novo lote */
function clIrLote(k) {
  const L = bancAlvo && bancAlvo.lei;
  if (!L || k < 0 || k >= L.lotes.length) return false;
  const ed = $("editor");
  /* (19.239.0) TROCAR DE LOTE NUNCA ESVAZIA A BANCADA EM SILÊNCIO. Antes os cartões sumiam sem dizer se tinham sido
   * salvos. Agora o trilho do lote novo diz o que houve com eles: salvos (onde), ou NÃO salvos — e então guardados aqui,
   * com "voltar ao lote N com eles". */
  delete L.limpou;
  if (ed && ed.value.trim()) {
    const st = clGuiaEstado();
    const n = st ? st.nB : 0;
    const salvos = !!(st && st.igual);
    L.limpou = { de: L.k, para: k, n, salvos, em: Date.now(), onde: bancAlvo.disciplina + " › " + bancAlvo.topico };
    if (!salvos && ed.value.length <= 200000) L.limpou.txt = ed.value;
  }
  if (ed && ed.value.trim()) {
    try { if (typeof guardarVersao === "function") guardarVersao("antes do próximo lote da lei"); } catch (e) {}
    const antes = ed.value;
    ed.value = "";
    try { textoAnterior = ""; } catch (e) {}
    try { if (typeof respostasFechadas !== "undefined") respostasFechadas.clear(); } catch (e) {}
    try { localStorage.removeItem("eac_texto"); } catch (e) {}
    try { if (typeof bancVigiaLimpou === "function") bancVigiaLimpou("lote " + (k + 1) + " da lei " + (L.nome || ""), antes); } catch (e) {}
    try { if (typeof preview === "function") preview(); } catch (e) {}
  }
  L.k = k;
  try { localStorage.setItem(BANC_ALVO_CHAVE, JSON.stringify(bancAlvo)); } catch (e) {}
  bancAlvoPintar();
  bancAlvoPrompt();
  if (L.limpou) {
    const x = L.limpou;
    try { matReg("cartoes", "lote da lei: bancada esvaziada ao trocar de lote", L.nome + " · lote " + (x.de + 1) + " → " + (k + 1) + " · " + x.n + " cartões · " + (x.salvos ? "estavam salvos" : "NÃO estavam salvos (guardados para voltar)")); } catch (e) {}
  }
  try { const g = $("bancAlvoBox"); if (g && g.scrollIntoView) g.scrollIntoView({ block: "start" }); } catch (e) {}
  return true;
}
/* voltar ao lote de antes, com os cartões não salvos que a troca tirou da bancada */
function clVoltarComCartoes() {
  const L = bancAlvo && bancAlvo.lei;
  const x = L && L.limpou;
  if (!x || !x.txt) return false;
  const ed = $("editor");
  if (!ed) return false;
  if (ed.value.trim()) { try { if (typeof guardarVersao === "function") guardarVersao("antes de voltar ao lote " + (x.de + 1)); } catch (e) {} }
  L.k = x.de;
  ed.value = x.txt;
  delete L.limpou;
  try { if (typeof autoSalvar === "function") autoSalvar(); } catch (e) {}
  try { if (typeof preview === "function") preview(); } catch (e) {}
  try { localStorage.setItem(BANC_ALVO_CHAVE, JSON.stringify(bancAlvo)); } catch (e) {}
  try { matReg("cartoes", "lote da lei: voltou ao lote com os cartões não salvos", L.nome + " · lote " + (x.de + 1) + " · " + x.n + " cartões"); } catch (e) {}
  bancAlvoPintar();
  return true;
}

if (typeof document !== "undefined" && $("btnLeiCartoes")) {
  $("btnLeiCartoes").onclick = () => clAbrir();
  /* (19.239.0) a guarda da colagem à mão, antes de qualquer outro tratamento da caixa */
  if ($("editor") && $("editor").addEventListener) $("editor").addEventListener("paste", clGuardaColagem, true);
  /* banca-alvo.js carrega ANTES deste arquivo e pinta a caixa sem o trilho (e o rodapé sem a próxima ação): repinta aqui */
  try { if (typeof bancAlvo !== "undefined" && bancAlvo && bancAlvo.lei && typeof bancAlvoPintar === "function") bancAlvoPintar(); } catch (e) {}
  if ($("btnClX")) $("btnClX").onclick = clFechar;
  if ($("btnClCheia")) $("btnClCheia").onclick = () => clCheiaTrocar(undefined, true);
  const dlg = $("dlgLeiCartoes");
  if (dlg && dlg.addEventListener) dlg.addEventListener("close", () => { if (typeof telaCheiaSair === "function") telaCheiaSair("leicart"); });
}
