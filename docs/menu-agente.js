/* =====================================================================
 * O MENU EM TEXTO, PARA USAR O APP DE DENTRO DO CLAUDE (19.326.0)
 *
 * POR QUE EXISTE. A pessoa digita /easyankicards na conversa e vê, em poucas linhas, como está e o que pode pedir. Responde
 * com um número ou com as palavras dela. O /easyankicards é uma skill: um arquivo de texto no computador da pessoa, que o
 * programa (mcp/eac-mcp.js --skill) grava. Arquivo solto envelhece; por isso ele não sabe quais são as opções: só manda
 * chamar menu.ver e mostrar o texto que o app monta na hora.
 *
 * O CAMINHO
 *   /easyankicards ──menu.ver──▶ texto pronto + opcoes ──número──▶ a ferramenta da opção (quase sempre pedidos.criar)
 *   Pedido feito dali é um pedido como os outros (pedidos.js): aparece em "Seus pedidos" e termina em Para conferir.
 *
 * REGRAS DE OURO ao mexer aqui:
 *  1. O TEXTO SAI PRONTO: o agente mostra, não reescreve. Cada número da lista existe em opcoes, com a ferramenta e os dados.
 *  2. SÓ O QUE SERVE AGORA: as sugestões são as de pdSugestoes, as mesmas da tela.
 *  3. LER NÃO MUDA NADA. Quem cria o pedido é a ferramenta da opção escolhida.
 * ===================================================================== */
const MNU_MAX = 7;

/* as linhas de cima: o edital e a prova; o que espera a pessoa; a fila */
function mnuEstado() {
  const e = eacEditalPorId(""), L = [];
  if (!e) return [t("mnu_sem_edital")];
  const s = edSituacao(e), dias = s.dias;
  L.push([pnNomeEd(e), s.grupo === "encerrado" ? t("mnu_passou") : dias === null ? t("mnu_sem_data") : dias === 0 ? t("mnu_prova_hoje") : estN("mnu_prova", dias)].filter(Boolean).join(" · "));
  const c = pdConta(), conf = pdItens(estPendentes()), b = [];
  if (conf) b.push(estN("mnu_conferir", conf));
  if (c.fazendo) b.push(estN("mnu_fazendo", c.fazendo));
  if (b.length) L.push(b.join(" · "));
  return L;
}
/* [{ numero, texto, ferramenta, dados }] — o que falta fazer vem antes do que se pode pedir */
function mnuOpcoes() {
  const L = [], fila = pdRestam("");
  const por = (texto, ferramenta, dados) => { if (L.length < MNU_MAX) L.push({ numero: L.length + 1, texto, ferramenta, dados: dados || {} }); };
  if (fila) por(estN("mnu_fila", fila), "pedidos_proximo");
  const S = pdSugestoes(), hoje = S.filter((s) => s.cod === "hoje");
  hoje.concat(S.filter((s) => s.cod !== "hoje")).forEach((s) => por(s.rot, "pedidos_criar", { sugestao: s.cod }));
  if (eacEditalPorId("")) por(t("mnu_fraco"), "pedidos_criar", { texto: t("mnu_fraco_txt") });
  return L;
}
function mnuTexto() {
  const O = mnuOpcoes();
  return mnuEstado().concat("", O.map((o) => o.numero + ". " + o.texto), O.length ? "" : [], t(O.length ? "mnu_responda" : "mnu_responda_so")).join("\n");
}

eacComando("menu.ver", {
  descricao: "O menu do app em texto: como a pessoa está e o que ela pode pedir agora, numerado. Use quando ela digitar /easyankicards, pedir o menu ou as opções. Mostre o campo 'texto' como veio e espere a resposta: um número é a opção de 'opcoes' (chame a ferramenta dela com os dados dela); palavras são um pedido, para pedidos.criar.",
  simular: async () => {
    await bkEsperarDados(); await estCarregar(); await rvcPreparar();
    const r = { texto: mnuTexto(), opcoes: mnuOpcoes(), comoFazer: t("mnu_como") };
    try { reg("PEDIDOS", "menu em texto mostrado ao agente", r.opcoes.length + " opção(ões)"); } catch (e) {}
    return r;
  },
});
if (typeof module !== "undefined" && module.exports) module.exports = { mnuEstado, mnuOpcoes, mnuTexto };
