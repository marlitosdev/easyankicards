/* =====================================================================
 * OS REGISTROS DA IA: A VERSÃO DA CONEXÃO DO CLAUDE COM O APP (19.337.0)
 *
 * POR QUE EXISTE. A conexão com o Claude é um programa à parte (a extensão, ou o eac-mcp.js do PowerShell), e ele envelhece
 * sozinho no computador da pessoa. A versão dele só aparecia no meio do texto de um evento ("Claude · programa 19.331.0"),
 * que o registro do app descarta com a rotina. "Que versão estava instalada quando isto aconteceu?" ficava sem resposta.
 *
 * O QUE A PESSOA VÊ. No Diagnóstico e registro, o quadro "Registros da IA": a versão em uso, se há uma mais nova, e o
 * histórico (cada versão, por qual jeito foi instalada, de quando até quando). O relatório copiado leva o mesmo, na seção
 * "IA E CONEXÃO DO CLAUDE", e o agente recebe em registros.resumo.
 *
 * (19.339.0) CADA CONEXÃO, E NÃO SÓ CADA VERSÃO. O quadro ganhou "Últimas conexões": quando, por qual conector, com qual
 * versão do app, e o que ela leu, propôs ou errou. A proposta em "Para conferir" guarda o conector que a enviou (campo "con"
 * da esteira, que só a ponte preenche). Na tela, o número vem sempre com "conector" ou "app" na frente: os dois são
 * parecidos, porque o conector leva o número da versão do app em que mudou pela última vez.
 *
 * REGRAS
 *  1. UMA LINHA POR VERSÃO, e não por conexão: agente + jeito + versão, com a primeira e a última vez. Duas conversas abertas
 *     com versões diferentes não enchem a lista.
 *  2. SÓ O QUE O PROGRAMA DISSE. Sem versão, nada é anotado; sem como saber o jeito, a linha diz isso (cncJeitoDe).
 *  3. SEM NOME DE PASTA: o relatório sai daqui para outra pessoa ler.
 *  4. Vale só para este aparelho (eac_mcp_…): não vai no backup.
 *  5. Quem já se conectava antes deste arquivo não começa do zero: a primeira leitura aproveita o que o registro ainda guarda.
 *  6. O FIM DIZ SÓ O QUE SE SABE. A conexão que se fecha pode ser o Claude fechado ou uma queda: daqui não há como distinguir. É
 *     queda quando a MESMA conversa volta em até RCL_VOLTA: aí continua a mesma linha, com a conta de quedas. Recarregar a página
 *     também continua a linha.
 * ===================================================================== */
const RCL_CHAVE = "eac_mcp_versoes";     /* [{ a: agente, v: versão, j: "ext"|"cmd"|"", de, ate: ISO, app: versão do app na primeira vez }] */
const RCL_MAX = 40;                      /* versões guardadas; sai a que não aparece há mais tempo */
const RCL_TELA = 6;                      /* linhas no quadro; o relatório leva todas */
const RCL_CON = "eac_mcp_conexoes";      /* as conexões, da mais nova para a mais antiga (rclConexoes diz os campos) */
const RCL_CON_MAX = 30;
const RCL_VOLTA = 2 * 60000;             /* a mesma conversa que volta neste tempo é a mesma conexão */
const RCL_VERSAO = /^\d+(\.\d+)+$/;

/* da vista por último para a mais antiga; no mesmo instante, a versão maior primeiro */
function rclOrdem(x, y) { return rtInstante(y.ate) - rtInstante(x.ate) || (pmMaisVelha(x.v, y.v) ? 1 : pmMaisVelha(y.v, x.v) ? -1 : 0); }
function rclLer() {
  let L = null;
  try { L = JSON.parse(localStorage.getItem(RCL_CHAVE) || "null"); } catch (e) {}
  if (!Array.isArray(L)) L = rclDoRegistro();
  return L.filter((x) => x && typeof x === "object" && x.a && RCL_VERSAO.test(x.v) && rtInstante(x.de) && rtInstante(x.ate))
    .sort(rclOrdem);
}
/* o que os eventos "MCP: agente conectado" ainda contam: "Claude · pasta · programa 19.331.0 · extensao" */
function rclDoRegistro() {
  const L = [];
  (typeof registro !== "undefined" && Array.isArray(registro) ? registro : []).forEach((r) => {
    if (!r || r.tipo !== "AGENTES" || r.msg !== "MCP: agente conectado") return;
    const tx = String(r.extra || ""), m = / · programa (\d+(?:\.\d+)+)( · extensao)?$/.exec(tx);
    if (!m) return;
    /* sem a marca da extensão, só o programa de antes dela é, com certeza, por comando */
    rclSomar(L, { a: tx.split(" · ")[0], v: m[1], j: m[2] ? "ext" : pmMaisVelha(m[1], PM_JEITO) ? "cmd" : "" }, r.d + "T" + r.h + "Z", r.v || "");
  });
  return L;
}
/* põe em L; devolve true quando a versão é nova ali. O jeito que não se sabia se completa quando se souber */
function rclSomar(L, c, quando, app) {
  const x = L.filter((y) => y.a === c.a && y.v === c.v && (y.j === c.j || !y.j || !c.j)).sort((y, z) => (z.j === c.j) - (y.j === c.j))[0];
  if (!x) { L.push({ a: c.a, v: c.v, j: c.j, de: quando, ate: quando, app }); return true; }
  if (rtInstante(quando) > rtInstante(x.ate)) x.ate = quando;
  if (!x.j) x.j = c.j;
  return false;
}
/* a ponte chama quando uma conversa entra ou sai (ponte-mcp.js) */
function rclAnotar(conversas) {
  const C = (conversas || []).filter((c) => c && c.nome && RCL_VERSAO.test(c.versao));
  if (!C.length) return;
  const L = rclLer(), agora = new Date().toISOString();
  C.forEach((c) => {
    const j = cncJeitoDe(c), antes = L.filter((x) => x.a === c.nome && (x.j === j || !x.j || !j)).sort(rclOrdem)[0];
    if (rclSomar(L, { a: c.nome, v: c.versao, j }, agora, typeof VERSAO !== "undefined" ? VERSAO : "")) {
      reg("AGENTES", "versão da conexão: " + c.versao, c.nome + " · " + rclJeito(j) + (antes ? " · antes era a " + antes.v : ""));
    }
  });
  L.sort(rclOrdem);
  try { localStorage.setItem(RCL_CHAVE, JSON.stringify(L.slice(0, RCL_MAX))); }
  catch (e) { reg("AGENTES", "não gravou a versão da conexão", (e && e.name) || ""); }
}
/* ---------------- cada conexão (19.339.0) ---------------- */
/* { c: conversa, a: agente, v: conector, j: jeito, app, de, ate: última notícia, fim: "" | "saiu" | "fechou" | "pagina" | "desligou",
 *   l: leituras, p: propostas, s: simulações, e: { código do erro: vezes }, q: quedas, velho: não servia mais }
 * ou { f: "bloqueio", app, de, ate, n }: o navegador não deixou conectar */
function rclConexoes() {
  let L = null;
  try { L = JSON.parse(localStorage.getItem(RCL_CON) || "[]"); } catch (e) {}
  return (Array.isArray(L) ? L : []).filter((x) => x && typeof x === "object" && (x.a || x.f === "bloqueio") && rtInstante(x.de) && rtInstante(x.ate));
}
let rclSemEspaco = false;
function rclConGravar(L) {
  try { localStorage.setItem(RCL_CON, JSON.stringify(L.slice(0, RCL_CON_MAX))); rclSemEspaco = false; }
  catch (e) { if (!rclSemEspaco) { rclSemEspaco = true; reg("AGENTES", "não gravou o registro das conexões", (e && e.name) || ""); } }
}
/* a linha da conversa que está aberta agora */
function rclAberta(L, c) { return L.filter((x) => !x.f && !x.fim && x.c === c.id && x.a === c.nome && x.v === c.versao)[0]; }
function rclAppV() { return typeof VERSAO !== "undefined" ? VERSAO : ""; }
function rclEntrou(conversas) {
  if (!conversas.length) return;
  const L = rclConexoes(), agora = new Date().toISOString();
  conversas.forEach((c) => {
    const j = cncJeitoDe(c), x = L.filter((y) => !y.f && y.c === c.id && y.a === c.nome && y.v === c.versao && y.app === rclAppV() && Date.now() - rtInstante(y.ate) <= RCL_VOLTA)[0];
    if (x) {
      if (x.fim === "fechou") { x.q = (x.q || 0) + 1; reg("AGENTES", "MCP: a conexão caiu e voltou", rclQuem(x) + " · " + x.q + "ª vez"); }
      x.fim = ""; x.ate = agora; x.j = x.j || j;
      return;
    }
    const n = { c: c.id, a: c.nome, v: c.versao, j, app: rclAppV(), de: agora, ate: agora, fim: "", l: 0, p: 0, s: 0, e: {}, q: 0 };
    if (RCL_VERSAO.test(c.versao) && rclSituacao(c.versao) === "velha") { n.velho = true; reg("AGENTES", "conector antigo demais: não deu para usar tudo, precisa atualizar", rclQuem(n) + " · a mais nova é a " + PM_PROG); }
    L.unshift(n);
  });
  rclConGravar(L);
}
function rclSaiu(conversas, como) {
  if (!conversas.length) return;
  const L = rclConexoes(), agora = new Date().toISOString();
  let mudou = false;
  conversas.forEach((c) => { const x = rclAberta(L, c); if (x) { x.fim = como; x.ate = agora; mudou = true; } });
  if (mudou) rclConGravar(L);
}
/* um pedido respondido: o que a ponte contou ("leituras", "propostas", "simulacoes", "recusas"), ou o código do erro */
function rclUsou(c, conta, r) {
  if (!c) return;
  const L = rclConexoes(), x = rclAberta(L, c);
  if (!x) return;
  x.ate = new Date().toISOString();
  if (r && r.ok) { const k = { leituras: "l", propostas: "p", simulacoes: "s" }[conta]; if (k) x[k] = (x[k] || 0) + 1; }
  else { const k = String((r && r.erro) || "falhou").slice(0, 30); x.e = x.e && typeof x.e === "object" ? x.e : {}; x.e[k] = (x.e[k] || 0) + 1; }
  rclConGravar(L);
}
/* o navegador não deixou: seguidos contam na mesma linha */
function rclBloqueio() {
  const L = rclConexoes(), agora = new Date().toISOString(), x = L[0];
  if (x && x.f === "bloqueio" && x.app === rclAppV()) { x.n = (x.n || 1) + 1; x.ate = agora; }
  else L.unshift({ f: "bloqueio", app: rclAppV(), de: agora, ate: agora, n: 1 });
  rclConGravar(L);
}
function rclErros(x) { return Object.keys(x.e || {}).reduce((s, k) => s + (Number(x.e[k]) || 0), 0); }
function rclQuem(x) { return x.a + " · conector " + (x.v || "sem versão") + " · " + rclJeito(x.j); }
/* aberta de verdade: a página pode ter morrido sem dizer o fim */
function rclConAberta(x) { return !x.f && !x.fim && pmConversas.some((c) => c.id === x.c && c.nome === x.a && c.versao === x.v); }

/* ---------------- o conector de cada proposta ---------------- */
/* o que a ponte manda junto do pedido, e a esteira guarda em "con": { v, j } ou null */
function rclCon(c) { return c && RCL_VERSAO.test(c.versao) ? { v: c.versao, j: cncJeitoDe(c) } : null; }
function rclConLimpo(x) { return x && typeof x === "object" && RCL_VERSAO.test(x.v) ? { v: String(x.v).slice(0, 20), j: x.j === "ext" || x.j === "cmd" ? x.j : "" } : null; }
function rclConTxt(p) { const x = rclConLimpo(p && p.con); return x ? t("rcl_con", { v: x.v, j: t("rcl_j_" + (x.j || "nao")) }) : ""; }

/* no registro e no relatório, que são sempre em português */
function rclJeito(j) { return j === "ext" ? "pela extensão" : j === "cmd" ? "por comando" : "jeito não identificado"; }
function rclEmUso(x) { return pmConversas.some((c) => c.nome === x.a && c.versao === x.v); }
/* a situação de uma versão: "velha" (precisa trocar) · "atras" (serve, mas há uma mais nova) · "" */
function rclSituacao(v) { return pmMaisVelha(v, PM_MIN) ? "velha" : pmMaisVelha(v, PM_PROG) ? "atras" : ""; }
/* de quem falar no alto: quem está conectado agora (a versão que precisa de atenção primeiro) ou, sem ninguém, quem veio por último */
function rclAtual(L) {
  const peso = (x) => ["velha", "atras", ""].indexOf(rclSituacao(x.v));
  return L.filter(rclEmUso).sort((x, y) => peso(x) - peso(y))[0] || L[0] || null;
}

/* ---------------- para o agente (registros.resumo) ---------------- */
function rclDados() {
  return { conectado: pmEstado === "conectado", versaoDoApp: rclAppV(), versaoMaisNova: PM_PROG, versaoMinima: PM_MIN,
    conexoes: rclConexoes().slice(0, 10).map((x) => x.f ? { falha: "o navegador bloqueou a conexão", vezes: x.n || 1, inicio: rgQuando(rtInstante(x.de)), ultima: rgQuando(rtInstante(x.ate)), versaoDoApp: x.app || "" }
      : { agente: x.a, conector: x.v, instalado: rclJeito(x.j), versaoDoApp: x.app || "", inicio: rgQuando(rtInstante(x.de)), ultimaNoticia: rgQuando(rtInstante(x.ate)), aberta: rclConAberta(x), leituras: x.l || 0, propostas: x.p || 0, simulacoes: x.s || 0, erros: x.e || {}, quedas: x.q || 0 }),
    versoes: rclLer().map((x) => ({ agente: x.a, versao: x.v, instalada: rclJeito(x.j), emUso: rclEmUso(x), primeiraVez: rgQuando(rtInstante(x.de)), ultimaVez: rgQuando(rtInstante(x.ate)), versaoDoApp: x.app || "" })) };
}

/* ---------------- no relatório ---------------- */
function rclRelatorio(L) {
  const V = rclLer(), u = pmUso();
  const nomes = { desligado: "desligada", procurando: "ligada, sem o Claude aberto", programa: "programa encontrado, agente ainda não se apresentou", conectado: "conectada" };
  L.push("conexão agora: " + (nomes[pmEstado] || pmEstado) + " · uso hoje: " + (u.leituras || 0) + " leitura(s), " + (u.propostas || 0) + " proposta(s)");
  L.push("app " + rclAppV() + " · conector mais novo: " + PM_PROG + " · conector mais antigo que ainda serve: " + PM_MIN);
  if (V.length) L.push("versões do conector registradas (da mais recente):"); else L.push("versões do conector registradas: nenhuma neste aparelho");
  V.forEach((x, i) => L.push("· conector " + x.v + " | " + x.a + " | " + rclJeito(x.j) + " | " + diagQuando(rtInstante(x.de)) + " → " + (rclEmUso(x) ? "em uso agora" : diagQuando(rtInstante(x.ate)))
    + (x.app ? " | app " + x.app : "") + (i === V.findIndex((y) => y.a === x.a && y.j === x.j) ? { velha: " | PRECISA ATUALIZAR", atras: " | há um mais novo" }[rclSituacao(x.v)] || "" : "")));      /* só na última de cada um: a que já foi trocada não pede nada */
  const C = rclConexoes();
  if (!C.length) return;
  L.push("últimas conexões (guarda " + RCL_CON_MAX + "):");
  const fins = { saiu: "conversa encerrada", fechou: "Claude fechado ou conexão interrompida", pagina: "página do app fechada", desligou: "desligada no app" };
  C.forEach((x) => {
    const de = diagQuando(rtInstante(x.de)), ate = diagQuando(rtInstante(x.ate));
    if (x.f) { L.push("· " + de + (x.n > 1 ? " → " + ate : "") + " | O NAVEGADOR BLOQUEOU A CONEXÃO" + (x.n > 1 ? " ×" + x.n : "") + " | app " + x.app); return; }
    const er = Object.keys(x.e || {}).map((k) => k + " " + x.e[k]).join(", ");
    L.push("· " + de + " → " + (rclConAberta(x) ? "aberta" : ate) + " | " + rclQuem(x) + " | app " + x.app + " | leituras " + (x.l || 0) + ", propostas " + (x.p || 0) + ", simulações " + (x.s || 0) + (er ? " | erros: " + er : "")
      + (x.q ? " | caiu e voltou " + x.q + "×" : "") + (x.velho ? " | CONECTOR ANTIGO DEMAIS" : "") + (rclConAberta(x) ? "" : " | " + (fins[x.fim] || "sem aviso do fim")));
  });
}

/* ---------------- o quadro no Diagnóstico ---------------- */
function rclDia(iso) { const d = new Date(iso), p = (n) => String(n).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }
function rclPintar() {
  const ul = $("rclLista"), ag = $("rclAgora");
  if (!ul || !ag) return;
  const V = rclLer(), x = rclAtual(V), s = x ? rclSituacao(x.v) : "";
  ag.textContent = !x ? t("rcl_nada") : t(rclEmUso(x) ? "rcl_agora" : "rcl_ultima", { v: x.v, a: x.a, p: rclAppV() }) + (s ? " " + t("rcl_" + s, { n: PM_PROG }) : " " + t("rcl_em_dia"));
  ag.className = "rcl-agora" + (s === "velha" ? " rcl-alerta" : "");
  ul.innerHTML = ""; ul.hidden = !V.length;
  V.slice(0, RCL_TELA).forEach((y) => {
    const li = document.createElement("li"), luz = document.createElement("span"), nome = document.createElement("span"), quando = document.createElement("span"), uso = rclEmUso(y), de = rclDia(y.de), ate = rclDia(y.ate);
    li.className = "cnc-conv"; luz.className = "hdr-ia-luz" + (uso ? " acesa" : ""); luz.setAttribute("aria-hidden", "true");
    nome.className = "cnc-conv-nome"; nome.textContent = t("rcl_linha", { v: y.v, a: y.a, j: t("rcl_j_" + (y.j || "nao")) });
    quando.className = "cnc-conv-uso"; quando.textContent = uso ? t("rcl_desde", { d: de }) : de === ate ? de : t("rcl_periodo", { d: de, a: ate });
    li.append(luz, nome, quando); ul.append(li);
  });
  const mais = $("rclMais");
  mais.hidden = V.length <= RCL_TELA;
  mais.textContent = mais.hidden ? "" : t("rcl_mais", { n: V.length - RCL_TELA });
  $("btnRclPreparar").hidden = !!x && !s;
  $("rclExp").hidden = !x;
  rclConPintar();
}
function rclHora(iso, dia) { const d = new Date(iso), p = (n) => String(n).padStart(2, "0"); return (dia ? rclDia(iso).slice(0, 5) + " " : "") + p(d.getHours()) + ":" + p(d.getMinutes()); }
/* "Últimas conexões": fechada, só a conta; aberta, uma por linha */
function rclConPintar() {
  const cx = $("rclCon"), ul = $("rclConLista"), C = rclConexoes();
  cx.hidden = !C.length;
  if (!C.length) return;
  $("rclConTit").textContent = t("rcl_con_tit", { n: C.length });
  ul.innerHTML = "";
  C.forEach((x) => {
    const li = document.createElement("li"), aberta = rclConAberta(x), diz = (cls, txt) => { const s = document.createElement("span"); s.className = cls; s.textContent = txt; li.append(s); };
    const outroDia = rclDia(x.de) !== rclDia(x.ate), de = rclHora(x.de, true), ate = rclHora(x.ate, outroDia), quando = aberta ? t("rcl_con_aberta", { d: de }) : de === rclHora(x.ate, true) ? de : t("rcl_con_ate", { d: de, a: ate });
    li.className = "rcl-con-li";
    if (x.f) { diz("rcl-con-t", quando); diz("rcl-con-d rcl-alerta", t(x.n > 1 ? "rcl_con_bloq_n" : "rcl_con_bloq", { n: x.n })); ul.append(li); return; }
    const er = rclErros(x);
    diz("rcl-con-t", quando + " · " + x.a);
    diz("rcl-con-d", (x.v ? t("rcl_con", { v: x.v, j: t("rcl_j_" + (x.j || "nao")) }) : t("rcl_con_sem")) + " · app " + x.app);
    diz("rcl-con-d", [t("cnc_conv_uso", { l: x.l || 0, p: x.p || 0 }), er ? t("rcl_con_err", { n: er }) : "", x.q ? t("rcl_con_caiu", { n: x.q }) : ""].filter(Boolean).join(" · "));
    if (x.velho) diz("rcl-con-d rcl-alerta", t("rcl_con_velho"));
    ul.append(li);
  });
}
/* leva o relatório e a linha do tempo para o assunto "IA e agentes" */
function rclVer() {
  diagAssunto = "ia";
  const g = $("diagTempo");
  if (g) g.open = true;
  rtAoMudarFiltro();
  try { g.scrollIntoView({ block: "start" }); } catch (e) {}
}
function rclIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnRclVer", rclVer);
  /* a página se fecha: a conexão termina aqui, e não na última pergunta */
  window.addEventListener("pagehide", () => { try { rclSaiu(pmConversas, "pagina"); } catch (e) {} });
  liga("btnRclPreparar", () => {
    const x = rclAtual(rclLer());
    $("dlgDiagnostico").close();
    cncAbrir(x && x.j === "cmd" ? "avancado" : undefined);      /* quem instalou por comando troca pelo comando */
  });
}
