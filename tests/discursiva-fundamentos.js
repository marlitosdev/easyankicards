/* =====================================================================
 * DISCURSIVAS — OS FUNDAMENTOS DO ESPELHO E DO MODELO (19.159.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  F1. no leitor do tema, as citações de lei do espelho, da resposta modelo e do treino de esqueleto viram os links do
 *      resumo (com a lei achada pela biblioteca); a de julgado também; tocar abre a prévia do artigo;
 *  F2. "🃏 Cartão" num item do espelho abre o prompt de cartões com o item, os subitens, o trecho da resposta modelo
 *      que fala dele e a disciplina como etiqueta;
 *  F3. nas Leis do edital: os artigos citados nas discursivas entram nos cobrados da lei (quando ela já é medida por
 *      artigos, ou só aparece nas discursivas); a lei que o edital cobra inteira continua inteira; a lei citada que não
 *      está na biblioteca vira lacuna "citada em N discursiva(s)", sem tópico (incluir não liga a tópico falso);
 *  F4. a tela mostra os temas que citam a lei e abre o tema direto; disciplina fora do edital tem seção própria.
 *
 * (19.221.0) O QUE O EDITAL EXIGE — "evitar que o usuário saia incluindo leis citadas indiretamente em outros materiais"
 *  F6. cada lei diz como o edital a cobra: 📌 no edital (citada: número, sigla, nome ou artigo num tópico), 📎 provável
 *      pelo assunto ("Licitações" → Lei 14.133, com o trecho do edital) ou "não exigida" (só vínculo seu ou discursiva);
 *      nas que faltam, as que só uma discursiva cita ficam à parte ("Fora do edital"); o filtro "só as cobradas pelo
 *      edital" esconde as não exigidas e mantém as prováveis pelo assunto; a lacuna pelo assunto conta como do edital.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const daqui = (d) => { const x = new Date(Date.now() + d * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const arts = (k) => Array.from({ length: k }, (_, i) => "Art. " + (i + 1) + "º Texto do artigo " + (i + 1) + ".").join(NL);
  const ESP = [
    "Critérios de Conteúdo (Total 40,0 pontos):",
    "1. Poderes de fiscalização do auditor (20,0 pontos):",
    "* Explicar o art. 197 do CTN e o dever de prestar informações.",
    "2. Acesso a dados bancários (20,0 pontos):",
    "* Citar o art. 6º da LC 105/2001 e o art. 150, VI, da CF.",
    "Critérios de Desconto:",
    "* Erros de Língua Portuguesa: desconto de 0,5 ponto por erro.",
  ].join(NL);
  const MOD = [
    "A fiscalização tributária tem poderes amplos. Nos termos do art. 195 do CTN, não se aplicam disposições que limitem o direito de examinar livros. Os poderes do auditor de fiscalização incluem exigir informações.",
    "",
    "Quanto aos dados bancários, o art. 6º da LC 105/2001 autoriza o acesso pelas autoridades fiscais, como decidiu o STF no RE 601.314.",
  ].join(NL);

  const { api } = rodar();
  api.matIniciar(); api.edIniciar(); api.leiIniciar && api.leiIniciar();
  api.ledIniciar();
  const e = api.edCriar("ISS", ["# ISS | prova: " + daqui(15) + " | horas: 10",
    "# discursiva | pontos: 40 | objetiva: 60 | minimo: 50% | linhas: 25-30 | disciplinas: Sistema Tributário",
    "@ Sistema Tributário :: 5", "+ Fiscalização :: 5 :: Arts. 194 a 196 do CTN", "+ Imunidades :: 4 :: CF"].join(NL));
  const chF = api.matChave("Sistema Tributário", "Fiscalização");
  const ctn = api.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", texto: arts(220), topicos: [chF] });
  const cf = api.leiGuardar({ nome: "Constituição Federal", apelido: "CF", texto: arts(160), topicos: [] });
  const lef = api.leiGuardar({ nome: "Lei 6.830/1980 - LEF", texto: arts(8), topicos: [] });
  const p1 = api.dsPropostaAdicionar(e.id, { tema: "Fiscalização", disc: "Sistema Tributário", enunciado: "Disserte sobre a fiscalização.", espelho: ESP, modelo: MOD, fonte: "ia" });
  const p2 = api.dsPropostaAdicionar(e.id, { tema: "Execução fiscal", disc: "Sistema Tributário", enunciado: "Disserte.", espelho: "Abordar o art. 2º da Lei 6.830/80 (10 pts)", fonte: "ia" });
  const p3 = api.dsPropostaAdicionar(e.id, { tema: "Tema de outra matéria", disc: "Direito Financeiro", enunciado: "Disserte.", espelho: "Citar o art. 3º da Lei 6.830/80 (10 pts)", fonte: "ia" });
  api.loja.setItem("eac_ds_edital", e.id); api.loja.setItem("eac_ds_secao", "propostas");
  api.dsPropSel[e.id] = p1.id;
  api.dsRender();

  /* F1 */
  const links = (id, cls) => { const x = api.$(id); return x ? x.querySelectorAll("button").filter((b) => (b.className || "").indexOf(cls) >= 0) : []; };
  const le = links("dsEspTxt_" + p1.id, "qs-lei-link");
  ok(le.some((b) => /art\. 197/.test(b.textContent) && !/qs-lei-link-sem/.test(b.className)) && le.some((b) => /art\. 6º/.test(b.textContent) && /qs-lei-link-sem/.test(b.className)),
    "F1a o espelho: 'art. 197 do CTN' vira link com a lei; 'art. 6º da LC 105' (fora da biblioteca) vira link sem lei: " + le.map((b) => b.textContent + "|" + b.className).join(" ; "));
  const lm = links("dsModeloTxt_" + p1.id, "qs-lei-link");
  ok(lm.some((b) => /art\. 195/.test(b.textContent) && !/qs-lei-link-sem/.test(b.className)), "F1b a resposta modelo: 'art. 195 do CTN' vira link: " + lm.map((b) => b.textContent).join(" ; "));
  ok(links("dsModeloTxt_" + p1.id, "jur-cit-link").some((b) => /601\.314/.test(b.textContent)), "F1c o julgado citado no modelo (RE 601.314) vira link de julgado");
  ok(links("dsEsq_" + p1.id, "qs-lei-link").some((b) => /art\. 197/.test(b.textContent)), "F1d o treino de esqueleto também liga as citações dos subitens");
  le.filter((b) => /art\. 197/.test(b.textContent))[0].onclick({ stopPropagation() {} });
  ok(api.$("dlgLeiCitaPreview").open && /Texto do artigo 197/.test(api.$("leiCitaPreviewTexto").textContent), "F1e tocar abre a prévia do artigo citado: " + api.$("leiCitaPreviewTexto").textContent.slice(0, 200));
  api.$("dlgLeiCitaPreview").close();
  /* o tema que só nomeia o CTN: "o artigo 198" sem lei é do CTN; o balão fala da discursiva, não do resumo */
  const p4 = api.dsPropostaAdicionar(e.id, { tema: "Sigilo fiscal", disc: "Sistema Tributário", enunciado: "Disserte sobre o sigilo no CTN.", modelo: "O sigilo fiscal protege o contribuinte. Segundo o artigo 198, é vedada a divulgação das informações obtidas.", fonte: "ia" });
  api.dsPropSel[e.id] = p4.id;
  api.dsRender();
  const l4 = links("dsModeloTxt_" + p4.id, "qs-lei-link");
  ok(l4.length === 1 && !/qs-lei-link-sem/.test(l4[0].className) && /sem sair da discursiva/.test(l4[0].title) && /Código Tributário/.test(l4[0].title),
    "F1f a citação sem lei vai para a única lei que o tema nomeia (o CTN): " + l4.map((b) => b.className + " | " + b.title).join(" ; "));
  api.dsPropSel[e.id] = p1.id;
  api.dsRender();

  /* F2 */
  const E = api.dsEspelhoItens(ESP);
  ok(/art\. 195 do CTN/.test(api.dsItemTrechoModelo(p1, E.itens[0])) && /LC 105\/2001 autoriza/.test(api.dsItemTrechoModelo(p1, E.itens[1])), "F2a cada item acha o parágrafo do modelo que fala dele");
  /* o modelo num bloco só e comprido: ficam as frases do item, não o texto inteiro */
  const longo = Array.from({ length: 12 }, (_, k) => "Frase de enchimento número " + k + " sobre outro assunto qualquer.").join(" ")
    + " Os poderes do auditor de fiscalização incluem exigir informações, nos termos do art. 197 do CTN. " + Array.from({ length: 6 }, (_, k) => "Mais texto alheio " + k + " aqui.").join(" ");
  const tl = api.dsItemTrechoModelo({ modelo: longo }, E.itens[0]);
  ok(tl.length <= 700 && /Os poderes do auditor de fiscalização/.test(tl) && !/enchimento número 0/.test(tl), "F2d modelo comprido num bloco: só as frases do item (" + tl.length + "): " + tl.slice(0, 160));
  const vc = api.$("btnDsEsqCartao_" + p1.id + "_0");
  ok(!!vc, "F2b cada item do esqueleto tem '🃏 Cartão'");
  vc.onclick({ preventDefault() {} });
  const g = api.$("genTexto").value;
  ok(api.$("dlgGerar").open && /Discursiva — Fiscalização \(Sistema Tributário\)/.test(g) && /Item 1 do espelho \(20 pontos\): Poderes de fiscalização do auditor/.test(g)
    && /- Explicar o art\. 197 do CTN/.test(g) && /art\. 195 do CTN, não se aplicam/.test(g) && !/RE 601\.314/.test(g) && /\[tags sugeridas: sistema_tributário, discursiva\]/.test(g),
    "F2c o prompt de cartões leva o item, o subitem, o trecho do modelo dele (e não o do outro item) e a etiqueta: " + g.slice(-500));
  api.$("dlgGerar").close();

  /* F3 */
  const M = api.ledModelo(e.id);
  ok(M.leis[ctn.id].leit.cobrados.join() === "194,195,196,197", "F3a o CTN: os arts. 194 a 196 do edital + o 195 do modelo e o 197 do espelho: " + M.leis[ctn.id].leit.cobrados.join());
  ok(M.leis[cf.id].leit.modo === "lei", "F3b a CF, cobrada inteira no edital, continua inteira (o art. 150 do espelho não a encolhe)");
  const trib = M.disciplinas.filter((D) => D.nome === "Sistema Tributário")[0];
  const xL = trib && trib.lista.filter((x) => x.id === lef.id)[0];
  ok(xL && xL.ds.length === 1 && xL.ds[0].tema === "Execução fiscal" && xL.leit.modo === "cobrados" && xL.leit.cobrados.join() === "2" && !xL.topicos.length,
    "F3c a LEF, que só aparece numa discursiva da disciplina, entra nela com o artigo citado");
  const G = M.lacunas.filter((x) => x.chave === "lc:105")[0];
  ok(G && !G.topicos.length && G.ds.length === 1 && G.ds[0].tema === "Fiscalização" && G.nums.has("6") && G.disciplinas.join() === "Sistema Tributário",
    "F3d a LC 105 (fora da biblioteca) vira lacuna das discursivas, sem tópico: " + JSON.stringify(G && { t: G.topicos.length, ds: G.ds, d: G.disciplinas }));
  ok(!M.semLigacao.some((x) => x.id === lef.id), "F3e lei só das discursivas não entra em 'citadas sem ligação' (não há tópico para ligar)");
  const solta = M.disciplinas.filter((D) => D.soDs)[0];
  ok(solta && /fora do edital/.test(solta.nome) && solta.lista.some((x) => x.id === lef.id && x.ds[0].tema === "Tema de outra matéria"), "F3f o tema de disciplina fora do edital tem seção própria");

  /* F4 */
  api.ledAbrir(e.id);
  const corpo = api.$("ledCorpo").textContent;
  ok(/em 1 discursiva\(s\)/.test(corpo) && /Fiscalização · art/.test(corpo), "F4a o cartão da lei diz em quantas discursivas é citada e quais artigos");
  ok(/citada em 1 discursiva\(s\): Fiscalização/.test(api.$("ledLac").textContent), "F4b a lacuna diz em que discursiva foi citada");
  const bt = api.$("ledCorpo").querySelectorAll("button").filter((b) => /^btnLedDs_/.test(b.id) && b.id.indexOf(lef.id) >= 0 && b.id.indexOf(api.ledIdSeguro(p2.id)) >= 0)[0];
  ok(!!bt, "F4c cada tema tem 'abrir o tema'");
  if (bt) bt.onclick();
  ok(!api.$("dlgLeiBib").open && api.dsPropSel[e.id] === p2.id && api.loja.getItem("eac_ds_secao") === "propostas", "F4d abrir o tema fecha a tela e abre o leitor dele");
  void p3;

  /* F6: o que o edital exige */
  {
    const M6 = api.ledModelo(e.id);
    ok(M6.cobranca[ctn.id] && M6.cobranca[ctn.id].expresso.length && M6.cobranca[cf.id] && M6.cobranca[cf.id].expresso.indexOf("Imunidades") >= 0,
      "F6 o CTN (arts. do tópico) e a CF ('CF' no tópico) são cobrados expressamente: " + JSON.stringify([M6.cobranca[ctn.id], M6.cobranca[cf.id]]));
    ok(!M6.nominais.has(lef.id), "F6a a LEF, só de discursiva, não é exigida pelo edital");
    const G6 = M6.lacunas.find((x) => x.chave === "lc:105");
    ok(G6 && G6.noEdital === false, "F6b a LC 105 que falta, só citada numa discursiva, é 'fora do edital'");
    api.loja.removeItem("eac_lb_filtros");
    api.ledAbrir(e.id);
    const cartao = (id) => api.$("ledCorpo").querySelectorAll("div").filter((x) => /^ledLei_/.test(x.id || "") && x.id.slice(-id.length) === id)[0];
    const naTela = (id) => api.$("ledCorpo").querySelectorAll("[id=" + id + "]")[0] || null;
    const tags = (el) => (el ? el.querySelectorAll("span").filter((x) => /led-tag/.test(x.className || "")) : []);
    const cCtn = cartao(ctn.id), cLef = cartao(lef.id);
    ok(cCtn && tags(cCtn).some((x) => /led-tag-expresso/.test(x.className)) && !tags(cCtn).some((x) => /led-tag-fora/.test(x.className)), "F6c o CTN leva '📌 no edital'");
    const tf = cLef && tags(cLef).filter((x) => /led-tag-fora/.test(x.className))[0];
    ok(tf && tf.textContent === api.t("led_tag_nao_citada") && tf.title === api.t("led_tag_nao_citada_ds") && !tags(cLef).some((x) => x.textContent === api.t("led_nao_ligada")),
      "F6d a LEF leva 'não exigida no edital', diz que veio da discursiva, e não 'citada, sem tópico ligado'");
    ok(!!api.$("ledLacFora") && /Fora do edital · 1/.test(api.$("ledLacFora").textContent) && /\(0 do edital · 1 fora dele\)/.test(api.$("ledLac").textContent),
      "F6e nas que faltam, a LC 105 vai para 'Fora do edital', e o título diz a divisão: " + api.$("ledLac").textContent.slice(0, 120));
    /* (19.230.0) o "só as cobradas pelo edital" virou a fileira da COBRANÇA, com a contagem de cada tipo */
    const cob = (k) => api.$("leiBibCob").querySelectorAll("button").filter((b) => b.id === "btnLeiBibCob_" + k)[0];
    ok(cob("expresso") && /citadas no edital · 2/.test(cob("expresso").textContent) && /fora do edital · 1/.test(cob("fora").textContent) && cob("todas").getAttribute("aria-pressed") === "true",
      "F6f a cobrança conta cada tipo: " + api.$("leiBibCob").textContent);
    cob("expresso").onclick();
    ok(api.leiBibFiltrosAtuais().cob === "expresso" && !cartao(lef.id) && !!cartao(ctn.id) && !!naTela("ledLacFora") && /"cob":"expresso"/.test(api.loja.getItem("eac_lb_filtros")),
      "F6g 'citadas no edital' esconde a LEF e fica lembrado na pasta; nas Pendências a LC 105 continua à vista (lá não há filtro)");
    cob("todas").onclick();
    ok(api.leiBibFiltrosAtuais().cob === "todas" && !!cartao(lef.id), "F6h 'todas' traz tudo de volta");
    api.$("dlgLeiBib").close && api.$("dlgLeiBib").close();

    /* pelo assunto: "Licitações" sem citar a Lei 14.133 */
    const as = api.ledAssuntosNoTexto("Licitações: modalidades e dispensa. Processo administrativo fiscal.");
    ok(as.length === 1 && as[0].canon === "Lei 14.133/2021" && as[0].assunto === "Licitações", "F6i o assunto 'Licitações' aponta a Lei 14.133 (o processo administrativo FISCAL não é a Lei 9.784): " + JSON.stringify(as));
    ok(api.ledAssuntosDaDisciplina("Direito Constitucional").length === 1 && api.ledAssuntosDaDisciplina("Noções de Direito Administrativo").length === 0, "F6j a disciplina que é a própria lei");
    const e2 = api.edCriar("PREF", ["# PREF | prova: " + daqui(30) + " | horas: 10",
      "@ Direito Administrativo :: 5", "+ Licitações e contratos administrativos :: 5", "+ Improbidade administrativa :: 3", "+ Processo administrativo fiscal :: 2", "+ Atos administrativos :: 2",
      "@ Direito Constitucional :: 4", "+ Direitos fundamentais :: 4"].join(NL));
    const chAtos = api.matChave("Direito Administrativo", "Atos administrativos");
    const chDf = api.matChave("Direito Constitucional", "Direitos fundamentais");
    const l14 = api.leiGuardar({ nome: "Lei 14.133/2021 - Licitações e Contratos", texto: arts(10), topicos: [] });
    const lSol = api.leiGuardar({ nome: "Lei 9.999/2020 - Lei solta", texto: arts(5), topicos: [chAtos] });
    api.leiGuardar({ id: cf.id, topicos: [chDf] });
    const M7 = api.ledModelo(e2.id);
    const c14 = M7.cobranca[l14.id];
    ok(c14 && !c14.expresso.length && c14.assunto.length === 1 && c14.assunto[0].assunto === "Licitações" && c14.assunto[0].topico === "Licitações e contratos administrativos" && M7.nominais.has(l14.id),
      "F6k a Lei 14.133 da biblioteca é 'provável pelo assunto', com o trecho e o tópico: " + JSON.stringify(c14));
    ok(M7.disciplinas.some((D) => D.lista.some((x) => x.id === l14.id)) && M7.semLigacao.some((x) => x.id === l14.id), "F6l ela entra no tópico do assunto (e é oferecida para ligar)");
    const G8 = M7.lacunas.find((x) => /8\.429/.test(x.rotulo));
    ok(G8 && G8.noEdital === true && (G8.porAssunto || [])[0].assunto === "Improbidade administrativa" && api.ledOrigens(G8).indexOf("assunto") >= 0,
      "F6m a Lei 8.429 que falta vira lacuna 'provável pelo assunto' e conta como do edital: " + JSON.stringify(G8 && { r: G8.rotulo, a: G8.porAssunto, e: G8.noEdital }));
    ok(!M7.lacunas.some((x) => /9\.784/.test(x.rotulo)), "F6n 'Processo administrativo fiscal' não pede a Lei 9.784");
    const cCf = M7.cobranca[cf.id];
    ok(cCf && cCf.assunto.some((A) => A.disciplina === "Direito Constitucional" && !A.topico), "F6o a CF, ligada em Direito Constitucional, é provável pela disciplina");
    ok(!M7.nominais.has(lSol.id), "F6p a lei só ligada a um tópico, sem assunto nem citação, não é exigida");
    api.ledAbrir(e2.id);
    const c14el = cartao(l14.id);
    ok(c14el && tags(c14el).some((x) => /led-tag-assunto/.test(x.className)) && /O edital pede “Licitações” \(tópico Licitações e contratos administrativos/.test(c14el.textContent),
      "F6q o cartão diz '📎 provável pelo assunto' e mostra o trecho do edital");
    const cSol = cartao(lSol.id);
    ok(cSol && tags(cSol).some((x) => /led-tag-fora/.test(x.className) && x.title === api.t("led_tag_nao_citada_lig")), "F6r a lei só ligada diz 'não exigida', por vínculo seu");
    api.$("leiBibCob").querySelectorAll("button").filter((b) => b.id === "btnLeiBibCob_assunto")[0].onclick();
    ok(!!cartao(l14.id) && !cartao(lSol.id), "F6s 'prováveis pelo assunto' mostra a 14.133 e esconde a só ligada");
    api.leiBibLimparFiltros();
    api.loja.removeItem("eac_lb_filtros");
    api.$("dlgLeiBib").close && api.$("dlgLeiBib").close();
  }

  ["ds_esq_cartao", "ds_esq_cartao_tip", "ds_card_cab", "ds_card_enun", "ds_card_item", "ds_card_trecho", "led_em_ds", "led_ds_ver", "led_ds_abrir", "led_ds_disc", "led_lac_ds"].forEach((k) =>
    ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "F5 falta " + k + " em " + l); }));
  api.setLanguage("pt");

  falhas.quantas = n;
  return falhas;
}

module.exports = { testes };
