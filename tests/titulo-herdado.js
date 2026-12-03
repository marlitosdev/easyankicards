/* =====================================================================
 * (19.239.2) O CARTÃO SEM TÍTULO PRÓPRIO HERDA O TÓPICO, NÃO O TÍTULO GERAL GUARDADO
 *
 * Criando os cartões da LC 214, a prévia mostrava "Legislação Tributária Caruaru-CTM" no topo de cada cartão: o título
 * geral (um valor só, guardado de uma sessão antiga) aparecia em todo cartão sem título próprio — na bancada, na
 * prévia da Biblioteca e no estudo. Os cartões gravados no tópico NÃO levavam o título (só o próprio, "@", é gravado).
 *
 * O QUE PRECISA SER VERDADE:
 *  T1. a bancada apontada para um tópico: o cartão sem título mostra o TÓPICO, e o aviso diz "nome do tópico";
 *  T2. o cartão com título próprio continua com o dele;
 *  T3. a bancada sem tópico: continua o título geral (é para isso que ele existe);
 *  T4. quem desenha um cartão de um tópico (Biblioteca, estudo) passa o tópico: o título geral não aparece;
 *  T5. salvar no tópico não grava o título geral no cartão.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api: a } = rodar();
  a.matIniciar(); a.edIniciar();
  a.setTituloGeral("Legislação Tributária Caruaru-CTM");
  const desenhar = (txt, opc) => {
    const div = a.document ? a.document.createElement("div") : a.$("editor").ownerDocument.createElement("div");
    const c = a.parseText(txt).cards[0];
    a.renderCartaoEstilizado(div, c, true, opc || { estudo: false });
    return div.textContent;
  };
  const conduzir = async (promessa) => {
    let pronto = false;
    promessa.then(() => { pronto = true; }, () => { pronto = true; });
    for (let i = 0; i < 30 && !pronto; i++) { await Promise.resolve(); try { a._uiFechar(true); } catch (e) {} }
    return promessa;
  };

  /* T1 */
  a.trocarModo("cartoes");
  a.bancAlvoDefinir("Reforma Tributária", "Lei Complementar nº 214/2025");
  const t1 = desenhar("Art. 26 Não são contribuintes {{c1::o condomínio edilício}}. :: :: 214-art26");
  ok(/Lei Complementar nº 214\/2025/.test(t1) && !/Caruaru/.test(t1) && /nome do tópico/.test(t1),
    "T1 a bancada com tópico: o cartão sem título mostra o tópico, não o título geral: " + t1.slice(0, 200));
  /* T2 */
  const t2 = desenhar("@ Meu título\nPergunta :: Resposta");
  ok(/Meu título/.test(t2) && !/Caruaru/.test(t2), "T2 o título próprio continua valendo");
  /* T5 */
  a.$("editor").value = "Art. 26 Não são contribuintes {{c1::o condomínio edilício}}. :: :: 214-art26";
  try { a.preview(); } catch (e) {}
  await conduzir(a.bancAlvoSalvar());
  const salvo = String((a.matObter(a.matChave("Reforma Tributária", "Lei Complementar nº 214/2025")) || {}).cartoes || "");
  ok(/214-art26/.test(salvo) && !/Caruaru/.test(salvo) && !/^\s*@/m.test(salvo), "T5 o cartão salvo no tópico não leva o título geral: " + salvo.slice(0, 120));
  /* T3 */
  a.bancAlvoSair();
  const t3 = desenhar("Pergunta solta :: Resposta");
  ok(/Caruaru/.test(t3) && /título geral/.test(t3), "T3 a bancada sem tópico continua com o título geral");
  /* T4 */
  const t4 = desenhar("Pergunta do tópico :: Resposta", { estudo: false, tituloPadrao: "Lei Complementar nº 214/2025" });
  ok(/Lei Complementar nº 214\/2025/.test(t4) && !/Caruaru/.test(t4), "T4 a Biblioteca e o estudo passam o tópico do cartão: " + t4.slice(0, 120));
  const t4b = desenhar("Pergunta do tópico :: Resposta", { estudo: true, tituloPadrao: "" });
  ok(!/Caruaru/.test(t4b), "T4a sem tópico conhecido, o estudo não inventa o título geral");

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
