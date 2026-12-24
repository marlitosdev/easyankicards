/* =====================================================================
 * O BOTÃO IA E A JANELA "CONECTAR O CLAUDE" (19.321.0)
 *
 * POR QUE EXISTE. O botão do alto dizia "Gemini" e só abria a chave. O Claude, que lê o app e deixa propostas, ligava-se em
 * Para conferir › Mais › Agentes: ninguém achava. E quando o navegador negava o acesso ao próprio computador, o app dizia
 * para sempre "Procurando o programa…", sem contar o motivo.
 *
 * O QUE A PESSOA VÊ
 *   - o botão "IA", com duas luzes (Gemini: há chave; Claude: conectado agora), e um menu com os dois e as permissões
 *   - a janela, em três passos; cada um fica verde sozinho: 1 ligar · 2 instalar (uma vez só) · 3 abrir o Claude e pedir
 *   - o bloqueio do navegador dito no passo 1, com o que fazer
 *
 * A conexão em si continua na ponte-mcp.js (pmLigar, pmEstado…); aqui é só a tela. A chave de Agentes é a mesma.
 *
 * A PERMISSÃO. O Chrome pergunta antes de um site falar com o computador: "loopback-network" (o próprio computador) e, com o
 * nome antigo, "local-network-access". Navegador que não conhece os nomes não tem a trava: segue sem aviso.
 * ===================================================================== */
const CNC_VISTO = "eac_mcp_visto";       /* este navegador já falou com o programa: o passo 2 está feito */
const CNC_PERMISSOES = ["loopback-network", "local-network-access"];
let cncPerm = "", cncPermObj = null, cncJeito = "", cncResultado = "";

/* ---------------- o menu do botão IA ---------------- */
function iamMenu(abrir, foco) {
  const m = $("iaMenu"), b = $("btnHdrIa");
  if (!m || !b) return;
  const sim = abrir === undefined ? m.hidden : !!abrir;
  if (sim) iamPintar();
  m.hidden = !sim;
  b.setAttribute("aria-expanded", sim ? "true" : "false");
  if (sim) { iamCaber(m); const p = $("iamGemini"); if (p && p.focus) p.focus(); } else if (foco && b.focus) b.focus();
}
/* no celular o botão não fica na ponta: o menu anda para o lado o que faltar para caber */
function iamCaber(m) {
  try {
    m.style.right = "0px";
    const r = m.getBoundingClientRect();
    if (r && r.width && r.left < 8) m.style.right = Math.round(r.left - 8) + "px";
  } catch (e) {}
}
function iamTemChave() { return typeof vzChaveApi === "function" && !!vzChaveApi(); }
function iamClaudeTxt() {
  if (pmEstadoAgora() === "conectado") return t("iam_c_con", { a: pmAgente || "Claude" });
  if (cncCelular()) return t("iam_c_cel");
  if (cncPasso1() === "bloqueado") return t("iam_c_bloq");
  return t(pmLigado() ? "iam_c_esp" : "iam_c_off");
}
function iamPintar() {
  const tem = iamTemChave(), con = pmEstadoAgora() === "conectado";
  const por = (id, cls, txt) => { const x = $(id); if (x) { if (cls !== null) x.className = cls; if (txt !== undefined) x.textContent = txt; } };
  por("iamGemLuz", "hdr-ia-luz" + (tem ? " acesa" : ""));
  por("iamGemEst", "iam-est" + (tem ? " iam-ok" : ""), t(tem ? "iam_g_tem" : "iam_g_falta"));
  por("iamClaLuz", "hdr-ia-luz" + (con ? " acesa" : ""));
  por("iamClaEst", "iam-est" + (con ? " iam-ok" : cncPasso1() === "bloqueado" && !cncCelular() ? " iam-alerta" : ""), iamClaudeTxt());
}

/* ---------------- a permissão do navegador ---------------- */
function pmEstadoAgora() { return typeof pmEstado !== "undefined" ? pmEstado : "desligado"; }
function cncCelular() { return /Android|iPhone|iPad|iPod|Mobile/i.test((typeof navigator !== "undefined" && navigator.userAgent) || ""); }
function cncDoProprioPc() { try { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); } catch (e) { return false; } }
async function cncVerPermissao() {
  const P = typeof navigator !== "undefined" ? navigator.permissions : null;
  /* o app servido do próprio computador não passa pela trava: a resposta "negado" ali não bloqueia nada (visto em 24/12/2026) */
  if (!P || typeof P.query !== "function" || cncDoProprioPc()) { cncPerm = ""; return cncPerm; }
  for (const name of CNC_PERMISSOES) {
    try {
      const p = await P.query({ name });
      if (!p || !p.state) continue;
      cncPermNova(p.state);
      if (cncPermObj && cncPermObj !== p) cncPermObj.onchange = null;
      cncPermObj = p;
      /* liberou nas configurações do site: tenta na hora, sem a pessoa voltar aqui */
      p.onchange = () => { cncPermNova(p.state); if (p.state !== "denied") cncDeNovo(); cncPintar(); };
      return cncPerm;
    } catch (e) { /* o navegador não conhece este nome: tenta o outro */ }
  }
  cncPerm = "";
  return cncPerm;
}
function cncPermNova(s) {
  if (s === "denied" && cncPerm !== "denied" && pmLigado()) { try { reg("AGENTES", "MCP: o navegador bloqueou o acesso ao computador; a conexão não abriu", "permissão: " + s); } catch (e) {} }
  cncPerm = s;
}
/* tenta conectar agora, sem esperar a próxima volta da procura */
function cncDeNovo() {
  if (!pmLigado()) return;
  pmTentativa = 0;
  if (!pmWs) pmConectar();
}

/* ---------------- os passos ---------------- */
function cncJaViu() { try { return localStorage.getItem(CNC_VISTO) === "1"; } catch (e) { return false; } }
/* "desligado" · "bloqueado" · "ligado" (quem já conectou não está bloqueado, diga o navegador o que disser) */
function cncPasso1() {
  if (!pmLigado()) return "desligado";
  const e = pmEstadoAgora();
  if (e === "programa" || e === "conectado") return "ligado";
  return cncPerm === "denied" ? "bloqueado" : "ligado";
}
function cncPor(n, estado, txt) {
  const li = $("cncP" + n), num = $("cncN" + n), p = $("cncT" + n);
  if (li) li.className = "cnc-passo cnc-" + estado;
  if (num) num.textContent = estado === "ok" ? "✓" : estado === "alerta" ? "!" : String(n);
  if (p) p.textContent = txt;
}
function cncVer(id, sim, azul) { const b = $(id); if (b) { b.hidden = !sim; if (azul !== undefined) b.className = azul ? "btn btn-azul" : "btn-min"; } }
function cncPintar() {
  /* o programa respondeu: o passo 2 está feito neste navegador, hoje e nas próximas vezes */
  const e = pmEstadoAgora(), con = e === "conectado";
  if ((con || e === "programa") && !cncJaViu()) { try { localStorage.setItem(CNC_VISTO, "1"); } catch (x) {} }
  iamPintar();
  if (!$("dlgClaude")) return;
  const cel = cncCelular(), s1 = cncPasso1(), inst = cncJaViu();
  if ($("cncCelular")) $("cncCelular").hidden = !cel;
  if ($("cncPassos")) $("cncPassos").hidden = cel;
  cncPor(1, s1 === "ligado" ? "ok" : s1 === "bloqueado" ? "alerta" : "vez", t("cnc_p1_" + s1));
  if ($("cncTit1")) $("cncTit1").textContent = t(s1 === "bloqueado" ? "cnc_p1_tit_bloq" : "cnc_p1_tit");
  cncVer("btnCncLigar", s1 === "desligado"); cncVer("btnCncDeNovo", s1 === "bloqueado"); cncVer("btnCncDesligar", s1 !== "desligado");
  const vez2 = !inst && s1 === "ligado";
  cncPor(2, inst ? "ok" : vez2 ? "vez" : "depois", t(inst ? "cnc_p2_ok" : "cnc_p2"));
  cncVer("btnCncInstalar", true, vez2);
  if ($("btnCncInstalar")) $("btnCncInstalar").textContent = t(inst ? "cnc_inst_denovo" : "cnc_inst");
  if ($("cncCmdCx")) $("cncCmdCx").hidden = !cncJeito;
  if (cncJeito) { $("cncCmd").textContent = cncJeito === "desktop" ? pmTextoDesktop() : pmTextoCode(); $("cncCmdAj").textContent = t(cncJeito === "desktop" ? "cnc_cmd_desktop" : "cnc_cmd_code"); }
  if ($("cncInstRes")) { $("cncInstRes").textContent = cncResultado; $("cncInstRes").hidden = !cncResultado; }
  cncPor(3, con ? "ok" : inst && s1 === "ligado" ? "vez" : "depois", t(con ? "cnc_p3_con" : e === "programa" ? "cnc_p3_prog" : "cnc_p3", { a: pmAgente || "Claude" }));
  if ($("cncPedidos")) $("cncPedidos").hidden = !con;
}

/* baixa o programa e copia o comando num toque só. Copia ANTES: o navegador só deixa copiar logo depois do toque */
async function cncInstalar(jeito) {
  cncJeito = jeito === "desktop" ? "desktop" : "code"; cncResultado = "";
  cncPintar();
  const cop = await pmCopiar(cncJeito === "desktop" ? pmTextoDesktop() : pmTextoCode(), cncJeito === "desktop" ? "Claude Desktop" : "Claude Code");
  const bai = await pmBaixarPrograma();
  cncResultado = t(bai ? (cop ? "cnc_r_ok" : "cnc_r_semcopia") : "cnc_r_sembaixar");
  try { toastMsg(cncResultado, bai && cop ? 5000 : 8000); } catch (e) {}
  cncPintar();
  return bai && cop;
}
function cncAbrir() {
  if (!$("dlgClaude")) return false;
  cncResultado = ""; cncJeito = "";
  cncPintar();
  abrirModal("dlgClaude");
  try { reg("AGENTES", "janela Conectar o Claude aberta", "passo 1: " + cncPasso1() + " · programa já visto: " + (cncJaViu() ? "sim" : "não")); } catch (e) {}
  cncVerPermissao().then(() => cncPintar());
  return true;
}
function cncIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnHdrIa", () => iamMenu());
  liga("iamGemini", () => { iamMenu(false); if (typeof vzAbrirChave === "function") vzAbrirChave(); });
  liga("iamClaude", () => { iamMenu(false); cncAbrir(); });
  liga("iamAgentes", () => { iamMenu(false); agAbrir(); });
  document.addEventListener("click", (ev) => {
    const cx = $("iaCx");
    if (cx && $("iaMenu") && !$("iaMenu").hidden && cx.contains && ev && ev.target && !cx.contains(ev.target)) iamMenu(false);
  });
  const m = $("iaMenu");
  if (m) m.onkeydown = (ev) => {
    if (!ev) return;
    if (ev.key === "Escape") { ev.preventDefault(); iamMenu(false, true); return; }
    const d = ev.key === "ArrowDown" ? 1 : ev.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    ev.preventDefault();
    const ids = ["iamGemini", "iamClaude", "iamAgentes"], i = ids.indexOf(document.activeElement && document.activeElement.id);
    $(ids[(i + d + ids.length) % ids.length]).focus();
  };
  liga("btnCncX", () => $("dlgClaude").close());
  liga("btnCncFechar", () => $("dlgClaude").close());
  liga("btnCncLigar", () => { pmLigar(true); return cncVerPermissao().then(() => { cncPintar(); if (cncPasso1() === "bloqueado") { try { toastMsg(t("cnc_ainda_bloq"), 6000); } catch (e) {} } }); });
  liga("btnCncDesligar", () => pmLigar(false));
  liga("btnCncDeNovo", () => cncVerPermissao().then((s) => { cncDeNovo(); cncPintar(); try { toastMsg(t(s === "denied" ? "cnc_ainda_bloq" : "cnc_tentando"), 5000); } catch (e) {} }));
  liga("btnCncInstalar", () => cncInstalar("code"));
  liga("btnCncDesktop", () => cncInstalar("desktop"));
  liga("btnCncPerm", () => { $("dlgClaude").close(); agAbrir(); });
  liga("btnPmGuiar", () => { $("dlgAgentes").close(); cncAbrir(); });
  liga("btnCncPedHoje", () => relCopiar(t("cnc_ped_hoje_txt"), "btnCncPedHoje"));
  liga("btnCncPedFraco", () => relCopiar(t("cnc_ped_fraco_txt"), "btnCncPedFraco"));
  liga("btnCncPedReg", () => relCopiar(t("rg_pedido"), "btnCncPedReg"));
  cncPintar();
  if (pmLigado()) cncVerPermissao().then(() => cncPintar());
}
