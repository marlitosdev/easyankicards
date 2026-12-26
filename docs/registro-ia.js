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
 * REGRAS
 *  1. UMA LINHA POR VERSÃO, e não por conexão: agente + jeito + versão, com a primeira e a última vez. Duas conversas abertas
 *     com versões diferentes não enchem a lista.
 *  2. SÓ O QUE O PROGRAMA DISSE. Sem versão, nada é anotado; sem como saber o jeito, a linha diz isso (cncJeitoDe).
 *  3. SEM NOME DE PASTA: o relatório sai daqui para outra pessoa ler.
 *  4. Vale só para este aparelho (eac_mcp_…): não vai no backup.
 *  5. Quem já se conectava antes deste arquivo não começa do zero: a primeira leitura aproveita o que o registro ainda guarda.
 * ===================================================================== */
const RCL_CHAVE = "eac_mcp_versoes";     /* [{ a: agente, v: versão, j: "ext"|"cmd"|"", de, ate: ISO, app: versão do app na primeira vez }] */
const RCL_MAX = 40;                      /* versões guardadas; sai a que não aparece há mais tempo */
const RCL_TELA = 6;                      /* linhas no quadro; o relatório leva todas */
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
  return { conectado: pmEstado === "conectado", versaoMaisNova: PM_PROG, versaoMinima: PM_MIN,
    versoes: rclLer().map((x) => ({ agente: x.a, versao: x.v, instalada: rclJeito(x.j), emUso: rclEmUso(x), primeiraVez: rgQuando(rtInstante(x.de)), ultimaVez: rgQuando(rtInstante(x.ate)), versaoDoApp: x.app || "" })) };
}

/* ---------------- no relatório ---------------- */
function rclRelatorio(L) {
  const V = rclLer(), u = pmUso();
  const nomes = { desligado: "desligada", procurando: "ligada, sem o Claude aberto", programa: "programa encontrado, agente ainda não se apresentou", conectado: "conectada" };
  L.push("conexão agora: " + (nomes[pmEstado] || pmEstado) + " · uso hoje: " + (u.leituras || 0) + " leitura(s), " + (u.propostas || 0) + " proposta(s)");
  L.push("versão mais nova da conexão: " + PM_PROG + " · a mais antiga que ainda serve: " + PM_MIN);
  if (!V.length) { L.push("versões registradas: nenhuma neste aparelho"); return; }
  L.push("versões registradas (da mais recente):");
  V.forEach((x, i) => L.push("· " + x.v + " | " + x.a + " | " + rclJeito(x.j) + " | " + diagQuando(rtInstante(x.de)) + " → " + (rclEmUso(x) ? "em uso agora" : diagQuando(rtInstante(x.ate)))
    + (x.app ? " | app " + x.app : "") + (i === V.findIndex((y) => y.a === x.a && y.j === x.j) ? { velha: " | PRECISA ATUALIZAR", atras: " | há uma mais nova" }[rclSituacao(x.v)] || "" : "")));      /* só na última de cada um: a que já foi trocada não pede nada */
}

/* ---------------- o quadro no Diagnóstico ---------------- */
function rclDia(iso) { const d = new Date(iso), p = (n) => String(n).padStart(2, "0"); return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }
function rclPintar() {
  const ul = $("rclLista"), ag = $("rclAgora");
  if (!ul || !ag) return;
  const V = rclLer(), x = rclAtual(V), s = x ? rclSituacao(x.v) : "";
  ag.textContent = !x ? t("rcl_nada") : t(rclEmUso(x) ? "rcl_agora" : "rcl_ultima", { v: x.v, a: x.a }) + (s ? " " + t("rcl_" + s, { n: PM_PROG }) : " " + t("rcl_em_dia"));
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
  liga("btnRclPreparar", () => {
    const x = rclAtual(rclLer());
    $("dlgDiagnostico").close();
    cncAbrir(x && x.j === "cmd" ? "avancado" : undefined);      /* quem instalou por comando troca pelo comando */
  });
}
