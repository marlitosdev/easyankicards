/* =====================================================================
 * O JULGADO CITADO VIRA LINK (v18.33.0)
 *
 * O pedido, com print: "(Súmula 430 do STJ)" no resumo era texto morto.
 * Agora a citação de julgado — súmula, súmula vinculante, tema, processo —
 * vira link no resumo, nos cartões e no comentário das questões; tocar abre
 * a prévia do julgado guardado; sem julgado, "Criar agora" abre a gaveta já
 * com a identidade, e ao guardar o link passa a achá-lo sozinho.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const DISC = "Direito Tributário", TOP = "Responsabilidade tributária";
  const cls = (b) => String((b && b.className) || "");
  const guardar = (api, dados, disciplina, topico) => {
    const j = api.jurGravar(Object.assign({ tese: "tese qualquer" }, dados));
    if (disciplina) api.jurLigar(j.id, api.matChave(disciplina, topico), disciplina, topico);
    return api.jurDe(j.id);
  };

  /* J1: o leitor reconhece as formas de citar */
  {
    const { api } = rodar();
    const ler = (s) => api.jurCitacoesNoTexto(s).map((c) => [c.texto, c.classe, c.numero, c.tribunal].join("|"));
    const a = ler("O mero inadimplemento não gera (Súmula 430 do STJ). Presume-se (Súmula 435 do STJ).");
    ok(a.join(" ; ") === "Súmula 430 do STJ|Súmula|430|STJ ; Súmula 435 do STJ|Súmula|435|STJ",
      "J1 súmulas do STJ, sem levar o parêntese de fora: " + a.join(" ; "));
    const b = ler("RE 574.706 (Tema 69 da Repercussão Geral); REsp 1.101.728/SP; ADI 5835 e ADPF 499; Tema 981 do STJ.");
    ok(b.join(" ; ") === "RE 574.706|RE|574.706|STF ; Tema 69 da Repercussão Geral|Tema|69|STF ; REsp 1.101.728/SP|REsp|1.101.728|STJ ; ADI 5835|ADI|5835|STF ; ADPF 499|ADPF|499|STF ; Tema 981 do STJ|Tema|981|STJ",
      "J1a processos, tema e tribunal pela classe: " + b.join(" ; "));
    const c = ler("Súmula Vinculante 8, SV 31, Súmula 7/STJ, Súmula 435 (STJ), AgRg no REsp 123456/RS do STJ, Tema Repetitivo 1.");
    ok(c.join(" ; ") === "Súmula Vinculante 8|Súmula Vinculante|8|STF ; SV 31|Súmula Vinculante|31|STF ; Súmula 7/STJ|Súmula|7|STJ ; Súmula 435 (STJ)|Súmula|435|STJ ; AgRg no REsp 123456/RS do STJ|AgRg no REsp|123456|STJ ; Tema Repetitivo 1|Tema|1|STJ",
      "J1b vinculante, '/STJ', '(STJ)', classe composta e tema repetitivo: " + c.join(" ; "));
    ok(ler("No RE do contribuinte, o MS foi negado; o tema de casa; HC 1; re 574706.").length === 0,
      "J1c sem número de processo (ou minúsculo) não é citação: " + ler("No RE do contribuinte, o MS foi negado; o tema de casa; HC 1; re 574706.").join(" ; "));
    const s = "x (Súmula 430 do STJ) y";
    const c0 = api.jurCitacoesNoTexto(s)[0];
    ok(c0 && s.slice(c0.ini, c0.fim) === c0.texto, "J1d as posições não batem com o texto");
  }

  /* J2: achar o julgado guardado */
  {
    const { api } = rodar();
    api.matIniciar();
    const s430 = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "O inadimplemento da obrigação tributária pela sociedade não gera, por si só, a responsabilidade solidária do sócio-gerente." }, DISC, TOP);
    const re = guardar(api, { tribunal: "STF", classe: "RE", numero: "574706", tese: "O ICMS não compõe a base de cálculo do PIS e da COFINS (Tema 69)." }, DISC, "Outro");
    const resp = guardar(api, { tribunal: "STJ", classe: "REsp", numero: "1101728", tese: "redirecionamento" });
    const achar = (txt, ch) => api.jurAcharCitado(api.jurCitacoesNoTexto(txt)[0], null, ch);
    ok((achar("Súmula 430 do STJ").julgado || {}).id === s430.id, "J2 a Súmula 430 do STJ guardada não foi achada");
    ok(!achar("Súmula 430 do STF").julgado, "J2a tribunal diferente achou o julgado do STJ");
    ok((achar("Súmula 430").julgado || {}).id === s430.id, "J2b sem tribunal escrito, o único guardado devia ser achado");
    ok((achar("Tema 69 da Repercussão Geral").julgado || {}).id === re.id, "J2c o tema devia achar o RE que diz 'Tema 69'");
    ok((achar("REsp 1.101.728/SP").julgado || {}).id === resp.id, "J2d os pontos e a UF do número atrapalharam a busca");
    ok(!achar("Súmula 435 do STJ").julgado && !achar("Súmula 435 do STJ").ambiguos, "J2e julgado não guardado devia dar 'não achado'");
    const s7a = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "7", tese: "reexame de prova" }, DISC, TOP);
    guardar(api, { tribunal: "STF", classe: "Súmula", numero: "7", tese: "outra" }, DISC, "Outro");
    const amb = achar("Súmula 7");
    ok(!amb.julgado && amb.ambiguos && amb.ambiguos.length === 2, "J2f duas súmulas 7 (STJ e STF) sem tribunal na citação deviam dar dúvida");
    ok((achar("Súmula 7", api.matChave(DISC, TOP)).julgado || {}).id === s7a.id, "J2g na dúvida, a do tópico devia vencer");
  }

  /* J3-J6: o resumo — link, prévia, criar agora e o link que passa a achar */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({ id: "lei_ctn", nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", especie: "Lei", numero: "5.172",
      texto: "Art. 135. São pessoalmente responsáveis os diretores." });
    api.leiLigar("lei_ctn", ch);
    const s430 = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "O inadimplemento não gera, por si só, a responsabilidade do sócio-gerente.", resumo: "Precisa de dolo ou infração.", texto: "EMENTA longa…" }, DISC, TOP);
    const TXT = "* O mero inadimplemento não gera responsabilidade (Súmula 430 do STJ), salvo o art. 135 do CTN.\n* Presume-se dissolvida irregularmente (Súmula 435 do STJ).";
    api.matGravar(ch, TXT, { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    const jl = () => api.$("matLeitura").querySelectorAll("button.jur-cit-link");
    const ls = jl();
    ok(ls.length === 2 && ls[0].textContent === "Súmula 430 do STJ" && ls[1].textContent === "Súmula 435 do STJ", "J3 as súmulas do resumo não viraram links: " + ls.map((b) => b.textContent).join(" | "));
    ok(!/jur-cit-sem/.test(cls(ls[0])) && /jur-cit-sem/.test(cls(ls[1])), "J3a a guardada e a não guardada deviam se distinguir antes do toque");
    ok(api.$("matLeitura").querySelectorAll("button.mat-lei-link").length === 1, "J3b a citação de lei deixou de ser link ao lado das súmulas");
    ok(/Súmula 430 do STJ\), salvo o art\. 135 do CTN/.test(api.$("matLeitura").textContent || ""), "J3c o texto na tela mudou");
    ls[0].onclick({ stopPropagation() {} });
    ok(api.$("dlgJurCitaPreview").open === true, "J4 tocar na súmula guardada não abriu a prévia");
    ok(/sócio-gerente/.test(api.$("jurCitaCorpo").textContent || "") && /dolo/.test(api.$("jurCitaCorpo").textContent || ""), "J4a a prévia não mostra a tese e o resumo");
    ok(/STJ · Súmula 430/.test(api.$("jurCitaMeta").textContent || ""), "J4b a prévia não diz qual julgado é: " + api.$("jurCitaMeta").textContent);
    ok(api.$("btnJurCitaCriar").hidden && !api.$("btnJurCitaAbrir").hidden, "J4c julgado guardado: 'abrir na gaveta' sim, 'criar' não");
    ok(api.$("dlgMaterial").open === true, "J4d a prévia fechou o resumo");
    api.$("btnJurCitaAbrir").onclick();
    /* (v19.22.0) abrir é para LER: a gaveta em leitura, com o julgado em destaque (editar é passo à parte) */
    const card = api.$("jurItem_" + s430.id);
    ok(api.$("dlgJuris").open === true && card && /jur-foco/.test(card.className) && /aberto/.test(card.textContent || "") && /sócio-gerente/.test(card.textContent || "") && api.$("jurForm").hidden === true,
      "J4e 'abrir na gaveta' devia abrir a gaveta em leitura, com este julgado em destaque (fixo) na lista");
    api.$("dlgJuris").close(); api.jurVoltarPara();
    /* a não guardada: criar agora */
    jl()[1].onclick({ stopPropagation() {} });
    ok(/ainda não está entre os seus julgados/.test(api.$("jurCitaCorpo").textContent || "") && !api.$("btnJurCitaCriar").hidden,
      "J5 a súmula não guardada devia oferecer 'Criar agora'");
    api.$("btnJurCitaCriar").onclick();
    /* (v18.35.0) "Criar agora" cria NA PRÉVIA; a gaveta completa fica como opção */
    ok(!api.$("jurCitaNovo").hidden && !api.$("btnJurCitaGaveta").hidden, "J5x 'Criar agora' devia abrir os passos dentro da prévia");
    api.$("btnJurCitaGaveta").onclick();
    ok(!api.$("dlgJurCitaPreview").open && api.$("dlgJuris").open === true, "J5a 'usar a gaveta completa' não abriu a gaveta");
    ok(api.$("jurTribunal").value === "STJ" && api.$("jurClasse").value === "Súmula" && api.$("jurNumero").value === "435",
      "J5b a gaveta não veio com a identidade: " + [api.$("jurTribunal").value, api.$("jurClasse").value, api.$("jurNumero").value].join("|"));
    ok(api.$("jurMetaCampos").hidden === false && /vieram da citação “Súmula 435 do STJ”/.test(api.$("jurColarAviso").textContent || ""),
      "J5c a identidade preenchida devia ficar à vista, com o aviso de onde veio");
    /* guarda (como a gaveta guardaria) e fecha: o link passa a achar */
    guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "435", tese: "Presume-se dissolvida irregularmente a empresa…" }, DISC, TOP);
    api.$("dlgJuris").close(); api.jurVoltarPara();
    ok(jl().length === 2 && !/jur-cit-sem/.test(cls(jl()[1])), "J6 depois de criar, a citação devia achar o julgado sozinha");
  }

  /* J7: na questão e no cartão */
  {
    const { api } = rodar();
    api.matIniciar();
    guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "não gera responsabilidade" }, DISC, TOP);
    const q = { disciplina: DISC, topico: TOP, comentario: "Errado: o inadimplemento não basta (Súmula 430 do STJ)." };
    const el = api.document.createElement("div");
    api.qsUiComentario(el, q);
    const b = el.querySelectorAll("button.jur-cit-link")[0];
    ok(!!b && !/jur-cit-sem/.test(cls(b)) && el.textContent === q.comentario, "J7 no comentário da questão a súmula não virou link (ou o texto mudou)");
    b.onclick({ stopPropagation() {} });
    ok(api.$("dlgJurCitaPreview").open === true && /não gera responsabilidade/.test(api.$("jurCitaCorpo").textContent || ""), "J7a a súmula da questão não abriu a prévia");
    api.$("dlgJurCitaPreview").close();
    const sem = api.document.createElement("div");
    api.qsUiComentario(sem, { disciplina: DISC, topico: TOP, comentario: "Sem citação nenhuma aqui." });
    ok(sem.textContent === "Sem citação nenhuma aqui." && sem.querySelectorAll("button").length === 0, "J7b comentário sem citação ganhou botão");
    /* o trecho que a PESSOA ligou à lei vence: a súmula dentro dele não vira um segundo link por cima */
    api.leiIniciar();
    api.leiGuardar({ id: "lei_x", nome: "Lei X", texto: "Art. 1º Um." });
    api.citVinculoSalvar({ trecho: "regra da Súmula 430 do STJ", leiId: "lei_x", artigos: [{ num: "1", numCru: "1" }] });
    const vv = api.document.createElement("div");
    vv.append(api.document.createTextNode("Veja a regra da Súmula 430 do STJ aqui."));
    api.citLigarEm(vv, { disciplina: DISC, topico: TOP, onde: "resumo" });
    ok(vv.querySelectorAll("button.jur-cit-link").length === 0 && vv.querySelectorAll("button.qs-lei-link-perm").length === 1,
      "J7e o vínculo fixado pela pessoa devia vencer a súmula de dentro dele (sem dois links sobrepostos)");
    const card = api.document.createElement("div");
    card.append(api.document.createTextNode("Responde? Não (Súmula 430 do STJ)."));
    api.citLigarEm(card, { disciplina: DISC, topico: TOP, onde: "cartao" });
    const cb = card.querySelectorAll("button.jur-cit-link")[0];
    ok(!!cb && /car-jur-link/.test(cls(cb)), "J7c no cartão a súmula não virou link (com a cor do cartão)");
    /* cartão sem tópico (bancada): mostra, mas não oferece criar */
    api.jurCitPreviewAbrir(api.jurCitacoesNoTexto("Súmula 999 do STJ")[0], { julgado: null }, { onde: "cartao" });
    ok(api.$("btnJurCitaCriar").hidden && /não é de um tópico/.test(api.$("jurCitaCorpo").textContent || ""), "J7d sem tópico, 'criar' não devia aparecer");
  }

  /* =================================================================
   * L1 (v18.34.0): DESLIGAR, RELIGAR E LIGAR A OUTRO
   * ================================================================= */
  {
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({ id: "lei_ctn", nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", especie: "Lei", numero: "5.172",
      texto: "Art. 134. Respondem solidariamente.\nArt. 135. São pessoalmente responsáveis os diretores." });
    api.leiLigar("lei_ctn", ch);
    const s430 = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "inadimplemento não basta" }, DISC, TOP);
    const s435 = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "435", tese: "dissolução irregular presume" }, DISC, TOP);
    const TXT = "* Os diretores (art. 135 do CTN) e as pessoas do art. 134 do CTN.\n* Não basta o inadimplemento (Súmula 430 do STJ).";
    api.matGravar(ch, TXT, { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    const leis = () => api.$("matLeitura").querySelectorAll("button.mat-lei-link");
    const juls = () => api.$("matLeitura").querySelectorAll("button.jur-cit-link");
    /* L1: desligar um link de lei */
    leis().filter((b) => b.textContent === "art. 134 do CTN")[0].onclick({ stopPropagation() {} });
    ok(!api.$("btnLeiCitaDesligar").hidden && !api.$("btnLeiCitaOutro").hidden, "L1 a prévia da lei (vinda do resumo) devia oferecer desligar e ligar a outro");
    api.$("btnLeiCitaDesligar").onclick();
    ok(!api.$("dlgLeiCitaPreview").open, "L1a desligar devia fechar a prévia");
    ok(leis().length === 1 && leis()[0].textContent === "art. 135 do CTN", "L1b o link desligado continua no resumo: " + leis().map((b) => b.textContent).join(" | "));
    ok(/as pessoas do art\. 134 do CTN\./.test(api.$("matLeitura").textContent || ""), "L1c desligar mudou o texto");
    const neg = api.citVinculosLer().filter((v) => v.nenhum)[0];
    ok(neg && neg.chave === ch && neg.trecho === "art. 134 do CTN", "L1d o desligado devia ficar guardado só neste tópico: " + JSON.stringify(neg));
    /* em outro tópico o mesmo trecho continua link */
    const el = api.document.createElement("div");
    api.qsUiComentario(el, { disciplina: DISC, topico: "Outro", comentario: "Ver o art. 134 do CTN." });
    ok(el.querySelectorAll("button.qs-lei-link").length === 1, "L1e o desligado vazou para outro tópico");
    /* L2: religar pela lista de vínculos */
    api.matVinculosAbrir("");
    const rel = api.$("qsVincLista").querySelectorAll("button").filter((b) => /^btnQsVincReligar_/.test(b.id || ""))[0];
    ok(!!rel && /desligado/.test(api.$("qsVincLista").textContent || ""), "L2 a lista de vínculos devia mostrar o desligado com 'religar'");
    rel.onclick();
    ok(leis().length === 2 && api.citVinculosLer().filter((v) => v.nenhum).length === 0, "L2a religar não trouxe o link de volta");
    api.$("dlgQsVinc").close();
    /* L3: ligar a outro (lei) — abre a escolha já com o trecho, e o novo vínculo troca o automático */
    leis().filter((b) => b.textContent === "art. 134 do CTN")[0].onclick({ stopPropagation() {} });
    api.$("btnLeiCitaOutro").onclick();
    ok(api.$("dlgQsVincEsc").open === true && /art\. 134 do CTN/.test(api.$("qsVincEscTrecho").textContent || "") && api.$("qsVincArts").value === "134",
      "L3 'ligar a outro…' não abriu a escolha com o trecho: " + api.$("qsVincArts").value);
    api.$("qsVincLei").value = "lei_ctn"; api.$("qsVincArts").value = "135"; api.$("qsVincArts").oninput();
    api.$("btnQsVincEscOk").onclick();
    const l134 = leis().filter((b) => b.textContent === "art. 134 do CTN")[0];
    ok(!!l134 && /qs-lei-link-perm/.test(cls(l134)), "L3a o trecho devia passar a levar ao novo destino (vínculo fixo)");
    /* L4: desligar um link de julgado */
    juls()[0].onclick({ stopPropagation() {} });
    ok(!api.$("btnJurCitaDesligar").hidden && !api.$("btnJurCitaOutro").hidden, "L4 a prévia do julgado devia oferecer desligar e ligar a outro");
    api.$("btnJurCitaDesligar").onclick();
    ok(juls().length === 0 && /Súmula 430 do STJ/.test(api.$("matLeitura").textContent || ""), "L4a o link de julgado desligado continua (ou o texto sumiu)");
    api.matVinculosAbrir("");
    const relJ = api.$("qsVincLista").querySelectorAll("button").filter((b) => /^btnQsVincReligar_/.test(b.id || ""))[0];
    ok(!!relJ && /julgado desligado/.test(api.$("qsVincLista").textContent || ""), "L4b a lista devia mostrar o julgado desligado");
    relJ.onclick();
    ok(juls().length === 1, "L4c religar o julgado não trouxe o link");
    api.$("dlgQsVinc").close();
    /* L5: ligar a outro julgado — a citação passa a abrir o escolhido */
    juls()[0].onclick({ stopPropagation() {} });
    api.$("btnJurCitaOutro").onclick();
    ok(api.$("dlgJurEscolher").open === true && /Súmula 430 do STJ/.test(api.$("jurEscTrecho").textContent || ""), "L5 'ligar a outro julgado' não abriu a escolha com o trecho");
    const ops = api.$("jurEscLista").querySelectorAll("button.jur-cita-opcao");
    ok(ops.length === 2 && ops.every((b) => /★/.test(b.textContent || "")), "L5a a lista devia trazer os julgados do tópico (★): " + ops.map((b) => b.textContent).join(" | "));
    api.$("btnJurEscOk").onclick();
    ok(api.$("dlgJurEscolher").open === true && /Escolha um julgado/.test(api.$("jurEscAviso").textContent || ""), "L5b ligar sem escolher não pode gravar");
    ops.filter((b) => /435/.test(b.textContent || ""))[0].onclick();
    ok(/dissolução irregular/.test(api.$("jurEscPrev").textContent || ""), "L5c escolher devia mostrar a prévia do julgado");
    api.$("btnJurEscOk").onclick();
    ok(!api.$("dlgJurEscolher").open, "L5d ligar não fechou a escolha");
    const j0 = juls()[0];
    ok(!!j0 && /jur-cit-perm/.test(cls(j0)), "L5e a citação devia virar vínculo fixo");
    j0.onclick({ stopPropagation() {} });
    ok(/dissolução irregular/.test(api.$("jurCitaCorpo").textContent || ""), "L5f a citação devia abrir o julgado escolhido (435), não o 430");
    api.$("dlgJurCitaPreview").close();
    /* L6: busca */
    api.jurEscAbrir("qualquer trecho", { disciplina: DISC, topico: TOP });
    api.$("jurEscBusca").value = "inadimplemento"; api.$("jurEscBusca").oninput();
    const so = api.$("jurEscLista").querySelectorAll("button.jur-cita-opcao");
    ok(so.length === 1 && /430/.test(so[0].textContent || ""), "L6 a busca não filtrou pela tese");
    api.$("dlgJurEscolher").close();
    /* L7: ligar um trecho QUALQUER (sem citação) a um julgado, pela bolha */
    api.jurEscAbrir("Não basta o inadimplemento", { disciplina: DISC, topico: TOP, aoVoltar: () => api.matTrocarModo("ler") });
    api.$("jurEscLista").querySelectorAll("button.jur-cita-opcao").filter((b) => /430/.test(b.textContent || ""))[0].onclick();
    api.$("btnJurEscOk").onclick();
    const livre = juls().filter((b) => b.textContent === "Não basta o inadimplemento")[0];
    ok(!!livre && /jur-cit-perm/.test(cls(livre)), "L7 o trecho livre ligado a um julgado não virou link");
    ok(!!api.$("btnBolhaJurLigar"), "L7a a bolha não tem '⚖ ligar a julgado'");
    void s430; void s435;
  }
  {
    /* L9: o trecho livre numa linha SEM citação nenhuma; a lei automática cede ao julgado fixado; os do tópico primeiro */
    const { api } = rodar();
    api.matIniciar(); api.leiIniciar();
    const ch = api.matChave(DISC, TOP);
    api.leiGuardar({ id: "lei_ctn", nome: "Lei 5.172/1966 - Código Tributário Nacional", apelido: "CTN", texto: "Art. 134. Respondem." });
    api.leiLigar("lei_ctn", ch);
    const fora = guardar(api, { tribunal: "STF", classe: "RE", numero: "999999", tese: "de outro tópico" }, DISC, "Outro");
    const dele = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "do tópico" }, DISC, TOP);
    api.citVinculoSalvar({ trecho: "Regra sem citação", tipo: "jur", jurId: dele.id, chave: ch });
    api.citVinculoSalvar({ trecho: "art. 134 do CTN", tipo: "jur", jurId: dele.id, chave: ch });
    api.matGravar(ch, "* Regra sem citação nenhuma.\n* Conforme o art. 134 do CTN.", { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    const jt = api.$("matLeitura").querySelectorAll("button.jur-cit-link").map((b) => b.textContent);
    ok(jt.indexOf("Regra sem citação") >= 0, "L9 o trecho livre (linha sem citação) ligado a julgado não virou link: " + jt.join(" | "));
    ok(jt.indexOf("art. 134 do CTN") >= 0 && api.$("matLeitura").querySelectorAll("button.mat-lei-link").length === 0,
      "L9a o trecho com citação de lei ligado à mão a um julgado devia levar ao julgado (a lei automática cede)");
    api.jurEscAbrir("x", { disciplina: DISC, topico: TOP });
    const ord = api.$("jurEscLista").querySelectorAll("button.jur-cita-opcao").map((b) => b.textContent || "");
    ok(ord.length === 2 && /★/.test(ord[0]) && !/★/.test(ord[1]) && /999999/.test(ord[1]), "L9b os julgados do tópico deviam vir primeiro: " + ord.join(" | "));
    void fora;
  }
  /* =================================================================
   * C (v18.35.0): CRIAR O JULGADO DENTRO DA PRÉVIA
   * ================================================================= */
  {
    const { api } = rodar();
    api.matIniciar();
    const ch = api.matChave(DISC, TOP);
    api.matGravar(ch, "* Presume-se dissolvida irregularmente a empresa que deixar de funcionar (Súmula 435 do STJ).", { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    const jl = () => api.$("matLeitura").querySelectorAll("button.jur-cit-link");
    jl()[0].onclick({ stopPropagation() {} });
    api.$("btnJurCitaCriar").onclick();
    ok(!api.$("jurCitaNovo").hidden && api.$("btnJurCitaCriar").hidden, "C1 'Criar agora' não abriu os passos na prévia");
    /* (v18.97.0) a página OFICIAL da súmula citada (a busca aberta do Google só quando o app não conhece a página) */
    ok(/scon\.stj\.jus\.br/.test(api.$("jurCitaBuscar").href || "") && (api.$("jurCitaBuscar").href || "").indexOf(encodeURIComponent("@num='435'")) > 0,
      "C1a o link leva à página oficial da Súmula 435 no STJ: " + api.$("jurCitaBuscar").href);
    api.$("btnJurCitaPedido").onclick();
    const p = api.$("jurCitaPedidoTxt").value || "";
    ok(/"Súmula 435 do STJ"/.test(p) && /dissolvida irregularmente/.test(p) && new RegExp(TOP).test(p), "C1b o pedido não leva a citação, o trecho e o tópico");
    ok(/traga o enunciado\/tese de memória SÓ se souber/.test(p) && !/<ementa>/.test(p), "C1c sem ementa, o pedido devia avisar que é de memória (e não ter o bloco da ementa)");
    api.$("jurCitaEmenta").value = "Súmula 435: Presume-se dissolvida irregularmente a empresa que deixar de funcionar no seu domicílio fiscal…";
    api.$("btnJurCitaPedido").onclick();
    const p2 = api.$("jurCitaPedidoTxt").value || "";
    ok(/<ementa>[\s\S]*domicílio fiscal[\s\S]*<\/ementa>/.test(p2) && /COPIE a tese dele/.test(p2), "C1d com ementa, o pedido devia levá-la e mandar copiar a tese");
    api.$("jurCitaEmenta").value = "";
    /* o semáforo */
    const sem = (v) => { api.$("jurCitaResp").value = v; api.$("jurCitaResp").oninput(); return api.$("jurCitaSem").textContent || ""; };
    ok(/Cole aqui a resposta/.test(sem("")) && api.$("btnJurCitaGuardar").hidden, "C2 vazio: devia pedir a resposta e esconder o Guardar");
    ok(/Isto é o PEDIDO/.test(sem(p)), "C2a colar o próprio pedido devia ser avisado");
    ok(/Não consegui ler/.test(sem("blá blá")), "C2b texto qualquer devia dar 'não consegui ler'");
    ok(/a IA trouxe STJ Súmula 436/.test(sem('{"tribunal":"STJ","classe":"Súmula","numero":"436","tese_curta":"x"}')), "C2c número diferente da citação devia ser avisado");
    ok(/Veio sem a tese/.test(sem('{"tribunal":"STJ","classe":"Súmula","numero":"435","tese_curta":"","resumo":"r"}')), "C2d sem tese devia ser avisado");
    const RESP = '{"tribunal":"STJ","classe":"Súmula","numero":"435","tese_curta":"Presume-se dissolvida irregularmente a empresa que deixar de funcionar no seu domicílio fiscal, sem comunicação aos órgãos competentes, legitimando o redirecionamento da execução fiscal para o sócio-gerente.","certeza_da_tese":"media","resumo":"Dissolução irregular permite redirecionar.","assuntos":["dissolução irregular","redirecionamento"]}';
    ok(/^Lido: STJ Súmula 435/.test(sem(RESP)), "C2e resposta boa devia ficar verde: " + api.$("jurCitaSem").textContent);
    ok(/domicílio fiscal/.test(api.$("jurCitaTese").value) && /redirecionar/.test(api.$("jurCitaResumo").value), "C2f a tese e o resumo não foram para os campos de conferir");
    ok(/certeza: média/.test(api.$("jurCitaMemAviso").textContent || ""), "C2g sem ementa devia avisar que é de memória (certeza média)");
    ok(!api.$("btnJurCitaGuardar").hidden && !api.$("btnJurCitaGuardar").disabled, "C2h o Guardar devia aparecer ligado");
    api.$("jurCitaTese").value = ""; api.$("jurCitaResumo").value = ""; api.$("jurCitaTese").oninput();
    ok(api.$("btnJurCitaGuardar").disabled === true, "C2i sem tese nem resumo, o Guardar devia desligar");
    sem(""); sem(RESP);
    /* guardar */
    api.$("btnJurCitaGuardar").onclick();
    const g = api.jurLista().filter((j) => j.numero === "435")[0];
    ok(g && g.tribunal === "STJ" && g.classe === "Súmula" && g.deMemoria === true && g.certeza === "media" && (g.tags || []).indexOf("redirecionamento") >= 0,
      "C3 o julgado não foi guardado com identidade, 'de memória' e assuntos: " + JSON.stringify(g));
    ok(g && (g.topicos || []).some((x) => api.jurChaveComparavel(x) === api.jurChaveComparavel(ch)), "C3a o julgado não foi ligado ao tópico");
    ok(api.$("dlgJurCitaPreview").open && api.$("jurCitaNovo").hidden && /domicílio fiscal/.test(api.$("jurCitaCorpo").textContent || ""), "C3b depois de guardar, a prévia devia mostrar o julgado");
    ok(/memória da IA/.test(api.$("jurCitaCorpo").textContent || "") && !api.$("btnJurCitaConferi").hidden, "C3c a prévia devia mostrar o aviso 'de memória' e o '✓ conferi'");
    ok(jl().length === 1 && !/jur-cit-sem/.test(cls(jl()[0])), "C3d o resumo atrás não foi repintado (o link devia achar o julgado)");
    api.$("btnJurCitaConferi").onclick();
    ok(api.jurDe(g.id).deMemoria === false && !/memória da IA/.test(api.$("jurCitaCorpo").textContent || "") && api.$("btnJurCitaConferi").hidden, "C4 '✓ conferi' não tirou o aviso");
  }
  {
    /* C5: com ementa colada, não fica 'de memória' */
    const { api } = rodar();
    api.matIniciar();
    const base = { disciplina: DISC, topico: TOP };
    const c = api.jurCitacoesNoTexto("Súmula 7 do STJ")[0];
    api.jurCitPreviewAbrir(c, { julgado: null }, base);
    api.$("btnJurCitaCriar").onclick();
    api.$("jurCitaEmenta").value = "A pretensão de simples reexame de prova não enseja recurso especial.";
    api.$("jurCitaResp").value = '{"tribunal":"STJ","classe":"Súmula","numero":"7","tese_curta":"A pretensão de simples reexame de prova não enseja recurso especial.","certeza_da_tese":"alta"}';
    api.$("jurCitaResp").oninput();
    ok(api.$("jurCitaMemAviso").textContent === "", "C5 com ementa colada não devia avisar 'de memória'");
    api.$("btnJurCitaGuardar").onclick();
    const g = api.jurLista().filter((j) => j.numero === "7")[0];
    ok(g && !g.deMemoria && /reexame de prova/.test(g.texto || ""), "C5a com ementa, o julgado não devia ficar 'de memória' e a ementa devia ir para o texto: " + JSON.stringify(g));
  }
  /* =================================================================
   * T (v18.36.0): TODOS OS CITADOS DE UMA VEZ
   * ================================================================= */
  {
    const { api } = rodar();
    api.matIniciar();
    const ch = api.matChave(DISC, TOP);
    guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "430", tese: "inadimplemento não basta" }, DISC, TOP);
    const TXT = "* Não basta o inadimplemento (Súmula 430 do STJ).\n* Presume-se dissolvida irregularmente a empresa (Súmula 435 do STJ).\n* Responde o sócio ao tempo da dissolução (Tema 981 do STJ).\n* De novo a Súmula 435 do STJ, repetida.";
    api.matGravar(ch, TXT, { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    const pend = api.jurCitPendentes(TXT, ch);
    ok(pend.map((c) => c.texto).join(" | ") === "Súmula 435 do STJ | Tema 981 do STJ", "T1 os pendentes deviam ser 435 e 981, sem repetir e sem o 430 guardado: " + pend.map((c) => c.texto).join(" | "));
    /* trecho ligado à mão a um julgado que depois foi apagado: não é "citado a criar" (nem tem classe e número) */
    api.citVinculoSalvar({ trecho: "Não basta o inadimplemento", tipo: "jur", jurId: "jur_apagado", chave: ch });
    ok(api.jurCitPendentes(TXT, ch).length === 2, "T1b o trecho ligado a um julgado apagado entrou nos pendentes");
    api.citVinculosGravar([]);
    const bt = api.$("btnMatJurLote");
    ok(!bt.hidden && /\(2\)/.test(bt.textContent || ""), "T2 o '⋯' devia oferecer 'criar os julgados citados (2)': " + bt.textContent);
    /* a prévia de um pendente oferece os dois de uma vez */
    api.$("matLeitura").querySelectorAll("button.jur-cit-link").filter((b) => /435/.test(b.textContent || ""))[0].onclick({ stopPropagation() {} });
    ok(!api.$("btnJurCitaLote").hidden && /criar os 2 citados/.test(api.$("btnJurCitaLote").textContent || ""), "T3 a prévia de um pendente devia oferecer 'criar os 2 citados de uma vez'");
    api.$("btnJurCitaLote").onclick();
    ok(!api.$("dlgJurCitaPreview").open && api.$("dlgJuris").open === true, "T4 'criar os 2' devia abrir a gaveta pronta para a resposta");
    ok(/Pedido dos 2 julgados citados/.test(api.$("jurColarAviso").textContent || ""), "T4a a gaveta devia dizer o que fazer com o pedido");
    ok(!api.$("jurClPedidoTxt").hidden && /"julgados"/.test(api.$("jurClPedidoTxt").value || ""), "T4c o pedido devia ficar à vista na gaveta (para copiar à mão)");
    const p = api.jurCitLoteUltimoAtual();
    ok(/1\. Súmula 435 do STJ — trecho: "[^"]*dissolvida irregularmente/.test(p) && /2\. Tema 981 do STJ/.test(p) && /"julgados"/.test(p), "T4b o pedido em lote não lista as citações com o trecho: " + p.slice(0, 300));
    /* a resposta com os dois vira o painel de fichas; guardar grava os dois "de memória" e liga ao tópico */
    api.$("jurColar").value = JSON.stringify({ julgados: [
      { tribunal: "STJ", classe: "Súmula", numero: "435", tese_curta: "Presume-se dissolvida irregularmente a empresa…", certeza_da_tese: "alta", resumo: "r1" },
      { tribunal: "STJ", classe: "Tema", numero: "981", tese_curta: "O redirecionamento pode ser autorizado contra o sócio…", certeza_da_tese: "media", resumo: "r2" },
    ] });
    api.jurColar();
    ok(api.$("jurColar").value === "Súmula 435 do STJ\nTema 981 do STJ", "T4d depois de ler, a caixa devia voltar só com a lista das citações: " + JSON.stringify(api.$("jurColar").value));
    const tagsMem = api.$("jurLoteCards").querySelectorAll(".jur-lote-tag").filter((x) => /mem/.test(cls(x))).map((x) => x.textContent);
    ok(tagsMem.join(" | ") === "de memória · certeza alta | de memória · certeza média", "T4e as fichas dos citados deviam dizer a certeza de cada tese: " + tagsMem.join(" | "));
    await api.jurSalvarLote();
    const g435 =api.jurLista().filter((j) => j.numero === "435")[0], g981 = api.jurLista().filter((j) => j.numero === "981")[0];
    ok(g435 && g981 && g435.deMemoria === true && g981.certeza === "media", "T5 o lote não gravou os dois 'de memória' com a certeza: " + JSON.stringify([g435 && g435.deMemoria, g981 && g981.certeza]));
    ok([g435, g981].every((g) => g && (g.topicos || []).some((x) => api.jurChaveComparavel(x) === api.jurChaveComparavel(ch))), "T5a o lote não ligou os julgados ao tópico");
    api.$("dlgJuris").close(); api.jurVoltarPara();
    ok(api.$("matLeitura").querySelectorAll("button.jur-cit-link").every((b) => !/jur-cit-sem/.test(cls(b))), "T6 depois do lote, todas as citações deviam achar o julgado");
    ok(api.$("btnMatJurLote").hidden, "T6a sem pendentes, o '⋯' não devia oferecer o lote");
  }
  {
    /* T7: um só pendente vai pelo caminho da prévia (L2); lote normal da gaveta não fica 'de memória' */
    const { api } = rodar();
    api.matIniciar();
    const ch = api.matChave(DISC, TOP);
    api.matGravar(ch, "* Só a Súmula 435 do STJ aqui.", { disciplina: DISC, topico: TOP });
    api.matAbrirEditor({ disciplina: DISC, nome: TOP }, true);
    ok(/\(1\)/.test(api.$("btnMatJurLote").textContent || ""), "T7 com um pendente o '⋯' devia mostrar (1)");
    api.$("btnMatJurLote").onclick();
    ok(api.$("dlgJurCitaPreview").open && !api.$("jurCitaNovo").hidden, "T7a com um só, devia abrir a criação na prévia");
    api.$("dlgJurCitaPreview").close();
    /* começou um lote dos citados e desistiu: o próximo lote comum não pode herdar o "de memória" */
    api.jurCitLoteIniciar(api.jurCitPendentes("Súmula 435 do STJ e Tema 981 do STJ", ch), { disciplina: DISC, topico: TOP });
    api.$("dlgJuris").close();
    api.jurAbrir(DISC, TOP, "incluir");
    ok(api.$("jurClPedidoTxt").hidden === true, "T7c a caixa do pedido dos citados ficou na gaveta aberta de novo");
    api.$("jurColar").value = JSON.stringify({ julgados: [{ tribunal: "STF", classe: "RE", numero: "111111", tese_curta: "a" }, { tribunal: "STF", classe: "RE", numero: "222222", tese_curta: "b" }] });
    api.jurColar();
    ok(api.$("jurLoteCards").querySelectorAll(".jur-lote-tag").filter((x) => /mem/.test(cls(x))).length === 0, "T7d o lote comum não pode mostrar a marca 'de memória'");
    await api.jurSalvarLote();
    ok(api.jurLista().filter((j) => /111111|222222/.test(j.numero)).every((j) => !j.deMemoria), "T7b o lote comum da gaveta não pode ficar 'de memória'");
  }
  {
    /* G (v18.36.0): a gaveta mostra a tese de memória e deixa conferir */
    const { api } = rodar();
    api.matIniciar();
    const j = guardar(api, { tribunal: "STJ", classe: "Súmula", numero: "435", tese: "tese lembrada", deMemoria: true, certeza: "baixa" }, DISC, TOP);
    api.jurAbrir(DISC, TOP, "ler");
    const selo = api.$("jurLista").querySelectorAll(".jur-sel").filter((x) => /jur-mem/.test(cls(x)))[0];
    ok(!!selo && /certeza: baixa/.test(selo.title || ""), "G1 a lista da gaveta devia mostrar o selo 'tese de memória' com a certeza");
    api.jurEditar(j.id);
    ok(/veio da memória da IA \(certeza: baixa\)/.test(api.$("jurColarAviso").textContent || "") && !api.$("jurColarAviso").hidden, "G2 editar um julgado de memória devia avisar no formulário");
    api.jurAbrir(DISC, TOP, "ler");
    const ok1 = api.$("jurLista").querySelectorAll("button").filter((b) => b.id === "btnJurMemOk_" + j.id)[0];
    ok(!!ok1, "G3 a lista devia ter o '✓ conferi a tese'");
    ok1.onclick({ stopPropagation() {} });
    ok(api.jurDe(j.id).deMemoria === false && api.$("jurLista").querySelectorAll(".jur-sel").filter((x) => /jur-mem/.test(cls(x))).length === 0, "G3a '✓ conferi' na gaveta não tirou o selo");
  }
  {
    /* L8: modelo — vínculo antigo intacto; o de julgado não vira link de lei */
    const { api } = rodar();
    api.citVinculoSalvar({ trecho: "regra x", leiId: "lei_a", artigos: [{ num: "1", numCru: "1" }] });
    api.citVinculoSalvar({ trecho: "regra x", tipo: "jur", jurId: "j1" });
    const vs = api.citVinculosLer();
    ok(vs.length === 2 && vs.some((v) => v.k === "regra x" && v.leiId === "lei_a") && vs.some((v) => v.k === "jur:regra x" && v.jurId === "j1"),
      "L8 lei e julgado do mesmo trecho deviam conviver (chaves distintas): " + JSON.stringify(vs.map((v) => v.k)));
    ok(api.citVinculosAplicar("a regra x aqui", []).length === 1 && api.citVinculosAplicar("a regra x aqui", [])[0].leiId === "lei_a", "L8a o vínculo de julgado entrou como link de lei");
    ok(api.citVinculoSalvar({ trecho: "y" }) === null, "L8b vínculo sem destino e sem 'desligado' não pode ser gravado");
  }

  /* =================================================================
   * K (v19.352.0): O PEDIDO PELA CITAÇÃO LEVA O CONTEXTO, LIBERA A PESQUISA E GUARDA A CHECAGEM
   * O caso real: "TRF4, AC 9504435076/RS" selecionado num cartão foi à IA sem a frase do cartão; a IA não soube do que
   * o julgado tratava e devolveu tudo vazio. A resposta livre (com pesquisa) trouxe fontes, o confirmado e o pendente, e
   * o JSON não tinha onde pôr.
   * ================================================================= */
  {
    const { api } = rodar();
    api.matIniciar();
    const CARTAO = "Taxa de ocupação de terreno de marinha: natureza jurídica?\nÉ preço público, e não tributo: receita patrimonial pelo uso de bem da União (arts. 127 a 133 do DL 9.760/1946). TRF4, AC 9504435076/RS, DJU de 28/01/1998.\nSaiba mais: não confundir com foro e laudêmio.";
    const base = { disciplina: DISC, topico: TOP, textoTodo: () => CARTAO };
    /* K1: a frase em volta da citação, achada no texto inteiro */
    const fr = api.jurCitFraseEm(CARTAO, "TRF4, AC 9504435076/RS");
    ok(/preço público/.test(fr) && /9\.760/.test(fr) && /TRF4, AC 9504435076\/RS/.test(fr), "K1 a frase em volta da citação: " + fr);
    ok(api.jurCitFraseEm(CARTAO, "não está no texto") === "" && api.jurCitFraseEm("", "x") === "", "K1a sem achar o trecho, nada");
    ok(api.jurCitFraseEm("a   TRF4,\n AC 1/RS  b", "TRF4, AC 1/RS") === "a TRF4, AC 1/RS b", "K1b espaços e quebras de linha diferentes ainda acham o trecho");
    /* K2: ligar a julgado → criar um novo para o trecho → o pedido leva a frase do cartão e as regras novas */
    api.jurEscAbrir("TRF4, AC 9504435076/RS", base);
    ok(api.jurEscCriar() === true && api.$("dlgJurCitaPreview").open, "K2 criar um julgado novo para o trecho abre a prévia");
    api.$("btnJurCitaPedido").onclick();
    const p = api.$("jurCitaPedidoTxt").value || "";
    const trecho = (p.match(/<trecho>\n([\s\S]*?)\n<\/trecho>/) || [])[1] || "";
    ok(/preço público/.test(trecho) && /DL 9\.760/.test(trecho), "K2a o trecho do pedido devia ter a frase do cartão, não só a citação: " + trecho);
    ok(/PESQUISE NA WEB/.test(p) && /FORMA da resposta/.test(p), "K2b o pedido devia liberar (e pedir) a pesquisa na web");
    ["entendimento_no_material", "data_publicacao", "relator", "fontes", "confirmado", "pendente"].forEach((k) =>
      ok(p.indexOf('"' + k + '"') > 0, "K2c o pedido devia ter o campo " + k));
    ok(/fica VAZIO e vai em "pendente"/.test(p) && /endereço puro/.test(p), "K2g (v19.353.0) o pedido manda deixar vazio o que não confirmou e mandar o link puro");
    ok(/traga o enunciado\/tese de memória SÓ se souber/.test(p), "K2d sem ementa, o pedido continua avisando que a memória é o último recurso");
    ok(/conversa NOVA/.test(api.$("jurCitaPedidoMsg").textContent || ""), "K2e ao copiar, o app sugere uma conversa nova por julgado");
    /* sem o texto inteiro, fica a própria citação (como antes) */
    ok(api.jurCitContexto({ texto: "TRF4, AC 1/RS", _frase: "TRF4, AC 1/RS" }, {}) === "TRF4, AC 1/RS", "K2f sem o texto inteiro, o trecho é a própria citação");
    /* K3: a resposta do caso real — sem tese oficial, com o entendimento, as datas e a checagem */
    const RESP = JSON.stringify({ tribunal: "TRF4", classe: "AC", numero: "9504435076", tese_curta: "", certeza_da_tese: "baixa",
      entendimento_no_material: "A taxa de ocupação de terreno de marinha é preço público (receita patrimonial), não tributo.",
      resumo: "Afasta a natureza tributária da taxa de ocupação.", data_julgamento: "", data_publicacao: "28/01/1998",
      relator: "Des. Federal Jardim de Camargo", orgao: "", assuntos: ["terreno de marinha", "preço público"],
      fontes: ["https://www.migalhas.com.br/x", "não é link", "https://jurisprudencia.trf4.jus.br/y"],
      confirmado: ["número e tribunal", "publicação no DJU de 28/01/1998"], pendente: "inteiro teor da ementa; órgão julgador" });
    api.$("jurCitaResp").value = RESP;
    api.$("jurCitaResp").oninput();
    ok(/sem a tese oficial/.test(api.$("jurCitaSem").textContent || ""), "K3 sem tese e com entendimento: o aviso próprio: " + api.$("jurCitaSem").textContent);
    ok(/preço público/.test(api.$("jurCitaEntend").value) && api.$("jurCitaTese").value === "", "K3a o entendimento foi para o campo dele, e a tese ficou vazia");
    const chk = api.$("jurCitaChecagem").textContent || "";
    ok(!api.$("jurCitaChecagem").hidden && /Jardim de Camargo/.test(chk) && /28\/01\/1998/.test(chk) && /Pendente:.*inteiro teor/.test(chk)
      && /migalhas\.com\.br/.test(chk) && /jurisprudencia\.trf4\.jus\.br/.test(chk) && !/não é link/.test(chk), "K3b a checagem à vista: " + chk);
    api.$("jurCitaResumo").value = ""; api.$("jurCitaResumo").oninput();
    ok(api.$("btnJurCitaGuardar").disabled === false, "K3c só com o entendimento já dá para guardar");
    api.$("btnJurCitaGuardar").onclick();
    const g = api.jurLista().filter((j) => j.numero === "9504435076")[0];
    ok(g && g.tribunal === "TRF4" && /preço público/.test(g.entendimento || "") && g.dataPublicacao === "1998-01-28" && /Jardim/.test(g.relator)
      && (g.fontes || []).length === 2 && (g.confirmado || []).length === 2 && (g.pendente || []).join("|") === "inteiro teor da ementa|órgão julgador"
      && !g.deMemoria && (g.aConferir || []).indexOf("dataPublicacao") >= 0,
      "K3d o julgado guardou o entendimento, as datas, o relator e a checagem: " + JSON.stringify(g));
    const corpo = api.$("jurCitaCorpo").textContent || "";
    ok(/Entendimento no material/.test(corpo) && /Pendente:/.test(corpo), "K3e a prévia do guardado mostra o entendimento e o pendente: " + corpo);
    /* K4: a gaveta mostra e edita os campos novos */
    api.jurIniciarTela();
    api.jurAbrir(DISC, TOP, "ler");
    const lista = api.$("jurLista").textContent || "";
    ok(/Entendimento no material: A taxa/.test(lista) && /Pendente: inteiro teor/.test(lista), "K4 a lista da gaveta mostra o entendimento e o pendente");
    api.jurEditar(g.id);
    ok(/Jardim/.test(api.$("jurRelator").value) && api.$("jurDataPub").value === "1998-01-28" && /preço público/.test(api.$("jurEntendimento").value)
      && api.$("jurFontes").value.split("\n").length === 2 && /órgão julgador/.test(api.$("jurPendente").value), "K4a editar abre os campos novos preenchidos");
    api.$("jurPendente").value = "órgão julgador";
    await api.jurSalvar();
    const g2 = api.jurDe(g.id);
    ok((g2.pendente || []).join("|") === "órgão julgador" && g2.dataPublicacao === "1998-01-28" && (g2.fontes || []).length === 2 && /preço público/.test(g2.entendimento),
      "K4b salvar a edição guarda os campos novos: " + JSON.stringify(g2));
  }
  {
    /* K5: a resposta no formato antigo continua servindo, e não cria campos vazios */
    const { api } = rodar();
    api.matIniciar();
    const c = api.jurCitacoesNoTexto("Súmula 7 do STJ")[0];
    api.jurCitPreviewAbrir(c, { julgado: null }, { disciplina: DISC, topico: TOP });
    api.$("btnJurCitaCriar").onclick();
    api.$("jurCitaResp").value = '{"tribunal":"STJ","classe":"Súmula","numero":"7","tese_curta":"A pretensão de simples reexame de prova não enseja recurso especial.","certeza_da_tese":"alta"}';
    api.$("jurCitaResp").oninput();
    ok(/^Lido: STJ Súmula 7/.test(api.$("jurCitaSem").textContent || ""), "K5 o JSON antigo continua verde");
    api.$("btnJurCitaGuardar").onclick();
    const g = api.jurLista().filter((j) => j.numero === "7")[0];
    ok(g && !("entendimento" in g) && !("fontes" in g) && !("pendente" in g) && !("dataPublicacao" in g), "K5a sem os campos novos na resposta, o julgado não os ganha vazios: " + JSON.stringify(g));
    /* K6: a leitura aceita lista em texto e data em dd/mm/aaaa */
    const a = api.jurDoJson('{"tribunal":"STJ","classe":"REsp","numero":"1","data_publicacao":"2020-05-04","confirmado":"número\\nrelator","fontes":"https://scon.stj.jus.br/a"}');
    ok(a && a.dataPublicacao === "2020-05-04" && a.confirmado.join("|") === "número|relator" && a.fontes.join("|") === "https://scon.stj.jus.br/a", "K6 listas em texto e datas: " + JSON.stringify(a && [a.dataPublicacao, a.confirmado, a.fontes]));
  }

  {
    /* K7 (v19.353.0): a resposta real do REsp 462410 — fontes em markdown, data em "pendente", assuntos bagunçados */
    const { api } = rodar();
    api.matIniciar();
    const TOPG = "(assuntos gerais)";
    const RESP = String.raw`{
"tribunal": "STJ", "classe": "REsp", "numero": "462410", "tema": "", "processo_paradigma": "", "tese_curta": "", "certeza_da_tese": "baixa",
"entendimento_no_material": "O trecho afirma que a contribuição ao FGTS não tem natureza tributária, não se lhe aplicam as disposições do CTN (Súmula 353/STJ).",
"resumo": "As fontes localizadas confirmam a existência do REsp 462.410/RS na 2ª Turma do STJ.",
"data_julgamento": "2003-12-19", "data_publicacao": "2004-03-15", "relator": "Eliana Calmon", "orgao": "2ª Turma",
"assuntos": ["assuntos gerais", "fgts", "natureza jurídica", "ctN", "súmula 353 stj", "direito tributário"],
"onde_conferir": "Portal de Jurisprudência do STJ (scon.stj.jus.br)",
"fontes": [
"[https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?cod_doc_jurisp=663350](https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?cod_doc_jurisp=663350)",
"[https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro=200601328653&amp;dt_publicacao=04/05/2007](https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro=200601328653&amp;dt_publicacao=04/05/2007)",
"[https://ww2.stj.jus.br/docs_internet/revista/eletronica/stj-revista-sumulas-2012_31_capSumula353.pdf](https://ww2.stj.jus.br/docs_internet/revista/eletronica/stj-revista-sumulas-2012_31_capSumula353.pdf)",
"[https://scon.stj.jus.br/SCON/sumstj/toc.jsp?sumula=353.num](https://scon.stj.jus.br/SCON/sumstj/toc.jsp?sumula=353.num)."
],
"confirmado": ["número e tribunal (STJ, REsp 462.410/RS)", "relatora (Min. Eliana Calmon)", "órgão julgador (2ª Turma)", "data de publicação no DJ (2004-03-15)"],
"pendente": ["inteiro teor oficial da ementa do REsp 462.410/RS", "confirmação documental primária da data de julgamento (2003-12-19 aparece apenas em snippet secundário)"]
}`;
    const a = api.jurDoJson(RESP);
    ok(a && a.fontes.join(" | ") === "https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?cod_doc_jurisp=663350 | https://scon.stj.jus.br/SCON/GetInteiroTeorDoAcordao?num_registro=200601328653&dt_publicacao=04/05/2007 | https://ww2.stj.jus.br/docs_internet/revista/eletronica/stj-revista-sumulas-2012_31_capSumula353.pdf | https://scon.stj.jus.br/SCON/sumstj/toc.jsp?sumula=353.num",
      "K7 as quatro fontes em markdown viram endereços limpos (sem o ponto final, '&' no lugar de '&amp;'): " + JSON.stringify(a && a.fontes));
    ok(api.jurCamposPendentes(a.pendente).join(",") === "data", "K7a o pendente aponta só a data de julgamento: " + api.jurCamposPendentes(a.pendente).join(","));
    ok(api.jurUrlLimpa("<https://stf.jus.br/x>,") === "https://stf.jus.br/x" && api.jurUrlLimpa("veja no portal") === "" && api.jurUrlLimpa("https://a.b/c?x=1&amp;amp;y=2") === "https://a.b/c?x=1&y=2",
      "K7b link entre <>, texto sem link e &amp; repetido");
    const c = api.jurCitacoesNoTexto("REsp 462.410/RS")[0];
    api.jurCitPreviewAbrir(c, { julgado: null }, { disciplina: DISC, topico: TOPG });
    api.$("btnJurCitaCriar").onclick();
    api.$("jurCitaResp").value = RESP;
    api.$("jurCitaResp").oninput();
    const chk = api.$("jurCitaChecagem").textContent || "";
    ok(/julgado em 19\/12\/2003 \(a conferir\)/.test(chk) && /publicado em 15\/03\/2004(?! \(a conferir\))/.test(chk) && /relator Eliana Calmon(?! \(a conferir\))/.test(chk),
      "K7c a data de julgamento aparece 'a conferir'; o resto, confirmado: " + chk);
    ok(/Fontes:/.test(chk) && /scon\.stj\.jus\.br/.test(chk) && /ww2\.stj\.jus\.br/.test(chk) && !/não mandou links/.test(chk), "K7d as fontes aparecem como links: " + chk);
    ok(api.$("jurCitaMemAviso").textContent === "", "K7e sem tese, nada de 'a tese veio da memória': " + api.$("jurCitaMemAviso").textContent);
    api.$("jurCitaTese").value = "Uma tese escrita à mão."; api.$("jurCitaTese").oninput();
    ok(/memória da IA/.test(api.$("jurCitaMemAviso").textContent || ""), "K7f com tese (sem ementa), o aviso volta");
    api.$("jurCitaTese").value = ""; api.$("jurCitaTese").oninput();
    ok(api.$("jurCitaMemAviso").textContent === "", "K7g apagada a tese, o aviso sai");
    api.$("btnJurCitaGuardar").onclick();
    const g = api.jurLista().filter((j) => j.numero === "462410")[0];
    ok(g && (g.fontes || []).length === 4 && !g.deMemoria && (g.aConferir || []).indexOf("data") >= 0 && g.data === "2003-12-19",
      "K7h guardado com as 4 fontes, sem 'de memória' e com a data 'a conferir': " + JSON.stringify(g && [g.fontes, g.deMemoria, g.aConferir, g.data]));
    ok(g && (g.tags || []).join("|") === "fgts|natureza jurídica|ctn|súmula 353 stj|direito tributário", "K7i assuntos em minúsculas e sem o nome do tópico: " + JSON.stringify(g && g.tags));
    ok(!/memória da IA/.test(api.$("jurCitaCorpo").textContent || ""), "K7j a prévia do guardado não fala em tese de memória");
    /* com ementa colada, a data em "pendente" continua 'a conferir' */
    const c2 = api.jurCitacoesNoTexto("REsp 1.111.111/SP")[0];
    api.jurCitPreviewAbrir(c2, { julgado: null }, { disciplina: DISC, topico: TOP });
    api.$("btnJurCitaCriar").onclick();
    api.$("jurCitaEmenta").value = "Ementa qualquer do REsp 1111111.";
    api.$("jurCitaResp").value = '{"tribunal":"STJ","classe":"REsp","numero":"1111111","tese_curta":"Tese do teste.","certeza_da_tese":"alta","data_julgamento":"2010-01-01","pendente":["data do julgamento"]}';
    api.$("jurCitaResp").oninput();
    api.$("btnJurCitaGuardar").onclick();
    const g2 = api.jurLista().filter((j) => j.numero === "1111111")[0];
    ok(g2 && !g2.deMemoria && (g2.aConferir || []).join(",") === "data", "K7k com ementa, o campo em 'pendente' também fica 'a conferir': " + JSON.stringify(g2 && g2.aConferir));
  }

  {
    /* K8 (v19.353.0): citação de TRF abre a pesquisa oficial do tribunal, e não a busca no Google */
    const { api } = rodar();
    api.matIniciar();
    const base = { disciplina: DISC, topico: TOP, textoTodo: () => "É preço público. TRF4, AC 9504435076/RS, DJU de 28/01/1998." };
    api.jurEscAbrir("TRF4, AC 9504435076/RS", base);
    api.jurEscCriar();
    const h = api.$("jurCitaBuscar").href || "";
    ok(/^https:\/\/eproc-jur\.trf4\.jus\.br\//.test(h) && /TRF4/.test(api.$("jurCitaBuscar").textContent || ""), "K8 o TRF4 abre a jurisprudência do TRF4: " + h);
    ["TRF1", "TRF2", "TRF3", "TRF5", "TRF6"].forEach((tr) => ok(!!api.jurPortalOficial(tr), "K8a " + tr + " tem página oficial"));
    ok(/^https:\/\/juliapesquisa\.trf5\.jus\.br\//.test((api.jurPortalOficial("TRF5") || {}).url || ""), "K8b (v19.354.0) o TRF5 abre a pesquisa Julia");
  }

  return falhas;
}

module.exports = { testes };
