/* =====================================================================
 * PONTUAÇÃO E CORTES (19.55.0, refeita na 19.306.0)
 *
 * O PEDIDO (19.306.0): "sua forma de exibição é muito longa e gera elevada confusão de informações e de qual campo colar".
 * O QUE ERA: ver, colar, corrigir e conferir empilhados numa janela de 8,6 telas (14,5 no celular), com 111 controles à
 * vista, o nome de cada disciplina de 9 a 12 vezes e, no fim, uma segunda janela repetindo a conferência.
 *
 * O QUE É: a mesma janela, UMA TELA POR VEZ (epCtx.tela):
 *   "ver"   — os blocos lado a lado, uma linha por disciplina (número do edital e quanto vale). Tocar numa linha, no nome de
 *             um bloco ou na discursiva abre o campo dela ali mesmo (epCtx.aberto diz qual; só um por vez);
 *   "colar" — um único campo: o pedido sai copiado ao entrar e a resposta é lida ao colar;
 *   "conf"  — só o que muda, o efeito no tempo de estudo e o que falta resolver. "Gravar" grava dali, com desfazer.
 * As três perguntas ("diz quantas questões?", "tem mínimo?", "tem discursiva?") saíram: a resposta é o que está preenchido.
 *
 * GRAVAR MEXE SÓ NO QUE FOI MUDADO: o peso de cada linha "@", as linhas "&" e a linha "# discursiva". Os tópicos, os ramos,
 * os motivos, o cabeçalho e o progresso ficam como estavam. Disciplinas do mesmo bloco ficam juntas (o texto exige).
 * ===================================================================== */
let epCtx = null;

/* o estado da janela a partir do texto do edital */
function epEstado(texto) {
  const r = lerEdital(texto || "");
  const ds = (r.disciplinas || []).map((d) => ({ nome: d.nome, peso: d.peso, peso0: d.peso, abs: d.abs || 0, unidade: d.unidade || "q", grupo: "", min: null }));
  const grupos = [];
  (r.blocos || []).forEach((b) => {
    const membros = (b.disciplinas || []).filter((n) => ds.some((d) => d.nome === n));
    if (!membros.length) return;
    if (membros.length === 1 && membros[0] === b.nome) {
      /* bloco de uma disciplina só, com o nome dela: é o mínimo DELA */
      const d = ds.find((x) => x.nome === b.nome);
      if (d) d.min = b.minimo || null;
      return;
    }
    grupos.push({ nome: b.nome, nome0: b.nome, min: b.minimo || null });
    membros.forEach((n) => { const d = ds.find((x) => x.nome === n); if (d) d.grupo = b.nome; });
  });
  const temAbs = ds.length > 0 && ds.every((d) => d.abs > 0);
  const temMin = grupos.some((g) => g.min) || ds.some((d) => d.min);
  /* (19.56.0) a discursiva: o que já está no cabeçalho "# discursiva | …" */
  const dc = (r.cfg && r.cfg.discursiva) || null;
  const disc = { pontos: dc ? dc.pontos : 0, objetiva: dc ? dc.objetiva : 0, minimo: dc ? dc.minimo : null,
    linhas: dc && dc.linhas ? { min: dc.linhas.min, max: dc.linhas.max } : null, corrigida: dc ? dc.corrigida : 0,
    disciplinas: dc ? (dc.disciplinas || []).slice() : [] };
  return { r, ds, grupos, zerar: ((r.cfg && r.cfg.ficha) || {}).zerar || "", peso: temAbs ? "sim" : "nao", minimo: temMin ? "sim" : "nao", disc, discursiva: dc ? "sim" : "nao" };
}

function epEl(tag, cls, txt) { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }
function epBt(rot, cls, id, fn) { const b = epEl("button", cls, rot); b.type = "button"; b.id = id; b.onclick = fn; return b; }
/* no meio de uma frase, "Noções de Direito Penal" vira "Direito Penal" (edital-hub.js) */
function epCurta(d) { return typeof hubDiscCurta === "function" ? hubDiscCurta(d) : d; }

/* "1 mudança" · "3 mudanças" */
function epN(chave, n) { return t(chave + (n === 1 ? "_1" : "_n"), { n }); }

function epAbrir() {
  const dlg = $("dlgEdPontua");
  if (!dlg || !$("editalTexto")) return false;
  epCtx = epEstado($("editalTexto").value);
  if (!epCtx.ds.length) { try { uiAlert(t("ep_sem_disc")); } catch (e) {} return false; }
  epCtx.id = typeof editalAtual !== "undefined" ? editalAtual : "";
  epCtx.aberto = "";        /* o campo aberto na tela "ver": "d:nome", "g:nome" ou "disc" */
  epCtx.leitura = null;     /* o que a última resposta colada trouxe */
  /* (19.59.0) a foto do que está gravado: é o "antes" da conferência */
  epCtx.orig = epFoto(epCtx);
  if ($("epIaResp")) $("epIaResp").value = "";
  if ($("epIaConf")) { $("epIaConf").hidden = true; $("epIaConf").innerHTML = ""; }
  if ($("epMais")) $("epMais").open = false;
  epIr("ver");
  abrirModal("dlgEdPontua");
  try { reg("EDITAL", "pontuação e cortes: aberto", epCtx.ds.length + " disciplinas · " + epCtx.grupos.length + " bloco(s)"); } catch (e) {}
  return true;
}

/* TROCAR DE TELA: mostra só a pedida, com o título e os botões dela */
function epIr(tela) {
  const c = epCtx;
  if (!c) return;
  c.tela = tela;
  [["ver", "epTelaVer"], ["colar", "epTelaColar"], ["conf", "epTelaConf"]].forEach(([k, id]) => { if ($(id)) $(id).hidden = k !== tela; });
  $("epTitulo").textContent = t("ep_tit_" + tela);
  epDizer("");
  if (tela === "ver") epPintarVer(); else if (tela === "conf") epPintarConf(); else epPe();
  $("dlgEdPontua").classList.toggle("ep-larga", tela === "ver");
  if ($("epCorpo")) $("epCorpo").scrollTop = 0;
}
/* o recado do rodapé (o que falta, o que foi incluído) */
function epDizer(txt) { if ($("epMsg")) { $("epMsg").textContent = txt; $("epMsg").hidden = !txt; } }

/* o subtítulo, a conta do rodapé e os botões, conforme a tela e o que já mudou */
function epPe() {
  const c = epCtx;
  if (!c) return;
  const n = epMudancas(c).length;
  const ver = c.tela === "ver", conf = c.tela === "conf";
  const mostra = (id, sim) => { if ($(id)) $(id).hidden = !sim; };
  mostra("btnEpCancelar", (ver || conf) && !n);
  mostra("btnEpVoltar", c.tela === "colar" || (conf && n > 0));
  mostra("btnEpIa", ver);
  mostra("btnEpConferir", ver && n > 0);
  mostra("btnEpGravar", conf && n > 0);
  /* um botão principal por vez: com mudança feita à mão, o próximo passo é conferir */
  $("btnEpIa").className = "btn " + (n ? "btn-cinza" : "btn-azul");
  if (conf) $("btnEpGravar").disabled = epFaltas(c).length > 0;
  const nomeEd = (() => { try { const e = (typeof editais !== "undefined" ? editais : []).find((x) => x.id === c.id); return e ? e.nome : ""; } catch (e) { return ""; } })();
  const sub = conf ? [c.leitura ? epN("ep_n_lidas", c.leitura.lidas) : "", epN("ep_n_mud", n), epIguais(c) ? epN("ep_n_iguais", epIguais(c)) : ""].filter(Boolean).join(" · ")
    : (nomeEd ? nomeEd + (ver ? " · " : "") : "") + (ver ? t("ep_sub_ver") : "");
  $("epSub").textContent = sub;
  $("epPe").textContent = c.tela === "colar" ? t("ep_pe_colar") : conf ? (n ? t("ep_pe_conf") : "") : n ? t("ep_pe_mudou", { m: epN("ep_n_mud", n) }) : epContaTexto(c);
}
/* "280 pontos no total (220 objetiva + 60 discursiva)" */
function epContaTexto(c) {
  const out = [];
  const un = c.ds.every((d) => d.abs > 0 && d.unidade === c.ds[0].unidade) ? c.ds[0].unidade : "";
  const comD = c.discursiva === "sim" && c.disc.pontos > 0, obj = epObjetivaPontos();
  if (comD && obj > 0) {
    out.push(t("ep_conta_total", { t: obj + c.disc.pontos, o: obj, d: c.disc.pontos }));
    if (!c.discNosPct && c.disc.disciplinas.length) out.push(t("ep_conta_disc_fora"));
    if (!un) out.push(t(c.ds.some((d) => d.abs > 0) ? "ep_conta_mista" : "ep_conta_estimada"));
    return out.join(" · ");
  }
  if (un) out.push(t(un === "p" ? "ep_conta_pontos" : "ep_conta_questoes", { n: c.ds.reduce((a, d) => a + d.abs, 0) }));
  else out.push(t(c.ds.some((d) => d.abs > 0) ? "ep_conta_mista" : "ep_conta_estimada"));
  if (comD) out.push(t("ep_conta_disc", { n: c.disc.pontos }));
  return out.join(" · ");
}

/* "50%" · "5 acertos" */
function epMinTexto(m) {
  if (!m) return "";
  return m.tipo === "pct" ? String(m.valor).replace(".", ",") + "%" : t("ep_acertos_n", { n: m.valor });
}
/* o peso de uma disciplina, em palavras: "10 questões" · "peso 4 (1 a 5)" */
function epPesoTexto(d) {
  if (d.abs > 0) return t(d.unidade === "p" ? "ep_vale_pontos" : "ep_vale_questoes", { n: d.abs });
  return t("ep_peso15_tx", { n: d.peso });
}

/* =====================================================================
 * TELA 1 — VER (e corrigir no lugar)
 * ===================================================================== */
function epPintarVer() {
  const c = epCtx, cx = $("epVer");
  if (!c || !cx) return;
  cx.innerHTML = "";
  const partes = c.grupos.map((g, k) => ({ g, k, ds: c.ds.filter((d) => d.grupo === g.nome) }));
  const fora = c.ds.filter((d) => !d.grupo);
  if (fora.length) partes.push({ g: null, k: -1, ds: fora });
  const grade = epEl("div", "ep-grade" + (partes.length === 1 ? " ep-uma" : ""));
  partes.forEach((p) => grade.append(epBlocoEl(p, partes.length === 1)));
  grade.append(epDiscEl());
  const rg = epEl("div", "ep-regras"); rg.id = "epRegrasVer";
  cx.append(grade, rg);
  if ($("btnEpTirarNumeros")) $("btnEpTirarNumeros").hidden = !c.ds.some((d) => d.abs > 0);
  epNumeros();
}

/* abrir (ou recolher) um campo: um por vez, para a tela não virar formulário */
function epAbrirCampo(chave, foco) {
  const c = epCtx;
  c.aberto = c.aberto === chave ? "" : chave;
  /* "+ incluir" a discursiva e sair sem escrever nada não é uma discursiva */
  if (c.aberto !== "disc" && c.discursiva === "sim" && epDiscVazia(c.disc)) c.discursiva = "nao";
  epPintarVer();
  const alvo = c.aberto && foco && $(foco);
  if (alvo && alvo.focus) { try { alvo.focus(); if (alvo.select) alvo.select(); } catch (e) {} }
}
function epDiscVazia(d) { return !(d.pontos > 0) && !(d.objetiva > 0) && !d.minimo && !(d.linhas && (d.linhas.min || d.linhas.max)) && !(d.corrigida > 0) && !d.disciplinas.length; }

function epBlocoEl(p, sozinho) {
  const c = epCtx;
  const bx = epEl("section", "ep-bl");
  const cab = p.g ? epBt("", "ep-bl-cab", "btnEpG_" + p.k, () => epAbrirCampo("g:" + p.g.nome, "epMinG_" + p.k)) : epEl("div", "ep-bl-cab");
  cab.append(epEl("b", "", p.g ? p.g.nome : t(sozinho ? "ep_bl_todas" : "ep_bl_fora")));
  const conta = epEl("span", "ep-bl-conta");
  conta.id = "epBlConta_" + (p.g ? p.k : "fora");
  cab.append(conta);
  bx.append(cab);
  if (p.g) {
    const aberto = c.aberto === "g:" + p.g.nome;
    cab.setAttribute("aria-expanded", aberto ? "true" : "false");
    cab.title = t("ep_bl_tip");
    /* aberto, as disciplinas para marcar SÃO a lista: a de baixo repetiria os mesmos nomes */
    if (aberto) { bx.className += " ep-bl-aberto"; bx.append(epEditorBloco(p.g, p.k)); return bx; }
  }
  const li = epEl("div", "ep-bl-lista");
  p.ds.forEach((d) => li.append(epLinhaEl(d, c.ds.indexOf(d))));
  bx.append(li);
  return bx;
}

/* uma disciplina: nome, o número do edital (ou o peso de 1 a 5) e quanto ela vale na prova */
function epLinhaEl(d, k) {
  const c = epCtx, aberto = c.aberto === "d:" + d.nome;
  const it = epEl("div", "ep-item" + (aberto ? " ep-aberto" : ""));
  const b = epBt("", "ep-lin", "btnEpD_" + k, () => epAbrirCampo("d:" + d.nome, d.abs > 0 || d.comNumero ? "epVale_" + k : "epPeso15_" + k));
  b.setAttribute("aria-expanded", aberto ? "true" : "false");
  const nome = epEl("span", "ep-lin-nome", d.nome);
  if (d.novo) nome.append(epEl("span", "ep-tag", t("ep_nova_tag")));
  const sub = epEl("span", "ep-lin-sub"); sub.id = "epLinSub_" + k;
  nome.append(sub);
  const v = epEl("span", "ep-lin-val"); v.id = "epVal_" + k;
  const f = epEl("span", "ep-lin-fatia"); f.id = "epFatia_" + k;
  b.append(nome, v, f);
  it.append(b);
  if (aberto) it.append(epEditorDisc(d, k));
  return it;
}

/* os números da tela "ver", sem repintar os campos (o cursor continua onde está) */
function epNumeros() {
  const c = epCtx;
  if (!c || c.tela !== "ver") return;
  const f = epFatiasDe(epTextoPrevia());
  c.discNosPct = f.discursiva;
  c.ds.forEach((d, k) => {
    if (!$("epFatia_" + k)) return;
    const v = f.fatia[d.nome], est = epFatiaEstimada(f, d.nome);
    $("epFatia_" + k).textContent = v == null ? "—" : (est ? "≈" : "") + v + "%";
    $("epFatia_" + k).title = t(!est ? "ep_fatia_exata" : f.hibrida ? "ep_fatia_hibrida" : "ep_fatia_estimada", f.hibrida ? { r: Math.round(f.hibrida.resto), t: f.hibrida.total } : {});
    const parte = epParteDisc(d.nome), cai = c.discursiva === "sim" && epCaiNaDisc(d.nome);
    const vl = $("epVal_" + k);
    vl.textContent = "";
    /* (19.307.0) "24 + 30 discursiva": é por isso que ela pesa mais do que outra com os mesmos 24 pontos */
    if (parte && d.unidade === "p") vl.append(epEl("span", "", String(d.abs)), epEl("span", "ep-da-disc", " + " + epNum(parte) + " " + t("ep_discursiva")));
    else vl.append(epEl("span", "", d.abs > 0 ? epPesoTexto(d) : t("ep_atual_peso_n", { n: d.peso })));
    const a = c.orig.ds.find((x) => x.nome === d.nome);
    const era = a && epPesoTexto(a) !== epPesoTexto(d) ? t("ep_era", { v: epPesoTexto(a) }) : "";
    $("epVal_" + k).classList.toggle("ep-mudou", !!era);
    $("epLinSub_" + k).textContent = [!d.grupo && d.min ? t("ep_min_curto", { m: epMinTexto(d.min) }) : "", cai && !(parte && d.unidade === "p") ? (parte ? t("ep_mais_disc", { n: epNum(parte) }) : t("ep_cai_disc")) : "", era].filter(Boolean).join(" · ");
  });
  const conta = (id, ds, min) => {
    if (!$(id)) return;
    const un = ds.length && ds.every((d) => d.abs > 0 && d.unidade === ds[0].unidade) ? ds[0].unidade : "";
    $(id).textContent = [un ? t(un === "p" ? "ep_vale_pontos" : "ep_vale_questoes", { n: ds.reduce((a, d) => a + d.abs, 0) }) : "", min].filter(Boolean).join(" · ");
  };
  c.grupos.forEach((g, k) => conta("epBlConta_" + k, c.ds.filter((d) => d.grupo === g.nome), g.min ? t("ep_min_curto", { m: epMinTexto(g.min) }) : t("ep_atual_sem_min")));
  conta("epBlConta_fora", c.ds.filter((d) => !d.grupo), "");
  if ($("epBlConta_disc")) $("epBlConta_disc").textContent = epDiscConta();
  c.disc.disciplinas.forEach((n, i) => { const p = epParteDisc(n); if ($("epDiscP_" + i)) $("epDiscP_" + i).textContent = p ? "+ " + t("ep_vale_pontos", { n: epNum(p) }) : ""; });
  epPintarRegras("epRegrasVer");
  epPe();
}

/* o campo de uma disciplina: o número (ou o peso) e, fora de bloco, o mínimo só dela */
function epEditorDisc(d, k) {
  const c = epCtx;
  const cx = epEl("div", "ep-ed");
  const comNumero = d.abs > 0 || d.comNumero;
  const l1 = epEl("label", "ep-campo");
  l1.append(epEl("span", "", t("ep_c_vale")));
  if (comNumero) {
    const n = document.createElement("input");
    n.type = "number"; n.min = "0"; n.step = "1"; n.id = "epVale_" + k; n.className = "ep-num";
    n.setAttribute("aria-label", t("ep_vale_aria", { d: d.nome }));
    n.value = d.abs > 0 ? String(d.abs) : "";
    n.oninput = () => { d.abs = Number(n.value) || 0; epNumeros(); };
    l1.append(n);
  } else {
    const s = document.createElement("select");
    s.id = "epPeso15_" + k;
    s.setAttribute("aria-label", t("ep_peso15_aria", { d: d.nome }));
    [1, 2, 3, 4, 5].forEach((x) => { const o = document.createElement("option"); o.value = String(x); o.textContent = x + " · " + t("ep_peso15_" + x); s.append(o); });
    s.value = String(Math.min(5, Math.max(1, Math.round(d.peso || 3))));
    s.onchange = () => { d.peso = Number(s.value); epNumeros(); };
    l1.append(s);
  }
  const u = document.createElement("select");
  u.id = "epUni_" + k;
  u.setAttribute("aria-label", t("ep_uni_aria"));
  [["q", t("ep_questoes")], ["p", t("ep_pontos")], ["n", t("ep_uni_sem")]].forEach(([val, txt]) => { const o = document.createElement("option"); o.value = val; o.textContent = txt; u.append(o); });
  u.value = !comNumero ? "n" : d.unidade === "p" ? "p" : "q";
  u.onchange = () => {
    if (u.value === "n") { d.abs = 0; d.comNumero = false; }
    /* questões e pontos não se misturam: a unidade vale para todas */
    else { d.comNumero = true; c.ds.forEach((x) => { x.unidade = u.value; }); }
    epPintarVer();
    const foco = $(u.value === "n" ? "epPeso15_" + k : "epVale_" + k);
    if (foco && foco.focus) foco.focus();
  };
  l1.append(u);
  cx.append(l1);
  if (d.grupo) cx.append(epEl("p", "nota ep-ed-nota", t("ep_ed_no_bloco", { g: d.grupo })));
  else {
    const l2 = epEl("label", "ep-campo");
    l2.append(epEl("span", "", t("ep_c_min")), epCampoMin("epMinD_" + k, d.min, (m) => { d.min = m; epNumeros(); }));
    cx.append(l2);
  }
  if (d.novo) {
    cx.append(epEl("p", "nota ep-ed-nota", t("ep_nova_topico", { t: d.topico })));
    cx.append(epBt(t("ep_nova_tirar"), "btn-min", "btnEpTirarNova_" + k, () => {
      c.ds = c.ds.filter((x) => x !== d);
      c.disc.disciplinas = c.disc.disciplinas.filter((n) => n !== d.nome);
      c.aberto = ""; epPintarVer();
    }));
  }
  return cx;
}

/* o campo de um bloco: nome, mínimo e quem faz parte */
function epEditorBloco(gr, k) {
  const c = epCtx;
  const cx = epEl("div", "ep-ed");
  const l1 = epEl("label", "ep-campo");
  const nm = document.createElement("input");
  nm.type = "text"; nm.id = "epGrupoNome_" + k; nm.className = "ep-gnome"; nm.value = gr.nome;
  nm.onchange = () => {
    const novo = epNomeLimpo(nm.value);
    if (!novo || c.grupos.some((x) => x !== gr && x.nome === novo)) { nm.value = gr.nome; epDizer(t("ep_bloco_existe")); return; }
    c.ds.forEach((d) => { if (d.grupo === gr.nome) d.grupo = novo; });
    gr.nome = novo; c.aberto = "g:" + novo; epPintarVer();
  };
  l1.append(epEl("span", "", t("ep_c_nome")), nm);
  const l2 = epEl("label", "ep-campo");
  l2.append(epEl("span", "", t("ep_c_min")), epCampoMin("epMinG_" + k, gr.min, (m) => { gr.min = m; epNumeros(); }));
  cx.append(l1, l2, epEl("p", "nota ep-ed-nota", t(c.ds.some((d) => d.grupo && d.grupo !== gr.nome) ? "ep_bloco_marque_outro" : "ep_bloco_marque")));
  cx.append(epMarcas("epBlocoD_" + k + "_", (d) => d.grupo === gr.nome, (d, sim) => {
    d.grupo = sim ? gr.nome : ""; if (sim) d.min = null;
    epPintarVer();
    const ck = $("epBlocoD_" + k + "_" + c.ds.indexOf(d));
    if (ck && ck.focus) ck.focus();
  }, (d) => (d.grupo && d.grupo !== gr.nome ? d.grupo : "")));
  cx.append(epBt(t("ep_bloco_tirar"), "btn-min", "btnEpBlocoTirar_" + k, () => {
    c.ds.forEach((d) => { if (d.grupo === gr.nome) d.grupo = ""; });
    c.grupos = c.grupos.filter((x) => x !== gr);
    c.aberto = ""; epPintarVer();
  }));
  return cx;
}
function epNomeLimpo(x) { return String(x || "").replace(/[|&@#]/g, "").trim(); }

/* as disciplinas em pílulas de marcar (membros de um bloco; onde a discursiva cai) */
function epMarcas(id, marcada, aoMudar, outro) {
  const cx = epEl("div", "ep-marcas");
  epCtx.ds.forEach((d, j) => {
    const de = outro ? outro(d) : "";
    const l = epEl("label", "ep-marca" + (de ? " ep-outra" : ""));
    if (de) l.title = t("ep_no_outro", { g: de });
    const ck = document.createElement("input");
    ck.type = "checkbox"; ck.id = id + j; ck.checked = !!marcada(d);
    ck.onchange = () => aoMudar(d, ck.checked);
    l.append(ck, epEl("span", "", epCurta(d.nome)));
    cx.append(l);
  });
  return cx;
}

/* o campo do mínimo: número + "%" ou "acertos" */
function epCampoMin(id, m, aoMudar) {
  const w = epEl("span", "ep-mincampo");
  const n = document.createElement("input");
  n.type = "number"; n.min = "0"; n.step = "any"; n.id = id; n.className = "ep-num";
  n.placeholder = t("ep_min_ph");
  n.value = m && m.valor != null ? String(m.valor) : "";
  const u = document.createElement("select");
  u.id = id + "_u";
  u.setAttribute("aria-label", t("ep_min_uni_aria"));
  [["pct", "%"], ["abs", t("ep_acertos")]].forEach(([val, txt]) => { const o = document.createElement("option"); o.value = val; o.textContent = txt; u.append(o); });
  u.value = m && m.tipo === "abs" ? "abs" : "pct";
  const ler = () => { const v = Number(String(n.value).replace(",", ".")); aoMudar(v > 0 ? { tipo: u.value, valor: v } : null); };
  n.oninput = ler; u.onchange = ler;
  w.append(n, u);
  return w;
}

/* "+ criar bloco": pergunta o nome e abre o bloco para marcar as disciplinas */
async function epCriarBloco(nomeDado) {
  const c = epCtx;
  if (!c) return false;
  const n = epNomeLimpo(nomeDado !== undefined ? nomeDado : await uiTexto(t("ep_novo_grupo_pergunta"), c.grupos.length ? "" : t("ep_novo_grupo_sug")));
  if (!n) return false;
  if (c.grupos.some((g) => g.nome === n)) { epDizer(t("ep_bloco_existe")); return false; }
  c.grupos.push({ nome: n, min: null, novo: true });
  c.aberto = "g:" + n;
  epPintarVer();
  return true;
}

/* "o edital não dá números": todas voltam ao peso de 1 a 5 */
function epTirarNumeros() {
  const c = epCtx;
  c.ds.forEach((d) => { d.abs = 0; d.comNumero = false; });
  epPintarVer();
  epDizer(t("ep_numeros_tirados"));
}

/* ---------------- a discursiva ---------------- */
/* os pontos da objetiva: o que a pessoa digitou ou, com todas as disciplinas em pontos, a soma delas */
function epSomaPontos(c) { return c.ds.length && c.ds.every((d) => d.abs > 0 && d.unidade === "p") ? c.ds.reduce((a, d) => a + d.abs, 0) : 0; }
function epObjetivaPontos() {
  const c = epCtx;
  if (!c) return 0;
  return c.disc && c.disc.objetiva > 0 ? c.disc.objetiva : epSomaPontos(c);
}
/* [rótulo, valor] do que está preenchido (na tela "ver" e na conferência) */
function epDiscCampos(dd) {
  return [[t("ep_d_vale"), dd.pontos > 0 ? t("ep_vale_pontos", { n: dd.pontos }) : "—"],
    [t("ep_d_min"), dd.minimo ? epMinTexto(dd.minimo) : t("ep_d_sem")],
    [t("ep_d_linhas"), dd.linhas && dd.linhas.max ? edLinhasTxt(dd.linhas) : t("ep_d_sem")],
    [t("ep_d_corr"), dd.corrigida > 0 ? t("ep_d_corr_v", { n: dd.corrigida }) : t("ep_d_todos")]];
}
/* na conferência. O "só os N primeiros" não vai aqui: é aviso, com as outras regras que eliminam (epPintarRegras) */
function epDiscResumoEl(dd) {
  const w = epEl("div", "ep-disc-res");
  const g = epEl("div", "ep-pares");
  epDiscCampos(dd).slice(0, dd.corrigida > 0 ? 3 : 4).forEach(([k, v]) => { const p = epEl("div", "ep-par"); p.append(epEl("span", "", k), epEl("b", "", v)); g.append(p); });
  const o = epEl("div", "ep-onde");
  o.append(epEl("span", "", t("ep_d_onde")));
  if (dd.disciplinas.length === epCtx.ds.length) o.append(epEl("span", "ep-chip", t("ep_d_todas", { n: dd.disciplinas.length })));
  else dd.disciplinas.forEach((d) => o.append(epEl("span", "ep-chip", epCurta(d))));
  if (!dd.disciplinas.length) o.append(epEl("b", "ep-falta", t("ep_d_falta_onde")));
  w.append(g, o);
  return w;
}
function epNum(n) { return String(Math.round(n * 10) / 10).replace(".", ","); }
function epCaiNaDisc(nome) { return epCtx.disc.disciplinas.some((n) => n.toLowerCase() === nome.toLowerCase()); }
/* quantos pontos da discursiva vão para a disciplina: a mesma divisão do plano (montarPlano), na proporção do que cada uma
 * vale na objetiva. 0 quando não há como dizer: disciplina sem número, ou discursiva em outra data (fora dos %) */
function epParteDisc(nome) {
  const c = epCtx;
  if (c.discursiva !== "sim" || !(c.disc.pontos > 0) || !c.discNosPct || !epCaiNaDisc(nome) || !c.ds.every((d) => d.abs > 0)) return 0;
  const soma = c.ds.filter((d) => epCaiNaDisc(d.nome)).reduce((a, d) => a + d.abs, 0);
  const d = c.ds.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
  return soma && d ? c.disc.pontos * d.abs / soma : 0;
}
function epDiscConta() {
  const d = epCtx.disc;
  return [d.pontos > 0 ? t("ep_vale_pontos", { n: d.pontos }) : "", d.minimo ? t("ep_min_curto", { m: epMinTexto(d.minimo) }) : t("ep_atual_sem_min")].filter(Boolean).join(" · ");
}
/* (19.307.0) A DISCURSIVA É UM BLOCO DA PROVA, ao lado dos outros: o nome com os pontos e o mínimo, e embaixo onde ela cai */
function epDiscEl() {
  const c = epCtx, dd = c.disc, tem = c.discursiva === "sim", aberto = tem && c.aberto === "disc";
  const bx = epEl("section", "ep-bl ep-bl-disc" + (aberto ? " ep-bl-aberto" : ""));
  const abre = () => { c.discursiva = "sim"; epAbrirCampo("disc", "epDiscPontos"); };
  const cab = tem ? epBt("", "ep-bl-cab", "btnEpDisc", abre) : epEl("div", "ep-bl-cab");
  cab.append(epEl("b", "", t("ep_d_tit")));
  if (tem) {
    const conta = epEl("span", "ep-bl-conta"); conta.id = "epBlConta_disc";
    cab.append(conta);
    cab.setAttribute("aria-expanded", aberto ? "true" : "false");
    cab.title = t("ep_d_tip");
  }
  bx.append(cab);
  if (!tem) { bx.append(epEl("p", "nota ep-disc-nada", t("ep_d_nada")), epBt(t("ep_d_incluir"), "btn-min btn-cinza", "btnEpDisc", abre)); return bx; }
  if (aberto) {
    const f = epEl("div", "ep-ed"); f.id = "epDiscCx";
    bx.append(f);
    epPintarDiscursiva(f);
    return bx;
  }
  const li = epEl("div", "ep-bl-lista");
  const linha = (a, b, cls, id) => { const l = epEl("div", "ep-item ep-fixa"), v = epEl("span", cls || "ep-lin-val", b); if (id) v.id = id; l.append(epEl("span", "ep-lin-nome", a), v); li.append(l); };
  li.append(epEl("div", "ep-fixa-tit", t("ep_d_onde")));
  if (dd.disciplinas.length === c.ds.length) linha(t("ep_d_todas", { n: c.ds.length }), "");
  /* os pontos de cada uma entram em epNumeros, depois da conta do plano */
  else dd.disciplinas.forEach((n, i) => linha(epCurta(n), "", "ep-lin-val ep-da-disc", "epDiscP_" + i));
  if (!dd.disciplinas.length) li.append(epEl("b", "ep-falta", t("ep_d_falta_onde")));
  linha(t("ep_d_linhas"), dd.linhas && dd.linhas.max ? edLinhasTxt(dd.linhas) : t("ep_d_sem"));
  bx.append(li);
  return bx;
}

/* =====================================================================
 * (19.307.0) O QUE ELIMINA ALÉM DO MÍNIMO DOS BLOCOS, em frase e não em número: o corte da discursiva ("só os 120 melhores
 * da objetiva têm a discursiva corrigida") e o zero em uma disciplina. Aparece igual na tela de ver e na conferência.
 * ===================================================================== */
function epPintarRegras(id) {
  const c = epCtx, cx = $(id);
  if (!c || !cx) return;
  cx.innerHTML = "";
  const linha = (txt, aviso) => { const l = epEl("div", "ep-regra" + (aviso ? " ep-regra-aviso" : "")); l.append(epEl("span", "ep-regra-tx", (aviso ? "⚠ " : "") + txt)); cx.append(l); return l; };
  if (c.discursiva === "sim" && c.disc.corrigida > 0) linha(t("ep_regra_corr", { n: c.disc.corrigida }), true);
  const por = (v) => () => { c.zerar = v; c.zerarAberta = false; if (c.tela === "conf") epPintarConf(); else epNumeros(); };
  const naLista = id === "epRegrasConf" && !c.zerarAberta && epMudancas(c).some((m) => m.tipo === "zerar");
  if (naLista) { /* já dito na lista do que muda, com "novo"/"muda" */ }
  else if (!c.zerar || c.zerarAberta) {
    const l = linha(t("ep_zerar_perg"));
    l.append(epBt(t("ep_zerar_b_sim"), "btn-min btn-cinza", "btnEpZerarSim", por("elimina")), epBt(t("ep_zerar_b_nao"), "btn-min btn-cinza", "btnEpZerarNao", por("nao elimina")));
  } else {
    linha(t(c.zerar === "elimina" ? "ep_zerar_sim" : "ep_zerar_nao"), c.zerar === "elimina")
      .append(epBt(t("ep_zerar_mudar"), "btn-min btn-cinza", "btnEpZerarMudar", () => { c.zerarAberta = true; epPintarRegras(id); }));
  }
  cx.hidden = !cx.children.length;

}
function epRegrasConf(cx) { const rg = epEl("div", "ep-regras"); rg.id = "epRegrasConf"; cx.append(rg); epPintarRegras("epRegrasConf"); }
function epPintarDiscursiva(cx) {
  const c = epCtx, dd = c.disc;
  cx.innerHTML = "";
  const numero = (id, val, aoMudar, ph) => {
    const n = document.createElement("input");
    n.type = "number"; n.min = "0"; n.step = "1"; n.id = id; n.className = "ep-num";
    if (ph) n.placeholder = ph;
    n.value = val > 0 ? String(val) : "";
    n.oninput = () => { aoMudar(Number(n.value) || 0); epNumeros(); };
    return n;
  };
  const campo = (id, rot, val, aoMudar, ph) => { const l = epEl("label", "ep-campo"); l.append(epEl("span", "", rot), numero(id, val, aoMudar, ph)); return l; };
  const lin = epEl("div", "ep-campos");
  const lm = epEl("label", "ep-campo");
  lm.append(epEl("span", "", t("ep_disc_min")), epCampoMin("epDiscMin", dd.minimo, (m) => { dd.minimo = m; epNumeros(); }));
  const linhas = (v) => { dd.linhas = Object.assign({ min: 0, max: 0 }, dd.linhas || {}, v); };
  const ll = epEl("div", "ep-campo");
  const l1 = numero("epDiscLinMin", dd.linhas ? dd.linhas.min : 0, (v) => linhas({ min: v })), l2 = numero("epDiscLinMax", dd.linhas ? dd.linhas.max : 0, (v) => linhas({ max: v }));
  l1.setAttribute("aria-label", t("ep_disc_lin_min_aria")); l2.setAttribute("aria-label", t("ep_disc_lin_max_aria"));
  ll.append(epEl("span", "", t("ep_disc_lin_min")), l1, epEl("span", "", t("ep_disc_lin_max")), l2);
  lin.append(
    campo("epDiscPontos", t("ep_disc_pontos"), dd.pontos, (v) => { dd.pontos = v; }),
    campo("epDiscObj", t("ep_disc_obj"), epObjetivaPontos(), (v) => { dd.objetiva = v; }, t("ep_disc_obj_ph")),
    lm,
    ll,
    campo("epDiscCorr", t("ep_disc_corrigida"), dd.corrigida, (v) => { dd.corrigida = v; }, t("ep_disc_corrigida_ph")));
  cx.append(lin, epEl("b", "", t("ep_disc_onde")));
  /* (19.80.0) QUANDO O EDITAL NÃO DIZ ("1 questão discursiva", como no TJ PB): atalhos para marcar todas, as de um bloco
   * ou as sem número próprio (num edital que numera as gerais, são as específicas) — e o aviso de que é preciso marcar */
  if (!dd.disciplinas.length) cx.append(epEl("p", "nota ep-falta", t("ep_disc_nao_diz")));
  const atalhos = epEl("div", "ep-disc-atalhos");
  const atalho = (rot, lista, id, cls) => atalhos.append(epBt(rot, "btn-min" + (cls ? " " + cls : ""), id, () => { dd.disciplinas = lista.slice(); epPintarDiscursiva(cx); epNumeros(); }));
  /* (19.82.0) as específicas vêm PRIMEIRO e em destaque; bloco com TODAS as disciplinas não vira atalho (é "todas") */
  const semN = c.ds.filter((d) => !(d.abs > 0));
  if (semN.length && semN.length < c.ds.length) atalho(t("ep_disc_sem_numero", { n: semN.length }), semN.map((d) => d.nome), "btnEpDiscSemN", dd.disciplinas.length ? "" : "btn-min-ok");
  c.grupos.map((g) => ({ g: g.nome, ds: c.ds.filter((d) => d.grupo === g.nome).map((d) => d.nome) }))
    .filter((x) => x.ds.length && x.ds.length < c.ds.length)
    .forEach((x, k) => atalho(t("ep_disc_do_grupo", { g: x.g, n: x.ds.length }), x.ds, "btnEpDiscGrupo_" + k));
  if (dd.disciplinas.length < c.ds.length) atalho(t("ep_disc_todas"), c.ds.map((d) => d.nome), "btnEpDiscTodas");
  if (dd.disciplinas.length) atalho(t("ep_disc_limpar"), [], "btnEpDiscLimpar");
  cx.append(atalhos);
  const eh = (d) => (n) => n.toLowerCase() === d.nome.toLowerCase();
  const marcas = epMarcas("epDiscD_", (d) => dd.disciplinas.some(eh(d)), (d, sim) => {
    dd.disciplinas = dd.disciplinas.filter((n) => !eh(d)(n));
    if (sim) dd.disciplinas.push(d.nome);
    epNumeros();
  });
  marcas.id = "epDiscMarcas";
  cx.append(marcas, epBt(t("ep_disc_tirar"), "btn-min", "btnEpDiscTirar", () => {
    c.discursiva = "nao";
    c.disc = { pontos: 0, objetiva: 0, minimo: null, linhas: null, corrigida: 0, disciplinas: [] };
    c.aberto = ""; epPintarVer();
  }));
}

/* =====================================================================
 * O QUE MUDOU em relação ao gravado — UMA conta só, usada na tela, no rodapé, ao sair e no registro (antes eram três
 * contas, e a mesma discursiva saía como "2 mudanças" e "5 novos").
 * [{ tipo: "nova"|"peso"|"bloco"|"min"|"disc"|"zerar", sinal: "novo"|"muda"|"sai", txt }]
 * ===================================================================== */
function epFoto(c) {
  return JSON.parse(JSON.stringify({ ds: c.ds, grupos: c.grupos, disc: c.disc, discursiva: c.discursiva, zerar: c.zerar || "" }));
}
function epDiscChave(s) {
  if (s.discursiva !== "sim" || epDiscVazia(s.disc)) return "";
  const d = s.disc;
  return JSON.stringify([d.pontos || 0, d.objetiva || 0, epMinTexto(d.minimo), (d.linhas || {}).min || 0, (d.linhas || {}).max || 0, d.corrigida || 0, d.disciplinas.slice().sort()]);
}
function epMudancas(c) {
  const o = c && c.orig;
  if (!o) return [];
  const out = [];
  const add = (tipo, sinal, txt) => out.push({ tipo, sinal, txt });
  const da = epDiscChave(o), db = epDiscChave(c);
  if (da !== db) add("disc", !da ? "novo" : !db ? "sai" : "muda", t(!da ? "ep_mud_disc_nova" : !db ? "ep_mud_disc_sai" : "ep_mud_disc") + (db ? " " + epDiscCampos(c.disc).map((x) => x[0] + " " + x[1]).concat(t("ep_d_onde") + " " + c.disc.disciplinas.map(epCurta).join(", ")).join(" · ") : ""));
  if ((o.zerar || "") !== (c.zerar || "")) add("zerar", !o.zerar ? "novo" : !c.zerar ? "sai" : "muda", t(c.zerar === "elimina" ? "ep_zerar_sim" : c.zerar ? "ep_zerar_nao" : "ep_zerar_saiu"));
  const membros = (s, nome) => s.ds.filter((d) => d.grupo === nome).map((d) => d.nome);
  const vistos = {};
  c.grupos.forEach((g) => {
    const ms = membros(c, g.nome);
    if (!ms.length) return;                       /* bloco vazio não é gravado */
    const a = o.grupos.find((x) => x.nome === (g.nome0 || g.nome));
    const min = g.min ? epMinTexto(g.min) : t("ep_atual_sem_min");
    if (!a) { add("bloco", "novo", t("ep_mud_bloco_novo", { g: g.nome, m: min, d: ms.length === c.ds.length ? t("ep_d_todas", { n: ms.length }) : ms.map(epCurta).join(", ") })); return; }
    vistos[a.nome] = true;
    const ma = membros(o, a.nome), p = [];
    if (a.nome !== g.nome) p.push(t("ep_mud_bl_nome", { g: g.nome }));
    if (epMinTexto(a.min) !== epMinTexto(g.min)) p.push(t("ep_mud_bl_min", { a: epMinTexto(a.min) || t("ep_atual_sem_min"), b: min }));
    const entra = ms.filter((n) => ma.indexOf(n) < 0), sai = ma.filter((n) => ms.indexOf(n) < 0);
    if (entra.length) p.push(t("ep_mud_bl_entra", { l: entra.map(epCurta).join(", ") }));
    if (sai.length) p.push(t("ep_mud_bl_sai", { l: sai.map(epCurta).join(", ") }));
    if (p.length) add("bloco", "muda", t("ep_mud_bloco", { g: a.nome, p: p.join("; ") }));
  });
  o.grupos.filter((g) => !vistos[g.nome]).forEach((g) => add("bloco", "sai", t("ep_mud_bloco_sai", { g: g.nome })));
  /* trocar questões por pontos (ou o contrário) vale para todas: é UMA mudança, não uma por disciplina */
  const soUnidade = (d, a) => a && a.abs > 0 && a.abs === d.abs && a.unidade !== d.unidade;
  const un = c.ds.filter((d) => soUnidade(d, o.ds.find((x) => x.nome === d.nome)));
  if (un.length > 1) add("peso", "muda", t(un[0].unidade === "p" ? "ep_mud_para_pontos" : "ep_mud_para_questoes", { n: un.length }));
  c.ds.forEach((d) => {
    const a = o.ds.find((x) => x.nome === d.nome);
    if (!a) { add("nova", "novo", t("ep_mud_nova", { d: d.nome, t: d.topico, p: epPesoTexto(d) })); return; }
    if (epPesoTexto(a) !== epPesoTexto(d) && !(un.length > 1 && soUnidade(d, a))) add("peso", "muda", t("ep_mud_linha", { d: d.nome, a: epPesoTexto(a), b: epPesoTexto(d) }));
    /* o mínimo próprio: a disciplina que entrou num bloco é contada no bloco; a que saiu e ganhou um só dela, aqui também */
    if (!d.grupo && epMinTexto(a.min) !== epMinTexto(d.min)) add("min", !a.min ? "novo" : !d.min ? "sai" : "muda", t("ep_mud_min", { d: d.nome, a: epMinTexto(a.min) || t("ep_atual_sem_min"), b: epMinTexto(d.min) || t("ep_atual_sem_min") }));
  });
  return out;
}
/* quantas disciplinas ficam exatamente como estavam (peso, mínimo e bloco) */
function epIguais(c) {
  const nomeAntes = (g) => { const x = c.grupos.find((y) => y.nome === g); return x ? x.nome0 || x.nome : ""; };
  return c.ds.filter((d) => {
    const a = c.orig.ds.find((x) => x.nome === d.nome);
    return a && epPesoTexto(a) === epPesoTexto(d) && epMinTexto(a.min) === epMinTexto(d.min) && a.grupo === (d.grupo ? nomeAntes(d.grupo) : "");
  }).length;
}

/* a fatia de cada disciplina como o app a calcula (montarPlano), para um texto. É A ÚNICA conta do "vale X%" da janela, e
 * já traz a discursiva feita no mesmo dia (com data própria ela tem o plano dela, e a janela diz que ficou fora): antes o
 * topo dizia 5% e a tabela 4% para a mesma disciplina */
function epFatiasDe(texto) {
  try {
    const r = lerEdital(texto || "");
    /* a tela é da pontuação da OBJETIVA: a fatia dela, também depois que ela passou */
    const pl = montarPlano(r, { fase: 1, hoje: typeof hojeISO === "function" ? hojeISO() : undefined });
    return { fatia: pl.fatia || {}, exata: !!pl.fatiaExata, hibrida: pl.fatiaHibrida || null, discursiva: !!pl.discursiva };
  } catch (e) { return { fatia: {}, exata: false, hibrida: null }; }
}
/* o texto que seria gravado agora (sem gravar) */
function epTextoPrevia() {
  const c = epCtx;
  if (!c || !$("editalTexto")) return "";
  try { return epNovoTexto($("editalTexto").value, c); } catch (e) { return $("editalTexto").value; }
}
/* (19.61.0) "≈" só no que é estimado: no edital misturado com o total da objetiva, as numeradas são exatas */
function epFatiaEstimada(f, nome) {
  if (f.exata) return false;
  if (f.hibrida) return f.hibrida.estimadas.indexOf(nome) >= 0;
  return true;
}

/* =====================================================================
 * TELA 3 — CONFERIR: o que falta, o que muda e o efeito no tempo de estudo. As iguais ficam só na contagem.
 * ===================================================================== */
const EP_LINHAS = 6;      /* mudanças à vista antes do "ver as outras" */
function epPintarConf() {
  const c = epCtx, cx = $("epConf");
  if (!c || !cx) return;
  cx.innerHTML = "";
  const mud = epMudancas(c), faltas = epFaltas(c);
  /* 1. o que impede gravar, com o caminho até o campo */
  if (faltas.length) {
    const f = epEl("div", "ep-cx ep-cx-falta");
    f.append(epEl("b", "", t("ep_falta_tit")));
    faltas.forEach((x, i) => {
      const l = epEl("div", "ep-falta-l");
      l.append(epEl("span", "", x.txt), epBt(t("ep_d_corrigir"), "btn-min btn-cinza", "btnEpFalta_" + i, () => epCorrigir(x.alvo)));
      f.append(l);
    });
    cx.append(f);
  }
  /* 2. o que a leitura estranhou (linha não reconhecida, coluna faltando) — as que deram certo não viram lista */
  const L = c.leitura;
  if (L && (L.avisos.length || L.problemas.length)) {
    const a = epEl("div", "ep-cx ep-cx-aviso"); a.id = "epAvisos";
    a.append(epEl("b", "", t("ep_avisos_tit")));
    L.avisos.forEach((x) => a.append(epEl("p", "", x)));
    L.problemas.forEach((x) => a.append(epEl("p", "", t("ep_iac_linha", { n: x.n }) + ": " + x.msg)));
    cx.append(a);
  }
  const soma = epSomaPontos(c);
  if (c.discursiva === "sim" && soma && c.disc.objetiva > 0 && c.disc.objetiva !== soma)
    cx.append(epEl("p", "ep-cx ep-cx-aviso", t("ep_soma_difere", { s: soma, o: c.disc.objetiva })));
  if (!mud.length) { cx.append(epEl("p", "ep-cx", t(L ? "ep_nada_mudou_lido" : "ep_nada_mudou"))); epRegrasConf(cx); epPe(); return; }
  /* 3. o que muda: a discursiva num cartão, o resto numa linha cada */
  const disc = mud.find((m) => m.tipo === "disc");
  if (disc && c.discursiva === "sim") {
    const d = epEl("div", "ep-cx ep-cx-" + disc.sinal);
    const cab = epEl("div", "ep-disc-cab"), tx = epEl("div", "ep-disc-tx");
    tx.append(epEl("b", "", t("ep_d_tit")), epEl("span", "ep-sinal", t("ep_sinal_" + disc.sinal)));
    cab.append(tx, epBt(t("ep_d_corrigir"), "btn-min btn-cinza", "btnEpConfDisc", () => epCorrigir("disc")));
    d.append(cab, epDiscResumoEl(c.disc));
    cx.append(d);
  }
  const outras = mud.filter((m) => m !== disc || c.discursiva !== "sim");
  if (outras.length) {
    const linha = (m) => { const l = epEl("div", "ep-mud ep-mud-" + m.sinal); l.append(epEl("span", "ep-sinal", t("ep_sinal_" + m.sinal)), epEl("span", "", m.txt)); return l; };
    const g = epEl("div", "ep-muds"); g.id = "epMuds";
    const vista = outras.length > EP_LINHAS + 1 ? outras.slice(0, EP_LINHAS) : outras;
    vista.forEach((m) => g.append(linha(m)));
    if (vista.length < outras.length) {
      const det = epEl("details", "ep-det"), corpo = epEl("div", "ep-muds");
      outras.slice(vista.length).forEach((m) => corpo.append(linha(m)));
      det.append(epEl("summary", "", t("ep_ver_outras", { n: outras.length - vista.length })), corpo);
      g.append(det);
    }
    cx.append(g);
  }
  epRegrasConf(cx);
  /* 4. o efeito no tempo de estudo */
  const ef = epEfeitoEl(c);
  if (ef) cx.append(ef);
  epPe();
}
/* quem muda mais, uma linha cada; o resto somado numa linha; a lista inteira a um toque */
function epEfeitoEl(c) {
  const fa = epFatiasDe($("editalTexto").value).fatia, fb = epFatiasDe(epTextoPrevia()).fatia;
  const todas = c.ds.map((d) => ({ n: epCurta(d.nome), a: fa[d.nome], b: fb[d.nome], dif: (fb[d.nome] || 0) - (fa[d.nome] || 0) }));
  const muda = todas.filter((x) => x.dif).sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif));
  if (!muda.length) return null;
  const pc = (v) => (v == null ? "—" : v + "%");
  const linha = (x) => {
    const l = epEl("div", "ep-ef"), v = epEl("span", "ep-ef-v");
    v.append(epEl("span", "", pc(x.a) + " → "), epEl("b", "", pc(x.b)));
    l.append(epEl("span", "", x.n), v, epEl("span", "ep-ef-d" + (x.dif > 0 ? " ep-sobe" : x.dif < 0 ? " ep-desce" : ""), x.dif > 0 ? "+" + x.dif : x.dif ? String(x.dif) : "="));
    return l;
  };
  const cx = epEl("div", "ep-efeito"); cx.id = "epEfeito";
  cx.append(epEl("div", "ep-ef-tit", t("ep_ef_tit")));
  const fortes = muda.filter((x) => Math.abs(x.dif) >= 3).slice(0, 5);
  let vista = fortes.length ? fortes : muda.slice(0, 3);
  let resto = muda.slice(vista.length);
  if (resto.length === 1) { vista = muda; resto = []; }
  vista.forEach((x) => cx.append(linha(x)));
  if (resto.length) {
    const v = resto.map((x) => Math.abs(x.dif)), de = Math.min(...v), ate = Math.max(...v);
    const sobem = resto.every((x) => x.dif > 0), descem = resto.every((x) => x.dif < 0);
    const l = epEl("div", "ep-ef");
    l.append(epEl("span", "", t("ep_ef_outras", { n: resto.length })), epEl("span", "ep-ef-v", t(sobem ? "ep_ef_ganham" : descem ? "ep_ef_cedem" : "ep_ef_mudam")),
      epEl("span", "ep-ef-d" + (sobem ? " ep-sobe" : descem ? " ep-desce" : ""), de === ate ? String(de) : t("ep_ef_faixa", { a: de, b: ate })));
    /* a linha somada É o que abre: a lista traz só as que ainda não estão à vista */
    const det = epEl("details", "ep-ef-mais"), sm = epEl("summary", "");
    sm.append(l);
    det.append(sm);
    resto.sort((x, y) => y.b - x.b).forEach((x) => det.append(linha(x)));
    cx.append(det);
  }
  return cx;
}
/* volta à tela "ver" com o campo certo aberto */
function epCorrigir(alvo) {
  epCtx.aberto = "";
  epIr("ver");
  if (alvo) epAbrirCampo(alvo, alvo === "disc" ? "epDiscPontos" : "");
  const x = $(alvo === "disc" ? "epDiscCx" : "epVer");
  try { if (x && x.scrollIntoView) x.scrollIntoView({ block: "nearest" }); } catch (e) {}
}

/* fechar a janela: com mudanças não gravadas, pergunta antes (e diz o que cada botão faz) */
async function epFechar() {
  const c = epCtx, dlg = $("dlgEdPontua");
  const n = c ? epMudancas(c).length : 0;
  if (n && !(await uiConfirm(t("ep_sair_conf", { m: epN("ep_n_mud", n) }), { ok: t("ep_sair_ok"), perigo: true }))) return false;
  if (n) try { reg("EDITAL", "pontuação e cortes: fechado sem gravar", n + " mudança(s)"); } catch (e) {}
  try { if (dlg && dlg.open) dlg.close(); } catch (e) {}
  return true;
}

/* (19.64.0) INCLUIR UMA DISCIPLINA pela janela. Pergunta o nome e o primeiro tópico (sugestão: "Conteúdo geral de X");
 * a disciplina entra com peso 3 e pode ganhar número, mínimo e bloco ali mesmo. Só vai para o edital ao Gravar — e a trava
 * de tópicos passa a aceitar exatamente as disciplinas e tópicos incluídos aqui. */
async function epIncluirDisciplina(nomeDado, topicoDado) {
  const c = epCtx;
  if (!c) return false;
  let nome = nomeDado, topico = topicoDado;
  if (nome === undefined) {
    const r = await uiTexto(t("ep_nova_pergunta"), "", { rotulo2: t("ep_nova_pergunta_top"), valor2: "" });
    if (!r) return false;
    nome = r.a; topico = r.b;
  }
  const limpa = (x) => String(x || "").replace(/[|&@#+]/g, " ").replace(/::/g, " ").replace(/\s+/g, " ").trim();
  nome = limpa(nome);
  const k = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (!nome) { epDizer(t("ep_nova_sem_nome")); return false; }
  if (c.ds.some((d) => k(d.nome) === k(nome))) { epDizer(t("ep_nova_existe", { d: nome })); return false; }
  topico = limpa(topico) || t("ep_nova_topico_padrao", { d: nome });
  c.ds.push({ nome, peso: 3, peso0: 3, abs: 0, unidade: (c.ds.find((d) => d.abs > 0) || {}).unidade || "q", grupo: "", min: null, novo: true, topico });
  c.aberto = "d:" + nome;
  epPintarVer();
  epDizer(t("ep_nova_ok", { d: nome, t: topico }));
  try { reg("EDITAL", "pontuação e cortes: disciplina incluída (ainda não gravada)", nome + " · " + topico); } catch (e) {}
  return true;
}

/* ---------------- gravar: só os pesos das linhas "@" e as linhas "&" ---------------- */
/* (19.301.0) a linha "# discursiva" nas linhas do plano: sai a velha, entra a nova depois das linhas "#" do começo. d vazio
 * só tira. Devolve outra lista. */
function epPorDiscursiva(linhas, d) {
  const L = linhas.filter((ln) => !/^\s*#\s*discursiva\s*(\||$)/i.test(ln));
  if (!d) return L;
  let fim = L.findIndex((ln) => /^\s*#/.test(ln));
  while (fim >= 0 && fim + 1 < L.length && /^\s*#/.test(L[fim + 1])) fim++;
  L.splice(fim + 1, 0, edLinhaDiscursiva(d));
  return L;
}
function epNovoTexto(texto, c) {
  const L = String(texto || "").split("\n");
  const pre = [], blocos = [];
  let atual = null;
  L.forEach((ln) => {
    if (/^\s*&/.test(ln)) return;                          /* os "&" antigos saem; os novos são escritos abaixo */
    if (/^\s*@/.test(ln)) { atual = { linhas: [ln] }; blocos.push(atual); return; }
    if (atual) atual.linhas.push(ln); else pre.push(ln);
  });
  const nomeDe = (ln) => { const m = ln.match(/^\s*@\s*(.+?)\s*(?:::|$)/); return m ? m[1].trim() : ""; };
  /* (19.58.0) "| minimo:" na linha "@" sai: o mínimo é escrito abaixo, num bloco "&" só dela */
  blocos.forEach((b) => { b.linhas[0] = b.linhas[0].replace(/\s*\|\s*m[íi]nimo\s*:\s*[^|]*/i, ""); });
  /* (19.64.0) as disciplinas incluídas na janela: "@ Nome :: 3" e o primeiro tópico, no lugar que os blocos mandarem */
  c.ds.filter((d) => d.novo).forEach((d) => blocos.push({ linhas: ["@ " + d.nome + " :: " + (d.peso0 || 3), "+ " + d.topico + " :: 3"] }));
  blocos.forEach((b) => { b.nome = nomeDe(b.linhas[0]); b.d = c.ds.find((d) => d.nome === b.nome) || null; });
  /* o peso: "10q"/"20p" quando o edital diz; senão, o que já estava */
  blocos.forEach((b) => {
    if (!b.d) return;
    const m = b.linhas[0].match(/^\s*@\s*.+?\s*::\s*([^|]*?)(?:\s*::[^|]*)?(?:\s*\|.*)?$/);
    let novo = null;
    if (b.d.abs > 0) novo = String(b.d.abs) + (b.d.unidade === "p" ? "p" : "q");
    /* o número foi tirado nesta janela: volta ao peso de 1 a 5 */
    else if (/^\s*\d+(?:[.,]\d+)?\s*[qp]\s*$/i.test(m ? m[1] : "")) novo = String(b.d.peso || 3);
    /* (19.59.0) o peso de 1 a 5 mudado na janela */
    else if (b.d.peso0 !== undefined && b.d.peso !== b.d.peso0) novo = String(b.d.peso);
    if (novo !== null) b.linhas[0] = edLinhaTrocarPeso(b.linhas[0], novo);
  });
  /* a ordem: primeiro as disciplinas sem mínimo; depois cada grupo (juntas) e cada disciplina com mínimo próprio */
  const comMin = (b) => b.d && (b.d.grupo || b.d.min);
  const fora = blocos.filter((b) => !comMin(b));
  /* (19.56.0) a linha "# discursiva" mora no cabeçalho: sai a velha, entra a nova logo depois do primeiro "#" */
  let preD = pre.filter((ln) => !/^\s*#\s*discursiva\s*(\||$)/i.test(ln));
  if (c.discursiva === "sim" && c.disc && c.disc.pontos > 0 && typeof edLinhaDiscursiva === "function") {
    preD = epPorDiscursiva(preD, Object.assign({}, c.disc, { objetiva: c.disc.objetiva || epSomaPontos(c) }));
  }
  const saida = preD;
  /* (19.307.0) a regra do zero mora na ficha do concurso; sem mudança, a linha fica como está */
  const zerarAntes = ((lerEdital(texto).cfg || {}).ficha || {}).zerar || "";
  fora.forEach((b) => saida.push(...b.linhas));
  const feitos = new Set();
  const minTxt = (m) => (m.tipo === "pct" ? m.valor + "%" : String(m.valor));
  blocos.filter(comMin).forEach((b) => {
    if (feitos.has(b)) return;
    if (b.d.grupo) {
      const g = c.grupos.find((x) => x.nome === b.d.grupo);
      saida.push("& " + b.d.grupo + (g && g.min ? " | minimo: " + minTxt(g.min) : ""));
      blocos.filter((x) => comMin(x) && x.d.grupo === b.d.grupo).forEach((x) => { saida.push(...x.linhas); feitos.add(x); });
    } else {
      saida.push("& " + b.d.nome + " | minimo: " + minTxt(b.d.min));
      saida.push(...b.linhas);
      feitos.add(b);
    }
  });
  const pronto = saida.join("\n").replace(/\n{3,}/g, "\n\n");
  if (c.zerar === undefined || c.zerar === zerarAntes) return pronto;
  return gcFichaGravar(pronto, Object.assign({}, gcFichaDoTexto(pronto), { zerar: c.zerar }));
}

/* (19.59.1) O QUE IMPEDE GRAVAR, dito por nome e com o campo onde se resolve: [{ txt, alvo }]. Vazio = pode gravar. */
function epFaltas(c) {
  if (!c) return [];
  const out = [];
  /* bloco que veio sem mínimo (do edital ou da resposta) é aceito; o que a pessoa criou aqui existe para ter um */
  c.grupos.filter((g) => g.novo && !g.min && c.ds.some((d) => d.grupo === g.nome))
    .forEach((g) => out.push({ txt: t("ep_falta_bloco", { g: g.nome }), alvo: "g:" + g.nome }));
  if (c.discursiva === "sim" && !epDiscVazia(c.disc)) {
    const f = [];
    if (!(c.disc.pontos > 0)) f.push(t("ep_disc_f_pontos"));
    if (!(epObjetivaPontos() > 0)) f.push(t("ep_disc_f_objetiva"));
    if (!c.disc.disciplinas.length) f.push(t("ep_disc_f_disc"));
    if (f.length) out.push({ txt: t("ep_falta_disc", { f: f.join(", ") }), alvo: "disc" });
  }
  return out;
}

function epGravar() {
  const c = epCtx;
  if (!c) return false;
  const recusa = (txt, log) => { epDizer(txt); try { reg("EDITAL", "pontuação e cortes: gravação recusada", log); } catch (e) {} return false; };
  const faltas = epFaltas(c);
  if (faltas.length) return recusa(faltas.map((x) => x.txt).join(" "), faltas.map((x) => x.txt).join(" · "));
  const mud = epMudancas(c);
  if (!mud.length) return recusa(t("ep_nada_mudou"), "nada mudou");
  const antes = $("editalTexto").value;
  const novo = epNovoTexto(antes, c);
  /* a garantia: os tópicos e os ramos são os mesmos, só a ordem das disciplinas pode mudar */
  /* (19.64.0) + exatamente as disciplinas incluídas aqui, com um tópico cada */
  const extra = c.ds.filter((d) => d.novo).length;
  const conta = (tx, mais) => { const r = lerEdital(tx); return (r.disciplinas.length + (mais || 0)) + "|" + (r.disciplinas.reduce((a, d) => a + d.topicos.length + d.topicos.reduce((b, tp) => b + ((tp.ramos || []).length), 0), 0) + (mais || 0)); };
  if (conta(novo) !== conta(antes, extra)) return recusa(t("ep_erro_conta"), "tópicos não batem");
  /* (19.59.0) uma versão anterior no histórico, como na revisão com IA */
  try { if (typeof guardarVersao === "function") guardarVersao("antes de ⚖ Pontuação e cortes", antes); } catch (e) {}
  const id = c.id;
  const dispAntes = typeof edConfLer === "function" ? edConfLer()[id] : undefined;
  epEscrever(novo);
  /* o que a pessoa conferiu e deixou vazio também é resposta ("não tem"): tira o item da conferência */
  try {
    if (typeof edConfDispensar === "function") {
      if (!c.grupos.some((g) => g.min) && !c.ds.some((d) => d.min)) edConfDispensar(id, "corte");
      if (!c.ds.every((d) => d.abs > 0)) edConfDispensar(id, "pesos");
      if (c.discursiva !== "sim" || epDiscVazia(c.disc)) edConfDispensar(id, "discursiva");
    }
  } catch (e) {}
  try { reg("EDITAL", "pontuação e cortes: gravado", mud.length + " mudança(s): " + mud.map((m) => m.txt).join(" · ")); } catch (e) {}
  try { $("dlgEdPontua").close(); } catch (e) {}
  epRepintar();
  try { toastDesfazer(t("ep_gravado", { m: epN("ep_n_mud", mud.length) }), () => epDesfazer(id, antes, novo, dispAntes)); } catch (e) {}
  return true;
}
function epEscrever(texto) { $("editalTexto").value = texto; try { edSalvar(); } catch (e) {} }
function epRepintar() {
  try { if (typeof edRender === "function") edRender(); } catch (e) {}
  try { if (typeof hubPintarAgenda === "function") hubPintarAgenda(); } catch (e) {}
}
/* desfazer: só se o edital ainda está como a gravação o deixou — senão apagaria o que veio depois */
function epDesfazer(id, antes, novo, dispAntes) {
  if (typeof editalAtual !== "undefined" && editalAtual !== id && typeof hubAbrirEdital === "function") hubAbrirEdital(id);
  if ($("editalTexto").value !== novo) { toastMsg(t("ep_desfazer_nao"), 6000); try { reg("EDITAL", "pontuação e cortes: desfazer recusado", "o edital mudou depois"); } catch (e) {} return false; }
  epEscrever(antes);
  try { const v = edConfLer(); if (dispAntes) v[id] = dispAntes; else delete v[id]; localStorage.setItem(ED_CONF_CHAVE, JSON.stringify(v)); } catch (e) {}
  epRepintar();
  toastMsg(t("ep_desfeito"), 4000);
  try { reg("EDITAL", "pontuação e cortes: desfeito", ""); } catch (e) {}
  return true;
}

/* (19.56.0) A REVISÃO COM IA NÃO APAGA OS CORTES. Um plano refeito pela IA (a partir do edital oficial, ou corrigido) pode
 * voltar sem as linhas "&" e sem os "10q" — a IA não recebeu o trecho de pontuação, ou só esqueceu. O que foi cadastrado
 * em "⚖ Pontuação e cortes" é a fonte: se o plano novo não traz cortes (ou números) e o antigo trazia, eles são levados
 * para o novo, disciplina por disciplina (pelo nome). Plano novo que JÁ traz cortes ou números manda — é uma decisão. */
function edManterPontuacao(antigo, novo) {
  const ea = epEstado(antigo), en = epEstado(novo);
  const out = { txt: novo, cortes: false, pesos: false, discursiva: false };
  if (!ea.ds.length || !en.ds.length) return out;
  const k = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const velho = {};
  ea.ds.forEach((d) => { velho[k(d.nome)] = d; });
  if (ea.minimo === "sim" && en.minimo === "nao") {
    en.ds.forEach((d) => { const v = velho[k(d.nome)]; if (v) { d.grupo = v.grupo; d.min = v.min; } });
    en.grupos = ea.grupos.filter((g) => en.ds.some((d) => d.grupo === g.nome)).map((g) => ({ nome: g.nome, min: g.min }));
    if (en.grupos.some((g) => g.min) || en.ds.some((d) => d.min)) { out.cortes = true; }
  }
  if (ea.peso === "sim" && en.peso === "nao" && en.ds.every((d) => velho[k(d.nome)] && velho[k(d.nome)].abs > 0)) {
    en.ds.forEach((d) => { const v = velho[k(d.nome)]; d.abs = v.abs; d.unidade = v.unidade; });
    out.pesos = true;
  }
  /* (19.56.0) a discursiva também: o pedido de revisão não a conhece, então o plano devolvido vem sem a linha
   * "# discursiva" — ela é levada do atual (com as disciplinas que ainda existirem no novo) */
  if (ea.discursiva === "sim" && en.discursiva === "nao" && ea.disc.pontos > 0) {
    const novas = ea.disc.disciplinas.map((n) => (en.ds.find((d) => k(d.nome) === k(n)) || {}).nome).filter(Boolean);
    if (novas.length) { en.disc = Object.assign({}, ea.disc, { disciplinas: novas }); en.discursiva = "sim"; out.discursiva = true; }
  }
  if (out.cortes || out.pesos || out.discursiva) out.txt = epNovoTexto(novo, en);
  return out;
}

/* =====================================================================
 * (19.60.0) MESCLAR UMA RESPOSTA "SÓ PESOS" NO PLANO
 * A resposta tem só "#", "&" e "@" — usada para substituir o plano, apagaria os tópicos e o progresso. Aqui ela é
 * MESCLADA: muda só o peso de cada "@" (pelo nome, sem acento/maiúscula), os blocos e mínimos ("&") e a discursiva; o
 * cabeçalho (data, horas) é do app; disciplina sem par não é criada nem apagada (vai para o aviso). A garantia: o número de
 * disciplinas, tópicos e ramos depois é IGUAL ao de antes — senão nada é devolvido.
 * Devolve { texto, casadas, semPar, faltaram, misto, erro }.
 * ===================================================================== */
function edColarSoPesosResp(txt, atual) {
  const s = String(txt || "");
  if (!s.trim() || /^\s*\+/m.test(s)) return false;
  const r = lerEdital(s);
  if (!r.disciplinas.length || r.disciplinas.some((d) => d.topicos.length)) return false;
  const a = lerEdital(String(atual || ""));
  return a.disciplinas.some((d) => d.topicos.length > 0);
}

function edMesclarPesos(atual, resp) {
  const out = { texto: "", casadas: 0, semPar: [], faltaram: [], misto: false, erro: "" };
  const k = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  const RE = /^\s*@\s*(.+?)\s*::\s*([^|]*?)\s*(\|.*)?$/;
  /* o peso e a escolha de cada disciplina da resposta, como a IA escreveu */
  const daResp = {};
  String(resp || "").split(/\r?\n/).forEach((l) => {
    const m = l.match(RE);
    if (!m) return;
    const suf = String(m[3] || "").replace(/\s*\|\s*m[íi]nimo\s*:\s*[^|]*/i, "").trim();
    const [peso, ...conf] = m[2].split("::").map((x) => x.trim());
    daResp[k(m[1])] = { nome: m[1].trim(), peso, conf: conf.filter(Boolean).join(" :: "), escolha: /escolha\s*:/i.test(suf) ? suf : "" };
  });
  const usadas = new Set();
  const meio = String(atual || "").split(/\r?\n/).map((l) => {
    const m = l.match(RE) || l.replace(ED_SUFIXO_RE, "").match(/^\s*@\s*(.+?)\s*$/);
    if (!m || !/^\s*@/.test(l)) return l;
    const nome = m[1].trim(), x = daResp[k(nome)];
    if (!x || !x.peso) { out.faltaram.push(nome); return l; }
    usadas.add(k(nome));
    out.casadas++;
    /* (19.336.0) só o peso muda: o mínimo e a confiança escritos na linha ficam (saíam sem aviso) */
    const semEsc = x.escolha ? l.replace(/\s*\|\s*escolha\s*:[^|]*/i, "") : l;
    return edLinhaTrocarPeso(semEsc, x.peso, x.conf) + (x.escolha ? " " + x.escolha : "");
  }).join("\n");
  Object.keys(daResp).forEach((kk) => { if (!usadas.has(kk)) out.semPar.push(daResp[kk].nome); });
  /* blocos, mínimos e discursiva: os da resposta, quando ela traz; senão ficam os do plano */
  const en = epEstado(meio), er = epEstado(resp);
  const nomeNoPlano = (n) => { const d = en.ds.find((x) => k(x.nome) === k(n)); return d ? d.nome : ""; };
  const temBlocos = er.grupos.length > 0 || er.ds.some((d) => d.min);
  if (temBlocos) {
    en.ds.forEach((d) => { const r2 = er.ds.find((x) => k(x.nome) === k(d.nome)); d.grupo = r2 ? r2.grupo : ""; d.min = r2 ? r2.min : null; });
    en.grupos = er.grupos.map((g) => ({ nome: g.nome, min: g.min }));
  }
  if (er.discursiva === "sim" && er.disc.pontos > 0) {
    en.disc = Object.assign({}, er.disc, { disciplinas: er.disc.disciplinas.map(nomeNoPlano).filter(Boolean) });
    en.discursiva = "sim";
  }
  let texto = meio;
  try { texto = epNovoTexto(meio, en); } catch (e) { out.erro = String(e && e.message || e); return out; }
  /* a garantia */
  const conta = (tx) => { const r = lerEdital(tx); return r.disciplinas.length + "|" + r.disciplinas.reduce((a, d) => a + d.topicos.length + d.topicos.reduce((b, tp) => b + ((tp.ramos || []).length), 0), 0); };
  if (conta(texto) !== conta(atual)) { out.erro = t("ep_erro_conta"); return out; }
  const rd = lerEdital(texto).disciplinas.filter((d) => !d.inativa);
  const comNum = rd.filter((d) => d.abs > 0).length;
  out.misto = comNum > 0 && comNum < rd.length;
  out.semNumero = out.misto ? rd.filter((d) => !(d.abs > 0)).map((d) => d.nome) : [];
  out.texto = texto;
  return out;
}

/* ---------------- preencher com IA ---------------- */
function epPromptIA() {
  const c = epCtx;
  if (!c) return "";
  return t("ep_ia_pedido", { l: c.ds.map((d) => "- " + d.nome).join("\n") });
}
/* entra na tela "colar" já com o pedido copiado: falta só levar à IA e voltar com a resposta */
function epColarAbrir() {
  epIr("colar");
  $("epIaResp").value = "";
  if ($("epIaConf")) { $("epIaConf").hidden = true; $("epIaConf").innerHTML = ""; }
  epCopiarIA();
  try { if ($("epIaResp").focus) $("epIaResp").focus(); } catch (e) {}
}
function epCopiarIA() {
  const txt = epPromptIA();
  const diz = (ok) => {
    if ($("epCopiadoTit")) $("epCopiadoTit").textContent = t(ok ? "ep_col_copiado" : "ep_col_copie");
    if ($("epCopiadoN")) { $("epCopiadoN").textContent = ok ? "✓" : "1"; $("epCopiadoN").classList.toggle("ep-feito", ok); }
    if ($("btnEpIaCopiar")) cpVestir($("btnEpIaCopiar"), "");
  };
  const copiou = () => { if ($("epPedidoTxt")) $("epPedidoTxt").hidden = true; diz(true); try { toastMsg(t("ep_ia_copiado"), 4000); } catch (e) {} };
  /* o navegador recusou: o pedido aparece selecionado, e a cópia antiga é tentada; se nem ela, a pessoa copia dali */
  const naoDeu = () => {
    const ta = $("epPedidoTxt");
    if (!ta) return;
    ta.value = txt; ta.hidden = false;
    let foi = false;
    try { ta.focus(); ta.select(); foi = !!document.execCommand("copy"); } catch (e) {}
    if (foi) return copiou();
    try { toastMsg(t("ep_col_nao_deu"), 6000); reg("EDITAL", "pontuação e cortes: o navegador não deixou copiar o pedido", ""); } catch (e) {}
  };
  diz(false);
  if ($("epPedidoTxt")) $("epPedidoTxt").hidden = true;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(copiou).catch(naoDeu);
    else naoDeu();
  } catch (e) { naoDeu(); }
  return txt;
}
/* a resposta desta janela ("Disciplina | questões | pontos | mínimo | grupo"), reconhecida em QUALQUER campo de colar do
 * edital: pelo menos metade das linhas tem as barras e começa por uma disciplina do edital (ou "Discursiva") */
function epPareceResposta(txt, atual) {
  const nomes = (lerEdital(atual || "").disciplinas || []).map((d) => d.nome);
  if (!nomes.length) return false;
  const L = String(txt || "").split(/\r?\n/).map((l) => l.replace(/\*\*/g, "").replace(/^[-•*·]\s*/, "").trim()).filter(Boolean);
  const boas = L.filter((l) => {
    if (/^[@#&+]/.test(l)) return false;
    const p = l.split("|");
    return p.length >= 4 && (/^discursiva$/i.test(p[0].trim()) || !!hubIaAcharDisc(p[0], nomes));
  });
  return boas.length > 0 && boas.length * 2 >= L.length;
}
/* colada na revisão do plano, a resposta de pontuação vem para cá, já lida (nada é gravado) */
function epTrazerResposta(txt) {
  if (!epAbrir()) return false;
  epIr("colar");
  $("epIaResp").value = txt;
  epLerIA(txt);
  try { toastMsg(t("ep_trazida"), 6000); reg("EDITAL", "pontuação e cortes: resposta colada na revisão do plano, trazida para cá", ""); } catch (e) {}
  return true;
}
/* e o contrário: o PLANO colado aqui vai para a revisão do plano */
function epLevarPlano(txt) {
  const lido = lerEdital(typeof edConsertarColagem === "function" ? edConsertarColagem(txt).texto : txt);
  if (!lido.disciplinas.length || typeof edRevisaoAbrir !== "function") return false;
  try { $("dlgEdPontua").close(); } catch (e) {}
  edRevisaoAbrir();
  edColarPassos(true);
  edColarIr("colar");
  $("edColarTexto").value = txt;
  edConferirColagem();
  try { toastMsg(t("ep_levada"), 6000); reg("EDITAL", "pontuação e cortes: plano colado aqui, levado para a revisão do plano", lido.disciplinas.length + " disciplinas"); } catch (e) {}
  return true;
}
let epColarEspera = null;
/* ao colar (ou digitar e parar), lê sozinho */
function epColou(jaColou) {
  clearTimeout(epColarEspera);
  epColarEspera = setTimeout(() => {
    const txt = $("epIaResp").value;
    if (!txt.trim()) { $("epIaConf").hidden = true; return; }
    if (!epCtx || epCtx.tela !== "colar") return;
    if (/^\s*@/m.test(txt) && epLevarPlano(txt)) return;
    epLerIA(txt);
  }, jaColou ? 0 : 900);
}
/* lê "Disciplina | questões | pontos | mínimo | grupo" e preenche a tabela (para conferir) */
/* (19.63.0) LER A RESPOSTA DA IA LINHA POR LINHA, dizendo o que cada uma fez — ou por que não deu.
 * Cada linha vira { n, txt, tipo: "ok"|"aviso"|"erro"|"info", msg }: "Linha 3 · Português: 10 questões e 20 pontos — uso
 * os pontos" / "“dez” não é um número". O relatório aparece logo abaixo da caixa colada; os campos que mudaram ficam
 * marcados na tabela. Nada é gravado aqui. */
function epLerIA(txt) {
  const c = epCtx;
  if (!c) return { lidas: 0, avisos: [], linhas: [] };
  const nomes = c.ds.map((d) => d.nome);
  const achar = (x) => hubIaAcharDisc(x, nomes);
  const num = (x) => { const m = String(x || "").match(/(\d+(?:[.,]\d+)?)/); return m ? Number(m[1].replace(",", ".")) : 0; };
  const vazio = (x) => /^\s*(?:-+|—|–|n\/?a|nd|n\.?\s*d\.?|n[ãa]o\s+(?:informa|diz|h[áa])|sem|nenhum|\?)?\s*$/i.test(String(x == null ? "" : x));
  const numOk = (x) => vazio(x) || /^\s*\d+(?:[.,]\d+)?\s*(?:quest(?:[õo]es)?|q|pontos?|pts?|p)?\s*$/i.test(String(x));
  const avisos = [], linhas = [];
  let lidas = 0, comVale = 0, comPontos = 0;
  const minimos = {}, vistas = {};
  const discModulos = [];   /* (19.80.0) "disciplinas: Conhecimentos Específicos" — resolvido depois de ler todas as linhas */
  const rel = (n, txt0, tipo, msg) => linhas.push({ n, txt: txt0, tipo, msg });
  String(txt || "").split(/\r?\n/).forEach((ln0, idx) => {
    const n = idx + 1;
    const ln = ln0.replace(/\*\*/g, "").replace(/^[-•*·]\s*/, "").trim();
    if (!ln) return;
    if (ln.indexOf("|") < 0) { rel(n, ln, "aviso", t("ep_iac_sem_barra")); return; }
    const p = ln.split("|").map((x) => x.trim());
    if (/^disciplina$/i.test(p[0])) { rel(n, ln, "info", t("ep_iac_cabecalho")); return; }
    /* (19.307.0) "Zerar | SIM" / "Zerar | NAO" / "Zerar | NAO DIZ" */
    if (/^(?:zerar|zero|nota zero)\b/i.test(p[0])) {
      const z = gcZerarDe(p[1]);
      if (z) c.zerar = z;
      rel(n, ln, z ? "ok" : "info", t(z === "elimina" ? "ep_zerar_sim" : z ? "ep_zerar_nao" : "ep_zerar_naodiz"));
      lidas++;
      return;
    }
    /* (19.56.0) "Discursiva | pontos | objetiva | mínimo | linhas | corrigida | disciplinas (;)" */
    if (/^discursiva$/i.test(p[0])) {
      const dd = c.disc, prob = [];
      if (num(p[1]) > 0) dd.pontos = num(p[1]); else prob.push(t("ep_iac_d_pontos"));
      if (num(p[2]) > 0) dd.objetiva = num(p[2]); else prob.push(t("ep_iac_d_obj"));
      if (num(p[3]) > 0) dd.minimo = { tipo: "pct", valor: num(p[3]) };
      const ml = String(p[4] || "").match(/(\d+)\D+(\d+)/);
      const m1 = String(p[4] || "").match(/(\d+)/);
      if (ml) dd.linhas = { min: Number(ml[1]), max: Number(ml[2]) };
      else if (m1 && Number(m1[1]) > 0) dd.linhas = { min: 0, max: Number(m1[1]) };   /* (19.80.0) "30" = até 30 linhas */
      if (num(p[5]) > 0) dd.corrigida = num(p[5]);
      const brutos = String(p[6] || "").split(/[;,]/).map((x) => x.trim()).filter((x) => x && !/^-+$/.test(x));
      /* (19.80.0) "todas", "não diz" e o nome de um módulo ("Conhecimentos Específicos") também são respostas: o nome do
       * módulo vira as disciplinas dele (resolvidas no fim, quando todas as linhas já deram o grupo de cada uma) */
      const kd = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (brutos.some((x) => /^todas?\b/i.test(kd(x)))) dd.disciplinas = c.ds.map((d) => d.nome);
      else {
        const naoDiz = brutos.length === 0 || brutos.some((x) => /^n[aã]o\s*diz|^nao informa|^nao especifica/i.test(kd(x)));
        const ds2 = brutos.map(achar).filter(Boolean);
        const modulos = brutos.filter((x) => !achar(x) && !/^n[aã]o/i.test(kd(x)));
        if (ds2.length) dd.disciplinas = ds2;
        if (modulos.length) discModulos.push({ dd, nomes: modulos, prob, n, ln });
        else if (!ds2.length) prob.push(t(naoDiz ? "ep_iac_d_naodiz" : "ep_iac_d_disc"));
      }
      if (dd.pontos > 0) c.discursiva = "sim";
      rel(n, ln, prob.length ? "aviso" : "ok", t("ep_iac_d_ok", { p: dd.pontos || "?", o: dd.objetiva || "?" }) + (prob.length ? " " + t("ep_iac_falta", { l: prob.join("; ") }) : ""));
      lidas++;
      return;
    }
    const d0 = achar(p[0]);
    if (!d0) { rel(n, ln, "erro", t("ep_iac_disc_nao", { d: p[0], l: nomes.map(epCurta).join(", ") })); return; }
    const d = c.ds.find((x) => x.nome === d0);
    const prob = [];
    if (p.length < 5) prob.push(t("ep_iac_colunas", { n: p.length }));
    if (!numOk(p[1])) prob.push(t("ep_iac_num", { x: p[1], c: t("ep_iac_c_q") }));
    if (!numOk(p[2])) prob.push(t("ep_iac_num", { x: p[2], c: t("ep_iac_c_p") }));
    if (vistas[d0]) prob.push(t("ep_iac_repetida"));
    vistas[d0] = true;
    const q = num(p[1]), pt = num(p[2]);
    let oQue;
    if (pt > 0) { d.abs = pt; d.unidade = "p"; comPontos++; comVale++; oQue = q > 0 ? t("ep_iac_qp", { q, p: pt }) : t("ep_iac_p", { p: pt }); }
    else if (q > 0) { d.abs = q; d.unidade = "q"; comVale++; oQue = t("ep_iac_q", { q }); }
    else oQue = t("ep_iac_sem_num");
    const mtx = (p[3] || "").trim();
    let min = null;
    if (/%/.test(mtx) && num(mtx) > 0) min = { tipo: "pct", valor: num(mtx) };
    else if (num(mtx) > 0 && /acert|quest/i.test(mtx)) min = { tipo: "abs", valor: num(mtx) };
    else if (num(mtx) > 0) min = { tipo: "pct", valor: num(mtx) };
    else if (!vazio(mtx)) prob.push(t("ep_iac_min", { x: mtx }));
    let g = (p[4] || "").replace(/^-+$/, "").replace(/[|&@#]/g, "").trim();
    /* (19.80.0) "Conhecimentos Específicos: -" ou "…: 50%": o que vem depois dos dois-pontos é o mínimo, não o nome */
    const mdp = g.match(/^(.*?)\s*:\s*(-+|\d+(?:[.,]\d+)?\s*%?)\s*$/);
    if (mdp && mdp[1].trim()) { g = mdp[1].trim(); if (!min && /\d/.test(mdp[2])) min = { tipo: "pct", valor: num(mdp[2]) }; }
    /* (19.60.1) "Conhecimentos Específicos (50%)": o "(50%)" é o mínimo do bloco, não parte do nome */
    const mg = g.match(/^(.*?)\s*\(\s*(?:m[íi]n(?:imo)?\s*:?\s*)?(\d+(?:[.,]\d+)?)\s*(%|acertos?)?\s*\)\s*$/i);
    if (mg && mg[1].trim()) {
      g = mg[1].trim();
      if (!min) min = mg[3] && /acert/i.test(mg[3]) ? { tipo: "abs", valor: num(mg[2]) } : { tipo: "pct", valor: num(mg[2]) };
    }
    const kg = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    const jaExiste = c.grupos.find((x) => kg(x.nome) === kg(g));
    if (jaExiste) g = jaExiste.nome;
    let ondeMin;
    if (g && !/^(nenhum|n[aã]o|sem)$/i.test(g)) {
      d.grupo = g; d.min = null;
      if (!c.grupos.some((x) => x.nome === g)) c.grupos.push({ nome: g, min: null });
      if (min) minimos[g] = min;
      ondeMin = min ? t("ep_iac_min_bloco", { m: epMinTexto(min), g }) : t("ep_iac_bloco_sem", { g });
    } else { d.grupo = ""; d.min = min; ondeMin = min ? t("ep_iac_min_dela", { m: epMinTexto(min) }) : t("ep_iac_sem_min"); }
    rel(n, ln, prob.length ? "aviso" : "ok", epCurta(d0) + ": " + oQue + "; " + ondeMin + "." + (prob.length ? " " + prob.join(" ") : ""));
    lidas++;
  });
  c.grupos.forEach((g) => { if (minimos[g.nome]) g.min = minimos[g.nome]; });
  /* (19.80.0) a discursiva que "cai em Conhecimentos Específicos": as disciplinas desse grupo; sem grupo com esse nome e
   * com o nome falando em "específic", as disciplinas sem número próprio (as gerais vêm numeradas, as específicas não) */
  discModulos.forEach((x) => {
    const kd = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
    let achadas = [];
    x.nomes.forEach((nm) => {
      const g = c.ds.filter((d) => d.grupo && (kd(d.grupo) === kd(nm) || kd(d.grupo).indexOf(kd(nm)) >= 0 || kd(nm).indexOf(kd(d.grupo)) >= 0));
      if (g.length) achadas = achadas.concat(g.map((d) => d.nome));
      else if (/espec/i.test(kd(nm)) && c.ds.some((d) => d.abs > 0)) achadas = achadas.concat(c.ds.filter((d) => !(d.abs > 0)).map((d) => d.nome));
    });
    achadas = achadas.filter((v, i, a) => a.indexOf(v) === i);
    if (achadas.length) x.dd.disciplinas = (x.dd.disciplinas || []).concat(achadas.filter((v) => (x.dd.disciplinas || []).indexOf(v) < 0));
    else x.prob.push(t("ep_iac_d_naoachou", { l: x.nomes.join(", ") }));
    const r0 = linhas.find((y) => y.n === x.n);
    if (r0) { r0.tipo = x.prob.length ? "aviso" : "ok"; r0.msg = t("ep_iac_d_ok", { p: x.dd.pontos || "?", o: x.dd.objetiva || "?" }) + (achadas.length ? " " + t("ep_iac_d_modulo", { n: achadas.length }) : "") + (x.prob.length ? " " + t("ep_iac_falta", { l: x.prob.join("; ") }) : ""); }
  });
  c.grupos = c.grupos.filter((g) => c.ds.some((x) => x.grupo === g.nome));
  /* questões e pontos misturados não somam: se veio algum em pontos, quem veio só em questões fica sem número */
  if (comPontos && comPontos < comVale) avisos.push(t("ep_ia_av_misto"));
  if (comVale && comVale < c.ds.length) avisos.push(t("ep_ia_av_parcial", { n: comVale, t: c.ds.length, l: c.ds.filter((d) => !(d.abs > 0)).map((d) => d.nome).join(", ") }));
  const semLinha = nomes.filter((x) => !vistas[x]);
  /* resposta só com a discursiva: listar todas as disciplinas não ajuda */
  if (lidas && semLinha.length && semLinha.length < nomes.length) avisos.push(t("ep_iac_sem_linha", { l: semLinha.join(", ") }));
  const mudados = epMudancas(c).length;
  const problemas = linhas.filter((x) => x.tipo === "aviso" || x.tipo === "erro");
  try { reg("EDITAL", "pontuação e cortes: resposta da IA lida", lidas + " linha(s), " + mudados + " mudança(s), " + problemas.length + " com problema" + (problemas.length ? ": " + problemas.map((x) => x.n + " " + x.msg).join(" · ") : "")); } catch (e) {}
  const res = { lidas, avisos, linhas, problemas, mudados };
  if (lidas) { c.leitura = res; c.aberto = ""; epIr("conf"); }
  else epNadaLido(res);
  return res;
}

/* nenhuma linha lida: fica na tela "colar", dizendo por quê e qual é o formato */
function epNadaLido(r) {
  const cx = $("epIaConf");
  if (!cx) return;
  cx.innerHTML = "";
  cx.hidden = false;
  cx.append(epEl("b", "", t("ep_ia_nada")));
  r.problemas.slice(0, 3).forEach((x) => cx.append(epEl("p", "", t("ep_iac_linha", { n: x.n }) + ": " + x.msg)));
  cx.append(epEl("p", "ep-formato", t("ep_iac_formato")));
}

if (typeof document !== "undefined" && document.getElementById && document.getElementById("dlgEdPontua")) {
  const lig = (id, fn) => { const x = document.getElementById(id); if (x) x.onclick = fn; };
  lig("btnEpGravar", () => epGravar());
  lig("btnEpConferir", () => { if (epCtx) { epCtx.leitura = null; epIr("conf"); } });
  lig("btnEpIa", () => epColarAbrir());
  lig("btnEpVoltar", () => epIr("ver"));
  lig("btnEpCancelar", () => epFechar());
  lig("btnEpX", () => epFechar());
  lig("btnEpIaCopiar", () => epCopiarIA());
  lig("btnEpIncluirDisc", () => epIncluirDisciplina());
  lig("btnEpBlocoCriar", () => epCriarBloco());
  lig("btnEpTirarNumeros", () => epTirarNumeros());
  const dlgP = document.getElementById("dlgEdPontua");
  if (dlgP.addEventListener) dlgP.addEventListener("cancel", (ev) => { ev.preventDefault(); epFechar(); });
  const ta = document.getElementById("epIaResp");
  if (ta && ta.addEventListener) { ta.addEventListener("paste", () => epColou(true)); ta.addEventListener("input", (ev) => epColou(!!ev && ev.inputType === "insertFromPaste")); }
}
