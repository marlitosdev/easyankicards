/* =====================================================================
 * PONTE MCP — o app aberto conversa com o programa eac-mcp.js do computador (19.314.0)
 *
 * POR QUE EXISTE. Um agente como o Claude Code ou o Claude Desktop fala MCP, e o app mora numa aba do navegador. O
 * programa docs/mcp/eac-mcp.js (que o agente abre) escuta em ws://127.0.0.1; esta ponte, LIGADA PELA PESSOA, conecta
 * a aba a ele e roda cada pedido pela mesma porta dos agentes (eacExecutar, com o autor "agente" e o nome que o
 * cliente MCP deu). Ler devolve dados; escrever vira proposta em "Para conferir", com as permissões da tela Agentes.
 *
 * ESTADOS (pmEstado): desligado · procurando (chave ligada, programa não achado: tenta de novo, com espera crescente)
 *   · programa (conectou ao programa; o agente ainda não disse o nome) · conectado (o agente disse quem é)
 *
 * O QUE A PESSOA VÊ
 *   - o selo "🔌 <agente> conectado" no topo (#pmSelo), só enquanto conectado; tocar abre a tela Agentes
 *   - na tela Agentes, a seção Conexão: a chave, o estado, o uso de hoje e "Como instalar"
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pmLigado, pmLigar          a chave (guardada neste aparelho)     │
 * │ pmConectar, pmTentarDeNovo, pmFechar   a conexão                 │
 * │ pmMensagem, pmExecutar     o que chega do programa               │
 * │ pmContar                   o uso de hoje                         │
 * │ pmPintar                   a seção e o selo do topo              │
 * │ pmBaixarPrograma, pmTextoCode, pmTextoDesktop   "Como instalar"  │
 * └──────────────────────────────────────────────────────────────────┘
 * A chave NÃO vai no backup: ligar a ponte é decisão deste computador, não do material.
 * ===================================================================== */
const PM_LOCAL = "eac_mcp_ligado";
const PM_USO = "eac_mcp_uso";
const PM_PORTA = 47321;
const PM_ESPERAS = [2000, 5000, 10000, 20000, 30000];    /* procurando o programa: espera crescente, até 30 s */
let pmWs = null, pmEstado = "desligado", pmAgente = "", pmTentativa = 0, pmTimer = null, pmVersaoProg = "";

function pmLigado() { try { return localStorage.getItem(PM_LOCAL) === "1"; } catch (e) { return false; } }
function pmPorta() { try { return Number(localStorage.getItem("eac_mcp_porta")) || PM_PORTA; } catch (e) { return PM_PORTA; } }
function pmEndereco() { return "ws://127.0.0.1:" + pmPorta(); }
function pmMudarEstado(e) {
  if (pmEstado === e) return;
  pmEstado = e;
  try { reg("AGENTES", "MCP: " + e, pmAgente || ""); } catch (x) {}
  pmPintar();
}

/* ---------------- a chave ---------------- */
function pmLigar(sim) {
  try { localStorage.setItem(PM_LOCAL, sim ? "1" : ""); } catch (e) {}
  try { reg("AGENTES", sim ? "MCP: chave ligada" : "MCP: chave desligada", ""); } catch (e) {}
  if (sim) { pmTentativa = 0; pmConectar(); try { toastMsg(t("pm_ligou"), 3500); } catch (e) {} }
  else { pmFechar(); pmMudarEstado("desligado"); try { toastMsg(t("pm_desligou"), 3000); } catch (e) {} }
  pmPintar();
}

/* ---------------- a conexão ---------------- */
function pmConectar() {
  clearTimeout(pmTimer); pmTimer = null;
  if (!pmLigado()) return;
  if (typeof WebSocket !== "function") { try { reg("ERRO", "MCP: este navegador não tem WebSocket", ""); } catch (e) {} pmMudarEstado("procurando"); return; }
  if (pmWs) return;
  pmMudarEstado(pmEstado === "desligado" ? "procurando" : pmEstado);
  let ws;
  try { ws = new WebSocket(pmEndereco()); }
  catch (e) { try { reg("ERRO", "MCP: não abri a conexão", (e && e.message) || String(e)); } catch (x) {} pmTentarDeNovo(); return; }
  pmWs = ws;
  ws.onopen = () => {
    if (pmWs !== ws) return;
    pmTentativa = 0;
    pmMudarEstado(pmAgente ? "conectado" : "programa");
    let comandos = [];
    try { comandos = eacLista(); } catch (e) {}
    pmEnviar({ t: "ola", versao: typeof VERSAO !== "undefined" ? VERSAO : "", comandos });
  };
  ws.onmessage = (ev) => { if (pmWs === ws) pmMensagem(ev && ev.data); };
  ws.onclose = () => {
    if (pmWs !== ws) return;
    pmWs = null;
    const era = pmEstado;
    pmAgente = "";
    if (!pmLigado()) { pmMudarEstado("desligado"); return; }
    if (era === "conectado" || era === "programa") { try { toastMsg(t("pm_caiu"), 4000); } catch (e) {} }
    pmMudarEstado("procurando");
    pmTentarDeNovo();
  };
  ws.onerror = () => {};      /* o onclose vem logo depois e decide */
}
function pmTentarDeNovo() {
  clearTimeout(pmTimer);
  if (!pmLigado()) return;
  const ms = PM_ESPERAS[Math.min(pmTentativa, PM_ESPERAS.length - 1)];
  pmTentativa++;
  pmTimer = setTimeout(() => { pmTimer = null; pmConectar(); }, ms);
}
function pmFechar() {
  clearTimeout(pmTimer); pmTimer = null;
  const ws = pmWs;
  pmWs = null; pmAgente = "";
  if (ws) { try { ws.close(); } catch (e) {} }
}
function pmEnviar(obj) {
  if (!pmWs) return false;
  try { pmWs.send(JSON.stringify(obj)); return true; }
  catch (e) { try { reg("ERRO", "MCP: não consegui responder ao programa", (e && e.message) || String(e)); } catch (x) {} return false; }
}

/* ---------------- o que chega ---------------- */
function pmMensagem(txt) {
  let m;
  try { m = JSON.parse(String(txt)); } catch (e) { try { reg("ERRO", "MCP: mensagem que não é JSON", String(txt).slice(0, 80)); } catch (x) {} return; }
  if (!m || typeof m !== "object") return;
  if (m.t === "ola" || m.t === "agente") {
    if (m.versao) pmVersaoProg = String(m.versao).slice(0, 20);
    const nome = typeof agNomeLimpo === "function" ? agNomeLimpo(m.nome != null ? m.nome : m.agente) : String(m.nome || m.agente || "").slice(0, 40);
    if (nome) {
      const novo = nome !== pmAgente;
      pmAgente = nome;
      if (novo) { try { reg("AGENTES", "MCP: agente conectado", nome + (pmVersaoProg ? " · programa " + pmVersaoProg : "")); } catch (e) {} }
      if (novo) { try { toastMsg(t("pm_conectou", { a: nome }), 3500); } catch (e) {} }
      pmMudarEstado("conectado");
      pmPintar();
    }
    return;
  }
  if (m.t === "executar") { pmExecutar(m); return; }
}
async function pmExecutar(m) {
  const nome = String(m.nome || "");
  const args = m.args && typeof m.args === "object" && !Array.isArray(m.args) ? m.args : {};
  let r;
  try {
    r = await eacExecutar(nome, args, { autor: { tipo: "agente", nome: pmAgente }, simular: !!m.simular });
  } catch (e) {
    r = { ok: false, comando: nome, erro: "falhou", mensagem: (e && e.message) || String(e) };
  }
  const def = typeof EAC_COMANDOS !== "undefined" ? EAC_COMANDOS[nome] : null;
  pmContar(m.simular ? "simulacoes" : def && def.altera ? (r && r.ok ? "propostas" : "recusas") : "leituras");
  try { reg("AGENTES", "MCP: " + nome + (m.simular ? " (simulação)" : ""), (pmAgente || t("ag_sem_nome")) + " · " + (r && r.ok ? "ok" : (r && r.erro) || "erro")); } catch (e) {}
  pmEnviar({ t: "resposta", id: m.id, resposta: r });
}

/* ---------------- o uso de hoje ---------------- */
function pmHoje() { try { return hojeISO(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
function pmUso() {
  try { const u = JSON.parse(localStorage.getItem(PM_USO) || "{}"); return u && u.dia === pmHoje() ? u : { dia: pmHoje() }; }
  catch (e) { return { dia: pmHoje() }; }
}
function pmContar(k) {
  const u = pmUso();
  u[k] = (u[k] || 0) + 1;
  try { localStorage.setItem(PM_USO, JSON.stringify(u)); } catch (e) {}
  pmPintar();
}

/* ---------------- a tela ---------------- */
function pmEstadoTexto() {
  if (pmEstado === "conectado") return t("pm_e_conectado", { a: pmAgente });
  if (pmEstado === "programa") return t("pm_e_programa");
  if (pmEstado === "procurando") return t("pm_e_procurando");
  return t("pm_e_desligado");
}
function pmPintar() {
  const lig = pmLigado();
  const ch = $("pmChave");
  if (ch) { ch.setAttribute("aria-checked", lig ? "true" : "false"); ch.className = "pm-chave" + (lig ? " pm-chave-on" : ""); }
  const es = $("pmEstado");
  if (es) { es.textContent = pmEstadoTexto(); es.className = "pm-estado pm-e-" + pmEstado; }
  const uso = $("pmUso");
  if (uso) {
    const u = pmUso();
    uso.textContent = pmEstado === "conectado" || u.leituras || u.propostas ? t("pm_uso", { l: u.leituras || 0, p: u.propostas || 0 }) : "";
    uso.hidden = !uso.textContent;
  }
  const selo = $("pmSelo");
  if (selo) {
    selo.hidden = pmEstado !== "conectado";
    selo.textContent = t("pm_selo", { a: pmAgente || t("ag_sem_nome") });
    selo.title = t("pm_selo_aj");
  }
}

/* ---------------- como instalar ---------------- */
function pmTextoCode() { return 'claude mcp add --scope user easyankicards -- node "$env:USERPROFILE\\Downloads\\eac-mcp.js"'; }
function pmTextoDesktop() { return 'node "$env:USERPROFILE\\Downloads\\eac-mcp.js" --config'; }
async function pmBaixarPrograma() {
  try {
    const r = await window.fetch("mcp/eac-mcp.js", { cache: "no-cache" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const txt = await r.text();
    if (!/eac-mcp\.js/.test(txt)) throw new Error("o arquivo veio diferente do esperado");
    (window.baixarArquivo || baixarArquivo)(txt, "eac-mcp.js", "text/javascript");
    try { reg("AGENTES", "MCP: programa baixado", txt.length + " caracteres"); } catch (e) {}
    try { toastMsg(t("pm_baixou"), 5000); } catch (e) {}
    return true;
  } catch (e) {
    try { reg("ERRO", "MCP: não baixei o programa", (e && e.message) || String(e)); } catch (x) {}
    try { toastMsg(t("pm_baixar_falhou"), 6000); } catch (x) {}
    return false;
  }
}
/* copia o comando; sem permissão de copiar, o aviso traz o próprio comando para a pessoa selecionar */
async function pmCopiar(txt, qual) {
  try {
    await navigator.clipboard.writeText(txt);
    try { toastMsg(t("pm_copiou"), 5000); } catch (e) {}
    try { reg("AGENTES", "MCP: comando copiado", qual); } catch (e) {}
    return true;
  } catch (e) {
    try { toastMsg(t("pm_copiar_falhou", { c: txt }), 15000); } catch (x) {}
    try { reg("ERRO", "MCP: não copiei o comando", qual + " · " + ((e && e.message) || String(e))); } catch (x) {}
    return false;
  }
}

function pmIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("pmChave", () => pmLigar(!pmLigado()));
  liga("pmSelo", () => { try { agAbrir(); } catch (e) {} });
  liga("btnPmBaixar", () => pmBaixarPrograma());
  liga("btnPmCopiarCode", () => pmCopiar(pmTextoCode(), "Claude Code"));
  liga("btnPmCopiarDesktop", () => pmCopiar(pmTextoDesktop(), "Claude Desktop"));
  pmPintar();
  if (pmLigado()) pmConectar();
}
