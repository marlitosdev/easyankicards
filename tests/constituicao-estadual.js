/* =====================================================================
 * A CONSTITUIÇÃO DO ESTADO NÃO É A FEDERAL (19.298.0)
 *
 * O caso real: o tópico "Constituição do Estado de Pernambuco (dispositivos relativos ao Tribunal de Contas)" ganhava, no
 * painel e sem alerta, a proposta de ligar a Constituição FEDERAL. Todo rótulo que começa por "Constituição" valia como a CF.
 *
 * O QUE PRECISA SER VERDADE:
 *  C1. "Constituição do Estado de X", "Constituição Estadual", "Constituição da Bahia" e "CE/PE" são a do estado (e dizem qual).
 *  C2. "Constituição Federal", "CF/88", "CRFB", "ADCT", "Constituição da República" continuam sendo a Federal; "Constituição
 *      do Estado Democrático de Direito" não é a de estado nenhum.
 *  C3. Na biblioteca, cada uma responde só pelo seu nome — mesmo quando só uma delas está guardada.
 *  C4. O edital: a Federal não é proposta ao tópico da estadual; a estadual aparece UMA vez entre as que faltam; guardada, é ela
 *      que o tópico ganha.
 *  C5. A citação "art. 30 da Constituição Estadual" não abre a CF.
 *  C6. A proposta errada que já estava no painel não é mais aceita; a certa continua sendo.
 *  C7. O texto colado da estadual é reconhecido pelo título, e não vira CF/88 por citar a Federal.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const arts = (n) => Array.from({ length: n }, (_, i) => "Art. " + (i + 1) + (i < 9 ? "º" : ".") + " Dispositivo número " + (i + 1) + " com regra própria e completa.").join("\n");
const CF = { id: "cf", nome: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", especie: "Constituição", esfera: "federal", texto: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988\n" + arts(40), topicos: [] };
const PE = { id: "pe", nome: "Constituição do Estado de Pernambuco", especie: "Constituição", esfera: "estadual", uf: "PE", texto: "CONSTITUIÇÃO DO ESTADO DE PERNAMBUCO\n" + arts(35), topicos: [] };
const T_EST = "Constituição do Estado de Pernambuco (dispositivos relativos ao Tribunal de Contas)";
const EDITAL = ["# TCE Teste | prova: 2027-03-14 | horas: 20",
  "@ Controle Externo :: 10q", "+ " + T_EST + " :: 4", "+ Controle na Constituição Federal :: 3",
  "@ Direito Constitucional :: 5q", "+ Organização dos Poderes :: 2 :: CF/88", "+ Poder constituinte decorrente :: 2 :: Constituição Estadual e Federal"].join("\n");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = (leis) => {
    const r = rodar({ lojaInicial: { eac_editais: JSON.stringify([{ id: "ed1", nome: "TCE Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } });
    const { api, janela } = r;
    const antes = { copias: [], ler: async () => antes.copias, gravar: async (l) => { antes.copias = l; } };
    api.bkAntesLojaDefinir(antes);
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.leiIniciar();
    leis.forEach((l) => api.leiGuardar(Object.assign({}, l)));
    return { api, fila, exec: (n, a) => janela.eac.executar(n, a || {}) };
  };
  const nome = (l) => (l ? l.id : "-");

  /* C1, C2 */
  {
    const { api } = preparar([]);
    const uf = (s) => { const d = api.leiConstLocal(s); return d ? d.uf || "?" : "-"; };
    [["Constituição do Estado de Pernambuco", "PE"], ["CONSTITUIÇÃO DO ESTADO DE PERNAMBUCO DE 1989", "PE"], ["Constituição Estadual", "?"], ["Constituição da Bahia", "BA"],
      ["Constituição do Estado do Pará", "PA"], ["Constituição do Estado da Paraíba", "PB"], ["Constituição do Estado do Rio Grande do Norte", "RN"], ["Constituição do Estado de Mato Grosso do Sul", "MS"],
      ["Constituição de Minas Gerais", "MG"], ["Constituição Estadual/AL", "AL"], ["Constituição do Estado de PE", "PE"], ["CE/PE", "PE"], ["Constituição do Estado", "?"],
      ["Constituição Estadual se aplica", "?"], ["Constituicao do Estado de Sao Paulo", "SP"],
    ].forEach(([s, x]) => ok(uf(s) === x, "C1: «" + s + "» devia dar " + x + " e deu " + uf(s)));
    ["Constituição Federal", "Constituição", "CF", "CF/88", "CRFB", "ADCT", "Constituição da República", "Constituição da República Federativa do Brasil", "Constituição de 1988",
      "Constituição do Estado Democrático de Direito"].forEach((s) => ok(uf(s) === "-" && api.leiRotuloChave(s).especie === "constituicao" && !api.leiRotuloChave(s).local, "C2: «" + s + "» deixou de ser a Federal"));
    ["Constituição do crédito tributário", "CE/XY", "TCE/PE", "Constituição de empresas"].forEach((s) => ok(uf(s) === "-", "C2: «" + s + "» virou constituição de estado"));
    ok(api.ledNomesNoTexto("Constituição do Estado Democrático de Direito; a constituição do Estado moderno; constituição do crédito").length === 0, "C2: teoria virou nome de lei");
    ok(api.ledNomesNoTexto("o disposto na CE/PE e na Constituição de Pernambuco").map(api.ledChaveNome).every((k) => k === "nome:constituicao_estado_pernambuco"), "C1: nomes diferentes da mesma lei com chaves diferentes");
  }

  /* C3 */
  {
    const so = (leis) => { const { api } = preparar(leis); return (s) => nome(api.leiCasarRotulo(s)); };
    const a = so([CF]), b = so([PE]), c = so([CF, PE]);
    ok(a("Constituição do Estado de Pernambuco") === "-" && a("Constituição Estadual") === "-" && a("CE/PE") === "-", "C3: só a CF guardada, e ela respondeu pela estadual");
    ok(a("CF/88") === "cf" && a("Constituição Federal") === "cf" && a("Constituição") === "cf" && a("ADCT") === "cf", "C3: a CF não responde mais pelo nome dela");
    ok(b("Constituição Federal") === "-" && b("CF/88") === "-", "C3: só a estadual guardada, e ela respondeu pela Federal");
    ok(b("Constituição Estadual") === "pe" && b("CE/PE") === "pe" && b("Constituição de Pernambuco") === "pe", "C3: a estadual guardada não responde");
    ok(b("Constituição do Estado de Alagoas") === "-", "C3: a de Pernambuco respondeu pela de Alagoas");
    ok(c("CF") === "cf" && c("Constituição do Estado de Pernambuco") === "pe" && c("Constituição Estadual") === "pe", "C3: com as duas guardadas, trocou");
    const { api } = preparar([]);
    ok(api.leiRotuloEhDaLei("Constituição Federal", CF) && !api.leiRotuloEhDaLei("Constituição Federal", PE) && api.leiRotuloEhDaLei("Constituição Estadual", PE) && !api.leiRotuloEhDaLei("Constituição Estadual", CF), "C3: leiRotuloEhDaLei");
  }

  /* C4 */
  {
    const { api, exec } = preparar([CF]);
    const M = api.ledModelo("ed1"), tops = M.semLigacao.filter((x) => x.id === "cf").reduce((s, x) => s.concat(x.topicos.map((T) => T.nome)), []);
    ok(tops.indexOf(T_EST) < 0, "C4: a Federal foi sugerida ao tópico da estadual");
    ok(tops.indexOf("Controle na Constituição Federal") >= 0 && tops.indexOf("Organização dos Poderes") >= 0, "C4: a Federal sumiu de onde devia estar: " + tops.join(" | "));
    ok(tops.indexOf("Poder constituinte decorrente") >= 0, "C4: 'Constituição Estadual e Federal' cita as duas");
    const G = M.lacunas.filter((x) => x.chave === "nome:constituicao_estado_pernambuco");
    ok(G.length === 1 && G[0].topicos.length === 1, "C4: a estadual não aparece (uma vez) entre as que faltam: " + M.lacunas.map((x) => x.chave).join(","));
    const r = await exec("leis.ligar");
    const itens = api.estListaVer().reduce((s, p) => s.concat(p.itens.map((x) => x.onde)), []);
    ok(r.ok && itens.length && !itens.some((x) => /Pernambuco/.test(x)), "C4: o painel ainda propõe: " + itens.join(" | "));
  }
  {
    const { api } = preparar([CF, PE]);
    const M = api.ledModelo("ed1"), x = M.semLigacao.find((y) => y.id === "pe");
    ok(x && x.topicos.some((T) => T.nome === T_EST) && !M.lacunas.some((G) => /^nome:constituicao/.test(G.chave)), "C4: a estadual guardada devia ser a lei do tópico");
  }

  /* C5 */
  {
    const { api } = preparar([CF]);
    const cs = api.leiCitacoesNoTexto("Segundo o art. 30 da Constituição do Estado de Pernambuco, e o art. 31 da CE/PE, e o art. 37 da Constituição Federal.");
    ok(cs.length === 3 && cs[0].rotulo === "Constituição do Estado de Pernambuco" && cs[1].rotulo === "CE/PE" && cs[2].rotulo === "Constituição Federal", "C5: rótulos: " + cs.map((c) => c.rotulo).join(" | "));
    ok(cs.length === 3 && !api.leiCasarRotulo(cs[0].rotulo) && !api.leiCasarRotulo(cs[1].rotulo) && nome(api.leiCasarRotulo(cs[2].rotulo)) === "cf", "C5: a citação da estadual abriu a CF");
  }

  /* C6 */
  {
    const { api, exec, fila } = preparar([CF, PE]);
    await exec("leis.ligar", { lei: "cf", disciplina: "Controle Externo", topico: T_EST });
    await exec("leis.ligar", { lei: "cf", disciplina: "Controle Externo", topico: "Controle na Constituição Federal" });
    await exec("leis.ligar", { lei: "pe", disciplina: "Controle Externo", topico: T_EST });
    await exec("leis.ligar", { lei: "cf", disciplina: "Direito Constitucional", topico: "Organização dos Poderes" });
    const L = fila.lista.slice(), p = (id, tr) => L.find((x) => x.dados.lei === id && tr.test(x.itens[0].onde));
    const ruim = p("cf", /Pernambuco/), boa = p("cf", /Federal/), est = p("pe", /Pernambuco/), semNome = p("cf", /Poderes/);
    ok(ruim && boa && est && semNome, "C6: as quatro propostas deviam existir: " + L.length);
    if (ruim && boa && est && semNome) {
      const r = await api.estAceitar([ruim.id, boa.id, est.id, semNome.id]);
      const k = (x) => api.leisDoTopico(x.itens[0].k).map((l) => l.id).join(",");
      ok(k(ruim) === "pe", "C6: no tópico da estadual ficou: " + k(ruim));
      ok(k(semNome) === "cf", "C6: a Federal foi barrada num tópico que não cita constituição nenhuma");
      ok(k(boa) === "cf", "C6: a ligação certa da Federal foi barrada: " + JSON.stringify(r.falhas));
    }
  }

  /* C7 */
  {
    const { api } = preparar([]);
    const i = api.leiIdentificar("CONSTITUIÇÃO DO ESTADO DE PERNAMBUCO\nPREÂMBULO\nNós, representantes do povo, nos termos da\nConstituição Federal, promulgamos esta Constituição.\n" + arts(30));
    ok(i && i.nome === "Constituição do Estado de Pernambuco" && i.especie === "Constituição" && !i.numero, "C7: a estadual colada virou: " + JSON.stringify(i));
    const b = api.leiIdentificar("Constituição do Estado da Bahia de 1989\n" + arts(5));
    ok(b && b.nome === "Constituição do Estado da Bahia" && b.ano === "1989", "C7: Bahia: " + JSON.stringify(b));
    const f = api.leiIdentificar(CF.texto);
    ok(f && f.curto === "CF/88", "C7: a Federal deixou de ser reconhecida");
    const l = api.leiIdentificar("LEI Nº 100, DE 2 DE JANEIRO DE 2001\nConstituição do Estado de Pernambuco, art. 5º, manda o seguinte\n" + arts(3));
    ok(l && l.especie === "Lei", "C7: lei que cita a estadual virou constituição: " + JSON.stringify(l));
  }
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
