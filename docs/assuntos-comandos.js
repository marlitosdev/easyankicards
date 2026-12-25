/* =====================================================================
 * OS PARES REPETIDOS, AVALIADOS POR UM AGENTE (19.324.0)
 *
 * POR QUE EXISTE. Na janela "São o mesmo assunto?" (mesmo-assunto.js) a IA só recebia os nomes dos tópicos, pela área de
 * transferência. O Claude conectado pode mais: lê os pares, consulta o material quando o nome não basta e deixa as escolhas
 * prontas. Quem guarda continua sendo a pessoa.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ asSugestoes, asPares     os pares sem resposta, com o código     │
 * │ assuntos.pares           o comando que lê                        │
 * │ assuntos.avaliar         o comando que propõe                    │
 * │ estDesenhos.assunto      os três botões por par, em Para conferir│
 * │ asPedir, asVer, asChegou o botão da janela e o caminho de volta  │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. O PAR JÁ RESPONDIDO PELA PESSOA NÃO MUDA. Entre propor e aceitar ela pode ter respondido na janela: esse par é pulado.
 *  2. PAR SEM RESPOSTA NÃO É "DIFERENTE": vai para "Depois" e continua na lista.
 *  3. NUNCA NO ACEITE EM LOTE (umaAUma): "mesmo" tira uma linha da agenda.
 *  4. O CÓDIGO DO PAR é o da janela (masCodigo): a lista pode mudar entre ler e avaliar.
 * ===================================================================== */
const AS_MAX = 200;

/* ---------------- os pares ---------------- */
function asSugestoes() {
  const L = (typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).filter((e) => edSituacao(e).grupo !== "encerrado");
  return hubVinculosSugeridos(L);
}
function asPares() { return masMontar(asSugestoes()); }
/* as propostas de avaliação que esperam decisão (também em "Depois") */
function asPendentes() { return typeof estPendentes === "function" ? estPendentes().filter((p) => p.tipo === "assunto") : []; }
/* (s) => a pessoa já respondeu este par? A lista das recusas é lida uma vez só, e não a cada par */
function asQuemRespondeu() { const nao = new Set(vkSugRecusados()); return (s) => vkJaTem(s.a, s.b) || nao.has(masK(s)); }

eacComando("assuntos.pares", {
  titulo: "Ver assuntos parecidos entre editais",
  descricao: "Os pares de tópicos que se repetem entre os editais em andamento e ainda não têm resposta: cada um com o código, os dois lados (edital, disciplina, tópico, subtópicos) e por que o app desconfiou. Avalie cada par e responda com assuntos.avaliar. Quando o nome não bastar, leia o tópico com material.ler.",
  esquema: { type: "object", properties: {
    limite: { type: "integer", minimum: 1, maximum: AS_MAX, description: "quantos pares, no máximo (padrão 100)" } } },
  simular: ({ limite }) => {
    const esp = new Set([].concat(...asPendentes().map((p) => p.itens.map((x) => x.k))));
    /* os sem avaliação primeiro: com muitos pares, a segunda leitura traz os que faltam */
    const T = asPares(), falta = T.filter((x) => !esp.has(x.k)), L = falta.concat(T.filter((x) => esp.has(x.k)));
    const lado = (l) => ({ edital: l.edNome, disciplina: l.disciplina, topico: l.topico, subtopicos: (l.ramos || []).slice(0, MAS_RAMOS) });
    return { total: T.length, faltaAvaliar: falta.length, criterio: t("mas_criterio"),
      pares: L.slice(0, limite || 100).map((x) => ({ codigo: x.cod, a: lado(x.s.de), b: lado(x.s.para), porqueSugeriu: masMotivo(x.s), jaAvaliado: esp.has(x.k) })) };
  },
});

/* ---------------- a avaliação ---------------- */
/* o item em uma linha; é por ela que uma recusa reconhece a mesma resposta */
function asTexto(s, r) { const l = (x) => x.edNome + ": " + x.topico; return l(s.de) + " ↔ " + l(s.para) + " = " + (r ? t("mas_r_" + r) : "?"); }
eacComando("assuntos.avaliar", {
  titulo: "Propor quais assuntos se repetem",
  descricao: "Propõe a resposta de cada par de assuntos.pares. 'mesmo': estudar um cobre o outro inteiro, e os dois viram uma linha só na agenda; 'parte': há base comum, mas um cobra algo que o outro não cobra; 'diferente': só o nome ou a lei coincide. Na dúvida, 'parte'. O motivo é lido pela pessoa antes de decidir.",
  altera: true, tipo: "assunto", umaAUma: true,
  esquema: { type: "object", required: ["pares"], properties: {
    pares: { type: "array", maxItems: AS_MAX, description: "um item por par", items: { type: "object", required: ["codigo", "resposta", "motivo"], properties: {
      codigo: { type: "string", maxLength: 12, description: "o código que assuntos.pares devolveu" },
      resposta: { type: "string", enum: MAS_RESP },
      motivo: { type: "string", maxLength: 240, description: "por quê, em até 15 palavras" } } } } } },
  simular: ({ pares }) => {
    const por = new Map(asPares().map((x) => [x.cod, x])), itens = [], fora = [], visto = new Map();
    pares.forEach((g) => {
      const cod = String(g.codigo).trim().toUpperCase(), x = por.get(cod);
      if (!x) { fora.push(cod); return; }
      if (visto.has(cod)) { if (visto.get(cod) !== g.resposta) throw new Error(t("as_duas", { c: cod })); return; }
      visto.set(cod, g.resposta);
      const s = { a: x.s.a, b: x.s.b, de: x.s.de, para: x.s.para, motivo: x.s.motivo, lei: x.s.lei };
      itens.push({ k: x.k, forma: "assunto", s, r: g.resposta, iaR: g.resposta, por: String(g.motivo).replace(/\s+/g, " ").trim(), antes: "", depois: asTexto(s, g.resposta),
        avisos: g.resposta === "mesmo" && x.s.motivo === "lei" ? [{ c: "mesma_lei" }] : [], marcado: true });
    });
    const conta = (r) => itens.filter((x) => x.r === r).length;
    const resumo = { pares: itens.length, mesmo: conta("mesmo"), parte: conta("parte"), diferente: conta("diferente"), semAvaliar: por.size - itens.length };
    const detalhes = fora.length ? { codigosDesconhecidos: fora } : null;
    if (!itens.length) return { recusa: t("as_nenhum", { l: fora.slice(0, 8).join(", ") }), resumo };
    return { resumo, detalhes, planos: [{ titulo: t(itens.length === 1 ? "as_tit1" : "as_tit", { n: itens.length }), onde: "", itens }] };
  },
  conferir: (p, it) => {
    const tem = new Set((typeof editais !== "undefined" && Array.isArray(editais) ? editais : []).map((e) => String(e.id)));
    return tem.has(String(it.s.de.ed)) && tem.has(String(it.s.para.ed)) ? "" : "sem_edital";
  },
  aplicar: (p, itens) => {
    const ja = asQuemRespondeu(), vale = itens.filter((it) => it.r && !ja(it.s)), liga = [], nega = [];
    vale.forEach((it) => {
      if (it.r === "diferente") nega.push(it.s);
      else liga.push(Object.assign({}, it.s, { parte: it.r === "parte", ia: it.r === it.iaR, por: it.r === it.iaR ? it.por : "" }));
    });
    vkSugConfirmar(liga, nega);
    try { reg("VINC", "avaliação do agente guardada", liga.length + " ligado(s) (" + liga.filter((x) => x.parte).length + " em parte) · " + nega.length + " recusado(s) · " + (itens.length - vale.length) + " já respondido(s) antes · mudados pela pessoa: " + vale.filter((it) => it.r !== it.iaR).length); } catch (e) {}
    try { hubPintarAgenda(); } catch (e) {}
    const par = (x) => ({ a: x.a, b: x.b });
    return { liga: liga.map(par), nega: nega.map(par) };
  },
  desfazer: (p) => {
    vkApagarPares(p.recibo.liga);
    vkSugRecusarVoltar(p.recibo.nega);
    try { hubPintarAgenda(); } catch (e) {}
    return { ok: true };
  },
});

/* ---------------- em Para conferir ---------------- */
/* a pessoa troca a resposta de um par; tocar de novo na mesma tira a resposta */
async function asResponder(id, k, r) {
  const foi = await estMudar((lista) => {
    const p = lista.find((x) => x.id === id), it = p && p.estado === "pendente" && p.itens.find((x) => x.k === k);
    if (!it) return false;
    if (!it.original) it.original = it.depois;     /* o que o agente mandou: é por ele que a recusa reconhece o item */
    it.r = it.r === r ? "" : r;
    it.depois = asTexto(it.s, it.r); it.ajustado = it.r !== it.iaR; it.avisos = [];
    return true;
  });
  const p = estDe(id), i = p ? p.itens.findIndex((x) => x.k === k) : -1;
  if (i >= 0) { const e = (c) => $("as" + c + "_" + id + "_" + i); asPinta(p, p.itens[i], e("Rs"), e("Pq"), e("Av")); }
  estBarraPintar();
  return foi;
}
function asConta(p) {
  const c = { mesmo: 0, parte: 0, diferente: 0, sem: 0, ja: 0 }, ja = asQuemRespondeu();
  p.itens.forEach((it) => { if (ja(it.s)) c.ja++; else if (!estImpedimento(p, it)) c[it.r || "sem"]++; });
  c.n = c.mesmo + c.parte + c.diferente;
  return c;
}
/* o par como está agora: o botão da resposta, o motivo (ou a opinião do agente, quando a pessoa marcou outra) e o alerta */
function asPinta(p, it, rs, pq, av) {
  if (rs) Array.from(rs.children).forEach((b, i) => {
    const sim = it.r === MAS_RESP[i];
    b.className = "mas-r mas-r-" + MAS_RESP[i] + (sim ? " mas-r-sim" : "");
    b.setAttribute("aria-pressed", sim ? "true" : "false");
  });
  if (pq) pq.textContent = it.r === it.iaR ? it.por : t("as_diria", { a: (p.autor && p.autor.nome) || "IA", r: t("mas_r_" + it.iaR), p: it.por });
  if (av) { av.hidden = !(it.avisos || []).length; av.textContent = av.hidden ? "" : "⚠ " + it.avisos.map(estAvisoTxt).join("; "); }
}
estDesenhos.assunto = {
  texto: (p) => p.itens.map((it) => it.depois + (it.por ? " (" + it.por + ")" : "")).join("\n   "),
  corpo: (p, it) => {
    const i = p.itens.indexOf(it), li = masEl("div", "mas-par as-par"), pq = masEl("div", "mas-pq"), av = masEl("div", "mas-pq esr-aviso");
    const espera = p.estado === "pendente", nao = !espera ? "" : asQuemRespondeu()(it.s) ? t("as_ja_este") : (estImpedimento(p, it) && t("est_imp_" + estImpedimento(p, it)));
    let meio;
    if (espera && !nao) {
      meio = masEl("div", "mas-rs");
      meio.setAttribute("role", "group");
      meio.setAttribute("aria-label", it.s.de.topico + " ↔ " + it.s.para.topico);
      MAS_RESP.forEach((r) => meio.append(masBt(t("mas_r_" + r), "mas-r", () => asResponder(p.id, it.k, r), "btnAs_" + p.id + "_" + i + "_" + r)));
      meio.id = "asRs_" + p.id + "_" + i; pq.id = "asPq_" + p.id + "_" + i; av.id = "asAv_" + p.id + "_" + i;
    } else meio = masEl("span", "esr-selo", nao || t(it.r ? "mas_r_" + it.r : "as_sem_este"));
    li.append(masLadoEl(it.s.de), masLadoEl(it.s.para), meio, pq);
    if (espera && !nao) li.append(av);
    asPinta(p, it, espera && !nao ? meio : null, pq, av);
    return li;
  },
  /* fechada; aberta, quem decide é a barra fixa */
  acoes: (p, cx) => cx.append(estBt(t("est_conferir"), "btn-min btn-min-ok", () => { estGrAbertos.add(estGrupo(p)); estAbrirProp(p.id); }, "btnEstVer_" + p.id)),
  /* com todos já respondidos na janela, só resta tirar a avaliação da lista */
  barra: (p) => {
    const c = asConta(p);
    return { texto: masFrase(c) || t("as_nada"), efeito: [c.sem ? estN("as_sem", c.sem) : "", c.ja ? estN("as_ja", c.ja) : "", c.n ? t("est_ef_volta") : ""].filter(Boolean).join(" "),
      botao: c.n ? estN("mas_guardar", c.n) : t(c.ja ? "as_tirar" : "mas_guardar_nada"), pode: !!(c.n + c.ja), aceitar: () => asGuardar(p.id) };
  },
};
/* os com resposta entram; os sem resposta ficam em "Depois"; o já respondido na janela sai junto, sem mudar nada */
async function asGuardar(id) {
  await estCarregar();     /* a última troca de resposta pode ainda estar sendo gravada */
  const p = estDe(id);
  if (!p) return null;
  const ja = asQuemRespondeu();
  p.itens.forEach((it) => estMarcar(p, it, it.r || ja(it.s) ? "sim" : "depois"));
  return estAcaoAceitar([id]);
}

/* ---------------- na janela ---------------- */
/* o que a caixa da IA da janela mostra: { p, n } = a avaliação que espera, com quantos pares ainda sem resposta */
function asNaJanela() {
  const L = asPendentes().map((p) => ({ p, n: p.itens.length - asConta(p).ja })).filter((x) => x.n);
  return L.find((x) => !x.p.adiada) || L[0] || null;
}
async function asPedir() {
  const est = pmEstadoAgora();
  /* (19.331.0) já preparado, só fechado: o botão da mensagem abre o Claude com o pedido escrito */
  if (est !== "conectado" && (!cncJaViu() || cncPasso1() !== "ligado")) {
    try { reg("VINC", "pedir ao Claude: sem conexão", est); } catch (e) {}
    masDizer(t("as_conecte"), "atencao"); masMsg.espera = "conexao";
    cncAbrir();
    return false;
  }
  const txt = estN("as_pedido", masItens.length), foi = await relCopiar(txt, "", "");
  masDizer(t(foi ? "as_copiou" : "mas_copie_mao"), foi ? "ok" : "atencao");
  masMsg.espera = "resposta";     /* o aviso sai quando as respostas chegam */
  masMsg.claude = txt; masPintarMsg();
  try { reg("VINC", "pedir ao Claude: pedido copiado", masItens.length + " par(es)" + (foi ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return foi;
}
/* da janela para as avaliações que chegaram */
async function asVer() {
  const x = asNaJanela();
  if (!x) return false;
  $("dlgMesmoAssunto").close();
  await estAbrir();
  estGrAbertos.add(estGrupo(x.p));
  estAbrirProp(x.p.id);
  return true;
}
/* chegou avaliação, ou o Claude conectou, com a janela aberta: a caixa da IA se atualiza (sem apagar a resposta que está sendo colada) */
function asChegou() {
  const d = $("dlgMesmoAssunto");
  if (!d || !d.open || masColando) return;
  const e = masMsg && masMsg.espera;
  if ((e === "resposta" && asNaJanela()) || (e === "conexao" && pmEstadoAgora() === "conectado")) masDizer("");
  masPintarIa();
}
