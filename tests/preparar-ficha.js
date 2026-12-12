/* =====================================================================
 * O "PREPARAR O TÓPICO" E A FICHA (19.269.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. os ramos que o preparar cria passam pela barreira da fase 1 (19.264.0): o que já é outro tópico do edital não vira
 *     ramo — nem no pedido (as regras e a lista dos outros tópicos vão nele), nem na conferência (dito, com o motivo),
 *     nem no gravar; o material que vinha para o ramo barrado fica no tópico em geral;
 *  2. quando o edital já enumera as partes do tópico, são elas que o pedido manda usar como ramos;
 *  3. na ficha, o botão diz o que cobre (o tópico inteiro, com quantos ramos) e, no tópico sem material (sem resumo,
 *     cartões nem questões), vira o caminho principal, em destaque; os botões de baixo são "um material por vez";
 *  4. fechar o preparar aberto pela ficha volta à ficha, no mesmo ramo, com os números relidos.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const J = (x) => JSON.stringify(x);
  const D = "Banco de Dados";
  const T1 = "Bancos de dados relacionais";
  const T3 = "Modelo Relacional e Álgebra Relacional, Linguagem SQL - DDL e DML, Modelagem Entidade-Relacionamento (DER/MER)";
  const TX = ["# T | prova: 2027-06-01 | horas: 12", "@ " + D + " :: 5", "+ " + T1 + " :: 5", "+ Normalização de Dados :: 3", "+ " + T3 + " :: 3"].join(NL);
  const montar = () => {
    const { api } = rodar();
    api.matIniciar(); api.qsUiIniciar(); api.edIniciar();
    const ed = api.edCriar("T", TX);
    api.hubAbrirEdital(ed.id);
    api.edRender();
    const ch = api.matChave(D, T1);
    const ctx = { disciplina: D, topico: T1, chave: ch, editalId: ed.id, concurso: "T", ramos: [] };
    return { a: api, ed, ch, ctx };
  };
  const RESP = [
    "[RAMOS]", "- Modelo Relacional", "- Normalização de Dados", "- Chaves e Integridade", "[/RAMOS]",
    "[QUESTOES]",
    "[QUESTAO]", "TIPO: CE", "RAMO: Normalização de Dados", "ENUNCIADO: A 3FN elimina dependências transitivas entre atributos não chave.", "GABARITO: C", "COMENTARIO: Definição da terceira forma normal.", "[/QUESTAO]",
    "[QUESTAO]", "TIPO: CE", "RAMO: Modelo Relacional", "ENUNCIADO: No modelo relacional, a relação é um conjunto de tuplas.", "GABARITO: C", "COMENTARIO: Definição de Codd.", "[/QUESTAO]",
    "[/QUESTOES]",
  ].join(NL);

  /* ---- 1 e 2: o pedido ---- */
  {
    const { a, ed, ctx } = montar();
    const r1 = a.prepRamosParaPedido(ctx);
    ok(r1.partes.length === 0 && r1.outros.indexOf("Normalização de Dados") >= 0 && r1.outros.indexOf(T1) < 0, "P1 tópico sem partes no edital: nada a usar, e os outros tópicos da disciplina vão para o pedido: " + J(r1));
    a.prepAbrir(ctx);
    const ped = a.prepMontarPedido(false);
    ok(/ainda não foi dividido/.test(ped) && /Nenhum ramo pode ser outro tópico do edital/.test(ped) && /Normalização de Dados/.test(ped) && /use as palavras do edital/.test(ped) && /\[RAMOS\]/.test(ped),
      "P1a o pedido traz as regras do editor de ramos: as palavras do edital e nenhum ramo que já é tópico (com a lista)");
    const ctx3 = Object.assign({}, ctx, { topico: T3, chave: a.matChave(D, T3) });
    const r3 = a.prepRamosParaPedido(ctx3);
    ok(r3.partes.length >= 3 && r3.partes.every((p) => typeof p === "string" && p), "P2 o edital enumera as partes do tópico: " + J(r3.partes));
    a.$("dlgPreparar").close();
    a.prepAbrir(ctx3);
    const ped3 = a.prepMontarPedido(false);
    ok(/o próprio edital enumera as partes/.test(ped3) && r3.partes.every((p) => ped3.indexOf("- " + p) >= 0) && !/ainda não foi dividido\. Divida-o/.test(ped3),
      "P2a o pedido manda usar EXATAMENTE as partes do edital como ramos");
    const comRamos = a.prepRamosParaPedido(Object.assign({}, ctx, { ramos: [{ id: "x", nome: "X" }] }));
    ok(comRamos.partes.length === 0 && comRamos.outros.length === 0, "P2b tópico que já tem ramos: nada muda no pedido");
    ok(ed.id && ctx.editalId === ed.id, "P0 o edital do teste existe");
  }

  /* ---- 1: a conferência e o gravar ---- */
  {
    const { a, ed, ch, ctx } = montar();
    const l = a.prepLerResposta(RESP, ctx, { questoes: true });
    ok(J(l.ramosNovos.map((r) => r.nome)) === J(["Modelo Relacional", "Chaves e Integridade"]) && l.ramosBarrados.length === 1 && l.ramosBarrados[0].nome === "Normalização de Dados" && l.ramosBarrados[0].topico === "Normalização de Dados",
      "B1 o ramo que já é outro tópico é barrado na leitura: " + J(l.ramosNovos) + " · " + J(l.ramosBarrados));
    const qN = l.questoes.achados.find((q) => /3FN/.test(q.enunciado || q.texto || J(q)));
    const qM = l.questoes.achados.find((q) => /tuplas/.test(q.enunciado || q.texto || J(q)));
    ok(qN && !qN.ramo && qM && qM.ramo === a.edRamoId("Modelo Relacional"), "B1a a questão do ramo barrado fica no tópico em geral; a outra aponta para o ramo novo");
    ok(l.cobertura.length === 2 && l.cobertura.every((c) => c.nome !== "Normalização de Dados"), "B1b a cobertura só tem os ramos que vão entrar");
    const semEd = a.prepLerResposta(RESP, Object.assign({}, ctx, { editalId: "" }), { questoes: true });
    ok(semEd.ramosNovos.length === 3 && semEd.ramosBarrados.length === 0, "B1c sem edital não há o que comparar: nada é barrado (e o gravar não cria ramos)");
    /* a tela da conferência */
    a.prepAbrir(ctx);
    a.$("prepResposta").value = RESP;
    a.prepConferir();
    const av = a.$("prepConf").querySelectorAll(".prep-barrados")[0];
    ok(av && /Normalização de Dados/.test(av.textContent) && /já é o tópico/.test(av.textContent) && /fica no tópico em geral/.test(av.textContent),
      "B2 a conferência diz o que foi barrado, com o motivo e o destino do material: " + (av ? av.textContent : "(sem aviso)"));
    /* o gravar */
    const rec = a.prepGravar(l, ctx, {});
    ok(rec.ramos === 2, "B3 o gravar cria só os 2 ramos que passaram: " + rec.ramos);
    const edT = a.editaisLista().find((e) => e.id === ed.id);
    const nomesT1 = a.edRamosDoTopico(edT.texto, D, T1).map((r) => r.nome);
    ok(J(nomesT1) === J(["Modelo Relacional", "Chaves e Integridade"]), "B3a no texto do edital, o tópico ganhou só os ramos que passaram: " + J(nomesT1));
    const qs = a.qsTodas().filter((q) => q.chave === ch);
    ok(qs.length === 2 && qs.some((q) => !q.ramo) && qs.some((q) => q.ramo === a.edRamoId("Modelo Relacional")), "B3c as duas questões gravadas: uma no ramo, a do barrado no tópico em geral");
    /* a barreira de novo no gravar: uma leitura que traga o barrado não o cria */
    const forcado = Object.assign({}, l, { ramosNovos: [{ id: a.edRamoId("Normalização de Dados"), nome: "Normalização de Dados", nota: "", novo: true }], questoes: { achados: [], ignoradas: [] }, resumo: null, cartoes: { cartoes: [], avisos: [], repetidos: 0 } });
    const ctx3 = Object.assign({}, ctx, { topico: T3, chave: a.matChave(D, T3) });
    const rec2 = a.prepGravar(forcado, ctx3, {});
    ok(rec2.ramos === 0, "B4 o gravar também barra (o ramo que é outro tópico não entra nem forçado)");
    ok(a.prepFiltrarRamosNovos(ctx, [{ nome: "Normalização de Dados" }, { nome: "Outra coisa" }]).fica.length === 1, "B4a o filtro sozinho");
  }

  /* ---- 3: a ficha ---- */
  {
    const { a, ch, ctx } = montar();
    const rs = [{ id: "r1", nome: "Modelo Relacional" }, { id: "r2", nome: "Linguagem SQL" }, { id: "r3", nome: "Chaves" }];
    a.matAbrirFicha({ disciplina: D, topico: T1, chave: ch }, { ramos: rs, editalId: ctx.editalId });
    const caixa = a.$("matFichaPrep");
    ok(caixa && caixa.classList.contains("destaque") && a.$("matFichaPrepTit").hidden === false && /ainda não tem material/.test(a.$("matFichaPrepTit").textContent),
      "F1 tópico sem material: o preparar em destaque, com o título");
    ok(/tópico inteiro \(3 ramos\)/.test(a.$("btnMatFichaPreparar").textContent) && /3 ramos/.test(a.$("matFichaPrepTxt").textContent),
      "F1a o botão diz o que cobre: " + a.$("btnMatFichaPreparar").textContent);
    ok(a.$("matFichaLista").querySelectorAll(".mat-ficha-um-por-vez").length === 1, "F1b os botões de baixo são 'um material por vez'");
    a.matFichaEscolher("r2");
    ok(/não só «Linguagem SQL»/.test(a.$("btnMatFichaPreparar").title) && /só este ramo \(«Linguagem SQL»\)/.test(a.$("matFichaLista").querySelectorAll(".mat-ficha-um-por-vez")[0].textContent),
      "F2 num ramo, o balão avisa que cobre os 3 ramos, não só ele: " + a.$("btnMatFichaPreparar").title);
    a.$("dlgMatFicha").close();
    a.matGravar(ch, "## Ramo — Modelo Relacional\nTexto do resumo.", { disciplina: D, topico: T1 });
    a.matAbrirFicha(Object.assign({ disciplina: D, topico: T1, chave: ch }, a.matObter(ch)), { ramos: rs, editalId: ctx.editalId });
    ok(!caixa.classList.contains("destaque") && a.$("matFichaPrepTit").hidden === true && a.$("matFichaLista").querySelectorAll(".mat-ficha-um-por-vez").length === 0,
      "F3 com material, a ficha fica como era (sem destaque)");
    ok(/\(3 ramos\)/.test(a.$("btnMatFichaPreparar").textContent), "F3a o botão continua dizendo o que cobre");
    a.$("dlgMatFicha").close();
    const ch2 = a.matChave(D, "Outro");
    a.matAbrirFicha({ disciplina: D, topico: "Outro", chave: ch2 }, { ramos: [], editalId: ctx.editalId });
    ok(/a IA divide em ramos/.test(a.$("btnMatFichaPreparar").textContent), "F4 sem ramos, o botão diz que a IA divide: " + a.$("btnMatFichaPreparar").textContent);
    a.$("dlgMatFicha").close();
    a.matAbrirFicha({ disciplina: D, topico: "Outro", chave: ch2 }, { ramos: [{ id: "u", nome: "Único" }], editalId: ctx.editalId });
    ok(/\(1 ramo\)/.test(a.$("btnMatFichaPreparar").textContent), "F4a um ramo só, no singular");
  }

  /* ---- 4: a volta à ficha ---- */
  {
    const { a, ch, ctx } = montar();
    const rs = [{ id: "r1", nome: "Modelo Relacional" }, { id: "r2", nome: "Linguagem SQL" }];
    const fechar = () => { const d = a.$("dlgPreparar"); d.close(); ((d._ouv || {}).close || []).forEach((f) => f()); };
    ok(((a.$("dlgPreparar")._ouv || {}).close || []).length === 1, "V0 o fechar do preparar está ligado (uma vez só)");
    a.matAbrirFicha({ disciplina: D, topico: T1, chave: ch }, { ramos: rs, editalId: ctx.editalId });
    a.matFichaEscolher("r2");
    a.$("btnMatFichaPreparar").onclick();
    ok(a.$("dlgMatFicha").open === false && a.$("dlgPreparar").open === true && a.prepVoltaAtual() && a.prepVoltaAtual().opc.ramo === "r2", "V1 o preparar abre (a ficha fecha) e a volta fica anotada no ramo escolhido");
    a.matGravar(ch, "Resumo novo do tópico.", { disciplina: D, topico: T1 });
    fechar();
    ok(a.$("dlgMatFicha").open === true && a.matFichaEscopoAtual() === "r2" && !a.prepVoltaAtual(), "V2 fechar o preparar volta à ficha, no mesmo ramo");
    ok(!a.$("matFichaPrep").classList.contains("destaque"), "V2a com os números relidos: o resumo gravado tira o destaque de tópico vazio");
    /* outra janela por cima: a ficha não abre por baixo */
    a.$("btnMatFichaPreparar").onclick();
    a.abrirModal("dlgQsCriar");
    fechar();
    ok(a.$("dlgMatFicha").open === false, "V3 com outra janela aberta, a ficha não reabre por baixo dela");
    a.$("dlgQsCriar").close();
    /* aberto sem a ficha: fechar não abre ficha nenhuma */
    a.prepAbrir(ctx);
    fechar();
    ok(a.$("dlgMatFicha").open === false, "V4 o preparar aberto fora da ficha não abre a ficha ao fechar");
  }

  /* ---- os textos ---- */
  {
    const { api: a } = rodar();
    ["prep_btn_n", "prep_btn_1", "prep_btn_sem_ramos", "prep_btn_tip_ramo", "prep_btn_tip_sem_ramos", "prep_ficha_vazio_tit", "prep_ficha_vazio_txt", "prep_ficha_vazio_txt_sem",
      "prep_p_ramos_edital", "prep_p_ramos_regras", "prep_c_barrados_material", "mat_ficha_um_por_vez", "mat_ficha_um_por_vez_ramo"].forEach((k) =>
      ["pt", "en"].forEach((lg) => { a.setLanguage(lg); ok(a.t(k) && a.t(k) !== k, "I1 falta " + k + " em " + lg); }));
    a.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes };
