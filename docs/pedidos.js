/* =====================================================================
 * PEDIR À IA — a fila de pedidos (19.325.0)
 *
 * POR QUE EXISTE. O app não consegue começar uma conversa no Claude: quem começa é sempre ele. Em vez de deixá-lo parado
 * esperando, a pessoa junta os pedidos aqui e manda fazer todos com um comando só. O app prepara cada um (edital, tópico, o
 * que já existe, o que foi recusado); o agente pega um por vez, entrega as propostas e para quando a fila acaba.
 *
 * O CAMINHO
 *   a pessoa pede ──▶ fila ──pedidos.proximo──▶ fazendo ──pedidos.concluir──▶ pronto ──▶ Para conferir
 *                       ▲                          │
 *                       └──── a conversa fechou ───┘   (o que já foi entregue continua em Para conferir)
 *
 * PELO GEMINI (19.330.0). A mesma lista, sem copiar nada: os pedidos com via: "gemini" são feitos aqui dentro (pedir-gemini.js),
 * no computador e no celular. Quem escolhe entre Gemini, Claude e copiar e colar é a pessoa (jeito-ia.js).
 *
 * PEDIDO FEITO NA CONVERSA DO AGENTE. É o mesmo caminho: pedidos.criar põe na fila com as palavras da pessoa, já entrega o
 * contexto e o agente segue dali. O pedido, o andamento e a resposta aparecem na mesma lista. pedidos.listar mostra a fila e
 * as sugestões da tela, e cada sugestão pode ser pedida de lá pelo código.
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pdLer, pdGravar, pdMudar   a fila guardada                       │
 * │ pdEstado, pdProps, pdConta em que pé está cada pedido            │
 * │ pdEntender                 o texto livre → o que o app entendeu  │
 * │ pdSugestoes, pdAdicionar   pedir                                 │
 * │ "revisar" (19.329.0)       os cartões vêm de revisar-cartoes.js  │
 * │ pedidos.listar, .criar, .proximo, .concluir   os do agente       │
 * │ pdPronto                   terminou: o que veio e a resposta     │
 * │ pdAtivoDe, pdSinal         liga cada proposta ao seu pedido      │
 * │ pdAbrir, pdPintar          a janela (dlgPedidos)                 │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. NADA ENTRA NO MATERIAL DAQUI. O agente propõe pelos comandos de sempre; a fila só guarda o pedido e a resposta em texto.
 *  2. O AGENTE NUNCA FICA ESPERANDO. Fila vazia devolve "fim", e a cada PD_RODADA pedidos ele para e devolve a vez à pessoa.
 *  3. "PAROU NO MEIO" É CALCULADO, não gravado: a conversa sumiu ou ficou muda. Assim, nada fica preso em "fazendo".
 *  4. O TEXTO DO PEDIDO E A RESPOSTA NÃO VÃO PARA O REGISTRO: só o tipo e os tamanhos.
 *
 * "eac_pedidos" fica FORA DO BACKUP, de propósito: o pedido vale para a conversa aberta neste computador.
 * ===================================================================== */
const PD_CHAVE = "eac_pedidos";
const PD_MAX = 30;                          /* pedidos guardados, contando os prontos */
const PD_TOPICOS = 5;                       /* tópicos num pedido só */
const PD_RODADA = 5;                        /* a cada tantos pedidos, o agente para e devolve a vez */
const PD_MUDO = 15 * 60000;                 /* conversa aberta, mas sem chamar nada: parou */
const PD_VOLTA = 2 * 60000;                 /* conversa fora da lista: tempo para a conexão voltar */
const PD_PRONTO_VALE = 3 * 24 * 3600 * 1000;
const PD_RESUMO_MAX = 20000;
const PD_COMANDO = "/mcp__easyankicards__pedidos";      /* colado na conversa, roda; o nome curto do menu ("easyankicards:pedidos") colado não roda (visto em 24/12/2026) */
const PD_PROG = "19.325.0";                 /* a versão do programa que oferece o comando */
const pdRodada = new Map();                 /* conversa → pedidos feitos nesta rodada */
let pd = null;                              /* a janela: { jeito: "gemini" | "claude" | "" (só a lista), entendi, alvo (escolha da pessoa), abertas } */

/* ---------------- a fila guardada ---------------- */
function pdLer() {
  let L = [];
  try { L = JSON.parse(localStorage.getItem(PD_CHAVE) || "[]"); } catch (e) { try { reg("ERRO", "pedidos: a fila não abriu; começando outra", (e && e.message) || String(e)); } catch (x) {} }
  const agora = Date.now();
  return (Array.isArray(L) ? L : []).filter((p) => p && p.id && !(p.estado === "pronto" && agora - (p.fim || 0) > PD_PRONTO_VALE));
}
function pdGravar(L) {
  try { localStorage.setItem(PD_CHAVE, JSON.stringify(L.slice(-PD_MAX))); return true; }
  catch (e) { try { reg("ERRO", "pedidos: não gravei a fila", (e && e.message) || String(e)); } catch (x) {} return false; }
}
/* lê, muda e grava; fn devolve false para desistir */
function pdMudar(id, fn) {
  const L = pdLer(), p = L.find((x) => x.id === id);
  if (!p || fn(p) === false) return null;
  return pdGravar(L) ? p : null;
}

/* ---------------- em que pé está ---------------- */
/* quem está pedindo: a conversa da ponte; pela porta do navegador, o nome do agente */
function pdConversa(quem) { const q = quem || {}; return q.conversa ? "c:" + q.conversa : "n:" + ((q.autor && q.autor.nome) || ""); }
function pdAberta(conv) { return String(conv).indexOf("n:") === 0 || (typeof pmConversas !== "undefined" && pmConversas.some((c) => "c:" + c.id === conv)); }
/* "fila" · "fazendo" · "parou" · "falhou" (o Gemini não fez, e p.erro diz por quê) · "pronto" */
function pdEstado(p) {
  if (p.estado !== "fazendo") return p.estado === "pronto" ? "pronto" : p.erro ? "falhou" : "fila";
  if (pgDele(p)) return pgViva(p) ? "fazendo" : "parou";
  return Date.now() - (p.vivo || 0) < (pdAberta(p.conv) ? PD_MUDO : PD_VOLTA) ? "fazendo" : "parou";
}
function pdProps(p) { return (typeof estLista !== "undefined" ? estLista : []).filter((x) => x.pedido === p.id); }
function pdEsperando(p) { return pdProps(p).filter((x) => x.estado === "pendente"); }
function pdItens(props) { return props.reduce((s, x) => s + (x.itens || []).length, 0); }
/* o que veio, em palavras: "6 cartões, 1 resumo" */
function pdOQue(props) {
  const n = new Map();
  props.forEach((x) => { const k = x.tipo === "cartao_alterado" || x.tipo === "repetido" || x.tipo === "lugar" ? "cartao_novo" : x.tipo; n.set(k, (n.get(k) || 0) + (x.itens || []).length); });
  return Array.from(n).filter(([, q]) => q).map(([k, q]) => estN("pd_q_" + (["cartao_novo", "resumo", "questao", "assunto", "lei_nova"].indexOf(k) >= 0 ? k : "item"), q)).join(", ");
}
/* { fila: sem fazer (com os que pararam ou falharam), fazendo, prontos: com algo para ver } */
function pdConta() {
  const L = pdLer(), n = (e) => L.filter((p) => pdEstado(p) === e).length;
  return { fila: n("fila") + n("parou") + n("falhou"), fazendo: n("fazendo"), prontos: L.filter((p) => pdEstado(p) === "pronto" && (pdEsperando(p).length || !p.visto)).length };
}

/* ---------------- o que a pessoa escreveu ---------------- */
const PD_RE = { cartoes: /\b(cartao|cartoes|flashcards?|cards?)\b/, resumo: /\b(resumo|resumos|resuma|resumir|summary|summaries)\b/, questoes: /\b(questao|questoes|exercicios?|questions?)\b/ };
const PD_VAZIAS = new Set(["para", "sobre", "como", "com", "dos", "das", "que", "meu", "minha", "meus", "minhas", "faca", "fazer", "cartao", "cartoes", "resumo", "questao", "questoes", "topico", "geral", "gerais", "nocoes", "conceito", "conceitos", "lei"]);
function pdPalavras(s) { return Array.from(new Set(cmNormal(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !PD_VAZIAS.has(w)))); }
/* os tópicos do edital que o texto parece citar, do mais certo para o menos */
function pdAchar(texto, topicos) {
  const T = new Set(pdPalavras(texto));
  return topicos.map((x) => { const W = pdPalavras(x.topico), n = W.filter((w) => T.has(w)).length; return { x, n, f: W.length ? n / W.length : 0 }; })
    .filter((r) => r.f === 1 || (r.n >= 2 && r.f >= 0.5)).sort((a, b) => b.f * b.n - a.f * a.n || b.f - a.f).slice(0, 6).map((r) => r.x);
}
/* (19.329.0) "melhore os cartões de X", "corrija os cartões errados": rever os que existem, não criar outros.
 * "cartões para revisar X" é criar; "quantos cartões reviso hoje?" é pergunta */
const PD_CRIA = /\b(faca|fazer|faz|crie|criar|cria|gere|gerar|monte|montar|create|make|write|generate)\b/;
function pdEhRevisar(s) {
  if (/\b(hoje|today|quantos|quantas|quando|devo|how many|when)\b/.test(s)) return false;
  const m = s.match(/\b(?:revis(?:ar?|e|em|ao)|rev(?:er|eja|ejam)|melhor(?:ar?|e|em|ia)|corrij(?:a|am)|corrigir|consert(?:ar?|e|em)|arrum(?:ar?|e|em)|review|improve|fix)\b([^.?!]{0,30}?)\b(?:cartao|cartoes|flashcards?|cards?)\b/);
  if (m) return !PD_CRIA.test(m[1]) && !PD_RE.resumo.test(m[1]) && !PD_RE.questoes.test(m[1]);
  return !PD_CRIA.test(s) && /\b(?:cartao|cartoes|flashcards?|cards?)\b[^.?!]{0,30}\b(?:errad[oa]s?|frac[oa]s?|ruim|ruins|desatualizad[oa]s?|wrong|weak|outdated)\b/.test(s);
}
/* { tipo, partes, achados } — tipo: "topicos" (há tópico e o que fazer), "revisar", "pares", "leis" ou "livre".
 * onde = () => os lugares com cartão guardado (rvcTopicos), se já se sabe; semAchar = quis rever um assunto que não foi achado */
function pdEntender(texto, topicos, onde) {
  const s = cmNormal(texto), partes = { cartoes: PD_RE.cartoes.test(s), resumo: PD_RE.resumo.test(s), questoes: PD_RE.questoes.test(s) };
  if (pdEhRevisar(s)) {
    /* o tópico do edital que ainda não tem cartão também é achado: a resposta é "nada a rever ali" */
    const o = rvcOnde(texto, onde ? onde() : rvcTopicos()), achados = o.achados.length || !o.pediu ? o.achados : pdAchar(texto, topicos);
    return { tipo: "revisar", partes: { cartoes: false, resumo: false, questoes: false }, achados, doResumo: false, semAchar: o.pediu && !achados.length };
  }
  /* "do meu resumo", "usando o resumo": é a fonte, não o que se pede */
  const doResumo = /\b(d[oe]|n[oe]|com|pel[oa]|usando|use|using|from)( [oa]s?| the)?( meus?| my)? (resumos?|summary)\b/.test(s);
  if (doResumo) partes.resumo = false;
  if (/repetid|mesmo assunto|mesma coisa|same topic/.test(s) && !partes.cartoes && !partes.questoes) return { tipo: "pares", partes, achados: [], doResumo };
  if (/\bleis?\b|\blaws?\b/.test(s) && /falta|missing/.test(s) && !PIA_PARTES.some((p) => partes[p])) return { tipo: "leis", partes, achados: [], doResumo };
  const achados = pdAchar(texto, topicos);
  return { tipo: achados.length && PIA_PARTES.some((p) => partes[p]) ? "topicos" : "livre", partes, achados, doResumo };
}

/* ---------------- pedir ---------------- */
function pdAlvo(x) { return { disciplina: x.disciplina, topico: x.topico, chave: x.chave }; }
/* dois pedidos iguais à espera são um só */
function pdMesmo(a, b) { const k = (p) => [p.tipo, p.editalId || "", p.tipo === "livre" ? cmNormal(p.texto) : "", (p.alvos || []).map((x) => matChaveNormal(x.chave)).sort().join("|"), (p.so || []).slice().sort().join("|"), PIA_PARTES.filter((y) => (p.partes || {})[y]).join()].join("#"); return k(a) === k(b); }
/* novo: { texto, tipo, partes?, alvos?, editalId?, fonte?, deFora?, via?: "gemini", so?: [ids dos cartões a rever], dela?: escrito por ela } → { p } | { ja } | { cheia } | { nada }: nenhum cartão a rever */
function pdAdicionar(novo) {
  const L = pdLer(), abertos = L.filter((p) => p.estado !== "pronto");
  const ja = abertos.find((p) => pdMesmo(p, novo));
  if (ja) return { ja };
  if (abertos.length >= PD_MAX) return { cheia: true };
  const rever = novo.tipo === "revisar" ? rvcEscolher(novo) : null;
  if (rever && !rever.length) return { nada: true };
  const p = { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), q: Date.now(), estado: "fila", texto: String(novo.texto || "").trim().slice(0, 2000), tipo: novo.tipo,
    partes: novo.partes || null, alvos: (novo.alvos || []).slice(0, PD_TOPICOS).map(pdAlvo), editalId: novo.editalId || "", fonte: novo.fonte || "", deFora: novo.deFora || "" };
  if (novo.via) p.via = novo.via;
  if (novo.so) p.so = novo.so;
  if (novo.dela) p.dela = true;
  if (rever) p.conta = rvcConta(rever);
  /* os prontos já conferidos dão lugar aos novos */
  while (L.length >= PD_MAX) L.splice(L.findIndex((x) => x.estado === "pronto"), 1);
  L.push(p);
  if (!pdGravar(L)) return { falhou: true };
  try { reg("PEDIDOS", "pedido na fila", (p.deFora ? "feito na conversa · " : p.via ? p.via + " · " : "") + p.tipo + " · " + p.alvos.length + " tópico(s) · " + (p.partes ? PIA_PARTES.filter((x) => p.partes[x]).join(", ") : "") + " · " + p.texto.length + " letras · " + (abertos.length + 1) + " na fila"); } catch (e) {}
  pdChegou();
  return { p };
}
function pdTirar(id) {
  const L = pdLer(), i = L.findIndex((p) => p.id === id);
  if (i < 0) return false;
  const p = L.splice(i, 1)[0], era = pdEstado(p);
  pdGravar(L);
  try { reg("PEDIDOS", "pedido tirado pela pessoa", p.tipo + " · estava: " + era); } catch (e) {}
  pdChegou();
  return true;
}
/* os tópicos que a agenda traz agora e ainda não têm cartão: [{ alvo, editalId }], todos do mesmo edital */
function pdDaAgenda(n) {
  let A = null;
  try { A = pnAgenda(); } catch (e) { return null; }
  const cob = new Map(), por = new Map();
  for (const i of A.linhas) {
    const ed = String(i.edital);
    if (!cob.has(ed)) cob.set(ed, new Map(piaTopicos(ed).map((x) => [matChaveNormal(x.chave), x])));
    const x = cob.get(ed).get(matChaveNormal(i.chave || matChave(i.disciplina || "", i.nome || "")));
    if (!x || x.cartoes) continue;
    const L = por.get(ed) || []; if (L.indexOf(x) < 0) L.push(x); por.set(ed, L);
    if (L.length >= n) break;
  }
  const m = Array.from(por).sort((a, b) => b[1].length - a[1].length)[0];
  return m ? { editalId: m[0], alvos: m[1].slice(0, n) } : null;
}
/* os pedidos prontos de um toque, só os que servem agora: [{ cod, rot, novo }]; o código é por onde o agente os pede */
function pdSugestoes() {
  const L = [], e = eacEditalPorId("");
  const tenta = (fn) => { try { fn(); } catch (x) { try { reg("ERRO", "pedidos: uma sugestão falhou", (x && x.message) || String(x)); } catch (y) {} } };
  if (e) tenta(() => { const a = pdDaAgenda(3); if (a) { const rot = estN("pd_s_agenda", a.alvos.length); L.push({ cod: "agenda", rot, novo: { tipo: "topicos", texto: rot, partes: { cartoes: true }, alvos: a.alvos, editalId: a.editalId } }); } });
  tenta(() => { const n = rvcEscolher({}).length; if (n) { const rot = estN("pd_s_revisar", n); L.push({ cod: "revisar", rot, novo: { tipo: "revisar", texto: rot } }); } });
  if (e) tenta(() => { const foi = new Set([].concat(...asPendentes().map((p) => p.itens.map((x) => x.k)))), n = asPares().filter((x) => !foi.has(x.k)).length; if (n) { const rot = estN("pd_s_pares", n); L.push({ cod: "pares", rot, novo: { tipo: "pares", texto: rot } }); } });
  if (e) tenta(() => { const n = pgLeis(e.id).length; if (n) { const rot = estN("pd_s_leis", n); L.push({ cod: "leis", rot, novo: { tipo: "leis", texto: rot, editalId: e.id } }); } });
  if (e) L.push({ cod: "hoje", rot: t("pd_s_hoje"), novo: { tipo: "livre", texto: t("pd_s_hoje_txt"), editalId: e.id } }, { cod: "fraco", rot: t("mnu_fraco"), novo: { tipo: "livre", texto: t("mnu_fraco_txt"), editalId: e.id } });
  const abertos = pdLer().filter((p) => p.estado !== "pronto");
  return L.filter((s) => !abertos.some((p) => pdMesmo(p, s.novo) || (s.novo.tipo !== "topicos" && s.novo.tipo !== "livre" && p.tipo === s.novo.tipo)));
}

/* ---------------- o que vai para o agente ---------------- */
/* o que já se sabe do tópico: assim o agente não gasta leituras procurando */
function pdContexto(a, p) {
  const T = { disciplina: a.disciplina, topico: a.topico, chave: a.chave }, ctx = piaContexto(T, p.editalId), partes = p.partes || {};
  const resumo = piaResumoDe(a.chave);
  return { disciplina: a.disciplina, topico: a.topico, subtopicos: (ctx.ramos || []).map((r) => r.nome || r.texto || "").filter(Boolean).slice(0, 40),
    oQueJaExiste: piaJaTem(ctx, Object.assign({}, partes, { resumo: false })), oQueElaRecusou: recParaPedido(a.chave, partes), oQueOPlanoDiz: pnContextoIA(ctx),
    resumoGuardado: p.fonte === "saber" ? "" : resumo.slice(0, PD_RESUMO_MAX), resumoCortado: resumo.length > PD_RESUMO_MAX };
}
function pdPacote(p, continua) {
  const e = p.editalId ? eacEditalPorId(p.editalId) : null, ja = pdProps(p), P = p.partes || {}, cartoes = p.tipo === "revisar" ? rvcPacote(p) : null;
  const como = p.tipo === "topicos" ? [t("pd_c_topicos", { l: PIA_PARTES.filter((x) => P[x]).map((x) => t("pd_c_" + x)).join("; ") }), t("pd_c_fonte")]
    : p.tipo === "revisar" ? [t(cartoes.length ? "pd_c_revisar" : "pd_c_revisar_nada")]
    : p.tipo === "pares" ? [t("pd_c_pares")] : p.tipo === "leis" ? [t("pd_c_leis")] : [t("pd_c_livre"), t("pd_c_fonte")];
  return { pedido: { id: p.id, texto: p.texto }, comoFazer: como.concat(t("pd_c_fim")).join(" "), edital: e ? { id: e.id, nome: e.nome || "" } : null,
    ...(cartoes ? { cartoes } : {}), topicos: cartoes ? [] : (p.alvos || []).map((a) => pdContexto(a, p)), jaEntregue: ja.map((x) => x.titulo), continuacao: !!continua };
}
/* o agente pode pegar: ninguém está fazendo, e não é da vez do Gemini, que segue a própria lista */
function pdLivre(p) { const e = pdEstado(p); return e === "parou" || e === "falhou" || (e === "fila" && !(p.via === "gemini" && pgFoi)); }
function pdRestam(menos) { return pdLer().filter((p) => p.id !== menos && pdLivre(p)).length; }

/* a conversa passa a fazer este pedido */
function pdPegar(p, conv, quem, direto) {
  const era = pdEstado(p), rever = p.tipo === "revisar" && !p.rv ? rvcEscolher(p) : null;
  const q = pdMudar(p.id, (x) => { delete x.erro; x.estado = "fazendo"; x.conv = conv; x.por = (quem && quem.autor && quem.autor.nome) || ""; x.vivo = Date.now(); x.comecou = x.comecou || Date.now(); x.direto = !!direto; if (rever) { x.rv = rever.map((y) => y.n.id); x.conta = rvcConta(rever); } });
  try { reg("PEDIDOS", pgDele({ conv }) ? "o Gemini começou um pedido" : "o agente pegou um pedido", p.tipo + " · estava: " + era + " · restam " + pdRestam(p.id)); } catch (e) {}
  pdChegou();
  return q;
}
/* terminou, pelo agente (pedidos.concluir) ou aqui dentro (pedir-gemini.js). Devolve as propostas que vieram dele */
function pdPronto(p, resposta) {
  const props = pdProps(p), txt = String(resposta || "").trim();
  if (p.tipo === "revisar") rvcConcluiu(p, props);
  pdMudar(p.id, (x) => { x.estado = "pronto"; x.fim = Date.now(); x.resposta = txt; x.n = pdItens(props); x.oque = pdOQue(props); x.visto = false; delete x.erro; });
  try { reg("PEDIDOS", "pedido pronto", (p.via ? p.via + " · " : "") + p.tipo + " · " + props.length + " proposta(s), " + pdItens(props) + " item(ns) · " + Math.round((Date.now() - (p.comecou || Date.now())) / 1000) + " s · resposta de " + txt.length + " letras · restam " + pdRestam(p.id)); } catch (e) {}
  try { toastMsg(t("pd_ficou_pronto", { p: estCorta(p.texto, 60) }), 5000); } catch (e) {}
  pdChegou();
  return props;
}

eacComando("pedidos.listar", {
  titulo: "Ver a fila de pedidos",
  descricao: "A fila de pedidos do app e em que pé está cada um, e as sugestões do que mais ajuda a pessoa agora (cada uma com um código para pedidos.criar). Para fazer a fila, use pedidos.proximo.",
  simular: async () => {
    await bkEsperarDados(); await estCarregar(); await rvcPreparar();
    return { pedidos: pdLer().map((p) => ({ id: p.id, texto: p.texto, estado: pdEstado(p), feitoNaConversa: !!p.deFora, itensPorConferir: pdItens(pdEsperando(p)) })),
      naFila: pdRestam(""), sugestoes: pdSugestoes().map((s) => ({ codigo: s.cod, texto: s.rot })) };
  },
});

eacComando("pedidos.criar", {
  titulo: "Anotar um pedido seu no app", mexe: true,
  descricao: "Quando a pessoa pedir, NESTA CONVERSA, algo sobre os estudos dela (criar ou revisar cartões, resumo, questões, leis, assuntos repetidos, o que estudar), comece por aqui: registra o pedido com as palavras dela e já devolve o que fazer e o contexto reunido, como em pedidos.proximo. Ele aparece na tela dela. Depois deixe as propostas e chame pedidos.concluir. Não use para o que ela já deixou na fila.",
  esquema: { type: "object", properties: {
    texto: { type: "string", maxLength: 2000, description: "o pedido, com as palavras da pessoa (ou use sugestao)" },
    topicos: { type: "array", maxItems: PD_TOPICOS, description: "os tópicos do pedido, com os nomes de topicos.listar; sem isto, o app procura no texto. Só para revisar cartões, sem topico vale a disciplina toda", items: { type: "object", required: ["disciplina"], properties: { disciplina: { type: "string", maxLength: 200 }, topico: { type: "string", maxLength: 300 } } } },
    entregar: { type: "array", maxItems: 3, description: "cartoes, resumo e/ou questoes; sem isto, o app procura no texto", items: { type: "string" } },
    edital: { type: "string", maxLength: 60, description: "id (de editais.listar); sem ele, o que está aberto" },
    sugestao: { type: "string", enum: ["agenda", "revisar", "pares", "leis", "hoje", "fraco"], description: "o código de uma sugestão de pedidos.listar" },
    depois: { type: "boolean", description: "true: só põe na fila, para fazer mais tarde" } } },
  simular: async (a, quem) => {
    await bkEsperarDados(); await estCarregar(); await rvcPreparar();
    const conv = pdConversa(quem), novo = pdDeFora(a), so = quem && quem.simular;
    if (so) return { criado: false, entendi: { tipo: novo.tipo, topicos: novo.alvos.map(rvcNome), entregar: PIA_PARTES.filter((x) => novo.partes[x]) } };
    novo.deFora = (quem && quem.autor && quem.autor.nome) || "?";
    /* nada foi criado: o agente leva onde há o que rever, para oferecer à pessoa sem outra consulta */
    const nada = (ch) => ({ criado: false, procurei: novo.alvos.map(rvcNome), mensagem: t(ch),
      temParaRever: rvcTopicos().filter((x) => x.rever).sort((x, y) => y.rever - x.rever).map((x) => ({ disciplina: x.disciplina, topico: x.topico, cartoes: x.rever })) });
    if (novo.semAchar) return nada("pd_a_rv_sem");
    const r = pdAdicionar(novo), p = r.p || r.ja;
    if (r.nada) return nada("pd_a_rv_nada");
    if (!p) throw new Error(t(r.cheia ? "pd_cheia" : "pd_nao_gravou"));
    if (a.depois) return { criado: !!r.p, pedido: { id: p.id }, naFila: pdRestam(""), mensagem: t("pd_a_depois") };
    /* um por vez: o que esta conversa já faz termina antes */
    const outro = pdAtivoDe(quem);
    if (outro && outro !== p.id) return { criado: !!r.p, pedido: { id: p.id }, naFila: pdRestam(""), mensagem: t("pd_a_ocupado", { id: outro }) };
    if (pdEstado(p) === "fazendo" && p.conv !== conv) return { criado: false, pedido: { id: p.id }, mensagem: t("pd_a_outra") };
    const q = pdPegar(p, conv, quem, true);
    return Object.assign({ criado: !!r.p }, pdPacote(q || p, pdProps(p).length > 0), { restamDepois: pdRestam(p.id) });
  },
});
/* o pedido de fora vira o mesmo pedido da tela; erro com o caminho, quando falta algo */
function pdDeFora(a) {
  const e = eacEditalPorId(a.edital || "");
  if (a.edital && !e) throw new Error(t("pd_a_sem_edital", { e: a.edital }));
  if (a.sugestao) {
    const s = pdSugestoes().find((x) => x.cod === a.sugestao);
    if (!s) throw new Error(t("pd_a_sem_sugestao", { l: pdSugestoes().map((x) => x.cod).join(", ") || "-" }));
    return Object.assign({ partes: {}, alvos: [] }, s.novo);
  }
  const texto = String(a.texto || "").trim();
  if (!texto) throw new Error(t("pd_a_sem_texto"));
  const T = e ? piaTopicos(e.id) : [], x = pdEntender(texto, T), partes = Object.assign({}, x.partes);
  if (a.entregar) {
    const ruim = a.entregar.filter((y) => PIA_PARTES.indexOf(y) < 0);
    if (ruim.length) throw new Error(t("pd_a_entregar", { l: ruim.join(", ") }));
    PIA_PARTES.forEach((y) => { partes[y] = a.entregar.indexOf(y) >= 0; });
  }
  /* "melhore os cartões de X" com entregar: ["cartoes"] continua sendo rever os que existem, não criar outros */
  const rever = x.tipo === "revisar" && !(a.entregar || []).some((y) => y !== "cartoes"), sem = rever ? -1 : (a.topicos || []).findIndex((y) => !String(y.topico || "").trim());
  if (sem >= 0) throw new Error("topicos[" + sem + "]: falta o argumento: topico");
  const alvos = a.topicos ? a.topicos.map((y) => eacTopico(y.disciplina, y.topico || "")) : x.achados.slice(0, 1);
  if (rever) return { texto, tipo: "revisar", partes, alvos, editalId: "", semAchar: x.semAchar && !a.topicos };
  const tem = PIA_PARTES.some((y) => partes[y]);
  return { texto, tipo: tem && alvos.length ? "topicos" : tem || alvos.length ? "livre" : x.tipo === "topicos" ? "livre" : x.tipo, partes, alvos, editalId: e ? e.id : "" };
}

eacComando("pedidos.proximo", {
  titulo: "Pegar o próximo pedido da fila", mexe: true,
  descricao: "Pega o próximo pedido que a pessoa deixou na fila do app, com o que fazer e o contexto já reunido. Use quando ela mandar fazer os pedidos ou a fila. Um por vez: faça, deixe as propostas e chame pedidos.concluir. Quando vier fim: true, pare e diga a ela o que ficou pronto; não espere por novos pedidos.",
  simular: async (a, quem) => {
    await bkEsperarDados(); await estCarregar();
    const conv = pdConversa(quem), L = pdLer();
    if (L.some((x) => x.tipo === "revisar" && x.estado !== "pronto")) await rvcPreparar();
    /* o que esta conversa já tinha pego e não concluiu vem de novo, com o que já entregou */
    const meu = L.find((p) => p.estado === "fazendo" && p.conv === conv), p = meu || L.find(pdLivre);
    if (!p) { pdRodada.delete(conv); return { fim: true, mensagem: t("pd_a_fim") }; }
    const q = quem && quem.simular ? null : pdPegar(p, conv, quem, !!meu && p.direto);
    return Object.assign(pdPacote(q || p, !!meu || pdProps(p).length > 0), { restamDepois: pdRestam(p.id) });
  },
});

eacComando("pedidos.concluir", {
  titulo: "Dizer que um pedido ficou pronto", mexe: true,
  descricao: "Diz que o pedido terminou e entrega a resposta que a pessoa lê no app (não muda o material: isso é com as propostas). Devolve continuar: true para pegar o próximo com pedidos.proximo, ou false para parar.",
  esquema: { type: "object", required: ["pedido", "resposta"], properties: {
    pedido: { type: "string", maxLength: 40, description: "o id que pedidos.proximo devolveu" },
    resposta: { type: "string", maxLength: 6000, description: "a resposta à pergunta ou, se houve propostas, o que fez e o que faltou, em poucas frases" } } },
  simular: async ({ pedido, resposta }, quem) => {
    await estCarregar();
    const conv = pdConversa(quem), p = pdLer().find((x) => x.id === pedido);
    if (!p) return { concluido: false, mensagem: t("pd_a_sumiu"), continuar: pdRestam("") > 0 };
    if (p.estado !== "fazendo") throw new Error(t(p.estado === "pronto" ? "pd_a_ja" : "pd_a_pegue"));
    if (p.conv !== conv) throw new Error(t("pd_a_outra"));
    const restam = pdRestam(p.id);
    if (quem && quem.simular) return { concluido: false, restam, continuar: restam > 0 };
    const props = pdPronto(p, resposta);
    /* pedido feito na conversa: a pessoa pediu só isso; a fila, só se ela quiser */
    const direto = !!p.direto && restam > 0;
    const n = (pdRodada.get(conv) || 0) + 1, cheia = n >= PD_RODADA && restam > 0;
    if (cheia || !restam) pdRodada.delete(conv); else pdRodada.set(conv, n);
    /* a revisão vai de lote em lote: acabou este, o agente sabe quantos faltam e oferece o próximo */
    const rever = p.tipo === "revisar" ? { aindaParaRever: rvcLista().length } : {}, mais = rever.aindaParaRever && !restam ? " " + estN("pd_a_rv_mais", rever.aindaParaRever) : "";
    /* disse que fez, mas nada chegou: a tela mostra, e o agente fica sabendo */
    const aviso = p.tipo !== "livre" && !props.length ? { aviso: t("pd_a_nada_veio") } : {};
    return { concluido: true, ...aviso, restam, ...rever, continuar: restam > 0 && !cheia && !direto, mensagem: (direto ? t("pd_a_direto", { n: restam }) : cheia ? t("pd_a_pausa", { n: restam }) : restam ? t("pd_a_mais") : t("pd_a_fim")) + mais };
  },
});

/* ---------------- a proposta sabe de qual pedido veio ---------------- */
/* (comandos.js) o pedido que esta conversa está fazendo agora, ou "" */
function pdAtivoDe(quem) { const conv = pdConversa(quem), p = pdLer().find((x) => x.estado === "fazendo" && x.conv === conv); return p ? p.id : ""; }
/* (comandos.js) a conversa chamou algum comando: está viva */
function pdSinal(quem) {
  const id = pdAtivoDe(quem);
  if (id) pdMudar(id, (x) => { x.vivo = Date.now(); });
}

/* ---------------- a janela ---------------- */
/* o que colar no Claude: o comando, se todas as conversas são do Claude Code com o programa novo; senão, a frase. Pela extensão o
 * comando tem outro nome, que o Claude escolhe: lá também é a frase */
function pdTemComando() { const C = typeof pmConversas !== "undefined" ? pmConversas : []; return C.length > 0 && C.every((c) => !c.jeito && /claude[\s-]*code/i.test(c.nome) && /^\d/.test(c.versao) && !pmMaisVelha(c.versao, PD_PROG)); }
function pdParaColar() { return pdTemComando() ? PD_COMANDO : t("pd_frase"); }

/* (19.330.0) abre no jeito que a pessoa escolheu (jeito-ia.js); na primeira vez, a escolha. opc.lista: só os pedidos já feitos */
async function pdAbrir(opc) {
  const j = opc && opc.lista ? "" : jeiAtual(), lista = !!(opc && opc.lista);
  if (!$("dlgPedidos") || j === "colar") return piaAbrir();
  if (!lista && (!j || (j === "gemini" && !jeiGemPronto()))) return jeiAbrir(j);
  try { await bkEsperarDados(); await estCarregar(); } catch (e) { uiAlert((e && e.message) || String(e)); return false; }
  const e = eacEditalPorId("");
  pd = { jeito: j, editalId: e ? e.id : "", topicos: e ? piaTopicos(e.id) : [], entendi: null, alvo: "", abertas: new Set(), onde: null };
  const g = j === "gemini";
  pgVirou();
  $("pdTexto").setAttribute("aria-label", t("pia_titulo"));
  $("btnPdAdd").textContent = t(g ? "pg_pedir" : "pd_add");
  $("btnPdOutra").textContent = t(g ? "pg_outra" : "pd_outra"); $("btnPdOutra").hidden = lista;
  $("btnPdAjuda").hidden = j !== "claude" || cncOnde() !== "code"; $("pdNovo").hidden = lista;      /* o /easyankicards só existe no Claude Code */
  if (lista) $("pdTexto").value = "";
  pdDizer("");
  pdEntendi();
  pdPintar();
  abrirModal("dlgPedidos");
  /* a comparação dos cartões com a lei demora: a janela abre já, e a sugestão se ajusta quando ela termina */
  rvcPreparar().then((n) => { if (n && pd && $("dlgPedidos").open) { pd.onde = null; pdPintarSug(); if (pd.entendi && pd.entendi.tipo === "revisar") pdEntendi(); } });
  clearInterval(pdAbrir.relogio);
  /* "parou no meio" depende do tempo: a janela aberta confere sozinha */
  pdAbrir.relogio = setInterval(() => { if (!$("dlgPedidos").open) clearInterval(pdAbrir.relogio); else if (!pgCola) { if (pgVirou() && g) pgRodar(); pdPintarLista(); } }, 30000);
  const c = pdConta();
  try { reg("PEDIDOS", "janela aberta", (j || "só a lista") + " · " + c.fila + " na fila · " + c.fazendo + " fazendo · " + c.prontos + " pronto(s)"); } catch (x) {}
  if (g) pgRodar();      /* o que ficou na lista continua */
  return true;
}
function pdDizer(txt, tipo) {
  const el = $("pdMsg");
  if (!el) return;
  el.textContent = txt || ""; el.hidden = !txt;
  el.className = "pia-msg" + (tipo ? " pia-" + tipo : "");
}
/* mudou alguma coisa na fila, na conexão ou em Para conferir */
function pdChegou() {
  try { iamPintar(); } catch (e) {}
  if (pd && $("dlgPedidos") && $("dlgPedidos").open) pdPintar();
}
function pdPintar() { if (!pd) return; pd.onde = null; jeiUsoPintar("pdUso"); pdPintarSug(); pdPintarLista(); }

/* 1. o que mais ajuda agora */
function pdPintarSug() {
  const cx = $("pdSug");
  if (!cx || !pd) return;
  cx.innerHTML = "";
  const L = pd.jeito ? pdSugestoes() : [];
  $("pdSugTit").hidden = !L.length;
  L.forEach((s, i) => cx.append(estBt(s.rot, "btn-min pia-chip", () => pdPor(s.novo), "btnPdSug_" + i)));
}
/* 2. o que a pessoa escreveu, e o que o app entendeu */
function pdEntendi() {
  const cx = $("pdEntendi"), txt = String($("pdTexto").value || "").trim();
  if (!cx || !pd) return;
  cx.innerHTML = "";
  $("btnPdAdd").className = "btn " + (txt ? "btn-azul" : "btn-cinza");
  pdPintarMandar();
  pd.entendi = null; cx.hidden = !txt;
  if (!txt) { pd.alvo = ""; return; }
  const x = pd.entendi = pdEntender(txt, pd.topicos, () => pd.onde || (pd.onde = rvcTopicos())), P = PIA_PARTES.filter((p) => x.partes[p]), rever = x.tipo === "revisar";
  const oque = P.map((p) => t("pia_c_" + p)).join(", ");
  if (x.tipo === "pares" || x.tipo === "leis" || (rever && !x.achados.length)) { cx.append(estEl("span", "", t(x.semAchar ? "pd_e_revisar_sem" : "pd_e_" + x.tipo))); return; }
  if (!x.achados.length) { cx.append(estEl("span", "", t(!P.length ? "pd_e_livre" : pd.jeito !== "gemini" ? "pd_e_sem_topico" : pd.topicos.length ? "pg_e_sem_topico" : "pia_sem_edital", { l: oque }))); return; }
  /* o tópico achado; a pessoa troca, ou diz que não é nenhum. Para criar material, o Gemini precisa de um */
  const nenhum = rever || !P.length || pd.jeito !== "gemini";
  if (!(nenhum && pd.alvo === "-") && !x.achados.some((T) => T.chave === pd.alvo)) pd.alvo = x.achados[0].chave;
  const sel = document.createElement("select");
  sel.id = "pdTopico"; sel.className = "pia-edital"; sel.setAttribute("aria-label", t("pd_topico"));
  const opc = (v, tx) => { const o = document.createElement("option"); o.value = v; o.textContent = tx; if (v === pd.alvo) o.selected = true; sel.append(o); };
  x.achados.forEach((T) => opc(T.chave, (T.topico ? T.topico + " · " + T.disciplina : T.disciplina + " · " + t("pd_rv_toda")) + (rever ? " · " + (T.rever ? estN("pd_rv_n", T.rever) : t("pd_rv_n0")) : "")));
  if (nenhum) opc("-", t(rever ? "pd_rv_todos" : "pd_topico_nenhum"));
  sel.value = pd.alvo;
  sel.onchange = () => { pd.alvo = sel.value; };
  cx.append(estEl("span", "", t(rever ? "pd_e_revisar_de" : P.length ? "pd_e_topico" : "pd_e_sobre", { l: oque })), sel);
}
async function pdAdd() {
  const txt = String($("pdTexto").value || "").trim();
  if (!txt) { pdDizer(t("pd_escreva"), "atencao"); $("pdTexto").focus(); return false; }
  pdEntendi();
  const x = pd.entendi, T = x.achados.find((y) => y.chave === pd.alvo), P = PIA_PARTES.filter((y) => x.partes[y]);
  const tipo = x.tipo === "topicos" && !T ? "livre" : x.tipo;
  /* (19.330.0) o Claude procura o tópico; o Gemini, não: sem ele, o material não teria onde ficar */
  if (pd.jeito === "gemini" && tipo === "livre" && P.length) { pdDizer(t(pd.topicos.length ? "pg_e_sem_topico" : "pia_sem_edital", { l: P.map((y) => t("pia_c_" + y)).join(", ") }), "atencao"); $("pdTexto").focus(); return false; }
  /* "não há o que rever" só com a comparação terminada */
  if (tipo === "revisar") { pdDizer(t("pd_rv_procurando")); await rvcPreparar(); }
  const foi = pdPor({ texto: txt, tipo, partes: x.partes, alvos: T ? [T] : [], editalId: tipo === "revisar" ? "" : pd.editalId, fonte: x.doResumo ? "resumo" : "", dela: true });
  if (foi) { $("pdTexto").value = ""; pdEntendi(); $("pdTexto").focus(); }
  return foi;
}
/* põe na fila e diz o que houve */
function pdPor(novo) {
  const g = pd.jeito === "gemini", r = pdAdicionar(g ? Object.assign({ via: "gemini" }, novo) : novo);
  if (r.p) {
    const vez = g && !pgFoi;
    pdDizer(t(!g ? "pd_na_fila" : vez ? "pg_foi" : "pg_foi_lista", { p: estCorta(r.p.texto, 80) }), "ok"); pdPintar();
    if (vez) pgRodar(r.p.id);
    return true;
  }
  /* já estava na lista, parado ou esperando por outro: é este que ela quer agora */
  if (r.ja && g && pdEstado(r.ja) !== "fazendo" && !(r.ja.via === "gemini" && pdEstado(r.ja) === "fila" && pgFoi)) { pgDeNovo(r.ja.id); pdDizer(t("pg_foi", { p: estCorta(r.ja.texto, 80) }), "ok"); return true; }
  const onde = (novo.alvos || []).map(rvcNome).join(", ");
  pdDizer(t(r.ja ? "pd_ja_tem" : r.nada ? (onde ? "pd_rv_nada_de" : "pd_rv_nada") : r.cheia ? "pd_cheia" : "pd_nao_gravou", { t: onde }), "atencao");
  return false;
}
/* 3. os pedidos */
function pdPintarLista() {
  const cx = $("pdLista");
  if (!cx || !pd) return;
  /* a lista é refeita a cada mudança: quem está num botão dela pelo teclado continua nele */
  let foco = "";
  try { const a = document.activeElement; if (a && a.id && cx.contains(a)) foco = a.id; } catch (e) {}
  cx.innerHTML = "";
  /* pronto em cima, depois o que está sendo feito, depois a fila na ordem em que será feita */
  const ordem = { pronto: 0, fazendo: 1, falhou: 2, parou: 2, fila: 2 }, L = pdLer().map((p, i) => ({ p, i, e: pdEstado(p) })).sort((a, b) => ordem[a.e] - ordem[b.e] || (a.e === "pronto" ? b.i - a.i : a.i - b.i));
  if (!L.length) cx.append(estEl("li", "pd-vazia", t("pd_vazia")));
  L.forEach((x) => cx.append(pdLinhaEl(x.p, x.e)));
  pdPintarMandar();
  if (foco) { try { $(foco).focus(); } catch (e) {} }
}
function pdLinhaEl(p, e) {
  const li = estEl("li", "pd-ped"), tx = estEl("span", "pd-tx"), props = pdProps(p), esp = pdEsperando(p);
  li.id = "pdP_" + p.id;
  tx.append(estEl("b", "", estCorta(p.texto, 160)));
  const nomes = (p.alvos || []).map(rvcNome);
  const feitos = new Set(props.map((x) => x.onde)).size;
  const sub = e === "falhou" ? pgErroAj(p) : e === "fazendo" ? (pgEsperaTxt(p) || (nomes.length > 1 ? t("pd_topico_n", { a: Math.min(feitos + 1, nomes.length), n: nomes.length }) : props.length ? estN("pd_ja", pdItens(props)) : ""))
    : e === "parou" ? t(props.length ? "pd_parou_com" : "pd_parou_sem") : e === "pronto" ? (p.n ? (esp.length ? "" : t("pd_conferido")) : p.tipo === "livre" ? "" : t("pd_nada_veio")) : nomes.concat(p.conta ? rvcContaTxt(p.conta) : []).join(p.conta ? " · " : ", ");
  if (p.deFora) tx.append(estEl("span", "pia-sutil", t("pd_de_fora", { a: p.deFora })));
  if (sub) tx.append(estEl("span", "pia-sutil" + (e === "pronto" && !p.n ? " pd-parou" : ""), sub));
  const st = estEl("span", "pd-est pd-" + (e === "falhou" ? "parou" : e), e === "falhou" ? pgErroTxt(p) : e === "fazendo" && pgDele(p) ? pgEstTxt(p) : e === "pronto" && p.oque ? t("pg_pronto", { l: p.oque }) : t("pd_est_" + e, { a: p.por || "Claude" }));
  st.id = "pdEst_" + p.id;
  li.append(tx, st);
  const bts = estEl("span", "pd-bts"), n = pdItens(esp);
  if (e === "pronto" && n) { const b = estBt(n === p.n && p.oque ? t("pg_conferir") : estN("pd_conferir", n), "btn-min btn-min-ok", () => pdConferir(p.id), "btnPdVer_" + p.id); b.setAttribute("aria-label", estN("pd_conferir", n) + ": " + estCorta(p.texto, 60)); bts.append(b); }
  pgBotoes(p, e).forEach((b) => bts.append(b));
  /* o que o Gemini está fazendo se cancela pelo botão, que diz o que faz */
  if (!(e === "fazendo" && pgDele(p))) {
    const x = estBt("✖", "dlg-x", () => pdTirarPedindo(p.id), "btnPdTirar_" + p.id);
    x.title = t(e === "pronto" ? "pd_limpar" : "pd_tirar"); x.setAttribute("aria-label", x.title + ": " + estCorta(p.texto, 60));
    bts.append(x);
  }
  li.append(bts);
  if (pgCola && pgCola.id === p.id) li.append(pgPainelEl());
  if (e === "pronto" && p.resposta) {
    const longa = p.resposta.length > 220, ab = pd.abertas.has(p.id), r = estEl("div", "pd-resp", longa && !ab ? estCorta(p.resposta, 200) : p.resposta);
    li.append(r);
    if (longa) { const b = estBt(t(ab ? "pd_menos" : "pd_mais"), "btn-link", () => { if (ab) pd.abertas.delete(p.id); else pd.abertas.add(p.id); pdPintarLista(); }, "btnPdMais_" + p.id); b.setAttribute("aria-expanded", ab ? "true" : "false"); li.append(b); }
  }
  if (e === "pronto" && !p.visto) pdMudar(p.id, (y) => { y.visto = true; });
  return li;
}
/* o que está sendo feito pede confirmação; o resto sai na hora */
async function pdTirarPedindo(id) {
  const p = pdLer().find((x) => x.id === id);
  if (!p) { pdPintar(); return false; }
  if (pdEstado(p) === "fazendo" && !(await uiConfirm(t("pd_tirar_fazendo")))) return false;
  const pronto = p.estado === "pronto";
  if (pgCola && pgCola.id === id) pgCola = null;
  pdTirar(id);
  pdDizer(t(pronto ? "pd_limpou" : "pd_tirou"), "ok");
  pdPintar();
  return true;
}
/* 4. mandar o Claude fazer */
function pdPintarMandar() {
  const cx = $("pdMandar");
  if (!cx || !pd) return;
  cx.innerHTML = "";
  /* só no jeito Claude; o que o Gemini está fazendo não conta como dele */
  const c = pdConta(), con = pmEstadoAgora() === "conectado";
  c.fazendo -= pdLer().filter((p) => pgDele(p) && pdEstado(p) === "fazendo").length;
  cx.hidden = pd.jeito !== "claude" || (!c.fila && !c.fazendo);
  if (cx.hidden) return;
  if (c.fazendo && con) { cx.append(estEl("b", "", t("pd_m_fazendo")), estEl("p", "pia-sutil", t("pd_m_fazendo_aj"))); return; }
  /* um destaque por vez: com texto escrito, o azul é o de adicionar */
  const cor = String($("pdTexto").value || "").trim() ? "btn-cinza" : "btn-azul";
  cx.append(estEl("b", "", estN("pd_m", c.fila + c.fazendo)));
  /* nunca conectou, desligou ou o navegador bloqueou: a janela de preparo diz o que falta */
  if (!con && (!cncJaViu() || cncPasso1() !== "ligado")) { cx.append(estEl("p", "pia-sutil", t("pd_m_conecte")), estBt(t("pd_conectar"), "btn " + cor, () => cncAbrir(), "btnPdConectar")); return; }
  /* (19.331.0) um toque abre o Claude com o pedido escrito. O app não tem como saber se abriu: copiar fica logo abaixo */
  const bts = estEl("div", "pm-bts"), l = estEl("div", "pd-cmd"), cod = estEl("code", "", pdParaColar());
  bts.append(cncAbreEl(t("pd_frase"), "btn " + cor, "btnPdAbrir"));
  if (!con) bts.append(estBt(t("pd_m_ajuda"), "btn-link", () => cncAbrir(), "btnPdConectar"));
  l.append(cod, estBt(t("pd_copiar"), "btn-min", pdCopiar, "btnPdCopiar"));
  cx.append(estEl("p", "pia-sutil", t(con ? "pd_m_abra" : "pd_m_fechado")), bts, estEl("p", "pia-sutil pd-ou", t("pd_m_ou")), l);
}
async function pdCopiar() {
  const txt = pdParaColar();
  let foi = true;
  try { await navigator.clipboard.writeText(txt); } catch (e) { foi = false; }
  pdDizer(t(foi ? "pd_copiou" : "pd_copie_mao", { c: txt }), foi ? "ok" : "atencao");
  try { reg("PEDIDOS", "comando copiado", (pdTemComando() ? "comando" : "frase") + " · " + pdConta().fila + " na fila" + (foi ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return foi;
}
/* do pedido pronto para as propostas dele */
async function pdConferir(id) {
  const p = pdLer().find((x) => x.id === id), e = p && pdEsperando(p)[0];
  if (!e) { pdPintar(); return false; }
  $("dlgPedidos").close();
  await estAbrir();
  estGrAbertos.add(estGrupo(e));
  estAbrirProp(e.id);
  return true;
}
/* (pedir-ia.js) da tela de escolher os detalhes para a fila */
function pdDaTela() {
  if (!piaPodePedir()) return false;
  const P = pia.partes, lista = PIA_PARTES.filter((x) => P[x]).map((x) => t("pia_c_" + x)).join(", "), via = jeiGemini() ? "gemini" : "";
  const r = pia.leis ? pdAdicionar({ tipo: "leis", texto: t("pd_t_leis"), editalId: pia.editalId, via })
    : pdAdicionar({ tipo: "topicos", texto: t("pd_t_topico", { l: lista, tp: pia.T.topico }), partes: Object.assign({}, P), alvos: [pia.T], editalId: pia.editalId, fonte: pia.fonte, via });
  if (!r.p && !r.ja) { piaDizer(t(r.cheia ? "pd_cheia" : "pd_nao_gravou"), "atencao"); return false; }
  $("dlgPedirIA").close();
  if (via && r.ja) pgDeNovo(r.ja.id);
  return pdAbrir().then(() => { pdDizer(t(via ? "pg_foi" : r.p ? "pd_na_fila" : "pd_ja_tem", { p: estCorta((r.p || r.ja).texto, 80) }), r.p || via ? "ok" : "atencao"); return !!r.p; });
}
function pdIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnPdX", () => $("dlgPedidos").close());
  liga("btnPdAdd", () => pdAdd());
  liga("btnPdOutra", () => { $("dlgPedidos").close(); return piaAbrir(); });
  liga("btnPiaFila", () => pdDaTela());
  liga("btnEstPedir", () => pdAbrir());
  const tx = $("pdTexto");
  if (tx) {
    tx.oninput = pdEntendi;
    /* Enter adiciona; Shift+Enter quebra a linha */
    tx.onkeydown = (ev) => { if (ev && ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); pdAdd(); } };
  }
  try { iamPintar(); } catch (e) {}
}
