/* =====================================================================
 * VIGIA DE TRAVAMENTO
 *
 * Promessa que nunca resolve saía como SUCESSO: o Node esvaziava a fila de
 * eventos, ninguém imprimia nada, e o código de saída era 0. Descobri isso
 * sabotando "cancelar a gravação" — a sabotagem deixava o app esperando uma
 * resposta de modal que nunca vinha, o teste não acusava nada, e eu quase
 * registrei a sabotagem como "não detectada" quando na verdade ela tinha
 * derrubado o teste inteiro.
 *
 * Teste que trava é teste que falhou. Aqui isso passa a ter nome.
 * ===================================================================== */
function comVigia(promessa, nome, ms) {
  const limite = ms || 90000;
  let alarme;
  const vigia = new Promise((_, rejeitar) => {
    alarme = setTimeout(() => rejeitar(new Error(
      "TRAVOU: " + nome + " não terminou em " + Math.round(limite / 1000)
      + "s. Quase sempre é um uiConfirm/uiAlert esperando resposta que o "
      + "teste não deu — ou um await numa promessa que nunca resolve.")), limite);
  });
  return Promise.race([promessa, vigia]).finally(() => clearTimeout(alarme));
}

/* No GitHub, o registro da rodada só abre para quem entra na conta; a anotação, qualquer um lê. Sem ela, "falhou" não dizia o quê
 * (visto: um teste supunha a data em português, e lá o computador está em inglês). */
function anunciar(nome, falhas) {
  if (!process.env.GITHUB_ACTIONS || !falhas.length) return;
  const cru = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  console.log("::error title=" + cru(nome).replace(/:/g, "%3A").replace(/,/g, "%2C") + "::" + cru(falhas.map((f) => String(f).slice(0, 600)).join("\n").slice(0, 3000)));
}

module.exports = { comVigia, anunciar };
