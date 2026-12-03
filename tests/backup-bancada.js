/* =====================================================================
 * (19.239.1) A BANCADA É RASCUNHO; OS CARTÕES DOS TÓPICOS SÃO O ACERVO
 *
 * Em 02/12, às 23:27, o backup automático pausou no meio de uma sessão de cartões da LC 214: a bancada foi de 24
 * cartões para 0 ao passar para o lote seguinte — com os 24 já salvos no tópico. "cartoes" no resumo conta só a
 * bancada; os cartões salvos nos tópicos não eram contados, e uma perda ali não pausava nada.
 *
 * O QUE PRECISA SER VERDADE:
 *  B1. o resumo conta os cartões salvos nos tópicos (texto ou lista), à parte da bancada;
 *  B2. a bancada esvaziar com os cartões dos tópicos iguais ou maiores não pausa;
 *  B3. a bancada esvaziar com os cartões dos tópicos caindo pausa (os cartões não foram para lugar nenhum);
 *  B4. os cartões dos tópicos caírem muito (ou zerarem) pausam, mesmo com a bancada igual;
 *  B5. comparado com uma cópia antiga (sem a contagem dos tópicos), a bancada esvaziar não pausa;
 *  B6. a tabela de conferência diz "cartões na bancada" e "cartões salvos nos tópicos".
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api } = rodar();

  /* B1 */
  const res = { "d›a": { cartoes: "P1 :: R1 :: t\n\nP2 :: R2 :: t\n# comentário :: não conta" }, "d›b": { cartoes: ["P3 :: R3", "P4 :: R4", "P5 :: R5"] }, "d›c": { texto: "só resumo" } };
  const r = api.resumirBackup({ cartoes: { eac_texto: "B1 :: X\n\nB2 :: Y" }, material: { eac_resumos: JSON.stringify(res) } });
  ok(r.cartoes === 2 && r.cartoesTopicos === 5, "B1 a bancada (2) e os cartões salvos nos tópicos (5), à parte: " + JSON.stringify({ c: r.cartoes, t: r.cartoesTopicos }));

  const base = { cartoes: 24, cartoesTopicos: 183, questoes: 642 };
  /* B2 */
  ok(api.bkaEncolheu(base, { cartoes: 0, cartoesTopicos: 183, questoes: 642 }).length === 0, "B2 a bancada esvaziou e os tópicos ficaram iguais: não pausa");
  ok(api.bkaEncolheu(base, { cartoes: 0, cartoesTopicos: 207, questoes: 642 }).length === 0, "B2a a bancada esvaziou e os tópicos cresceram (o lote salvo): não pausa");
  /* B3 */
  const e3 = api.bkaEncolheu(base, { cartoes: 0, cartoesTopicos: 170, questoes: 642 });
  ok(e3.some((x) => x.chave === "cartoes"), "B3 a bancada esvaziou e os tópicos caíram: pausa pela bancada: " + JSON.stringify(e3));
  /* B4 */
  const e4 = api.bkaEncolheu(base, { cartoes: 24, cartoesTopicos: 0, questoes: 642 });
  ok(e4.length === 1 && e4[0].chave === "cartoesTopicos" && /tópicos/.test(e4[0].rotulo), "B4 os cartões dos tópicos zeraram: pausa: " + JSON.stringify(e4));
  ok(api.bkaEncolheu(base, { cartoes: 24, cartoesTopicos: 120, questoes: 642 }).some((x) => x.chave === "cartoesTopicos"), "B4a caíram 63 de 183 (34%): pausa");
  ok(api.bkaEncolheu(base, { cartoes: 24, cartoesTopicos: 180, questoes: 642 }).length === 0, "B4b apagar 3 cartões de um tópico não pausa");
  /* B5 */
  ok(api.bkaEncolheu({ cartoes: 24, questoes: 642 }, { cartoes: 0, cartoesTopicos: 183, questoes: 642 }).length === 0, "B5 comparado com uma cópia antiga, a bancada esvaziar não pausa");
  ok(api.bkaEncolheu({ cartoes: 24, questoes: 642 }, { cartoes: 24, cartoesTopicos: 183, questoes: 0 }).some((x) => x.chave === "questoes"), "B5a o resto continua vigiado (questões zeraram: pausa)");
  /* B6 */
  ok(api.BK_ROTULOS.cartoes === "cartões na bancada" && api.BK_ROTULOS.cartoesTopicos === "cartões salvos nos tópicos", "B6 os rótulos da conferência dizem o que é cada contagem");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
