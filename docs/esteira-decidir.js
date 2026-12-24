/* =====================================================================
 * DECIDIR ITEM A ITEM em "Para conferir" (19.318.0)
 *
 * A esteira.js guarda e aplica; aqui mora o que a pessoa usa para DECIDIR uma proposta de vários itens:
 *   estEscolha         a escolha de cada item: "sim" (entra), "nao" (recusado) ou "depois" (fica guardado)
 *   estAbasEl          "Com alerta (6)" / "Sem alerta (57)": o que precisa de olho e o que vai entrar, cada um no seu lugar
 *   estComparaEl       os repetidos lado a lado, linha a linha: Onde, Frente, Resposta, Saiba mais
 *   estBarraPintar     a barra fixa: o que vai acontecer, dito ANTES do botão
 *   estFaixaEl         depois do aceite: o que entrou, onde está o resto e o que fazer com ele
 *
 * REGRAS
 *  1. O item com alerta começa em "depois", nunca em "sim": só entra o que a pessoa viu ou o que não tem alerta.
 *  2. A barra diz o efeito em números, com as mesmas palavras do botão.
 *  3. Nada some: o que não foi aceito nem recusado fica em "Depois" (estAceitar divide a proposta).
 * ===================================================================== */
const EST_COL_MAX = 4;           /* colunas na comparação; com mais cópias, uma embaixo da outra */
let estItAba = {};               /* a aba de itens de cada proposta: "com" | "sem" */
let estFaixa = null;             /* { n, tipo, restos: [ids], nr, id, nao } do último aceite */
let _estConferidas = new Set();  /* propostas já conferidas desde a última pintura completa */
let _estParec = new Map();       /* parecença já calculada, por proposta e item */

/* ---------------- a escolha ---------------- */
function estEscolha(p, it) {
  if (it.impedido) return "depois";     /* não pode entrar: fica guardado, com o motivo */
  const m = estMarc[p.id];
  if (m && it.k in m) return m[it.k];
  return it.marcado ? "sim" : "depois";
}
/* v: "sim" | "nao" | "depois" (true e false valem "sim" e "depois") */
function estMarcar(p, it, v) { (estMarc[p.id] = estMarc[p.id] || {})[it.k] = v === true ? "sim" : v === false ? "depois" : v; }
function estMarcado(p, it) { return estEscolha(p, it) === "sim"; }
function estEscolhidos(p, qual) {
  if (p.itens.length === 1) return !qual || qual === "sim" ? [p.itens[0].k] : [];
  return p.itens.filter((x) => estEscolha(p, x) === (qual || "sim")).map((x) => x.k);
}
function estComAlerta(it) { return (it.avisos || []).length > 0 || !!it.impedido; }
/* ao abrir a proposta, confere o que ainda pode entrar: a barra promete só o que vai mesmo acontecer */
function estConferirItens(p) {
  if (_estConferidas.has(p.id)) return;
  _estConferidas.add(p.id);
  p.itens.forEach((it) => { const imp = estImpedimento(p, it); if (imp) it.impedido = imp; else delete it.impedido; });
}
function estVarios(p) { return p.itens.length > 1 && !estDesenhos[p.tipo]; }
/* a chave do texto conforme o tipo: juntar e manter separados, ou aceitar e recusar */
function estFala(p, ch) { return ch + (p.tipo === "repetido" ? "_r" : ""); }
/* "1 …" ou "{n} …" */
function estN(ch, n, extra) { return t(n === 1 ? ch + "1" : ch, Object.assign({ n }, extra)); }

/* ---------------- por que apareceu e de quem veio ---------------- */
function estPorQueApareceu(p) {
  if (p.motivo) return t("est_motivo", { m: p.motivo });
  if (p.comando === "cartoes.juntarRepetidos") return t("est_pq_repetido");
  if (p.comando === "leis.ligar" && !p.itens.some((x) => (x.avisos || []).some((a) => a.c === "fora_edital"))) return t("est_pq_lei");
  return "";
}
function estDoApp(p) { return !p.autor && p.trabalho === t("est_trab_app"); }
/* o filtro "De quem": o que o app achou sozinho, antes de haver autor registrado, também é dele */
function estDeQuem(p) { try { return estDoApp(p) ? agFiltroChave({ autor: { tipo: "app" } }) : agFiltroChave(p); } catch (e) { return "sem"; } }
function estOrigem(p) { return p.autor ? estAutorRot(p) : estDoApp(p) ? t("ag_app") : ""; }

/* ---------------- a linha da proposta fechada ---------------- */
/* "57 sem alerta" e "6 com alerta" */
function estSelosEl(p) {
  const com = p.itens.filter(estComAlerta).length, sem = p.itens.length - com, L = [];
  if (p.itens.length === 1) return com ? [estEl("span", "esr-aviso", "⚠ " + (p.itens[0].avisos || []).map(estAvisoTxt).join("; "))] : [];
  if (sem) L.push(estEl("span", "esr-selo esr-selo-ok", cnfTem(p) ? "✓ " + estN("cnf_prontos", sem) : t("est_n_sem", { n: sem })));
  if (com) { const s = estEl("span", "esr-aviso", "⚠ " + (cnfTem(p) ? estN("cnf_precisam", com) : t("est_n_com", { n: com }))); s.title = estAvisosResumo(p); L.push(s); }
  return L;
}
/* a proposta de um item só se lê sem abrir: o valor de agora e o que ele vira */
function estPreviaEl(p) {
  const it = p.itens[0], el = estEl("span", "esr-previa");
  if (it.forma === "campo") {
    const um = (x) => estCorta(String(x || "").split("\n").join(" · "), 120);
    el.append(estEl("span", "", um(it.antes) || t("est_sem_dado")), estEl("span", "esr-previa-seta", "→"), estEl("b", "", um(it.depois)));
    return el;
  }
  if (it.forma === "lei" || it.forma === "lugar") { el.append(estEl("span", "", estItemTexto(p, it, 120).replace(/\s*\n\s*/g, " · "))); return el; }
  const c = estBlocos(it.depois)[0];
  el.append(estEl("span", "", estCorta(c && it.forma !== "texto" && it.forma !== "questao" ? cqRevelado(c.card) : it.depois, 160)));
  return el;
}

/* ---------------- os repetidos, lado a lado ---------------- */
/* 0 a 1: quanto as cópias de um grupo se parecem; os menos parecidos vêm primeiro, porque são os que pedem olho */
function estParecenca(p, it) {
  if (it.forma !== "repetido") return 1;
  const ch = p.id + "|" + it.k;
  if (_estParec.has(ch)) return _estParec.get(ch);
  const tk = it.lista.map((x) => { const c = (parseText(String(x.bloco || ""), []).cards[0]) || {}; return [cqTokens(cqRevelado(c)), cqTokens(c.back)]; });
  const v = Math.min(...tk.slice(1).map((x) => (cqJaccard(tk[0][0], x[0]) + (tk[0][1].size && x[1].size ? cqJaccard(tk[0][1], x[1]) : 1)) / 2));
  if (_estParec.size > 3000) _estParec = new Map();
  _estParec.set(ch, v);
  return v;
}
function estLacunas(frente) { return [...String(frente || "").matchAll(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g)].map((m) => m[1]); }
function estComparaEl(it) {
  const P = it.lista.map((x) => lixCartaoPartes(x.bloco)), fim = lixCartaoPartes(it.depois), n = it.lista.length, pilha = n > EST_COL_MAX;
  const g = estEl("div", "esr-cmp " + (pilha ? "esr-cmp-pilha" : "esr-cmp-" + n));
  const tit = (j) => (j ? (n > 2 ? t("est_cmp_lixo_n", { n: j }) : t("est_cmp_lixo")) : t("est_rep_fica"));
  g.append(estEl("div", "esr-cmp-rot", ""));
  it.lista.forEach((x, j) => g.append(estEl("div", "esr-cmp-cab" + (j ? " esr-cmp-lixo" : " esr-cmp-fica"), tit(j))));
  /* bruto(j) = o que se compara; desenha(cel, j) = como aparece */
  const linha = (rot, bruto, desenha, cls) => {
    if (!it.lista.some((x, j) => bruto(j))) return;
    const r = estEl("div", "esr-cmp-rot", rot);
    g.append(r);
    /* na pilha (muitas cópias), as iguais viram uma linha só */
    const iguais = pilha ? it.lista.map((x, j) => j).filter((j) => j && bruto(j) === bruto(0)) : [];
    it.lista.forEach((x, j) => {
      if (iguais.length > 1 && iguais.indexOf(j) > 0) return;
      const c = estEl("div", "esr-cmp-cel" + (cls ? " " + cls : "") + (j ? " esr-cmp-lixo" : " esr-cmp-fica"));
      c.setAttribute("data-rot", iguais.length > 1 && j === iguais[0] ? t("est_cmp_lixo_n", { n: iguais.join(", ") }) : tit(j));
      if (!bruto(j)) c.append(estEl("span", "esr-vazio", "—"));
      else if (j && bruto(j) === bruto(0)) c.append(estEl("span", "esr-vazio", t("est_cmp_igual")));
      else desenha(c, j);
      g.append(c);
    });
    return r;
  };
  linha(t("est_cmp_onde"), (j) => it.lista[j].onde || "", (c, j) => c.append(estOndeEl("esr-cmp-onde", it.lista[j].onde, "span")));
  linha(t("est_frente"), (j) => P[j].frente, (c, j) => lixComLacunas(c, P[j].frente));
  linha(t("est_cmp_resp"), (j) => P[j].verso || estLacunas(P[j].frente).join("; "), (c, j) => {
    if (P[j].verso) { lixComLacunas(c, P[j].verso); return; }
    c.append(estEl("span", "", estLacunas(P[j].frente).join("; ")), " ", estEl("span", "esr-vazio", t("est_cmp_lacuna")));
  });
  const ja = new Set(P[0].extra.split("\n")), novas = fim.extra.split("\n").filter((l) => l.trim() && !ja.has(l));
  const mais = linha(t("est_mais"), (j) => P[j].extra || (!j && novas.length ? " " : ""), (c, j) => {
    if (P[j].extra) c.append(estEl("div", "esr-valor", P[j].extra));
    if (!j && novas.length) { c.append(estEl("div", "esr-cmp-vem", t("est_cmp_vem"))); novas.forEach((l) => c.append(estEl("ins", "esr-linha", l))); }
  }, "esr-cmp-extra");
  /* no celular o "Saiba mais" vem dobrado (é ele que faz a tela ter quilômetros); a linha diz quanto vem do outro */
  if (mais) {
    const b = estBt("", "btn-min esr-cmp-ver", () => { const sim = !g.classList.contains("esr-cmp-aberto"); g.classList.toggle("esr-cmp-aberto", sim); rot(sim); });
    const rot = (sim) => { b.textContent = t(sim ? "est_cmp_esconder" : "est_cmp_mostrar"); b.setAttribute("aria-expanded", sim ? "true" : "false"); };
    rot(false);
    if (novas.length) mais.append(estEl("span", "esr-cmp-vem esr-cmp-qt", estN("est_cmp_vem_n", novas.length)));
    mais.append(b);
  }
  linha(t("est_cmp_tags"), (j) => (P.some((x) => x.tags.join() !== P[0].tags.join()) ? P[j].tags.join(", ") : ""), (c, j) => c.append(estEl("span", "esr-vazio", P[j].tags.join(", "))));
  return g;
}

/* ---------------- a escolha na tela ---------------- */
/* avanca: no "uma por vez", o toque também passa para o próximo item (as setas do teclado só escolhem) */
function estEscolhaEl(p, it, avanca) {
  const cx = estEl("div", "esr-esc");
  cx.setAttribute("role", "radiogroup");
  cx.setAttribute("aria-label", t("est_c_rot"));
  const bts = [["sim", estFala(p, "est_c_sim")], ["nao", estFala(p, "est_c_nao")], ["depois", "est_c_dep"]].map(([v, ch], i) => {
    const b = estBt(t(ch), "btn-min esr-esc-bt", () => { poe(v); if (avanca) avanca(); }, "btnEstIt_" + v + "_" + p.id + "_" + it.k);
    b.setAttribute("role", "radio");
    b.dataset.v = v;
    b.onkeydown = (ev) => {
      const d = ev && (ev.key === "ArrowRight" || ev.key === "ArrowDown") ? 1 : ev && (ev.key === "ArrowLeft" || ev.key === "ArrowUp") ? -1 : 0;
      if (!d) return;
      if (ev.preventDefault) ev.preventDefault();
      if (ev.stopPropagation) ev.stopPropagation();     /* senão a tela "uma por vez" trocaria de decisão */
      const o = bts[(i + d + 3) % 3];
      poe(o.dataset.v); try { o.focus(); } catch (e) {}
    };
    return b;
  });
  const poe = (v) => { estMarcar(p, it, v); pinta(); estPintarPe(); };
  const pinta = () => {
    const v = estEscolha(p, it);
    bts.forEach((b) => { const sim = b.dataset.v === v; b.setAttribute("aria-checked", sim ? "true" : "false"); b.tabIndex = sim ? 0 : -1; b.classList.toggle("esr-esc-sim", sim); });
  };
  pinta();
  cx.append(...bts);
  return cx;
}
/* os itens de uma proposta grande: a aba aberta e a ordem (os menos parecidos primeiro) */
function estPorParecenca(p, L) { return L.map((it, i) => ({ it, i, v: estParecenca(p, it) })).sort((a, b) => a.v - b.v || a.i - b.i).map((x) => x.it); }
function estItensDaAba(p) {
  const com = p.itens.filter(estComAlerta), sem = p.itens.filter((x) => !estComAlerta(x));
  const aba = com.length && sem.length ? (estItAba[p.id] || "com") : com.length ? "com" : "sem";
  return { L: estPorParecenca(p, aba === "com" ? com : sem), aba, com: com.length, sem: sem.length };
}
/* todos, na ordem em que pedem olho: os com alerta e depois os outros ("uma por vez") */
function estItensOrdem(p) { return estPorParecenca(p, p.itens.filter(estComAlerta)).concat(estPorParecenca(p, p.itens.filter((x) => !estComAlerta(x)))); }
function estAbasEl(p, q) {
  const cx = estEl("div", "esr-abas");
  cx.setAttribute("role", "tablist");
  [["com", q.com], ["sem", q.sem]].forEach(([v, n]) => {
    const b = estBt(t((cnfTem(p) ? "cnf_ab_" : "est_ab_") + v, { n }), "btn-min" + (q.aba === v ? " mat-ligado" : ""), () => { estItAba[p.id] = v; delete estMostra[p.id]; estPintarLista(); try { $("btnEstItAba_" + v + "_" + p.id).focus(); } catch (e) {} }, "btnEstItAba_" + v + "_" + p.id);
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", q.aba === v ? "true" : "false");
    if (n) cx.append(b);
  });
  if (p.tipo === "repetido") cx.append(estEl("span", "esr-sutil", t("est_ab_ordem")));
  if (q.aba === "com" && cnfTem(p)) { const b = cnfFracosBt(p); if (b) cx.append(b); }
  return cx;
}

/* ---------------- a barra fixa ---------------- */
/* a proposta que a barra decide: a de vários itens que está aberta na tela. (19.324.0) O tipo que desenha os próprios itens
   também pode usá-la: estDesenhos[tipo].barra(p) → { texto, efeito, botao, pode, aceitar } */
function estNaBarra(p) { return estVarios(p) || !!(estDesenhos[p.tipo] || {}).barra; }
function estDaBarra() {
  if (estAba !== "espera") return null;
  if (estUm) { const p = estFilaUm()[estUmPos]; return p && estNaBarra(p) ? p : null; }
  const L = estVisiveis(), p = L.find((x) => estAbertas.has(x.id) && estNaBarra(x));
  if (!p) return null;
  const g = estGrupo(p), sozinho = L.every((x) => estGrupo(x) === g);
  return sozinho || estGrAbertos.has(g) ? p : null;
}
function estConta(p) {
  const c = { sim: 0, nao: 0, depois: 0, alerta: 0, lixo: 0 };
  p.itens.forEach((it) => { const v = estEscolha(p, it); c[v]++; if (v === "depois" && estComAlerta(it)) c.alerta++; if (v === "sim" && it.lista) c.lixo += it.lista.length - 1; });
  return c;
}
/* o que vai acontecer, antes do toque */
function estEfeito(p, n, lixo) {
  if (!n) return "";
  if (p.tipo === "repetido") return estN("est_ef_fica", n) + " " + estN("est_ef_vai", lixo) + " " + t("est_ef_volta");
  if (p.tipo === "lei") return estN("est_ef_lei", n, { l: ((typeof leiDe === "function" && leiDe((p.dados || {}).lei)) || {}).nome || t("est_ef_alei") }) + " " + t("est_ef_volta");
  return t("est_ef_volta");
}
function estBarraTexto(p, c) {
  const L = [];
  if (c.sim) L.push(estN(estFala(p, "est_bl_sim"), c.sim));
  if (c.nao) L.push(estN(estFala(p, "est_bl_nao"), c.nao));
  if (c.depois) L.push(estN(c.alerta === c.depois ? "est_bl_alerta" : "est_bl_dep", c.depois));
  return L.join(" ");
}
function estBarraBotao(p, c) {
  if (c.sim && c.depois && cnfTem(p) && c.alerta === c.depois) return estN("cnf_bb", c.sim);
  if (c.sim) return c.depois ? t(estFala(p, "est_bb_sim_dep"), { n: c.sim, d: c.depois }) : estN(estFala(p, "est_bb_sim"), c.sim);
  if (c.nao) return c.depois ? t(estFala(p, "est_bb_nao_dep"), { n: c.nao, d: c.depois }) : estN(estFala(p, "est_bb_nao"), c.nao);
  return t(estFala(p, "est_bb_escolha"));
}
function estBarraPintar() {
  const cx = $("estBarra");
  if (!cx) return null;
  const p = estDaBarra();
  cx.innerHTML = "";
  cx.hidden = !p;
  if ($("dlgEsteira") && $("dlgEsteira").classList) $("dlgEsteira").classList.toggle("esr-decidindo", !!p);
  if (!p) return null;
  const ds = estDesenhos[p.tipo], c = ds ? null : estConta(p), tx = estEl("div", "esr-barra-tx");
  const B = ds ? ds.barra(p) : { texto: estBarraTexto(p, c), efeito: estEfeito(p, c.sim, c.lixo), botao: estBarraBotao(p, c), pode: !!(c.sim + c.nao), aceitar: () => estAcaoAceitar([p.id]) };
  tx.setAttribute("aria-live", "polite");
  tx.append(estEl("b", "", B.texto), estEl("span", "esr-sutil", B.efeito));
  const ac = estEl("div", "esr-barra-bts");
  const ok = estBt(B.botao, "btn btn-azul", B.aceitar, "btnEstAc_" + p.id);
  ok.disabled = estOcupado || !B.pode;
  ac.append(ok, estBt(t("est_b_recusar_tudo"), "btn-min", () => estAcaoRecusar([p.id]), "btnEstRec_" + p.id),
    estBt(t(p.adiada ? "est_trazer" : "est_b_depois_tudo"), "btn-min", () => estAcaoAdiar([p.id], !p.adiada), "btnEstDepois_" + p.id));
  cx.append(tx, ac);
  return p;
}

/* ---------------- depois do aceite ---------------- */
function estFaixaGuardar(p, r) {
  estFaixa = r && r.itens && (r.restos.length || r.recusados) ? { n: r.itens, tipo: p.tipo, id: p.id, restos: r.restos.map((x) => x.id), nr: r.restos.reduce((s, x) => s + x.n, 0), nao: r.recusados } : null;
}
function estEntrou(tipo, n) { return estN(tipo === "repetido" ? "est_fx_rep" : tipo === "assunto" ? "est_fx_assunto" : /^cartao_/.test(tipo) ? "est_fx_cartao" : "est_fx_item", n); }
function estFaixaEl(semNao) {
  const f = estFaixa;
  if (!f || estAba !== "espera") return null;
  /* o resto que já foi decidido não conta mais */
  const vivos = f.restos.map(estDe).filter((p) => p && p.estado === "pendente"), nr = vivos.reduce((s, p) => s + p.itens.length, 0);
  const el = estEl("div", "esr-faixa");
  el.setAttribute("role", "status");
  /* semNao: o painel do motivo, logo abaixo, já diz quantos foram recusados */
  el.append(estEl("span", "esr-faixa-tx", ["✓ " + estEntrou(f.tipo, f.n), f.nao && !semNao ? estN(f.tipo === "repetido" ? "est_bl_nao_r" : "est_bl_nao", f.nao) : "", nr ? estN("est_fx_resto", nr) : ""].filter(Boolean).join(" ")));
  if (nr) el.append(estBt(estN("est_fx_conferir", nr), "btn-min btn-min-ok", () => { estFaixa = null; estFiltro = "depois"; estAutor = ""; estUm = false; estAbertas = new Set([vivos[0].id]); estGrAbertos.add("depois"); estPintar(); estRolarPara(vivos[0].id); }, "btnEstFxVer"),
    estBt(estN("est_fx_recusar", nr), "btn-min", () => { const ids = vivos.map((p) => p.id); estFaixa = null; return estAcaoRecusar(ids); }, "btnEstFxRec"));
  el.append(estBt(t("est_desfazer"), "btn-min", () => { const id = f.id; estFaixa = null; return estAcaoDesfazer(id); }, "btnEstFxDes"));
  const x = estBt("✖", "dlg-x", () => { estFaixa = null; estPintarLista(); }, "btnEstFxX");
  x.setAttribute("aria-label", t("help_close"));
  el.insertBefore(x, el.children[1] || null);
  return el;
}

/* ---------------- a frase do alto: "6 decisões: 3 de cartões repetidos, 2 de leis, 1 do edital." ---------------- */
function estFraseResumo(agora) {
  const c = {};
  agora.forEach((p) => { const g = estGrupo(p); c[g] = (c[g] || 0) + 1; });
  const gs = EST_GRUPOS.filter((g) => c[g]);
  const cab = estN("est_rs_n", agora.length);
  return (gs.length === 1 ? cab + " " + t("est_rs_" + gs[0]) : cab + ": " + gs.map((g) => c[g] + " " + t("est_rs_" + g)).join(", ")) + ". " + t(estCopiaFeita ? "est_rs_aceite" : "est_rs_nada");     /* depois do primeiro aceite, "nada mudou ainda" já não é verdade */
}
