/* =====================================================================
 * DE QUEM É ESTA AGENDA, E O QUE ACONTECE AO ABRIR OUTRO EDITAL (19.301.0, refeito na 19.302.0)
 *
 * O RELATO: "o edital da Receita está contextualizado em cima, mas a agenda ainda prioriza a SEFAZ AL". A agenda tem a
 * lista DELA de editais; o seletor do topo só escolhe o que se olha. A 19.301.0 disse isso numa faixa com três botões no
 * alto da agenda, e a resposta foi: "mais uma linha para ficar ainda mais poluído", com cores que não se distinguem;
 * "esta decisão deve ocorrer ao tentar selecionar outro edital. O usuário deve ser alertado o que ocorre se mudar".
 *
 * COMO FICOU:
 *  1. o título diz de quem é a agenda ("Agenda da semana · SEFAZ Alagoas"); nenhuma faixa;
 *  2. escolher no topo (ou na lista) um edital que está FORA da agenda abre uma janela com três saídas, cada uma com o que
 *     muda: só consultar, estudar os dois, trocar a agenda. Cancelar não abre nada;
 *  3. (19.305.0) quem entra na agenda se escolhe no menu do edital, no topo da aba (foco-do-dia.js).
 * Medido com a base real: abrir, incluir e trocar não mudam o plano de nenhum edital (texto, horas, semanas, progresso);
 * mudam só a lista da agenda (eac_ag_editais_ocultos) e, com ela, a soma de horas da semana.
 * "Não perguntar de novo" fica em eac_ag_passagens (_fora, por edital) e vale enquanto a agenda e as provas forem as mesmas.
 * ===================================================================== */

/* a 15 dias ou menos da prova, o conselho se inverte: manter o foco em quem está na agenda */
const AGD_RETA_DIAS = 15;

/* "Receita Federal - Auditor Fiscal" → "Receita Federal"; dois cargos do mesmo concurso ficam com o nome inteiro */
function agdNome(e) {
  const cheio = (e && e.nome) || t("ed_sem_nome");
  const curto = (x) => edNomeCurtoConcurso((x && x.nome) || "");
  const c = curto(e);
  if (!c) return cheio;
  const iguais = (typeof editais !== "undefined" && Array.isArray(editais) ? editais : [])
    .filter((x) => x && edSituacao(x).grupo !== "encerrado" && curto(x) === c).length;
  return iguais > 1 ? cheio : c;
}
function agdNomes(lista) {
  const n = (lista || []).map(agdNome);
  return n.length < 2 ? (n[0] || "") : n.slice(0, -1).join(", ") + " " + t("agd_e") + " " + n[n.length - 1];
}
function agdQuando(dias) {
  return dias === 0 ? t("agd_hoje") : dias === 1 ? t("agd_amanha") : t("agd_em_dias", { n: dias });
}
function agdAtivos(hoje) { return editais.filter((e) => edSituacao(e, hoje).grupo !== "encerrado"); }

/* A TROCA, num lugar só: guarda o de antes, aplica, avisa com "Desfazer" e registra.
 * muda(lista) recebe a cópia dos escondidos e devolve a nova. */
function agdTrocar(muda, texto, log) {
  const antes = hubEdOcultosLer().slice();
  hubEdOcultos = muda(antes.slice());
  hubEdOcultosGravar();
  try { reg("EDITAL", "editais da agenda", log); } catch (e) {}
  hubRender();
  toastDesfazer(texto, () => {
    hubEdOcultos = antes;
    hubEdOcultosGravar();
    try { reg("EDITAL", "editais da agenda: desfeito", log); } catch (e) {}
    hubRender();
  });
}
function agdIncluir(e) {
  const k = String(e.id);
  agdTrocar((l) => l.filter((x) => x !== k), t("agd_ok_incluir", { e: agdNome(e) }), "entrou: " + e.nome);
}
/* (19.305.0) tirar pelo menu do edital: com aviso e "Desfazer", como as outras trocas */
function agdTirar(e) {
  const k = String(e.id);
  agdTrocar((l) => (l.indexOf(k) < 0 ? l.concat(k) : l), t("agd_ok_tirar", { e: agdNome(e) }), "saiu: " + e.nome);
}
function agdSo(e) {
  const k = String(e.id);
  /* só os em andamento são escondidos: o encerrado já não aparece, e escondê-lo mudaria a passagem de bastão */
  agdTrocar((l) => {
    const n = l.filter((x) => x !== k);
    agdAtivos().forEach((x) => { const i = String(x.id); if (i !== k && n.indexOf(i) < 0) n.push(i); });
    return n;
  }, t("agd_ok_so", { e: agdNome(e) }), "só: " + e.nome);
}

/* ------------------------------------------------ o edital está fora da agenda ---------------- */
/* o que, mudando, faz a pergunta voltar: quem está na agenda e a próxima prova de cada um */
function agdForaSinal(vis, hoje) {
  return vis.map((e) => e.id + "@" + edSituacao(e, hoje).prova).sort().join(",");
}
function agdDispensas() { const f = hubPassagensLer()._fora; return f && typeof f === "object" ? f : {}; }
/* o edital (sem dizer qual: o aberto) está fora da agenda? { e, vis, sinal, visto } ou null */
function agdFora(hoje, qual) {
  const e = qual || (typeof edAberto === "function" ? edAberto() : null);
  if (!e || edSituacao(e, hoje).grupo === "encerrado") return null;
  const vis = agdAtivos(hoje).filter((x) => hubEdVisivel(x.id));
  /* nenhum visível em andamento: a agenda mostra todos, e este está nela */
  if (!vis.length || vis.some((x) => String(x.id) === String(e.id))) return null;
  const sinal = agdForaSinal(vis, hoje);
  return { e, vis, sinal, visto: agdDispensas()[e.id] === sinal };
}

/* AS HORAS QUE A AGENDA PEDE com estes editais: as de cada um (ou a meta/o ritmo em uso), como hubPintarAgenda soma */
function agdHoras(lista) {
  let min = 0;
  /* (19.341.0) com horários por dia a semana é a mesma, com quantos editais for: eles é que a dividem */
  try { const g = hrTotalMin(); if (g !== null) return horasTexto(g); min = hubMinEmUso(); } catch (e) { min = 0; }
  return horasTexto(lista.reduce((s, e) => s + (min || edHorasDaFase(lerEdital(e.texto || "").cfg) * 60), 0));
}
/* o edital de prova mais próxima entre os da agenda, e se ela está na reta final */
function agdProx(vis, hoje) {
  const p = vis.map((e) => ({ e, d: edSituacao(e, hoje).dias })).filter((x) => x.d != null).sort((x, y) => x.d - y.d)[0];
  return p ? { e: p.e, d: p.d, reta: p.d <= AGD_RETA_DIAS } : null;
}
/* as três saídas, com o que cada uma muda (sem tela: é o que o teste confere) */
function agdSaidas(f, hoje) {
  const a = agdNome(f.e), v = agdNomes(f.vis), px = agdProx(f.vis, hoje);
  let ritmo = "";
  try { const r = hubRitmoReal(); if (r.semanas >= 2 && r.ref > 0) ritmo = " " + t("agd_op_ritmo", { r: horasTexto(r.ref) }); } catch (e) {}
  return [
    { k: "ver", tit: t("agd_op_ver"), tx: t("agd_op_ver_tx", { a, v }), bom: !!(px && px.reta) },
    { k: "incluir", tit: t("agd_op_incluir"), tx: t("agd_op_incluir_tx", { a, v, h: agdHoras(f.vis.concat([f.e])), h0: agdHoras(f.vis) }) + ritmo },
    { k: "so", tit: t("agd_op_so", { a }), tx: t("agd_op_so_tx", { a, v, h: agdHoras([f.e]) }),
      alerta: px && px.reta ? t("agd_op_so_alerta", { e: agdNome(px.e), q: agdQuando(px.d) }) : "" },
  ];
}

/* ABRIR UM EDITAL escolhido pela pessoa. Dentro da agenda (ou encerrado, ou já dispensada a pergunta): abre direto. */
function agdAbrir(id) {
  const e = editais.find((x) => String(x.id) === String(id));
  if (!e) return null;
  const aberto = edAberto();
  if (aberto && String(aberto.id) === String(id)) { hubAbrirEdital(id); return "aberto"; }
  const f = agdFora(null, e);
  if (!f) { agdIrPara(e); return "aberto"; }
  if (f.visto) { agdFazer("ver", f); return "consulta"; }
  agdPerguntar(f);
  return "pergunta";
}
/* (19.95.0) escolher um edital com a Agenda à vista não mudaria nada na tela: vai para o Plano dele */
function agdIrPara(e) {
  if (edAbaAtual === "agenda") edAbaAtual = "plano";
  hubAbrirEdital(e.id);
}
function agdFazer(k, f, lembrar) {
  const jaAberto = edAberto() && String(edAberto().id) === String(f.e.id);
  if (k === "ver") {
    if (lembrar) { const P = hubPassagensLer(); P._fora = Object.assign({}, agdDispensas(), { [f.e.id]: f.sinal }); hubPassagensGravar(P); }
    if (!jaAberto) agdIrPara(f.e);
    try { reg("EDITAL", "editais da agenda", "só consulta: " + f.e.nome + " · a agenda segue com " + f.vis.map((x) => x.nome).join(", ") + (lembrar ? " · sem perguntar de novo" : "")); } catch (e) {}
    toastMsg(t("agd_ok_ver", { a: agdNome(f.e), v: agdNomes(f.vis) }), 5000);
    return;
  }
  /* quem mexeu na agenda quer ver a agenda */
  edAbaAtual = "agenda";
  if (!jaAberto) hubAbrirEdital(f.e.id);
  if (k === "so") agdSo(f.e); else agdIncluir(f.e);
}

function agdPerguntar(f, hoje) {
  const cx = document.getElementById("agdTrocaCorpo");
  if (!cx) return false;
  const jaAberto = edAberto() && String(edAberto().id) === String(f.e.id);
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const px = agdProx(f.vis, hoje), a = agdNome(f.e), v = agdNomes(f.vis);
  document.getElementById("agdTrocaTit").textContent = t(jaAberto ? "agd_tit_aberto" : "agd_tit", { a });
  cx.innerHTML = "";
  cx.append(el("p", "agd-lead", t("agd_lead", { v, a }) + (px ? " " + t("agd_lead_prova", { e: agdNome(px.e), q: agdQuando(px.d) }) : "")));
  const fechar = () => { const d = document.getElementById("dlgAgdTroca"); if (d) d.close(); };
  const ck = document.createElement("input");
  ck.type = "checkbox"; ck.id = "agdNaoPerguntar";
  agdSaidas(f, hoje).forEach((o) => {
    const b = el("button", "agd-op" + (o.bom ? " agd-op-bom" : ""));
    b.type = "button"; b.id = "btnAgdOp_" + o.k;
    const l1 = el("span", "agd-op-tit", o.tit);
    if (o.bom) l1.append(el("span", "agd-op-selo", t("agd_recomendado")));
    b.append(l1, el("span", "agd-op-tx", o.tx));
    if (o.alerta) b.append(el("span", "agd-op-alerta", "⚠ " + o.alerta));
    b.onclick = () => { fechar(); agdFazer(o.k, f, o.k === "ver" && ck.checked); };
    cx.append(b);
  });
  cx.append(el("p", "agd-garantia", t("agd_garantia")));
  if (!jaAberto) { const lb = el("label", "agd-lembrar"); lb.append(ck, el("span", "", t("agd_nao_perguntar", { a }))); cx.append(lb); }
  const outros = document.getElementById("btnAgdOutros");
  if (outros) { outros.hidden = !jaAberto; outros.onclick = () => { fechar(); fdTrocaAbrir(true); }; }
  const canc = document.getElementById("btnAgdCancelar");
  if (canc) canc.onclick = fechar;
  try { reg("EDITAL", "abrir edital fora da agenda: perguntado", f.e.nome + " · na agenda: " + f.vis.map((x) => x.nome).join(", ")); } catch (e) {}
  abrirModal("dlgAgdTroca");
  return true;
}
