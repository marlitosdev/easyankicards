/* =====================================================================
 * foco-do-dia.js — A TELA DO EDITAL PARA QUEM CHEGA E QUER ESTUDAR (19.305.0)
 *
 * Medido na 19.304.0, com os dados de quem usa: a 1280×720, o botão "fazer agora" estava a 694 px do topo, o primeiro
 * "Estudar" a 939, com 67 controles antes dele. A pergunta das 7h ("o que faço agora?") tinha a resposta fora da tela.
 *
 * O que mudou de lugar (nada saiu do app):
 *  1. UMA LINHA NO TOPO: o edital (com o menu que escolhe o que ver e quais entram na agenda), as três abas, os avisos e
 *     o "⋯". O seletor, o "+ Novo edital", o "⚙ 2 de 4 editais" e a fileira de ferramentas eram quatro lugares.
 *  2. "⚠ Avisos e ajustes (N)": um botão só; o que era faixa, chip e gaveta mora no painel que ele abre (#hubLinhaCtrl).
 *  3. "Hoje" em cartões e "Depois" em linhas, com a faixa colorida que diz o TIPO da tarefa. O tipo também vai escrito:
 *     cor sozinha não informa quem não a distingue. Tocar na tarefa abre os detalhes (os selos, o material, os ramos, as
 *     etapas da discursiva). (19.346.0) Com mais de um edital na agenda, a faixa diz o EDITAL (agenda-editais.js).
 *  4. Só UM botão azul: o da primeira tarefa.
 *
 * Aqui moram as peças; quem monta a agenda continua sendo hubPintarAgenda (edital-hub.js).
 * ===================================================================== */

function fdEl(tag, cls, txt) {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (txt != null) x.textContent = txt;
  if (tag === "button") x.type = "button";
  return x;
}
/* o toque foi num controle de dentro (um botão, um link, uma caixa)? então ele responde, e não a tarefa */
function fdEmControle(ev, raiz) {
  for (let x = ev && ev.target; x && x !== raiz; x = x.parentNode) {
    if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY)$/i.test(x.tagName || "")) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ o tipo da tarefa ---------- */
/* Quatro tipos, quatro cores: a revisão que venceu passa na frente do ponto fraco porque é ela que explica o tempo menor */
function fdTipo(i) {
  if (!i) return "novo";
  if (i.ehRevisao) return (i.porque && i.porque.tipo === "rev_vencida") ? "vencida" : "revisao";
  if (i.andamento) return "andamento";
  try {
    const ed = i.edital || (typeof editalAtual !== "undefined" ? editalAtual : "");
    const n = typeof domNivelDoTopico === "function" ? domNivelDoTopico(ed, i.disciplina, i.nome || i.titulo) : null;
    if (n && n.nivel === "vermelho") return "fraco";
  } catch (e) {}
  return "novo";
}
/* o ramo por onde começar: o primeiro da ordem única que ainda não foi visto (o mesmo de "▶ Estudar") */
function fdComecePor(i) {
  const id = i.feito ? "" : ((i.ramosOrdem || [])[0] || (i.sessao || [])[0] || "");
  const r = id ? (i.ramos || []).filter((x) => x.id === id && !x.visto && !x.pulado)[0] : null;
  return r ? r.nome : "";
}
function fdFatia(i) {
  const f = i.porque && i.porque.fatia != null && i.porque.fatia !== "" ? i.porque.fatia : i.fatiaDisc;
  return f == null || f === "" ? "" : t("fd_fatia", { p: f });
}

/* ------------------------------------------------------------------ abrir os detalhes ---------- */
/* o que está aberto vale para esta sessão: de manhã, a lista volta enxuta */
const fdAbertas = new Set();
function fdAlternar(cx, chave, sim) {
  const ab = sim === undefined ? !fdAbertas.has(chave) : !!sim;
  if (ab) fdAbertas.add(chave); else fdAbertas.delete(chave);
  cx.classList.toggle("fd-aberta", ab);
  const s = cx.querySelector(".fd-sub");
  if (s) s.setAttribute("aria-expanded", ab ? "true" : "false");
  return ab;
}
function fdLigarToque(cx, sub, chave) {
  const ab = fdAbertas.has(chave);
  if (ab) cx.classList.add("fd-aberta");
  sub.setAttribute("aria-expanded", ab ? "true" : "false");
  sub.title = t("fd_detalhes_tip");
  sub.onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); fdAlternar(cx, chave); };
  cx.onclick = (ev) => { if (!fdEmControle(ev, cx)) fdAlternar(cx, chave); };
}
/* a segunda linha da tarefa: o tipo (na cor da faixa) e o resto separado por "·" */
/* (19.316.0) disc: a disciplina vai à parte, na cor do texto (antes ficava apagada no meio do cinza) */
/* (19.346.0) selos: os editais da tarefa, com a cor de cada um, antes de tudo */
function fdSub(tipo, partes, disc, selos) {
  const b = fdEl("button", "fd-sub");
  (selos || []).forEach((s) => b.append(s, " "));
  b.append(fdEl("b", "fd-tipo", t("fd_tipo_" + tipo)));
  if (disc) b.append(fdEl("span", "fd-resto fd-sep", " · "), fdEl("span", "fd-disciplina", disc));
  const resto = partes.filter(Boolean).join(" · ");
  if (resto) b.append(fdEl("span", "fd-resto", " · " + resto));
  b.append(fdEl("span", "fd-seta", ""));
  return b;
}

/* a linha do tópico (edLinhaTopico) vira tarefa: faixa, tipo e uma linha só; o resto espera o toque.
 * o = { hoje: cartão de hoje, pri: a primeira (o único botão azul), edital: nome curto do edital, ou "",
 *       cores: a cor de cada edital, quando a agenda é de mais de um (aí o edital vai no selo, e não no texto) */
function fdVestir(li, i, o) {
  const op = o || {};
  const tipo = fdTipo(i);
  li.className += " fd fd-" + tipo + (op.hoje ? "" : " fd-linha");
  if (op.cores) edcVestir(li, op.cores, i.edital, i.tambem);
  const meio = li.querySelector(".ed-item-meio"), nome = li.querySelector(".ed-item-nome");
  const come = op.hoje ? fdComecePor(i) : "";
  const sub = fdSub(tipo, [op.hoje ? fdFatia(i) : "", op.cores ? "" : op.edital || "", come ? t("fd_comece", { r: come }) : "", op.parte || ""], i.disciplina,
    op.cores ? edcSelos(op.cores, i) : null);
  if (meio && nome) meio.insertBefore(sub, nome.nextSibling);
  fdLigarToque(li, sub, String(i.edital || "") + "|" + (i.chave || i.nome || ""));
  const bt = li.querySelector(".ed-estudar");
  if (bt) {
    bt.className = "btn-min ed-estudar" + (op.pri ? " btn-azul fd-pri" : "");
  }
  return li;
}

/* ------------------------------------------------------------------ o painel de avisos e ajustes ---------- */
let fdPainelAberto = false;
let fdPainelRolagem = 0;
/* devolve { el, avisos, ajustes, contar(n), total } — quem pinta a agenda enche as duas partes */
function fdPainel() {
  const el = fdEl("div", "fd-painel");
  el.id = "hubLinhaCtrl";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", t("fd_painel"));
  el.hidden = !fdPainelAberto;
  const cab = fdEl("div", "fd-painel-cab");
  const x = fdEl("button", "btn-min", "✕");
  x.id = "btnHubPainelX";
  x.title = t("help_close"); x.setAttribute("aria-label", t("help_close"));
  x.onclick = () => fdPainelAbrir(false);
  const titA = fdEl("div", "fd-painel-tit", t("fd_avisos"));
  cab.append(titA, x);
  const avisos = fdEl("div", "fd-painel-parte"), ajustes = fdEl("div", "fd-painel-parte");
  el.append(cab, avisos, fdEl("div", "fd-painel-tit fd-painel-tit2", t("fd_ajustes")), ajustes);
  const p = { el, avisos, ajustes, total: 0, novo: false, contar(n) { p.total += n === undefined ? 1 : n; } };
  return p;
}
/* depois de cheio: a frase de quando não há aviso, e o botão do topo com a conta */
function fdPainelFechar(p) {
  if (!p.total) p.avisos.append(fdEl("p", "nota", t("fd_sem_avisos")));
  if (fdPainelAberto && fdPainelRolagem) setTimeout(() => { try { p.el.scrollTop = fdPainelRolagem; } catch (e) {} }, 0);
  p.el.onscroll = () => { fdPainelRolagem = p.el.scrollTop || 0; };
  fdBotaoAvisos(p.total, p.novo);
}
let fdAvisosConta = 0;
function fdBotaoAvisos(n, novo) {
  fdAvisosConta = n || 0;
  const b = document.getElementById("btnHubAvisos");
  if (!b) return;
  b.hidden = false;
  b.innerHTML = "";
  b.append(fdEl("span", "fd-longo", n ? t("fd_bt_avisos", { n }) : t("fd_bt_ajustes")), fdEl("span", "fd-curto", n ? "⚠ " + n : "⚙"));
  b.className = "btn-min fd-bt-avisos" + (n ? " tem" : "") + (novo && !fdPainelAberto ? " novo" : "");
  b.title = t(n ? "fd_bt_avisos_tip" : "fd_bt_ajustes_tip");
  b.setAttribute("aria-label", n ? t("fd_bt_avisos", { n }) : t("fd_bt_ajustes"));
  b.setAttribute("aria-expanded", fdPainelAberto ? "true" : "false");
  b.setAttribute("aria-controls", "hubLinhaCtrl");
}
function fdPainelAbrir(sim, semFoco) {
  const era = fdPainelAberto;
  fdPainelAberto = sim === undefined ? !fdPainelAberto : !!sim;
  if (!fdPainelAberto) fdPainelRolagem = 0;
  if (fdPainelAberto) fdTrocaAbrir(false, true);
  const p = document.getElementById("hubLinhaCtrl"), b = document.getElementById("btnHubAvisos");
  if (p) p.hidden = !fdPainelAberto;
  if (b) { b.setAttribute("aria-expanded", fdPainelAberto ? "true" : "false"); if (fdPainelAberto) b.classList.remove("novo"); }
  if (era !== fdPainelAberto) { try { reg("EDITAL", fdPainelAberto ? "avisos e ajustes: aberto" : "avisos e ajustes: fechado", fdAvisosConta + " aviso(s)"); } catch (e) {} }
  if (!semFoco) try {
    if (fdPainelAberto && p) { const f = p.querySelector("button.hub-aviso-chip") || p.querySelector("button"); if (f && f.focus) f.focus({ preventScroll: true }); }
    else if (era && b && b.focus) b.focus({ preventScroll: true });
  } catch (e) {}
  return fdPainelAberto;
}
/* uma linha do painel: o que é, o que diz e o botão que resolve */
function fdLinhaPainel(tit, sub, rot, fn, id) {
  const ln = fdEl("div", "fd-pl");
  const tx = fdEl("div", "fd-pl-tx");
  tx.append(fdEl("b", "", tit));
  if (sub) tx.append(fdEl("span", "fd-pl-sub", sub));
  ln.append(tx);
  if (rot) { const b = fdEl("button", "btn-min", rot); if (id) b.id = id; b.onclick = fn; ln.append(b); }
  return ln;
}
/* "Horas e dias da semana": o número é do planejamento de cada edital, então mudar é ir até lá, com o campo pronto */
function fdIrParaHoras() {
  fdPainelAbrir(false);
  edAbaDefinir("plano");
  const c = document.getElementById("edHoras");
  if (!edAberto()) { try { toastMsg(t("fd_horas_escolha"), 5000); } catch (e) {} return; }
  setTimeout(() => { try { if (c) { c.scrollIntoView({ block: "center" }); c.focus(); if (c.select) c.select(); } } catch (e) {} }, 0);
}

/* ------------------------------------------------------------------ o menu do edital ---------- */
let fdTrocaAberta = false;
function fdTrocaAbrir(sim, semFoco) {
  const era = fdTrocaAberta;
  fdTrocaAberta = sim === undefined ? !fdTrocaAberta : !!sim;
  if (fdTrocaAberta) fdPainelAbrir(false, true);
  fdTrocaPintar();
  if (!semFoco) try {
    const p = document.getElementById("edTrocaPainel"), b = document.getElementById("btnEdTroca");
    if (fdTrocaAberta && !era && p) { const f = p.querySelector(".fd-ed-ver"); if (f && f.focus) f.focus({ preventScroll: true }); }
    if (!fdTrocaAberta && era && b && b.focus) b.focus({ preventScroll: true });
  } catch (e) {}
  return fdTrocaAberta;
}
/* "2ª fase · discursiva em 10/01/2027 · 40h/semana" — a data que manda agora e as horas da fase */
/* (19.358.0) semRotulo: no menu, o selo "pré-edital" já diz o que é; a linha de baixo fica só com a janela esperada */
function fdEditalResumo(e, semRotulo) {
  const s = edSituacao(e);
  const cfg = (lerEdital(e.texto || "").cfg) || {};
  const br = (iso) => String(iso || "").split("-").reverse().join("/");
  const p = [];
  if (edEhPrevisto(e)) {
    const j = edPrevistoTexto(cfg.previsto);
    if (semRotulo) { if (j) p.push(t("fd_ed_pre_j", { j })); }
    else p.push(t("fd_ed_pre") + (j ? " · " + t("fd_ed_pre_j", { j }) : ""));
  } else if (s.grupo === "encerrado") p.push(t("fd_ed_enc", { d: br(s.prova) }));
  else {
    const f = typeof edFaseAtual === "function" ? edFaseAtual(cfg) : null;
    if (f && f.n === 2) p.push(t("fd_ed_f2", { d: br(cfg.fase2 && cfg.fase2.prova) }));
    else if (s.prova) p.push(t("fd_ed_prova", { d: br(s.prova) }));
    else p.push(t("fd_ed_sem_data"));
  }
  if (s.grupo !== "encerrado") { const g = hrGrade(), m = g ? hrParteMin(e, hrTotalMin()) : null, h = edHorasDaFase(cfg); if (m !== null) p.push(t("hub_meta_valor", { h: horasTexto(m) })); else if (h) p.push(t("hub_cfg_horas", { h })); }
  return p.join(" · ");
}
/* escolher o que ver: o mesmo caminho do seletor antigo (que continua no DOM, escondido, e segue o edital aberto) */
function fdEscolher(v) {
  const sel = document.getElementById("edSel");
  fdTrocaAbrir(false);
  if (sel && sel.onchange) { sel.value = v; sel.onchange(); }
}
function fdTrocaPintar() { return naPintura(fdTrocaPintarJa); }
function fdTrocaPintarJa() {
  const b = document.getElementById("btnEdTroca"), p = document.getElementById("edTrocaPainel");
  if (!b || !p) return;
  const aberto = edAberto();
  const ativos = agdAtivos();
  const vis = ativos.filter((e) => hubEdVisivel(e.id));
  const naAgenda = vis.length ? vis : ativos;
  const outros = naAgenda.filter((e) => !aberto || String(e.id) !== String(aberto.id)).length;
  b.innerHTML = "";
  b.append(fdEl("span", "fd-ed-rot", t("ed_sel_rot")), fdEl("b", "fd-ed-nome", aberto ? (aberto.nome || t("ed_sem_nome")) : t("ed_sel_todos", { n: editais.length })));
  if (aberto && outros) b.append(fdEl("span", "fd-ed-mais", "+" + outros));
  b.append(fdEl("span", "fd-ed-seta", "▾"));
  b.title = t("fd_ed_bt_tip") + (outros && aberto ? "\n" + t("fd_ed_bt_agenda", { l: agdNomes(naAgenda) }) : "");
  b.setAttribute("aria-expanded", fdTrocaAberta ? "true" : "false");
  p.hidden = !fdTrocaAberta;
  p.innerHTML = "";
  if (!fdTrocaAberta) return;
  p.append(fdEl("div", "fd-painel-tit", t("fd_ed_tit")));
  const cores = edcDaAgenda();
  const linha = (e, enc) => {
    const eu = aberto && String(aberto.id) === String(e.id);
    const pre = !enc && edEhPrevisto(e);
    const ln = fdEl("div", "fd-ed" + (eu ? " fd-ed-on" : "") + (pre ? " fd-ed-pre" : ""));
    const v = fdEl("button", "fd-ed-ver");
    v.id = "btnFdVer_" + e.id;
    /* (19.346.0) a mesma cor da agenda, em quem está nela */
    const nm = fdEl("b", cores && !enc && hubEdVisivel(e.id) ? "edc-leg edc-" + (cores[e.id] || 0) : "", e.nome || t("ed_sem_nome"));
    /* (19.358.0) o pré-edital ganha um selo de cor própria (--pre), escrito: a cor sozinha não informa quem não a distingue */
    if (pre) { const sl = fdEl("span", "selo-pre", t("fd_ed_pre")); sl.title = t("fd_ed_pre_tip"); nm.append(sl); }
    v.append(nm, fdEl("span", "fd-ed-sub", fdEditalResumo(e, pre)));
    if (eu) v.setAttribute("aria-current", "true");
    v.onclick = () => fdEscolher(e.id);
    ln.append(v);
    if (!enc) {
      const on = vis.length ? hubEdVisivel(e.id) : true;
      const lb = fdEl("label", "fd-ed-ag");
      const ck = fdEl("input", "fd-chave");
      ck.type = "checkbox"; ck.id = "fdAg_" + e.id; ck.checked = on;
      ck.setAttribute("role", "switch");
      ck.setAttribute("aria-label", t("fd_ed_ag_aria", { e: e.nome || "" }));
      ck.onchange = () => {
        if (on && hubEdSoUmVisivel(ativos)) { ck.checked = true; try { toastMsg(t("hub_ag_ed_ultimo"), 6000); } catch (x) {} return; }
        if (on) agdTirar(e); else agdIncluir(e);
      };
      lb.title = t(on ? "fd_ed_ag_tirar" : "fd_ed_ag_por");
      lb.append(fdEl("span", "", t("fd_ed_ag")), ck);
      ln.append(lb);
    }
    p.append(ln);
  };
  /* (19.358.0) PRIMEIRO OS EDITAIS JÁ ABERTOS, DEPOIS OS PRÉ-EDITAIS, com um título na cor deles: misturados, "esperado para
   * mai/2027" passava por prova marcada. A ordem dentro de cada parte continua a de antes. */
  const preEds = ativos.filter((e) => edEhPrevisto(e));
  const abertos = ativos.filter((e) => preEds.indexOf(e) < 0);
  abertos.forEach((e) => linha(e, false));
  if (preEds.length) {
    const tp = fdEl("div", "fd-painel-tit fd-painel-pre" + (abertos.length ? " fd-painel-tit2" : ""), t("fd_ed_pres", { n: preEds.length }));
    tp.id = "fdTitPre";
    p.append(tp);
    preEds.forEach((e) => linha(e, false));
  }
  const enc = editais.filter((e) => ativos.indexOf(e) < 0);
  if (enc.length) { p.append(fdEl("div", "fd-painel-tit fd-painel-tit2", t("fd_ed_encs"))); enc.forEach((e) => linha(e, true)); }
  const pe = fdEl("div", "fd-ed-pe");
  const nv = fdEl("button", "btn-min", t("ed_sel_novo_bt"));
  nv.id = "btnFdNovo"; nv.title = t("ed_sel_novo_tip"); nv.onclick = () => { fdTrocaAbrir(false); hubNovo(); };
  const td = fdEl("button", "btn-min", t("ed_sel_ver_todos"));
  td.id = "btnFdTodos"; td.onclick = () => fdEscolher("");
  pe.append(nv, td);
  p.append(pe);
}
/* (19.358.0) "QUAL EDITAL ESTÁ AQUI?" — o pedido: "esclarecer visualmente qual edital está contextualizado e vai aparecer em
 * plano ou diagnóstico". O botão diz "Receita Federal +4" porque a Agenda junta cinco; o Plano e o Diagnóstico são de um só.
 * Nestas duas abas, uma faixa diz qual (com a cor da agenda e o selo de pré-edital) e o "+4" some do botão (CSS). */
function fdContextoPintar() {
  const box = document.getElementById("edContexto");
  if (!box) return false;
  const aba = typeof edAbaAtual !== "undefined" ? edAbaAtual : "agenda";
  const aberto = edAberto();
  box.innerHTML = "";
  const mostra = !!aberto && (aba === "plano" || aba === "diag");
  box.hidden = !mostra;
  if (!mostra) return false;
  let ativos = [], cores = null;
  try { ativos = agdAtivos(); cores = edcDaAgenda(); } catch (e) {}
  const naAgenda = ativos.filter((e) => hubEdVisivel(e.id));
  const tx = fdEl("div", "fd-ctx-tx");
  const nm = fdEl("b", "fd-ctx-nome" + (cores && hubEdVisivel(aberto.id) ? " edc-leg edc-" + (cores[aberto.id] || 0) : ""), aberto.nome || t("ed_sem_nome"));
  if (edEhPrevisto(aberto)) { const sl = fdEl("span", "selo-pre", t("fd_ed_pre")); sl.title = t("fd_ed_pre_tip"); nm.append(sl); }
  tx.append(fdEl("span", "fd-ctx-rot", t(aba === "diag" ? "fd_ctx_diag" : "fd_ctx_plano")), nm);
  if (naAgenda.length > 1) tx.append(fdEl("span", "fd-ctx-sub", t("fd_ctx_so", { n: naAgenda.length })));
  const b = fdEl("button", "btn-min btn-p", t("fd_ctx_trocar"));
  b.id = "btnFdCtxTrocar";
  b.title = t("fd_ctx_trocar_tip");
  b.onclick = () => { fdTrocaAbrir(true); };
  box.append(tx, b);
  box.setAttribute("aria-label", t(aba === "diag" ? "fd_ctx_diag" : "fd_ctx_plano") + " " + (aberto.nome || ""));
  return true;
}
/* tocar fora ou Esc fecha o que estiver aberto (o menu do edital ou o painel) */
function fdForaDosMenus(ev) {
  if (!fdPainelAberto && !fdTrocaAberta) return false;
  /* (19.349.0) O CAMINHO DO CLIQUE, E NÃO OS PAIS DE AGORA: o botão do edital se redesenha ao abrir o menu, e o nome em que se
   * tocou já saiu da página quando o clique chega aqui. Sem pais, ele parecia "fora", e o menu fechava no mesmo instante. */
  let onde = ev && typeof ev.composedPath === "function" ? ev.composedPath() : [];
  if (!onde.length) for (let x = ev && ev.target; x; x = x.parentNode) onde.push(x);
  if (onde.some((x) => /^(hubLinhaCtrl|btnHubAvisos|edTrocaPainel|btnEdTroca|btnFdCtxTrocar|toast)$/.test(x.id || "") || x.tagName === "DIALOG")) return false;
  /* sem mexer no foco: a pessoa tocou em outra coisa, e é lá que ele tem de ficar */
  if (fdPainelAberto) fdPainelAbrir(false, true);
  if (fdTrocaAberta) fdTrocaAbrir(false, true);
  return true;
}
function fdTecla(ev) {
  if (!ev || ev.key !== "Escape" || ev.defaultPrevented) return false;
  for (let x = ev.target; x; x = x.parentNode) if (x.tagName === "DIALOG") return false;
  if (fdPainelAberto) { fdPainelAbrir(false); return true; }
  if (fdTrocaAberta) { fdTrocaAbrir(false); return true; }
  return false;
}

/* ------------------------------------------------------------------ no celular ---------- */
/* A linha da base, do diagnóstico e da lixeira sai do cabeçalho e entra em ⚙ (é a mesma, com os mesmos botões): no telefone
 * ela era uma fileira inteira antes do conteúdo. Quando ali há algo a resolver, o ⚙ ganha um ponto.
 * (19.343.0) O 📥 fica no alto quando há o que conferir (no celular, uma faixa); sem nada, no celular, ele espera em ⚙. Na tela
 * muito estreita, a "fuga" também vai para ⚙: o lugar é de "Pedir à IA" e "Agentes". */
const FD_CELULAR = "(max-width:759px)";
const FD_ESTREITO = "(max-width:374px)";
function fdTela(q) { try { return !!window.matchMedia(q).matches; } catch (e) { return false; } }
/* põe o botão no cabeçalho, antes de outro, ou na linha que está em ⚙; diz se mudou de lugar */
function fdLugar(id, noAlto, antesDe) {
  const b = document.getElementById(id), dev = document.getElementById("hdrDev"), hdr = document.querySelector("header");
  const alvo = noAlto ? hdr : dev, ref = noAlto ? document.getElementById(antesDe) : null;
  if (!b || !alvo || b.parentNode === alvo) return false;
  if (ref && ref.parentNode === alvo) alvo.insertBefore(b, ref); else alvo.appendChild(b);
  return true;
}
function fdEsteira() {
  const b = document.getElementById("btnEsteira");
  if (!b) return false;
  const mudou = fdLugar("btnEsteira", !fdTela(FD_CELULAR) || /(^| )esr-tem( |$)/.test(b.className || ""), "btnHdrPedir");
  if (mudou && typeof medirCabecalho === "function") { try { medirCabecalho(); } catch (e) {} }
  return mudou;
}
function fdCabecalho() {
  const dev = document.getElementById("hdrDev"), casa = document.getElementById("cfgDev"), hdr = document.querySelector("header");
  if (!dev || !casa || !hdr) return false;
  const cel = fdTela(FD_CELULAR);
  const alvo = cel ? casa : hdr;
  if (dev.parentNode !== alvo) {
    alvo.appendChild(dev);
    casa.hidden = !cel;
    if (typeof medirCabecalho === "function") { try { medirCabecalho(); } catch (e) {} }
  }
  if (fdLugar("btnHdrFuga", !fdTela(FD_ESTREITO), "btnHdrConfig") && typeof medirCabecalho === "function") { try { medirCabecalho(); } catch (e) {} }
  fdEsteira();
  fdPonto();
  return cel;
}
function fdPonto() {
  const b = document.getElementById("btnHdrConfig");
  if (!b || !b.classList) return false;
  const base = document.getElementById("seloBase");
  const sim = !!(base && /(^| )sb-(alerta|aviso)( |$)/.test(base.className || ""));
  b.classList.toggle("hdr-ponto", sim);
  return sim;
}
function fdIniciar() {
  const a = document.getElementById("btnHubAvisos");
  if (a) a.onclick = () => fdPainelAbrir();
  const b = document.getElementById("btnEdTroca");
  if (b) b.onclick = () => fdTrocaAbrir();
  try {
    document.addEventListener("click", fdForaDosMenus);
    document.addEventListener("keydown", fdTecla);
    [FD_CELULAR, FD_ESTREITO].forEach((q) => { const mm = window.matchMedia(q); if (mm && mm.addEventListener) mm.addEventListener("change", fdCabecalho); });
  } catch (e) {}
  /* dentro de ⚙, o que se toca abre a sua janela no lugar da de configurações */
  const casa = document.getElementById("cfgDev");
  if (casa) casa.addEventListener("click", (ev) => {
    if (!fdEmControle(ev, casa)) return;
    const d = document.getElementById("dlgConfig");
    if (d && d.open) d.close();
  }, true);
  fdCabecalho();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { fdTipo, fdSub, fdPainel, fdEditalResumo, fdContextoPintar };
}
