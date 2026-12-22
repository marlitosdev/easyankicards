/* =====================================================================
 * O BOTÃO ÚNICO DE "COPIAR O PEDIDO" (19.312.0)
 *
 * POR QUE EXISTE. Havia uns 45 botões que copiam um pedido para a IA, com uns 20 textos diferentes ("copiar o prompt",
 * "📋 Copiar o pedido para a IA", "Copiar prompt (12 cartões)"…), cores diferentes e cada um dizendo (ou não) se copiou.
 * Quem usa precisa reconhecer o botão de longe e saber, sem ler, que a cópia aconteceu.
 *
 * COMO FUNCIONA.
 *  · cpVestir(botão, complemento): o rótulo vira sempre "📋 Copiar o pedido", com o complemento pequeno embaixo
 *    ("do lote 2", "de avaliação"). No HTML fixo, o atributo data-cp="chave do complemento" faz o mesmo
 *    (cpVestirTodos, chamado junto com os textos do idioma).
 *  · Cada tela continua montando o SEU texto e chamando navigator.clipboard.writeText como antes. Esta camada só
 *    acompanha: o toque num botão vestido (atributo data-cp-comp) fica anotado e a próxima cópia (até CP_JANELA_MS) é dele. Daí, igual em todas as telas:
 *      copiou → o botão fica verde "✓ Copiado: cole na sua IA" por 3 s, e aparece a setinha ▾;
 *      falhou → o botão fica laranja e o painel abre com o texto já selecionado (Ctrl+C);
 *      sempre → registro "PEDIDO IA" com o lugar e o tamanho.
 *  · A setinha ▾ abre o painel: o pedido copiado, "Copiar de novo" e "Baixar em .txt".
 *
 * O que esta camada NÃO faz: montar pedido, mudar o que cada tela faz depois de copiar (avançar etapa, abrir a caixa de
 * colar). Isso continua em cada tela.
 * ===================================================================== */

const CP_JANELA_MS = 8000;
const CP_VERDE_MS = 3000;
let cpUlt = null;                 /* { bt, quando }: o último toque num botão de copiar */
let cpAberto = null;              /* o painel aberto: { bt, el } */
const cpTextos = new WeakMap();   /* botão → o último pedido que ele copiou */

function cpEl(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt !== undefined && txt !== null) e.textContent = txt;
  return e;
}
/* de onde veio a cópia, para o registro: o data-cp-onde ou o id do botão */
function cpOnde(bt) {
  if (!bt) return "?";
  return bt.getAttribute("data-cp-onde") || bt.id || "?";
}

/* O RÓTULO ÚNICO. Devolve o próprio botão, para encadear na criação. */
function cpVestir(bt, comp) {
  if (!bt) return bt;
  bt.textContent = "";
  const rot = cpEl("span", "cp-rot", t("cp_rot"));
  bt.append(rot);
  if (comp) bt.append(cpEl("span", "cp-comp", comp));
  bt.setAttribute("data-cp-comp", comp || "");
  if (bt.setAttribute) bt.setAttribute("aria-label", t("cp_rot") + (comp ? " " + comp : ""));
  return bt;
}
function cpVestirTodos(raiz) {
  const r = raiz || document;
  if (!r || !r.querySelectorAll) return 0;
  const bts = r.querySelectorAll("[data-cp]");
  bts.forEach((b) => { const k = b.getAttribute("data-cp"); cpVestir(b, k ? t(k) : ""); });
  return bts.length;
}

/* o toque: anotado ANTES do onclick da tela (captura no documento) */
function cpAnotar(ev) {
  const alvo = ev && ev.target;
  /* pelo ATRIBUTO, não pela classe: muitas telas reescrevem className ao redesenhar (o "Pedir à IA" fica cinza depois
   * de copiar), e a classe sumia junto */
  const bt = alvo && alvo.closest ? alvo.closest("[data-cp-comp]") : null;
  if (bt) cpUlt = { bt, quando: Date.now() };
}

/* Esc com o painel aberto fecha SÓ o painel: sem o preventDefault, o <dialog> em volta (o "Pedir à IA") fechava junto */
function cpTecla(ev) {
  if (!ev || ev.key !== "Escape" || !cpAberto) return;
  try { ev.preventDefault(); ev.stopPropagation(); } catch (e) {}
  cpFechar();
}

/* A CÓPIA ACOMPANHADA. Envolve navigator.clipboard.writeText uma vez; quem chama recebe a mesma promessa de sempre. */
function cpInstalar() {
  const cb = typeof navigator !== "undefined" ? navigator.clipboard : null;
  if (cb && !cb.__cp && typeof cb.writeText === "function") {
    /* a cópia de verdade fica guardada em __cpOrig (o teste troca por uma que falha) */
    cb.__cpOrig = cb.writeText.bind(cb);
    cb.writeText = function (txt) {
      const u = cpUlt && Date.now() - cpUlt.quando < CP_JANELA_MS ? cpUlt : null;
      cpUlt = null;
      let p;
      try { p = cb.__cpOrig(txt); }
      catch (e) { if (u) cpDepois(u.bt, String(txt), false); throw e; }
      if (u) Promise.resolve(p).then(() => cpDepois(u.bt, String(txt), true), () => cpDepois(u.bt, String(txt), false));
      return p;
    };
    cb.__cp = true;
  }
  try {
    if (!document.__cpOuvindo) {
      document.addEventListener("click", cpAnotar, true);
      document.addEventListener("keydown", cpTecla, true);
      document.__cpOuvindo = true;
    }
  } catch (e) {}
}

/* o que acontece depois da cópia, igual em todas as telas */
function cpDepois(bt, txt, copiou) {
  if (!bt) return;
  cpTextos.set(bt, txt);
  cpSeta(bt);
  const rot = bt.querySelector ? bt.querySelector(".cp-rot") : null;
  /* o estado num ATRIBUTO (data-cp-estado): a classe some quando a tela redesenha o botão */
  bt.setAttribute("data-cp-estado", copiou ? "ok" : "falhou");
  if (rot) rot.textContent = t(copiou ? "cp_copiado" : "cp_falhou");
  clearTimeout(bt._cpTimer);
  bt._cpTimer = setTimeout(() => {
    /* a largura do "Copiado" fica: o botão não encolhe e a setinha ao lado não foge de quem ia tocá-la */
    try { if (bt.offsetWidth > 0) bt.style.minWidth = bt.offsetWidth + "px"; } catch (e) {}
    bt.removeAttribute("data-cp-estado");
    const r2 = bt.querySelector ? bt.querySelector(".cp-rot") : null;
    if (r2) r2.textContent = t("cp_rot");
  }, CP_VERDE_MS);
  try { reg("PEDIDO IA", copiou ? "pedido copiado" : "cópia recusada pelo navegador", cpOnde(bt) + " · " + txt.length + " caracteres"); } catch (e) {}
  if (!copiou) cpAbrir(bt, true);
}

/* a setinha ▾ ao lado do botão: só depois da primeira cópia (antes não há pedido para ver) */
function cpSeta(bt) {
  if (!bt || !bt.parentNode) return null;
  const id = (bt.id || "cp") + "_cpMais";
  let s = bt._cpSeta;
  if (s && s.parentNode) return s;
  s = cpEl("button", "btn-min cp-mais", "▾");
  s.type = "button";
  s.id = id;
  s.title = t("cp_mais_aj");
  s.setAttribute("aria-label", t("cp_mais_aj"));
  s.setAttribute("aria-haspopup", "dialog");
  s.setAttribute("aria-expanded", "false");
  s.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (cpAberto && cpAberto.bt === bt) cpFechar(); else cpAbrir(bt, false); };
  /* A SETINHA COLADA NO BOTÃO: os dois numa caixinha só. Solta, num rodapé com space-between, ela ia parar no meio do
   * caminho. Botão que ocupava a linha inteira continua ocupando. */
  let cx = bt.parentNode;
  if (!(cx.classList && cx.classList.contains("cp-cx"))) {
    const pai = bt.parentNode;
    let cheio = false;
    try { cheio = bt.offsetWidth > 0 && pai.clientWidth > 0 && bt.offsetWidth >= pai.clientWidth - 2; } catch (e) {}
    cx = cpEl("span", "cp-cx" + (cheio ? " cp-cx-cheio" : ""));
    pai.insertBefore(cx, bt);
    pai.removeChild(bt);
    cx.append(bt);
  }
  cx.append(s);
  bt._cpSeta = s;
  return s;
}

/* O PAINEL: o pedido copiado, copiar de novo e baixar. Mora no <dialog> aberto em que o botão está (senão ficaria atrás
 * dele) ou no corpo da página. */
function cpAbrir(bt, falhou) {
  cpFechar();
  const txt = cpTextos.get(bt) || "";
  if (!txt) return null;
  const casa = (bt.closest && bt.closest("dialog")) || document.body;
  const p = cpEl("div", "cp-painel");
  p.id = "cpPainel";
  p.setAttribute("role", "dialog");
  p.setAttribute("aria-label", t("cp_painel_tit"));
  const cab = cpEl("div", "cp-cab");
  cab.append(cpEl("b", "", t("cp_painel_tit")), cpEl("span", "cp-tam", t("cp_tam", { n: txt.length.toLocaleString("pt-BR") })));
  p.append(cab);
  if (falhou) { const a = cpEl("p", "cp-aviso", t("cp_falhou_aj")); a.setAttribute("role", "alert"); p.append(a); }
  const ta = cpEl("textarea", "cp-texto");
  ta.id = "cpPainelTexto";
  ta.readOnly = true;
  ta.rows = 7;
  ta.value = txt;
  p.append(ta);
  const bts = cpEl("div", "cp-bts");
  const de = cpEl("button", "btn-min", t("cp_de_novo"));
  de.type = "button"; de.id = "btnCpDeNovo";
  de.onclick = () => cpCopiarDeNovo(bt);
  const bx = cpEl("button", "btn-min", t("cp_baixar"));
  bx.type = "button"; bx.id = "btnCpBaixar";
  bx.onclick = () => cpBaixar(bt);
  const fe = cpEl("button", "btn-min", t("cp_fechar"));
  fe.type = "button"; fe.id = "btnCpFechar";
  fe.onclick = () => cpFechar();
  bts.append(de, bx, fe);
  p.append(bts);
  casa.append(p);
  cpPosicionar(bt, p);
  cpAberto = { bt, el: p };
  if (bt._cpSeta) bt._cpSeta.setAttribute("aria-expanded", "true");
  try { ta.focus(); ta.select(); ta.setSelectionRange(0, txt.length); ta.scrollTop = 0; } catch (e) {}
  return p;
}
/* perto do botão, sem sair da tela: abaixo dele, ou acima se não couber */
function cpPosicionar(bt, p) {
  try {
    const r = bt.getBoundingClientRect();
    const W = window.innerWidth || 1024, H = window.innerHeight || 768;
    const larg = Math.min(380, W - 16);
    const esq = Math.max(8, Math.min(r.left, W - larg - 8));
    p.style.left = esq + "px";
    p.style.width = larg + "px";
    if (r.bottom + 300 > H && r.top > 300) p.style.bottom = (H - r.top + 6) + "px";
    else p.style.top = (r.bottom + 6) + "px";
  } catch (e) {}
}
function cpFechar() {
  if (!cpAberto) return;
  const { bt, el } = cpAberto;
  cpAberto = null;
  try { if (el.parentNode) el.parentNode.removeChild(el); } catch (e) {}
  if (bt && bt._cpSeta) { bt._cpSeta.setAttribute("aria-expanded", "false"); try { bt._cpSeta.focus(); } catch (e) {} }
}
async function cpCopiarDeNovo(bt) {
  const txt = cpTextos.get(bt) || "";
  if (!txt) return false;
  let ok = false;
  try { cpUlt = null; await navigator.clipboard.writeText(txt); ok = true; } catch (e) { ok = false; }
  if (ok) { cpFechar(); cpDepois(bt, txt, true); try { toastMsg(t("cp_copiado"), 2500); } catch (e) {} }
  else {
    const ta = document.getElementById("cpPainelTexto");
    try { ta.focus(); ta.select(); } catch (e) {}
    try { reg("PEDIDO IA", "cópia recusada pelo navegador", cpOnde(bt) + " · de novo"); } catch (e) {}
  }
  return ok;
}
/* o nome diz de onde e quando: "easyankicards-pedido-btnPiaCopiar-2026-12-22.txt" */
function cpNomeArquivo(bt) {
  const d = typeof hojeISO === "function" ? hojeISO() : new Date().toISOString().slice(0, 10);
  return "easyankicards-pedido-" + String(cpOnde(bt)).replace(/[^\w-]+/g, "") + "-" + d + ".txt";
}
function cpBaixar(bt) {
  const txt = cpTextos.get(bt) || "";
  if (!txt) return "";
  const nome = cpNomeArquivo(bt);
  let foi = false;
  try { baixarArquivo(txt, nome, "text/plain;charset=utf-8"); foi = true; } catch (e) { foi = false; }
  try { if (foi) toastMsg(t("cp_baixei", { a: nome }), 5000); else uiAlert(t("cp_baixar_falhou")); } catch (e) {}
  try { reg("PEDIDO IA", foi ? "pedido baixado" : "falha ao baixar o pedido", nome + " · " + txt.length + " caracteres"); } catch (e) {}
  return foi ? nome : "";
}

cpInstalar();

/* os do HTML fixo, caso os textos do idioma já tenham sido aplicados antes deste arquivo carregar */
try { cpVestirTodos(); } catch (e) {}
