/* =====================================================================
 * A PASSAGEM DE BASTÃO ENTRE EDITAIS (19.223.0)
 *
 * O RELATO: "o ISS Caruaru ocorreu ontem; contudo, na agenda da semana o edital continua como ativo e principal" — e
 * "crie uma estratégia de migração entre editais ativos depois que um edital passa". Com a agenda filtrada nos editais
 * em foco (os outros escondidos), o dia seguinte à prova mostrava TODOS os ativos em silêncio, e o topo seguia no que
 * passou; o diagnóstico dizia "na agenda" ao contrário.
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. a prova do edital em foco passou e nenhum visível ficou ativo: a agenda passa ao de prova MAIS PRÓXIMA (não a
 *      todos), o topo passa a ele, e o aviso diz de onde para onde, com a data e quantos dias faltam;
 *  P2. a passagem é uma vez por prova: redesenhar não troca de novo; "marcar o que caiu" abre o que passou sem desfazer;
 *  P3. "desfazer" devolve o filtro e o edital do topo; "ok" fecha o aviso;
 *  P4. sem filtro (todos visíveis): só o topo passa, ao ativo mais próximo; sem "ver todos";
 *  P5. o que passou fora de foco (escondido e não escolhido) não mexe em nada;
 *  P6. o sucessor: a prova datada mais próxima; sem data e pré-edital só na falta;
 *  P7. "na agenda" do diagnóstico é o que a agenda mostra.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const dia = (d) => { const x = new Date(Date.now() + d * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const txt = (nome, prova) => ["# " + nome + (prova ? " | prova: " + prova : "") + " | horas: 10", "@ Português :: 3", "+ Crase :: 2", "@ Direito Tributário :: 4", "+ Tributos :: 3"].join(NL);
  const montar = () => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    ["eac_ag_passagens", "eac_ag_editais_ocultos"].forEach((k) => api.loja.removeItem(k));
    const iss = api.edCriar("ISS Caruaru", txt("ISS Caruaru", dia(-1)));
    const sefaz = api.edCriar("SEFAZ Alagoas", txt("SEFAZ Alagoas", dia(20)));
    const tj = api.edCriar("TJ PB", txt("TJ PB", dia(55)));
    const rf = api.edCriar("Receita Federal", txt("Receita Federal", ""));
    return { api, iss, sefaz, tj, rf };
  };
  const atual = (api) => api.loja.getItem("eac_edital_atual");
  const ocultos = (api) => JSON.parse(api.loja.getItem("eac_ag_editais_ocultos") || "[]");

  /* P1 + P2 + P3 */
  {
    const { api, iss, sefaz, tj, rf } = montar();
    api.loja.setItem("eac_ag_editais_ocultos", JSON.stringify([String(sefaz.id), String(tj.id), String(rf.id)]));
    api.hubAbrirEdital(iss.id);
    ok(atual(api) === String(sefaz.id), "P1 o topo passou do ISS (prova ontem) para a SEFAZ (a mais próxima): " + atual(api));
    ok(ocultos(api).indexOf(String(sefaz.id)) < 0 && ocultos(api).indexOf(String(tj.id)) >= 0 && ocultos(api).indexOf(String(rf.id)) >= 0,
      "P1a a agenda passa a mostrar só a SEFAZ (os outros que você escondeu continuam escondidos), não todos: " + JSON.stringify(ocultos(api)));
    const na = api.hubEditaisNaVista().map((e) => e.nome);
    ok(na.length === 1 && na[0] === "SEFAZ Alagoas", "P1b na agenda: só a SEFAZ (era '4 de 4 editais'): " + na.join(", "));
    const av = api.$("hubPassagem");
    ok(av && /A prova do ISS Caruaru foi em/.test(av.textContent) && /o foco passou para SEFAZ Alagoas/.test(av.textContent) && /faltam 20 dias/.test(av.textContent),
      "P1c o aviso diz de onde, para onde e quanto falta: " + (av && av.textContent.slice(0, 200)));
    const P = api.hubPassagensLer();
    ok(P[iss.id] && P._ultima && P._ultima.para === String(sefaz.id), "P1d a passagem fica registrada");
    api.hubRender();
    ok(atual(api) === String(sefaz.id) && ocultos(api).indexOf(String(sefaz.id)) < 0, "P2 redesenhar não troca de novo");
    api.$("btnPassagemMarcar").onclick();
    ok(atual(api) === String(iss.id), "P2a 'marcar o que caiu' abre o ISS (e ele fica: a passagem já foi feita)");
    api.hubRender();
    ok(atual(api) === String(iss.id), "P2b reaberto por você, o ISS não é trocado de novo");
    /* desfazer (o aviso fechou com o 'marcar'; volta a mostrar para testar) */
    const Q = api.hubPassagensLer(); Q._ultima.mostrar = true; api.loja.setItem("eac_ag_passagens", JSON.stringify(Q));
    api.hubAbrirEdital(sefaz.id);
    api.$("hubPassagem") && api.$("btnPassagemDesfazer").onclick();
    ok(atual(api) === String(iss.id) && ocultos(api).indexOf(String(sefaz.id)) >= 0, "P3 'desfazer' devolve o filtro e o edital do topo");
    ok(!api.hubPassagensLer()._ultima.mostrar, "P3a e fecha o aviso");
  }

  /* P4: sem filtro */
  {
    const { api, iss, sefaz } = montar();
    api.hubAbrirEdital(iss.id);
    ok(atual(api) === String(sefaz.id) && ocultos(api).length === 0, "P4 sem filtro, só o topo passa (ao mais próximo); a agenda segue com todos os ativos");
    ok(!api.$("hubPassagem").querySelectorAll || !api.$("hubPassagem").querySelectorAll("[id=btnPassagemTodos]")[0], "P4a sem 'ver todos' (já são todos)");
  }

  /* P5: fora de foco */
  {
    const { api, iss, sefaz } = montar();
    api.loja.setItem("eac_ag_editais_ocultos", JSON.stringify([String(iss.id)]));
    api.hubAbrirEdital(sefaz.id);
    ok(atual(api) === String(sefaz.id) && JSON.stringify(ocultos(api)) === JSON.stringify([String(iss.id)]) && !api.hubPassagensLer()._ultima,
      "P5 o que passou escondido e sem estar no topo não mexe em nada");
  }

  /* P6: o sucessor */
  {
    const { api, sefaz, tj, rf } = montar();
    const pre = api.edCriar("Pré-edital X", ["# Pré-edital X | fase: pre | previsto: 2027-03..2027-06 | horas: 10", "@ Português :: 3", "+ Crase :: 2"].join(NL));
    ok(api.hubSucessor([rf, tj, sefaz, pre]).id === sefaz.id, "P6 a prova datada mais próxima vence");
    ok(api.hubSucessor([pre, rf]).id === rf.id, "P6a sem data vem antes do pré-edital");
    ok(api.hubSucessor([pre]).id === pre.id, "P6b o pré-edital só na falta");
  }

  /* P7: o diagnóstico */
  {
    const { api, iss, sefaz, tj, rf } = montar();
    api.loja.setItem("eac_ag_editais_ocultos", JSON.stringify([String(sefaz.id), String(tj.id), String(rf.id)]));
    const L = [];
    api.diagEditais(L);
    const linha = (nome) => L.find((x) => x.indexOf("· " + nome + " ") === 0) || "";
    ok(/na agenda: não/.test(linha("ISS Caruaru")) && /na agenda: sim/.test(linha("SEFAZ Alagoas")),
      "P7 'na agenda' é o que a agenda mostra (o ISS encerrado não está; a SEFAZ, no plano B, está): " + linha("ISS Caruaru") + " ‖ " + linha("SEFAZ Alagoas"));
    void iss;
  }
  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
