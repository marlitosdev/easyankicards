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
  if (sim) { iamCaber(m); const p = $("iamPedir"); if (p && p.focus) p.focus(); } else if (foco && b.focus) b.focus();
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
  if (pmEstadoAgora() === "conectado") return pmConversas.length > 1 ? t("pm_n_conversas", { n: pmConversas.length }) : t("iam_c_con", { a: pmAgente || "Claude" });
  if (cncCelular()) return t("iam_c_cel");
  if (cncPasso1() === "bloqueado") return t("iam_c_bloq");
  return t(pmLigado() ? "iam_c_esp" : "iam_c_off");
}
function iamPintar() {
  const tem = iamTemChave(), con = pmEstadoAgora() === "conectado";
  const por = (id, cls, txt) => { const x = $(id); if (x) { if (cls !== null) x.className = cls; if (txt !== undefined) x.textContent = txt; } };
  /* (19.325.0) os pedidos: o que há para ver vem antes do que falta fazer */
  if (typeof pdConta === "function") {
    const c = pdConta();
    /* (19.330.0) o que "Pedir à IA" faz depende do jeito escolhido (jeito-ia.js) */
    por("iamPedAj", null, t({ colar: "pd_menu_cel", gemini: "jei_menu_gemini", claude: "pd_menu_aj" }[jeiAtual()] || "jei_menu"));
    por("iamPedEst", "iam-est" + (c.prontos ? " iam-ok" : ""), c.prontos ? estN("pd_n_prontos", c.prontos) : c.fazendo ? t("pd_fazendo") : c.fila ? estN("pd_n_fila", c.fila) : "");
  }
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
/* pre: "jei", para os passos do Gemini (jeito-ia.js) */
function cncPor(n, estado, txt, pre) {
  const q = pre || "cnc", li = $(q + "P" + n), num = $(q + "N" + n), p = $(q + "T" + n);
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
  if (typeof askChegou === "function") askChegou();      /* (19.327.0) a ajuda do /easyankicards diz se ele está pronto */
  if (!$("dlgClaude")) return;
  const cel = cncCelular(), s1 = cncPasso1(), inst = cncJaViu();
  if ($("cncCelular")) $("cncCelular").hidden = !cel;
  if ($("cncPassos")) $("cncPassos").hidden = cel;
  cncPor(1, s1 === "ligado" ? "ok" : s1 === "bloqueado" ? "alerta" : "vez", t("cnc_p1_" + s1));
  if ($("cncTit1")) $("cncTit1").textContent = t(s1 === "bloqueado" ? "cnc_p1_tit_bloq" : "cnc_p1_tit");
  cncVer("btnCncLigar", s1 === "desligado"); cncVer("btnCncDeNovo", s1 === "bloqueado"); cncVer("btnCncDesligar", s1 !== "desligado");
  /* (19.322.0) o programa em uso é mais velho que o deste app: o passo 2 volta a pedir atenção */
  const velho = con ? pmVelho() : "", vez2 = !inst && s1 === "ligado";
  if (!velho && cncJeito === "atualizar") cncJeito = "";
  cncPor(2, velho ? "alerta" : inst ? "ok" : vez2 ? "vez" : "depois", velho ? t("cnc_p2_velho", { v: velho, n: PM_PROG }) : t(inst ? "cnc_p2_ok" : "cnc_p2"));
  if ($("cncTit2")) $("cncTit2").textContent = t(velho ? "cnc_p2_tit_velho" : "cnc_p2_tit");
  cncVer("btnCncInstalar", true, vez2 || !!velho);
  if ($("btnCncInstalar")) $("btnCncInstalar").textContent = t(velho ? "cnc_atualizar" : inst ? "cnc_inst_denovo" : "cnc_inst");
  cncVer("btnCncDesktop", !velho);
  /* (19.326.0) o /easyankicards é do Claude Code: só se oferece a quem o usa e ainda não tem */
  const code = con && pmConversas.some((c) => /claude[\s-]*code/i.test(c.nome)), skill = code && !velho ? pmSkill : null;
  if (skill === "nossa" && cncJeito === "skill") cncJeito = "";
  cncVer("btnCncSkill", skill === "");
  if ($("cncCmdCx")) $("cncCmdCx").hidden = !cncJeito;
  if (cncJeito) { $("cncCmd").textContent = cncTexto(cncJeito); $("cncCmdAj").textContent = t("cnc_cmd_" + cncJeito); }
  if ($("cncInstRes")) { $("cncInstRes").textContent = cncResultado; $("cncInstRes").hidden = !cncResultado; }
  cncPsPintar(!!velho, inst);
  const varias = pmConversas.length > 1;
  cncPor(3, con ? "ok" : inst && s1 === "ligado" ? "vez" : "depois", con ? (skill === "nossa" ? t("cnc_p3_skill") + " " : "") + t(varias ? "cnc_p3_con_n" : "cnc_p3_con") : t(e === "programa" ? "cnc_p3_prog" : "cnc_p3"));
  if ($("cncTit3")) $("cncTit3").textContent = con ? (varias ? t("cnc_p3_tit_n", { n: pmConversas.length }) : t("cnc_p3_tit_1")) : t("cnc_p3_tit");
  cncListar(con);
  if ($("cncPedidos")) $("cncPedidos").hidden = !con;
}
/* (19.323.0) a ajuda do PowerShell: à vista enquanto há comando para colar; o fim muda conforme o que o comando faz */
function cncPsPintar(velho, inst) {
  const d = $("cncPs");
  if (!d) return;
  d.hidden = inst && !velho && !cncJeito;
  const j = cncJeito || (velho ? "atualizar" : "code");
  [1, 2, 3].forEach((n) => $("cncPsI" + n).setAttribute("aria-label", t("cps_img" + n)));
  $("cncPsFim").textContent = t("cps_fim_" + j);
  $("cncPsFimT").textContent = t("cps_3t_" + j);
}
/* quem está conectado agora, uma linha por conversa, com o que ela já leu e propôs */
function cncListar(con) {
  const ul = $("cncLista");
  if (!ul) return;
  ul.innerHTML = ""; ul.hidden = !con;
  if (!con) return;
  const nomes = pmRotulos();
  pmConversas.forEach((c, i) => {
    const li = document.createElement("li"), luz = document.createElement("span"), nome = document.createElement("span"), uso = document.createElement("span");
    li.className = "cnc-conv"; luz.className = "hdr-ia-luz acesa"; luz.setAttribute("aria-hidden", "true");
    nome.className = "cnc-conv-nome"; nome.textContent = nomes[i];
    uso.className = "cnc-conv-uso"; uso.textContent = t("cnc_conv_uso", { l: c.leituras, p: c.propostas });
    li.append(luz, nome, uso); ul.append(li);
  });
}
function cncTexto(jeito) { return jeito === "skill" ? pmTextoSkill() : jeito === "atualizar" ? pmTextoAtualizar() : jeito === "desktop" ? pmTextoDesktop() : pmTextoCode(); }

/* um toque copia o comando, que baixa o programa e o instala (ou só troca o arquivo, em "atualizar") */
async function cncInstalar(jeito) {
  cncJeito = ["desktop", "atualizar", "skill"].indexOf(jeito) >= 0 ? jeito : "code"; cncResultado = "";
  cncPintar();
  const cop = await pmCopiar(cncTexto(cncJeito), cncJeito === "desktop" ? "Claude Desktop" : cncJeito === "atualizar" ? "atualizar o programa" : cncJeito === "skill" ? "criar o /easyankicards" : "Claude Code");
  cncResultado = t(cop ? "cnc_r_ok" : "cnc_r_semcopia");
  try { toastMsg(cncResultado, cop ? 5000 : 8000); } catch (e) {}
  cncPintar();
  return cop;
}
function cncAbrir() {
  if (!$("dlgClaude")) return false;
  cncResultado = ""; cncJeito = "";
  cncPintar();
  /* quem ainda não instalou encontra os passos abertos; quem já instalou abre se precisar */
  if ($("cncPs")) $("cncPs").open = !cncJaViu();
  abrirModal("dlgClaude");
  try { reg("AGENTES", "janela Conectar o Claude aberta", "passo 1: " + cncPasso1() + " · programa já visto: " + (cncJaViu() ? "sim" : "não")); } catch (e) {}
  cncVerPermissao().then(() => cncPintar());
  return true;
}
function cncIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnHdrIa", () => iamMenu());
  liga("iamPedir", () => { iamMenu(false); return pdAbrir(); });
  /* (19.330.0) sem chave, o caminho guiado; com chave, a tela dela */
  liga("iamGemini", () => { iamMenu(false); return iamTemChave() ? vzAbrirChave() : jeiAbrir("gemini"); });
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
    const ids = ["iamPedir", "iamGemini", "iamClaude", "iamAgentes"], i = ids.indexOf(document.activeElement && document.activeElement.id);
    $(ids[(i + d + ids.length) % ids.length]).focus();
  };
  liga("btnCncX", () => $("dlgClaude").close());
  liga("btnCncFechar", () => $("dlgClaude").close());
  liga("btnCncLigar", () => { pmLigar(true); return cncVerPermissao().then(() => { cncPintar(); if (cncPasso1() === "bloqueado") { try { toastMsg(t("cnc_ainda_bloq"), 6000); } catch (e) {} } }); });
  liga("btnCncDesligar", () => pmLigar(false));
  liga("btnCncDeNovo", () => cncVerPermissao().then((s) => { cncDeNovo(); cncPintar(); try { toastMsg(t(s === "denied" ? "cnc_ainda_bloq" : "cnc_tentando"), 5000); } catch (e) {} }));
  liga("btnCncInstalar", () => cncInstalar(pmEstadoAgora() === "conectado" && pmVelho() ? "atualizar" : "code"));
  liga("btnCncDesktop", () => cncInstalar("desktop"));
  liga("btnCncSkill", () => cncInstalar("skill"));
  if ($("cncPs")) $("cncPs").ontoggle = () => { if ($("cncPs").open && $("dlgClaude").open) { try { reg("AGENTES", "ajuda do PowerShell aberta", ""); } catch (e) {} } };
  liga("btnCncPerm", () => { $("dlgClaude").close(); agAbrir(); });
  liga("btnPmGuiar", () => { $("dlgAgentes").close(); cncAbrir(); });
  liga("btnCncPedHoje", () => relCopiar(t("cnc_ped_hoje_txt"), "btnCncPedHoje"));
  liga("btnCncPedFraco", () => relCopiar(t("cnc_ped_fraco_txt"), "btnCncPedFraco"));
  liga("btnCncPedReg", () => relCopiar(t("rg_pedido"), "btnCncPedReg"));
  cncPintar();
  if (pmLigado()) cncVerPermissao().then(() => cncPintar());
}
