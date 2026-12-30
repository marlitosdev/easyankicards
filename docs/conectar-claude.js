/* =====================================================================
 * O BOTÃO IA E A JANELA "PREPARAR O CLAUDE" (19.321.0; por cliques desde a 19.331.0)
 *
 * POR QUE EXISTE. O botão do alto dizia "Gemini" e só abria a chave. O Claude, que lê o app e deixa propostas, ligava-se em
 * Para conferir › Mais › Agentes: ninguém achava. E quando o navegador negava o acesso ao próprio computador, o app dizia
 * para sempre "Procurando o programa…", sem contar o motivo.
 *
 * O QUE A PESSOA VÊ
 *   - o botão "Agentes", com duas luzes (Gemini: há chave; Claude: conectado agora), que abre a janela dos dois e das permissões
 *   - a janela, em três passos que ficam verdes sozinhos: 1 baixar a extensão · 2 instalar no Claude · 3 pedir
 *   - o que impede a conexão (desligada, bloqueada, programa velho) num aviso só, acima dos passos, com o botão que resolve
 *   - o caminho por comando (PowerShell, /easyankicards) inteiro em "Avançado", fechado
 *
 * (19.331.0) POR QUE A EXTENSÃO. Quem estuda para concurso não sabe o que é PowerShell nem Node. A extensão
 * (docs/mcp/easyankicards.mcpb, montada por scripts/extensao.js) se instala arrastando o arquivo, serve a conta gratuita e não
 * pede mais nada. O clique duplo no arquivo não serve de instrução: o Claude do Windows não registra a extensão .mcpb.
 *
 * (19.332.0) CHEGAR À PÁGINA EXTENSÕES. Era onde se travava: nas Configurações do Claude, "Aplicativo para desktop" fica no fim
 * de uma lista que rola, fora da vista. Agora um botão abre a página direto (CNC_EXT) e, se ela não abrir, quatro quadros
 * mostram o caminho pela busca, com telas de verdade (docs/img). "Ver como instalar" traz os quadros a qualquer hora.
 *
 * (19.334.0) NÃO INSTALAR DUAS VEZES. A extensão e o comando do PowerShell põem as mesmas ferramentas no Claude: com os dois,
 * cada uma aparece em dobro. O app anota por qual jeito já foi atendido ("eac_mcp_jeitos") e avisa ANTES de oferecer o outro.
 * Ele só sabe do que já se conectou a este navegador: "ainda não apareceu" não é "não está instalado", e por isso a janela
 * também ensina a olhar no próprio Claude. Só avisa; não tira nada.
 *
 * (19.345.0) CONFERIR, INSTALAR, ATUALIZAR, REMOVER. "Um só basta" não dizia como tirar o outro. A pessoa escolhe a tarefa e vê o
 * que fazer em cada jeito: a extensão é por cliques; o do Claude Code, por um pedido pronto (CNC_FAZ), que só serve no Claude Code
 * deste computador, porque o chat comum não roda comandos. O app continua sem tirar nada. "Já removi um" apaga o que ele lembrava
 * dos dois jeitos: o aviso sai na hora, e volta se os dois ainda estiverem conectados.
 *
 * (19.350.0) VÁRIAS CONEXÕES NÃO SÃO PENDÊNCIA. "2 conversas conectadas", com uma conversa só na tela do Claude, parecia algo por
 * resolver. Na tela a palavra é "conexão". No Windows, o programa Claude abre duas sozinho, com 1 s entre elas (visto no registro de
 * 29/12/2026, logo ao abrir), e abri-lo de novo traz as duas: por isso a janela não promete que dá para ficar com uma.
 *
 * ABRIR O CLAUDE. O endereço claude:// abre o programa com o texto escrito, e a pessoa só envia. "eac_mcp_onde" diz se é no
 * chat ou no Claude Code. Não há como saber se abriu: copiar e colar fica sempre à mão.
 *
 * A conexão em si continua na ponte-mcp.js (pmLigar, pmEstado…); aqui é só a tela. A chave de Agentes é a mesma.
 *
 * A PERMISSÃO. O Chrome pergunta antes de um site falar com o computador: "loopback-network" (o próprio computador) e, com o
 * nome antigo, "local-network-access". Navegador que não conhece os nomes não tem a trava: segue sem aviso.
 * ===================================================================== */
const CNC_VISTO = "eac_mcp_visto";       /* este navegador já falou com o programa: a instalação está feita */
const CNC_BAIXOU = "eac_mcp_baixou";     /* a versão da extensão que a pessoa baixou */
const CNC_ONDE = "eac_mcp_onde";         /* onde os pedidos abrem: "chat" ou "code". As três valem só para este aparelho */
const CNC_JEITOS = "eac_mcp_jeitos";     /* por onde o conector já apareceu: { ext: { v, d }, cmd: { v, d } } (versão e último dia) */
const CNC_VER_CMD = "claude mcp list";   /* o que o Claude Code tem instalado */
const CNC_TIRAR_CMD = "claude mcp remove --scope user easyankicards";      /* o mesmo --scope de pmTextoCode: é lá que ele foi posto */
/* cada tarefa: o botão, a nota, o que fazer na extensão e no Claude Code, o pedido pronto e o comando que vai nele */
const CNC_FAZ = {
  ver: { bt: "btnCncFazVer", nota: "cnc_ja_so", ext: "cnc_ja_ext_t", cmd: "cnc_ja_cmd_t", ped: "cnc_ped_ver", txt: () => CNC_VER_CMD },
  por: { bt: "btnCncFazPor", nota: "cnc_por_nota", ext: "cnc_por_ext", cmd: "cnc_por_cmd", ped: "cnc_ped_por", txt: () => pmTextoCode() },
  atu: { bt: "btnCncFazAtu", nota: "cnc_atu_nota", ext: "cnc_atu_ext", cmd: "cnc_atu_cmd", ped: "cnc_ped_atu", txt: () => pmTextoAtualizar() },
  tirar: { bt: "btnCncFazTirar", nota: "cnc_tirar_nota", ext: "cnc_tirar_ext", cmd: "cnc_tirar_cmd", ped: "cnc_ped_tirar", txt: () => CNC_TIRAR_CMD },
};
let cncFaz = "ver";
const CNC_DOIS_DIAS = 7;                 /* os dois jeitos vistos nestes dias: estão instalados juntos. Tirou um? O aviso some sozinho */
const CNC_PRESSA = 10 * 60000;           /* quem está instalando, ou acabou de abrir o Claude, não espera 30 s */
const CNC_PERMISSOES = ["loopback-network", "local-network-access"];
let cncPerm = "", cncPermObj = null, cncJeito = "", cncResultado = "", cncTrocando = false;      /* baixou a extensão agora: ensina a instalar até ela aparecer */
let cncAntes = [];                       /* quem já estava conectado quando ela foi baixada */
let cncOlhar = false;                    /* pediu para ver os quadros fora da vez deles */
/* a página Extensões, direto. Lido no programa Claude 20.3155 em 25/12/2026; a ajuda oficial não cita este endereço, e por isso
 * os quadros mostram o caminho inteiro */
const CNC_EXT = "claude://claude.ai/settings/desktop/extensions";

/* ---------------- Pedir à IA e Agentes, no alto da tela (19.343.0) ----------------
 * O botão "Agentes" (btnHdrIa) leva as duas luzes e abre a janela que reúne o Gemini, o Claude e as permissões (agentes.js). */
function iamTemChave() { return typeof vzChaveApi === "function" && !!vzChaveApi(); }
function iamClaudeTxt() {
  if (pmEstadoAgora() === "conectado") return pmConversas.length > 1 ? t("pm_n_conversas", { n: pmConversas.length }) : t("iam_c_con", { a: pmAgente || "Claude" });
  if (cncCelular()) return t("iam_c_cel");
  if (cncPasso1() === "bloqueado") return t("iam_c_bloq");
  if (!cncJaViu()) return t(cncLer(CNC_BAIXOU) ? "iam_c_falta" : "iam_c_prep");
  return t(pmLigado() ? "iam_c_esp" : "iam_c_off");
}
function iamPintar() {
  const tem = iamTemChave(), con = pmEstadoAgora() === "conectado";
  const por = (id, cls, txt) => { const x = $(id); if (x) { if (cls !== null) x.className = cls; if (txt !== undefined) x.textContent = txt; } };
  /* (19.325.0) os pedidos: o que há para ver vem antes do que falta fazer */
  if (typeof pdConta === "function") {
    const c = pdConta();
    const est = c.prontos ? estN("pd_n_prontos", c.prontos) : c.fazendo ? t("pd_fazendo") : c.fila ? estN("pd_n_fila", c.fila) : "", b = $("btnHdrPedir");
    por("hdrPedEst", "hdr-n" + (c.prontos ? "" : " hdr-n-indo"), String(c.prontos || c.fila || (c.fazendo ? "…" : "")));
    if ($("hdrPedEst")) $("hdrPedEst").hidden = !est;
    /* (19.330.0) o que "Pedir à IA" faz depende do jeito escolhido (jeito-ia.js) */
    if (b) { b.title = [est, t({ colar: "pd_menu_cel", gemini: "jei_menu_gemini", claude: "pd_menu_aj" }[jeiAtual()] || "jei_menu")].filter(Boolean).join(" · "); b.setAttribute("aria-label", t("pd_menu") + " — " + b.title); }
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
      p.onchange = () => { cncPermNova(p.state); if (p.state !== "denied") pmPressa(CNC_PRESSA); cncPintar(); };
      return cncPerm;
    } catch (e) { /* o navegador não conhece este nome: tenta o outro */ }
  }
  cncPerm = "";
  return cncPerm;
}
function cncPermNova(s) {
  if (s === "denied" && cncPerm !== "denied" && pmLigado()) { try { reg("AGENTES", "MCP: o navegador bloqueou o acesso ao computador; a conexão não abriu", "permissão: " + s); rclBloqueio(); } catch (e) {} }
  cncPerm = s;
}
/* ---------------- onde o Claude abre ---------------- */
function cncLer(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
function cncJaViu() { return cncLer(CNC_VISTO) === "1"; }
/* "chat" ou "code". Sem nada anotado: quem já tinha conectado antes desta versão veio pelo PowerShell, que é o Claude Code */
function cncOnde() { const v = cncLer(CNC_ONDE); return v === "chat" || v === "code" ? v : cncJaViu() ? "code" : "chat"; }
/* quem está conectado diz onde abrir: havendo a extensão, ou o próprio chat, é no chat */
function cncAprenderOnde() {
  const v = pmConversas.some((c) => c.jeito || c.nome === "Claude") ? "chat" : pmConversas.some((c) => /claude[\s-]*code/i.test(c.nome)) ? "code" : "";
  if (!v || v === cncLer(CNC_ONDE)) return;
  try { localStorage.setItem(CNC_ONDE, v); } catch (e) {}
  try { reg("AGENTES", "os pedidos passam a abrir no " + (v === "code" ? "Claude Code" : "chat do Claude"), ""); } catch (e) {}
}
/* ---------------- por qual jeito está instalado ---------------- */
function cncJeitos() {
  try { const j = JSON.parse(cncLer(CNC_JEITOS) || "{}"); return j && typeof j === "object" ? j : {}; } catch (e) { return {}; }
}
/* "ext", "cmd", ou "" quando não há como saber: o programa antigo que atende não repassa o jeito das outras conversas. Uma
 * conversa de antes da extensão existir só pode ser por comando */
function cncJeitoDe(c) {
  if (c.jeito) return "ext";
  if (!/^\d+(\.\d+)+$/.test(c.versao)) return "";
  return pmMaisVelha(c.versao, PM_JEITO) || (pmVersaoProg && !pmMaisVelha(pmVersaoProg, PM_JEITO)) ? "cmd" : "";
}
function cncAprenderJeitos() {
  const j = cncJeitos(), d = pmHoje(), novos = [];
  let mudou = false;
  pmConversas.forEach((c) => {
    const k = cncJeitoDe(c);
    if (!k || (j[k] && j[k].d === d && !pmMaisVelha(j[k].v, c.versao))) return;
    if (!j[k]) novos.push(k);
    j[k] = { v: c.versao, d }; mudou = true;
  });
  if (!mudou) return;
  try { localStorage.setItem(CNC_JEITOS, JSON.stringify(j)); } catch (e) {}
  novos.forEach((k) => { try { reg("AGENTES", "conector instalado " + (k === "ext" ? "pela extensão" : "por comando"), j[k].v + (j.ext && j.cmd ? " · os dois jeitos neste computador" : "")); } catch (e) {} });
}
function cncDois(j) {
  const perto = (x) => !!x && (Date.parse(pmHoje()) - Date.parse(x.d)) / 86400000 <= CNC_DOIS_DIAS;
  return perto(j.ext) && perto(j.cmd);
}
/* o que o app viu de cada jeito, com a versão, e o que fazer na tarefa escolhida */
function cncJaPintar(j) {
  const emDia = (v) => pmMaisVelha(v, PM_PROG) ? t("cnc_ja_atras", { n: PM_PROG }) : v === PM_PROG ? t("cnc_ja_dia") : "";
  const diz = (x) => x ? t("cnc_ja_visto", { d: String(x.d).split("-").reverse().slice(0, 2).join("/"), v: x.v }) + emDia(x.v) : t("cnc_ja_nao");
  $("cncJaExt").textContent = diz(j.ext); $("cncJaCmd").textContent = diz(j.cmd);
  $("cncJaVer").textContent = t("cnc_ja_versoes", { n: PM_PROG, a: rclAppV() });
  const f = CNC_FAZ[cncFaz], so = cncFaz !== "por" ? "" : j.ext && !j.cmd ? "cnc_pw_ja" : j.cmd && !j.ext ? "cnc_p1_inst_cmd" : "";
  Object.keys(CNC_FAZ).forEach((k) => $(CNC_FAZ[k].bt).setAttribute("aria-pressed", k === cncFaz ? "true" : "false"));
  $("cncJaNota").textContent = t(so || f.nota);      /* já tem um: em vez de "escolha um", diz qual */
  $("cncJaExtT").textContent = t(f.ext); $("cncJaCmdT").textContent = t(f.cmd);
  $("cncJaFrase").textContent = cncPedido(); $("cncJaCod").textContent = f.txt();
  $("btnCncJaExt").href = CNC_EXT; $("btnCncJaExt").hidden = cncFaz === "por";      /* instalar começa no passo 1 */
  $("btnCncJaCode").href = cncLink(cncPedido(), "code");
  $("cncPwJa").hidden = !j.ext || !!j.cmd;
}
function cncPedido() { const f = CNC_FAZ[cncFaz]; return t(f.ped, { c: f.txt() }); }
function cncFazer(k) { cncFaz = CNC_FAZ[k] ? k : "ver"; cncPintar(); return true; }
/* do aviso de "instalado duas vezes" para como remover um */
function cncComoTirar() {
  $("cncJa").open = true; cncFazer("tirar");
  try { $("cncJa").scrollIntoView({ block: "start" }); } catch (e) {}
  return true;
}
/* a pessoa removeu um. O app não sabe qual: esquece o que lembrava e fica com quem está conectado agora */
function cncJaRemovi() {
  try { localStorage.removeItem(CNC_JEITOS); } catch (e) {}
  cncPintar();
  const ainda = cncDois(cncJeitos());
  try { reg("AGENTES", "a pessoa disse que removeu um dos conectores", ainda ? "os dois ainda estão conectados" : ""); } catch (e) {}
  try { toastMsg(t(ainda ? "cnc_dois_ainda" : "cnc_dois_ok"), ainda ? 9000 : 5000); } catch (e) {}
  return !ainda;
}
/* o endereço que abre o Claude com o texto já escrito. Nada é enviado sozinho: quem envia é a pessoa
 * (https://support.claude.com/en/articles/14729294-open-claude-desktop-with-a-link) */
function cncLink(txt, onde) { return "claude://" + ((onde || cncOnde()) === "code" ? "code/new" : "claude.ai/new") + (txt ? "?q=" + encodeURIComponent(txt) : ""); }
/* a pessoa tocou num botão que abre o Claude: o app o procura mais vezes, e diz o que fazer lá */
function cncAbriu(comPedido, nasExt, onde) {
  pmPressa(CNC_PRESSA);
  try { reg("AGENTES", "Claude aberto pelo app", nasExt ? "na página Extensões" : (comPedido ? "com o pedido escrito" : "sem pedido") + " · " + (onde || cncOnde())); } catch (e) {}
  try { toastMsg(t(nasExt ? "cnc_abrindo_ext" : comPedido ? "cnc_abrindo_ped" : "cnc_abrindo"), 8000); } catch (e) {}
}
/* o botão que abre o Claude com o pedido (pedidos.js, assuntos-comandos.js) */
function cncAbreEl(txt, cls, id) {
  const a = estEl("a", cls + " cja-pag", t("cnc_abrir_ped"));
  a.id = id; a.href = cncLink(txt); a.onclick = () => { cncAbriu(true); return true; };
  return a;
}

/* ---------------- os passos ---------------- */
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
function cncVer(id, sim, azul, txt) {
  const b = $(id);
  if (!b) return;
  b.hidden = !sim;
  if (azul !== undefined) b.className = (azul ? "btn btn-azul" : "btn-min") + " cja-pag";
  if (txt) b.textContent = txt;
}
function cncPintar() {
  /* o programa respondeu: este computador está preparado, hoje e nas próximas vezes */
  const e = pmEstadoAgora(), con = e === "conectado";
  if ((con || e === "programa") && !cncJaViu()) { try { localStorage.setItem(CNC_VISTO, "1"); } catch (x) {} }
  if (con) { cncAprenderOnde(); cncAprenderJeitos(); }
  iamPintar();
  if (typeof askChegou === "function") askChegou();      /* (19.327.0) a ajuda do /easyankicards diz se ele está pronto */
  if (!$("dlgClaude")) return;
  const cel = cncCelular(), inst = cncJaViu(), velho = con ? pmVelho() : "", skill = cncSkill(con, velho), jeitos = cncJeitos();
  /* a extensão se troca baixando a nova; o programa do PowerShell, com o comando */
  const velhaExt = !!velho && pmConversas.some((c) => c.versao === velho && c.jeito);
  if (cncTrocando && cncChegou()) cncTrocando = false;      /* acabou a instalação */
  const vez2 = cncTrocando || (!inst && !!cncLer(CNC_BAIXOU)), vez1 = !vez2 && (!inst || velhaExt);
  $("cncCelular").hidden = !cel; $("cncPassos").hidden = cel; $("cncAv").hidden = cel; $("cncJa").hidden = cel;
  const av = cel ? "" : cncAviso(con, inst || vez2, velhaExt ? "" : velho, !velhaExt && cncDois(jeitos)), livre = !av || av === "perg" || av === "dois";      /* um azul por vez: o do aviso vem primeiro */
  cncPintarAviso(av, velho);
  cncJaPintar(jeitos);
  /* um jeito só, e conhecido: o passo 1 diz qual é e que o outro não é preciso */
  const so = jeitos.ext && !jeitos.cmd ? "_ext" : jeitos.cmd && !jeitos.ext ? "_cmd" : "";

  cncPor(1, vez1 ? (velhaExt ? "alerta" : "vez") : "ok", velhaExt && vez1 ? t("cnc_p1_velho", { v: velho, n: PM_PROG }) : t(vez2 ? "cnc_p1_ok" : inst ? "cnc_p1_inst" + so : "cnc_p1"));
  cncVer("btnCncBaixar", true, vez1 && livre, t(cncLer(CNC_BAIXOU) && !vez1 ? "cnc_baixar_denovo" : "cnc_baixar"));
  $("cncSemClaude").hidden = inst;

  cncPor(2, vez2 ? "vez" : inst ? "ok" : "depois", t(vez2 ? "cnc_p2" : inst ? "cnc_p2_ok" : "cnc_p2_depois"));
  const quadros = vez2 || cncOlhar;
  $("cncQuadros").hidden = !quadros;
  cncVer("btnCncVer", !vez2, undefined, t(cncOlhar ? "cnc_ver_menos" : "cnc_ver"));
  $("btnCncVer").setAttribute("aria-expanded", quadros ? "true" : "false");
  cncVer("btnCncAbrir", quadros, vez2 && livre);
  [1, 2, 3, 4].forEach((n) => $("cncQ" + n).setAttribute("alt", t("cnc_img" + n)));

  const n = pmConversas.length, usou = pmConversas.some((c) => c.leituras || c.propostas), abre = inst && !vez2 && !con && e !== "programa" && cncPasso1() === "ligado";
  cncPor(3, con ? "ok" : inst && !vez2 ? "vez" : "depois", con ? (skill === "nossa" ? t("cnc_p3_skill") + " " : "") + t(usou ? "cnc_p3_usa" : "cnc_p3_con")
    : t(e === "programa" ? "cnc_p3_prog" : !inst || vez2 ? "cnc_p3" : pmLigado() ? "cnc_p3_abra" : "cnc_p3_off"));
  $("cncTit3").textContent = !con ? t("cnc_p3_tit") : n > 1 ? t("cnc_p3_tit_n", { n }) : t("cnc_p3_tit_1");
  cncListar(con);
  /* com o programa velho, ou os dois jeitos conectados AGORA, há o que mexer, e o aviso do alto diz o quê. O aviso de "instalado duas
   * vezes" sozinho não serve de sinal: ele dura até 7 dias depois de a pessoa remover um */
  const vias = pmConversas.map(cncJeitoDe);
  $("cncVarias").hidden = !con || n < 2 || !!velho || (vias.includes("ext") && vias.includes("cmd"));
  cncVer("btnCncPedir", con, !vez1 && !vez2 && livre);
  cncVer("btnCncAbrir3", abre);
  $("btnCncAbrir").href = CNC_EXT; $("btnCncAbrir3").href = cncLink("");
  cncVer("btnCncDesligar", pmLigado() && (inst || vez2));
  cncPwPintar(velho && !velhaExt, skill);
}
/* o que impede a conexão agora, num lugar só, acima dos passos: "off" · "bloq" · "perg" (o navegador vai perguntar) · "velho" · "dois" (instalado
 * pelos dois jeitos: só avisa, sem botão) · "" */
function cncAviso(con, preparou, velho, dois) {
  if (!pmLigado()) return preparou ? "off" : "";
  if (cncPasso1() === "bloqueado") return "bloq";
  if (velho) return "velho";
  return !con && pmEstadoAgora() !== "programa" && cncPerm === "prompt" ? "perg" : dois ? "dois" : "";
}
function cncPintarAviso(a, velho) {
  const cx = $("cncAviso"), b = $("btnCncAviso");
  $("cncDoisBts").hidden = a !== "dois";
  cx.hidden = !a; cx.className = "cja-av" + (a === "perg" || a === "dois" ? " cnc-av-info" : "");
  if (!a) return;
  $("cncAvTit").textContent = t("cnc_av_" + a + "_tit");
  $("cncAvTx").textContent = t("cnc_av_" + a, { v: velho, n: PM_PROG });
  b.hidden = a === "perg" || a === "dois";
  if (!b.hidden) b.textContent = t({ off: "cnc_ligar", bloq: "cnc_denovo", velho: "cnc_atualizar" }[a]);
  b.onclick = { off: cncLigar, bloq: cncLiberou, velho: () => cncInstalar("atualizar") }[a] || null;
}
function cncLigar() {
  pmLigar(true); pmPressa(CNC_PRESSA);
  return cncVerPermissao().then(() => { cncPintar(); if (cncPasso1() === "bloqueado") { try { toastMsg(t("cnc_ainda_bloq"), 6000); } catch (e) {} } });
}
function cncLiberou() { return cncVerPermissao().then((s) => { pmPressa(CNC_PRESSA); cncPintar(); try { toastMsg(t(s === "denied" ? "cnc_ainda_bloq" : "cnc_tentando"), 5000); } catch (e) {} }); }
/* o link baixa o arquivo; aqui o app anota, liga a conexão e já fica procurando o Claude */
function cncBaixar() {
  const era = cncLer(CNC_BAIXOU);
  try { localStorage.setItem(CNC_BAIXOU, PM_PROG); } catch (e) {}
  cncTrocando = true; cncOlhar = false; cncAntes = pmConversas.map((c) => c.id);
  try { reg("AGENTES", "extensão do Claude baixada", PM_PROG + (era ? " · já tinha baixado a " + era : "")); } catch (e) {}
  if (!pmLigado()) pmLigar(true);
  pmPressa(CNC_PRESSA);
  cncPintar();
  try { toastMsg(t("cnc_baixou"), 6000); } catch (e) {}
  return cncVerPermissao().then(() => { cncPintar(); return true; });
}
/* a extensão baixada agora já está rodando? Se quem atende é o programa antigo do PowerShell, aberto antes, ele não repassa o
 * jeito das outras conversas: aí vale quem entrou depois de baixar, já na versão nova */
function cncChegou() {
  const cego = pmMaisVelha(pmVersaoProg, PM_JEITO);
  return pmConversas.some((c) => !pmMaisVelha(c.versao, PM_PROG) && (c.jeito || (cego && cncAntes.indexOf(c.id) < 0)));
}
/* quem está conectado agora, uma linha por conexão, com o que ela já leu e propôs */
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
    uso.className = "cnc-conv-uso"; uso.textContent = c.leituras || c.propostas ? t("cnc_conv_uso", { l: c.leituras, p: c.propostas }) : t("cnc_conv_nada");
    li.append(luz, nome, uso); ul.append(li);
  });
}

/* ---------------- "Avançado": instalar por comando (Claude Code) ---------------- */
/* (19.326.0) o /easyankicards é do Claude Code: só se oferece a quem o usa e ainda não tem. null: não se aplica */
function cncSkill(con, velho) { return con && !velho && pmConversas.some((c) => /claude[\s-]*code/i.test(c.nome)) ? pmSkill : null; }
function cncTexto(jeito) { return jeito === "skill" ? pmTextoSkill() : jeito === "atualizar" ? pmTextoAtualizar() : jeito === "desktop" ? pmTextoDesktop() : pmTextoCode(); }
/* a ajuda do PowerShell (19.323.0) muda o fim conforme o que o comando faz */
function cncPwPintar(velho, skill) {
  if (!velho && cncJeito === "atualizar") cncJeito = "";
  if (skill === "nossa" && cncJeito === "skill") cncJeito = "";
  cncVer("btnCncSkill", skill === "");
  $("cncCmdCx").hidden = !cncJeito;
  if (cncJeito) { $("cncCmd").textContent = cncTexto(cncJeito); $("cncCmdAj").textContent = t("cnc_cmd_" + cncJeito); }
  $("cncInstRes").textContent = cncResultado; $("cncInstRes").hidden = !cncResultado || !cncJeito;
  const j = cncJeito || (velho ? "atualizar" : "code");
  [1, 2, 3].forEach((n) => $("cncPsI" + n).setAttribute("aria-label", t("cps_img" + n)));
  $("cncPsFim").textContent = t("cps_fim_" + j);
  $("cncPsFimT").textContent = t("cps_3t_" + j);
}
/* um toque copia o comando, que baixa o programa e o instala (ou só troca o arquivo, em "atualizar") */
async function cncInstalar(jeito) {
  cncJeito = ["desktop", "atualizar", "skill"].indexOf(jeito) >= 0 ? jeito : "code"; cncResultado = "";
  cncTrocando = false;      /* escolheu o outro caminho: o passo 2 não fica esperando a extensão */
  $("cncAv").open = true; $("cncPs").open = true;
  cncPintar();
  const cop = await pmCopiar(cncTexto(cncJeito), cncJeito === "desktop" ? "Claude Desktop" : cncJeito === "atualizar" ? "atualizar o programa" : cncJeito === "skill" ? "criar o /easyankicards" : "Claude Code");
  cncResultado = t(cop ? "cnc_r_ok" : "cnc_r_semcopia");
  try { toastMsg(cncResultado, cop ? 5000 : 8000); } catch (e) {}
  cncPintar();
  try { $("cncCmdCx").scrollIntoView({ block: "center" }); } catch (e) {}
  return cop;
}

/* parte: "avancado" já abre o caminho por comando */
function cncAbrir(parte) {
  if (!$("dlgClaude")) return false;
  cncResultado = ""; cncJeito = ""; cncOlhar = false; cncFaz = "ver";
  $("cncAv").open = parte === "avancado"; $("cncPs").open = false; $("cncJa").open = false;
  cncPintar();
  abrirModal("dlgClaude");
  if (parte === "avancado") { try { $("cncAv").scrollIntoView({ block: "start" }); } catch (e) {} }
  if (pmEstadoAgora() !== "conectado") pmPressa(CNC_PRESSA);
  try { reg("AGENTES", "janela Preparar o Claude aberta", "conexão: " + cncPasso1() + " · já conectou: " + (cncJaViu() ? "sim" : "não") + " · extensão baixada: " + (cncLer(CNC_BAIXOU) || "não")); } catch (e) {}
  cncVerPermissao().then(() => cncPintar());
  return true;
}
function cncFechar() { if ($("dlgClaude").open) $("dlgClaude").close(); }
function cncIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  const daqui = () => { if ($("dlgAgentes").open) $("dlgAgentes").close(); };
  liga("btnHdrPedir", () => pdAbrir());
  liga("btnHdrIa", () => agAbrir());
  /* (19.330.0) sem chave, o caminho guiado; com chave, a tela dela */
  liga("iamGemini", () => { daqui(); return iamTemChave() ? vzAbrirChave() : jeiAbrir("gemini"); });
  liga("iamClaude", () => { daqui(); return cncAbrir(); });
  liga("btnCncX", cncFechar);
  liga("btnCncBaixar", cncBaixar);
  liga("btnCncAbrir", () => { cncAbriu(false, true); return true; });
  liga("btnCncVer", () => {
    cncOlhar = !cncOlhar; cncPintar();
    if (cncOlhar) { try { reg("AGENTES", "como instalar a extensão: imagens abertas", ""); } catch (e) {} }
  });
  liga("btnCncAbrir3", () => { cncAbriu(false); return true; });
  /* veio preparar o Claude: é por ele que o pedido vai */
  liga("btnCncPedir", () => { cncFechar(); jeiGravar("claude"); jeiFechar(); return pdAbrir(); });
  liga("btnCncVoltar", () => { cncFechar(); return $("dlgJeitoIA").open ? true : jeiAbrir(); });
  liga("btnCncDesligar", () => pmLigar(false));
  liga("btnCncInstalar", () => cncInstalar("code"));
  liga("btnCncDesktop", () => cncInstalar("desktop"));
  Object.keys(CNC_FAZ).forEach((k) => liga(CNC_FAZ[k].bt, () => cncFazer(k)));
  liga("btnCncJaCop", () => pmCopiar(CNC_FAZ[cncFaz].txt(), "conector, " + cncFaz));
  liga("btnCncJaPed", () => relCopiar(cncPedido(), "btnCncJaPed", "pd_copiou"));
  liga("btnCncJaCode", () => { cncAbriu(true, false, "code"); return true; });
  liga("btnCncJaExt", () => { cncAbriu(false, true); return true; });
  liga("btnCncDoisVer", cncComoTirar);
  liga("btnCncDoisJa", cncJaRemovi);
  liga("btnCncSkill", () => cncInstalar("skill"));
  /* quem precisou de ajuda, e em quê: é o que diz onde a instalação ainda é difícil */
  [["cncPs", "ajuda do PowerShell aberta"], ["cncVariasPq", "por que há mais de uma conexão: aberto"], ["cncAjuda", "instalar a extensão: abriu \"Não deu certo?\""], ["cncAv", "Avançado aberto"], ["cncJa", "conferir, instalar, atualizar ou remover o conector: aberto"]].forEach(([id, diz]) => {
    if ($(id)) $(id).ontoggle = () => { if ($(id).open && $("dlgClaude").open) { try { reg("AGENTES", diz, ""); } catch (e) {} } };
  });
  liga("btnCncPerm", () => { cncFechar(); agAbrir(); });
  liga("btnPmGuiar", () => { $("dlgAgentes").close(); cncAbrir(); });
  liga("btnCncPedReg", () => relCopiar(t("rg_pedido"), "btnCncPedReg", "pd_copiou"));
  cncPintar();
  if (pmLigado()) cncVerPermissao().then(() => cncPintar());
}
