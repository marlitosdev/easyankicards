/* =====================================================================
 * dia-pesado.js — O DIA QUE FICOU PESADO DEMAIS (19.347.0)
 *
 * POR QUE EXISTE. Sem "Meus horários", o que falta da meta da semana se reparte pelos dias que restam. Quem não registra o que
 * estudou, ou não estuda, vê tudo cair no fim: um domingo com a semana inteira. A conta está certa; faltava dizer por quê e
 * abrir o caminho. O aviso fica logo abaixo dos sete dias, com as duas coisas que costumam ficar esquecidas:
 *   · registrar o estudo no dia em que ele aconteceu (o registro passou a perguntar o dia; edital-ui.js, regDia…);
 *   · dizer quanto tempo cada dia tem ("Meus horários", horarios-ui.js).
 *
 * MAPA DO ARQUIVO
 *   dpSituacao ....... pura: a semana está pesada? quanto, em quantos dias, contra que normal
 *   dpAvisoEl ........ o aviso, com os dois botões e o "fechar por hoje"
 *   dpRegistrar ...... o registro aberto para um dia que já passou, com a busca do tópico à vista
 *
 * REGRAS DE OURO
 *  1. O AVISO NÃO MUDA CONTA NENHUMA. A agenda só muda quando a pessoa registra ou diz os horários.
 *  2. Com horários por dia ligados não há aviso: eles já limitam cada dia.
 *  3. Fechar vale só para o dia: amanhã a situação é outra.
 * ===================================================================== */
const DP_VEZES = 1.5, DP_MIN = 240;                 /* pesado = 1,5 vez o dia normal, e pelo menos 4 horas */
const DP_FECHADO = "eac_ag_pesado_fechado";         /* o dia em que o aviso foi fechado */

/* S = edSemanaDeEstudo com as cotas; desde = o dia em que a agenda nasceu, se foi nesta semana (hubAgendaDesde) */
function dpSituacao(S, hoje, desde) {
  if (!S || S.grade || !(S.metaMin > 0) || !Array.isArray(S.dias)) return null;
  const estudo = S.dias.filter((d) => d.estudo), restam = estudo.filter((d) => d.iso >= hoje);
  if (!restam.length || restam.length === estudo.length) return null;
  const falta = (d) => Math.max(0, d.previstoMin - (d.iso === hoje ? Number(d.feitoMin) || 0 : 0));
  const min = Math.max(...restam.map(falta)), normal = Math.round(S.metaMin / estudo.length);
  if (min < DP_MIN || min < normal * DP_VEZES) return null;
  const cheios = restam.filter((d) => falta(d) === min);
  return { min, normal, n: cheios.length, dia: cheios[0], ehHoje: cheios[0].iso === hoje,
    antes: S.dias.filter((d) => d.iso < hoje).reduce((a, d) => a + (Number(d.feitoMin) || 0), 0),
    nova: !!desde && !estudo.some((d) => d.iso < hoje && d.iso >= desde) };
}
function dpFechado(hoje) { try { return localStorage.getItem(DP_FECHADO) === hoje; } catch (e) { return false; } }

/* o aviso; linhas = a lista da agenda, na ordem dela */
function dpAvisoEl(P, linhas, hoje) {
  if (!P || dpFechado(hoje)) return null;
  const cx = fdEl("div", "ed-passagem dp-aviso");
  cx.id = "agDiaPesado";
  cx.setAttribute("role", "status");
  const tx = fdEl("div", "ed-passagem-txt"), h = horasTexto(P.min);
  tx.append(fdEl("b", "dp-tit", P.n > 1 ? t("dp_tit_n", { n: P.n, h }) : P.ehHoje ? t("dp_tit_hoje", { h }) : t("dp_tit_dia", { d: P.dia.cod, h })));
  tx.append(fdEl("span", "dp-sub", t(P.nova ? "dp_sub_nova" : P.antes ? "dp_sub" : "dp_sub_nada", { m: horasTexto(P.normal), f: horasTexto(P.antes) })));
  const ac = fdEl("div", "ed-passagem-acoes");
  const bt = (id, rot, tip, fn, cls) => { const b = fdEl("button", cls || "btn-min", t(rot)); b.id = id; b.title = t(tip); b.onclick = fn; ac.append(b); return b; };
  if ((linhas || []).length) bt("btnDpRegistrar", "dp_registrar", "dp_registrar_tip", () => dpRegistrar(linhas));
  bt("btnDpHorarios", "hr_tit", "dp_horarios_tip", () => hrAbrir());
  bt("btnDpFechar", "dp_fechar", "dp_fechar_tip", () => {
    try { localStorage.setItem(DP_FECHADO, hoje); } catch (e) {}
    hubPintarAgenda();
  }, "btn-link");
  cx.append(tx, ac);
  return cx;
}
/* O tópico é um palpite (o primeiro do edital aberto, onde a busca funciona), por isso a busca já vem aberta; o dia, não:
 * quem escolhe é a pessoa, e sem ele não grava. */
function dpRegistrar(linhas) {
  const A = edAberto(), i = (A && linhas.find((x) => String(x.edital) === String(A.id))) || linhas[0];
  if (!i) return false;
  abrirRegistro(i, { passado: true });
  if (!regDeOutroEdital) regSomarAbrir("trocar", true);
  try { reg("EDITAL", "dia pesado: registrar estudo de outro dia", i.nome || ""); } catch (e) {}
  return true;
}
