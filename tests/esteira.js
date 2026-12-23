/* =====================================================================
 * A ESTEIRA — o que a IA propõe, esperando a pessoa (19.295.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  1. Aceitar aplica só os itens escolhidos, guarda UMA cópia de antes por conferência e deixa recibo. Sem cópia, nada entra.
 *  2. Desfazer devolve o material exatamente como era e a proposta volta a esperar. Se a pessoa mexeu depois, o desfazer
 *     não apaga a mudança dela.
 *  3. O original mudou entre propor e aceitar: o item não entra, e fica dito.
 *  4. Item com alerta (parecido, perde conteúdo, fora do edital) nasce desmarcado, e fica fora do "aceitar tudo sem alerta".
 *  5. Recusar não muda nada e dá para voltar atrás. Ajustar troca o texto que entra, e recusa texto que não forma cartão.
 *  6. Cartão novo entra com as etiquetas do tópico; editar mantém as etiquetas; mover e juntar não perdem conteúdo.
 *  7. A tela mostra "como era" e "como fica", o botão do topo conta, e as propostas sobrevivem ao recarregar.
 *  8. As pendentes vão no backup e voltam com ele; as decididas não vão. Esvaziar a esteira não é "perda" para o automático.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Direito Tributário :: 10q", "+ Princípios da Lei 5.172/1966 :: 5", "+ Impostos da União :: 3",
  "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2",
].join("\n");
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase";
const PT = { disciplina: "Português", topico: "Pontuação" }, KP = "português›pontuação";
const VERBO = "Pode haver crase antes de verbo no infinitivo? :: Não, porque o verbo não aceita artigo. :: regra crase\n+ Literalidade — exemplo: começou a chover";
const HORA = "Há crase antes de horas determinadas, como em 'às 10 horas'? :: Sim, sempre. :: regra";
const VIRG = "A vírgula pode separar o sujeito do predicado na ordem direta? :: Não pode. :: virgula";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = (opc) => {
    const r = rodar({ lojaInicial: {
      eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: EDITAL, progresso: {} }]), eac_edital_atual: "ed1",
    } });
    const antes = { copias: [], vezes: 0, ler: async () => antes.copias, gravar: async (l) => { if (opc && opc.falha) throw new Error("disco cheio"); antes.vezes++; antes.copias = l; } };
    r.api.bkAntesLojaDefinir(antes);
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    r.api.estLojaDefinir(fila);
    r.api.matIniciar(); r.api.edIniciar(); r.api.hubIniciar();
    const { api } = r;
    const T = (ch) => api.cqTexto(ch);
    api.cqGravar(K, VERBO + "\n" + HORA, CR);
    api.cqGravar(KP, VIRG, PT);
    const propor = async (nome, args, n) => {
      const x = await r.janela.eac.executar(nome, args);
      ok(x.ok && (!n || x.ids.length === n), "preparo " + nome + ": " + JSON.stringify(x));
      return x.ids ? api.estListaVer().filter((p) => x.ids.indexOf(p.id) >= 0) : [];
    };
    const id = async (busca) => (await r.janela.eac.executar("cartoes.listar", { busca })).resultado.cartoes[0].id;
    return Object.assign(r, { antes, fila, T, propor, id, el: (x) => r.doc.getElementById(x) });
  };
  const est = (api, id) => api.estListaVer().find((p) => p.id === id);

  /* E1/E2/E6 cartões novos num tópico */
  {
    const { api, propor, T, antes } = preparar();
    const era = T(K);
    const [p] = await propor("material.anexarCartoes", Object.assign({ texto: "@ Crase > Casos\nUsa-se crase na locução 'à medida que'? :: Sim, é locução conjuntiva feminina.\n+ Literalidade — à medida que chove\nDiante de pronome pessoal reto existe acento grave? :: Nunca ocorre." }, CR));
    ok(T(K) === era, "E1: propor mudou o material");
    ok(p.itens.length === 2 && p.itens.every((x) => x.marcado && x.antes === ""), "E4: cartão novo sem alerta deveria nascer marcado: " + JSON.stringify(p.itens.map((x) => x.avisos)));
    ok(/top_Crase/.test(p.itens[0].depois) && /disc_Portugues/.test(p.itens[0].depois) && /^@ Crase/.test(p.itens[0].depois) && /\n\+ Literalidade/.test(p.itens[0].depois),
      "E6: cartão novo sem as etiquetas, o título ou o saiba mais: " + p.itens[0].depois);
    const r = await api.estAceitar([p.id], { [p.id]: [p.itens[0].k] });
    ok(r.itens === 1 && /à medida que'/.test(T(K)) && !/pronome pessoal/.test(T(K)) && T(K).indexOf(era) === 0, "E1: não entrou só o item escolhido: " + T(K));
    ok(antes.vezes === 1 && est(api, p.id).estado === "aplicada" && est(api, p.id).aceitos.length === 1, "E1: faltou a cópia de antes ou o estado aplicada");
    const d = await api.estDesfazer(p.id);
    ok(d.ok && T(K) === era && est(api, p.id).estado === "pendente", "E2: desfazer não devolveu o texto exato: " + T(K));
    /* de novo, e a pessoa acrescenta outro cartão depois: sai só o que veio da proposta */
    await api.estAceitar([p.id]);
    ok(antes.vezes === 1, "E1: tirou mais de uma cópia na mesma conferência: " + antes.vezes);
    api.cqGravar(K, T(K) + "\nMeu cartão depois :: resposta minha", CR);
    const d2 = await api.estDesfazer(p.id);
    ok(d2.ok && /Meu cartão depois/.test(T(K)) && !/medida que'/.test(T(K)) && !/pronome pessoal/.test(T(K)) && /infinitivo/.test(T(K)), "E2: desfazer depois de um cartão seu: " + T(K));
  }

  /* E1 sem cópia, nada entra */
  {
    const { api, propor, T } = preparar({ falha: true });
    const era = T(K);
    const [p] = await propor("material.anexarCartoes", Object.assign({ texto: "Existe crase em expressões adverbiais femininas? :: Sim, como em às pressas." }, CR));
    const r = await api.estAceitar([p.id]);
    ok(r.semCopia && r.itens === 0 && T(K) === era && est(api, p.id).estado === "pendente", "E1: aplicou sem conseguir guardar a cópia");
  }

  /* E4 alertas: parecido e fora do edital */
  {
    const { api, propor, T } = preparar();
    const [p] = await propor("material.anexarCartoes", Object.assign({ texto: "Pode haver crase antes de verbo no infinitivo? :: Não, o verbo não aceita artigo feminino.\nO travessão duplo isola aposto explicativo? :: Sim, isola." }, PT));
    const par = p.itens.find((x) => /infinitivo/.test(x.depois)), outro = p.itens.find((x) => x !== par);
    ok(par.parecido && /Crase/.test(par.parecido.onde) && !par.marcado && outro.marcado, "E4: o parecido não foi marcado como alerta: " + JSON.stringify(p.itens));
    await api.estAceitar([p.id]);
    ok(!/infinitivo/.test(T(KP)) && /travessão/.test(T(KP)), "E4: o item com alerta entrou sem a pessoa marcar");
    const [f] = await propor("material.anexarCartoes", { disciplina: "Culinária", topico: "Bolos", texto: "Qual a temperatura do forno para o bolo? :: 180 graus." });
    ok(!f.itens[0].marcado && f.itens[0].avisos[0].c === "fora_edital", "E4: tópico fora do edital sem alerta");
    /* tópico que nasce com o aceite some com o desfazer */
    await api.estAceitar([f.id], { [f.id]: [f.itens[0].k] });
    ok(!!api.matObter("culinária›bolos"), "E1: o tópico novo não nasceu");
    await api.estDesfazer(f.id);
    ok(!api.matObter("culinária›bolos"), "E2: o tópico que nasceu com o aceite ficou para trás");
  }

  /* bancada */
  {
    const { api, propor, doc } = preparar();
    const ed = doc.getElementById("editor");
    ed.value = "Velho assunto :: cartão guardado";
    const [p] = await propor("cartoes.anexar", { texto: "Capital da França :: Paris\nMoeda do Japão :: Iene" });
    await api.estAceitar([p.id]);
    ok(ed.value === "Velho assunto :: cartão guardado\n\nCapital da França :: Paris\nMoeda do Japão :: Iene", "bancada: " + JSON.stringify(ed.value));
    ok(!doc.getElementById("btnDesfazerColagem").disabled, "bancada: não passou por bancadaAnexar (a mesma função da tela)");
    await api.estDesfazer(p.id);
    ok(ed.value === "Velho assunto :: cartão guardado", "bancada: desfazer deixou " + JSON.stringify(ed.value));
  }

  /* E3/E6 editar */
  {
    const r0 = preparar(), { api, propor, T, id } = r0;
    const era = T(K), iv = await id("infinitivo"), ih = await id("horas");
    const [p] = await propor("cartoes.editar", { edicoes: [
      { id: iv, texto: "Pode haver crase antes de verbo no infinitivo? :: Não: o verbo não aceita artigo, por isso só há preposição.\n+ Literalidade — exemplo: começou a chover" },
      { id: ih, texto: "Assunto totalmente diferente :: outra coisa" }] }, 1);
    const a = p.itens[0], b = p.itens[1];
    ok(a.antes === VERBO && /regra crase/.test(a.depois) && a.marcado, "E6: editar não mostrou o original inteiro ou perdeu as etiquetas: " + JSON.stringify(a));
    ok(b.avisos.some((x) => x.c === "perde") && !b.marcado, "E4: reescrita que perde quase tudo sem alerta: " + JSON.stringify(b.avisos));
    await api.estAceitar([p.id]);
    ok(/só há preposição/.test(T(K)) && T(K).indexOf(HORA) > 0 && (T(K).match(/Literalidade/g) || []).length === 1, "E1: editar não trocou só o marcado: " + T(K));
    /* a pessoa mexe no mesmo tópico: o desfazer não passa por cima */
    const meu = T(K) + "\nMeu :: cartão novo aqui";
    api.cqGravar(K, meu, CR);
    const d = await api.estDesfazer(p.id);
    ok(!d.ok && d.motivo === "mudou" && T(K) === meu && est(api, p.id).estado === "aplicada", "E2: desfazer apagou o que a pessoa fez depois");
    api.cqGravar(K, meu.replace("\nMeu :: cartão novo aqui", ""), CR);
    ok((await api.estDesfazer(p.id)).ok && T(K) === era, "E2: desfazer da edição não voltou ao original");
    /* E3: o cartão muda antes do aceite (até o saiba mais) */
    api.cqGravar(K, era.replace("começou a chover", "voltou a chover"), CR);
    const agora = T(K), r = await api.estAceitar([p.id]);
    ok(r.itens === 0 && r.pulados === 1 && T(K) === agora && est(api, p.id).itens[0].impedido === "mudou", "E3: aceitou por cima do cartão que mudou: " + JSON.stringify(r));
    const x = await r0.janela.eac.executar("cartoes.editar", { edicoes: [{ id: await id("horas"), texto: HORA }] });
    ok(!x.ok && x.erro === "recusado", "E5: editar com o mesmo texto deveria ser recusado: " + JSON.stringify(x));
  }

  /* mover */
  {
    const { api, propor, T, id } = preparar();
    const a = T(K), b = T(KP);
    const [p] = await propor("cartoes.mover", Object.assign({ ids: [await id("infinitivo")] }, PT));
    ok(/Crase/.test(p.itens[0].antes) && /Pontuação/.test(p.itens[0].depois) && p.itens[0].bloco === VERBO, "mover: antes/depois: " + JSON.stringify(p.itens[0]));
    await api.estAceitar([p.id]);
    ok(T(K) === HORA && T(KP) === VIRG + "\n" + VERBO, "E6: mover perdeu o título ou o saiba mais: " + T(KP));
    await api.estDesfazer(p.id);
    ok(T(K) === a && T(KP) === b, "E2: desfazer do mover não voltou");
    api.cqGravar(KP, b + "\n" + VERBO, PT);
    const r = await api.estAceitar([p.id]);
    ok(r.itens === 0 && est(api, p.id).itens[0].impedido === "repetida", "E3: moveu para onde já havia o mesmo cartão");
  }

  /* juntar repetidos */
  {
    const { api, propor, T } = preparar();
    api.cqGravar(KP, VIRG + "\nPode haver crase antes de verbo no infinitivo? :: Não, porque o verbo não aceita artigo.\n+ Pegadinha — a banca troca por substantivo", PT);
    const a = T(K), b = T(KP);
    const [p] = await propor("cartoes.juntarRepetidos", {}, 1);
    const it = p.itens[0];
    ok(p.itens.length === 1 && it.lista.length === 2 && it.avisos[0].c === "outro_topico" && /Pegadinha/.test(it.depois) && /começou a chover/.test(it.depois), "juntar: não mostra o cartão juntado: " + JSON.stringify(it));
    await api.estAceitar([p.id], { [p.id]: [it.k] });
    const tudo = T(K) + "\n" + T(KP);
    ok((tudo.match(/infinitivo/g) || []).length === 1 && /Pegadinha/.test(tudo) && /começou a chover/.test(tudo) && tudo.indexOf(it.depois) >= 0, "juntar: o resultado não é o que a tela mostrou: " + tudo);
    ok(api.lixLer().length === 1, "juntar: o que saiu não foi para a lixeira");
    await api.estDesfazer(p.id);
    ok(T(K) === a && T(KP) === b && api.lixLer().length === 0, "E2: desfazer do juntar não voltou (ou deixou lixo)");
  }

  /* E6 letra de lei: incisos diferentes do mesmo artigo não são repetidos; resposta diferente leva alerta */
  {
    const { api, propor } = preparar();
    const d = (x) => api.cqDispositivo({ front: x }).join("/");
    const casos = [["Art. 170, § 3º, V Os créditos", "170/§3/v"], ["Art. 5º, inciso XII, \"a\" É", "5/xii/a"], ["Art. 170, § 1º, II, c Para fins", "170/§1/ii/c"], ["art. 156-A, § 5º, IX", "156-a/§5/ix"],
      ["Artigo 237 do CTM", "237"], ["Art. 1.240 Aquele que", "1.240"], ["Art. 20, parágrafo único. O prazo", "20/parágrafoúnico"], ["Certo ou errado: o art. 5º", ""]];
    casos.forEach(([x, r]) => ok(d(x) === r, "dispositivo de '" + x + "': " + d(x)));
    const caput = "Os créditos presumidos de IBS e de CBS de que trata o caput deste artigo não serão concedidos às aquisições de";
    const lei = [["V", "produtos eletroeletrônicos domésticos"], ["I", "agrotóxicos"], ["II", "medicamentos"]].map(([n, r]) => "Art. 170, § 3º, " + n + " " + caput + " {{c1::" + r + "}}.").join("\n");
    api.cqGravar(K, lei + "\n" + caput + " {{c1::agrotóxicos}}, segundo a lei.", CR);
    api.cqGravar(KP, "O que define o atributo da presunção de legitimidade do ato? :: A presunção de que o ato foi editado conforme a lei.\nO que define o atributo da presunção de veracidade do ato? :: São verdadeiros os fatos declarados pelo agente público.", PT);
    const [p, q] = await propor("cartoes.juntarRepetidos", {});
    const it = [p, q].filter(Boolean).reduce((a, x) => a.concat(x.itens), []);
    const daLei = it.filter((x) => /créditos/.test(x.depois)), ato = it.find((x) => /presunção/.test(x.depois));
    ok(daLei.length === 1 && daLei[0].lista.filter((x) => /^Art/.test(x.bloco)).length === 1, "E6: incisos diferentes foram tratados como repetidos: " + JSON.stringify(daLei.map((x) => x.lista.map((y) => y.bloco.slice(0, 24)))));
    ok(ato && !ato.marcado && ato.avisos.some((x) => x.c === "resposta"), "E4: respostas diferentes sem alerta: " + JSON.stringify(ato && ato.avisos));
  }

  /* resumo */
  {
    const { api, propor, el } = preparar();
    const TX = "Crase é a fusão da preposição com o artigo.\n\nNão há crase antes de verbo. ==Exceção importante==.";
    api.matGravar(K, TX, CR);
    const [p] = await propor("resumo.escrever", Object.assign({ texto: "Antes de horas, há crase." }, CR));
    ok(p.itens[0].antes === TX && p.itens[0].depois === TX + "\n\nAntes de horas, há crase." && p.itens[0].marcado, "resumo: acrescentar: " + JSON.stringify(p.itens[0]));
    const [q] = await propor("resumo.escrever", Object.assign({ modo: "substituir", texto: "Texto curto e outro." }, CR));
    ok(!q.itens[0].marcado && q.itens[0].avisos.map((x) => x.c).join() === "perde,marcas", "E4: substituir que perde conteúdo e marcação sem alerta: " + JSON.stringify(q.itens[0].avisos));
    await api.estAceitar([p.id]);
    ok(api.matObter(K).texto === TX + "\n\nAntes de horas, há crase." && /infinitivo/.test(api.cqTexto(K)), "resumo: aceitar não gravou, ou levou os cartões");
    const r = await api.estAceitar([q.id], { [q.id]: ["r"] });
    ok(r.pulados === 1 && est(api, q.id).itens[0].impedido === "mudou", "E3: trocou um resumo que mudou depois da proposta");
    ok((await api.estDesfazer(p.id)).ok && api.matObter(K).texto === TX, "E2: desfazer do resumo");
    /* tópico com material mas sem resumo */
    const [n] = await propor("resumo.escrever", Object.assign({ texto: "A vírgula separa termos." }, PT));
    await api.estAceitar([n.id]);
    ok(api.matObter(KP).texto === "A vírgula separa termos.", "resumo: novo não entrou");
    await api.estDesfazer(n.id);
    ok(!api.matObter(KP).texto && /vírgula pode/.test(api.cqTexto(KP)), "E2: desfazer do resumo novo levou os cartões");
  }

  /* questões */
  {
    const { api, propor } = preparar();
    const [p] = await propor("questoes.adicionar", Object.assign({ texto: "? CE :: FGV :: Ocorre crase antes de verbo no infinitivo.\n= E :: Verbo não aceita artigo.\n\n? CE :: FGV :: A locução à medida que leva acento grave.\n= C :: Locução feminina." }, CR));
    await api.estAceitar([p.id], { [p.id]: [p.itens[1].k] });
    ok(api.qsTodas().length === 1 && /medida/.test(api.qsTodas()[0].enunciado) && api.qsTodas()[0].chave === K, "questões: não entrou só a escolhida");
    api.qsTodas()[0].tentativas.push({ q: "2026-12-18", acertou: true });
    ok((await api.estDesfazer(p.id)).motivo === "respondida" && api.qsTodas().length === 1, "E2: desfazer apagou questão já respondida");
    api.qsTodas()[0].tentativas = [];
    ok((await api.estDesfazer(p.id)).ok && api.qsTodas().length === 0, "E2: desfazer das questões");
  }

  /* leis */
  {
    const { api, propor } = preparar();
    api.leiGuardar({ id: "ctn", nome: "Lei 5.172/1966 (CTN)", texto: "Art. 1º Esta Lei regula.\nArt. 2º O sistema tributário.", topicos: [K] });
    const [p] = await propor("leis.ligar", {}, 1);
    const ch = "direito tributário›princípios da lei 5.172/1966";
    ok(p.itens.length === 1 && p.itens[0].k === ch && p.itens[0].antes === "" && /CTN/.test(p.itens[0].depois), "leis: a ligação que falta: " + JSON.stringify(p.itens));
    await api.estAceitar([p.id]);
    ok(api.leisDoTopico(ch).length === 1, "leis: não ligou");
    await api.estDesfazer(p.id);
    ok(api.leisDoTopico(ch).length === 0 && api.leisDoTopico(K).length === 1, "E2: desfazer da lei tirou ligação que já existia");
    const [u] = await propor("leis.ligar", Object.assign({ lei: "ctn" }, PT));
    await api.estAceitar([u.id]);
    ok(api.leisDoTopico(KP).length === 1, "leis: uma ligação só");
  }

  /* E5/E7 a tela */
  {
    const { api, propor, T, el, fila } = preparar();
    await api.estIniciar();
    ok(el("btnEsteira").textContent === "📥", "E7: botão sem propostas: " + el("btnEsteira").textContent);
    const [p] = await propor("material.anexarCartoes", Object.assign({ texto: "Usa-se crase na locução 'à medida que'? :: Sim, é locução conjuntiva feminina." }, CR));
    const [q] = await propor("material.anexarCartoes", Object.assign({ texto: "Pode haver crase antes de verbo no infinitivo? :: Não, o verbo não aceita artigo feminino." }, PT));
    ok(el("btnEsteira").textContent === "📥 2 para conferir", "E7: o botão do topo não conta: " + el("btnEsteira").textContent);
    await api.estAbrir();
    const lista = el("estLista"), tx = () => lista.textContent;
    ok(el("dlgEsteira").open && /Como era/.test(tx()) && /Como fica/.test(tx()) && /Não existia/.test(tx()) && /à medida que/.test(tx()), "E7: a tela não mostra como era e como fica: " + tx().slice(0, 300));
    ok(el("btnEstTudo").textContent === "✓ Aceitar 1 sem alerta" && !el("btnEstTudo").hidden, "E4: o aceitar tudo contou o que tem alerta: " + el("btnEstTudo").textContent);
    el("btnEstAbre_" + q.id).onclick();
    ok(/Você já tem um parecido em Português › Crase/.test(tx()), "E7: não mostra o parecido: " + tx());
    /* E5 ajustar */
    ok(await api.estAjustar(p.id, p.itens[0].k, "sem formato de cartão") === false && est(api, p.id).itens[0].depois === p.itens[0].depois, "E5: ajuste que não forma cartão passou");
    ok(await api.estAjustar(p.id, p.itens[0].k, "À medida que leva acento grave? :: Sim, leva.") === true, "E5: ajuste válido recusado");
    /* E5 recusar e voltar */
    const era = T(KP);
    await el("btnEstRec_" + q.id).onclick();
    ok(est(api, q.id).estado === "recusada" && T(KP) === era && el("btnEsteira").textContent === "📥 1 para conferir", "E5: recusar");
    ok((await api.estVoltar(q.id)) && est(api, q.id).estado === "pendente", "E5: a recusada não volta");
    /* o rodapé aceita só a sem alerta */
    api.estPintar();
    await el("btnEstTudo").onclick();
    ok(/À medida que leva acento grave/.test(T(K)) && T(KP) === era && est(api, q.id).estado === "pendente", "E4: aceitar tudo: " + T(K));
    ok(fila.lista.length === 2, "E7: a fila não foi guardada");
    el("btnEstAba_feito").onclick();
    ok(/aceita/.test(tx()) && !!el("btnEstDes_" + p.id), "E7: a aba das decididas não mostra o desfazer");
    await el("btnEstDes_" + p.id).onclick();
    ok(!/À medida que leva/.test(T(K)), "E2: desfazer pela tela");
    /* recarregar: outra sessão lê a mesma fila */
    const r2 = preparar();
    r2.fila.lista = fila.lista;
    await r2.api.estIniciar();
    ok(r2.el("btnEsteira").textContent === "📥 2 para conferir", "E7: as propostas não sobreviveram ao recarregar");
  }

  /* o app procura sozinho */
  {
    const { api, el, T } = preparar();
    api.cqGravar(KP, VIRG + "\n" + VERBO, PT);
    const a = T(K) + T(KP);
    await api.estAcaoSugerir();
    ok(api.estPendentes().length === 1 && api.estPendentes()[0].tipo === "repetido" && T(K) + T(KP) === a, "sugerir: não propôs o repetido (ou mexeu no material)");
    await api.estAcaoSugerir();
    ok(api.estPendentes().length === 1, "sugerir: duas vezes duplicou a proposta");
  }

  /* 8 BACKUP: as pendentes vão no arquivo e voltam; as decididas ficam no aparelho */
  {
    const um = preparar();
    const [p1] = await um.propor("cartoes.anexar", { texto: "O que é crase? :: Fusão de a com a." }).catch(() => []) || [];
    const [p] = await um.propor("material.anexarCartoes", { disciplina: CR.disciplina, topico: CR.topico, texto: "Quando a crase é proibida? :: Antes de palavra masculina." }, 1);
    const [q] = await um.propor("material.anexarCartoes", { disciplina: PT.disciplina, topico: PT.topico, texto: "Para que serve o ponto e vírgula? :: Separar itens de uma enumeração." }, 1);
    const n0 = um.api.estPendentes().length;
    await um.api.estRecusar([q.id]);
    const bk = JSON.parse(JSON.stringify(um.api.montarBackup()));
    const noArq = JSON.parse(bk.dados.material.eac_esteira || "[]");
    ok(noArq.length === n0 - 1 && noArq.some((x) => x.id === p.id) && !noArq.some((x) => x.id === q.id), "8 o arquivo não leva só as pendentes: " + noArq.map((x) => x.estado));
    ok(bk.resumo.propostas === n0 - 1, "8 o resumo do arquivo não conta as propostas: " + bk.resumo.propostas);

    /* outro aparelho: tem uma pendente dele e uma decidida */
    const dois = preparar();
    const [d1] = await dois.propor("material.anexarCartoes", { disciplina: CR.disciplina, topico: CR.topico, texto: "Há crase antes de pronome pessoal? :: Não." }, 1);
    const [d2] = await dois.propor("material.anexarCartoes", { disciplina: CR.disciplina, topico: CR.topico, texto: "Há crase antes de 'casa' sem adjunto? :: Não há." }, 1);
    await dois.api.estRecusar([d2.id]);
    const linha = dois.api.compararBackup(bk).linhas.filter((l) => l.chave === "propostas")[0];
    ok(linha && linha.agora === 1 && linha.backup === n0 - 1, "8 a conferência não mostra as propostas: " + JSON.stringify(linha));
    ok(dois.api.bkMudancasDeConteudo(bk).partes.some((x) => x.chave === "eac_esteira"), "8 a conferência não diz que as propostas mudam");
    const ruim = noArq.concat([{ id: "x", tipo: "inventado", comando: "nada", itens: [{ k: 1 }] }, null]);
    bk.dados.material.eac_esteira = JSON.stringify(ruim.map((x) => (x && x.id === p.id ? Object.assign({}, x, { estado: "aplicada", recibo: {} }) : x)));
    dois.api.restaurarBackup(bk);
    await dois.api.bkAguardarGravacoes();
    await dois.api.estCarregar();
    const pend = dois.api.estPendentes();
    ok(pend.length === n0 - 1 && pend.every((x) => x.estado === "pendente" && !x.recibo), "8 o restauro não trouxe as pendentes: " + pend.length);
    ok(!pend.some((x) => x.id === d1.id) && dois.api.estListaVer().some((x) => x.id === d2.id), "8 o restauro não trocou as pendentes, ou apagou as decididas daqui");
    ok(dois.fila.lista.length === dois.api.estListaVer().length, "8 a fila restaurada não foi gravada");
    const r = await dois.api.estAceitar([p.id]);
    ok(r.itens === 1 && /palavra masculina/.test(dois.T(K)), "8 a proposta restaurada não pôde ser aceita: " + JSON.stringify(r));

    /* um arquivo de antes da esteira não mexe na fila, nem aparece como perda */
    const velho = JSON.parse(JSON.stringify(dois.api.montarBackup()));
    delete velho.dados.material.eac_esteira;
    const [d3] = await dois.propor("material.anexarCartoes", { disciplina: CR.disciplina, topico: CR.topico, texto: "Há crase em 'a prazo'? :: Não, prazo é masculino." }, 1);
    ok(!dois.api.compararBackup(velho).linhas.some((l) => l.chave === "propostas"), "8 arquivo antigo aparece como perda de propostas");
    dois.api.restaurarBackup(velho); await dois.api.bkAguardarGravacoes();
    ok(dois.api.estPendentes().some((x) => x.id === d3.id), "8 arquivo antigo apagou as pendentes");

    /* esvaziar a esteira não pausa o automático; a queda de verdade continua pausando */
    ok(dois.api.bkaEncolheu({ propostas: 40, questoes: 5 }, { propostas: 0, questoes: 5 }).length === 0, "8 conferir a esteira pausaria o backup automático");
    ok(dois.api.bkaEncolheu({ propostas: 40, questoes: 5 }, { propostas: 0, questoes: 0 }).length === 1, "8 a perda de questões deixou de pausar");

    /* fila que falha ou não responde: o backup sai, sem essa parte (e não com "nenhuma"), e desfazer um restauro não a esvazia */
    for (const [nome, ler] of [["falha", async () => { throw new Error("idb"); }], ["não responde", () => new Promise(() => {})]]) {
      const tres = preparar();
      tres.api.estLidaZerar();
      tres.api.estLojaDefinir({ ler, gravar: async () => {} });
      const saiu = await Promise.race([tres.api.bkEsperarDados().then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]);
      ok(saiu, "8 a fila que " + nome + " prendeu o backup");
      ok(tres.api.montarBackup().dados.material.eac_esteira === undefined, "8 a fila que " + nome + " virou 'nenhuma proposta' no arquivo");
    }
    {
      const q = preparar();
      q.api.estLidaZerar();
      q.fila.lista = noArq;
      await q.api.bkEsperarDados();
      ok(JSON.parse(q.api.montarBackup().dados.material.eac_esteira || "[]").length === noArq.length, "8 o backup não esperou a fila chegar");
    }
  }

  /* E9 (19.310.0) o painel explica cada decisão: o grupo diz o que o aceite faz, o alerta diz o quê, o repetido mostra o que
   * fica e o que vai para a lixeira, a proposta grande abre numa amostra, e o rodapé tem um botão principal e o "⋯ Mais" com o .txt */
  {
    const { api, propor, el, janela } = preparar();
    await api.estIniciar();
    const blobs = [], urlEra = janela.URL.createObjectURL;
    janela.URL.createObjectURL = (b) => { blobs.push(b); return "blob:"; };
    const L = [];
    const PERG = ["Ocorre crase antes de nomes de cidade sem determinante?", "A expressão 'à vista' recebe acento grave?", "Pronome demonstrativo aquele admite crase?",
      "Diante de palavra masculina, há crase?", "Antes de pronome de tratamento como Vossa Senhoria cabe crase?", "Na indicação de horas exatas usa-se crase?",
      "O termo 'a distância' indeterminada exige acento?", "Com a palavra casa no sentido de lar há crase?", "Locução prepositiva à custa de leva crase?",
      "Quando o verbo ir rege destino feminino determinado aparece crase?", "Pronomes possessivos femininos tornam a crase facultativa?", "Entre palavras repetidas como face a face existe crase?"];
    for (let i = 1; i <= 12; i++) {
      const q = PERG[i - 1].replace("?", " (P" + i + ")?");
      L.push(q + " :: Sim, sempre ocorre. :: regra", q + " :: " + (i >= 11 ? "Depende da regência verbal." : "Sim, sempre ocorre.") + " :: regra\n+ Literalidade — exemplo " + i);
    }
    api.cqGravar(K, L.join("\n"), CR);
    const [p] = await propor("cartoes.juntarRepetidos", {}, 1);
    /* outra grande, de outra disciplina: fica fechada, e é nela que o "Conferir 5" aparece */
    const KT = "direito tributário›impostos da união", TR = { disciplina: "Direito Tributário", topico: "Impostos da União" };
    const TRIB = ["Imposto de importação respeita a anterioridade anual?", "Quem institui o ITR segundo a Constituição?", "IPI pode ter alíquota alterada por decreto?",
      "Empréstimo compulsório exige lei complementar?", "Imposto sobre grandes fortunas já foi instituído?", "IOF incide sobre operações com ouro ativo financeiro?",
      "Contribuição de melhoria tem como limite o custo da obra?", "Taxa pode ter base de cálculo própria de imposto?", "Isenção heterônoma é admitida em tratados internacionais?",
      "Imunidade recíproca alcança empresas públicas exploradoras de atividade econômica?", "Lançamento por homologação admite decadência quinquenal?", "Denúncia espontânea afasta a multa moratória?"];
    api.cqGravar(KT, TRIB.map((q) => [q + " :: Sim, sempre ocorre. :: regra", q + " :: Sim, sempre ocorre. :: regra\n+ Literalidade — exemplo"].join("\n")).join("\n"), TR);
    const [p2] = await propor("cartoes.juntarRepetidos", { disciplina: "Direito Tributário" }, 1);
    ok(p && p.itens.length === 12 && p.itens.filter((x) => (x.avisos || []).length).length === 2, "E9 preparo: " + JSON.stringify(p && p.itens.map((x) => x.avisos)));
    await api.estAbrir();
    const tx = () => el("estLista").textContent, res = () => el("estResumo").textContent;
    ok(/Cartões repetidos/.test(tx()) && /fica um só, o mais completo/.test(tx()) && /lixeira \(dá para desfazer\)/.test(tx()), "E9a o grupo não explica a decisão: " + tx().slice(0, 300));
    ok(/2 com alerta: as respostas são diferentes/.test(tx()) && !/⚠ 2 com alerta$/.test(tx()), "E9b o alerta não diz o quê: " + tx().slice(0, 400));
    ok(/^2 decisões esperando você, com 24 itens/.test(res()) && !/\(s\)/.test(res()), "E9c plural: " + res());
    /* a primeira abre sozinha, já na amostra; a segunda, fechada, pede a amostra antes do aceite */
    ok(el("btnEstAc_" + p.id) && !el("btnEstAmostra_" + p.id), "E9d a aberta não tem o aceite");
    ok(el("btnEstAmostra_" + p2.id) && /Conferir 5/.test(el("btnEstAmostra_" + p2.id).textContent) && !el("btnEstAc_" + p2.id), "E9d a proposta grande deixou aceitar sem abrir");
    ok(el("btnEstTudo").hidden, "E9d o rodapé aceita a grande sem ninguém olhar");
    el("btnEstAmostra_" + p2.id).onclick();
    ok(el("btnEstAc_" + p2.id) && !el("btnEstAmostra_" + p.id) && el("btnEstAc_" + p.id), "E9d depois da amostra da segunda, as duas aceitam");
    ok(!el("btnEstTudo").hidden && el("btnEstTudo").textContent === "✓ Aceitar 1 sem alerta", "E9d vista a amostra, o rodapé conta a grande: " + el("btnEstTudo").textContent);
    el("btnEstAbre_" + p.id).onclick();
    ok(/Amostra: 5 de 12, os com alerta primeiro\. Os outros 7/.test(tx()), "E9e a amostra não se apresenta: " + tx().slice(0, 500));
    /* os dois com alerta são os últimos da lista (P11, P12): na amostra, vêm antes de todos */
    const p11 = tx().indexOf("(P11)"), p12 = tx().indexOf("(P12)"), p1 = tx().indexOf("(P1)");
    ok(p11 >= 0 && p12 >= 0 && p1 > p12 && tx().indexOf("(P4)") < 0, "E9e os com alerta não vieram primeiro: " + [p11, p12, p1]);
    ok(/Fica/.test(tx()) && /Vai para a lixeira \(1\)/.test(tx()) && !/Como era/.test(tx()), "E9f o repetido ainda fala em como era: " + tx().slice(0, 600));
    ok(el("btnEstAc_" + p.id) && /Aceitar 10, deixar 2 de fora/.test(el("btnEstAc_" + p.id).textContent), "E9g depois da amostra, o aceite não apareceu");
    /* fechar não volta a pedir amostra */
    el("btnEstAbre_" + p.id).onclick();
    ok(!el("btnEstAmostra_" + p.id) && el("btnEstAc_" + p.id), "E9g fechar voltou a pedir a amostra");
    /* as duas grandes decididas: o resto do teste trata de uma só */
    await el("btnEstRec_" + p2.id).onclick();
    /* rodapé: um botão azul; o resto no "⋯ Mais" */
    await propor("material.anexarCartoes", Object.assign({ texto: "A vírgula separa o aposto explicativo? :: Sim, sempre entre vírgulas." }, PT));
    api.estPintar();
    ok(/btn-azul/.test(el("btnEstTudo").className) && !el("btnEstTudo").hidden && el("btnEstTudo").textContent === "✓ Aceitar 1 sem alerta", "E9h o principal: " + el("btnEstTudo").className + " " + el("btnEstTudo").textContent);
    ok(el("estChips").children.length === 2 && !el("estChips").hidden && !/Cartões novos/.test(el("estFiltros").textContent), "E9i os tipos não foram para a segunda linha");
    ok(/^2 decisões esperando você, com 13 itens/.test(res()), "E9c plural com itens: " + res());
    ok(el("estMaisMenu").hidden && !el("btnEsrMais").hidden, "E9j o menu começa fechado");
    el("btnEsrMais").onclick();
    ok(!el("estMaisMenu").hidden && el("btnEsrMais").getAttribute("aria-expanded") === "true" && !el("btnEstBaixar").hidden, "E9j o Mais não abriu");
    el("btnEstBaixar").onclick();
    ok(/easyankicards-decisoes-\d{4}-\d\d-\d\d\.txt/.test(el("toast").textContent) && el("estMaisMenu").hidden, "E9k baixar sem aviso: " + el("toast").textContent);
    ok(blobs.length === 1, "E9k o arquivo não foi gerado: " + blobs.length);
    janela.URL.createObjectURL = urlEra;
    ok((api.registroAtual() || []).some((e) => e.tipo === "ESTEIRA" && /baixado/.test(e.msg) && /2 decisão/.test(e.extra || "")), "E9k baixar não ficou no registro");
    const txt = api.estTextoDecisoes(api.estVisiveis(), false);
    ok(/CARTÕES REPETIDOS\n\(Cartões com a mesma pergunta/.test(txt), "E9l o texto não explica o grupo: " + txt.slice(0, 300));
    ok(api.estBaixarDecisoes([]) === "", "E9k baixar sem nada");
  }

  /* E10 (19.315.0) o "copiar esta" de um grupo grande: os com alerta vêm primeiro, com o motivo e as cópias que iriam para a
   * lixeira; o fim pede decisão por número. E a tela cheia: o botão ⛶ liga, fica guardado e o painel abre como estava. */
  {
    const { api, el, janela } = preparar();
    await api.estIniciar();
    const it = (i, av) => ({ k: "k" + i, forma: "repetido", onde: "D › T" + i, depois: "Pergunta " + i + "? :: Resposta " + i + ".",
      lista: [{ onde: "D › T" + i, bloco: "Pergunta " + i + "? :: Resposta " + i + "." }, { onde: "D › Outro " + i, bloco: "Pergunta " + i + " de novo? :: Outra resposta " + i + "." }],
      avisos: av ? [{ c: av }] : [] });
    const itens = [];
    for (let i = 1; i <= 20; i++) itens.push(it(i, i === 15 ? "resposta" : i === 18 ? "outro_topico" : ""));
    const p = { id: "pz", comando: "cartoes.juntarRepetidos", tipo: "repetido", titulo: "Juntar 20 grupos de repetidos", onde: "D", estado: "pendente", itens };
    const tx = api.estTextoDecisoes([p], true);
    const L = tx.split("\n");
    const i1 = L.findIndex((l) => /^   1\) /.test(l)), i2 = L.findIndex((l) => /^   2\) /.test(l)), i3 = L.findIndex((l) => /^   3\) /.test(l));
    ok(/Os 2 com alerta vêm primeiro/.test(tx), "E10a não avisa que os com alerta vêm primeiro: " + tx.slice(0, 300));
    ok(/^   1\) ⚠ as respostas são diferentes: pode não ser repetido — 2 cópias viram uma: Pergunta 15\?/.test(L[i1]) && /^   2\) ⚠ sai de outro tópico — 2 cópias viram uma: Pergunta 18\?/.test(L[i2]), "E10b os com alerta não vieram primeiro, com o motivo: " + L[i1] + " | " + L[i2]);
    ok(/fica \(D › T15\): Pergunta 15\? → Resposta 15\./.test(tx) && /vai para a lixeira \(D › Outro 15\): Pergunta 15 de novo\? → Outra resposta 15\./.test(tx), "E10c as cópias do item com alerta não aparecem: " + tx.slice(0, 600));
    ok(/^   3\) 2 cópias viram uma: Pergunta 1\?/.test(L[i3]) && !/vai para a lixeira \(D › Outro 1\)/.test(tx), "E10d o sem alerta veio com as cópias ou fora de ordem: " + L[i3]);
    ok(/… e mais 8 sem alerta\./.test(tx) && (tx.match(/^   \d+\) /gm) || []).length === 12, "E10e a conta dos que ficaram de fora: " + (tx.match(/^   \d+\) /gm) || []).length);
    ok(/diga pelo número quais juntar e quais deixar de fora/.test(tx), "E10f o fim não pede a decisão por número");
    /* muitos com alerta: todos aparecem (até 30), mesmo passando de 12 */
    const muitos = { id: "pm", comando: "cartoes.juntarRepetidos", tipo: "repetido", titulo: "Juntar 40", onde: "D", estado: "pendente", itens: Array.from({ length: 40 }, (_, i) => it(i + 1, "resposta")) };
    const tm = api.estTextoDecisoes([muitos], true);
    ok((tm.match(/^   \d+\) ⚠/gm) || []).length === 30 && /… e mais 10\./.test(tm), "E10g os com alerta acima de 12 não apareceram: " + (tm.match(/^   \d+\) ⚠/gm) || []).length);
    /* sem alerta nenhum: o texto de antes */
    const limpo = { id: "pl", comando: "cartoes.juntarRepetidos", tipo: "repetido", titulo: "Juntar 2", onde: "D", estado: "pendente", itens: [it(1), it(2)] };
    const tl = api.estTextoDecisoes([limpo], true);
    ok(!/com alerta vêm primeiro|lixeira|^   \d+\) ⚠/m.test(tl) && /O que decidir: aceitar, recusar, ajustar ou deixar para depois\?/.test(tl), "E10h sem alerta mudou: " + tl);
    /* os itens daqui não existem no material: o impedimento conta como alerta (antes saía "0 de 2 com alerta") */
    ok(/⚠ 2 de 2 com alerta: o original mudou/.test(tl), "E10o a conta do impedimento: " + tl.split("\n")[2]);
    /* o texto de todas continua curto, sem os itens */
    ok(!/fica \(D/.test(api.estTextoDecisoes([p], false)), "E10i o texto de todas trouxe os itens");

    /* a tela cheia */
    const d = el("dlgEsteira"), b = el("btnEstCheia");
    ok(b && !d.classList.contains("esr-cheia") && b.getAttribute("aria-pressed") === "false" && b.title === "Tela cheia: a lista ocupa a janela toda", "E10j o botão ⛶ não começa desligado: " + (b && b.title));
    b.onclick();
    ok(d.classList.contains("esr-cheia") && b.getAttribute("aria-pressed") === "true" && b.title === "Sair da tela cheia" && janela.localStorage.getItem("eac_est_cheia") === "1", "E10k a tela cheia não ligou");
    ok((api.registroAtual() || []).some((e) => e.tipo === "ESTEIRA" && /tela cheia ligada/.test(e.msg)), "E10l a tela cheia não ficou no registro");
    d.classList.remove("esr-cheia");
    await api.estAbrir();
    ok(d.classList.contains("esr-cheia"), "E10m ao abrir de novo, a tela cheia não voltou");
    b.onclick();
    ok(!d.classList.contains("esr-cheia") && b.getAttribute("aria-pressed") === "false" && !janela.localStorage.getItem("eac_est_cheia"), "E10n a tela cheia não desligou");
  }

  /* E11 (19.316.0) o tipo à vista e a disciplina fora do cinza: ícone no cabeçalho do grupo, no filtro e em cada proposta;
   * a disciplina da proposta e a do caminho "Fica / Vai para a lixeira" em destaque */
  {
    const { api, propor, el, janela } = preparar();
    janela.localStorage.setItem("eac_agentes", JSON.stringify({ ag: { "-": { nome: "", bloq: [], barrados: {} } } }));
    await api.estIniciar();
    await propor("material.anexarCartoes", Object.assign({ texto: "O imobilizado entra no ativo não circulante? :: Sim." }, CR));
    await propor("material.anexarCartoes", Object.assign({ texto: "A crase antes de hora exata é obrigatória? :: Sim." }, PT));
    await propor("edital.ajustar", { fonte: "teste", ficha: { salario: "R$ 9.000,00" } });
    await api.estAbrir();
    const lista = el("estLista");
    const achar = (r, f, acc) => { acc = acc || []; Array.from(r.children || []).forEach((x) => { if (f(x)) acc.push(x); achar(x, f, acc); }); return acc; };
    const cls = (x, c) => String(x.className || "").split(/\s+/).indexOf(c) >= 0;
    const cabs = achar(lista, (x) => cls(x, "esr-gr-cab"));
    const icCab = cabs.map((c) => (achar(c, (x) => cls(x, "esr-ic-gr"))[0] || {}).textContent || "");
    ok(icCab.indexOf("🃏") >= 0 && icCab.indexOf("📄") >= 0, "E11a o cabeçalho do grupo sem o ícone do tipo: " + JSON.stringify(icCab));
    const props = achar(lista, (x) => cls(x, "esr-prop"));
    const icP = props.map((p) => (achar(p, (x) => cls(x, "esr-ic-prop"))[0] || {}).textContent || "");
    ok(props.length >= 2 && icP.every((x) => x === "🃏" || x === "📄"), "E11b a proposta sem o ícone: " + JSON.stringify(icP));
    ok(achar(lista, (x) => cls(x, "esr-ic")).every((x) => x.getAttribute("aria-hidden") === "true"), "E11c o ícone não está escondido do leitor de tela");
    const f1 = el("btnEstF_cartao_novo"), f2 = el("btnEstF_edital");
    ok(f1 && /^🃏 Cartões novos \d/.test(f1.textContent) && f2 && /^📄 Dados do edital 1/.test(f2.textContent), "E11d o filtro sem ícone: " + (f1 && f1.textContent) + " | " + (f2 && f2.textContent));
    const onde = achar(lista, (x) => cls(x, "esr-onde")).filter((o) => /›/.test(o.textContent));
    ok(onde.length >= 2 && onde.every((o) => { const b = achar(o, (x) => cls(x, "esr-disc"))[0]; return b && b.textContent === CR.disciplina && /^Português › /.test(o.textContent); }), "E11e a disciplina da proposta sem destaque: " + JSON.stringify(onde.map((x) => x.textContent)));
    const css = api.cssDoApp ? api.cssDoApp() : require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(/\.esr-onde\{[^}]*color:var\(--sutil\)/.test(css) && /\.esr-disc\{[^}]*color:var\(--texto\)/.test(css) && /\.esr-gr-cab\{background:/.test(css), "E11f o CSS da faixa e da disciplina");
    const d = api.estOndeEl("esr-rot-par", "Direito Financeiro › Créditos Adicionais");
    const b = achar(d, (x) => cls(x, "esr-disc"))[0];
    ok(b && b.textContent === "Direito Financeiro" && d.textContent === "Direito Financeiro › Créditos Adicionais", "E11g o caminho sem a disciplina em destaque: " + d.textContent);
    const s = api.estOndeEl("esr-rot-par", "Só a disciplina");
    ok(achar(s, (x) => cls(x, "esr-disc"))[0].textContent === "Só a disciplina", "E11h o caminho sem tópico");
  }

  /* o histórico tem teto; as que esperam nunca saem */
  {
    const { api } = preparar();
    const L = [];
    for (let i = 0; i < 100; i++) L.push({ id: "a" + i, estado: i % 4 ? "aplicada" : "pendente", decidida: "2026-12-" + String(10 + (i % 18)) });
    const r = api.estPodar(L);
    ok(r.filter((p) => p.estado === "pendente").length === 25 && r.length === 85, "podar: " + r.length);
    const x = api.estTrecho("a\nb\nc\nd\ne\nf\ng", "a\nb\nc\nd\nX\nf\ng");
    ok(x.antes === "…\nc\nd\ne\nf\n…" && x.depois === "…\nc\nd\nX\nf\n…", "trecho: " + JSON.stringify(x));
  }

  return falhas;
}

module.exports = { testes };
