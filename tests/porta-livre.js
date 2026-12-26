/* A PORTA DOS TESTES DO CONECTOR: `const porta = await portaLivre([0, 1])` devolve P, com P e P+1 livres.
 * Fica abaixo de 32768 de propósito: dali para cima o Linux empresta portas a qualquer conexão de saída (49152 no Windows e no
 * Mac), e uma porta emprestada recusa o programa por até um minuto, mesmo sem ninguém escutando nela. */
const net = require("net");
const livre = (p) => new Promise((ok) => {
  const s = net.createServer();
  s.once("error", () => ok(false));
  s.listen(p, "127.0.0.1", () => s.close(() => ok(true)));
});
async function portaLivre(distancias) {
  for (let t = 0; t < 50; t++) {
    const p = 20000 + Math.floor(Math.random() * 9000);
    let boa = true;
    for (const d of distancias || [0]) boa = boa && await livre(p + d);
    if (boa) return p;
  }
  throw new Error("nenhuma porta livre para o teste do conector");
}
module.exports = { portaLivre };
