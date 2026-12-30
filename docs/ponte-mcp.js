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
 * VÁRIAS CONVERSAS (19.322.0). O programa divide a conexão entre as conversas do agente e manda a lista delas
 * ({ id, nome, pasta, versao, jeito }); cada pedido vem com o "conversa" de quem pediu, e é esse o autor da proposta. O jeito
 * (19.331.0) diz se o programa veio da extensão do Claude ("extensao") ou do PowerShell ("").
 *
 * O PROGRAMA ENVELHECE: é um arquivo no computador da pessoa. PM_PROG é a versão que acompanha este app (o teste confere
 * com a do eac-mcp.js). Só o programa abaixo de PM_MIN vira aviso na janela: instalar de novo dá trabalho, e uma versão nova que
 * não muda a conversa com o app não vale o incômodo. Mudou o que os dois trocam entre si? Aí suba o PM_MIN junto.
 *
 * O QUE A PESSOA VÊ
 *   - o selo "🔌 <agente> conectado" no topo (#pmSelo), só enquanto conectado; tocar abre a janela Preparar o Claude
 *   - na tela Agentes, a seção Conexão: a chave, o estado e o uso de hoje. Instalar é na janela Preparar o Claude
 *
 * ┌── MAPA DO ARQUIVO ───────────────────────────────────────────────┐
 * │ pmLigado, pmLigar          a chave (guardada neste aparelho)     │
 * │ pmConectar, pmTentarDeNovo, pmPressa, pmFechar   a conexão       │
 * │ pmMensagem, pmExecutar     o que chega do programa               │
 * │ pmContar                   o uso de hoje                         │
 * │ pmConversasNovas, pmRotulos, pmVelho   as conversas              │
 * │ pmPintar                   a seção e o selo do topo              │
 * │ pmTextoCode, …Desktop, …Atualizar, …Skill       os comandos      │
 * └──────────────────────────────────────────────────────────────────┘
 * A chave NÃO vai no backup: ligar a ponte é decisão deste computador, não do material.
 * ===================================================================== */
const PM_LOCAL = "eac_mcp_ligado";
const PM_USO = "eac_mcp_uso";
const PM_PORTA = 47321;
const PM_ESPERAS = [2000, 5000, 10000, 20000, 30000];    /* procurando o programa: espera crescente, até 30 s */
let pmWs = null, pmEstado = "desligado", pmAgente = "", pmTentativa = 0, pmTimer = null, pmVersaoProg = "";
const PM_PROG = "19.334.0";                              /* a versão do docs/mcp/eac-mcp.js que acompanha este app */
const PM_MIN = "19.326.0";                               /* abaixo desta, a pessoa é avisada de que precisa trocar o programa */
const PM_JEITO = "19.331.0";                             /* desta em diante, o programa que atende repassa o jeito de cada conversa */
const PM_ESPERA_PRESSA = 3000;                           /* a pessoa está instalando ou acabou de abrir o Claude: procura mais vezes */
let pmPressaAte = 0;
let pmViuPerm = false;                                    /* já olhou, nesta abertura, se o navegador bloqueia a conexão */
let pmSkill = null;                                       /* o /easyankicards deste computador: null (o programa não diz) · "" (não há) · "nossa" · "outra" */
let pmConversas = [];                                    /* { id, nome, pasta, versao, jeito, leituras, propostas } */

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
  let ws, abriu = false;
  try { ws = new WebSocket(pmEndereco()); }
  catch (e) { try { reg("ERRO", "MCP: não abri a conexão", (e && e.message) || String(e)); } catch (x) {} pmTentarDeNovo(); return; }
  pmWs = ws;
  ws.onopen = () => {
    if (pmWs !== ws) return;
    abriu = true;
    pmTentativa = 0;
    pmMudarEstado(pmAgente ? "conectado" : "programa");
    let comandos = [];
    try { comandos = eacLista(); } catch (e) {}
    pmEnviar({ t: "ola", versao: typeof VERSAO !== "undefined" ? VERSAO : "", comandos, conversas: true });
  };
  ws.onmessage = (ev) => { if (pmWs === ws) pmMensagem(ev && ev.data); };
  ws.onclose = () => {
    if (pmWs !== ws) return;
    pmWs = null;
    const era = pmEstado;
    try { rclSaiu(pmConversas, "fechou"); } catch (e) {}
    /* (19.339.0) nem abriu: pode ser o navegador bloqueando. Olha uma vez por abertura do app, para o bloqueio ir para o registro
     * mesmo sem a janela Preparar o Claude aberta. Só consulta: não faz o navegador perguntar nada */
    if (!abriu && !pmViuPerm) { pmViuPerm = true; try { cncVerPermissao().then(() => cncPintar()); } catch (e) {} }
    pmAgente = ""; pmConversas = [];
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
  const ms = Date.now() < pmPressaAte ? PM_ESPERA_PRESSA : PM_ESPERAS[Math.min(pmTentativa, PM_ESPERAS.length - 1)];
  pmTentativa++;
  pmTimer = setTimeout(() => { pmTimer = null; pmConectar(); }, ms);
}
/* procura já, e de PM_ESPERA_PRESSA em PM_ESPERA_PRESSA pelo tempo dito */
function pmPressa(ms) {
  pmPressaAte = Math.max(pmPressaAte, Date.now() + ms);
  if (!pmLigado()) return;
  pmTentativa = 0;
  if (!pmWs) pmConectar();
}
function pmFechar() {
  clearTimeout(pmTimer); pmTimer = null;
  const ws = pmWs;
  try { rclSaiu(pmConversas, "desligou"); } catch (e) {}
  pmWs = null; pmAgente = ""; pmConversas = [];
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
  if (m.t === "ola" || m.t === "agente" || m.t === "conversas") {
    if (m.versao) pmVersaoProg = String(m.versao).slice(0, 20);
    const lista = m.t === "conversas" ? m.lista : m.conversas;
    if (m.t !== "agente") pmSkill = ["", "nossa", "outra"].indexOf(m.skill) >= 0 ? m.skill : null;
    if (Array.isArray(lista)) { pmConversasNovas(lista); return; }
    /* o programa de antes da 19.322.0: uma conversa só, sem lista */
    const nome = m.nome != null ? m.nome : m.agente;
    if (nome) pmConversasNovas([{ id: "unica", nome, pasta: "", versao: pmVersaoProg }]);
    return;
  }
  if (m.t === "executar") { pmExecutar(m); return; }
}
function pmLimpo(x) { return typeof agNomeLimpo === "function" ? agNomeLimpo(x) : String(x == null ? "" : x).slice(0, 40); }
/* (19.331.0) o programa Claude se apresenta como "claude-ai": na tela é Claude */
function pmNome(x) { const n = pmLimpo(x); return /^(claude[-_ ]?ai|local-agent-mode.*)$/i.test(n) ? "Claude" : n; }
/* a lista que veio do programa: quem entrou, quem saiu, e a contagem de cada uma */
function pmConversasNovas(lista) {
  const limpo = pmLimpo;
  const antes = pmConversas, vistas = {};
  pmConversas = lista.filter((c) => c && typeof c === "object" && c.id != null).slice(0, 30).map((c) => {
    const id = String(c.id).slice(0, 20), velha = antes.filter((x) => x.id === id)[0] || {};
    return { id, nome: pmNome(c.nome), pasta: limpo(c.pasta), versao: String(c.versao || "").slice(0, 20), jeito: c.jeito === "extensao" ? "extensao" : "", leituras: velha.leituras || 0, propostas: velha.propostas || 0 };
  }).filter((c) => c.nome && !vistas[c.id] && (vistas[c.id] = true));
  const dito = (c) => c.nome + (c.pasta ? " · " + c.pasta : "") + (c.versao ? " · programa " + c.versao : "") + (c.jeito ? " · " + c.jeito : "");
  const novas = pmConversas.filter((c) => !antes.some((x) => x.id === c.id && x.nome === c.nome));
  const idas = antes.filter((c) => !pmConversas.some((x) => x.id === c.id));
  pmAgente = pmConversas.length ? pmConversas[0].nome : "";
  /* a versão de cada uma fica nos registros da IA (registro-ia.js): antes do reg, que é de onde o histórico nasce na primeira vez */
  try { rclAnotar(novas.concat(idas)); rclSaiu(idas.concat(antes.filter((x) => novas.some((c) => c.id === x.id))), "saiu"); rclEntrou(novas); } catch (e) { try { reg("ERRO", "não anotei a versão da conexão", (e && e.message) || String(e)); } catch (x) {} }
  try { novas.forEach((c) => reg("AGENTES", "MCP: agente conectado", dito(c))); idas.forEach((c) => reg("AGENTES", "MCP: conversa saiu", dito(c))); } catch (e) {}
  if (novas.length) { try { toastMsg(t("pm_conectou", { a: pmRotulos()[pmConversas.indexOf(novas[novas.length - 1])] }), 3500); } catch (e) {} }
  pmMudarEstado(pmConversas.length ? "conectado" : "programa");
  pmPintar();
}
/* o nome de cada conversa na tela, onde ela se chama "conexão" (19.350.0): agente e pasta; iguais (ou sem pasta) ganham número */
function pmRotulos() {
  const base = pmConversas.map((c) => c.nome + (c.pasta ? " · " + c.pasta : ""));
  return base.map((b, i) => base.filter((x) => x === b).length > 1 ? t("pm_conversa_n", { a: b, n: base.slice(0, i + 1).filter((x) => x === b).length }) : b);
}
function pmQuem() { return pmConversas.length > 1 ? t("pm_n_conversas", { n: pmConversas.length }) : pmAgente; }
/* a versão do programa mais velho em uso, ou "" se todos ainda servem */
function pmMaisVelha(a, b) {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0);
  return false;
}
function pmVelho() {
  return pmConversas.map((c) => c.versao).filter((v) => /^\d+(\.\d+)*$/.test(v) && pmMaisVelha(v, PM_MIN)).sort((a, b) => pmMaisVelha(a, b) ? -1 : 1)[0] || "";
}
async function pmExecutar(m) {
  const nome = String(m.nome || "");
  const args = m.args && typeof m.args === "object" && !Array.isArray(m.args) ? m.args : {};
  /* quem pediu: a conversa do pedido, e não a primeira da lista */
  const conv = pmConversas.filter((c) => c.id === m.conversa)[0] || (m.conversa == null ? pmConversas[0] : null);
  const quem = conv ? conv.nome : pmNome(m.agente) || pmAgente;
  const rotulo = conv ? pmRotulos()[pmConversas.indexOf(conv)] : quem;
  const conversa = conv ? conv.id : "";
  let r;
  try {
    try { pdSinal({ autor: { nome: quem }, conversa }); } catch (e) {}
    r = await eacExecutar(nome, args, { autor: { tipo: "agente", nome: quem }, conversa, conector: rclCon(conv), simular: !!m.simular });
  } catch (e) {
    r = { ok: false, comando: nome, erro: "falhou", mensagem: (e && e.message) || String(e) };
  }
  const def = typeof EAC_COMANDOS !== "undefined" ? EAC_COMANDOS[nome] : null;
  const conta = m.simular ? "simulacoes" : def && def.altera ? (r && r.ok ? "propostas" : "recusas") : "leituras";
  if (conv && conv[conta] !== undefined) conv[conta]++;
  try { rclUsou(conv, conta, r); } catch (e) {}
  pmContar(conta);
  try { reg("AGENTES", "MCP: " + nome + (m.simular ? " (simulação)" : ""), (rotulo || t("ag_sem_nome")) + " · " + (r && r.ok ? "ok" : (r && r.erro) || "erro")); } catch (e) {}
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
/* (19.331.0) este computador já está preparado e o Claude é que está fechado: nada a instalar, nada a corrigir */
function pmFechado() { return pmEstado === "procurando" && cncJaViu(); }
function pmEstadoTexto() {
  if (pmEstado === "conectado") return t("pm_e_conectado", { a: pmQuem() });
  if (pmEstado === "programa") return t("pm_e_programa");
  if (pmEstado === "procurando") return t(pmFechado() ? "cnc_p3_abra" : "pm_e_procurando");
  return t("pm_e_desligado");
}
function pmPintar() {
  const lig = pmLigado();
  const ch = $("pmChave");
  if (ch) { ch.setAttribute("aria-checked", lig ? "true" : "false"); ch.className = "pm-chave" + (lig ? " pm-chave-on" : ""); }
  const es = $("pmEstado");
  if (es) { es.textContent = pmEstadoTexto(); es.className = "pm-estado pm-e-" + (pmFechado() ? "fechado" : pmEstado); }
  const uso = $("pmUso");
  if (uso) {
    const u = pmUso();
    uso.textContent = pmEstado === "conectado" || u.leituras || u.propostas ? t("pm_uso", { l: u.leituras || 0, p: u.propostas || 0 }) : "";
    uso.hidden = !uso.textContent;
  }
  const selo = $("pmSelo");
  if (selo) {
    selo.hidden = pmEstado !== "conectado";
    selo.textContent = t(pmConversas.length > 1 ? "pm_selo_n" : "pm_selo", { a: pmAgente || t("ag_sem_nome"), n: pmConversas.length });
    selo.title = t("pm_selo_aj");
  }
  /* (19.321.0) a luz do botão Agentes e a janela Preparar o Claude acompanham */
  try { iacPintarSelo(); cncPintar(); } catch (e) {}
  try { asChegou(); } catch (e) {}
  try { pdChegou(); } catch (e) {}
  try { if ($("dlgDiagnostico").open) rclPintar(); } catch (e) {}
}

/* ---------------- como instalar ----------------
 * (19.322.0) O PRÓPRIO COMANDO BAIXA o programa. Pelo navegador, com o arquivo já em Downloads, o novo virava
 * "eac-mcp (1).js" e o Claude seguia abrindo o velho. */
const PM_ARQ = '"$env:USERPROFILE\\Downloads\\eac-mcp.js"';
function pmUrlProg() { return String(location.href).replace(/[?#].*$/, "").replace(/[^/]*$/, "") + "mcp/eac-mcp.js"; }      /* o mesmo endereço de onde o app abriu */
function pmTextoBaixar() { return 'iwr -UseBasicParsing "' + pmUrlProg() + '" -OutFile ' + PM_ARQ; }
/* (19.326.0) o programa novo também cria o /easyankicards. O "if ($?)" não deixa um programa antigo rodar se o arquivo não baixou:
 * ele não conhece o --skill e ficaria parado no PowerShell */
function pmTextoCode() { return pmTextoBaixar() + "; if ($?) { claude mcp add --scope user easyankicards -- node " + PM_ARQ + "; node " + PM_ARQ + " --skill }"; }
function pmTextoAtualizar() { return pmTextoBaixar() + "; if ($?) { node " + PM_ARQ + " --skill }"; }
function pmTextoSkill() { return "node " + PM_ARQ + " --skill"; }
function pmTextoDesktop() { return pmTextoBaixar() + "; node " + PM_ARQ + " --config"; }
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
  liga("pmSelo", () => { try { cncAbrir(); } catch (e) {} });
  /* (19.331.0) a pessoa voltou para o app, talvez depois de abrir o Claude: procura já, sem esperar a volta seguinte */
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && pmLigado() && !pmWs) pmPressa(20000); });
  pmPintar();
  if (pmLigado()) pmConectar();
}
