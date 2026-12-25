/* =====================================================================
 * O PAINEL COM MUITA COISA, "PRECISA DE VOCÊ" E A LEI POR ETAPAS (19.297.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. Muita proposta não vira rolagem: só um grupo aberto, poucas por grupo, uma aberta por vez, "ver mais".
 *  P2. "Uma por vez": uma decisão na tela, anda sozinha para a próxima; nos itens, "entra" e "fica de fora" valem no aceite.
 *  P3. "Deixar para depois" tira da frente, da contagem e do aceite em lote, mas não some; dá para trazer de volta.
 *  P4. O texto rápido numera as decisões na ordem da tela, com o alerta e o que falta, curto, e aparece se não der para copiar.
 *  A1. O pedido de ajuda vem primeiro, não entra em lote, e a resposta chega ao agente uma vez só; lida, não se desfaz.
 *  L1. leis.incluir não aceita texto de lei; a que já está na biblioteca é recusada; sem arquivo, é "precisa de você".
 *  L2. O arquivo entregue é lido e limpo com as decisões da tela; aceitar cria a lei, liga aos tópicos e tira da lista das que faltam.
 *  L3. Arquivo de outra lei: alerta, e os tópicos não vão junto. Lei nunca entra no "aceitar tudo sem alerta".
 *  L4. Desfazer tira a lei se ninguém mexeu nela; se mexeu, não apaga.
 *  L5. Vários arquivos: cada um na sua lei; o que ninguém pediu vira item novo.
 *  L6. "Leis que faltam" no Pedir à IA: pede só endereço, lê LEI/DUVIDA, e a que a IA não achou também vai ao painel.
 *  L7. Dispensar tira da lista das que faltam, e desfazer devolve.
 *  L9. A lei federal conhecida já vem com a página do Planalto, sem IA; a de outro ano, do estado ou do município, não.
 *  L10. A leitura não perde o começo da lei: página em UTF-16, artigo fora do bloco, "Art . 1º", remissão na margem.
 *  L11. A lei citada pelo nome e pelo número é um pedido só, o arquivo acha os dois, e nenhum continua faltando.
 *  L8. As leis reais do acervo passam pelo caminho inteiro com os artigos certos (quando a pasta existe).
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const utf16 = (t) => { const b = Buffer.from("\ufeff" + t, "utf16le"); return new Uint8Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

const EDITAL = [
  "# Concurso Teste | prova: 2027-03-14 | horas: 20",
  "@ Direito Administrativo :: 10q", "+ Processo administrativo (Lei 9.784/1999) :: 5", "+ Prazos da Lei 9.784/1999 :: 3", "+ Improbidade (Lei 8.429/1992) :: 3",
  "@ Português :: 5q", "+ Crase :: 2", "+ Pontuação :: 2",
].join("\n");
const CR = { disciplina: "Português", topico: "Crase" }, K = "português›crase";
const lei = (num, data, n, ementa) => "LEI Nº " + num + ", DE " + data + "\n" + ementa + "\nO PRESIDENTE DA REPÚBLICA Faço saber que o Congresso Nacional decreta e eu sanciono a seguinte Lei:\n"
  + Array.from({ length: n }, (_, i) => "Art. " + (i + 1) + (i < 9 ? "º" : ".") + " Este é o dispositivo número " + (i + 1) + " da lei, com regra própria e completa.").join("\n");
const L9784 = lei("9.784", "29 DE JANEIRO DE 1999", 12, "Regula o processo administrativo no âmbito da Administração Pública Federal.");
const L8429 = lei("8.429", "2 DE JUNHO DE 1992", 10, "Dispõe sobre as sanções aplicáveis em virtude da prática de atos de improbidade administrativa.");
const L8666 = lei("8.666", "21 DE JUNHO DE 1993", 11, "Institui normas para licitações e contratos da Administração Pública.");
const FRUTAS = ["abacate", "banana", "caju", "damasco", "embaúba", "figo", "goiaba", "hortelã", "ingá", "jaca", "kiwi", "limão", "manga", "nectarina"];

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const preparar = async (edital) => {
    /* (19.313.0) o agente sem nome destes testes pode propor leis (agente novo nasce com lei_nova bloqueada) */
    const r = rodar({ lojaInicial: { eac_agentes: JSON.stringify({ ag: { "-": { nome: "", bloq: [], barrados: {} } } }), eac_editais: JSON.stringify([{ id: "ed1", nome: "Concurso Teste", texto: edital || EDITAL, progresso: {} }]), eac_edital_atual: "ed1" } });
    const { api, janela } = r;
    const antes = { copias: [], ler: async () => antes.copias, gravar: async (l) => { antes.copias = l; } };
    api.bkAntesLojaDefinir(antes);
    const fila = { lista: [], ler: async () => JSON.parse(JSON.stringify(fila.lista)), gravar: async (l) => { fila.lista = JSON.parse(JSON.stringify(l)); } };
    api.estLojaDefinir(fila);
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.leiIniciar(); api.piaIniciar();
    const el = (x) => r.doc.getElementById(x);
    const exec = (n, a) => janela.eac.executar(n, a);
    const est = (id) => api.estListaVer().find((p) => p.id === id);
    const secoes = () => { const L = []; const anda = (r) => Array.from(r.children || []).forEach((x) => { if (/esr-prop(?: |$)/.test(x.className)) L.push(x); else anda(x); }); anda(el("estLista")); return L; };
    const arq = (nome, texto) => ({ name: nome, text: async () => texto, arrayBuffer: async () => new TextEncoder().encode(texto).buffer });
    return Object.assign(r, { el, exec, est, secoes, arq, fila });
  };
  /* n resumos-cartão de frentes bem diferentes, uma proposta cada */
  const muitas = async (c, n) => { for (let i = 0; i < n; i++) { const x = await c.exec("cartoes.anexar", { texto: "Onde nasce a fruta " + FRUTAS[i] + "? :: No quintal " + (i * 7 + 3) + ", perto do muro da casa antiga, onde a terra é funda e recebe sol durante a manhã inteira.\n+ Saiba mais — a muda pega melhor no começo das chuvas.", motivo: "m" + i }); ok(x.ok, "preparo: " + JSON.stringify(x)); } };

  /* P1, P3 */
  {
    const c = await preparar(), { api, el, exec, secoes, est } = c;
    await muitas(c, 12);
    await exec("ajuda.pedir", { pergunta: "Qual das duas versões?", opcoes: ["A de 2024", "A de 1994"], tentei: "procurei em dois sites" });
    api.estIniciar(); await api.estAbrir();
    const g = api.estVisiveisVer().map((p) => api.estGrupo(p));
    ok(g[0] === "precisa" && g.lastIndexOf("precisa") === 0, "P1 'precisa de você' não veio primeiro: " + g);
    ok(secoes().length === 1, "P1 com 13 decisões, só o primeiro grupo devia abrir: " + secoes().length);
    ok(/🙋 1/.test(el("btnEsteira").textContent) && /13 para conferir/.test(el("btnEsteira").textContent), "P1 o botão do topo: " + el("btnEsteira").textContent);
    ok(/Ver uma por vez/.test(el("estResumo").textContent), "P1 com muitas, não sugeriu o 'uma por vez'");
    el("btnEstGr_cartao_novo").onclick();
    ok(secoes().length === 1 + 6, "P1 o grupo devia mostrar 6 e o 'ver mais': " + secoes().length);
    el("btnEstMais_cartao_novo").onclick();
    ok(secoes().length === 1 + 12, "P1 'ver mais' não mostrou o resto: " + secoes().length);
    const ps = api.estVisiveisVer();
    el("btnEstAbre_" + ps[1].id).onclick(); el("btnEstAbre_" + ps[2].id).onclick();
    ok(el("estLista").querySelectorAll ? (el("btnEstAbre_" + ps[2].id).getAttribute("aria-expanded") === "true" && el("btnEstAbre_" + ps[1].id).getAttribute("aria-expanded") === "false") : true, "P1 duas abertas ao mesmo tempo");
    /* depois */
    await el("btnEstDepois_" + ps[2].id).onclick(); await new Promise((r) => setTimeout(r, 5));
    ok(est(ps[2].id).adiada && api.estGrupo(est(ps[2].id)) === "depois" && api.estAgora().length === 12, "P3 não foi para depois");
    ok(/12 para conferir/.test(el("btnEsteira").textContent), "P3 a adiada ainda conta no topo: " + el("btnEsteira").textContent);
    ok(!api.estSemAlertaVer().some((p) => p.id === ps[2].id) && api.estSemAlertaVer().length === 11, "P3 adiada (ou pergunta) no aceitar em lote: " + api.estSemAlertaVer().length);
    ok(api.estVisiveisVer().slice(-1)[0].id === ps[2].id, "P3 a adiada devia ficar por último");
    await api.estAcaoAdiar([ps[2].id], false);
    ok(!est(ps[2].id).adiada && api.estAgora().length === 13, "P3 não voltou");
  }
  /* P2 */
  {
    const c = await preparar(), { api, el, exec, secoes, est } = c;
    const x = await exec("material.anexarCartoes", Object.assign({ texto: "Vai crase antes de masculino? :: Não vai.\nVai crase antes de verbo? :: Não vai, verbo não tem artigo.\nVai crase em à moda de? :: Sim, mesmo oculta." }, CR));
    await muitas(c, 2);
    api.estIniciar(); await api.estAbrir();
    el("btnEstUm").onclick();
    ok(secoes().length === 1, "P2 mais de uma decisão na tela: " + secoes().length);
    const ordem = api.estVisiveisVer().map((p) => p.id), alvo = x.ids[0];
    for (let i = 0; i < ordem.indexOf(alvo); i++) el("btnEstUmProx").onclick();
    ok(secoes()[0].id === "estP_" + alvo, "P2 não chegou à proposta de 3 itens");
    const P3 = est(alvo), na = P3.itens.find((y) => /verbo/.test(y.depois)).k;
    api.estItensOrdem(P3).map((y) => y.k).forEach((k) => el("btnEstIt_" + (k === na ? "nao" : "sim") + "_" + alvo + "_" + k).onclick());
    ok(/Você viu todos/.test(el("estLista").textContent) && /^2 entram\. 1 recusado\./.test(el("estBarra").textContent), "P2 o resumo dos itens: " + el("estBarra").textContent);
    await el("btnEstAc_" + alvo).onclick(); await new Promise((r) => setTimeout(r, 5));
    ok(est(alvo).estado === "aplicada" && est(alvo).aceitos.length === 2, "P2 o aceite não seguiu as escolhas: " + JSON.stringify(est(alvo).aceitos));
    ok(!/verbo/.test(api.cqTexto(K)) && /masculino/.test(api.cqTexto(K)) && /moda/.test(api.cqTexto(K)), "P2 entrou o que ficou de fora");
    ok(secoes().length === 1 && secoes()[0].id !== "estP_" + alvo, "P2 não passou para a próxima");
  }
  /* P4 */
  {
    const c = await preparar(), { api, el, exec, janela } = c;
    api.cqGravar(K, "Há crase antes de horas determinadas, como em 'às 10 horas'? :: Sim, sempre.", CR);
    await exec("material.anexarCartoes", Object.assign({ texto: "Há crase antes de horas determinadas, como em 'às 11 horas'? :: Sim, sempre." }, CR));
    await exec("ajuda.pedir", { pergunta: "Qual versão da lei vale?", opcoes: ["Atualizada", "Original"], tentei: "dois sites", trabalho: "Lei X", etapa: "1 de 4" });
    await exec("leis.incluir", { leis: [{ nome: "Lei 9.784/1999", endereco: "https://www.planalto.gov.br/ccivil_03/leis/l9784.htm" }] });
    api.estIniciar(); await api.estAbrir();
    await el("btnEstCopiar").onclick(); await new Promise((r) => setTimeout(r, 5));
    const txt = String(janela.__area || "");
    ok(/^DECISÕES PENDENTES/.test(txt) && /3 no total/.test(txt), "P4 cabeçalho: " + txt.slice(0, 80));
    ok(/PRECISA DE VOCÊ\n\(A IA \(ou o app\) parou e precisa de você[^\n]*\)\n1\. Qual versão da lei vale\?.*1 de 4.*\n.*dois sites\n.*Atualizada \/ Original/.test(txt), "P4 a pergunta com opções: " + txt);
    ok(/2\. Incluir Lei 9\.784\/1999.*\n.*falta o arquivo oficial.*planalto/.test(txt), "P4 a lei e o que falta: " + txt);
    ok(/3\. 1 cartão novo.*\n.*⚠ .*parecido/.test(txt), "P4 o alerta: " + txt);
    ok(/Responda pelo número/.test(txt) && txt.length < 1500, "P4 sem o fecho, ou longo demais: " + txt.length);
    const p = api.estVisiveisVer().find((x) => x.tipo === "cartao_novo"), um = api.estTextoDecisoes([p], true);
    ok(/como fica: .*11 horas/.test(um) && /O que decidir/.test(um), "P4 'copiar só esta' sem o conteúdo: " + um);
    janela.navigator.clipboard.writeText = async () => { throw new Error("negado"); };
    await api.estCopiarDecisoes(api.estVisiveisVer(), false);
    ok(/Ctrl\+C[\s\S]*DECISÕES PENDENTES/.test(String(el("uiModalMsg").textContent)), "P4 sem cópia, o texto devia aparecer: " + el("uiModalMsg").textContent);
    const longa = Array.from({ length: 55 }, (_, i) => Object.assign({}, p, { id: "z" + i }));
    ok(/\n40\. /.test(api.estTextoDecisoes(longa, false)) && !/\n41\. /.test(api.estTextoDecisoes(longa, false)) && /e mais 15/.test(api.estTextoDecisoes(longa, false)), "P4 sem o teto de 40");
  }
  /* A1 */
  {
    const c = await preparar(), { api, el, exec, est, janela } = c;
    const a = await exec("ajuda.pedir", { pergunta: "Qual?", opcoes: ["A", "B"], trabalho: "T1", etapa: "2 de 3" });
    const b = await exec("ajuda.pedir", { pergunta: "Mande a tabela", trabalho: "T1" });
    ok(a.ok && b.ok && !(await exec("ajuda.pedir", {})).ok, "A1 pedir");
    const ta = await api.estAceitar([a.ids[0]]);
    ok(ta.propostas === 0 && ta.pulados === 1 && !ta.falhas.length && est(a.ids[0]).estado === "pendente", "A1 pergunta foi 'aceita'");
    ok((await exec("ajuda.ler", {})).resultado.total === 0, "A1 resposta antes de responder");
    api.estIniciar(); await api.estAbrir();
    el("btnEstVer_" + a.ids[0]).onclick();
    ok(el("btnEstResp_" + a.ids[0]).disabled === true, "A1 responder sem resposta");
    el("estOp_" + a.ids[0] + "_1").onchange();
    ok(el("btnEstResp_" + a.ids[0]).disabled === false, "A1 escolheu e o responder não acendeu");
    await el("btnEstResp_" + a.ids[0]).onclick(); await new Promise((r) => setTimeout(r, 5));
    ok(est(a.ids[0]).estado === "aplicada" && est(a.ids[0]).resposta.opcao === "B", "A1 não guardou: " + JSON.stringify(est(a.ids[0])));
    const t1 = (await exec("trabalhos.listar", {})).resultado.trabalhos[0];
    ok(t1.trabalho === "T1" && t1.esperando === 1 && t1.precisaDaPessoa === 1 && t1.respostasNaoLidas === 1 && t1.ultimaEtapa === "2 de 3", "A1 trabalhos.listar: " + JSON.stringify(t1));
    ok((await api.estDesfazer(a.ids[0])).ok && est(a.ids[0]).estado === "pendente", "A1 desfazer antes de lida");
    await api.estAcaoResponder(a.ids[0], { texto: "use a B" });
    await api.estAcaoResponder(b.ids[0], { arquivo: { nome: "t.txt", texto: "linha 1" } });
    /* (19.331.0) simular promete não mudar nada: a resposta continua por ler */
    const ls = await janela.eac.simular("ajuda.ler", { trabalho: "T1" });
    ok(ls.ok && (await exec("trabalhos.listar", {})).resultado.trabalhos[0].respostasNaoLidas === 2, "A1 simular marcou as respostas como lidas: " + JSON.stringify(ls).slice(0, 200));
    const l1 = (await exec("ajuda.ler", { trabalho: "T1" })).resultado, l2 = (await exec("ajuda.ler", { trabalho: "T1" })).resultado;
    ok(l1.total === 2 && l1.respostas.some((x) => x.texto === "use a B") && l1.respostas.some((x) => x.arquivo && x.arquivo.texto === "linha 1"), "A1 ler: " + JSON.stringify(l1));
    ok(l2.total === 0 && (await exec("ajuda.ler", { todas: true })).resultado.total === 2, "A1 a mesma resposta veio duas vezes");
    ok((await api.estDesfazer(a.ids[0])).motivo === "lida", "A1 desfez depois de lida");
  }
  /* L1, L2, L4 */
  {
    const c = await preparar(), { api, el, exec, est, arq, fila } = c;
    ok(!(await exec("leis.incluir", { leis: [{ nome: "Lei 1", texto: "Art. 1º…" }] })).ok, "L1 aceitou texto de lei");
    const falta0 = (await exec("leis.faltantes", {})).resultado.leis.map((x) => x.nome);
    ok(falta0.length === 2, "L1 preparo: " + falta0);
    const r = await exec("leis.incluir", { leis: [{ nome: "Lei 9.784/1999", endereco: "veja https://www.planalto.gov.br/l9784.htm).", observacao: "consolidada" }, { nome: "Lei nº 9.784, de 1999" }, { nome: "Lei 8.429/1992", endereco: "http://blogdoconcurso.com/8429" }] });
    ok(r.ok && r.ids.length === 2, "L1 a mesma lei entrou duas vezes: " + JSON.stringify(r));
    const p = est(r.ids[0]), p2 = est(r.ids[1]);
    ok(p.dados.endereco === "https://www.planalto.gov.br/l9784.htm" && !p.itens[0].avisos.length, "L1 endereço: " + p.dados.endereco);
    ok(!p2.itens[0].avisos.length && /planalto\.gov\.br\/ccivil_03\/leis\/l8429/.test(api.leaOnde(p2.dados).u), "L1 site particular ficou no lugar do Planalto: " + api.leaOnde(p2.dados).u);
    const p3 = est((await exec("leis.incluir", { leis: [{ nome: "Lei 6.771/2006", endereco: "http://blogdoconcurso.com/6771" }] })).ids[0]);
    ok(p3.itens[0].avisos.some((a) => a.c === "nao_oficial") && api.leaOnde(p3.dados).u === "http://blogdoconcurso.com/6771", "L1 site particular sem alerta");
    await api.estRecusar([p3.id]);
    ok(api.leaEndereco("javascript:alert(1)") === "" && !api.leaOficial("https://planalto.gov.br.golpe.com/x") && !api.leaOficial("https://planalto.gov.br@golpe.com/x") && api.leaOficial("https://www.al.pb.leg.br:443/lei"), "L1 endereço perigoso passou");
    ok(api.estPrecisa(p) && p.dados.topicos.length === 2, "L1 devia precisar da pessoa, com 2 tópicos: " + JSON.stringify(p.dados.topicos));
    ok((await api.estAceitar([p.id])).propostas === 0 && !api.leisLista().length, "L1 aceitou sem arquivo");
    api.estIniciar(); await api.estAbrir();
    el("btnEstAbre_" + p.id).onclick();
    ok(el("lnkLea_" + p.id).href === p.dados.endereco && /noopener/.test(el("lnkLea_" + p.id).rel), "L1 o link");
    const a = await api.leaAcaoArquivo(p.id, arq("l9784.txt", L9784));
    ok(api.estGrupo(est(p.id)) === "lei_nova" && el("btnEstAc_" + p.id) && el("btnEstAc_" + p.id).disabled === false && el("leaNome_" + p.id).value, "L2 a conferência não apareceu depois do arquivo");
    ok(a && a.artigos === 12 && !a.avisos.length, "L2 a leitura: " + JSON.stringify(a && [a.artigos, a.avisos]));
    ok(!api.estPrecisa(est(p.id)) && !api.estLivre(est(p.id)), "L3 a lei entraria no aceite em lote");
    /* escolhas: apelido e um tópico a menos */
    await api.leaMudar(p.id, (q) => { q.dados.apelido = "LPA"; q.dados.fora = [q.dados.topicos[1].chave]; });
    const an = (await exec("leis.analisar", { proposta: p.id })).resultado;
    ok(an.artigos === 12 && an.falta === "" && JSON.stringify(an).indexOf("dispositivo número 7") < 0, "L2 leis.analisar devolveu o texto, ou errou: " + JSON.stringify(an).slice(0, 200));
    ok((await exec("leis.analisar", { proposta: p2.id })).resultado.falta === "arquivo", "L2 analisar sem arquivo");
    const ac = await api.estAceitar([p.id]);
    const l = api.leisLista()[0];
    ok(ac.propostas === 1 && l && l.numero.replace(/\D/g, "") === "9784" && l.topicos.length === 1 && l.topicos[0] === p.dados.topicos[0].chave && l.fonte === p.dados.endereco, "L2 a lei criada: " + JSON.stringify([ac.falhas, l && [l.nome, l.topicos, l.fonte]]));
    ok(/LPA/.test(JSON.stringify(l.chamadas || l.apelido)), "L2 apelido: " + JSON.stringify(l.chamadas));
    ok((await exec("leis.faltantes", {})).resultado.leis.every((x) => !/9\.784/.test(x.nome)), "L2 continua faltando");
    ok((await exec("leis.incluir", { leis: [{ nome: "Lei 9.784/1999" }] })).erro === "recusado", "L1 a que já está na biblioteca entrou no painel");
    /* ler a lei não é mexer nela; anotar é */
    api.leiGuardar({ id: l.id, parei: "3" });
    await api.estMudar((L) => { L.find((x) => x.id === p.id).dados.texto = ""; });      /* aceita antiga: o original já foi descartado */
    ok((await api.estDesfazer(p.id)).ok && !api.leisLista().length && est(p.id).estado === "pendente" && est(p.id).dados.texto, "L4 não desfez");
    await api.estAceitar([p.id]);
    const l2 = api.leisLista()[0];
    api.leiGuardar({ id: l2.id, texto: l2.texto + "\nArt. 13. Novo." });
    ok((await api.estDesfazer(p.id)).motivo === "mudou" && api.leisLista().length === 1, "L4 apagou a lei que a pessoa mudou");
    /* a mesma lei, já na biblioteca, vinda por outro arquivo */
    await api.leaReceber(p2.id, { nome: "errado.txt", texto: L9784 });
    ok((await api.estAceitar([p2.id])).propostas === 0 && api.leisLista().length === 1, "L2 criou a lei em dobro");
    ok(fila.lista.filter((x) => x.id !== p3.id).length === 2, "L2 a fila");
  }
  /* L3, dúvida e nome */
  {
    const c = await preparar(), { api, exec, est, el } = c;
    const r = await exec("leis.incluir", { leis: [{ nome: "Lei 8.429/1992", endereco: "https://www.planalto.gov.br/l8429.htm" }] }), id = r.ids[0];
    await api.leaReceber(id, { nome: "x.txt", texto: L8666 });
    ok(est(id).itens[0].avisos.some((a) => a.c === "outra_lei") && est(id).dados.fora.length === est(id).dados.topicos.length && est(id).dados.topicos.length === 1, "L3 outra lei sem alerta ou com os tópicos: " + JSON.stringify(est(id).itens[0].avisos));
    await api.estAceitar([id]);
    ok(api.leisLista().length === 1 && !api.leisLista()[0].topicos.length && !api.leisLista()[0].fonte, "L3 ligou a lei errada aos tópicos");
    const s = await exec("leis.incluir", { leis: [{ nome: "Lei 8.429/1992" }] });
    await api.leaReceber(s.ids[0], { nome: "lixo.txt", texto: "Nada aqui é uma lei.\nSó um texto." });
    ok(est(s.ids[0]).itens[0].avisos.some((a) => a.c === "sem_artigos"), "L3 arquivo sem artigo, sem alerta");
    /* trocar o arquivo limpa o alerta e as escolhas velhas */
    await api.leaReceber(s.ids[0], { nome: "certo.txt", texto: L8429 });
    ok(!est(s.ids[0]).itens[0].avisos.length && !est(s.ids[0]).dados.fora.length, "L3 alerta velho ficou: " + JSON.stringify(est(s.ids[0]).itens[0].avisos));
    /* a dúvida desmarcada muda o texto que entra */
    const com = L8429.split("\n");
    com.splice(6, 0, "~~Parágrafo único. EDIÇÃO ELETRÔNICA antiga, revogada.~~");
    const d = { nome: "Lei 8.429/1992", texto: com.join("\n"), arquivo: "", dec: {} }, a1 = api.leaAnalisar(d);
    const id1 = Object.keys(a1.dec)[0];
    ok(a1.texto.indexOf("EDIÇÃO ELETRÔNICA") < 0 && id1, "L2 a limpeza da tela não foi usada: " + JSON.stringify(a1.dec));
    const todas = {}; Object.keys(a1.dec).forEach((k) => { todas[k] = false; });
    ok(api.leaAnalisar(Object.assign({}, d, { dec: todas })).texto.indexOf("EDIÇÃO ELETRÔNICA") > 0, "L2 a escolha da pessoa não valeu");
    /* repetidos sem indício: nada some */
    const dup = L8429.replace("Art. 4º", "Art. 3º Regra bem diferente, sobre outro assunto qualquer, sem nota nenhuma.\nArt. 4º");
    const a2 = api.leaAnalisar({ nome: "", texto: dup, dec: {} });
    ok(a2.repetidos === 1 && (a2.texto.indexOf("Regra bem diferente") > 0 || a2.avisos.every((x) => x.c !== "sem_indicio")), "L2 sumiu um artigo repetido sem aviso: " + JSON.stringify(a2.avisos));
    /* o nome trocado pela pessoa vence */
    ok(api.leaAnalisar({ nome: "", texto: L8429, dec: {}, nomeNovo: "LIA" }).nome === "LIA", "L2 o nome escolhido não valeu");
  }
  /* L5 */
  {
    const c = await preparar(), { api, exec, est, arq } = c;
    const r = await exec("leis.incluir", { leis: [{ nome: "Lei 9.784/1999" }, { nome: "Lei 8.429/1992" }] });
    api.estIniciar(); await api.estAbrir();
    const d = await api.leaDistribuir([arq("b.txt", L8429), arq("a.txt", L9784), arq("c.txt", L8666), arq("vazio.txt", " ")]);
    ok(d.casados === 2 && d.novos === 1 && d.fora.length === 1, "L5 distribuição: " + JSON.stringify(d));
    ok(est(r.ids[0]).dados.arquivo === "a.txt" && est(r.ids[1]).dados.arquivo === "b.txt", "L5 arquivo na lei errada");
    const nova = api.estPendentes().find((p) => r.ids.indexOf(p.id) < 0);
    ok(nova && /8\.666/.test(nova.titulo) && nova.dados.texto, "L5 a lei não pedida: " + (nova && nova.titulo));
  }
  /* L6 */
  {
    const c = await preparar(EDITAL.replace("Processo administrativo", "Rito").replace(/9\.784/g, "9.785").replace(/8\.429/g, "8.430")), { api, el, exec, janela } = c;
    await exec("leis.incluir", { leis: [{ nome: "Lei 8.430/1992" }] });
    await api.piaAbrir({ leis: true, editalId: "ed1" });
    ok(api.piaEstado().leis && api.leaPiaEscolhidas().length === 1, "L6 a que já está no painel foi pedida de novo: " + api.leaPiaEscolhidas().map((x) => x.nome));
    await api.piaCopiar();
    const ped = String(janela.__area || "");
    ok(/9\.785/.test(ped) && !/8\.430/.test(ped) && /NÃO escreva o texto da lei/.test(ped) && /planalto\.gov\.br/.test(ped), "L6 o pedido: " + ped.slice(0, 300));
    ok((await api.piaReceber(ped)) === null && /Isto é o pedido/.test(el("piaMsg").textContent || (el("piaMsg").children || []).map((x) => x.textContent).join(" ")), "L6 o pedido colado no lugar da resposta");
    await api.piaReceber("Claro! Aqui vai.");
    ok(api.estPendentes().length === 1 && api.piaEstado().colando, "L6 resposta sem linhas devia explicar");
    /* volta depois de fechar */
    await api.piaAbrir();
    ok(api.piaEstado().leis && api.piaEstado().copiado && api.leaPiaEscolhidas().length === 1, "L6 não lembrou o pedido das leis");
    const l = api.leaPiaLer("Segue:\n- **LEI**: 1. Lei 9.785/1999 | [abrir](https://www.planalto.gov.br/ccivil_03/leis/l9785.htm) | vigente\nDÚVIDA: Lei 9.785/1999 | Federal ou estadual? | Federal; Estadual\nLEI: Lei 1.234/1950 | https://x.gov.br | não pedi");
    const ch = Object.keys(l.achados)[0];
    ok(l.achados[ch] && /l9785\.htm$/.test(l.achados[ch].endereco) && l.duvidas.length === 1 && l.duvidas[0].opcoes.length === 2 && l.estranhas === 1, "L6 leitura: " + JSON.stringify(l));
    await api.piaReceber("LEI: Lei 9.785/1999 |  | não achei\nDUVIDA: Lei 9.785/1999 | Federal ou estadual? | Federal; Estadual");
    const P = api.estPendentes(), nv = P.find((p) => p.tipo === "lei_nova" && /9\.785/.test(p.titulo)), aj = P.find((p) => p.tipo === "ajuda");
    ok(nv && !nv.dados.endereco && /não achei/.test(nv.dados.nota) && aj && aj.dados.opcoes.length === 2 && aj.trabalho === nv.trabalho, "L6 no painel: " + JSON.stringify(P.map((p) => p.titulo)));
    ok(el("dlgEsteira").open, "L6 a esteira não abriu");
  }
  /* L9 */
  {
    const c = await preparar(), { api, el, exec, est, janela } = c;
    const ch = Object.keys(api.LPA_ONDE);
    ok(ch.length > 150 && ch.every((k) => { const n = k.split(":")[1], v = api.LPA_ONDE[k].split(" "); return /^(?:19|20)\d{2}$/.test(v[0]) && v.length === 2 && v[1].replace(/\D*$/, "").replace(/\./g, "").indexOf(n) > 0 && /\.htm$/.test(v[1]) && (!/_ato/.test(v[1]) || v[1].indexOf("/" + v[0] + "/") > 0); }), "L9 linha torta na tabela");
    ok(Object.values(api.LPA_NOMES).every((k) => api.LPA_ONDE[k]), "L9 nome que aponta para lei fora da tabela");
    const e = (x) => (api.lpaEndereco(x) || {}).nome || "";
    [["Lei 12.016/2009", "Lei 12.016/2009"], ["LC 64/90", "Lei Complementar 64/1990"], ["Lei nº 9.784, de 29 de janeiro de 1999", "Lei 9.784/1999"], ["CPP", "Decreto-Lei 3.689/1941"],
      ["Código Penal Parte Especial", "Decreto-Lei 2.848/1940"], ["Estatuto do Idoso", "Lei 10.741/2003"], ["Código de Defesa do Contribuinte LC", "Lei Complementar 225/2026"], ["Lei 11.343", "Lei 11.343/2006"],
      ["Código Penal Militar", ""], ["Código de Processo Penal Militar", ""], ["Lei 12.016/2006", ""], ["Decreto 11.462/2013", ""], ["Lei Estadual 8.112/1990", ""], ["Lei 8.112/1990 (AL)", ""], ["Lei 8.112/1990 do Estado de Alagoas", ""],
      ["Resolução TJPB 20", ""], ["Lei Orgânica do TCE", ""], ["constructor", ""], ["", ""]].forEach(([x, y]) => ok(e(x) === y, "L9 " + x + " → " + e(x)));
    ok(api.lpaEndereco("Lei 11.343").semAno && !api.lpaEndereco("Lei 11.343/2006").semAno && !api.lpaEndereco("CPP").semAno, "L9 sem ano");
    ok((await exec("leis.faltantes", {})).resultado.leis.every((x) => /^https:\/\/www\.planalto\.gov\.br\/ccivil_03\//.test(x.enderecoOficial)), "L9 leis.faltantes sem o endereço");
    /* todas conhecidas: nada de IA, um toque manda ao painel */
    api.estIniciar();
    await api.piaAbrir({ leis: true, editalId: "ed1" });
    ok(!api.piaPodePedir() && el("btnPiaCopiar").disabled === true && /Mandar 2 ao painel/.test(el("btnPiaLeisDireto").textContent) && /btn-azul/.test(el("btnPiaLeisDireto").className) && !/btn-azul/.test(el("btnPiaCopiar").className), "L9 o botão em destaque devia ser o do painel");
    ok(/endereço pronto/.test(el("piaCorpo").textContent) && /Não precisa da IA/.test(el("piaCorpo").textContent), "L9 a tela não diz que já sabe");
    await el("btnPiaLeisDireto").onclick(); await new Promise((r) => setTimeout(r, 5));
    const P = api.estPendentes(), p = P.find((x) => /9\.784/.test(x.titulo));
    ok(P.length === 2 && el("dlgEsteira").open && !p.dados.nota, "L9 não mandou as duas: " + P.length);
    if (!el("lnkLea_" + p.id)) el("btnEstAbre_" + p.id).onclick();
    ok(el("lnkLea_" + p.id).href === "https://www.planalto.gov.br/ccivil_03/leis/l9784.htm" && /site%3Agov\.br/.test(el("lnkLeaBusca_" + p.id).href) && /O app já sabe onde está: Lei 9\.784\/1999/.test(el("estLista").textContent), "L9 o item sem o link do Planalto");
    await api.leaReceber(p.id, { nome: "a.htm", texto: L9784 });
    await api.estAceitar([p.id]);
    ok(api.leisLista()[0].fonte === "https://www.planalto.gov.br/ccivil_03/leis/l9784.htm", "L9 a lei criada sem a fonte: " + api.leisLista()[0].fonte);
    /* sem ano no edital: avisa que é a federal; o arquivo de outro ano não leva o endereço */
    const s = (await exec("leis.incluir", { leis: [{ nome: "Lei 8.666" }, { nome: "Lei 8.429/2002" }] })).ids;
    await api.estAbrir();
    if (!el("lnkLea_" + s[0])) el("btnEstAbre_" + s[0]).onclick();
    ok(/não diz o ano/.test(el("estLista").textContent), "L9 sem ano, sem aviso");
    await api.leaReceber(s[0], { nome: "b.txt", texto: L8666.replace("JUNHO DE 1993", "JUNHO DE 2005") });
    await api.leaReceber(s[1], { nome: "c.txt", texto: L8429 });
    ok(est(s[1]).itens[0].avisos.some((a) => a.c === "outro_ano"), "L9 outro ano sem alerta: " + JSON.stringify(est(s[1]).itens[0].avisos));
    await api.estAceitar([s[0]]);
    ok(api.leisLista().some((l) => /8\.666/.test(l.nome) && !l.fonte), "L9 a lei de outro ano levou o endereço da federal");
  }
  {
    /* metade conhecida: o pedido leva só a outra, e as duas vão ao painel */
    const c = await preparar(EDITAL.replace(/8\.429/g, "8.430")), { api, exec, janela, el } = c;
    api.estIniciar();
    await api.piaAbrir({ leis: true, editalId: "ed1" });
    await api.piaCopiar();
    const ped = String(janela.__area || "");
    ok(/8\.430/.test(ped) && !/9\.784/.test(ped) && /1 das 2 marcadas/.test(el("piaCorpo").textContent), "L9 o pedido levou a que o app já sabe");
    await api.piaReceber("LEI: Lei 8.430/1992 |  | não achei");
    const P = api.estPendentes();
    ok(P.length === 2 && P.every((p) => (/9\.784/.test(p.titulo) ? !p.dados.nota && api.leaOnde(p.dados).app : /não achei/.test(p.dados.nota))), "L9 as duas no painel: " + JSON.stringify(P.map((p) => [p.titulo, p.dados.nota])));
  }
  /* L11 */
  {
    const c = await preparar(EDITAL + "\n@ Direito Penal :: 5q\n+ Estatuto do Desarmamento :: 2\n+ Crimes da Lei 10.826 :: 2\n+ Código Penal Parte Especial :: 2\n+ Estatuto do Idoso :: 1"), { api, exec, est, arq } = c;
    const falta = async () => (await exec("leis.faltantes", {})).resultado.leis.map((x) => x.nome);
    const f0 = await falta();
    ok(f0.some((x) => /Desarmamento/.test(x)) && f0.some((x) => /10\.?826/.test(x)) && f0.some((x) => /Idoso/.test(x)) && f0.some((x) => /Penal/.test(x)), "L11 preparo: " + f0);
    await api.piaAbrir({ leis: true, editalId: "ed1" });
    const arma = api.piaEstado().lacunas.filter((x) => x.chave === "lei:10826");
    ok(arma.length === 1 && arma[0].n === 2 && arma[0].tem, "L11 o nome e o número deviam ser uma linha só, com 2 tópicos: " + JSON.stringify(arma));
    const r = await exec("leis.incluir", { leis: [{ nome: "Estatuto do Desarmamento" }, { nome: "Lei 10.826" }, { nome: "Estatuto do Idoso" }, { nome: "Código Penal Parte Especial" }] });
    ok(r.ids.length === 3 && est(r.ids[0]).dados.topicos.length === 2, "L11 dois pedidos da mesma lei: " + r.ids.length);
    const L10826 = lei("10.826", "22 DE DEZEMBRO DE 2003", 12, "Dispõe sobre registro, posse e comercialização de armas de fogo e munição."), CP = lei("2.848", "7 DE DEZEMBRO DE 1940", 12, "Regras penais.").replace("LEI Nº", "DECRETO-LEI Nº");
    const L10741 = lei("10.741", "1º DE OUTUBRO DE 2003", 12, "Dispõe sobre o Estatuto da Pessoa Idosa e dá outras providências.");
    const d = await api.leaDistribuir([arq("a.txt", L10826), arq("b.txt", CP), arq("c.txt", L10741)]);
    ok(d.casados === 3 && !d.novos && !d.fora.length, "L11 o arquivo não achou a lei pedida pelo nome: " + JSON.stringify(d));
    ok(r.ids.every((id) => !est(id).itens[0].avisos.length), "L11 alerta falso: " + JSON.stringify(r.ids.map((id) => est(id).itens[0].avisos)));
    await api.estAceitar(r.ids);
    const f1 = await falta();
    ok(api.leisLista().length === 3 && !f1.some((x) => /Desarmamento|10\.?826|Idoso|Penal/.test(x)), "L11 continuam faltando depois de incluídas: " + f1);
    ok(api.leisLista().find((l) => /10\.826/.test(l.nome)).topicos.length === 2, "L11 não ligou aos dois tópicos");
    /* ano e ente têm de bater */
    ok(!api.lpaLeiDoNome("Estatuto do Idoso", [{ nome: "Lei 10.741/1995" }, { nome: "Lei 10.741/2003 (AL)" }]) && api.lpaLeiDoNome("Estatuto do Idoso", [{ nome: "Lei 10.741/2003" }]), "L11 lei de outro ano ou estado");
  }
  /* L10 */
  {
    const { api } = await preparar();
    const art = (a, z, m) => Array.from({ length: z - a + 1 }, (_, i) => "<p>Art" + (m || "") + ". " + (a + i) + (a + i < 10 ? "º" : "") + " Regra própria de número " + (a + i) + ", completa e distinta das outras.</p>").join("\n");
    const pag = (dentro) => "<html><head><title>x</title></head><body><p>LEI Nº 8.397, DE 6 DE JANEIRO DE 1992.</p>" + dentro + "</body></html>";
    const ler = (h) => api.leaAnalisar({ nome: "Lei 8.397/1992", texto: api.leiTextoDeArquivoHtml(h).texto, dec: {} });
    const a1 = ler(pag(art(1, 2) + "<div><font>" + art(3, 20) + "</font></div>"));
    ok(a1.artigos === 20 && /8\.397/.test(a1.nome) && !a1.avisos.length, "L10 os artigos fora do bloco sumiram: " + JSON.stringify([a1.artigos, a1.primeiro, a1.nome, a1.avisos]));
    const b1 = api.leiTextoDeArquivoHtml("<html><body><div>Fale conosco 0800 Política de privacidade</div><div><p>LEI Nº 8.397, DE 6 DE JANEIRO DE 1992.</p>" + art(1, 3).replace("Regra própria de número 1,", "Regra própria de número 1, " + "longa ".repeat(400)) + "<font>" + art(4, 30) + "</font></div></body></html>").texto;
    ok(/de número 2,/.test(b1) && /de número 30,/.test(b1) && !/Fale conosco/.test(b1), "L10 o bloco não cresceu até o art. 1º, ou trouxe o menu: " + b1.slice(0, 120));
    const a2 = ler(pag(art(1, 4, " ") + "<div><font>" + art(5, 30, " ") + "</font></div>"));
    ok(a2.artigos === 30, "L10 'Art . 1º' fora do bloco sumiu: " + a2.artigos);
    const a3 = ler(utf16(pag(art(1, 12))));
    ok(a3.artigos === 12 && /Regra própria/.test(a3.texto), "L10 página em UTF-16: " + a3.artigos);
    const a4 = api.leaAnalisar({ nome: "", texto: "Constituição Federal, art. 5º, inciso LVIII\n" + L8429, dec: {} });
    ok(/8\.429/.test(a4.nome), "L10 a remissão na margem virou o nome: " + a4.nome);
    const a5 = api.leaAnalisar({ nome: "", texto: L8429.replace(/Art\. [123]º.*\n/g, ""), dec: {} });
    ok(a5.avisos.some((x) => x.c === "comeco" && /^4/.test(x.a)), "L10 lei sem o começo, sem alerta: " + JSON.stringify(a5.avisos));
    /* a moldura do site continua de fora */
    const a6 = api.leiTextoDeArquivoHtml("<html><body><div>Fale conosco 0800 Política de privacidade. Veja o art. 99 do regulamento.</div><div>" + art(1, 20) + "</div></body></html>");
    ok(!/Fale conosco/.test(a6.texto), "L10 a moldura do site voltou");
  }
  /* L7 */
  {
    const c = await preparar(), { api, exec } = c;
    const r = await exec("leis.dispensar", { leis: ["Lei 8.429/1992"], motivo: "já coberta" });
    ok(r.ok && (await exec("leis.faltantes", {})).resultado.total === 2, "L7 dispensou sem aceite");
    await api.estAceitar(r.ids);
    ok((await exec("leis.faltantes", {})).resultado.total === 1, "L7 não dispensou");
    ok((await api.estDesfazer(r.ids[0])).ok && (await exec("leis.faltantes", {})).resultado.total === 2, "L7 não voltou");
    ok((await exec("leis.dispensar", { leis: ["Lei 1/1900"] })).erro === "recusado", "L7 dispensou a que não falta");
  }
  /* L8: as leis reais */
  const ac = process.env.EAC_ACERVO || path.join(__dirname, "..", "..", "acervo-leis");
  if (fs.existsSync(ac)) {
    const c = await preparar(), { api, janela, exec, est } = c;
    for (const n of fs.readdirSync(ac)) {
      const dir = path.join(ac, n);
      if (!fs.existsSync(path.join(dir, "caso.json"))) continue;
      const caso = JSON.parse(fs.readFileSync(path.join(dir, "caso.json"), "utf8")), f = path.join(dir, caso.fonte || "fonte.html");
      const texto = /\.html?$/i.test(f) ? (janela.leiTextoDeArquivoHtml || api.leiTextoDeArquivoHtml)(new Uint8Array(fs.readFileSync(f))).texto : fs.readFileSync(f, "utf8");
      const r = await exec("leis.incluir", { leis: [{ nome: "Pedido " + n }] });
      const a = await api.leaReceber(r.ids[0], { nome: path.basename(f), texto });
      const x = await api.estAceitar([r.ids[0]]);
      const l = api.leisLista().find((y) => est(r.ids[0]).recibo && y.id === est(r.ids[0]).recibo.lei);
      ok(x.propostas === 1 && l && l.texto.indexOf("~~") < 0, "L8 " + n + ": não entrou " + JSON.stringify(x.falhas));
      const esp = caso.artigos, conta = a.artigos;
      ok(esp == null || (typeof esp === "number" ? Math.abs(conta - esp) <= a.repetidos : conta >= (esp.min || 0) - a.repetidos), "L8 " + n + ": " + conta + " artigos, esperado " + JSON.stringify(esp) + " (repetidos: " + a.repetidos + ")");
      ok((l.anexos || []).length === (typeof caso.anexos === "number" ? caso.anexos : (l.anexos || []).length), "L8 " + n + ": anexos " + (l.anexos || []).length + " de " + caso.anexos);
    }
  }
  return falhas;
}

module.exports = { testes };
