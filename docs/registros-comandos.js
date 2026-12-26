/* =====================================================================
 * OS REGISTROS E AS MELHORIAS PELOS COMANDOS (19.320.0): só leitura
 *
 * POR QUE EXISTE. Para investigar um problema com uma IA, a pessoa abria o Diagnóstico, filtrava, copiava e colava um texto
 * feito para gente ler. Agora o agente conectado consulta sozinho, em dados.
 *
 *   registros.resumo    POR ONDE COMEÇAR: os problemas agrupados (quantas vezes, desde quando, em que versões)
 *   registros.listar    os eventos, com filtros; perto: "<id>" traz o que houve antes e depois dele
 *   melhorias.listar    o que a pessoa anotou das telas        melhorias.ler   o relatório inteiro de uma
 *
 * O FORMATO DE UM EVENTO
 *   { id, quando, nivel, assuntos, origem, tipo, mensagem, detalhe, versao, sessao, vezes?, primeiraVez? }
 *   quando = hora local com o fuso ("2026-12-23T19:37:05-03:00"); id = o mesmo enquanto o evento existir no registro.
 *
 * REGRAS
 *  1. Mesma fonte da tela: rtTudo (registro-tudo.js). O nível, o assunto e os repetidos são os que a pessoa vê.
 *  2. Chave de IA, e-mail, CPF e telefone saem mascarados (relMascarar).
 *  3. Nada aqui muda nada: marcar uma melhoria como resolvida é da pessoa.
 * ===================================================================== */
const RG_PADRAO = 50, RG_MAX = 200;      /* eventos por consulta */
const RG_TX = 500, RG_TX_ALVO = 4000;    /* letras do detalhe; o evento pedido em "perto" vem quase inteiro */
const RG_FONTE = { "geração": "geracao", "vínculos": "vinculo" };   /* o nome na tela -> o código em "origem" */
const RG_GRUPOS = 20;                    /* problemas agrupados no resumo */

function rgQuando(ms) {
  const d = new Date(ms), p = (x) => String(Math.abs(x)).padStart(2, "0"), f = -d.getTimezoneOffset();
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()) + (f < 0 ? "-" : "+") + p(Math.trunc(f / 60)) + ":" + p(f % 60);
}
/* todos, do mais novo para o mais antigo, cada um com o seu id */
function rgEventos() {
  const vistos = new Map(), L = rtTudo({ semRepetidos: true });
  /* do mais antigo para o mais novo: um evento novo igual não muda o id do que já existia */
  for (let i = L.length - 1; i >= 0; i--) {
    const x = L[i], b = x.fonte + "-" + x.quando.toString(36) + "-" + cqHash([x.tag, x.msg, x.extra].join("|")).split(".")[0], k = (vistos.get(b) || 0) + 1;
    vistos.set(b, k);
    x.id = k > 1 ? b + "-" + k : b;
  }
  return L;
}
function rgEvento(x, tx) {
  const m = tx || RG_TX, det = relMascarar(x.extra || "").trim();
  const r = { id: x.id, quando: rgQuando(x.quando), nivel: x.nivel, assuntos: x.assuntos, origem: x.fonte, tipo: x.tag, mensagem: relMascarar(x.msg), detalhe: det.slice(0, m), versao: x.versao || "", sessao: x.sessao || "" };
  if (det.length > m) r.detalheCortado = det.length - m;
  if (x.vezes > 1) { r.vezes = x.vezes; r.primeiraVez = rgQuando(x.primeira); }
  return r;
}
/* o mesmo evento repetido em seguida vira um, com a conta */
function rgJuntar(L) {
  const out = [];
  L.forEach((x) => {
    const u = out[out.length - 1];
    if (u && u.fonte === x.fonte && u.tag === x.tag && u.msg === x.msg && u.extra === x.extra) { u.vezes++; u.primeira = x.quando; u.ultimoId = x.id; } else out.push(Object.assign({}, x, { vezes: 1, primeira: x.quando, ultimoId: x.id }));
  });
  return out;
}
/* um instante: "2026-12-23" (o dia daqui) ou com hora; fim = o dia inteiro */
function rgInstante(s, nome, fim) {
  const x = String(s).trim(), so = /^\d{4}-\d{2}-\d{2}$/.test(x), n = new Date(so ? x + (fim ? "T23:59:59.999" : "T00:00:00") : x).getTime();
  if (isNaN(n)) throw new Error(nome + ": não entendi a data " + x + " (use AAAA-MM-DD ou AAAA-MM-DDTHH:MM)");
  return n;
}
/* os problemas iguais num grupo só: os números variam, a frase não */
function rgGrupos(L) {
  const m = new Map(), atual = typeof VERSAO !== "undefined" ? VERSAO : "";
  L.forEach((x) => {
    const k = x.nivel + "|" + x.tag + "|" + x.msg.replace(/\d+/g, "#").slice(0, 160);
    const g = m.get(k) || m.set(k, { nivel: x.nivel, tipo: x.tag, mensagem: relMascarar(x.msg), vezes: 0, ultima: x.quando, primeira: x.quando, versoes: [], id: x.id, detalhe: relMascarar(x.extra || "").slice(0, RG_TX) }).get(k);
    g.vezes++; g.primeira = x.quando;
    if (x.versao && g.versoes.indexOf(x.versao) < 0) g.versoes.push(x.versao);
  });
  return [...m.values()].sort((a, b) => (a.nivel === "erro" ? 0 : 1) - (b.nivel === "erro" ? 0 : 1) || b.ultima - a.ultima)
    .map((g) => Object.assign(g, { ultima: rgQuando(g.ultima), primeira: rgQuando(g.primeira), aconteceNaVersaoAtual: g.versoes.indexOf(atual) >= 0 }));
}

eacComando("registros.resumo", {
  titulo: "Ver os problemas registrados no app",
  descricao: "COMECE POR AQUI para investigar um problema do app: os erros e avisos agrupados (quantas vezes, a primeira e a última, em que versões, se ainda acontece na atual, e o id da última vez), quantos eventos há por nível e por assunto, as últimas aberturas do app e até quando cada registro vai. Depois use registros.listar com perto: <id>.",
  esquema: { type: "object", properties: { dias: { type: "integer", minimum: 1, maximum: 365, description: "só os últimos N dias (1 = hoje). Sem ele: tudo o que o app guarda." } } },
  simular: ({ dias }) => {
    const todos = rgEventos(), L = todos.filter((x) => rtDentroDoPeriodo(x.quando, dias || 0)), G = rgGrupos(L.filter((x) => x.nivel === "erro" || x.nivel === "aviso")), ass = rtContarPorAssunto(L);
    delete ass.tudo;
    return { versaoAtual: typeof VERSAO !== "undefined" ? VERSAO : "", agora: rgQuando(Date.now()), sessaoAtual: typeof SESSAO !== "undefined" ? SESSAO : "", total: L.length, porNivel: rtContarPorNivel(L), porAssunto: ass,
      problemas: G.slice(0, RG_GRUPOS), outrosProblemas: Math.max(0, G.length - RG_GRUPOS),
      aberturas: L.filter((x) => x.tag === "INICIO").slice(0, 5).map((x) => ({ quando: rgQuando(x.quando), versao: x.versao, sessao: x.sessao })),
      conexaoDoClaude: rclDados(),      /* a versão do programa que liga o agente ao app, e as anteriores (registro-ia.js) */
      /* o registro tem tamanho: "não achei" pode ser só "já saiu" */
      guarda: rtCobertura().map((f) => { const D = todos.filter((x) => x.fonte === (RG_FONTE[f.nome] || f.nome)); return { origem: RG_FONTE[f.nome] || f.nome, eventos: f.n, maximo: f.max, desde: D.length ? rgQuando(D[D.length - 1].quando) : null, cheio: f.cheio }; }) };
  },
});

eacComando("registros.listar", {
  titulo: "Ver o registro do app",
  descricao: "Os eventos do registro do app, do mais novo para o mais antigo. gravidade: tudo, problemas (erros e avisos) ou erros. perto: <id> traz, na ordem em que aconteceu, o que houve minutos antes e depois daquele evento (o jeito de achar a causa). Para continuar a lista, passe em antesDe o que veio em continuarEm.",
  esquema: { type: "object", properties: {
    gravidade: { type: "string", enum: ["tudo", "problemas", "erros"] },
    assunto: { type: "string", enum: RT_ASSUNTOS.slice() },
    busca: { type: "string", maxLength: 200, description: "palavras na mensagem, no detalhe ou no tipo; todas precisam aparecer" },
    dias: { type: "integer", minimum: 1, maximum: 365, description: "os últimos N dias (1 = hoje)" },
    desde: { type: "string", description: "AAAA-MM-DD ou AAAA-MM-DDTHH:MM (hora local)" }, ate: { type: "string", description: "idem; só o dia = o dia inteiro" },
    versao: { type: "string", description: "ex.: 19.320.0" }, sessao: { type: "string", description: "uma abertura do app" },
    perto: { type: "string", description: "id de um evento" }, minutos: { type: "integer", minimum: 1, maximum: 240, description: "com perto: quantos minutos para cada lado (padrão 10)" },
    telas: { type: "boolean", description: "true: inclui as trocas de tela" },
    antesDe: { type: "string", description: "id: continua depois dele, para trás" }, limite: { type: "integer", minimum: 1, maximum: RG_MAX } } },
  simular: (a) => {
    const T = rgEventos(), lim = a.limite || RG_PADRAO;
    const acha = (id, nome) => { const i = T.findIndex((x) => x.id === id); if (i < 0) throw new Error(nome + ": não achei o evento " + id + " (o registro tem limite e os mais antigos saem; veja guarda em registros.resumo)"); return i; };
    const pal = String(a.busca || "").toLowerCase().split(/\s+/).filter(Boolean), de = a.desde ? rgInstante(a.desde, "desde") : 0, fim = a.ate ? rgInstante(a.ate, "ate", true) : Infinity;
    const serve = (x) => (!a.gravidade || a.gravidade === "tudo" || x.nivel === "erro" || (a.gravidade === "problemas" && x.nivel === "aviso"))
      && (!a.assunto || a.assunto === "tudo" || rtEhErroFixo(x) || x.assuntos.indexOf(a.assunto) >= 0) && rtDentroDoPeriodo(x.quando, a.dias || 0) && x.quando >= de && x.quando <= fim
      && (!a.versao || x.versao === a.versao) && (!a.sessao || x.sessao === a.sessao) && (!pal.length || pal.every((p) => (x.tag + " " + x.msg + " " + x.extra).toLowerCase().indexOf(p) >= 0));
    if (a.perto) {
      const i = acha(a.perto, "perto"), alvo = T[i], ms = (a.minutos || 10) * 60000, no = (x) => x === alvo || (Math.abs(x.quando - alvo.quando) <= ms && serve(x));
      const antes = T.slice(i + 1).filter(no), depois = T.slice(0, i).filter(no), meio = Math.floor(lim / 2), nd = Math.min(depois.length, Math.max(meio, lim - 1 - antes.length)), na = Math.min(antes.length, lim - 1 - nd);
      /* na ordem em que aconteceu, e o alvo com o detalhe quase inteiro */
      const L = antes.slice(0, na).reverse().concat(alvo, depois.slice(depois.length - nd).reverse());
      return { alvo: alvo.id, minutos: a.minutos || 10, ordem: "do mais antigo para o mais novo", total: antes.length + depois.length + 1, foraDoLimite: antes.length + depois.length - na - nd, eventos: L.map((x) => rgEvento(x, x === alvo ? RG_TX_ALVO : 0)) };
    }
    const F = (a.antesDe ? T.slice(acha(a.antesDe, "antesDe") + 1) : T).filter(serve), semTela = a.telas ? F : F.filter((x) => !rtEhNavegacao(x)), J = rgJuntar(semTela), pag = J.slice(0, lim);
    return { ordem: "do mais novo para o mais antigo", total: semTela.length, trocasDeTela: F.length - semTela.length, continuarEm: J.length > pag.length ? pag[pag.length - 1].ultimoId : null, eventos: pag.map((x) => rgEvento(x)) };
  },
});

/* ---------------- a lista Melhorias ---------------- */
function rgMelhoria(m) {
  return { id: m.id, quando: rgQuando(new Date(m.q).getTime()), versao: m.versao, tela: m.tela, nome: m.nome, marcas: (m.chips || []).map((c) => t("rel_c_" + c)), comentario: relMascarar(m.comentario || ""),
    estado: m.estado === "resolvida" ? "resolvida" : "aberta", resolvidaNa: m.rv || "", medidas: m.medidas || null };
}
eacComando("melhorias.listar", {
  titulo: "Ver as anotações sobre o app",
  descricao: "O que a pessoa anotou das telas do app: a tela, a versão, o que atrapalhou (marcas), o comentário e se já foi resolvida. O relatório inteiro de cada uma está em melhorias.ler. Quem marca como resolvida é a pessoa.",
  esquema: { type: "object", properties: { estado: { type: "string", enum: ["aberta", "resolvida", "todas"], description: "padrão: aberta" }, tela: { type: "string", description: "o código da tela, como vem em 'tela'" } } },
  simular: ({ estado, tela }) => {
    const T = relLista(), e = estado || "aberta", n = T.filter((m) => m.estado !== "resolvida").length;
    const L = T.map(rgMelhoria).filter((m) => (e === "todas" || m.estado === e) && (!tela || m.tela === tela)).sort((x, y) => y.quando.localeCompare(x.quando));
    return { versaoAtual: typeof VERSAO !== "undefined" ? VERSAO : "", abertas: n, resolvidas: T.length - n, total: L.length, melhorias: L };
  },
});
eacComando("melhorias.ler", {
  titulo: "Ler uma anotação sobre o app",
  descricao: "Uma melhoria com o relatório da tela: o que estava à vista, os números explicados e as checagens. Os textos da pessoa vêm ocultos, a menos que ela tenha escolhido incluir.",
  esquema: { type: "object", required: ["id"], properties: { id: { type: "string", description: "de melhorias.listar" } } },
  simular: ({ id }) => {
    const m = relLista().find((x) => x.id === id);
    if (!m) throw new Error("melhoria não encontrada: " + id + " (veja melhorias.listar com estado: todas)");
    return Object.assign(rgMelhoria(m), { relatorio: relMascarar(m.rel) });
  },
});

/* no Diagnóstico: o pedido pronto para colar no agente */
function rgIniciar() {
  const b = $("btnRgPedir");
  if (b) b.onclick = () => relCopiar(t("rg_pedido"), "btnRgPedir", "pd_copiou");
}
