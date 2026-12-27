/* =====================================================================
 * COMO USAR O /easyankicards — a orientação dentro do app (19.327.0)
 *
 * POR QUE EXISTE. O comando existe no Claude, mas é aqui que a pessoa procura saber como ele funciona. A janela diz se ele já
 * está pronto neste computador, mostra os três passos com o menu DELA (o mesmo texto que o Claude vai mostrar) e dá
 * exemplos prontos para copiar.
 *
 * ONDE ABRE. Agentes › Claude › Avançado e, para quem usa o Claude Code, "Pedir à IA" (rodapé).
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. O ESTADO É O DE VERDADE: sai da conexão (pmConversas, pmSkill, pmVelho). "Pronto" só quando o programa disse que há.
 *  2. O MENU MOSTRADO É O REAL (mnuTexto), nunca um exemplo escrito aqui: assim a ajuda não envelhece.
 *  3. A ajuda só explica e copia. Instalar continua na janela Preparar o Claude (em "Avançado").
 * ===================================================================== */
const ASK_CMD = "/easyankicards";
let askIndo = false;

/* "cel" · "fora" (nada conectado) · "desktop" (só o Claude Desktop) · "velho" · "falta" · "outra" · "pronto" */
function askEstado() {
  if (cncCelular()) return "cel";
  if (pmEstadoAgora() !== "conectado") return "fora";
  if (!pmConversas.some((c) => /claude[\s-]*code/i.test(c.nome))) return "desktop";
  if (pmVelho() || pmSkill === null) return "velho";
  return pmSkill === "nossa" ? "pronto" : pmSkill === "outra" ? "outra" : "falta";
}
/* os jeitos de pedir; o exemplo usa um tópico da agenda da pessoa quando há um sem cartão */
function askJeitos() {
  let tp = "";
  try { const a = pdDaAgenda(1); if (a && a.alvos[0]) tp = String(a.alvos[0].topico || ""); } catch (e) {}
  if (!tp || tp.length > 60) tp = t("ask_topico");
  return [["", "ask_j_menu"], [t("ask_ex_cartoes", { tp }), "ask_j_direto"], ["2", "ask_j_numero"], [t("ask_ex_fila"), "ask_j_fila"]]
    .map(([resto, k]) => ({ cmd: ASK_CMD + (resto ? " " + resto : ""), diz: t(k) }));
}
async function askCopiar(txt, id) {
  let foi = true;
  try { await navigator.clipboard.writeText(txt); } catch (e) { foi = false; }
  if (foi) { try { confirmarBotao(id, "diag_copiado"); } catch (e) {} }
  try { toastMsg(t(foi ? "ask_copiou" : "ask_copie_mao", { c: txt }), foi ? 4000 : 9000); } catch (e) {}
  try { reg("AGENTES", "ajuda do /easyankicards: exemplo copiado", txt.slice(0, 80) + (foi ? "" : " · cópia recusada pelo navegador")); } catch (e) {}
  return foi;
}
/* leva à janela Preparar o Claude; quando só falta criar o comando, já o deixa copiado */
function askResolver() {
  const e = askEstado();
  $("dlgSkill").close();
  if (!$("dlgClaude").open) cncAbrir();
  return e === "falta" ? cncInstalar("skill") : e === "velho" ? cncInstalar("atualizar") : true;
}
function askPintarEstado() {
  const cx = $("askSit");
  if (!cx) return;
  const e = askEstado(), pede = ["fora", "velho", "falta"].indexOf(e) >= 0;
  cx.className = "ask-estado ask-" + (e === "pronto" ? "ok" : "falta");
  cx.innerHTML = "";
  cx.append(estEl("p", "", (e === "pronto" ? "✓ " : "") + t("ask_e_" + e)));
  if (pede) cx.append(estBt(t("ask_b_" + e), "btn btn-azul", askResolver, "btnAskResolver"));
}
function askPintar() {
  if (!$("dlgSkill")) return;
  askPintarEstado();
  $("askMenu").textContent = mnuTexto();
  $("askCmdDes").textContent = ASK_CMD;
  $("askPedido").textContent = askJeitos()[1].cmd.slice(ASK_CMD.length + 1);
  [1, 3].forEach((n) => $("askI" + n).setAttribute("aria-label", t("ask_img" + n)));
  const ul = $("askJeitos");
  ul.innerHTML = "";
  askJeitos().forEach((j, i) => {
    const li = estEl("li", ""), tx = estEl("div", "ask-j"), id = "btnAskCopiar" + (i + 1), b = estBt(t("ask_copiar"), "btn-min", () => askCopiar(j.cmd, id), id);
    tx.append(estEl("code", "", j.cmd), estEl("span", "", j.diz));
    b.setAttribute("aria-label", t("ask_copiar_x", { c: j.cmd }));
    li.append(tx, b); ul.append(li);
  });
  $("askTirar").textContent = "node " + PM_ARQ + " --tirar-skill";
}
/* a conexão mudou com a janela aberta (cncPintar avisa): o estado acompanha */
function askChegou() { if ($("dlgSkill") && $("dlgSkill").open) askPintarEstado(); }
async function askAbrir() {
  if (!$("dlgSkill") || askIndo) return false;
  askIndo = true;
  try { await bkEsperarDados(); await estCarregar(); } catch (e) { try { reg("ERRO", "ajuda do /easyankicards: não li os dados", String((e && e.message) || e)); } catch (x) {} } finally { askIndo = false; }
  askPintar();
  abrirModal("dlgSkill");
  try { reg("AGENTES", "ajuda do /easyankicards aberta", "situação: " + askEstado()); } catch (e) {}
  return true;
}
function askIniciar() {
  const liga = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  liga("btnAskX", () => $("dlgSkill").close());
  liga("btnCncAjuda", askAbrir);
  liga("btnPdAjuda", askAbrir);
  liga("btnAskTirar", () => askCopiar($("askTirar").textContent, "btnAskTirar"));
}
if (typeof module !== "undefined" && module.exports) module.exports = { askEstado, askJeitos, askPintar, askAbrir, askIniciar };
