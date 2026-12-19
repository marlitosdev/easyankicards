/* =====================================================================
 * DE QUEM É ESTA AGENDA (19.301.0)
 *
 * O RELATO: "o edital da Receita está contextualizado em cima, mas a agenda ainda prioriza a SEFAZ AL. Não deveria mostrar
 * somente assuntos da RFB?" O app fazia o combinado (a agenda tem a lista DELA de editais; o seletor do topo só escolhe o
 * que se olha), mas a tela não dizia nada: o nome no alto era um, os tópicos eram de outro.
 *
 * O QUE ESTE ARQUIVO FAZ:
 *  1. o nome de quem está na agenda (agdNome), usado no botão "⚙ SEFAZ Alagoas · 1 de 4 editais";
 *  2. o AVISO quando o edital aberto no topo está fora da agenda: incluir, ver só ele, ou manter assim;
 *  3. a PERGUNTA depois da prova objetiva de um edital que ainda tem discursiva: ele continua na agenda, e ninguém
 *     perguntava quem entra junto.
 * As três saídas mudam a mesma lista (eac_ag_editais_ocultos), têm "Desfazer" e vão para o registro. O que se respondeu
 * fica em eac_ag_passagens (_fora e "f2:<edital>"), para não perguntar de novo.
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
function agdData(iso) { return String(iso || "").split("-").reverse().join("/"); }
function agdQuando(dias) {
  return dias === 0 ? t("agd_hoje") : dias === 1 ? t("agd_amanha") : t("agd_em_dias", { n: dias });
}
function agdAtivos(hoje) { return editais.filter((e) => edSituacao(e, hoje).grupo !== "encerrado"); }

/* A TROCA, num lugar só: guarda o de antes, aplica, avisa com "Desfazer" e registra.
 * muda(lista) recebe a cópia dos escondidos e devolve a nova; marcar() registra a resposta, e o desfazer a leva junto. */
function agdTrocar(muda, texto, log, marcar) {
  const antes = hubEdOcultosLer().slice();
  const passAntes = JSON.stringify(hubPassagensLer());
  if (marcar) marcar();
  hubEdOcultos = muda(antes.slice());
  hubEdOcultosGravar();
  try { reg("EDITAL", "editais da agenda", log); } catch (e) {}
  hubRender();
  toastDesfazer(texto, () => {
    hubEdOcultos = antes;
    hubEdOcultosGravar();
    try { hubPassagensGravar(JSON.parse(passAntes)); } catch (e) {}
    try { reg("EDITAL", "editais da agenda: desfeito", log); } catch (e) {}
    hubRender();
  });
}
function agdIncluir(e) {
  const k = String(e.id);
  agdTrocar((l) => l.filter((x) => x !== k), t("agd_ok_incluir", { e: agdNome(e) }), "entrou: " + e.nome);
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

/* ------------------------------------------------ o edital do topo está fora da agenda ------- */
/* o que, mudando, faz o aviso voltar: quem está aberto, quem está na agenda e a próxima prova de cada um */
function agdForaSinal(aberto, vis, hoje) {
  return String(aberto.id) + "|" + vis.map((e) => e.id + "@" + edSituacao(e, hoje).prova).sort().join(",");
}
function agdFora(hoje) {
  const aberto = typeof edAberto === "function" ? edAberto() : null;
  if (!aberto || edSituacao(aberto, hoje).grupo === "encerrado") return null;
  const vis = agdAtivos(hoje).filter((e) => hubEdVisivel(e.id));
  /* nenhum visível em andamento: a agenda mostra todos, e o aberto está nela */
  if (!vis.length || vis.some((e) => String(e.id) === String(aberto.id))) return null;
  const sinal = agdForaSinal(aberto, vis, hoje);
  return { aberto, vis, sinal, visto: hubPassagensLer()._fora === sinal };
}

function agdCaixa(id, texto) {
  const cx = document.createElement("div");
  cx.className = "ed-passagem"; cx.id = id;
  cx.setAttribute("role", "status");
  const tx = document.createElement("div");
  tx.className = "ed-passagem-txt"; tx.textContent = texto;
  const ac = document.createElement("div");
  ac.className = "ed-passagem-acoes";
  cx.append(tx, ac);
  return { cx, bt(bid, rot, tip, fn, forte) {
    const b = document.createElement("button");
    b.type = "button"; b.id = bid; b.className = "btn-min" + (forte ? " btn-min-ok" : "");
    b.textContent = rot; b.title = tip || ""; b.onclick = fn;
    ac.append(b);
    return b;
  } };
}

function agdForaEl(hoje) {
  const f = agdFora(hoje);
  if (!f || f.visto) return null;
  const a = agdNome(f.aberto), v = agdNomes(f.vis);
  /* o visível de prova mais próxima decide o conselho */
  const prox = f.vis.map((e) => ({ e, d: edSituacao(e, hoje).dias })).filter((x) => x.d != null).sort((x, y) => x.d - y.d)[0];
  const reta = !!(prox && prox.d <= AGD_RETA_DIAS);
  const K = agdCaixa("agdFora", t("agd_fora", { v, a })
    + (reta ? " " + t("agd_fora_reta", { e: agdNome(prox.e), q: agdQuando(prox.d) }) : ""));
  const manter = () => K.bt("btnAgdManter", t("agd_bt_manter"), t("agd_bt_manter_tip"), () => {
    const P = hubPassagensLer(); P._fora = f.sinal; hubPassagensGravar(P);
    try { reg("EDITAL", "editais da agenda", "mantidos: " + f.vis.map((e) => e.nome).join(", ") + " (aberto: " + f.aberto.nome + ")"); } catch (e) {}
    toastMsg(t("agd_ok_manter", { v }), 4000);
    hubRender();
  }, reta);
  if (reta) manter();
  K.bt("btnAgdIncluir", t("agd_bt_incluir", { e: a }), t("agd_bt_incluir_tip", { e: a }), () => agdIncluir(f.aberto), !reta);
  K.bt("btnAgdSo", t("agd_bt_so", { e: a }), t("agd_bt_so_tip", { e: a }), () => agdSo(f.aberto));
  if (!reta) manter();
  return K.cx;
}

/* ------------------------------------------------ a objetiva passou, a discursiva ainda vem --- */
/* quem pode entrar: os em andamento que estão fora; o aberto no topo primeiro, depois a prova mais próxima, pré-edital no fim */
function agdCandidatos(hoje) {
  const at = typeof edAberto === "function" && edAberto() ? String(edAberto().id) : "";
  const nota = (e) => { const d = edSituacao(e, hoje).dias; return (String(e.id) === at ? -1e6 : 0) + (edEhPrevisto(e) ? 1e6 : 0) + (d == null ? 1e5 : d); };
  return agdAtivos(hoje).filter((e) => !hubEdVisivel(e.id)).sort((a, b) => nota(a) - nota(b));
}
function agdFase(hoje) {
  const P = hubPassagensLer();
  const e = agdAtivos(hoje).find((x) => {
    if (!hubEdVisivel(x.id) || P["f2:" + x.id]) return false;
    return edSituacao(x, hoje).fase === 2;   /* a fase 2 só começa no dia seguinte à objetiva */
  });
  if (!e) return null;
  const cand = agdCandidatos(hoje);
  return cand.length ? { e, s: edSituacao(e, hoje), cand } : null;
}
function agdFaseEl(hoje) {
  const f = agdFase(hoje);
  if (!f) return null;
  const n = agdNome(f.e);
  const K = agdCaixa("agdFase", t("agd_fase", { e: n, d: agdData(f.s.cfg.prova), p: agdData(f.s.prova) }));
  const tratar = () => { const P = hubPassagensLer(); P["f2:" + f.e.id] = { em: hubHoje() }; hubPassagensGravar(P); };
  f.cand.slice(0, 4).forEach((c, i) => {
    const d = edSituacao(c, hoje).dias;
    K.bt("btnAgdFase_" + c.id, t("agd_bt_incluir", { e: agdNome(c) }) + (d != null ? " (" + t("agd_prova", { q: agdQuando(d) }) + ")" : ""),
      t("agd_bt_incluir_tip", { e: agdNome(c) }), () => {
        const k = String(c.id);
        agdTrocar((l) => l.filter((x) => x !== k), t("agd_ok_incluir", { e: agdNome(c) }), "entrou depois da objetiva de " + f.e.nome + ": " + c.nome, tratar);
      }, i === 0);
  });
  K.bt("btnAgdFaseSo", t("agd_bt_manter_so", { e: n }), t("agd_bt_manter_tip"), () => {
    tratar();
    /* quem acabou de dizer "só ela" não precisa do aviso do topo em seguida */
    const fr = agdFora(hoje);
    if (fr) { const P = hubPassagensLer(); P._fora = fr.sinal; hubPassagensGravar(P); }
    try { reg("EDITAL", "editais da agenda", "depois da objetiva, só: " + f.e.nome); } catch (e) {}
    toastMsg(t("agd_ok_manter", { v: n }), 4000);
    hubRender();
  });
  return K.cx;
}

/* UM aviso por vez, do mais urgente ao menos: a passagem (a prova passou), a fase, o edital do topo fora */
function agdAvisoEl() { return hubPassagemAvisoEl() || agdFaseEl() || agdForaEl(); }
