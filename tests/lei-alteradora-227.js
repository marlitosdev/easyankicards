/* =====================================================================
 * A LC 227/2026 E O FIM DA LC 214 (19.238.1)
 *
 * A LC 227 altera outras leis, e o leitor errava em cinco pontos; a LC 214 tinha 25 pontos a conferir:
 *  - “PARTE QUINTA / TÍTULO ÚNICO / CAPÍTULO ÚNICO (número por extenso) e “ANEXO VII não abriam citação: os Arts. 79-A e
 *    79-B da Lei 1.079 viravam artigos da LC 227, e duas tabelas citadas eram oferecidas como anexos dela;
 *  - o “Art. 493-A” da LC 214 veio SEM a aspa de abrir (só a de fechar): virava artigo da LC 227 entre o 174 e o 175;
 *  - o art. 174 (169 mil caracteres, quase todos citados) era "GRAVE: tabela ou anexo não separado";
 *  - os títulos e §§ citados contavam como "título solto", "salto" e "divisão fora de ordem" da própria lei;
 *  - nome de divisão com mais de 90 caracteres ficava fora ("divisão sem nome": 24 na LC 214, 8 na LC 227);
 *  - o fecho: a ministra de 7 nomes (LC 214) e o "*" depois da nota do DOU (LC 227) paravam a leitura do bloco de
 *    assinaturas — e o presidente virava "título dentro do artigo".
 *
 * O QUE PRECISA SER VERDADE:
 *  A1. a citação que abre com divisão por extenso ou com ANEXO é citação (não há artigo nem anexo a mais);
 *  A2. o fecho órfão logo depois de uma citação, com um "Art." colado nela, fecha a citação desde o "Art.";
 *      um artigo PRÓPRIO depois de uma citação, sem aspa no fim, continua próprio;
 *  A3. o tamanho do artigo que altera outra lei conta só o texto fora das aspas;
 *  A4. a árvore e o "título solto" não olham o texto citado;
 *  A5. o nome longo ("Do…", "DAS…") é o nome da divisão; uma frase longa depois da divisão, não;
 *  A6. o "*" no fim não impede o fecho de sair do último artigo.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = "\n";
  const { api } = rodar();
  const ler = (L) => api.leiLerLei(L.join(NL), { recusados: {} }).artigos;
  const nums = (arts) => arts.map((a) => a.num).join(",");

  /* A1 */
  {
    const L = ["Art. 1º Esta Lei institui o Comitê.", "Art. 2º A Lei nº 1.079, de 10 de abril de 1950, passa a vigorar acrescida da seguinte Parte Quinta:",
      "“PARTE QUINTA", "TÍTULO ÚNICO", "CAPÍTULO ÚNICO", "DO PRESIDENTE DO COMITÊ", "Art. 79-A. São crimes de responsabilidade do Presidente:",
      "I - omitir a publicação;", "Art. 79-B. O processo observará esta Lei.”", "Art. 3º A Lei Complementar nº 214, de 16 de janeiro de 2025, passa a vigorar com as seguintes alterações:",
      "“ANEXO VII", "ITEM DESCRIÇÃO", "1 Produto um", "............................................ ” (NR)", "Art. 4º Esta Lei entra em vigor na data de sua publicação."];
    const arts = ler(L);
    ok(nums(arts) === "1,2,3,4", "A1 “PARTE QUINTA e “ANEXO VII abrem citação: só os artigos da própria lei: " + nums(arts));
    const pre = api.leiPreprocessar(L.join(NL));
    ok(!pre.mudancas.some((m) => m.grupo === "anexo"), "A1a o “ANEXO VII citado não é oferecido como anexo desta lei");
    ok(api.leiDiagnosticarLei(L.join(NL)).itens.every((x) => x.tipo !== "titulo_no_artigo"), "A1b 'TÍTULO ÚNICO' citado não é título solto");
  }

  /* A2 */
  {
    const L = ["Art. 173. Texto do artigo.", "Art. 174. A Lei Complementar nº 214, de 16 de janeiro de 2025, passa a vigorar com as seguintes alterações:",
      "“Art. 487. ..........................................", "§ 12. O montante será distribuído. (NR)”".replace(" (NR)”", "” (NR)"),
      "Art. 493-A. É instituída associação pública especial.", "§ 1º A associação qualifica-se como entidade pública.", "§ 15. O disposto neste artigo não prejudica acordos.”",
      "“Art. 517. ..........................................", "§ 11. A faculdade produzirá efeitos.” (NR)",
      "Art. 175. O art. 81 da Lei nº 9.430, de 27 de dezembro de 1996, passa a vigorar acrescido do seguinte inciso VIII:",
      "“VIII - o inciso novo.” (NR)", "Art. 176. Esta Lei entra em vigor na data de sua publicação."];
    ok(nums(ler(L)) === "173,174,175,176", "A2 o “Art. 493-A sem a aspa de abrir fica no art. 174: " + nums(ler(L)));
    const P = ["Art. 1º A Lei nº 1, de 1990, passa a vigorar com as seguintes alterações:", "“Art. 5º Texto novo.” (NR)",
      "Art. 2º Este artigo é próprio e fala da Lei “Geral”.", "Art. 3º Esta Lei entra em vigor na data de sua publicação."];
    ok(nums(ler(P)) === "1,2,3", "A2a o artigo próprio depois de uma citação continua próprio: " + nums(ler(P)));
  }

  /* A3 */
  {
    const L = ["Art. 1º Texto curto.", "Art. 2º A Lei Complementar nº 214, de 16 de janeiro de 2025, passa a vigorar com as seguintes alterações:"];
    for (let k = 0; k < 600; k++) L.push((k ? "" : "“") + "Art. " + (100 + k) + ". " + "Texto citado longo da outra lei, com muitas palavras para ocupar espaço. ".repeat(2) + (k === 599 ? "” (NR)" : ""));
    L.push("Art. 3º Esta Lei entra em vigor na data de sua publicação.");
    const tx = L.join(NL);
    const como = api.leiComoVaiFicar(tx, []);
    ok(!como.conferir.some((p) => p.tipo === "gigante" || p.tipo === "longo"), "A3 o artigo que altera outra lei, grande por causa do texto citado, não é 'gigante': " + JSON.stringify(como.conferir.map((p) => p.tipo)));
    const T = ["Art. 1º Texto curto.", "Art. 2º Tabela:"];
    for (let k = 0; k < 600; k++) T.push("Linha " + k + " da tabela que ninguém separou, com valores e descrições longas o bastante.");
    T.push("Art. 3º Fim.");
    ok(api.leiComoVaiFicar(T.join(NL), []).conferir.some((p) => p.tipo === "gigante"), "A3a a tabela esquecida (sem aspas) continua 'gigante'");
  }

  /* A4 */
  {
    const L = ["TÍTULO I", "DAS NORMAS", "Art. 1º Texto.", "Art. 2º A Lei Complementar nº 214, de 16 de janeiro de 2025, passa a vigorar com as seguintes alterações:",
      "“Art. 30. ..........................................", "§ 1º Primeiro.", "..........................................", "§ 5º Quinto.",
      "TÍTULO I", "DAS DEMAIS DISPOSIÇÕES", "Art. 31. Texto.” (NR)", "Art. 3º Esta Lei entra em vigor na data de sua publicação."];
    const tx = L.join(NL);
    const arv = api.leiConferirArvore(tx, ler(L));
    ok(!arv.some((p) => p.tipo === "dispositivos" || p.tipo === "divisao_ordem"), "A4 os §§ e o TÍTULO I citados não são salto nem divisão fora de ordem: " + JSON.stringify(arv.map((p) => p.tipo + ":" + (p.sub || ""))));
    ok(!api.leiDiagnosticarLei(tx).itens.some((x) => x.tipo === "titulo_no_artigo"), "A4a nem título solto");
    const S = ["Art. 1º Texto:", "§ 1º Primeiro.", "§ 3º Terceiro.", "Art. 2º Fim."];
    ok(api.leiConferirArvore(S.join(NL), ler(S)).some((p) => p.sub === "salto"), "A4b o salto fora das aspas continua apontado");
  }

  /* A5 */
  {
    const nome = "DAS COMPETÊNCIAS DO CGIBS E DAS DIRETRIZES PARA A COORDENAÇÃO DA FISCALIZAÇÃO E DA COBRANÇA DO IBS";
    const nome2 = "Do Regime Tributário para Incentivo à Modernização e à Ampliação da Estrutura Portuária (Reporto)";
    const L = ["CAPÍTULO II", "", nome, "", "Seção I", "", nome2, "", "Art. 1º Texto.", "Art. 2º Fim."];
    const d = api.leiDiagnosticarLei(L.join(NL));
    ok(!d.itens.some((x) => x.tipo === "divisao_sem_nome"), "A5 o nome longo é o nome da divisão: " + d.itens.map((x) => x.tipo + ":" + x.rotulo).join(" | "));
    const rots = Object.values(api.leiEstruturaLei(L.join(NL)).nos).map((x) => x.rotulo);
    ok(rots.some((r) => r.indexOf(nome) >= 0) && rots.some((r) => r.indexOf(nome2) >= 0), "A5a os dois nomes no mapa: " + rots.join(" | "));
    const F = ["CAPÍTULO II", "", "Do que trata este capítulo, as disposições seguintes valem para todos os casos previstos nesta lei complementar.", "Art. 1º Texto."];
    const r2 = Object.values(api.leiEstruturaLei(F.join(NL)).nos).map((x) => x.rotulo);
    ok(!r2.some((r) => /valem para todos/.test(r)), "A5b a frase longa terminada em ponto não vira nome: " + r2.join(" | "));
  }

  /* A6 */
  {
    const L = ["Art. 181. Ficam revogados os dispositivos.", "Art. 182. Esta Lei Complementar entra em vigor:", "III - a partir da sua publicação, em relação aos demais dispositivos.",
      "Brasília, 13 de janeiro de 2026; 205o da Independência e 138o da República.", "FULANO DE TAL DA SILVA", "Beltrano Pereira Souza", "Ciclano Alves",
      "Joana Maria Pereira", "Paulo Roberto Gomes Filho", "Ana Lima Prado", "Pedro Henrique Araújo Neto", "Lúcia Helena Prado Lima",
      "Este texto não substitui o publicado no DOU de 14.1.2026, republicado no DOU de 15.1.2026.", "*"];
    const a = ler(L).find((x) => x.num === "182");
    ok(a && !/Brasília|FULANO|DOU/.test(a.texto) && !api.leiDiagnosticarLei(L.join(NL)).itens.some((x) => x.tipo === "titulo_no_artigo"),
      "A6 com o '*' no fim, o fecho sai do último artigo: " + (a && a.texto.slice(-60)));
  }

  return Object.assign(falhas, { quantas: n });
}

module.exports = { testes };
