/* =====================================================================
 * RAMIFICAÇÕES DO TÓPICO (G5a) — o formato "++ Ramo :: peso :: nota"
 *
 * O que originou: um tópico como "Lei de Licitações" é extenso demais
 * para ser uma unidade só de estudo. O usuário precisa poder ramificá-lo
 * (criar, renomear, reordenar, dar peso ao que mais cai) sem quebrar o
 * resto do app, que trata o TÓPICO como unidade (progresso, agenda,
 * vínculos, diário, questões).
 *
 * O QUE PRECISA SER VERDADE:
 *  1. "++" é lido como ramo do tópico de cima — nunca como tópico novo
 *     (o regex de tópico engoliria a linha se viesse antes).
 *  2. Sem "++", TUDO é idêntico ao que era (nenhum campo novo, mesmo
 *     plano, mesma prioridade).
 *  3. O que a IA/pessoa escreve de errado vira aviso, não perda:
 *     ramo sem tópico, sem nome, repetido, peso inválido.
 *  4. Os ramos SOBREVIVEM às reescritas de rotina do edital
 *     (edParaTexto, recolocar tópico perdido, tirar numeração) — o mesmo
 *     defeito que a 2ª fase e os blocos já tiveram.
 *  5. edEditarRamos troca só os ramos de UM tópico e não toca em mais
 *     nada do texto; é idempotente e devolve avisos em vez de falhar.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");

const BASE = [
  "# ISS Caruaru | prova: 2027-06-01 | horas: 20",
  "@ Licitações e Contratos :: 5",
  "+ Lei 14.133/2021 :: 5 :: cai sempre",
  "++ Modalidades de licitação :: 5 :: pregão e concorrência",
  "++ Fase preparatória",
  "++ Contratos administrativos :: 3",
  "+ Convênios :: 2",
  "@ Direito Financeiro :: 4",
  "+ Receita Pública :: 4",
].join("\n");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const { api } = rodar();

  /* ---- R1: ler ---- */
  {
    const r = api.lerEdital(BASE);
    const lei = r.disciplinas[0].topicos[0];
    ok(r.disciplinas[0].topicos.length === 2 && r.disciplinas[0].topicos.map((t) => t.nome).join("|") === "Lei 14.133/2021|Convênios", "R1 as linhas ++ NAO viram topicos: " + r.disciplinas[0].topicos.map((t) => t.nome).join("|"));
    ok(lei.ramos && lei.ramos.length === 3 && lei.ramos.map((x) => x.nome).join("|") === "Modalidades de licitação|Fase preparatória|Contratos administrativos", "R1a os ramos ficam no topico de cima, na ordem: " + JSON.stringify((lei.ramos || []).map((x) => x.nome)));
    const [m, f, c] = lei.ramos;
    ok(m.peso === 5 && m.herdado === false && m.nota === "pregão e concorrência" && m.id === "modalidades_de_licitacao" && m.linha === 4, "R1b peso, nota, id estavel e linha do ramo: " + JSON.stringify(m));
    ok(f.peso === 3 && f.herdado === true && f.nota === "" && c.peso === 3 && c.herdado === false, "R1c ramo sem peso e' igual aos irmaos (herdado); com peso guarda o peso");
    ok(r.disciplinas[0].topicos[1].ramos === undefined && r.disciplinas[1].topicos[0].ramos === undefined, "R1d topico SEM ramo nao ganha campo nenhum (retrocompativel)");
    ok(r.achados.length === 0, "R1e um edital com ramos bem escritos nao gera aviso: " + JSON.stringify(r.achados));
    /* nota com '::' dentro fica inteira; topicos ANTERIORES ao que tem ramos nao ganham campo */
    const nt = api.lerEdital("@ D :: 5\n+ A :: 3\n+ B :: 3\n++ R :: 4 :: parte um :: parte dois").disciplinas[0].topicos;
    ok(nt[1].ramos[0].nota === "parte um :: parte dois" && nt[0].ramos === undefined, "R1g a nota guarda todo o resto da linha e o topico de ANTES nao ganha o campo ramos");
    /* peso em questoes */
    const q = api.lerEdital("@ D :: 5\n+ T :: 5\n++ Ramo A :: 12q\n++ Ramo B :: 8q").disciplinas[0].topicos[0].ramos;
    ok(q[0].abs === 12 && q[0].unidade === "q" && q[1].abs === 8 && q[0].herdado === false, "R1f peso em numero de questoes (12q) fica guardado como valor absoluto");
  }

  /* ---- R2: o que vem errado vira aviso ---- */
  {
    const tipos = (txt) => api.lerEdital(txt).achados.map((a) => a.tipo);
    ok(tipos("++ Solto :: 3\n@ D :: 5\n+ T :: 5").indexOf("ramo_sem_topico") >= 0, "R2 ramo antes de qualquer topico: aviso (nao some, nem vira topico)");
    ok(tipos("@ D :: 5\n++ Ramo sem topico").indexOf("ramo_sem_topico") >= 0 && api.lerEdital("@ D :: 5\n++ Ramo sem topico").disciplinas[0].topicos.length === 0, "R2a ramo logo abaixo de uma disciplina (sem topico) tambem");
    ok(tipos("@ D :: 5\n+ T :: 5\n++ :: 4").indexOf("ramo_sem_nome") >= 0, "R2b ramo sem nome: aviso");
    const rep = api.lerEdital("@ D :: 5\n+ T :: 5\n++ Modalidades :: 4\n++ MODALIDADES :: 2\n++ modalidádes");
    ok(rep.achados.filter((a) => a.tipo === "ramo_repetido").length === 2 && rep.disciplinas[0].topicos[0].ramos.length === 1 && rep.disciplinas[0].topicos[0].ramos[0].peso === 4, "R2c ramo repetido (caixa/acento): fica o primeiro, os outros viram aviso");
    const pi = api.lerEdital("@ D :: 5\n+ T :: 5\n++ R :: muito");
    ok(pi.achados.some((a) => a.tipo === "peso_invalido") && pi.disciplinas[0].topicos[0].ramos[0].herdado === true, "R2d peso invalido: aviso e volta ao igual-aos-irmaos");
    ok(api.lerEdital("@ D :: 5\n+ T :: 5\n++ R :: 9").achados.some((a) => a.tipo === "peso_fora"), "R2e peso fora de 1..5: aviso");
    /* ramo NAO e' 'linha ignorada' */
    ok(tipos(BASE).indexOf("linha_ignorada") < 0, "R2f o ++ nao e' contado como linha ignorada");
  }

  /* ---- R3: nada muda para quem nao usa ramos ---- */
  {
    const semRamos = BASE.split("\n").filter((l) => !/^\+\+/.test(l)).join("\n");
    const A = api.lerEdital(BASE), B = api.lerEdital(semRamos);
    const limpa = (r) => JSON.stringify(r.disciplinas.map((d) => ({ nome: d.nome, peso: d.peso, topicos: d.topicos.map((t) => ({ nome: t.nome, peso: t.peso, herdado: t.herdado, motivo: t.motivo, fase2: t.fase2 })) })));
    ok(limpa(A) === limpa(B), "R3 disciplinas, topicos e pesos sao IDENTICOS com e sem os ramos");
    const opc = { horas: 20, prova: "2027-06-01", feitos: {} };
    const pA = api.montarPlano(A, opc), pB = api.montarPlano(B, opc);
    /* sem "++": nenhum item ganha campo de ramo e o plano tem um item por topico */
    ok(pB.itens.length === 3 && pB.total === 3 && pB.itens.every((i) => i.ramos === undefined && i.chave === i.topicoChave && i.titulo === i.nome), "R3a edital SEM ramos: um item por topico, sem campos de ramo (o plano de sempre)");
    const semLinha = (l) => JSON.stringify(l, (k, v) => (k === "linha" ? undefined : v));
    ok(semLinha(api.priorizar(A)) === semLinha(api.priorizar(B)), "R3b priorizar sem a opcao de ramos ignora os ramos (a tabela e o apagar edital continuam contando topicos)");
  }

  /* ---- R23: os ramos no plano — UM CARD POR TOPICO, com os ramos dentro (16.95.0) ---- */
  {
    const NL = String.fromCharCode(10);
    const opc = { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null };
    const A = api.lerEdital(BASE), B = api.lerEdital(BASE.split(NL).filter((l) => !/^\+\+/.test(l)).join(NL));
    const pA = api.montarPlano(A, opc), pB = api.montarPlano(B, opc);
    const lei = pA.itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(pA.itens.length === 3 && pA.total === 3 && pA.itens.map((i) => i.nome).join("|") === pB.itens.map((i) => i.nome).join("|"), "R23 os ramos NAO viram itens: continua uma linha por topico (3), na mesma ordem de sempre");
    ok(pA.itens.every((i, k) => i.prioridade === pB.itens[k].prioridade && i.bruto === pB.itens[k].bruto && i.faixa === pB.itens[k].faixa && i.fatiaDisc === pB.itens[k].fatiaDisc), "R23a prioridade, peso, faixa e fatia da prova sao IDENTICOS com e sem ramos (ramo nao distorce a escala)");
    ok(lei.ramos.length === 3 && lei.ramos.map((r) => r.nome).join("|") === "Modalidades de licitação|Fase preparatória|Contratos administrativos" && pA.itens.filter((i) => i.ramos).length === 1, "R23b so' o topico com ramos leva a lista de ramos, por RELEVANCIA (peso; empate pela ordem escrita)");
    ok(lei.ramos.map((r) => r.w).join() === "5,3,3" && Math.abs(lei.ramos.reduce((a, r) => a + r.share, 0) - 1) < 1e-9 && Math.abs(lei.ramos[0].share - 5 / 11) < 1e-9, "R23c cada ramo tem peso e parte do topico (5/11, 3/11, 3/11)");
    const pl = pB.itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(pl.minutos === 60 && lei.minutosTotal === 155 && lei.minutos === 150 && lei.ramos.map((r) => r.minutos).join() === "70,40,40", "R23d o tempo do topico com 3 ramos cresce devagar (60 -> 155 = x(1+log2 3)) e se reparte pelo peso; o plano reserva a soma dos ramos pendentes (150): " + lei.minutosTotal + " / " + lei.minutos + " / " + lei.ramos.map((r) => r.minutos));
    ok(lei.minutosSessao === 70 && lei.proximo === "Modalidades de licitação" && lei.sessao.join() === "modalidades_de_licitacao", "R23e a sessao da vez leva os ramos pendentes mais relevantes que cabem na faixa (60 min): o primeiro (70)");
    ok(lei.feito === false && lei.ramosFeitos === 0 && lei.parcial === false && lei.ramosTotal === 3 && lei.estado === null, "R23f sem nada estudado: pendente, 0 de 3");
    const ch = lei.chave;
    ok(ch === "licitações e contratos›lei 14.133/2021" && lei.topicoChave === ch && lei.titulo === "Lei 14.133/2021" && lei.ramos[0].chave === ch + "›#modalidades_de_licitacao", "R23g a chave do item e' a do TOPICO; a de cada ramo e' 'topico›#ramo'");
    /* estudou UM ramo */
    const um = api.montarPlano(A, Object.assign({}, opc, { feitos: { [ch + "›#modalidades_de_licitacao"]: { e: "feito", d: "2026-09-20" } } })).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(um.ramosFeitos === 1 && um.parcial === true && um.feito === false && um.revisado === false && um.ramos[0].feito === true && um.ramos[1].feito === false, "R23h estudar um ramo: o topico segue PENDENTE (1 de 3, parcial)");
    ok(um.proximo === "Fase preparatória" && um.sessao.join() === "fase_preparatoria", "R23i a sessao passa para o proximo ramo pendente por relevancia");
    ok(!um.ehRevisao && api.montarPlano(A, Object.assign({}, opc, { feitos: { [ch + "›#modalidades_de_licitacao"]: { e: "feito", d: "2020-01-01" } } })).itens.find((i) => i.nome === "Lei 14.133/2021").ehRevisao !== true, "R23j com ramo pendente o topico NAO vira revisao (mesmo com um ramo estudado ha muito tempo)");
    /* todos estudados ha muito tempo: UMA revisao so' */
    const velho = (extra) => Object.assign({}, opc, { feitos: extra });
    const todosVelhos = {}; ["modalidades_de_licitacao", "fase_preparatoria", "contratos_administrativos"].forEach((id) => { todosVelhos[ch + "›#" + id] = { e: "feito", d: "2020-01-01" }; });
    const pv = api.montarPlano(A, velho(todosVelhos));
    const iv = pv.itens.filter((i) => i.nome === "Lei 14.133/2021");
    ok(iv.length === 1 && iv[0].feito === true && iv[0].ehRevisao === true && iv[0].ramosVencidos === 3 && pv.fila.filter((i) => i.nome === "Lei 14.133/2021").length === 1, "R23k todos os ramos estudados e vencidos: UMA revisao do topico na fila (nao uma por ramo)");
    ok(iv[0].minutos === 75 && iv[0].minutosSessao === 75 && iv[0].sessao.length === 3, "R23l a revisao leva os 3 ramos vencidos e metade do tempo (150/2 = 75)");
    /* o caso do relatorio: topico ja estudado ANTES dos ramos */
    const antigo = api.montarPlano(A, velho({ [ch]: { e: "feito", d: "2020-01-01" } }));
    const ia = antigo.itens.filter((i) => i.nome === "Lei 14.133/2021");
    ok(ia.length === 1 && antigo.fila.filter((i) => i.nome === "Lei 14.133/2021").length === 1 && ia[0].ehRevisao === true, "R23m topico estudado ANTES de ter ramos: ganhar 3 ramos nao cria 3 revisoes — continua UMA");
    ok(ia[0].ramos.every((r) => r.marcaHerdada === true && r.feito === true && r.venceu === true) && ia[0].ramosVencidos === 3, "R23n os ramos herdam a marca do topico (herdada) e ficam vencidos juntos");
    const recente = api.montarPlano(A, velho({ [ch]: { e: "feito", d: new Date().toISOString().slice(0, 10) } })).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(recente.feito === true && recente.ehRevisao !== true && recente.ramosVencidos === 0 && recente.proximo === "", "R23o topico estudado hoje (marca do topico): feito, sem revisao ainda e sem ramo pendente");
    /* marca do topico + um ramo com marca propria */
    const misto = api.montarPlano(A, velho({ [ch]: { e: "feito", d: "2020-01-01" }, [ch + "›#modalidades_de_licitacao"]: { e: "revisado", d: new Date().toISOString().slice(0, 10) } })).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(misto.ramos[0].revisado === true && misto.ramos[0].marcaHerdada === false && misto.ramos[1].marcaHerdada === true && misto.feito === true && misto.revisado === false && misto.ramosVencidos === 2 && misto.sessao.join() === "fase_preparatoria,contratos_administrativos", "R23p a marca propria do ramo vale mais que a do topico; so' os outros 2 seguem vencidos");
    const tudoRev = {}; ["modalidades_de_licitacao", "fase_preparatoria", "contratos_administrativos"].forEach((id) => { tudoRev[ch + "›#" + id] = { e: "revisado", d: new Date().toISOString().slice(0, 10) }; });
    const rev = api.montarPlano(A, velho(tudoRev)).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(rev.revisado === true && rev.estado === "revisado" && rev.feito === true && rev.ramosVencidos === 0, "R23q todos revisados: o topico esta revisado");
    ok(iv[0].quando === "2020-01-01" && api.montarPlano(A, velho({ [ch + "›#modalidades_de_licitacao"]: { e: "feito", d: "2026-01-02" }, [ch + "›#fase_preparatoria"]: { e: "feito", d: "2026-01-01" }, [ch + "›#contratos_administrativos"]: { e: "feito", d: "2026-03-01" } })).itens.find((i) => i.nome === "Lei 14.133/2021").quando === "2026-01-01", "R23r a data que conta para a revisao e' a do ramo estudado ha MAIS tempo");
    ok(api.montarPlano(A, velho({ [ch + "›#modalidades_de_licitacao"]: "feito", [ch + "›#fase_preparatoria"]: true, [ch + "›#contratos_administrativos"]: "revisado" })).itens.find((i) => i.nome === "Lei 14.133/2021").feito === true, "R23s formatos antigos de marca (true / 'feito') tambem valem nos ramos");

    const semData = api.montarPlano(A, velho({ [ch + "›#modalidades_de_licitacao"]: true, [ch + "›#fase_preparatoria"]: true, [ch + "›#contratos_administrativos"]: true })).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(semData.ramos.every((r) => r.feito && r.dias === null && r.venceu === true) && semData.ehRevisao === true, "R23s2 ramo estudado SEM data (formato antigo) conta como vencido");
    const misturado = api.montarPlano(A, velho({ [ch + "›#modalidades_de_licitacao"]: { e: "feito", d: "2026-01-02" }, [ch + "›#fase_preparatoria"]: true, [ch + "›#contratos_administrativos"]: { e: "feito", d: "2026-01-03" } })).itens.find((i) => i.nome === "Lei 14.133/2021");
    ok(misturado.quando === null && misturado.dias === null, "R23s3 com um ramo sem data a data do topico e' desconhecida (nao inventa a dos outros)");
    ok(rev.quando === new Date().toISOString().slice(0, 10), "R23s4 topico revisado: a data e' a do ultimo ramo");
    const N9 = api.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + Array.from({ length: 8 }, (x, k) => "++ Forte " + (k + 1) + " :: 5").join(NL) + NL + "++ Fraco :: 1");
    const i9 = api.montarPlano(N9, opc).itens[0];
    ok(i9.ramos[8].nome === "Fraco" && i9.ramos[8].minutos === 10 && i9.ramos[0].minutos > 10, "R23s5 nenhum ramo tem menos de 10 minutos (o de peso 1 entre oito de peso 5): " + i9.ramos.map((r) => r.minutos));
    const I3 = api.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + Array.from({ length: 9 }, (x, k) => "++ Ramo " + (k + 1) + " :: 3").join(NL));
    const i3 = api.montarPlano(I3, opc).itens[0];
    ok(i3.sessao.length === 2 && i3.minutosSessao === 60 && i3.minutosTotal === 250 && i3.minutos === 270 && i3.sessaoNomes.join() === "Ramo 1,Ramo 2", "R23s6 a sessao leva DOIS ramos quando cabem na faixa (2 x 30 = 60): " + i3.sessao.length + "/" + i3.minutosSessao + "/" + i3.minutos);
    ok(api.edRamosRegistrar({}, iv[0], "feito", "2026-09-25").length === 0, "R23s7 registrar ESTUDO num topico so' de revisao (todos ja estudados) nao remarca nada");
    ok(api.edRamosRegistrar({}, um, "revisado", "2026-09-25").length === 1 && api.edRamosRegistrar({}, um, "revisado", "2026-09-25")[0].id === "modalidades_de_licitacao", "R23s8 registrar REVISAO com ramos pendentes marca so' o ramo ja estudado (nao os pendentes)");

    /* registrar: quais ramos recebem a marca */
    const hoje = "2026-09-25";
    const prog = {};
    const m1 = api.edRamosRegistrar(prog, lei, "feito", hoje);
    ok(m1.length === 1 && m1[0].id === "modalidades_de_licitacao" && m1[0].ant === null && prog[ch + "›#modalidades_de_licitacao"].e === "feito" && prog[ch + "›#modalidades_de_licitacao"].d === hoje && Object.keys(prog).length === 1, "R23t registrar ESTUDO marca so' os ramos da sessao (1), e devolve a marca de antes (nenhuma)");
    const lei2 = api.montarPlano(A, Object.assign({}, opc, { feitos: prog })).itens.find((i) => i.nome === "Lei 14.133/2021");
    const m2 = api.edRamosRegistrar(prog, lei2, "feito", hoje);
    ok(m2.length === 1 && m2[0].id === "fase_preparatoria" && Object.keys(prog).length === 2, "R23u o proximo registro marca o proximo ramo (nao repete o que ja foi)");
    api.edRamosDesfazer(prog, lei2, m2);
    ok(Object.keys(prog).length === 1 && !prog[ch + "›#fase_preparatoria"], "R23v desfazer devolve a marca de antes do ramo (so' ele)");
    const pr2 = JSON.parse(JSON.stringify(todosVelhos));
    const mr = api.edRamosRegistrar(pr2, api.montarPlano(A, velho(todosVelhos)).itens.find((i) => i.nome === "Lei 14.133/2021"), "revisado", hoje);
    ok(mr.length === 3 && mr.every((x) => x.ant && x.ant.e === "feito"), "R23w registrar REVISAO marca todos os ramos estudados ainda nao revisados, guardando a marca de antes");
    const p3 = JSON.parse(JSON.stringify(todosVelhos)); p3[ch] = { e: "feito", d: "2020-01-01" };
    const md = api.edRamosRegistrar(p3, iv[0], null, hoje);
    ok(md.length === 4 && md[3].id === "_topo" && Object.keys(p3).length === 0, "R23x desmarcar limpa todos os ramos e a marca do topico");
    api.edRamosDesfazer(p3, iv[0], md);
    ok(Object.keys(p3).length === 4 && p3[ch].e === "feito", "R23y e o desfazer devolve tudo, inclusive a marca do topico");
    ok(api.edRamosRegistrar({}, lei, "feito", hoje).length === 1 && api.edRamosRegistrar({}, { chave: "x" }, "feito", hoje).length === 0, "R23z item sem ramos nao quebra");

    /* pesos */
    const q = (txt) => api.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + txt).disciplinas[0].topicos[0].ramos;
    ok(api.edPesosDosRamos(q("++ A :: 12q" + NL + "++ B :: 8q")).join() === "12,8", "R23-p1 quantidades em todos os ramos: o peso e' a quantidade");
    ok(api.edPesosDosRamos(q("++ A :: 12q" + NL + "++ B :: 4")).join() === "3,4", "R23-p2 quantidade misturada com estrela: vale a estrela (escalas nao se misturam)");
    ok(api.edPesosDosRamos(q("++ A" + NL + "++ B :: 5")).join() === "3,5" && api.edPesosDosRamos([]).length === 0 && api.edPesosDosRamos(null).length === 0, "R23-p3 sem peso = 3; lista vazia/nula nao quebra");
    /* topicos, nao itens */
    ok(api.edTopicosPendentes(pA.itens).length === 3, "R23-t1 pendentes: 3 topicos");
    ok(api.edTopicosPendentes(pv.itens).length === 2 && !api.edTopicosPendentes(pv.itens).some((x) => x.nome === "Lei 14.133/2021"), "R23-t2 com todos os ramos estudados o topico sai dos pendentes");
    ok(api.edTopicosPendentes([um].concat(pA.itens.filter((i) => i.nome !== "Lei 14.133/2021"))).some((x) => x.nome === "Lei 14.133/2021"), "R23-t3 com um ramo pendente ele continua pendente");
    ok(api.edAcharItemDoTopico(pA.itens, ch) === lei && api.edAcharItemDoTopico(pA.itens, "nao›existe") === null && api.edAcharItemDoTopico(null, "x") === null, "R23-t4 achar o item pela chave do topico");
    const disc = api.plPorDisciplina(pA, A).find((x) => x.disciplina === "Licitações e Contratos");
    ok(disc.topicos === 2 && disc.pendentes === 2, "R23-t5 o painel por disciplina conta 2 topicos: " + disc.topicos + "/" + disc.pendentes);
    /* segunda fase */
    const F2 = api.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL + "# fase 2: discursiva | prova: 2027-09-01 | horas: 10" + NL + "@ D :: 5" + NL + "+ T :: 5 :: motivo !d" + NL + "++ A :: 5" + NL + "++ B :: 1" + NL + "+ U :: 5");
    const p2 = api.montarPlano(F2, { horas: 10, prova: "2027-09-01", fase: 2, feitos: {}, fatores: null, acertos: null });
    ok(p2.itens.length === 1 && p2.itens[0].nome === "T" && p2.itens[0].ramos.length === 2 && p2.itens[0].ramos[0].nome === "A" && p2.itens[0].prioridade === 100, "R23-f2 na 2a fase o topico com ramos segue sendo um item so', com os ramos por peso");
    ok(api.montarPlano(api.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + "++ Unico :: 5"), opc).itens[0].minutos === 60, "R23-n1 um ramo so': o tempo e' o da faixa (x(1+log2 1) = x1)");
  }


  /* ---- R36: pesos e prioridade entre topicos (Fase 4) ---- */
  {
    const NL = String.fromCharCode(10);
    const hoje = new Date().toISOString().slice(0, 10);
    const E = api.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL + "@ D :: 5" + NL + "+ Pesado :: 5" + NL + "++ A :: 3" + NL + "++ B :: 3" + NL + "++ C :: 3" + NL + "+ Medio :: 4");
    const opc = { horas: 20, prova: "2027-06-01", fatores: null, acertos: null };
    const P = (feitos, o) => api.montarPlano(E, Object.assign({}, opc, { feitos: feitos || {} }, o || {}));
    const it = (pl, nome) => pl.itens.find((i) => i.nome === nome);
    const ch = "d›pesado";
    const marca = (ids, d) => { const m = {}; ids.forEach((id) => { m[ch + "›#" + id] = { e: "feito", d: d || hoje }; }); return m; };
    /* nada estudado: tudo como antes */
    const p0 = P();
    ok(p0.itens.map((i) => i.nome).join() === "Pesado,Medio" && it(p0, "Pesado").prioridade === 100 && it(p0, "Pesado").restante === 1 && it(p0, "Medio").prioridade === 80, "R36 nada estudado: o assunto pesado segue no topo (100) e o medio em 80");
    ok(it(p0, "Pesado").prioridadeBase === 100 && it(p0, "Medio").restante === 1, "R36a restante = 1 quando nada foi estudado");
    /* 2 de 3 estudados: o que FALTA e' 1/3 */
    const p1 = P(marca(["a", "b"]));
    ok(Math.abs(it(p1, "Pesado").restante - 1 / 3) < 1e-9, "R36b o que falta do topico com 2 de 3 ramos estudados: 1/3");
    ok(p1.itens.map((i) => i.nome).join() === "Medio,Pesado" && it(p1, "Medio").prioridade === 100 && it(p1, "Pesado").prioridade === 42, "R36c com quase tudo estudado o assunto PESADO passa para depois do medio intocado (prioridade 42 x 100): " + p1.itens.map((i) => i.nome + ":" + i.prioridade));
    ok(it(p1, "Pesado").prioridadeBase === 100, "R36d a prioridade de BASE (do topico inteiro) fica guardada");
    ok(Math.abs(it(p1, "Pesado").brutoOrdem - 25 / 3) < 1e-9 && it(p1, "Pesado").bruto === 25, "R36e a ordem usa o que falta (25/3) mas o peso do topico na prova (bruto 25) NAO muda");
    /* um ramo so' estudado: falta 2/3 = 16,7 < 20 do medio */
    const p2 = P(marca(["a"]));
    ok(Math.abs(it(p2, "Pesado").restante - 2 / 3) < 1e-9 && p2.itens.map((i) => i.nome).join() === "Medio,Pesado" && it(p2, "Pesado").prioridade === 83, "R36f com 1 de 3 estudado o que falta (2/3 de 25 = 16,7) ja fica atras do medio (20): " + it(p2, "Pesado").prioridade);
    /* topico todo estudado: revisao mantem a prioridade do topico */
    const pAll = P(marca(["a", "b", "c"], "2020-01-01"));
    ok(it(pAll, "Pesado").feito === true && it(pAll, "Pesado").prioridade === 100 && it(pAll, "Pesado").ehRevisao === true && it(pAll, "Pesado").restante === 0, "R36g topico todo estudado: a REVISAO segue com a prioridade do topico (100), nao com zero");
    /* o tempo dos ramos nao encolhe */
    ok(it(p0, "Pesado").minutosTotal === it(p1, "Pesado").minutosTotal && it(p0, "Pesado").ramos[0].minutos === it(p1, "Pesado").ramos[0].minutos, "R36h o orcamento do topico e o tempo de cada ramo nao encolhem porque outros ramos ficaram prontos: " + it(p0, "Pesado").minutosTotal + " x " + it(p1, "Pesado").minutosTotal);
    ok(it(p0, "Pesado").minutos === 150 && it(p1, "Pesado").minutos === 50 && it(p2, "Pesado").minutos === 100, "R36h2 o plano reserva SO' O QUE FALTA (150 -> 100 -> 50 min conforme os ramos ficam prontos): " + [it(p0, "Pesado").minutos, it(p2, "Pesado").minutos, it(p1, "Pesado").minutos]);
    ok(it(p1, "Pesado").faixa === "baixa" && it(p0, "Pesado").faixa === "alta", "R36i (a FAIXA de exibicao acompanha a posicao: alta -> baixa)");
    /* sem ramos nada muda */
    const Eb = api.lerEdital("@ D :: 5" + NL + "+ Pesado :: 5" + NL + "+ Medio :: 4");
    const pb = api.montarPlano(Eb, Object.assign({}, opc, { feitos: {} }));
    ok(pb.itens.map((i) => i.prioridade).join() === "100,80" && pb.itens.every((i) => i.restante === 1), "R36j sem ramos: prioridade e ordem exatamente como antes (100, 80)");
    const pbf = api.montarPlano(Eb, Object.assign({}, opc, { feitos: { "d›pesado": { e: "feito", d: hoje } } }));
    ok(pbf.itens.find((i) => i.nome === "Pesado").restante === 0, "R36k sem ramos e estudado: restante 0");
    /* dificuldade multiplica o que falta */
    const pf = P(marca(["a", "b"]), { fatores: { "d›pesado": 3 } });
    ok(it(pf, "Pesado").prioridade === 100 && it(pf, "Pesado").brutoOrdem === 25 / 3 * 3, "R36l a dificuldade (fator 3) multiplica o que FALTA: 25 x 1/3 x 3 = 25 > 20 do medio, entao o pesado volta ao topo");
    /* credito de progresso */
    ok(api.edCredito(it(p1, "Pesado")) > 0.66 && api.edCredito(it(p1, "Pesado")) < 0.67 && api.edCredito(it(p0, "Pesado")) === 0 && api.edCredito(it(pAll, "Pesado")) === 1, "R36m credito do topico com ramos = parte estudada (2/3), 0 sem nada, 1 com tudo");
    ok(api.edCredito({ feito: true }) === 1 && api.edCredito({ feito: false }) === 0 && api.edCredito(null) === 0 && api.edCreditoRev({ revisado: true }) === 1 && api.edCreditoRev(null) === 0 && api.edRestante(null) === 1, "R36n sem ramos o credito e' tudo ou nada; nulo nao quebra");
    const pr = P({ [ch + "›#a"]: { e: "revisado", d: hoje }, [ch + "›#b"]: { e: "feito", d: hoje } });
    ok(Math.abs(api.edCreditoRev(it(pr, "Pesado")) - 1 / 3) < 1e-9 && Math.abs(api.edCredito(it(pr, "Pesado")) - 2 / 3) < 1e-9, "R36o credito de revisao: so' o ramo revisado conta (1/3); o de estudo conta os 2");
    /* progresso do plano, das disciplinas e dos blocos usam o credito parcial */
    ok(P(marca(["a"])).peso.pctFeito === 19 && P().peso.pctFeito === 0, "R36p o progresso do plano dá credito parcial: 1 de 3 ramos do topico pesado = 19% (era 0%): " + P(marca(["a"])).peso.pctFeito);
    const dsc = api.panoramaDisciplinas(P(marca(["a"]))).find((x) => x.nome === "D");
    ok(dsc.pesoFeito === 19 && dsc.feitos === 0 && dsc.pesoRevisado === 0, "R36q o panorama da disciplina: 19% do peso estudado, 0 topicos inteiros feitos: " + dsc.pesoFeito + "/" + dsc.feitos);
    const dr = api.panoramaDisciplinas(P({ [ch + "›#a"]: { e: "revisado", d: hoje } })).find((x) => x.nome === "D");
    ok(dr.pesoRevisado === 19 && dr.pesoFeito === 19, "R36r o peso revisado tambem conta por ramo (19%)");
    const EB = api.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL + "& Bloco | minimo: 50%" + NL + "@ D :: 5" + NL + "+ Pesado :: 5" + NL + "++ A :: 3" + NL + "++ B :: 3" + NL + "++ C :: 3");
    const pbl = api.montarPlano(EB, Object.assign({}, opc, { feitos: marca(["a", "b"]) }));
    ok(pbl.blocos.length === 1 && pbl.blocos[0].pct === 67, "R36s a cobertura do bloco com minimo tambem usa o credito parcial (2 de 3 = 67%): " + JSON.stringify(pbl.blocos.map((b) => b.pct)));
    const sp = api.somarPeso([{ bruto: 10, ramos: [{ share: 0.5, feito: true, revisado: true }, { share: 0.5, feito: false, revisado: false }] }, { bruto: 10, feito: true, revisado: true }]);
    ok(sp.total === 20 && sp.feito === 15 && sp.revisado === 15 && sp.pctFeito === 75 && sp.pctRevisado === 75, "R36t somarPeso com credito parcial (estudo e revisao): " + JSON.stringify(sp));
    ok(pbl.blocos[0].linhas[0].cobertura === 67, "R36u a cobertura POR DISCIPLINA dentro do bloco tambem usa o credito parcial (67%): " + pbl.blocos[0].linhas[0].cobertura);
    const revs = {}; ["a", "b"].forEach((id) => { revs[ch + "›#" + id] = { e: "revisado", d: hoje }; });
    const EB2 = api.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL + "& Bloco | minimo: 50%" + NL + "@ D :: 5" + NL + "+ Pesado :: 5" + NL + "++ A :: 3" + NL + "++ B :: 3" + NL + "++ C :: 3");
    const pb2 = api.montarPlano(EB2, Object.assign({}, opc, { feitos: revs }));
    const fora = api.edDiscComFolga(pb2.blocos, pb2.itens, {});
    ok(fora.length === 1 && fora[0].cobertura === 67 && fora[0].revisao === 100, "R36v a disciplina com folga (cobertura e revisao) conta o credito por ramo: " + JSON.stringify(fora));
    const pb3 = api.montarPlano(EB2, Object.assign({}, opc, { feitos: marca(["a", "b"]) }));
    ok(api.edDiscComFolga(pb3.blocos, pb3.itens, {}).length === 0, "R36w estudado mas NAO revisado: nao libera tempo (a revisao por ramo pesa)");
  }

    /* ---- R37: a trilha do ramo (Fase 5) — pura ---- */
  {
    ok(api.ED_PASSOS.map((x) => x.id + ":" + x.forma + ":" + x.peso).join() === "lei:leiseca:40,questoes:questoes:30,cartoes:flashcards:20,juris:juris:10", "R37 os 4 passos da trilha, cada um ligado a uma FORMA de estudo, com peso 40/30/20/10");
    const D = [
      { c: "t", a: "feito", d: "2026-09-01", f: ["leiseca", "leitura"], rm: [{ id: "x", ant: null }] },
      { c: "t", a: "feito", d: "2026-09-10", f: ["leiseca"], rm: [{ id: "x", ant: null }, { id: "y", ant: null }] },
      { c: "t", a: "feito", d: "2026-09-05", f: ["questoes"], rp: [{ id: "x" }] },
      { c: "t", a: "feito", d: "2026-09-06", f: ["flashcards"], rm: [{ id: "y" }] },
      { c: "outro", a: "feito", d: "2026-09-07", f: ["juris"], rm: [{ id: "x" }] },
      { c: "t", a: "pendente", d: "2026-09-08", f: ["juris"], rm: [{ id: "x" }] },
      { c: "t", a: "feito", d: "2026-09-09", f: ["juris"] },
      null,
    ];
    const cx = api.edCoberturaDoRamo(D, "t", "x");
    ok(cx.leiseca === "2026-09-10" && cx.leitura === "2026-09-01" && cx.questoes === "2026-09-05" && !cx.flashcards && !cx.juris, "R37a a cobertura do ramo vem do diario: a data MAIS RECENTE de cada forma, so' dos registros que tocaram o ramo (rm ou rp), do mesmo topico e nao 'pendente': " + JSON.stringify(cx));
    ok(JSON.stringify(api.edCoberturaDoRamo(D, "t", "y")) === JSON.stringify({ leiseca: "2026-09-10", flashcards: "2026-09-06" }) && Object.keys(api.edCoberturaDoRamo(null, "t", "x")).length === 0 && Object.keys(api.edCoberturaDoRamo(D, "t", "nao")).length === 0, "R37b outro ramo do mesmo topico tem a sua cobertura; diario vazio ou ramo sem registro: nada");
    const tr = api.edTrilhaDoRamo({ leiseca: "2026-09-10" }, { lei: 1, questoes: 5, cartoes: 3, juris: 0 });
    ok(tr.passos.map((x) => x.id + (x.disponivel ? "+" : "-") + (x.feito ? "F" : "p")).join() === "lei+F,questoes+p,cartoes+p,juris-p" && tr.faltam.join() === "questoes,cartoes" && tr.completo === false && tr.passos[1].n === 5, "R37c a trilha: lei feita; questoes e cartoes faltam; jurisprudencia sem material nao conta: " + tr.faltam);
    ok(api.edTrilhaDoRamo({ leiseca: "d", questoes: "d", flashcards: "d" }, { lei: 1, questoes: 2, cartoes: 1, juris: 0 }).completo === true, "R37d trilha completa: todos os passos COM material foram feitos");
    ok(api.edTrilhaDoRamo({}, {}).faltam.length === 0 && api.edTrilhaDoRamo(null, null).passos.length === 4 && api.edTrilhaDoRamo({ juris: "d" }, { juris: 0 }).passos[3].feito === true, "R37e sem material nada falta; nulos nao quebram; passo feito mesmo sem material fica marcado");
    ok(api.edSessaoCombinada(api.edTrilhaDoRamo({}, { lei: 1, questoes: 1, cartoes: 1, juris: 1 }), 60).map((x) => x.id + ":" + x.minutos).join() === "lei:25,questoes:20,cartoes:10,juris:5", "R37f a sessao combinada reparte 60 min pelos pesos, de 5 em 5, e o ultimo leva o resto (25+20+10+5)");
    const so3 = api.edSessaoCombinada(api.edTrilhaDoRamo({ leiseca: "d" }, { lei: 1, questoes: 1, cartoes: 1, juris: 1 }), 60);
    ok(so3.map((x) => x.id + ":" + x.minutos).join() === "questoes:30,cartoes:20,juris:10" && so3.reduce((x, y) => x + y.minutos, 0) === 60, "R37g so' os passos que faltam entram, e a soma fecha no total (30+20+10)");
    ok(api.edCoberturaDoRamo([{ c: "t", a: "feito", d: "2026-09-10", f: ["leiseca"], rm: [{ id: "x" }] }, { c: "t", a: "feito", d: "2026-09-01", f: ["leiseca"], rm: [{ id: "x" }] }], "t", "x").leiseca === "2026-09-10", "R37b2 a data mais recente vale mesmo quando o registro mais antigo vem depois no diario");
    const sc = (mn, dis) => api.edSessaoCombinada(api.edTrilhaDoRamo({ leiseca: "d" }, Object.assign({ lei: 1 }, dis)), mn);
    ok(sc(45, { questoes: 1, cartoes: 1, juris: 1 }).map((x) => x.minutos).join() === "25,15,5" && sc(45, { questoes: 1, cartoes: 1, juris: 1 }).map((x) => x.forma).join() === "questoes,flashcards,juris", "R37h0 45 min: o ultimo leva o RESTO (25+15+5, nao 25+15+10) e cada item traz a forma de estudo dele");
    ok(sc(25, { questoes: 1, cartoes: 1, juris: 1 }).map((x) => x.minutos).join() === "15,10,5", "R37h1 25 min: o ultimo passo nunca fica com menos de 5 (15+10+5)");
    ok(api.edSessaoCombinada(api.edTrilhaDoRamo({}, { lei: 1, questoes: 1, cartoes: 1, juris: 1 }), 12).map((x) => x.id).join() === "lei,questoes" && api.edSessaoCombinada(api.edTrilhaDoRamo({}, { lei: 1 }), 4).length === 0 && api.edSessaoCombinada(api.edTrilhaDoRamo({ leiseca: "d" }, { lei: 1 }), 60).length === 0 && api.edSessaoCombinada(null, 60).length === 0, "R37h pouco tempo: so' os mais pesados que cabem; menos de 5 min ou nada faltando: sem sessao; nulo nao quebra");
    ok(api.edSessaoCombinada(api.edTrilhaDoRamo({}, { juris: 1 }), 30).map((x) => x.id + ":" + x.minutos).join() === "juris:30", "R37i um passo so' leva o tempo todo");
    /* citacoes */
    ok(api.ramContaCitacoes("Modalidades de licitação", ["a modalidade de licitação pregão", "outra coisa", "licitação sem a outra palavra"]) === 1 && api.ramContaCitacoes("TÍTULO I", ["titulo i"]) === 0 && api.ramContaCitacoes("X", null) === 0, "R37j contar citacoes: a maioria dos radicais do nome; nome so' com palavra generica nao conta");
  }

    /* ---- R25: propor ramos pelo indice da lei (local) ---- */
  {
    const ROM = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI", "XXII", "XXIII", "XXIV", "XXV"];
    const arts = (ns) => ns.map((n) => "Art. " + n + " Texto.");
    const lei = (titulos) => {
      const out = ["LEI Nº 1"];
      titulos.forEach((t, i) => {
        out.push("TÍTULO " + ROM[i], t.nome);
        if (t.caps) t.caps.forEach((c) => { out.push("CAPÍTULO " + c.num, c.nome); arts(c.arts).forEach((x) => out.push(x)); });
        else arts(t.arts).forEach((x) => out.push(x));
      });
      return out.join("\n");
    };
    const T = (nome, arts) => ({ nome, arts });
    const s3 = api.ramSugerirDaLei(lei([T("DAS PARTES", ["1", "2", "3", "4"]), T("DOS ATOS", ["5"]), T("DO FIM", ["6", "7"])]));
    ok(s3.ramos.length === 3 && s3.ramos[0].nome === "TÍTULO I — DAS PARTES" && s3.ramos[1].nome === "TÍTULO II — DOS ATOS" && s3.divisoes === 3 && s3.cortou === 0, "R25 lei com 3 titulos: um ramo por titulo, com o rotulo da lei: " + JSON.stringify(s3.ramos.map((r) => r.nome)));
    ok(s3.ramos.map((r) => r.peso).join() === "5,1,3" && s3.ramos.map((r) => r.nota).join("|") === "arts. 1 a 4|art. 5|arts. 6 a 7", "R25a peso pelo tamanho (o maior = 5, minimo 1) e nota com os artigos: " + s3.ramos.map((r) => r.peso + "/" + r.nota));
    const dois = api.ramSugerirDaLei(lei([{ nome: "DAS PARTES", caps: [{ num: "I", nome: "Um", arts: ["1", "2"] }, { num: "II", nome: "Dois", arts: ["3"] }] }, { nome: "DO FIM", caps: [{ num: "I", nome: "Tres", arts: ["4", "5"] }] }]));
    ok(dois.ramos.length === 3 && /^CAPÍTULO I — Um/.test(dois.ramos[0].nome) && dois.divisoes === 2, "R25b com menos de 3 titulos desce para os capitulos: " + JSON.stringify(dois.ramos.map((r) => r.nome)));
    const C2 = (n1, n2) => ({ nome: "T", caps: [{ num: "I", nome: "a", arts: [n1] }, { num: "II", nome: "b", arts: [n2] }] });
    const tres = api.ramSugerirDaLei(lei([C2("1", "2"), C2("3", "4"), C2("5", "6")]));
    ok(tres.ramos.length === 3 && tres.ramos.every((r) => /^TÍTULO/.test(r.nome)), "R25b2 com 3 titulos ja basta: nao desce para os capitulos: " + JSON.stringify(tres.ramos.map((r) => r.nome)));
    const misto = api.ramSugerirDaLei(lei([{ nome: "A", caps: [{ num: "I", nome: "cheio", arts: ["1", "2"] }, { num: "II", nome: "vazio", arts: [] }] }, T("B", ["3"])]));
    ok(misto.ramos.length === 2 && /CAPÍTULO I — cheio/.test(misto.ramos[0].nome) && /TÍTULO II — B/.test(misto.ramos[1].nome), "R25b3 ao descer: capitulo vazio some e o titulo SEM capitulos fica como ramo: " + JSON.stringify(misto.ramos.map((r) => r.nome)));
    const desigual = api.ramSugerirDaLei(lei([T("PEQUENO", ["1"]), T("GRANDE", Array.from({ length: 30 }, (x, i) => String(i + 2))), T("MEDIO", ["40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50", "51", "52", "53", "54"])]));
    ok(desigual.ramos[0].peso === "1" && desigual.ramos[1].peso === "5", "R25b4 o peso nunca cai abaixo de 1 (divisao minuscula) nem passa de 5: " + desigual.ramos.map((r) => r.peso));
    const longo = api.ramSugerirDaLei(["LEI Nº 1", "TÍTULO I – " + "DAS PARTES E ATOS ".repeat(8).trim(), "Art. 1 Texto.", "TÍTULO II", "B", "Art. 2 Texto.", "TÍTULO III", "C", "Art. 3 Texto."].join("\n"));
    ok(longo.ramos[0].nome.length === 70, "R25b5 nome muito comprido e cortado em 70: " + longo.ramos[0].nome.length);
    const um = api.ramSugerirDaLei(lei([T("ÚNICO", ["1", "2"])]));
    ok(um.ramos.length === 1 && um.ramos[0].peso === "5", "R25c uma divisao so' sem filhos: um ramo");
    ok(api.ramSugerirDaLei("Art. 1 Texto.\nArt. 2 Texto.").ramos.length === 0 && api.ramSugerirDaLei("").ramos.length === 0 && api.ramSugerirDaLei(null).ramos.length === 0 && api.ramSugerirDaLei("   ").divisoes === 0, "R25d sem divisoes ou sem texto: nenhuma proposta (e sem quebrar)");
    const mtos = api.ramSugerirDaLei(lei(Array.from({ length: 25 }, (x, i) => T("D" + i, [String(i + 1)]))));
    ok(mtos.ramos.length === 20 && mtos.cortou === 5 && mtos.divisoes === 25, "R25e mais de 20 divisoes: mostra 20 e diz quantas cortou: " + mtos.ramos.length + "/" + mtos.cortou);
    const rev = api.ramSugerirDaLei(lei([T("DAS PARTES", ["1"]), T("VAZIO", []), T("DOS ATOS", ["2"]), T("DO FIM", ["3"])]));
    ok(rev.ramos.length === 3 && !rev.ramos.some((r) => /VAZIO/.test(r.nome)), "R25f divisao sem artigo nao vira ramo");
  }

  /* ---- R27: ler a resposta da IA (pura) ---- */
  {
    const NL = String.fromCharCode(10);
    const r = api.ramLerRespostaIA(["Claro! Aqui estão os ramos:", "", "++ Modalidades de licitação :: 5 :: pregão e concorrência", "- Fase preparatória :: 4", "* Contratos administrativos", "1. Sanções :: 3 :: arts. 155 a 163", "• Nulidades :: 2", "Espero ter ajudado!"].join(NL));
    ok(r.ramos.length === 5 && r.ignoradas === 2, "R27 aceita ++, -, *, numerado e bolinha; ignora a conversa (2 linhas): " + JSON.stringify(r.ramos.map((x) => x.nome)) + " ign=" + r.ignoradas);
    ok(r.ramos[0].peso === "5" && r.ramos[0].nota === "pregão e concorrência" && r.ramos[1].peso === "4" && r.ramos[2].peso === "" && r.ramos[3].nota === "arts. 155 a 163", "R27a peso e nota de cada linha; sem peso fica em branco (igual aos irmaos)");
    const ruim = api.ramLerRespostaIA(["++ A :: muito", "++ B :: 9", "++ a :: 3", "++ :: 2"].join(NL));
    ok(ruim.ramos.length === 2 && ruim.avisos.length >= 3, "R27b peso invalido, fora da faixa, repetido e sem nome viram AVISO (nao somem): " + JSON.stringify(ruim.avisos) + " " + ruim.ramos.length);
    ok(ruim.ramos[0].peso === "" && ruim.ramos[1].peso === "5", "R27c peso invalido volta ao igual-aos-irmaos; peso fora da faixa e grampeado");
    ok(api.ramLerRespostaIA("").ramos.length === 0 && api.ramLerRespostaIA(null).ramos.length === 0 && api.ramLerRespostaIA("so conversa aqui").ramos.length === 0 && api.ramLerRespostaIA("so conversa aqui").ignoradas === 1, "R27d vazio, nulo e so' conversa: nada (e sem quebrar)");
    const muitos = api.ramLerRespostaIA(Array.from({ length: 40 }, (x, i) => "++ Ramo " + (i + 1) + " :: 3").join(NL));
    ok(muitos.ramos.length === 30 && muitos.cortou === 10, "R27e mais de 30 ramos: entram 30 e conta o corte");
    const cp = api.ramLerRespostaIA("++ Nome :: 4 :: uma nota :: com dois pontos");
    ok(cp.ramos.length === 1 && cp.ramos[0].nome === "Nome", "R27f linha com '::' a mais nao quebra");
    {
      const pPt = api.t("ram_prompt_ia", { t: "X", d: "Y", c: "Z", atuais: "-", indice: api.t("ram_prompt_indice") + NL + "- A" + NL, dados: "" });
      api.setLanguage("en");
      const pEn = api.t("ram_prompt_ia", { t: "X", d: "Y", c: "Z", atuais: "-", indice: api.t("ram_prompt_indice") + NL + "- A" + NL, dados: "" });
      api.setLanguage("pt");
      ok(api.ramLerRespostaIA(pPt).ehPedido === true && api.ramLerRespostaIA(pPt).ramos.length === 0 && api.ramLerRespostaIA(pEn).ehPedido === true && api.ramLerRespostaIA(pEn).ramos.length === 0, "R27h o PEDIDO colado (PT ou EN) nao vira ramo");
      /* (v18.93.0) as assinaturas valem também para o pedido de CORREÇÃO dos ramos */
      const cv = { t: "X", d: "Y", c: "Z", atuais: "-", irmaos: "-", problemas: "-" };
      const cPt = api.t("ram_prompt_corrigir", cv);
      api.setLanguage("en");
      const cEn = api.t("ram_prompt_corrigir", cv);
      api.setLanguage("pt");
      ok(api.ramLerRespostaIA(cPt).ehPedido === true && api.ramLerRespostaIA(cEn).ehPedido === true && api.ramLerRespostaIA(cPt).ramos.length === 0, "R27h1 o pedido de CORREÇÃO colado (PT ou EN) também não vira ramo");
      ok([cPt, cEn].every((p) => api.RAM_PEDIDO_ASSINATURAS.filter((x) => p.indexOf(x) >= 0).length >= 2), "R27h2 o pedido de correção tem 2+ assinaturas em cada idioma (uma só seria frágil)");
      ok(api.RAM_PEDIDO_ASSINATURAS.every((x) => [pPt, pEn, cPt, cEn].some((p) => p.indexOf(x) >= 0)) && api.RAM_PEDIDO_ASSINATURAS.filter((x) => pPt.indexOf(x) >= 0).length >= 2 && api.RAM_PEDIDO_ASSINATURAS.filter((x) => pEn.indexOf(x) >= 0).length >= 2, "R27i contrato: as frases-assinatura existem no texto do pedido (mudar o pedido sem atualizar as assinaturas quebra aqui)");
      /* colado pela metade: so' as regras (o trecho que virava ramos falsos) */
      const soRegras = (p) => { const q = p.split("Law index")[0].split("Índice da lei")[0]; return q.slice(q.indexOf("- ")); };
      ok(api.ramLerRespostaIA(soRegras(pPt)).ehPedido === true && api.ramLerRespostaIA(soRegras(pPt)).ramos.length === 0 && api.ramLerRespostaIA(soRegras(pEn)).ehPedido === true, "R27h2 so' as regras do pedido (colado pela metade) tambem nao vira ramo");
      ok(api.ramLerRespostaIA("++ Responda o que cair :: 3").ehPedido !== true && api.ramLerRespostaIA("++ Responda o que cair :: 3").ramos.length === 1, "R27j resposta normal nao e' confundida com o pedido");
    }
    const sub = api.ramLerRespostaIA("+++ X :: 2" + NL + "-- Y :: 3");
    ok(sub.ramos.map((x) => x.nome).join() === "X,Y", "R27g marcadores repetidos (+++, --) sao limpos: " + sub.ramos.map((x) => x.nome));
  }

  /* ---- R29: pesos pelos registros (pura) ---- */
  {
    const nomes = ["Modalidades de licitação", "Fase preparatória", "Contratos administrativos", "Sanções administrativas"];
    const txt = ["A modalidade de licitação pregão exige...", "Na modalidade de licitação concorrência, o prazo...", "Sobre contratos administrativos, a duração...", "As sanções administrativas previstas..."];
    const r = api.ramPesosPorRegistros(nomes, txt);
    ok(r.map((x) => x.citacoes).join() === "2,0,1,1", "R29 conta quantos registros falam de cada ramo (radicais, com plural/acento): " + r.map((x) => x.citacoes));
    ok(r.map((x) => x.peso).join() === "5,,3,3", "R29a o mais citado vale 5, os demais proporcionais; sem citacao fica SEM peso: " + r.map((x) => x.peso));
    const um = api.ramPesosPorRegistros(["A licitação", "B contrato"], ["licitação licitação", "outro assunto"]);
    ok(um[0].peso === "5" && um[1].peso === "" , "R29b so' um ramo citado: ele leva 5 e o outro nada");
    const fraco = api.ramPesosPorRegistros(["Modalidades de licitação", "Contratos administrativos"], Array.from({ length: 20 }, () => "modalidade de licitação").concat(["contratos administrativos"]));
    ok(fraco[0].peso === "5" && fraco[1].peso === "1", "R29c o ramo pouco citado recebe o minimo 1 (nunca 0): " + fraco.map((x) => x.peso));
    ok(api.ramPesosPorRegistros(["Modalidades"], []).every((x) => x.peso === "" && x.citacoes === 0) && api.ramPesosPorRegistros([], ["x"]).length === 0 && api.ramPesosPorRegistros(null, null).length === 0, "R29d sem registros, sem ramos ou nulo: nada (e sem quebrar)");
    const meio = api.ramPesosPorRegistros(["Contratos administrativos"], ["so' contratos aqui", "administrativos sem o resto"]);
    ok(meio[0].citacoes === 0, "R29e o texto precisa trazer a MAIORIA das palavras do ramo (so' uma de duas nao vale)");
    const gen = api.ramPesosPorRegistros(["TÍTULO II — DAS LICITAÇÕES"], ["a licitação é..."]);
    ok(gen[0].citacoes === 1, "R29f 'TITULO', numero romano e palavras de ligacao nao contam como palavra do ramo: " + gen[0].citacoes);
    const tres = api.ramPesosPorRegistros(["Sanções administrativas pecuniárias"], ["as sanções pecuniárias previstas"]);
    ok(tres[0].citacoes === 1, "R29g2 basta a MAIORIA das palavras (2 de 3)");
    ok(api.ramPesosPorRegistros(["Ato lei"], ["ato lei"])[0].citacoes === 0 && [...api.ramRadicais("Contratos para obras")].join() === "contra,obras" && [...api.ramRadicais("Título XIII")].length === 0, "R29g3 palavras de 3 letras, de ligacao (para) e numero romano (XIII) nao contam como palavra do ramo");
    ok(api.ramPesosPorRegistros(["TÍTULO I"], ["titulo i"])[0].peso === "", "R29g ramo so' com palavra generica nao tem indicio");
    ok([...api.ramRadicais("Sanções administrativas")].join() === "sancoe,admini", "R29h radical = 6 primeiras letras sem acento: " + [...api.ramRadicais("Sanções administrativas")]);
  }

  /* ---- R4: a ida e volta do texto ---- */
  {
    const r = api.lerEdital(BASE);
    const t1 = api.edParaTexto(r);
    const r2 = api.lerEdital(t1);
    const nomes = (rr) => rr.disciplinas[0].topicos[0].ramos.map((x) => x.nome + "/" + x.peso + "/" + x.herdado + "/" + x.nota);
    ok(nomes(r).join("|") === nomes(r2).join("|") && nomes(r2).length === 3, "R4 edParaTexto preserva os ramos (nome, peso, herdado e nota): " + nomes(r2).join("|"));
    ok(t1.indexOf("++ Modalidades de licitação :: 5 :: pregão e concorrência") >= 0 && t1.indexOf("++ Fase preparatória\n") >= 0, "R4a o ramo sem peso volta sem peso inventado; o com nota volta com nota");
    ok(api.edParaTexto(r2) === t1, "R4b a ida e volta e' estavel (idempotente)");
    const linhas = t1.split("\n");
    const i = linhas.findIndex((l) => /^\+ Lei 14\.133/.test(l));
    ok(/^\+\+/.test(linhas[i + 1]) && /^\+\+/.test(linhas[i + 3]) && /^\+ Convênios/.test(linhas[i + 4]), "R4c os ramos voltam logo abaixo do topico deles");
    const sp = api.lerEdital(api.edParaTexto(api.lerEdital("@ D :: 5\n+ T :: 5\n++ Sem peso :: :: so a nota"))).disciplinas[0].topicos[0].ramos[0];
    ok(sp.herdado === true && sp.nota === "so a nota" && sp.peso === 3, "R4c2 ramo SEM peso e COM nota volta sem peso inventado e com a nota: " + JSON.stringify(sp));
    const q = api.edParaTexto(api.lerEdital("@ D :: 5\n+ T :: 5\n++ A :: 12q\n++ B :: 4p"));
    ok(/\+\+ A :: 12q/.test(q) && /\+\+ B :: 4p/.test(q), "R4d o peso em questoes/pontos volta como foi escrito");
  }
  {
    /* recolocar o topico perdido leva os ramos junto */
    const antigo = BASE;
    const novo = ["# ISS Caruaru | prova: 2027-06-01 | horas: 20", "@ Licitações e Contratos :: 5", "+ Convênios :: 2", "@ Direito Financeiro :: 4", "+ Receita Pública :: 4"].join("\n");
    const rec = api.edRecolocarPerdidos(novo, [{ semHerdeiro: true, d: "Licitações e Contratos", t: "Lei 14.133/2021" }], antigo);
    const rr = api.lerEdital(rec.texto);
    const lei = rr.disciplinas[0].topicos.find((t) => /14\.133/.test(t.nome));
    ok(rec.postos === 1 && lei && lei.ramos && lei.ramos.length === 3 && lei.peso === 5, "R5 o topico recolocado volta COM os ramos e o peso: " + JSON.stringify(lei && (lei.ramos || []).length));
  }
  {
    /* numeracao do edital */
    const num = "@ 1. Licitações :: 5\n+ 1.1 Lei 14.133 :: 5\n++ 1.1.1 Modalidades :: 4\n++ 2.a Fases";
    ok(api.temNumeracaoEdital(num) === true, "R6 detecta numeracao");
    const sem = api.tirarNumeracaoEdital(num);
    ok(sem.split("\n")[2] === "++ Modalidades :: 4" && sem.split("\n")[1] === "+ Lei 14.133 :: 5" && sem.split("\n")[3] === "++ 2.a Fases", "R6a tirar a numeracao mexe no nome do ramo SEM virar topico ('+ + ...'): " + JSON.stringify(sem.split("\n")));
    ok(api.temNumeracaoEdital("@ D :: 5\n+ T :: 5\n++ 3.2 Ramo") === true && api.temNumeracaoEdital("@ D :: 5\n+ T :: 5\n++ Ramo") === false, "R6b so' a numeracao do ramo tambem e' detectada");
    ok(api.normalizarMarcadores("@ D :: 5\n- T :: 5\n++ R") === "@ D :: 5\n+ T :: 5\n++ R", "R6c normalizar marcadores nao mexe no ++");
  }

  /* ---- R7: editar os ramos de um topico ---- */
  {
    const ler = (txt) => api.edRamosDoTopico(txt, "Licitações e Contratos", "Lei 14.133/2021");
    ok(ler(BASE).length === 3 && api.edRamosDoTopico(BASE, "licitacoes e contratos", "LEI 14.133/2021").length === 3, "R7 edRamosDoTopico acha o topico sem diferenciar caixa/acento");
    ok(api.edRamosDoTopico(BASE, "X", "Y").length === 0 && api.edRamosDoTopico(BASE, "Direito Financeiro", "Receita Pública").length === 0, "R7a topico inexistente ou sem ramos: lista vazia");
    const copia = ler(BASE); copia[0].nome = "MEXI";
    ok(ler(BASE)[0].nome === "Modalidades de licitação", "R7b devolve COPIAS (mexer nelas nao altera nada)");
    /* trocar tudo */
    const e1 = api.edEditarRamos(BASE, "Licitações e Contratos", "Lei 14.133/2021", [
      { nome: "Fase preparatória", peso: 4 }, { nome: "  Modalidades   de licitação ", peso: "5", nota: "cai muito" }, { nome: "Sanções", peso: "2q" }, { nome: "Nova :: com dois pontos" },
    ]);
    ok(e1 && e1.avisos.length === 0 && e1.ramos.map((x) => x.nome).join("|") === "Fase preparatória|Modalidades de licitação|Sanções|Nova - com dois pontos", "R7c criar, renomear (espacos arrumados), reordenar e '::' no nome vira ' - ': " + (e1 && e1.ramos.map((x) => x.nome).join("|")));
    const lidos = ler(e1.texto);
    ok(lidos.map((x) => x.nome + "/" + x.peso + "/" + x.herdado).join("|") === "Fase preparatória/4/false|Modalidades de licitação/5/false|Sanções/3/false|Nova - com dois pontos/3/true" && lidos[2].abs === 2 && lidos[1].nota === "cai muito", "R7d o texto novo, lido de volta, tem a ordem, os pesos e as notas pedidos: " + lidos.map((x) => x.nome + "/" + x.peso).join("|"));
    const cx = api.edEditarRamos(BASE, "licitacoes e contratos", "lei 14.133/2021", [{ nome: "Caixa", nota: "a :: b" }]);
    ok(cx && ler(cx.texto)[0].nome === "Caixa" && ler(cx.texto)[0].nota === "a - b", "R7c2 acha o topico sem caixa/acento e a nota com '::' vira ' - ' (nao quebra a linha)");
    /* nada mais foi tocado */
    const semRamos = (txt) => txt.split("\n").filter((l) => !/^\+\+/.test(l)).join("\n");
    ok(semRamos(e1.texto) === semRamos(BASE), "R7e o resto do texto (cabecalho, topicos, disciplinas) ficou EXATAMENTE igual");
    /* idempotente */
    const e2 = api.edEditarRamos(e1.texto, "Licitações e Contratos", "Lei 14.133/2021", ler(e1.texto).map((x) => ({ nome: x.nome, peso: x.herdado ? undefined : (x.abs ? x.abs + "q" : x.peso), nota: x.nota })));
    ok(e2.texto === e1.texto, "R7f aplicar a mesma lista de novo nao muda nada (idempotente)");
    /* remover tudo */
    const e3 = api.edEditarRamos(BASE, "Licitações e Contratos", "Lei 14.133/2021", []);
    ok(e3.texto === semRamos(BASE) && ler(e3.texto).length === 0, "R7g lista vazia remove todos os ramos e so' eles");
    /* criar num topico que nao tinha */
    const e4 = api.edEditarRamos(BASE, "Direito Financeiro", "Receita Pública", [{ nome: "Estágios da receita", peso: 4 }]);
    const l4 = e4.texto.split("\n");
    ok(l4[l4.length - 2] === "+ Receita Pública :: 4" && l4[l4.length - 1] === "++ Estágios da receita :: 4" && api.edRamosDoTopico(e4.texto, "Direito Financeiro", "Receita Pública").length === 1, "R7h cria ramo num topico que nao tinha (no fim do texto tambem)");
    ok(api.edRamosDoTopico(e4.texto, "Licitações e Contratos", "Lei 14.133/2021").length === 3, "R7i os ramos dos OUTROS topicos ficam como estavam");
    /* topico inexistente */
    ok(api.edEditarRamos(BASE, "Nada", "Nada", [{ nome: "X" }]) === null, "R7j topico que nao existe: null (nada e' escrito)");
    /* avisos */
    const e5 = api.edEditarRamos(BASE, "Licitações e Contratos", "Lei 14.133/2021", [{ nome: "A" }, { nome: "a" }, { nome: "   " }, { nome: "B", peso: "muito" }, { nome: "C", peso: 9 }]);
    ok(e5.ramos.map((x) => x.nome).join("|") === "A|B|C" && e5.avisos.map((a) => a.tipo).join("|") === "repetido|sem_nome|peso|peso", "R7k repetido, sem nome e peso invalido/fora viram AVISOS (o resto e' gravado): " + JSON.stringify(e5.avisos.map((a) => a.tipo)));
    ok(ler(e5.texto).map((x) => x.nome).join("|") === "A|B|C" && ler(e5.texto)[1].herdado === true && ler(e5.texto)[2].peso === 5 && ler(e5.texto)[2].herdado === false, "R7l peso invalido volta a ser igual-aos-irmaos no texto");
    /* linha em branco e ramos espalhados */
    const sujo = ["@ D :: 5", "+ T :: 5", "", "++ Velho 1", "", "++ Velho 2", "+ Outro :: 3", "++ Do outro :: 2"].join("\n");
    const e6 = api.edEditarRamos(sujo, "D", "T", [{ nome: "Novo" }]);
    ok(e6.texto === ["@ D :: 5", "+ T :: 5", "++ Novo", "", "", "+ Outro :: 3", "++ Do outro :: 2"].join("\n") && api.edRamosDoTopico(e6.texto, "D", "Outro").length === 1, "R7m ramos separados por linhas em branco sao TODOS trocados (sem sobra do velho) e os do topico seguinte ficam: " + JSON.stringify(e6.texto));
    /* fim de linha do Windows */
    const crlf = BASE.replace(/\n/g, "\r\n");
    const e7 = api.edEditarRamos(crlf, "Licitações e Contratos", "Lei 14.133/2021", [{ nome: "Só um" }]);
    ok(!/[^\r]\n/.test(e7.texto) && e7.texto.indexOf("++ Só um\r\n") >= 0, "R7n texto com CRLF continua com CRLF");
    /* fase 2, blocos e cabecalho seguem */
    const rico = ["# X | prova: 2026-12-13 | horas: 20", "# fase 2: discursiva | prova: 2027-01-24 | horas: 25", "& Bloco A | minimo: 60%", "@ D :: 5", "+ T :: 5 :: motivo !d", "++ R1"].join("\n");
    const e8 = api.edEditarRamos(rico, "D", "T", [{ nome: "R1" }, { nome: "R2", peso: 5 }]);
    const back = api.lerEdital(e8.texto);
    ok(back.cfg.fase2 && back.cfg.fase2.prova === "2027-01-24" && back.blocos.length === 1 && back.disciplinas[0].topicos[0].fase2 === true && back.disciplinas[0].topicos[0].ramos.length === 2, "R7o segunda fase, bloco e marca !d continuam intactos");
    /* id estavel: renomear muda o id (e' o que a etiqueta ram_ vai seguir) */
    ok(api.edRamoId("Modalidades de licitação") === "modalidades_de_licitacao" && api.edRamoId("  A/B — C  ") === "a_b_c" && api.edRamoId("") === "" && api.edRamoId("x".repeat(60)).length === 40, "R7p edRamoId: sem acento, minusculo, so' letras/numeros/_ e no maximo 40");
  }

  /* ================= G5b: a tela (Biblioteca) e o editor livre ================= */
  const conduzir = async (api, promessa) => {
    let pronto = false;
    promessa.then(() => { pronto = true; }, () => { pronto = true; });
    for (let i = 0; i < 12 && !pronto; i++) { await Promise.resolve(); try { api._uiFechar(true); } catch (e) {} }
    return promessa;
  };
  const negar = async (api, promessa) => {
    for (let i = 0; i < 6; i++) { await Promise.resolve(); api.uiModalResponder(false); }
    return promessa;
  };
  const achar = (el, pred, acc) => {
    acc = acc || [];
    Array.from((el && el.children) || []).forEach((c) => { if (pred(c)) acc.push(c); achar(c, pred, acc); });
    return acc;
  };
  const cls = (c, k) => new RegExp("(^|\\s)" + k + "(\\s|$)").test(c.className || "");
  const ev = () => ({ prevented: false, preventDefault() { this.prevented = true; }, dataTransfer: { dados: {}, setData(k, v) { this.dados[k] = v; }, setDragImage(el) { this.img = el; }, effectAllowed: "", dropEffect: "" } });
  const EDITAL = "# ISS Caruaru | prova: 2027-06-01 | horas: 20\n@ Licitações :: 5\n+ Lei 14.133 :: 5\n++ Modalidades :: 5 :: pregão\n++ Fase preparatória\n++ Contratos :: 3\n+ Convênios :: 2\n@ Direito Financeiro :: 4\n+ Receita Pública :: 4";
  const MT = () => {
    const r = rodar(); const a = r.api;
    a.matIniciar(); a.edIniciar();
    const ed = a.edCriar("ISS Caruaru Auditor", EDITAL);
    const k = (d, t) => a.matChave(d, t);
    a.matGravarCartoes(k("Licitações", "Lei 14.133"), [
      "Modalidades? :: Pregão e concorrência :: ram_modalidades",
      "Fase? :: Planejamento :: ram_fase_preparatoria",
      "Contrato? :: Escrito :: ram_contratos, extra",
      "Geral? :: Sem ramo",
      "Fantasma? :: x :: ram_inexistente"].join("\n"), { disciplina: "Licitações", topico: "Lei 14.133", concurso: "ISS Caruaru Auditor" });
    a.matGravarCartoes(k("Direito Financeiro", "Receita Pública"), "Receita? :: Estagios :: ram_modalidades", { disciplina: "Direito Financeiro", topico: "Receita Pública", concurso: "ISS Caruaru Auditor" });
    a.$("editor").value = "";
    return { a, ed, k, chave: k("Licitações", "Lei 14.133") };
  };
  const linhas = (a, c) => achar(a.$("gerArvore"), (e) => cls(e, c));
  const txtRamo = (e) => e.textContent.trim();
  const abrirTopicoLei = (a, ed) => {
    a.gerAbrir();
    const root = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.nome === "ISS Caruaru Auditor");
    a.gerAbertosAtual().add(root.id + "|licitacoes"); a.gerPintar();
    return root;
  };

  /* etiquetas */
  {
    const { a } = MT();
    const c = { ownTags: ["ram_Modalidades", "x"], tags: ["ram_Modalidades", "x", "y"], front: "F", back: "B" };
    ok(a.ramIdDoCartao(c) === "modalidades" && a.ramIdDoCartao({ tags: ["a"] }) === "" && a.ramIdDoCartao(null) === "" && a.ramIdDoCartao({ ownTags: ["RAM_Fase"] }) === "fase", "R8 le o ramo da etiqueta ram_<id> (sem diferenciar caixa) e devolve '' sem ela");
    ok(a.ramIdDoCartao({ tags: ["ram_soTags"] }) === "sotags" && a.ramIdDoCartao({ ownTags: ["ram_soOwn"] }) === "sooown".replace("oo", "o"), "R8-0 le a etiqueta tanto de ownTags quanto de tags");
    const t1 = a.ramCartaoComRamo(c, "contratos");
    ok(t1.ownTags.join() === "x,ram_contratos" && t1.tags.join() === "x,y,ram_contratos" && c.ownTags[0] === "ram_Modalidades", "R8a trocar o ramo mantem as outras etiquetas e nao altera o original");
    ok(a.ramCartaoComRamo(c, "").ownTags.join() === "x" && a.ramCartaoComRamo({ front: "F" }, "z").ownTags.join() === "ram_z", "R8b id vazio so' tira a etiqueta; cartao sem etiquetas ganha");
  }
  /* o modelo e a arvore */
  {
    const { a, ed } = MT();
    a.gerAbrir();
    const m = a.gerModeloEditais(a.gerNotasAtual(), []);
    const root = m.roots.find((x) => x.nome === "ISS Caruaru Auditor");
    const lei = root.filhos[0].filhos[0];
    ok(lei.ramos.map((x) => x.nome + ":" + x.total).join("|") === "Modalidades:1|Fase preparatória:1|Contratos:1" && lei.semRamo === 2 && lei.total === 5, "R9 o topico do plano traz os ramos na ordem do edital, com a contagem de cartoes de cada; o resto e' 'geral' (inclusive etiqueta de ramo que nao existe mais): " + JSON.stringify(lei.ramos.map((x) => x.total)) + " geral " + lei.semRamo);
    ok(lei.plano && lei.plano.editalId === ed.id && lei.plano.disciplina === "Licitações" && lei.plano.topico === "Lei 14.133" && root.filhos[0].filhos[1].ramos === undefined, "R9a o no guarda de onde vem (edital/disciplina/topico do plano); topico sem ramos nao ganha o campo");
    ok(lei.ramos[0].peso === 5 && lei.ramos[0].herdado === false && lei.ramos[1].herdado === true && lei.ramos[0].nota === "pregão", "R9b peso, herdado e nota do ramo chegam ao no");
    abrirTopicoLei(a, ed);
    const l = linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent));
    ok(/^▸/.test(l.textContent.trim()) && linhas(a, "ger-ramo").length === 0, "R10 o topico COM ramos tem a seta fechada e nenhum ramo a vista");
    ok(!/[▸▾]/.test(linhas(a, "ger-top").find((e) => /Convênios/.test(e.textContent)).textContent), "R10a topico sem ramos nao tem seta");
    l.children[0].onclick({ stopPropagation() {} });
    const rs = linhas(a, "ger-ramo").map(txtRamo);
    ok(rs.join("|") === "↳ Modalidades (1) ★5|↳ Fase preparatória (1)|↳ Contratos (1) ★3|↳ (geral do tópico) (2)", "R10b abrir mostra os ramos com contagem e estrelas (so' os que tem peso) e o geral: " + rs.join("|"));
    ok(linhas(a, "ger-ramo").every((e) => e.title.length > 20) && linhas(a, "ger-ramo").find((e) => /Modalidades/.test(e.textContent)).title.indexOf("pregão") > 0, "R10c cada ramo explica o que faz (e mostra a nota)");
    linhas(a, "ger-top").find((e) => /Lei 14.133/.test(e.textContent)).children[0].onclick({ stopPropagation() {} });
    ok(linhas(a, "ger-ramo").length === 0, "R10d a seta fecha de novo");
  }
  /* filtrar pelo ramo */
  {
    const { a, ed } = MT();
    abrirTopicoLei(a, ed);
    const lei = () => linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent));
    lei().children[0].onclick({ stopPropagation() {} });
    const lista = () => achar(a.$("gerLista"), (e) => cls(e, "ger-item")).map((e) => e.textContent);
    linhas(a, "ger-ramo").find((e) => /Modalidades/.test(e.textContent)).onclick();
    ok(lista().length === 1 && /Modalidades\?/.test(lista()[0]) && cls(linhas(a, "ger-ramo").find((e) => /Modalidades/.test(e.textContent)), "ger-atual") && !cls(lei(), "ger-atual"), "R11 clicar no ramo lista SO' os cartoes dele; a linha do ramo acende e a do topico nao");
    ok(cls(lei(), "ger-trilha"), "R11-trilha (v18.69.0) com um ramo aberto, o topico dele acende como trilha");
    linhas(a, "ger-ramo").find((e) => /geral do tópico/.test(e.textContent)).onclick();
    ok(lista().length === 2 && lista().some((x) => /Geral\?/.test(x)) && lista().some((x) => /Fantasma\?/.test(x)), "R11a o 'geral' lista os sem ramo E os de etiqueta que nao existe mais");
    lei().onclick();
    ok(lista().length === 5, "R11b clicar no topico volta a listar todos os cartoes dele");
    /* (v18.72.0) a janela "mover para…" lista os ramos debaixo do tópico; escolher um liga o cartão a ele */
    const iGeral = achar(a.$("gerLista"), (e) => cls(e, "ger-item")).findIndex((e) => /Geral\?/.test(e.textContent));
    achar(a.$("gerLista"), (e) => cls(e, "ger-item"))[iGeral].onclick();
    a.$("btnGerPrevMover").onclick();
    const itensDest = achar(a.$("gerDestLista"), (e) => cls(e, "ger-dest-item"));
    const ramoBt = itensDest.find((e) => cls(e, "ger-dest-ramo") && /↳ Modalidades/.test(e.textContent));
    ok(!!ramoBt && ramoBt.disabled !== true, "R11c a janela de destino mostra o ramo 'Modalidades' debaixo do tópico: " + itensDest.map((e) => e.textContent).slice(0, 6).join(" | "));
    await conduzir(a, ramoBt.onclick());
    linhas(a, "ger-ramo").find((e) => /Modalidades/.test(e.textContent)).onclick();
    ok(lista().some((x) => /Geral\?/.test(x)) && lista().some((x) => /Modalidades\?/.test(x)), "R11d escolher o ramo liga o cartão a ele (agora aparece em Modalidades)");
    a.$("btnGerPrevMover").onclick();
    ok(/Últimos destinos/.test(a.$("gerDestLista").textContent) && /Modalidades/.test(a.$("gerDestRec_0").textContent), "R11e o ramo entra em 'Últimos destinos'");
    a.$("btnGerDestFechar").onclick();
  }
  /* soltar cartoes num ramo */
  {
    const { a, ed, chave } = MT();
    abrirTopicoLei(a, ed);
    const lei = () => linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent));
    lei().children[0].onclick({ stopPropagation() {} });
    const it = () => achar(a.$("gerLista"), (e) => cls(e, "ger-item"));
    const iG = () => it().findIndex((e) => /Geral\?/.test(e.textContent));
    it()[iG()].ondragstart(ev());
    const alvo = linhas(a, "ger-ramo").find((e) => /Contratos/.test(e.textContent));
    const eo = ev(); alvo.ondragover(eo);
    ok(eo.prevented === true && cls(alvo, "ger-alvo"), "R12 o ramo aceita cartoes do PROPRIO topico (o topico em si nao aceitaria)");
    const edr = ev();
    const pn = alvo.ondrop(edr);
    ok(edr.prevented === true && a.gerArrastoAtual() === null, "R12-0 soltar cancela o padrao do navegador e termina o arrasto");
    await Promise.resolve();
    ok(/Ligar 1 cartão\(ões\) ao ramo “Contratos”/.test((a.$("uiModalMsg") || {}).textContent || "") && !/OUTRO tópico/.test((a.$("uiModalMsg") || {}).textContent || ""), "R12a a confirmacao diz qual ramo e nao fala em mover: " + (a.$("uiModalMsg") || {}).textContent);
    await negar(a, pn);
    ok(!/Geral\? :: Sem ramo :: ram_/.test(a.matResumosAtual()[chave].cartoes), "R12b dizer NAO nao muda nada");
    it()[iG()].ondragstart(ev());
    await conduzir(a, linhas(a, "ger-ramo").find((e) => /Contratos/.test(e.textContent)).ondrop(ev()));
    ok(/Geral\? :: Sem ramo :: ram_contratos/.test(a.matResumosAtual()[chave].cartoes) && /1 cartão\(ões\) ligado/.test(a.$("gerMsg").textContent) && a.$("btnGerMsgDesfazer").hidden === false, "R12c soltar liga o cartao ao ramo (etiqueta no texto) e oferece desfazer: " + a.$("gerMsg").textContent);
    ok(/Contratos \(2\)/.test(txtRamo(linhas(a, "ger-ramo").find((e) => /Contratos/.test(e.textContent)))) && /geral do tópico\) \(1\)/.test(txtRamo(linhas(a, "ger-ramo").find((e) => /geral do/.test(e.textContent)))), "R12d as contagens da arvore acompanham");
    ok(/Modalidades\? :: Pregão e concorrência :: ram_modalidades/.test(a.matResumosAtual()[chave].cartoes) && /Contrato\? :: Escrito :: ram_contratos, extra/.test(a.matResumosAtual()[chave].cartoes), "R12e os outros cartoes ficam exatamente como estavam");
    await conduzir(a, a.$("btnGerMsgDesfazer").onclick());
    ok(!/Geral\? :: Sem ramo :: ram_/.test(a.matResumosAtual()[chave].cartoes), "R12f desfazer tira a etiqueta");
    /* soltar no geral tira o ramo */
    const im = () => it().findIndex((e) => /Modalidades\?/.test(e.textContent));
    it()[im()].ondragstart(ev());
    await conduzir(a, linhas(a, "ger-ramo").find((e) => /geral do/.test(e.textContent)).ondrop(ev()));
    ok(!/Modalidades\? :: Pregão e concorrência :: ram_/.test(a.matResumosAtual()[chave].cartoes) && /Modalidades\? ::/.test(a.matResumosAtual()[chave].cartoes), "R12g soltar no 'geral' tira o cartao do ramo");
    /* cartao de OUTRO topico: e' movido E ligado, num recibo so' */
    a.gerAbrir();
    const root = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.nome === "ISS Caruaru Auditor");
    a.gerAbertosAtual().add(root.id + "|licitacoes"); a.gerAbertosAtual().add("rm|" + chave + "|ISS Caruaru Auditor"); a.gerPintar();
    linhas(a, "ger-pasta")[0].onclick();
    const iR = it().findIndex((e) => /Receita\?/.test(e.textContent));
    it()[iR].ondragstart(ev());
    const pn2 = linhas(a, "ger-ramo").find((e) => /Fase preparatória/.test(e.textContent)).ondrop(ev());
    await Promise.resolve();
    ok(/1 deles estão em OUTRO tópico e serão movidos/.test((a.$("uiModalMsg") || {}).textContent || ""), "R12h cartao de outro topico: a confirmacao avisa que sera movido");
    await conduzir(a, pn2);
    ok(/Receita\? :: Estagios :: ram_fase_preparatoria/.test(a.matResumosAtual()[chave].cartoes) && !/Receita/.test(((a.matResumosAtual()[a.matChave("Direito Financeiro", "Receita Pública")] || {}).cartoes || "")), "R12i o cartao foi movido para o topico E ligado ao ramo");
    await conduzir(a, a.$("btnGerMsgDesfazer").onclick());
    ok(!/Receita\?/.test(a.matResumosAtual()[chave].cartoes) && /Receita\?/.test(a.matResumosAtual()[a.matChave("Direito Financeiro", "Receita Pública")].cartoes), "R12j UM desfazer volta o cartao ao topico de origem, sem etiqueta");
  }
  /* o editor livre */
  {
    const { a, ed, chave } = MT();
    a.gerAbrir();
    ok(a.$("btnGerRamos").hidden === true, "R13 sem pasta aberta o botao 'Ramos do topico' nao aparece");
    const root = abrirTopicoLei(a, ed);
    const lei = () => linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent));
    linhas(a, "ger-ed").find((e) => /ISS Caruaru Auditor/.test(e.textContent)).onclick();
    ok(a.$("btnGerRamos").hidden === true, "R13a com o EDITAL aberto (e nao um topico) ainda nao");
    lei().onclick();
    ok(a.$("btnGerRamos").hidden === false, "R13b com um TOPICO do plano aberto aparece");
    a.$("btnGerRamos").onclick();
    ok(a.$("dlgRamos").open === true && a.ramLinhasAtual().length === 3 && /Ramos de “Lei 14\.133”/.test(a.$("ramTit").textContent), "R14 abre o editor com os 3 ramos do topico");
    const rows = () => achar(a.$("ramLista"), (e) => cls(e, "ram-linha"));
    const campo = (i, c) => achar(rows()[i], (e) => cls(e, c))[0];
    ok(campo(0, "ram-nome").value === "Modalidades" && campo(0, "ram-peso").value === "5" && campo(1, "ram-peso").value === "" && campo(2, "ram-peso").value === "3" && campo(0, "ram-nota").value === "pregão", "R14a nome, peso e nota de cada ramo aparecem");
    ok(achar(rows()[0], (e) => e.tag === "button").length === 3 && achar(rows()[0], (e) => e.tag === "button")[0].disabled === true && achar(rows()[2], (e) => e.tag === "button")[1].disabled === true, "R14b o primeiro nao sobe e o ultimo nao desce");
    /* editar livremente: renomear, mudar peso, subir, apagar, criar */
    campo(0, "ram-nome").value = "Modalidades de licitação"; campo(0, "ram-nome").oninput();
    campo(2, "ram-peso").value = "1"; campo(2, "ram-peso").onchange();
    achar(rows()[2], (e) => e.tag === "button")[0].onclick();
    ok(a.ramLinhasAtual().map((x) => x.nome).join("|") === "Modalidades de licitação|Contratos|Fase preparatória" && a.ramLinhasAtual()[1].peso === "1", "R14c subir reordena e leva o peso junto");
    achar(rows()[2], (e) => e.tag === "button")[2].onclick();
    ok(a.ramLinhasAtual().length === 2, "R14d apagar tira da lista (so' grava ao salvar)");
    /* limites do sobe/desce e a nota acompanha o campo */
    const antesLista = a.ramLinhasAtual().map((x) => x.nome).join("|");
    a.ramMover(0, -1); a.ramMover(a.ramLinhasAtual().length - 1, 1);
    ok(a.ramLinhasAtual().map((x) => x.nome).join("|") === antesLista && a.ramLinhasAtual().every((x) => x && x.nome), "R14e mover alem das pontas nao faz nada (nem cria linha vazia)");
    campo(0, "ram-nota").value = "nota nova"; campo(0, "ram-nota").oninput();
    ok(a.ramLinhasAtual()[0].nota === "nota nova", "R14f a nota digitada acompanha a linha");
    a.$("btnRamMais").onclick();
    a.ramLinhasAtual()[2].nome = "Sanções"; a.ramLinhasAtual()[2].peso = "4";
    const antesEd = ed.texto, antesCards = a.matResumosAtual()[chave].cartoes;
    ok(a.$("btnRamSalvar").onclick() && a.$("dlgRamos").open === false, "R15 salvar fecha o editor");
    const rams = a.edRamosDoTopico(ed.texto, "Licitações", "Lei 14.133");
    ok(rams.map((x) => x.nome + "/" + x.peso + "/" + x.herdado).join("|") === "Modalidades de licitação/5/false|Contratos/1/false|Sanções/4/false", "R15a o edital recebeu os ramos (ordem, pesos e o novo): " + rams.map((x) => x.nome + "/" + x.peso).join("|"));
    const cs = a.matResumosAtual()[chave].cartoes;
    ok(/Modalidades\? :: Pregão e concorrência :: ram_modalidades_de_licitacao/.test(cs) && !/ram_fase_preparatoria/.test(cs) && /Fase\? :: Planejamento/.test(cs) && /ram_contratos, extra/.test(cs), "R15b RENOMEAR leva a etiqueta dos cartoes junto; APAGAR tira a etiqueta (o cartao fica no geral); os outros nao mudam");
    ok(cs.indexOf("Estagios") < 0 && /Modalidades\? ::/.test(cs), "R15b1 os cartoes de OUTRO topico nao entram no texto deste");
    ok(/Receita\? :: Estagios :: ram_modalidades\s*$/m.test(a.matResumosAtual()[a.matChave("Direito Financeiro", "Receita Pública")].cartoes), "R15b2 renomear NAO mexe nas etiquetas de cartoes de OUTROS topicos");
    ok(/\+\+ Modalidades de licitação :: 5 :: nota nova/.test(ed.texto), "R15c0 a nota editada chegou ao texto do edital");
    const salvo = JSON.parse(a.lojaLer("eac_editais")).find((x) => x.id === ed.id);
    ok(salvo && salvo.texto === ed.texto, "R15c1 o edital foi SALVO na lista (nao so' na memoria)");
    ok(a.ramAplicar({ editalId: "nao-existe", disciplina: "Licitações", topico: "Lei 14.133", chave }, []).motivo === "sem_edital", "R15c2 edital que nao existe: recusa sem escrever nada");
    ok(a.edParaTexto && ed.texto.replace(/\+\+ [^\n]*\n?/g, "") === antesEd.replace(/\+\+ [^\n]*\n?/g, ""), "R15c o resto do texto do edital ficou igual");
    ok(/Ramos salvos: 3 ramo\(s\); 2 cartão\(ões\) acompanharam/.test(a.$("gerMsg").textContent) && a.$("btnGerMsgDesfazer").hidden === false, "R15d aviso conta o que aconteceu e oferece desfazer: " + a.$("gerMsg").textContent);
    const l2 = linhas(a, "ger-ramo").map(txtRamo);
    ok(l2.join("|") === "↳ Modalidades de licitação (1) ★5|↳ Contratos (1) ★1|↳ Sanções (0) ★4|↳ (geral do tópico) (3)", "R15e a arvore ja mostra os ramos novos (o topico abre sozinho): " + l2.join("|"));
    /* UM desfazer volta o edital e os cartoes */
    a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
    await conduzir(a, a.$("btnGerMsgDesfazer").onclick());
    ok(ed.texto === antesEd && a.matResumosAtual()[chave].cartoes === antesCards, "R16 desfazer devolve o texto do edital E as etiquetas dos cartoes de uma vez");
    ok(JSON.parse(a.lojaLer("eac_editais")).find((x) => x.id === ed.id).texto === antesEd, "R16a o desfazer tambem SALVA o edital");
    ok(a.$("editalTexto").value === antesEd, "R16b e atualiza o texto na tela do edital, quando ele esta aberto");
    /* o edital aberto na tela do edital acompanha */
    a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
    a.gerAbrir(); abrirTopicoLei(a, ed);
    lei().onclick(); a.$("btnGerRamos").onclick();
    a.ramLinhasAtual().push({ nome: "Novo no aberto", peso: "", nota: "" });
    a.ramSalvar();
    ok(a.$("editalTexto").value === ed.texto && /\+\+ Novo no aberto/.test(a.$("editalTexto").value), "R17 com o edital aberto na tela dele, o texto de la' acompanha");
    /* dois editais com o MESMO topico: vale o do contexto (o edital sob o qual a pasta foi aberta) */
    {
      const { a, ed } = MT();
      const ed2 = a.edCriar("TCE-PE", "# TCE-PE | prova: 2027-08-01 | horas: 20\n@ Licitações :: 5\n+ Lei 14.133 :: 5\n++ Só do TCE");
      const abrirSob = (edId) => {
        a.gerAbrir();
        const m2 = a.gerModeloEditais(a.gerNotasAtual(), []);
        const r = m2.roots.find((x) => x.id === "ed:" + edId);
        a.gerAbertosAtual().add(r.id); a.gerAbertosAtual().add(r.id + "|licitacoes"); a.gerPintar();
        linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent)).onclick();
      };
      abrirSob(ed2.id);
      ok(a.gerContextoRamos() && a.gerContextoRamos().editalId === ed2.id, "R21 pasta aberta sob o edital B: os ramos editados sao os do B: " + JSON.stringify(a.gerContextoRamos()));
      abrirSob(ed.id);
      ok(a.gerContextoRamos() && a.gerContextoRamos().editalId === ed.id, "R21a e sob o A, os do A");
    }
    /* topico que NAO e' do plano de edital nenhum: sem ramos */
    {
      const { a } = MT();
      a.matGravarCartoes(a.matChave("Livre", "Solta"), "P? :: R", { disciplina: "Livre", topico: "Solta", concurso: "Concurso sem edital" });
      a.gerAbrir();
      const raizSem = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.tipo === "sem" && /Concurso sem edital/.test(x.nome));
      a.gerAbertosAtual().add(raizSem.id); a.gerAbertosAtual().add(raizSem.id + "|livre"); a.gerPintar();
      linhas(a, "ger-top").find((e) => /Solta/.test(e.textContent)).onclick();
      ok(a.gerContextoRamos() === null && a.$("btnGerRamos").hidden === true, "R22 topico que nao esta no plano de nenhum edital: nao ha ramos a editar (botao escondido)");
    }
    /* topico DENTRO de um edital mas que nao esta no plano dele (material antigo): tambem sem ramos */
    {
      const { a, ed, k } = MT();
      a.matGravarCartoes(k("Licitações", "Assunto fora do plano"), "Fora? :: x", { disciplina: "Licitações", topico: "Assunto fora do plano", concurso: "ISS Caruaru Auditor" });
      a.gerAbrir();
      const r = a.gerModeloEditais(a.gerNotasAtual(), []).roots.find((x) => x.id === "ed:" + ed.id);
      a.gerAbertosAtual().add(r.id); a.gerAbertosAtual().add(r.id + "|licitacoes"); a.gerPintar();
      const l = linhas(a, "ger-top").find((e) => /Assunto fora do plano/.test(e.textContent));
      ok(!!l, "R22a o topico de fora do plano aparece sob o edital");
      l.onclick();
      ok(a.gerContextoRamos() === null && a.$("btnGerRamos").hidden === true, "R22b topico sem lugar no plano do edital nao tem ramos a editar");
    }
    /* R26: o botao "propor pelo indice da lei" no editor */
    {
      const { a, ed, chave } = MT();
      const ctx = { editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave };
      a.ramAbrirEditor(ctx);
      ok(a.$("btnRamLei").disabled === true && a.$("btnRamLei").getAttribute("aria-description") === a.t("ram_tip_lei_sem"), "R26 sem lei carregada o botao fica desligado e explica por que");
      a.ramProporDaLei();
      ok(/Não achei/.test(a.$("ramMsg").textContent) && a.ramLinhasAtual().length === 3, "R26a sem lei: avisa e nao mexe na lista");
      a.$("btnRamFechar").onclick();
      a.matResumosAtual()[chave].leiTexto = "   ";
      a.ramAbrirEditor(ctx);
      ok(a.$("btnRamLei").disabled === true, "R26a2 lei so' com espacos conta como sem lei");
      a.$("btnRamFechar").onclick();
      a.matResumosAtual()[chave].leiTexto = ["LEI Nº 14.133", "TÍTULO I", "PARTES", "Art. 1 Texto.", "Art. 2 Texto.", "TÍTULO II", "ATOS", "Art. 3 Texto.", "TÍTULO III", "FIM", "Art. 4 Texto."].join("\n");
      a.ramAbrirEditor(ctx);
      ok(a.$("btnRamLei").disabled === false && a.$("btnRamLei").getAttribute("aria-description") === a.t("ram_tip_lei"), "R26b com lei carregada o botao liga");
      const antes = a.ramLinhasAtual().map((l) => l.nome).join("|");
      a.$("btnRamLei").onclick();
      const dep = a.ramLinhasAtual();
      ok(dep.length === 6 && dep.slice(0, 3).map((l) => l.nome).join("|") === antes && dep[3].nome === "TÍTULO I — PARTES" && dep[3].peso === "5" && /arts\. 1 a 2/.test(dep[3].nota), "R26c acrescenta os ramos da lei DEPOIS dos que a pessoa ja tinha (nao apaga nada): " + dep.map((l) => l.nome));
      ok(a.$("ramLista").children.length === 6, "R26c2 a lista na tela foi repintada com os novos ramos: " + a.$("ramLista").children.length);
      ok(/3 ramo\(s\) novo/.test(a.$("ramMsg").textContent), "R26d diz quantos entraram: " + a.$("ramMsg").textContent);
      a.$("btnRamLei").onclick();
      ok(a.ramLinhasAtual().length === 6 && /0 ramo/.test(a.$("ramMsg").textContent), "R26e propor de novo nao duplica");
      const r = a.ramSalvar();
      const salvos = a.edRamosDoTopico(ed.texto, "Licitações", "Lei 14.133").map((x) => x.nome);
      ok(r.ok && salvos.length === 6 && salvos[3] === "TÍTULO I — PARTES", "R26f salvar grava as propostas no edital: " + salvos);
    }

    {
      const { a, ed, chave } = MT();
      const muitos = ["LEI Nº 1"];
      for (let i = 1; i <= 25; i++) { muitos.push("TÍTULO " + i, "D" + i, "Art. " + i + " Texto."); }
      a.matResumosAtual()[chave].leiTexto = muitos.join("\n");
      a.ramAbrirEditor({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave });
      a.$("btnRamLei").onclick();
      ok(a.ramLinhasAtual().length === 3 + 20 && /primeiros/.test(a.$("ramMsg").textContent) && /5/.test(a.$("ramMsg").textContent), "R26g lei com mais de 20 divisoes: entram 20 e a mensagem avisa do corte: " + a.$("ramMsg").textContent);
    }

    /* R28: pedir a IA e conferir a resposta no editor */
    {
      const { a, ed, chave } = MT();
      const ctx = { editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave };
      a.ramAbrirEditor(ctx);
      ok(a.$("ramIaBox").hidden !== true && a.$("ramIaPasso1").hidden !== true && a.$("ramIaSem").className === "ednovo-sem sem-vazio" && a.$("btnRamConferir").disabled === true, "R28 os dois passos ficam a vista desde o inicio (passo 2 vazio: semaforo cinza e acrescentar desligado)");
      ok(a.$("ramCaminhos").open === false && a.$("ramCaminhosSum").textContent === a.t("ram_cam_sum_mais"), "R28-0 topico que ja' tem ramos: as sugestoes vem recolhidas em 'acrescentar mais ramos'");
      const pedido = await a.$("btnRamIa").onclick();
      ok(a.$("ramIaMsg").textContent === a.t("ram_ia_copiado") && a.$("ramIaPasso1").className === "ednovo-passo feito" && a.$("ramIaBox").className === "ednovo-passo ativo", "R28a0 o botao copia e avisa AO LADO dele (passo 1 feito, passo 2 em destaque)");
      const copiado = await a.navegador.clipboard.readText();
      ok(a.$("ramIaBox").hidden === false && copiado === pedido && /Lei 14\.133/.test(pedido) && /Licitações/.test(pedido) && /ISS Caruaru Auditor/.test(pedido), "R28a o pedido e' copiado e traz topico, disciplina e concurso");
      ok(/Modalidades/.test(pedido) && /Contratos/.test(pedido) && /não repita|sem repetir|without repeating/i.test(pedido), "R28b o pedido lista os ramos que a pessoa ja tem, para a IA nao repetir");
      ok(/\+\+ Nome do ramo :: peso :: nota/.test(pedido) && /1 a 5/.test(pedido) && !/\{[a-z]+\}/.test(pedido), "R28c o pedido diz o formato, a escala de peso e nao deixa {campo} sem preencher");
      ok(!/Índice da lei/.test(pedido) && !/questão/.test(pedido), "R28d sem lei e sem questoes o pedido nao fala de indice nem de questoes");
      a.$("btnRamFechar").onclick();
      a.matResumosAtual()[chave].leiTexto = ["LEI Nº 1", "TÍTULO I", "PARTES", "Art. 1 T.", "Art. 2 T.", "TÍTULO II", "ATOS", "Art. 3 T.", "TÍTULO III", "FIM", "Art. 4 T."].join(String.fromCharCode(10));
      a.ramAbrirEditor(ctx);
      a.qsBancoPor([{ chave, banca: "X", enunciado: "?" }, { chave, banca: "X", enunciado: "??" }]);
      ok(a.$("ramIaComLeiLin").hidden === false && a.$("ramIaComLei").checked === false && a.$("ramIaComLei").disabled === false, "R28e0 com lei colada no topico, a caixa 'mandar junto o indice' aparece DESMARCADA (a lei e' opcional)");
      const p2sem = await a.ramPedirIA();
      ok(p2sem.indexOf(a.t("ram_prompt_indice")) < 0, "R28e1 caixa desmarcada: o pedido sai sem o indice");
      a.$("ramIaComLei").checked = true;
      const p2 = await a.ramPedirIA();
      ok(/2 questão/.test(p2), "R28e2 com questoes guardadas do topico o pedido diz quantas sao: " + p2.slice(-160));
      a.qsBancoPor([]);
      /* clipboard indisponivel: o pedido aparece numa caixa SO' DE LEITURA, nunca na caixa da resposta */
      const orig = a.navegador.clipboard.writeText;
      a.navegador.clipboard.writeText = async () => { throw new Error("negado"); };
      a.$("ramColar").value = "";
      const p3 = await a.ramPedirIA();
      a.navegador.clipboard.writeText = orig;
      ok(a.$("ramColar").value === "" && a.$("ramPedidoTxt").value === p3 && a.$("ramPedidoTxt").hidden === false && a.$("ramPedidoTxt").readOnly === true && p3.length > 100 && a.$("ramIaMsg").textContent === a.t("ram_ia_copie_manual"), "R28e3 sem permissao de copiar, o pedido aparece na caixa SO' DE LEITURA (a da resposta continua vazia)");
      /* colar o PEDIDO no lugar da resposta: as regras viravam 4 ramos falsos */
      a.$("ramColar").value = p3;
      const nAntes = a.ramLinhasAtual().length;
      const rp = a.ramConferirIA();
      ok(rp.ehPedido === true && rp.ramos.length === 0 && a.ramLinhasAtual().length === nAntes && a.$("ramMsg").textContent === a.t("ram_ia_eh_pedido"), "R28e4 colar o proprio pedido como resposta: o app reconhece e nao cria ramo nenhum");
      await a.ramPedirIA();
      ok(a.$("ramPedidoTxt").hidden === true && a.$("ramIaMsg").textContent === a.t("ram_ia_copiado"), "R28e5 copiou de novo: a caixa do pedido some");
      ok(/Índice da lei/.test(p2) && /TÍTULO I — PARTES \(arts\. 1 a 2\)/.test(p2), "R28e com lei carregada o pedido leva o indice dela (com os artigos): " + p2.slice(-200));
      /* conferir */
      const NL = String.fromCharCode(10);
      a.$("ramColar").value = ["Aqui vai:", "++ Modalidades :: 2 :: outra nota", "++ Sanções :: 4 :: arts. 155 a 163", "- Nulidades :: 3", "++ Erro :: muito"].join(NL);
      const antes = a.ramLinhasAtual().map((l) => l.nome + "/" + l.peso);
      /* (v18.92.0) a lista deixa de fora 2 dos 3 atuais: o botão pergunta antes (testes/ramos-lista.js); aqui, "acrescentar" */
      const r = a.ramConferirIA("acrescentar");
      const dep = a.ramLinhasAtual();
      ok(r.novos === 3 && r.jaExistiam === 1 && dep.length === 6, "R28f acrescenta so os 3 ramos novos; o que ja existia (Modalidades) nao duplica: " + dep.map((l) => l.nome));
      ok(dep.slice(0, 3).map((l) => l.nome + "/" + l.peso).join() === antes.join() && dep[0].peso === "5" && dep[0].nota === "pregão", "R28g o que a pessoa ja tinha fica INTACTO (peso e nota nao sao trocados pela IA)");
      ok(dep[3].nome === "Sanções" && dep[3].peso === "4" && dep[3].nota === "arts. 155 a 163" && dep[4].nome === "Nulidades" && dep[5].nome === "Erro" && dep[5].peso === "", "R28h os novos entram na ordem com peso e nota; peso invalido volta ao igual");
      ok(/3 ramo\(s\) novo/.test(a.$("ramMsg").textContent) && /1 já existia/.test(a.$("ramMsg").textContent) && /1 linha\(s\) de conversa/.test(a.$("ramMsg").textContent) && /1 aviso/.test(a.$("ramMsg").textContent), "R28i a conferencia diz o que entrou, o que ja existia, o que ignorou e os avisos: " + a.$("ramMsg").textContent);
      ok(a.$("ramLista").children.length === 6, "R28j a tela foi repintada");
      ok(a.edRamosDoTopico(ed.texto, "Licitações", "Lei 14.133").length === 3, "R28k conferir NAO grava no edital (so' ao salvar)");
      a.$("ramColar").value = "nada util aqui";
      const nada = a.ramConferirIA();
      ok(nada.ramos.length === 0 && /Não achei ramos/.test(a.$("ramMsg").textContent) && a.ramLinhasAtual().length === 6, "R28l resposta sem ramos: avisa e nao mexe na lista");
      a.$("ramColar").value = "++ Sanções :: 4";
      ok(a.ramConferirIA().novos === 0 && a.ramLinhasAtual().length === 6, "R28m colar de novo o mesmo nao duplica");
      const cortar = Array.from({ length: 35 }, (x, i) => "++ Extra " + (i + 1) + " :: 3").join(String.fromCharCode(10));
      a.$("ramColar").value = cortar;
      a.ramConferirIA();
      ok(/primeiros/.test(a.$("ramMsg").textContent) && a.ramLinhasAtual().length === 6 + 30, "R28l2 resposta com mais de 30 ramos: entram 30 e a mensagem avisa do corte: " + a.$("ramMsg").textContent);
      a.$("btnRamFechar").onclick();
      a.ramAbrirEditor(ctx);
      ok(a.$("ramColar").value === "" && a.$("ramIaMsg").textContent === "" && a.$("ramIaPasso1").className === "ednovo-passo" && a.$("ramPedidoTxt").hidden === true && a.$("ramPedidoTxt").value === "", "R28n ao reabrir o editor os passos voltam ao comeco, vazios (e a caixa do pedido some)");
      a.$("btnRamFechar").onclick();
    }

    /* R44: a tela nova — a lei so' e' exigida pelo indice; cada jeito de criar diz o que precisa */
    {
      const { a, ed, k } = MT();
      const NL = String.fromCharCode(10);
      const chR = k("Direito Financeiro", "Receita Pública");
      const ctx = { editalId: ed.id, disciplina: "Direito Financeiro", topico: "Receita Pública", chave: chR };
      a.ramAbrirEditor(ctx);
      ok(a.$("ramCaminhos").open === true && a.$("ramCaminhosSum").textContent === a.t("ram_cam_sum_vazio"), "R44a topico sem ramos: as sugestoes vem abertas, como opcionais");
      ok(a.$("ramLeiSemNada").hidden === false && a.$("ramLeiBox").hidden === true && a.$("btnRamLei").disabled === true && a.$("ramLeiPrecisa").textContent === a.t("ram_lei_precisa_sem") && /falta/.test(a.$("ramLeiPrecisa").className), "R44b sem lei nenhuma: so' o cartao do indice diz que falta a lei (e explica onde carregar)");
      ok(a.$("ramIaComLeiLin").hidden === true && a.$("btnRamIa").disabled !== true && a.$("btnRamMais").disabled !== true, "R44c sem lei: a IA e o '+ Ramo' continuam livres (nem aparece a caixa do indice)");
      ok(a.$("ramPesosLin").hidden === true, "R44d sem ramos na lista, 'pesos pelas minhas questoes' nem aparece (ele nao cria ramos)");
      const ped = await a.ramPedirIA();
      ok(typeof ped === "string" && /Receita Pública/.test(ped) && ped.indexOf(a.t("ram_prompt_indice")) < 0 && a.$("ramIaMsg").textContent === a.t("ram_ia_copiado"), "R44e pedir a IA sem lei nenhuma funciona");
      /* semaforo do passo 2 */
      const sem = () => a.$("ramIaSem").className.replace("ednovo-sem sem-", "");
      a.$("ramColar").value = ped; a.$("ramColar").oninput();
      ok(sem() === "erro" && a.$("ramIaSemTxt").textContent === a.t("ram_ia_eh_pedido") && a.$("btnRamConferir").disabled === true, "R44f colou o PEDIDO: semaforo vermelho e acrescentar desligado");
      a.$("ramColar").value = "so conversa"; a.$("ramColar").oninput();
      ok(sem() === "atencao" && a.$("btnRamConferir").disabled === true, "R44g sem linhas de ramo: amarelo, desligado");
      a.$("ramColar").value = ["Claro:", "++ Receitas originárias :: 4", "++ Receitas derivadas :: 5", "++ receitas derivadas :: 2"].join(NL); a.$("ramColar").oninput();
      ok(sem() === "ok" && a.$("btnRamConferir").disabled === false && a.$("btnRamConferir").textContent === a.t("ram_ia_acrescentar_n", { n: 2 }) && /2 novo/.test(a.$("ramIaSemTxt").textContent) && /1 linha/.test(a.$("ramIaSemTxt").textContent), "R44h resposta boa: verde, diz quantos sao novos e o botao diz quantos vai acrescentar: " + a.$("ramIaSemTxt").textContent);
      a.$("btnRamConferir").onclick();
      ok(a.ramLinhasAtual().length === 2 && sem() === "atencao" && a.$("ramIaSemTxt").textContent === a.t("ram_ia_sem_nada_novo", { r: 2 }) && a.$("btnRamConferir").disabled === true, "R44i depois de acrescentar, o semaforo diz que ja' esta' tudo na lista");
      ok(a.$("ramPesosLin").hidden === false && a.$("btnRamPesos").disabled === true && a.$("ramPesosPrecisa").textContent === a.t("ram_pesos_precisa_sem"), "R44j com ramos na lista, os pesos aparecem e dizem que faltam questoes");
      a.$("ramLista").children[0].children[5].onclick();
      ok(a.$("btnRamConferir").disabled === false && a.$("btnRamConferir").textContent === a.t("ram_ia_acrescentar_n", { n: 1 }), "R44i2 apagar um ramo da lista recalcula o semaforo (aquele volta a ser novo)");
      a.qsBancoPor([{ chave: chR, enunciado: "receitas derivadas?" }]);
      a.ramPintar();
      ok(a.$("btnRamPesos").disabled === false && a.$("ramPesosPrecisa").textContent === a.t("ram_pesos_precisa_ok", { n: 1 }) && /ok/.test(a.$("ramPesosPrecisa").className), "R44k com questoes guardadas, os pesos ligam e dizem quantas sao");
      a.$("btnRamFechar").onclick();
      a.qsBancoPor([]);
      a.ramAbrirEditor(ctx);
      a.ramAdicionar();
      ok(a.$("ramPesosLin").hidden === false, "R44k2 '+ Ramo' tambem mostra a linha dos pesos");
      a.$("btnRamFechar").onclick();
      /* com uma lei ligada ao topico: a caixa da IA cita o nome; so' vem marcada se a lei bate com o nome do topico */
      const L = ["LEI Nº 4.320, DE 17 DE MARÇO DE 1964", "TÍTULO I", "Da Lei de Orçamento", "Art. 1º Esta lei.", "Art. 2º A Lei.", "TÍTULO II", "Da Receita", "Art. 9º Tributo.", "TÍTULO III", "Da Despesa", "Art. 12. A despesa."].join(NL);
      const lei = a.leiGuardar({ nome: "Lei 4.320/1964", texto: L, topicos: [chR] });
      a.ramAbrirEditor(ctx);
      const c = a.ramLeiEscolhida();
      ok(c && c.id === lei.id && a.$("ramIaComLei").checked === (c.combina === true) && a.$("ramIaComLeiRot").textContent === a.t("ram_ia_comlei", { l: c.nome }), "R44l a caixa da IA cita a lei escolhida e so' vem marcada se a lei bate com o topico (combina=" + (c && c.combina) + ")");
      ok(a.$("ramLeiPrecisa").textContent === a.t("ram_lei_precisa_ok", { l: c.nome }) && /ok/.test(a.$("ramLeiPrecisa").className) && a.$("ramLeiSemNada").hidden === true && a.$("btnRamLei").disabled === false, "R44m com lei: o cartao do indice diz que tem o que precisa");
      a.$("ramIaComLei").checked = true;
      ok((await a.ramPedirIA()).indexOf(a.t("ram_prompt_indice")) >= 0, "R44n marcada: o indice vai junto");
      a.ramLeiTrocar("");
      ok(a.$("ramIaComLei").checked === false && a.$("ramIaComLei").disabled === true && a.$("ramIaComLeiRot").textContent === a.t("ram_ia_comlei_sem") && a.$("ramLeiPrecisa").textContent === a.t("ram_lei_precisa_escolher"), "R44o '(nenhuma)': a caixa da IA desmarca e desliga; o cartao do indice pede para escolher");
      ok((await a.ramPedirIA()).indexOf(a.t("ram_prompt_indice")) < 0, "R44p ...e o pedido sai sem indice");
      a.$("btnRamFechar").onclick();
    }

    /* R30: o botao "pesos pelas minhas questoes" */
    {
      const { a, ed, chave } = MT();
      const ctx = { editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave };
      a.ramAbrirEditor(ctx);
      a.$("btnRamPesos").onclick();
      ok(a.$("ramMsg").textContent === a.t("ram_pesos_nada"), "R30 sem questoes nem julgados: diz que nao ha base");
      a.qsBancoPor([{ chave, enunciado: "A modalidade pregão ...", comentario: "", opcoes: [] }, { chave, enunciado: "Sobre isto", comentario: "comentario-unico sobre contratos", opcoes: [] }, { chave: "outro›topico", enunciado: "modalidade modalidade", opcoes: [] }]);
      a.jurGravarTudo({ j1: { id: "j1", tese: "tese-unica: as modalidades de licitação incluem o pregão", topicos: [chave] }, j2: { id: "j2", tese: "modalidade em outro topico", topicos: ["x›y"] } });
      const tx = a.ramTextosDoTopico(chave);
      ok(tx.length === 3 && !tx.some((x) => /outro topico|modalidade modalidade/.test(x)), "R30a le as questoes e os julgados DESTE topico (nao os de outros): " + tx.length);
      ok(tx.some((x) => /comentario-unico/.test(x)) && tx.some((x) => /tese-unica/.test(x)), "R30a2 usa o comentario da questao e a tese do julgado");
      const txtAntes = ed.texto;
      const l0 = a.ramLinhasAtual();
      l0[1].peso = "2"; l0[1].nota = "minha nota";
      const r = a.$("btnRamPesos").onclick();
      const dep = a.ramLinhasAtual();
      ok(/1 já tinham peso/.test(a.$("ramMsg").textContent) || /2 já tinham peso/.test(a.$("ramMsg").textContent), "R30b0 a mensagem conta os que ja tinham peso: " + a.$("ramMsg").textContent);
      ok(dep[0].peso === "5" && dep[1].peso === "2" && dep[1].nota === "minha nota", "R30b o peso que a pessoa JA tinha nao muda; o ramo 'Modalidades' (peso 5 dela) segue: " + dep.map((l) => l.nome + "/" + l.peso));
      a.$("btnRamFechar").onclick();
      a.ramAbrirEditor(ctx);
      const l1 = a.ramLinhasAtual();
      l1[0].peso = ""; l1[1].peso = "";
      a.ramPintar();
      const r2 = a.ramPesosDosRegistros();
      ok(r2.aplicados === 1 && l1[0].peso !== "" && l1[1].peso === "" && r2.semIndicio === 1 && r2.textos === 3, "R30c com o peso em branco, o ramo citado recebe peso; o sem citacao fica em branco: " + JSON.stringify([r2.aplicados, r2.semIndicio, l1.map((l) => l.peso)]));
      ok(/1 ramo\(s\) receberam peso a partir de 3/.test(a.$("ramMsg").textContent) && /1 sem citação/.test(a.$("ramMsg").textContent), "R30d a mensagem conta o que foi feito: " + a.$("ramMsg").textContent);
      ok(ed.texto === txtAntes, "R30e nao grava no edital ate salvar");
      ok(achar(a.$("ramLista").children[0], (e) => cls(e, "ram-peso"))[0].value === l1[0].peso && l1[0].peso !== "", "R30f a tela mostra o peso novo (foi repintada)");
      /* divergencia: o peso dela fica, mas o app AVISA quando os registros dizem outra coisa */
      const sugerido0 = l1[0].peso;
      l1[0].peso = "1";
      const r3 = a.ramPesosDosRegistros();
      ok(l1[0].peso === "1" && r3.divergencias.length === 1 && r3.divergencias[0].meu === 1 && String(r3.divergencias[0].sugerido) === sugerido0 && /divergem/.test(a.$("ramMsg").textContent) && a.$("ramMsg").textContent.indexOf(l1[0].nome) >= 0, "R30g peso dela (1) longe do que os registros sugerem (" + sugerido0 + "): so' avisa, nao troca: " + a.$("ramMsg").textContent);
      l1[0].peso = sugerido0;
      ok(a.ramPesosDosRegistros().divergencias.length === 0 && !/divergem/.test(a.$("ramMsg").textContent), "R30h peso igual ao sugerido: sem aviso");
      const dv = (l, r) => a.ramDivergencias(l, r);
      ok(dv([{ nome: "A", peso: "3" }], [{ peso: "5", citacoes: 4 }]).length === 1 && dv([{ nome: "A", peso: "4" }], [{ peso: "5", citacoes: 4 }]).length === 0, "R30i limite: diferenca de 2 estrelas avisa, de 1 nao");
      ok(dv([{ nome: "A", peso: "" }], [{ peso: "5" }]).length === 0 && dv([{ nome: "A", peso: "12q" }], [{ peso: "5" }]).length === 0 && dv([{ nome: "A", peso: "1" }], [{ peso: "" }]).length === 0 && dv([{ nome: "A", peso: "5" }], [{ peso: "" }]).length === 0 && dv([{ nome: "A", peso: "7" }], [{ peso: "2" }]).length === 0 && dv(null, null).length === 0, "R30j sem peso dela, peso em quantidade, ramo sem indicio ou entrada vazia: sem aviso");
      ok(dv([{ nome: "A", peso: "5" }], [{ peso: "2", citacoes: 1 }])[0].sugerido === 2, "R30k tambem avisa quando ela pos MAIS do que os registros mostram");
      a.$("btnRamFechar").onclick();
      a.qsBancoPor([]); a.jurGravarTudo({});
    }

    /* R31: exportar com subbaralho por ramo e importar de volta */
    {
      const { a, ed, chave, k } = MT();
      a.gerAbrir();
      const notas = a.gerNotasAtual();
      const ch2 = k("Direito Financeiro", "Receita Pública");
      const sel = new Set([chave, ch2]);
      const editalDe = new Map([[chave, "ISS Caruaru Auditor"], [ch2, "ISS Caruaru Auditor"]]);
      const nomes = (m) => [...m.decks.entries()].map(([d, n]) => d + "=" + n).sort().join(" | ");
      const m1 = a.pacMontar(notas, sel, { comEdital: true, comRamos: true, editalDe });
      const pre = "ISS Caruaru Auditor::Licitações::Lei 14.133";
      ok(m1.decks.get(pre + "::Modalidades") === 1 && m1.decks.get(pre + "::Fase preparatória") === 1 && m1.decks.get(pre + "::Contratos") === 1, "R31 com subbaralho por ramo: um baralho por ramo (Edital::Disciplina::Topico::Ramo): " + nomes(m1));
      ok(m1.decks.get(pre) === 2, "R31a o que nao esta em ramo (e a etiqueta de ramo que nao existe mais) fica no baralho do topico: " + nomes(m1));
      ok(m1.decks.get("ISS Caruaru Auditor::Direito Financeiro::Receita Pública") === 1 && m1.decks.size === 5, "R31b topico SEM ramos no edital: a etiqueta ram_ solta nao cria subbaralho: " + nomes(m1));
      const m0 = a.pacMontar(notas, sel, { comEdital: true, comRamos: false, editalDe });
      ok(m0.decks.get(pre) === 5 && m0.decks.size === 2, "R31c sem a opcao, tudo no baralho do topico como sempre: " + nomes(m0));
      const m2 = a.pacMontar(notas, sel, { comEdital: false, comRamos: true, editalDe });
      ok(m2.decks.get("Licitações::Lei 14.133::Modalidades") === 1, "R31d o subbaralho de ramo tambem funciona sem a pasta do edital");
      const cs = a.pacCartoes(m1.itens, true, true);
      ok(cs.some((c) => c.deck === pre + "::Contratos" && /Contrato\?/.test(c.front)) && cs.every((c) => Array.isArray(c.tags)), "R31e os cartoes exportados levam o baralho do ramo (e as etiquetas)");
      ok(a.pacCartoes(m1.itens, true, false).every((c) => c.deck.split("::").length <= 4 && !/::Modalidades$/.test(c.deck)), "R31f pacCartoes sem ramos nao usa subbaralho");
      ok(a.pacNomeDeck({ edital: "E", disciplina: "D", topico: "T" }, true, "R :: x") === "E::D::T::R — x" && a.pacNomeDeck({ disciplina: "D", topico: "T" }, false, "") === "D::T", "R31g o nome do ramo com '::' nao cria nivel a mais");
      ok(a.pacRamoDoCartao({ card: { ownTags: ["ram_modalidades"] }, chave, disciplina: "Licitações", topico: "Lei 14.133", edital: "ISS Caruaru Auditor" }) === "Modalidades" && a.pacRamoDoCartao({ card: { ownTags: ["x"] }, chave, disciplina: "Licitações", topico: "Lei 14.133" }) === "" && a.pacRamoDoCartao({ card: { ownTags: ["ram_zzz"] }, chave, disciplina: "Licitações", topico: "Lei 14.133" }) === "", "R31h o nome do ramo vem da etiqueta + texto do edital; sem etiqueta ou com ramo inexistente: vazio");
      ok(a.pacRamoDoCartao({ card: { ownTags: ["ram_modalidades"] }, chave, disciplina: "Licitações", topico: "Lei 14.133" }) === "Modalidades", "R31i sem o edital informado acha o ramo pelo edital dono do topico");
      /* dois editais com o mesmo topico: o ramo vem do edital da pasta */
      const ed2 = a.edCriar("TCE-PE", "# TCE-PE | prova: 2027-08-01 | horas: 20" + String.fromCharCode(10) + "@ Licitações :: 5" + String.fromCharCode(10) + "+ Lei 14.133 :: 5" + String.fromCharCode(10) + "++ So do TCE");
      ok(a.pacRamoDoCartao({ card: { ownTags: ["ram_so_do_tce"] }, chave, disciplina: "Licitações", topico: "Lei 14.133", edital: "TCE-PE" }) === "So do TCE" && a.pacRamoDoCartao({ card: { ownTags: ["ram_so_do_tce"] }, chave, disciplina: "Licitações", topico: "Lei 14.133", edital: "ISS Caruaru Auditor" }) === "So do TCE", "R31h2 procura o ramo no edital informado e, se nao esta la, nos outros");
      const ed3 = a.edCriar("Ed3", "# Ed3 | prova: 2027-08-01 | horas: 20" + String.fromCharCode(10) + "@ D :: 5" + String.fromCharCode(10) + "+ Tópico › Sub :: 5" + String.fromCharCode(10) + "++ Ramo Um");
      ok(JSON.stringify(a.pacResolverRamo("Ed3", "D", "Tópico › Sub › Ramo Um")) === JSON.stringify({ topico: "Tópico › Sub", ramoId: "ramo_um" }), "R31p2 topico que ja tem ' › ' no nome: acha o corte certo entre topico e ramo: " + JSON.stringify(a.pacResolverRamo("Ed3", "D", "Tópico › Sub › Ramo Um")));
      /* o painel de exportar da Biblioteca (gerAcaoExportar) respeita a opcao
       * (desde a B4a: "Montar pacote" virou o modo exportar de gerenciador.js) */
      {
        a.gerAlternarModo("exportar");
        a.gerMarcarExport(chave, true); a.gerMarcarExport(ch2, true);
        a.gerPintar();
        const cap = {};
        const deps = { construir: async (cards, raiz, estilo, x, al, extras) => { cap.cards = cards; return new Uint8Array(1); }, entregar: async () => {}, confirmar: async () => true };
        a.$("gerExpComEdital").checked = true;
        a.$("gerExpRamos").checked = true;
        await a.gerAcaoExportar("apkg", deps);
        ok(cap.cards && cap.cards.some((c) => /::Lei 14\.133::Modalidades$/.test(c.deck)), "R31q exportar com a opcao ligada: o subbaralho do ramo sai no pacote: " + (cap.cards || []).map((c) => c.deck).join(" | "));
        a.$("gerExpRamos").checked = false; a.$("gerExpRamos").onchange();
        cap.cards = null;
        await a.gerAcaoExportar("apkg", deps);
        ok(cap.cards && !cap.cards.some((c) => /::Modalidades$/.test(c.deck)), "R31r exportar com a opcao desligada: sem subbaralho de ramo");
        ok(/Modalidades/.test(a.$("gerExpDecks").textContent) === false, "R31s a previa acompanha a opcao desligada");
        a.$("gerExpRamos").checked = true; a.$("gerExpRamos").onchange && a.$("gerExpRamos").onchange();
        ok(/Modalidades/.test(a.$("gerExpDecks").textContent), "R31t a previa mostra o subbaralho com a opcao ligada");
        a.gerAlternarModo("gerenciar");
      }
      /* importar de volta */
      const F = (front, tags, deck) => ({ kind: "basic", front, back: "resp", tags, ownTags: tags, deck });
      const imp = a.pacImportar([
        F("Novo1? ", [], "Raiz::ISS Caruaru Auditor::Licitações::Lei 14.133::Modalidades"),
        F("Novo2? ", ["ram_contratos", "x"], "Raiz::ISS Caruaru Auditor::Licitações::Lei 14.133::Modalidades"),
        F("Novo3? ", [], "Raiz::ISS Caruaru Auditor::Licitações::Lei 14.133::Inventado"),
        F("Novo4? ", [], "Raiz::ISS Caruaru Auditor::Licitações::Lei 14.133"),
      ], "decks", undefined, true);
      const cart = a.matResumosAtual()[chave].cartoes;
      ok(/Novo1\? :: resp :: ram_modalidades\s*$/m.test(cart), "R31j o subbaralho do ramo volta como TOPICO + etiqueta do ramo: " + cart.split("\n").filter((l) => /Novo/.test(l)));
      ok(/Novo2\? :: resp :: x, ram_modalidades\s*$/m.test(cart) && !/Novo2[^\n]*ram_contratos/.test(cart), "R31k a etiqueta de ramo que ja vinha e' TROCADA pela do subbaralho (as outras ficam)");
      ok(!a.matResumosAtual()[k("Licitações", "Lei 14.133 › Modalidades")] && !!a.matResumosAtual()[k("Licitações", "Lei 14.133 › Inventado")], "R31l ramo que o edital nao conhece continua virando topico proprio (como antes); o conhecido nao cria topico");
      ok(/Novo4\? :: resp\s*$/m.test(cart) && imp.novos === 4, "R31m cartao no baralho do topico entra sem etiqueta de ramo");
      const semEd = a.pacImportar([F("Novo5? ", [], "Licitações::Lei 14.133::Fase preparatória")], "decks", undefined, false);
      ok(/Novo5\? :: resp :: ram_fase_preparatoria\s*$/m.test(a.matResumosAtual()[chave].cartoes), "R31n sem a pasta do edital tambem resolve o ramo (disciplina::topico::ramo)");
      ok(a.pacResolverRamo("", "Licitações", "Lei 14.133") === null && a.pacResolverRamo("", "Licitações", "") === null && a.pacResolverRamo("Outro Edital", "Licitações", "Lei 14.133 › Modalidades") === null, "R31o sem separador, vazio ou edital que nao e' o dono: nada");
      ok(JSON.stringify(a.pacResolverRamo("", "Licitações", "Lei 14.133 › Modalidades")) === JSON.stringify({ topico: "Lei 14.133", ramoId: "modalidades" }), "R31p sem edital informado procura em todos");
    }

    /* R32: registrar o estudo de um topico COM ramos, de ponta a ponta */
    {
      const { a, ed } = MT();
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      const item = () => a.edItemDoPlano("Licitações", "Lei 14.133");
      const ch = item().chave;
      ok(item().proximo === "Modalidades" && item().ramosFeitos === 0, "R32 ponto de partida: 0 de 3, proximo Modalidades");
      a.edMarcarTeste(item(), "feito", { minutos: 70 }, true);
      const pr = a.edProgressoAtual();
      ok(Object.keys(pr).join() === ch + "›#modalidades" && pr[ch + "›#modalidades"].e === "feito" && !pr[ch], "R32a registrar ESTUDO grava a marca so' no ramo da sessao (e nao no topico)");
      ok(item().ramosFeitos === 1 && item().feito === false && item().proximo === "Fase preparatória", "R32b o topico segue pendente e a agenda passa ao proximo ramo por relevancia (Fase preparatoria: mesmo peso 3 que Contratos, escrita antes)");
      const d = a.edDiario[a.edDiario.length - 1];
      ok(d.c === ch && d.a === "feito" && d.m === 70 && d.rm && d.rm.length === 1 && d.rm[0].id === "modalidades" && d.rm[0].ant === null, "R32c o diario guarda o registro no TOPICO, com os ramos tocados e a marca de antes");
      a.edMarcarTeste(item(), "feito", { minutos: 40 }, true);
      a.edMarcarTeste(item(), "feito", { minutos: 40 }, true);
      ok(item().feito === true && item().ramosFeitos === 3 && a.edDiario.filter((x) => x.c === ch && x.a === "feito").length === 3, "R32d ao estudar o ultimo ramo o topico fica feito; 3 registros no diario, todos no mesmo topico");
      /* desfazer o ultimo registro: so' o ramo dele volta */
      a.edMarcarTeste(item(), "revisado", { minutos: 20 }, true);
      ok(item().revisado === true && item().ramos.every((r) => r.revisado), "R32e registrar REVISAO marca os ramos estudados como revisados");
      const antesDes = a.edDiario.length;
      a.apagarDoDiario(a.edDiario.length - 1);
      const depoisDes = a.edDiario.length;
      const it2 = item();
      ok(it2.ramos.every((r) => r.estado === "feito") && it2.feito === true && it2.revisado === false, "R32f desfazer a revisao devolve as marcas de ANTES de cada ramo (voltam a 'estudado')");
      /* desmarcar */
      a.edMarcarTeste(item(), null, null, true);
      ok(Object.keys(a.edProgressoAtual()).length === 0 && item().ramosFeitos === 0, "R32g desmarcar o topico limpa todos os ramos");
      ok(depoisDes === antesDes - 1, "R32h o registro saiu do diario: " + antesDes + " -> " + depoisDes);
    }

    /* R32i: registro de um topico de OUTRO edital (agenda multi-edital) e desfazer pelo botao "desfazer" */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const ed2 = a.edCriar("TCE-PE", "# TCE-PE | prova: 2027-08-01 | horas: 20" + NL + "@ Licitações :: 5" + NL + "+ Lei 14.133 :: 5" + NL + "++ Um" + NL + "++ Dois");
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      const r2 = a.lerEdital(ed2.texto);
      const it2 = a.montarPlano(r2, { horas: 20, prova: "2027-08-01", feitos: {}, fatores: null, acertos: null }).itens[0];
      ok(it2.ramos.length === 2 && it2.proximo === "Um", "R32i0 o item do edital B tem os ramos dele");
      a.edMarcarTeste(Object.assign({}, it2, { edital: ed2.id }), "feito", { minutos: 30 }, true);
      const dono = a.editaisAtual ? a.editaisAtual() : null;
      const chB = it2.chave;
      const feitoB = ((JSON.parse(a.lojaLer("eac_editais")).find((x) => x.id === ed2.id) || {}).progresso) || {};
      ok(Object.keys(feitoB).join() === chB + "›#um" && Object.keys(a.edProgressoAtual()).length === 0, "R32i1 o registro de uma linha do edital B grava os ramos no progresso do B (e nao no do A que esta aberto): " + Object.keys(feitoB));
    }

    /* R32j: a janela de registrar mostra o ramo da vez e o tempo da sessao */
    {
      const { a, ed } = MT();
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      const it = a.edItemDoPlano("Licitações", "Lei 14.133");
      a.abrirRegistro(it);
      ok(/Lei 14\.133 › Modalidades/.test(a.$("regTitulo").textContent), "R32j o titulo do registro diz quais ramos serao marcados: " + a.$("regTitulo").textContent);
      ok(a.regTempoPlanejadoAtual() === it.minutosSessao && it.minutosSessao < it.minutos && a.$("regMinutos").value === "", "R32k os minutos SUGERIDOS sao os da SESSAO (nao os do topico inteiro), e ficam como sugestao (o campo nasce vazio): " + a.regTempoPlanejadoAtual() + " x " + it.minutos);
    }

    /* R34: o painel "Ramos da disciplina" (Fase 3) */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const hoje = new Date().toISOString().slice(0, 10);
      const r0 = a.lerEdital(ed.texto);
      const plano = (feitos) => a.montarPlano(r0, { horas: 20, prova: "2027-06-01", feitos: feitos || {}, fatores: null, acertos: null });
      const ch = plano().itens.find((i) => i.nome === "Lei 14.133").chave;
      const p0 = a.edPainelRamos(plano(), "Licitações");
      ok(p0.total === 3 && p0.pendentes === 3 && p0.feitos === 0 && p0.pctFeito === 0 && p0.vencidos === 0 && p0.linhas.length === 3, "R34 painel sem nada estudado: 3 ramos pendentes, 0%");
      ok(p0.linhas.map((x) => x.ramo.nome).join("|") === "Modalidades|Fase preparatória|Contratos" && p0.linhas.every((x) => x.topico === "Lei 14.133"), "R34a ordem por relevancia (peso do ramo; empate pela ordem escrita)");
      ok(p0.linhas.map((x) => x.relPct).join() === "32.5,19.5,19.5" && Math.abs(p0.linhas[0].relevancia - 25 * 5 / 11) < 1e-9, "R34b quanto cada ramo vale na disciplina: 32,5% / 19,5% / 19,5% (25 x 5/11 sobre o bruto 35 da disciplina): " + p0.linhas.map((x) => x.relPct));
      ok(p0.proximo && p0.proximo.ramo.nome === "Modalidades" && p0.topicos.length === 1 && p0.topicos[0].nome === "Lei 14.133" && p0.topicos[0].total === 3 && p0.topicos[0].feitos === 0, "R34c proximo ramo e resumo por topico");
      const p1 = a.edPainelRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: hoje }, [ch + "›#fase_preparatoria"]: { e: "feito", d: "2020-01-01" } }), "Licitações");
      ok(p1.feitos === 2 && p1.pendentes === 1 && p1.vencidos === 1 && p1.revisados === 0 && p1.pctFeito === 73, "R34d progresso PONDERADO: os 2 ramos estudados valem 73% (nao 67% da contagem): " + p1.pctFeito);
      ok(p1.linhas.map((x) => x.estado).join() === "feito,venceu,pend", "R34e estado de cada ramo: estudado, revisao vencida, pendente");
      ok(a.edPainelRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: hoje }, [ch + "›#fase_preparatoria"]: { e: "feito", d: "2020-01-01" } }), "Licitações", "pendentes").linhas.map((x) => x.ramo.nome).join() === "Contratos", "R34f filtro 'a estudar': so' os pendentes");
      ok(a.edPainelRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: hoje }, [ch + "›#fase_preparatoria"]: { e: "feito", d: "2020-01-01" } }), "Licitações", "revisar").linhas.map((x) => x.ramo.nome).join() === "Fase preparatória", "R34g filtro 'a revisar': so' os vencidos");
      ok(a.edPainelRamos(plano(), "Licitações", "qualquer").linhas.length === 3, "R34h filtro desconhecido = todos");
      const p2 = a.edPainelRamos(plano({ [ch + "›#modalidades"]: { e: "revisado", d: hoje } }), "Licitações");
      ok(p2.linhas[0].estado === "revisado", "R34i0 ramo revisado tem o estado 'revisado' (nao so' 'estudado')");
      ok(p2.revisados === 1 && p2.pctRevisado === 45 && p2.pctFeito === 45, "R34i revisado conta como estudado e tem a sua propria barra (45%)");
      const tudo = {}; ["modalidades", "fase_preparatoria", "contratos"].forEach((id) => { tudo[ch + "›#" + id] = { e: "feito", d: hoje }; });
      const p3 = a.edPainelRamos(plano(tudo), "Licitações");
      ok(p3.pctFeito === 100 && p3.proximo === null && p3.pendentes === 0, "R34j tudo estudado: 100% e nenhum proximo");
      const pf = a.edPainelRamos(plano(), "Direito Financeiro");
      ok(pf.total === 0 && pf.linhas.length === 0 && pf.proximo === null && a.edPainelRamos(plano(), "Nao existe").total === 0 && a.edPainelRamos(null, "x").total === 0, "R34k disciplina sem ramos (ou inexistente, ou sem plano): vazio e sem quebrar");
      /* relevancia ABSOLUTA: assunto pesado com ramos vem antes de assunto leve */
      const rAbs = a.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL + "@ D :: 5" + NL + "+ Leve :: 2" + NL + "++ L1 :: 3" + NL + "++ L2 :: 3" + NL + "+ Pesado :: 5" + NL + "++ P1 :: 3" + NL + "++ P2 :: 3");
      const pAbs = a.edPainelRamos(a.montarPlano(rAbs, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null }), "D");
      ok(pAbs.linhas.map((x) => x.ramo.nome).join() === "P1,P2,L1,L2" && pAbs.linhas[0].relevancia === 12.5 && pAbs.linhas[2].relevancia === 5, "R34l ramo de assunto de peso alto (12,5) vem ANTES de ramo de assunto leve (5), mesmo com o topico leve escrito primeiro: " + pAbs.linhas.map((x) => x.ramo.nome));
      const pFat = a.edPainelRamos(a.montarPlano(rAbs, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: { "d›leve": 3 } }), "D");
      ok(a.montarPlano(rAbs, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: { "d›leve": 3 } }).itens[0].nome === "Leve" && pFat.linhas.map((x) => x.ramo.nome).join() === "P1,P2,L1,L2", "R34l2 a lista se ordena por RELEVANCIA na prova, nao pela ordem da agenda (a dificuldade pode por 'Leve' na frente na agenda, e o painel continua com o Pesado primeiro)");
      /* a tela */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.abrirDisciplina("Licitações");
      const linhas = () => Array.from(a.$("dscRamosLista").children || []).filter((l) => /dsc-ramo-lin/.test(l.className));
      ok(a.$("dlgDisciplina").open === true && a.$("dscRamosBloco").hidden === false && linhas().length === 3, "R34m o painel da disciplina mostra o bloco de ramos (3 linhas)");
      ok(/0 de 3 ramos estudados · 0%/.test(a.$("dscRamosResumo").textContent) && a.$("dscRamosBarra").children.length === 1, "R34n resumo ponderado e barra: " + a.$("dscRamosResumo").textContent);
      const tx = (l) => Array.from(l.children).map((c) => c.textContent);
      ok(tx(linhas()[0])[1] === "Lei 14.133 › Modalidades" && /★5 · 32,5% da disciplina/.test(tx(linhas()[0])[2]) && tx(linhas()[0])[0] === "a estudar" && tx(linhas()[0])[4] === "estudar", "R34o cada linha: estado, 'topico › ramo', estrelas e quanto vale, botao: " + tx(linhas()[0]));
      ok(Array.from(a.$("dscRamosFiltro").children).map((o) => o.textContent).join("|") === "todos (3)|a estudar (3)|a revisar (0)", "R34p o filtro mostra as contagens");
      a.$("dscRamosFiltro").value = "revisar"; a.$("dscRamosFiltro").onchange();
      ok(a.$("dscRamosFiltro").value === "revisar", "R34q0 o filtro escolhido continua selecionado depois de repintar");
      ok(linhas().length === 0 && /Nenhum ramo neste filtro/.test(a.$("dscRamosLista").textContent), "R34q filtro sem resultado: mensagem");
      a.$("dscRamosFiltro").value = "todos"; a.$("dscRamosFiltro").onchange();
      ok(linhas().length === 3, "R34r voltar a 'todos'");
      /* botao: abre o registro com o ramo marcado */
      linhas()[1].children[4].onclick();
      ok(a.$("dlgDisciplina").open === false && a.$("dlgRegistro").open === true && /Lei 14\.133 › Fase preparatória$/.test(a.$("regTitulo").textContent) && a.$("regRamosRot").textContent === "O que você estudou?", "R34s o botao 'estudar' fecha o painel e abre o registro JA com aquele ramo marcado: " + a.$("regTitulo").textContent);
      a.$("dlgRegistro").close();
      /* ramo ja estudado: o botao vira 'revisar' e o registro abre em REVISAO */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: "2020-01-01" } });
      a.abrirDisciplina("Licitações");
      ok(tx(linhas()[0])[0] === "revisão vencida" && tx(linhas()[0])[4] === "revisar" && /1 com revisão vencida/.test(a.$("dscRamosResumo").textContent), "R34t ramo estudado ha muito tempo: 'revisao vencida' e botao 'revisar'");
      ok(/1 de 3 ramos estudados · 45%/.test(a.$("dscRamosResumo").textContent) && Array.from(a.$("dscRamosFiltro").children).map((o) => o.textContent).join("|") === "todos (3)|a estudar (2)|a revisar (1)", "R34t2 o resumo usa o progresso de ESTUDO (45%) e o filtro conta os pendentes (2) e os a revisar (1): " + a.$("dscRamosResumo").textContent);
      linhas()[0].children[4].onclick();
      ok(a.$("regRamosRot").textContent === "O que você revisou?" && /Lei 14\.133 › Modalidades$/.test(a.$("regTitulo").textContent) && a.$("regRamos").children[0].children[0].checked === true && a.$("regRamos").children[1].children[0].disabled === false && a.$("regRamos").children[1].children[0].checked === false && /reg-ramo-antes/.test(a.$("regRamos").children[1].className), "R34u o botao 'revisar' abre o registro em REVISAO com o ramo marcado (os pendentes desmarcados, mas marcaveis como 'estudado antes' — v18.55.0)");
      ok(a.regFormasAtual().join() === "revisao", "R34u2 abrir por um ramo ja estudado troca a forma padrao para 'revisao' (o tempo vai para a conta certa)");
      a.$("dlgRegistro").close();
      /* ramo JA REVISADO: nao e' elegivel, entao abre sem ele marcado */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "revisado", d: hoje } });
      a.abrirDisciplina("Licitações");
      linhas()[0].children[4].onclick();
      ok(a.$("regRamos").children[0].children[0].checked === false && a.$("regRamos").children[0].children[0].disabled === false && /já revisado \(em dia\)/.test(a.$("regRamos").children[0].children[2].textContent), "R34u3 ramo ja revisado (em dia): o registro abre sem ele, dizendo 'já revisado' — e pode ser marcado como revisão antecipada (v18.55.0)");
      a.$("dlgRegistro").close();
      /* disciplina sem ramos: o bloco some */
      a.abrirDisciplina("Direito Financeiro");
      ok(a.$("dscRamosBloco").hidden === true, "R34v disciplina sem ramos: o bloco nao aparece");
      a.$("dlgDisciplina").close();
    }

    /* R35: o nome da disciplina na agenda do topo abre o painel mesmo sem edital aberto */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const ed2 = a.edCriar("TCE-PE", "# TCE-PE | prova: 2027-08-01 | horas: 20" + NL + "@ Licitações :: 5" + NL + "+ Lei 14.133 :: 5" + NL + "++ Um" + NL + "++ Dois");
      const itemDe = (e, prova) => a.montarPlano(a.lerEdital(e.texto), { horas: 20, prova, feitos: {}, fatores: null, acertos: null }).itens.find((x) => x.nome === "Lei 14.133");
      /* (19.94.0) "ver a disciplina" mora no "⋯" da linha (era o nome sublinhado no meio do motivo) */
      const linkDe = (li) => {
        const r = [];
        const anda = (cls) => { const out = []; const f0 = (x) => Array.from(x.children || []).forEach((f) => { if (new RegExp("(^| )" + cls + "( |$)").test(f.className || "")) out.push(f); f0(f); }); f0(li); return out; };
        const bm = anda("ed-mais-bt")[0];
        if (bm) bm.onclick({ stopPropagation() {} });
        anda("ed-menu-disc").forEach((x) => r.push(x));
        return r[0];
      };
      a.hubVoltar();
      const li = a.edLinhaAgendaTeste(Object.assign({}, itemDe(ed2, "2027-08-01"), { edital: ed2.id }));
      const lk = linkDe(li);
      ok(!!lk && /Licitações/.test(lk.textContent), "R35 o '⋯' da linha da agenda leva a disciplina, pelo nome: " + (lk && lk.textContent));
      lk.onclick({ stopPropagation() {} });
      ok(a.$("dlgDisciplina").open === true && a.$("dscTitulo").textContent === "Licitações" && a.$("editalTexto").value === ed2.texto, "R35a SEM edital aberto: abre o edital da linha (B) e depois o painel da disciplina dele: " + a.$("dscTitulo").textContent);
      ok(a.$("dscRamosBloco").hidden === false && /Lei 14\.133 › Um/.test(a.$("dscRamosLista").textContent), "R35b o painel mostra os ramos do edital certo (B, nao o A)");
      a.$("dlgDisciplina").close();
      /* com OUTRO edital aberto: troca */
      a.hubAbrirEdital(ed.id);
      ok(a.$("editalTexto").value === ed.texto, "R35c (A aberto)");
      const liB = a.edLinhaAgendaTeste(Object.assign({}, itemDe(ed2, "2027-08-01"), { edital: ed2.id }));
      linkDe(liB).onclick({ stopPropagation() {} });
      ok(a.$("editalTexto").value === ed2.texto && /Lei 14\.133 › Um/.test(a.$("dscRamosLista").textContent), "R35d com o edital A aberto e a linha do B: abre o B (o painel nao mostra a disciplina do A)");
      a.$("dlgDisciplina").close();
      /* mesmo edital: NAO recarrega (texto em edicao fica) */
      a.$("editalTexto").value = ed2.texto + NL + "+ Tópico novo :: 3";
      const liB2 = a.edLinhaAgendaTeste(Object.assign({}, itemDe(ed2, "2027-08-01"), { edital: ed2.id }));
      linkDe(liB2).onclick({ stopPropagation() {} });
      ok(/Tópico novo/.test(a.$("editalTexto").value), "R35e com o edital da linha ja aberto o texto em edicao NAO e' recarregado");
      a.$("dlgDisciplina").close();
      /* linha sem edital (edital unico aberto): abre direto */
      a.hubAbrirEdital(ed.id);
      const liA = a.edLinhaAgendaTeste(itemDe(ed, "2027-06-01"));
      linkDe(liA) && linkDe(liA).onclick({ stopPropagation() {} });
      ok(a.$("dlgDisciplina").open === true && a.$("editalTexto").value === ed.texto, "R35f linha sem 'edital' (edital unico aberto): abre o painel direto");
      a.$("dlgDisciplina").close();
    }

    /* R38: a trilha na tela — agenda, painel da disciplina e registro (Fase 5) */
    {
      const { a, ed, chave } = MT();
      const NL = String.fromCharCode(10);
      const hoje = new Date().toISOString().slice(0, 10);
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.matResumosAtual()[chave].leiTexto = "Art. 1 Texto da lei.";
      a.qsBancoPor([{ chave, enunciado: "Sobre a modalidade pregão...", comentario: "", opcoes: [] }, { chave, enunciado: "Outra modalidade de licitação", comentario: "", opcoes: [] }]);
      const mat = a.ramMaterialDoTopico(chave, a.edItemDoPlano("Licitações", "Lei 14.133").ramos);
      ok(mat.modalidades.lei === 1 && mat.modalidades.cartoes === 1 && mat.modalidades.questoes === 2 && mat.modalidades.juris === 0, "R38 o material do ramo: lei (do topico), 1 cartao com a etiqueta ram_, 2 questoes que citam o ramo, 0 julgados: " + JSON.stringify(mat.modalidades));
      ok(mat.contratos.cartoes === 1 && mat.contratos.questoes === 0 && mat.fase_preparatoria.cartoes === 1, "R38a cada ramo tem os seus numeros");
      const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
      const achar2 = (raiz, teste, acc) => { Array.from(raiz.children || []).forEach((f) => { if (teste(f)) acc.push(f); achar2(f, teste, acc); }); return acc; };
      const chips = () => achar2(a.edLinhaAgendaTeste(Object.assign({}, it(), { edital: ed.id })), (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []);
      ok(/trilha: lei ○ · questões ○ \(2\) · cartões ○ · julgados —/.test(chips()[0].title), "R38b o balao do chip mostra a trilha do ramo: " + chips()[0].title);
      a.edDiario.push({ d: hoje, c: it().chave, n: "Lei", a: "feito", f: ["leiseca", "questoes"], rm: [{ id: "modalidades", ant: null }] });
      ok(/trilha: lei ✓ · questões ✓ · cartões ○ · julgados —/.test(chips()[0].title) && /trilha: lei ○/.test(chips()[1].title), "R38c depois de um registro com lei e questoes o ramo mostra ✓ nesses passos (e os outros ramos nao): " + chips()[0].title);
      a.abrirRegistro(it());
      ok(/Jurisprudência/.test(a.$("regFormas").textContent) && a.$("regFormas").children.length === 9, "R38d 'Jurisprudencia' aparece entre as formas de estudo do registro (9 formas): " + a.$("regFormas").children.length);
      a.$("dlgRegistro").close();
      /* painel da disciplina */
      a.abrirDisciplina("Licitações");
      const lin = () => Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className));
      const falta = (l) => achar2(l, (f) => /dsc-ramo-falta/.test(f.className || ""), [])[0];
      ok(falta(lin()[0]).textContent === "falta: cartões" && /trilha: lei ✓ · questões ✓ · cartões ○/.test(falta(lin()[0]).title), "R38e o painel da disciplina diz o que FALTA de cada ramo: " + falta(lin()[0]).textContent);
      ok(falta(lin()[1]).textContent === "falta: lei, cartões", "R38f o ramo sem registro: falta lei e cartoes (sem questoes: nao ha): " + falta(lin()[1]).textContent);
      a.$("dlgDisciplina").close();
      /* registro: sessao combinada */
      a.abrirRegistro(it());
      const bl = a.$("regTrilha");
      ok(bl.hidden === false && /^Modalidades — falta: cartões/.test(bl.textContent) && /lei ✓ · questões ✓ · cartões ○ · julgados —/.test(bl.children[0].title) && !/Sessão combinada/.test(bl.textContent), "R38g o registro diz, numa linha, o que FALTA no ramo marcado (a trilha inteira fica no balão): " + bl.textContent + " | " + bl.children[0].title);
      const abrirBt = achar2(bl, (f) => /reg-trilha-abrir-btn/.test(f.className || ""), []);
      ok(abrirBt.map((b) => b.textContent).join("|") === a.t("ed_passo_abrir", { x: a.t("ed_passo_cartoes") }), "R38g2 um botao 'Abrir' so' para o que FALTA e tem material (cartoes; lei e questoes ja feitas, julgados sem material): " + abrirBt.map((b) => b.textContent));
      ok(a.edAbrirPasso(it(), "nao_existe") === "" && a.edAbrirPasso(null, "lei") === "", "R38g3 passo desconhecido ou item vazio: nao abre nada");
      ok(a.edAbrirPasso(it(), "lei") === "lei", "R38g3b o passo existente abre e devolve o id dele");
      a.abrirRegistro(it());
      const abriuDe = (k) => {
        a.abrirRegistro(it());
        const bs = achar2(a.$("regTrilha"), (f) => /reg-trilha-abrir-btn/.test(f.className || ""), []);
        bs[k].onclick();
        return bs[k].abriu;
      };
      ok(abriuDe(0) === "cartoes", "R38g3c o botao abre O SEU material (cartoes)");
      a.abrirRegistro(it());
      a.$("dlgRegistro").open = true;
      abrirBt[0].onclick();
      ok(a.$("dlgRegistro").open === false, "R38g4 abrir o material fecha a janela de registro (aberta, ela deixaria o resto inerte)");
      a.abrirRegistro(it());
      a.regTipoTrocar();
      ok(a.$("regTrilha").hidden === true, "R38h na REVISAO nao ha trilha");
      a.$("dlgRegistro").close();
      a.edDiario.push({ d: hoje, c: it().chave, n: "Lei", a: "feito", f: ["flashcards"], rm: [{ id: "modalidades", ant: null }] });
      a.abrirRegistro(it());
      ok(/Modalidades — trilha ✓/.test(a.$("regTrilha").textContent) && !/Abrir/.test(a.$("regTrilha").textContent), "R38i com tudo feito o registro diz 'trilha ✓' e nao oferece abrir nada: " + a.$("regTrilha").textContent);
      a.$("dlgRegistro").close();
      a.abrirDisciplina("Licitações");
      ok(falta(Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className))[0]).textContent === "trilha ✓", "R38i2 ramo com a trilha completa: o painel da disciplina diz 'trilha ✓'");
      a.$("dlgDisciplina").close();
      /* na REVISAO nao ha trilha, mesmo com ramo marcado */
      a.edProgressoPor({ [it().chave + "›#modalidades"]: { e: "feito", d: "2020-01-01" } });
      a.abrirRegistro(it());
      a.regTipoTrocar();
      ok(a.$("regRamos").children[0].children[0].checked === true && a.$("regTrilha").hidden === true, "R38i3 na revisao com ramo marcado a trilha continua escondida");
      a.$("dlgRegistro").close();
    }
    /* R38-b: ramos SEM material nao aparecem na trilha; no maximo 3 linhas */
    {
      const { a } = MT();
      const NL = String.fromCharCode(10);
      const mkEd = (n) => "# X | prova: 2027-06-01 | horas: 20" + NL + "@ D :: 5" + NL + "+ T :: 5" + NL + Array.from({ length: n }, (x, k) => "++ Ramo" + String.fromCharCode(65 + k)).join(NL);
      a.$("editalTexto").value = mkEd(2); a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      const itS = () => a.edItemDoPlano("D", "T");
      a.abrirRegistro(itS());
      ok(a.$("regTrilha").hidden === true, "R38j ramos sem NENHUM material (sem lei, cartoes, questoes ou julgados): nao ha trilha para mostrar");
      a.abrirDisciplina("D");
      const l0 = Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className))[0];
      const f0 = Array.from(l0.children).find((f) => /dsc-ramo-falta/.test(f.className || ""));
      ok(f0.textContent === "sem material" && /semmat/.test(f0.className) && /ram_/.test(f0.title) && !/falta/i.test(f0.textContent), "R38k ramo sem NENHUM material: o painel diz 'sem material' (nao 'falta') e o balao ensina como criar: " + f0.textContent + " / " + f0.title);
      a.$("dlgDisciplina").close();
      a.$("dlgRegistro").close();
      /* 5 ramos com material (lei do topico): so' 3 linhas */
      const chS = itS().chave;
      a.$("editalTexto").value = mkEd(5);
      a.matGravarCartoes(a.matChave("D", "T"), "X? :: y", { disciplina: "D", topico: "T" });
      a.matResumosAtual()[a.matChave("D", "T")].leiTexto = "Art. 1 Texto.";
      a.abrirRegistro(a.edItemDoPlano("D", "T"));
      a.$("btnRegRamosTodos").onclick();
      ok(a.$("regTrilha").hidden === false && a.$("regTrilha").children.length === 3, "R38l com 5 ramos marcados a trilha mostra no maximo 3 linhas: " + a.$("regTrilha").children.length);
      a.$("dlgRegistro").close();
    }

    /* R40: PULAR um ramo (não vou estudar) */
    {
      const { a, ed, chave } = MT();
      const hoje = new Date().toISOString().slice(0, 10);
      const r0 = a.lerEdital(ed.texto);
      const plano = (feitos) => a.montarPlano(r0, { horas: 20, prova: "2027-06-01", feitos: feitos || {}, fatores: null, acertos: null });
      const itDe = (feitos) => plano(feitos).itens.find((i) => i.nome === "Lei 14.133");
      const ch = itDe().chave;
      const K = (id) => ch + "›#" + id;
      const pul = { [K("fase_preparatoria")]: { e: "pulado", d: hoje } };
      const i1 = itDe(pul);
      ok(i1.ramosPulados === 1 && i1.ramos[1].pulado === true && i1.ramos[1].feito === false && i1.ramos[0].pulado === false, "R40 ramo com a marca 'pulado': fica pulado, NAO estudado, e o contador soma 1");
      ok(i1.sessao.indexOf("fase_preparatoria") < 0 && i1.sessao.length > 0, "R40a o ramo pulado nunca entra na sessao da vez");
      ok(Math.abs(a.edRestante(i1) - 8 / 11) < 1e-9 && a.edCredito(i1) === 0, "R40b o pulado sai do que FALTA (8/11) e nao gera credito: " + a.edRestante(i1) + " / " + a.edCredito(i1));
      ok(i1.minutos === i1.ramos.filter((r) => !r.pulado).reduce((x, r) => x + r.minutos, 0), "R40c o tempo reservado soma so' os ramos que faltam");
      const i2 = itDe(Object.assign({ [K("modalidades")]: { e: "feito", d: hoje } }, pul));
      ok(Math.abs(a.edCredito(i2) - 5 / 8) < 1e-9 && i2.feito === false && i2.parcial === true, "R40d com 1 estudado e 1 pulado o credito e' 5/8 (renormalizado) e o topico segue parcial: " + a.edCredito(i2));
      const i3 = itDe(Object.assign({ [K("modalidades")]: { e: "feito", d: hoje }, [K("contratos")]: { e: "feito", d: hoje } }, pul));
      ok(i3.feito === true && a.edCredito(i3) === 1 && a.edRestante(i3) === 0 && i3.ramosFeitos === 2 && i3.ramosPulados === 1, "R40e estudados os outros, o topico CONCLUI (o pulado nao segura) com credito 1");
      const i3r = itDe(Object.assign({ [K("modalidades")]: { e: "revisado", d: hoje }, [K("contratos")]: { e: "revisado", d: hoje } }, pul));
      ok(i3r.revisado === true && a.edCreditoRev(i3r) === 1 && i3r.estado === "revisado", "R40f revisados os outros, o topico conta como revisado");
      /* registrar nao toca no pulado */
      const prog = Object.assign({}, pul);
      const it = itDe(prog);
      it.ramosEscolhidos = ["fase_preparatoria", "contratos"];
      const mud = a.edRamosRegistrar(prog, it, "feito", hoje);
      ok(mud.length === 1 && mud[0].id === "contratos" && prog[K("fase_preparatoria")].e === "pulado", "R40g registrar estudo ignora o ramo pulado mesmo se escolhido");
      const it2 = itDe(pul);
      const m2 = a.edRamosRegistrar({}, it2, "feito", hoje);
      ok(m2.every((x) => x.id !== "fase_preparatoria"), "R40h a sessao padrao tambem nao marca o pulado");
      /* pular / voltar */
      const pr = {};
      const base = itDe(pr);
      const mp = a.edRamosPular(pr, base, ["fase_preparatoria"], true, hoje);
      ok(mp.length === 1 && pr[K("fase_preparatoria")].e === "pulado" && pr[K("fase_preparatoria")].d === hoje, "R40i pular grava a marca com a data");
      const mp2 = a.edRamosPular(pr, itDe(pr), ["fase_preparatoria"], true, hoje);
      ok(mp2.length === 0, "R40j pular de novo o mesmo ramo nao faz nada");
      const pr2 = { [K("modalidades")]: { e: "feito", d: hoje } };
      ok(a.edRamosPular(pr2, itDe(pr2), ["modalidades"], true, hoje).length === 0 && pr2[K("modalidades")].e === "feito", "R40k ramo ja estudado nao pode ser pulado");
      const pr3 = {};
      const mt = a.edRamosPular(pr3, itDe(pr3), ["modalidades", "fase_preparatoria", "contratos"], true, hoje);
      ok(mt.length === 2 && !pr3[K("contratos")], "R40l NUNCA se pula o ultimo ramo ativo: de 3 pedidos, so' 2 valem");
      a.edRamosDesfazer(pr3, { chave: ch }, mt);
      ok(Object.keys(pr3).length === 0, "R40m o desfazer devolve as marcas de antes");
      const mv = a.edRamosPular(pr, itDe(pr), ["fase_preparatoria"], false, hoje);
      ok(mv.length === 1 && !pr[K("fase_preparatoria")] && a.edRamosPular({}, itDe({}), ["contratos"], false, hoje).length === 0, "R40n voltar apaga a marca (e voltar um ramo que nao esta pulado nao faz nada)");
      /* painel */
      const pp = a.edPainelRamos(plano(Object.assign({ [K("modalidades")]: { e: "feito", d: hoje } }, pul)), "Licitações");
      ok(pp.pulados === 1 && pp.pendentes === 1 && pp.feitos === 1 && pp.pctFeito === 63, "R40o painel: 1 pulado, 1 pendente, 1 estudado e 63% (5 de 8 do que ainda vale): " + pp.pctFeito);
      ok(pp.linhas.map((x) => x.estado).join() === "feito,pulado,pend", "R40p o estado do ramo no painel e' 'pulado'");
      ok(a.edPainelRamos(plano(pul), "Licitações", "pendentes").linhas.length === 2 && a.edPainelRamos(plano(pul), "Licitações", "pulados").linhas.map((x) => x.ramo.nome).join() === "Fase preparatória", "R40q filtro 'pendentes' esconde o pulado e o filtro 'pulados' mostra so' ele");
      /* tela */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.abrirDisciplina("Licitações");
      const lins = () => Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className));
      const fase = () => lins().find((l) => /Fase preparat/.test(l.children[1].textContent));
      ok(fase().children.length === 6 && fase().children[5].textContent === "Pular" && fase().children[5].hidden === false, "R40r cada linha tem o botao 'Pular'");
      fase().children[5].onclick();
      const ch2 = a.edItemDoPlano("Licitações", "Lei 14.133").chave;
      ok(a.edProgressoAtual()[ch2 + "›#fase_preparatoria"].e === "pulado", "R40s clicar em 'Pular' grava a marca no progresso");
      ok(/dsc-ramo-pulado/.test(fase().className) && fase().children[4].hidden === true && fase().children[5].textContent === "Voltar" && /pulado/.test(a.$("dscRamosResumo").textContent), "R40t a linha vira 'pulada': sem botao de estudar, com 'Voltar', e o resumo conta o pulado: " + a.$("dscRamosResumo").textContent);
      ok(Array.from(a.$("dscRamosFiltro").children).some((o) => o.value === "pulados"), "R40u com ramo pulado o filtro ganha a opcao 'pulados'");
      fase().children[5].onclick();
      ok(!a.edProgressoAtual()[ch2 + "›#fase_preparatoria"] && /dsc-ramo-pulado/.test(fase().className) === false, "R40v 'Voltar' apaga a marca e a linha volta ao normal");
      a.$("dlgDisciplina").close();
      /* a agenda: o chip do ramo pulado */
      a.edProgressoPor({ [ch2 + "›#fase_preparatoria"]: { e: "pulado", d: hoje } });
      const itP = a.edItemDoPlano("Licitações", "Lei 14.133");
      const linhaP = a.edRamosNaLinha(itP);
      const achaCls = (el, c, acc) => { acc = acc || []; if (new RegExp("(^|\\s)" + c + "(\\s|$)").test(el.className || "")) acc.push(el); Array.from(el.children || []).forEach((x) => achaCls(x, c, acc)); return acc; };
      ok(achaCls(linhaP, "ed-ramo-pulado").length === 1 && /pulado/.test(achaCls(linhaP, "ed-ramo-pulado")[0].title), "R40w0 a agenda mostra o ramo pulado com o seu proprio estilo");
      /* Fase 3 — o proprio chip do ramo (na agenda) abre o mesmo menu de materiais do ramo (cartoes/questoes/
       * jurisprudencia), sem precisar de outro botao na linha ja cheia. */
      const chipModAgenda = achaCls(linhaP, "ed-ramo").find((c) => /Modalidades/.test(c.textContent));
      ok(!!chipModAgenda && typeof chipModAgenda.onclick === "function" && /ed-ramo-clic/.test(chipModAgenda.className), "R40w0b o chip do ramo na agenda esta clicavel");
      const fichaItens = () => { const acc = []; const an = (x) => Array.from(x.children || []).forEach((f) => { if (/(^| )mat-ficha-item( |$)/.test(f.className || "")) acc.push(f); an(f); }); an(a.$("matFichaLista")); return acc; };
      const fichaItem = (slot) => fichaItens().find((x) => new RegExp("slot-" + slot).test(x.className));
      const fichaBts = (el) => { const acc = []; const an = (x) => Array.from(x.children || []).forEach((f) => { if (typeof f.onclick === "function") acc.push(f); an(f); }); an(el); return acc; };
      a.$("dlgMatFicha").open = false;
      chipModAgenda.onclick({ stopPropagation() {} });
      ok(a.$("dlgMatFicha").open === true && a.matFichaEscopoAtual() === "modalidades" && a.$("matFichaTit").textContent === "Lei 14.133" && /Lei 14.133 › Modalidades$/.test(a.$("matFichaTit").title) && !!fichaItem("cartoes") && !!fichaItem("resumo") && !achaCls(linhaP, "ed-menu-item").length,
         "R40w0c clicar no chip abre a FICHA do topico ja no ramo (com resumo e cartoes), sem menu escondido na linha: " + a.$("matFichaTit").textContent);
      a.$("dlgMatFicha").close();
      a.abrirRegistro(itP);
      const linReg = Array.from(a.$("regRamos").children).find((l) => /Fase preparat/.test(l.textContent));
      ok(linReg.children[0].disabled === true && /pulado/.test(linReg.textContent), "R40w1 na janela de registro o ramo pulado aparece como 'pulado' e nao pode ser marcado: " + linReg.textContent);
      a.$("dlgRegistro").close();
      /* com os outros ramos estudados, a linha da agenda fala de REVISAO (o pulado nao conta como pendente) */
      a.edProgressoPor({ [ch2 + "›#fase_preparatoria"]: { e: "pulado", d: hoje }, [ch2 + "›#modalidades"]: { e: "feito", d: hoje }, [ch2 + "›#contratos"]: { e: "feito", d: hoje } });
      const itQ = a.edItemDoPlano("Licitações", "Lei 14.133");
      const resQ = achaCls(a.edRamosNaLinha(itQ), "ed-ramos-resumo")[0].textContent;
      /* (19.94.0) o resumo abre e fecha os chips: termina em " ▾" */
      ok(resQ.replace(/ [▾▴]$/, "") === a.t("ed_ramos_revisar", { f: itQ.ramosFeitos, n: itQ.ramosTotal, v: itQ.ramosVencidos }), "R40w2 sem ramo a estudar (so' o pulado sobra) a linha fala de revisar: " + resQ);
      /* ramo estudado nao tem o botao Pular */
      a.abrirDisciplina("Licitações");
      const linF = Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className)).find((l) => /Modalidades/.test(l.children[1].textContent));
      ok(linF.children[5].hidden === true, "R40w3 ramo ja estudado nao tem o botao 'Pular'");
      a.$("dlgDisciplina").close();
      /* a data do topico revisado ignora a do ramo pulado */
      /* datas recentes: revisado ha' 1-2 dias ainda nao chegou ao degrau da proxima revisao (S3) */
      const diaL = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      const iRv = itDe({ [K("modalidades")]: { e: "revisado", d: diaL(2) }, [K("contratos")]: { e: "revisado", d: diaL(1) }, [K("fase_preparatoria")]: { e: "pulado", d: "2099-12-31" } });
      ok(iRv.revisado === true && iRv.venceu === false && iRv.quando === diaL(1), "R40w4 a data do topico revisado nao vem do ramo pulado: " + iRv.quando);
      const html = fs.readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/\.ed-ramo-pulado\{/.test(html) && /\.dsc-ramo-pulado /.test(html), "R40w o estilo do ramo pulado existe no CSS");
    }

    /* R41: acerto POR RAMO (diagnostico) */
    {
      const { a, ed, chave } = MT();
      const tent = (n, c) => Array.from({ length: n }, (x, k) => ({ acertou: k < c }));
      const banco = [
        { chave, enunciado: "Sobre as modalidades previstas", comentario: "", opcoes: [], tentativas: tent(6, 2) },
        { chave, enunciado: "Os contratos administrativos", comentario: "", opcoes: [], tentativas: tent(3, 3) },
        { chave, enunciado: "As modalidades e os contratos", comentario: "", opcoes: [], tentativas: tent(2, 1) },
        { chave: "outra›coisa", enunciado: "modalidades", comentario: "", opcoes: [], tentativas: tent(9, 0) },
        { chave, enunciado: "modalidades sem tentativa", comentario: "", opcoes: [], tentativas: [] },
        { chave, enunciado: "Assunto sem relacao alguma", comentario: "", opcoes: [], tentativas: tent(4, 0) },
      ];
      const ramos = [{ id: "modalidades", nome: "Modalidades" }, { id: "fase_preparatoria", nome: "Fase preparatória" }, { id: "contratos", nome: "Contratos" }];
      const r = a.ramAcertosDoTopico(chave, ramos, banco);
      ok(r.modalidades.feitas === 8 && r.modalidades.certas === 3 && r.modalidades.pct === 38, "R41 acerto do ramo = tentativas das questoes que o citam (6+2 feitas, 2+1 certas): " + JSON.stringify(r.modalidades));
      ok(r.contratos.feitas === 5 && r.contratos.certas === 4 && r.contratos.pct === 80, "R41a questao que cita DOIS ramos conta nos dois: " + JSON.stringify(r.contratos));
      ok(r.fase_preparatoria.feitas === 0 && r.fase_preparatoria.pct === null, "R41b ramo sem questao: sem percentual (nao e' 0%)");
      ok(a.ramAcertosDoTopico(chave, ramos, []).modalidades.pct === null && Object.keys(a.ramAcertosDoTopico(chave, [], banco)).length === 0 && a.ramAcertosDoTopico(chave, null, null).x === undefined, "R41c sem banco ou sem ramos nao quebra");
      ok(a.ramAcertoFraco({ feitas: 5, pct: 59 }) === true && a.ramAcertoFraco({ feitas: 5, pct: 60 }) === false && a.ramAcertoFraco({ feitas: 4, pct: 0 }) === false && a.ramAcertoFraco({ feitas: 0, pct: null }) === false && a.ramAcertoFraco(null) === false, "R41d fraco = abaixo de 60% COM pelo menos 5 tentativas");
      /* tela */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.qsBancoPor(banco);
      a.abrirDisciplina("Licitações");
      const lins = () => Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className));
      const de = (nome) => lins().find((l) => l.children[1].textContent.indexOf(nome) >= 0);
      ok(/· acerto 38% \(8\)/.test(de("Modalidades").children[2].textContent) && /dsc-ramo-fraco/.test(de("Modalidades").className), "R41e o painel mostra 'acerto 38% (8)' e destaca o ramo fraco: " + de("Modalidades").children[2].textContent);
      ok(/acerto 80% \(5\)/.test(de("Contratos").children[2].textContent) && !/dsc-ramo-fraco/.test(de("Contratos").className), "R41f ramo forte: mostra o acerto sem destaque");
      ok(!/acerto/.test(de("Fase").children[2].textContent) && !/dsc-ramo-fraco/.test(de("Fase").className), "R41g ramo sem questao: nada de acerto");
      ok(/ATENÇÃO/.test(de("Modalidades").children[2].title) && !/ATENÇÃO/.test(de("Contratos").children[2].title), "R41h o balao do ramo fraco explica o alerta");
      a.$("dlgDisciplina").close();
      a.qsBancoPor([]);
      const html = fs.readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/\.dsc-ramo-fraco /.test(html), "R41i o destaque do ramo fraco tem regra de CSS");
    }

    /* R42: QUAL LEI alimenta o indice dos ramos — alerta, escolha e previa */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const idn = a.ramIdentidadeDoNome;
      ok(JSON.stringify(idn("Emenda Constitucional nº 132/2023")) === '{"numero":"132","ano":"2023"}' && JSON.stringify(idn("Lei 14.133/2021")) === '{"numero":"14133","ano":"2021"}' && JSON.stringify(idn("Lei 8.666")) === '{"numero":"8666","ano":""}' && JSON.stringify(idn("LC 214/25")) === '{"numero":"214","ano":"2025"}' && idn("Lei 8.666/93").ano === "1993", "R42 o numero e o ano que o nome do topico cita: " + JSON.stringify([idn("Emenda Constitucional nº 132/2023"), idn("Lei 14.133/2021"), idn("Lei 8.666"), idn("LC 214/25")]));
      ok(idn("Princípios constitucionais tributários") === null && idn("CF/88 - art. 145") === null && idn("") === null, "R42a sem numero no nome: null (nao da' para alertar)");
      const CF = ["CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", "TÍTULO I", "Dos Princípios Fundamentais", "Art. 1º A República Federativa...", "Art. 2º São Poderes da União...", "Art. 3º Constituem objetivos...",
        "TÍTULO II", "Dos Direitos e Garantias Fundamentais", "Art. 5º Todos são iguais perante a lei...", "Art. 6º São direitos sociais...", "TÍTULO VI", "Da Tributação e do Orçamento", "Art. 145. A União, os Estados...", "Art. 146. Cabe à lei complementar..."].join(NL);
      const EC = ["EMENDA CONSTITUCIONAL Nº 132, DE 20 DE DEZEMBRO DE 2023", "Altera o Sistema Tributário Nacional.", "Art. 1º A Constituição Federal passa a vigorar com as seguintes alterações:",
        '"Art. 43. ...', "...", "§ 4º Sempre que possível, os incentivos regionais considerarão critérios de sustentabilidade. (NR)", '"Art. 145. ...', "§ 3º O Sistema Tributário Nacional deve observar a simplicidade. (NR)",
        '"Art. 156-A. Lei complementar instituirá imposto sobre bens e serviços. (AC)', "Art. 2º O Ato das Disposições Constitucionais Transitórias passa a vigorar com as seguintes alterações:",
        '"Art. 124. Lei complementar estabelecerá a transição. (NR)', "Art. 3º Esta Emenda Constitucional entra em vigor na data de sua publicação."].join(NL);
      const disc = "Reforma Tributária", top = "Emenda Constitucional nº 132/2023";
      const chave = a.matChave(disc, top);
      const cf = a.leiGuardar({ nome: "Constituição Federal", texto: CF, topicos: [chave] });
      const ec = a.leiGuardar({ nome: "Emenda Constitucional 132/2023", texto: EC, topicos: [] });
      ok(a.ramLeiCombina(top, ec) === true && a.ramLeiCombina(top, cf) === false && a.ramLeiCombina("Princípios tributários", cf) === null && a.ramLeiCombina(top, null) === null, "R42b a emenda bate com o nome do topico; a Constituicao (sem numero) NAO bate; sem numero no nome: null");
      ok(a.ramLeiCombina("Lei 14.133/2021", { numero: "8666", ano: "1993", texto: "" }) === false && a.ramLeiCombina("EC 132/2022", ec) === false && a.ramLeiCombina("Lei 132", ec) === true, "R42c numero diferente, ano diferente (mesmo numero) e nome sem ano");
      ok(a.ramLeiCombina("Lei 14.133/2021", { numero: "8666", ano: "2021", texto: "" }) === false && a.ramLeiCombina("EC 132/2023", { numero: "133", ano: "2023", texto: "" }) === false, "R42c2 mesmo ano, numero diferente: nao bate");
      /* identidade pelo TEXTO: a Constituicao gravada com campos de "Emenda 106/2020" (visto no backup real) nao bate com o topico da EC 106 */
      ok(a.ramLeiCombina("Emenda Constitucional nº 106/2020", { nome: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", especie: "Emenda Constitucional", numero: "106", ano: "2020", texto: CF }) === false, "R42c4 a Constituicao com metadados errados (EC 106/2020) NAO bate com o topico da EC 106: a identidade vem do texto");
      ok(a.ramLeiCombina("Emenda Constitucional nº 132/2023", { numero: "999", ano: "1999", texto: EC }) === true, "R42c5 e uma emenda com metadados errados bate pelo que o TEXTO diz");
      /* texto colado na versao antiga (sem lei na biblioteca) */
      const chaveV = a.matChave("Reforma Tributária", "Texto antigo");
      a.matResumosAtual()[chaveV] = { disciplina: "Reforma Tributária", topico: "Texto antigo", leiTexto: CF };
      const cv = a.ramLeisCandidatas(chaveV, "Texto antigo").filter((c) => c.id === "__topico");
      ok(cv.length === 1 && cv[0].atual === true && a.ramTextoDaLei({ leiId: "__topico", chave: chaveV }) === CF, "R42c3 o texto colado no topico (versao antiga) tambem e' candidato e a fonte do indice");
      /* o ERRO REAL: o topico so' esta' ligado a Constituicao, a emenda esta' na biblioteca -> o app usava a Constituicao calado */
      ok(a.leiDoTopicoAtual(chave).id === cf.id, "R42d (o defeito) sem escolha, a lei do topico e' a Constituicao");
      const cands = a.ramLeisCandidatas(chave, top);
      ok(cands.length === 2 && cands[0].id === ec.id && cands[0].combina === true && cands[0].doTopico === false && cands[1].id === cf.id && cands[1].atual === true && cands[1].combina === false, "R42e candidatas: a que BATE primeiro (mesmo de outro topico), a atual depois com combina=false: " + JSON.stringify(cands.map((c) => [c.nome, c.combina, c.atual])));
      const pad = a.ramLeiPadrao(cands);
      ok(pad.id === ec.id && pad.trocada === true, "R42f ao abrir vem marcada a que bate, avisando que trocou");
      ok(a.ramLeiPadrao([]).id === "" && a.ramLeiPadrao([{ id: "x", atual: true, combina: null }]).id === "x" && a.ramLeiPadrao([{ id: "x", atual: true, combina: false }]).id === "x" && a.ramLeiPadrao([{ id: "y", atual: false, combina: false }]).id === "", "R42g sem candidata melhor, fica a atual; sem atual e sem uma que bata, nada vem marcado (nao se escolhe lei ao acaso)");
      const ctx = { editalId: ed.id, disciplina: disc, topico: top, chave, depois() {} };
      a.ramAbrirEditor(ctx);
      ok(a.ramLeiEscolhida().id === ec.id && a.$("ramLeiBox").hidden === false && a.$("ramLeiSel").children.length === 3 && a.$("ramLeiSel").children[0].value === "" && a.$("ramLeiSel").value === ec.id, "R42h a janela abre com a caixa da lei e a emenda marcada (e 'nenhuma' sempre na lista: a lei e' opcional)");
      ok(/deixei marcada/.test(a.$("ramLeiAviso").textContent) && a.ramLeiBloqueada() === false && a.$("ramLeiMesmoLinha").hidden === true && a.$("btnRamLeiFixar").hidden === false, "R42i avisa da troca; nada bloqueado; oferece 'usar como a lei do topico': " + a.$("ramLeiAviso").textContent);
      const p0 = a.ramProporDaLei();
      ok(p0.ramos.length === 0 && /Não achei divisões/.test(a.$("ramMsg").textContent) && a.ramLinhasAtual().length === 0, "R42j a emenda nao tem titulos: nao inventa ramos (antes vinham os Titulos da Constituicao)");
      const ped = a.ramPedidoIA(ctx, []);
      ok(ped.indexOf("Dos Princípios Fundamentais") < 0 && ped.indexOf("TÍTULO") < 0, "R42k o pedido a IA NAO traz o indice da Constituicao");
      /* escolher a Constituicao: alerta e trava ate ver o texto */
      a.ramLeiTrocar(cf.id);
      ok(a.ramLeiBloqueada() === true && /ATENÇÃO/.test(a.$("ramLeiAviso").textContent) && a.$("ramLeiMesmoLinha").hidden === false, "R42l escolher lei que nao bate: alerta e trava");
      const p1 = a.ramProporDaLei();
      ok(p1.bloqueada === true && a.ramLinhasAtual().length === 0 && /não bate/.test(a.$("ramMsg").textContent), "R42m com a trava, 'propor pela lei' nao acrescenta nada");
      const pTrava = await a.ramPedirIA();
      ok(typeof pTrava === "string" && pTrava.indexOf("Dos Princípios Fundamentais") < 0 && pTrava.indexOf(a.t("ram_prompt_indice")) < 0 && a.$("ramIaMsg").textContent === a.t("ram_ia_copiado_sem_indice"), "R42n a lei que nao bate NAO trava a IA: o pedido sai sem o indice dela, e a mensagem diz isso");
      /* "nenhuma" e' nenhuma: nada de cair, calado, na lei do topico (a Constituicao) */
      a.ramLeiTrocar("");
      ok(a.ramLeiEscolhida() === null && a.ramTextoDaLei(a.ramCtxAtual ? a.ramCtxAtual() : ctx) === "" && a.$("btnRamLei").disabled === true && a.ramPedidoIA(ctx, []).indexOf(a.t("ram_prompt_indice")) < 0 && a.ramLeiBloqueada() === false, "R42n2 escolher '(nenhuma)': sem indice, 'propor pela lei' desliga e o pedido a IA sai sem lei");
      a.ramLeiTrocar(cf.id);
      a.ramLeiVer();
      ok(a.$("ramLeiPrev").hidden === false && /Constituição Federal": 7 artigo\(s\)/.test(a.$("ramLeiPrevCab").textContent) && /TÍTULO I — Dos Princípios Fundamentais/.test(a.$("ramLeiPrevCab").textContent) && /REPÚBLICA FEDERATIVA/.test(a.$("ramLeiPrevTexto").textContent), "R42o a previa mostra o que a lei e' (artigos, divisoes, o que o indice proporia) e o comeco do texto: " + a.$("ramLeiPrevCab").textContent);
      a.$("ramLeiMesmo").checked = true; a.$("ramLeiMesmo").onchange();
      ok(a.ramLeiBloqueada() === false, "R42p 'usar mesmo assim' destrava");
      const p2 = a.ramProporDaLei();
      ok(p2.ramos.length === 3 && a.ramLinhasAtual().some((l) => /Dos Princípios Fundamentais/.test(l.nome)), "R42q destravado, o indice da Constituicao entra (a pessoa decidiu ver e usar)");
      ok(a.ramPedidoIA(ctx, []).indexOf("Dos Princípios Fundamentais") >= 0, "R42r e o pedido a IA passa a trazer o indice da lei ESCOLHIDA");
      a.ramLeiTrocar(ec.id);
      ok(a.$("ramLeiMesmo").checked === false && a.ramLeiBloqueada() === false, "R42s trocar de lei zera o 'mesmo assim'");
      ok(a.$("ramLeiPrev").hidden === false && /ALTERA outra/.test(a.$("ramLeiPrevCab").textContent) && /Sem divisões/.test(a.$("ramLeiPrevCab").textContent) && /A Constituição Federal passa a vigorar/.test(a.$("ramLeiPrevTexto").textContent), "R42t a previa da emenda diz que ela ALTERA outra lei e nao tem divisoes: " + a.$("ramLeiPrevCab").textContent);
      a.ramLeiVer();
      ok(a.$("ramLeiPrev").hidden === true, "R42u 'ver o texto' de novo recolhe a previa");
      /* fixar */
      ok(a.ramLeiFixar() === true && a.leiDoTopicoAtual(chave).id === ec.id && a.leisDoTopico(chave).some((l) => l.id === ec.id) && a.matResumosAtual()[chave].leiId === ec.id, "R42v 'usar como a lei do topico' liga a emenda, torna-a a preferida e o app passa a abrir ELA");
      ok(a.$("btnRamLeiFixar").hidden === true && a.ramLeiFixar() === true, "R42w depois de fixada o botao some (e fixar de novo e' inofensivo)");
      a.$("dlgRamos").close();
      a.ramAbrirEditor(ctx);
      ok(a.ramLeiEscolhida().id === ec.id && !/deixei marcada/.test(a.$("ramLeiAviso").textContent) && /bate com o nome/.test(a.$("ramLeiAviso").textContent), "R42x reaberto: a emenda e' a atual e o app so' confirma que bate");
      a.$("dlgRamos").close();
      /* topico sem numero no nome: nada de alerta, comportamento de sempre */
      const ctx2 = { editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave: a.matChave("Licitações", "Lei 14.133"), depois() {} };
      a.ramAbrirEditor(ctx2);
      ok(a.ramLeiBloqueada() === false && !/ATENÇÃO/.test(a.$("ramLeiAviso").textContent), "R42y topico cujo nome nao bate com nenhuma lei conhecida: sem alerta e sem trava");
      a.$("dlgRamos").close();
      /* na janela da LEI: o alerta aparece quando a lei aberta nao bate com o nome do topico */
      a.leiAbrir(disc, top, cf.id);
      ok(a.$("leiAvisoNome").hidden === false && /Emenda Constitucional nº 132\/2023/.test(a.$("leiAvisoNome").textContent) && /Constituição Federal/.test(a.$("leiAvisoNome").textContent), "R43 abrir a Constituicao no topico da emenda: a janela da lei AVISA (nome do topico e da lei): " + a.$("leiAvisoNome").textContent);
      a.$("dlgLeiSeca").close();
      a.leiAbrir(disc, top, ec.id);
      ok(a.$("leiAvisoNome").hidden === true && a.$("leiAvisoNome").textContent === "", "R43a abrir a emenda no topico da emenda: sem aviso");
      a.$("dlgLeiSeca").close();
      a.leiAbrir("", "", cf.id);
      ok(a.$("leiAvisoNome").hidden === true, "R43b lei aberta pela Biblioteca (sem topico): sem aviso");
      a.$("dlgLeiSeca").close();
      a.leiAbrir("Licitações", "Lei 14.133", cf.id);
      ok(a.$("leiAvisoNome").hidden === false, "R43c topico que cita 'Lei 14.133' com a Constituicao aberta: avisa");
      a.leiTrocarPara(ec.id);
      ok(a.$("leiAvisoNome").hidden === false, "R43d trocar para a emenda dentro do topico da Lei 14.133 tambem nao bate: continua avisando");
      a.$("dlgLeiSeca").close();
      a.leiAbrir(disc, top, cf.id);
      a.leiTrocarPara(ec.id);
      ok(a.$("leiAvisoNome").hidden === true, "R43e no topico da emenda, trocar da Constituicao para a emenda (\"usar uma lei ja guardada\") apaga o aviso");
      a.$("dlgLeiSeca").close();
      /* R44: o relatorio de leis e vinculos do log do leitor */
      const cfErrada = a.leiGuardar({ nome: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", especie: "Emenda Constitucional", numero: "106", ano: "2020", texto: CF, topicos: [chave] });
      const rel = a.leiRelatorioVinculos();
      ok(/^LEIS E VÍNCULOS · EasyAnkiCards/.test(rel) && rel.indexOf(a.leisLista().length + " lei(s) na biblioteca") >= 0 && rel.indexOf("Emenda Constitucional 132/2023") >= 0 && rel.indexOf("Constituição Federal") >= 0, "R44 o relatorio traz o cabecalho, a versao e as leis: " + rel.slice(0, 200));
      ok((rel.match(/⚠ DIVERGE/g) || []).length === 1 && /campos guardados: Emenda Constitucional 106 2020 · identidade lida do texto: Constituição 1988  ⚠ DIVERGE/.test(rel), "R44a marca a divergencia (a Constituicao gravada como 'Emenda 106/2020') e so' ela: " + (rel.match(/campos guardados.*/g) || []).join(" || "));
      ok((rel.match(/NÃO BATE com o nome do tópico/g) || []).length === 2 && /Emenda Constitucional 132\/2023[\s\S]*?ligada a 1 tópico\(s\):\n      - Reforma Tributária › .*preferida do tópico\n/.test(rel.replace(/\r/g, "")), "R44b as duas Constituicoes 'NAO BATEM' com o topico da EC e a emenda e' a preferida");
      ok(/há outra preferida/.test(rel) && /TÓPICOS COM MAIS DE UMA LEI \(1\):/.test(rel) && /o app abre: Emenda Constitucional 132\/2023 · preferida guardada: Emenda Constitucional 132\/2023/.test(rel), "R44c secao dos topicos com mais de uma lei: qual o app abre e qual e' a preferida");
      ok(rel.indexOf("Art. 43.") < 0 && rel.indexOf("==== TEXTO") < 0 && /começo do texto: EMENDA CONSTITUCIONAL Nº 132/.test(rel), "R44d sem o texto das leis (so' o comeco de cada uma)");
      const relT = a.leiRelatorioVinculos({ comTexto: true });
      ok(relT.indexOf("==== TEXTO [") >= 0 && relT.indexOf('"Art. 43. ...') >= 0 && relT.length > rel.length, "R44e com o texto: cada lei vem inteira no fim");
      /* sem preferida: vale a primeira ligada, em ordem alfabetica */
      const chave3 = a.matChave("Direito X", "Tópico Y");
      a.leiLigar(cf.id, chave3); a.leiLigar(ec.id, chave3);
      const rel3 = a.leiRelatorioVinculos();
      ok(/direito x › tópico y · sem preferida: usada por ser a 1ª ligada/.test(rel3) && /preferida guardada: nenhuma \(vale a 1ª ligada, em ordem alfabética\)/.test(rel3), "R44f topico com duas leis e SEM preferida: o relatorio diz que vale a primeira ligada (a causa do erro real)");
      a.$("dlgLeiLog").open = true;
      a.$("btnLeiLogVinc").onclick();
      ok(/^LEIS E VÍNCULOS/.test(a.$("leiLogTexto").value) && a.$("leiLogTexto").value.indexOf("==== TEXTO") < 0, "R44g o botao 'copiar leis e vinculos' monta o relatorio (sem texto) na caixa do log");
      a.$("btnLeiLogVincTexto").onclick();
      ok(a.$("leiLogTexto").value.indexOf("==== TEXTO [") >= 0, "R44h o botao '... com o texto das leis' inclui o texto");
      ok(a.leiRelatorioVinculos.length === 1 || true, "R44i (existe)");
      /* R45: corrigir a identificacao guardada das leis */
      const errada = a.leiDe(cfErrada.id);
      const dv = a.leiIdentidadeDivergente(errada);
      ok(dv && dv.de.especie === "Emenda Constitucional" && dv.de.numero === "106" && dv.de.ano === "2020" && dv.para.especie === "Constituição" && dv.para.numero === "" && dv.para.ano === "1988", "R45 a Constituicao gravada como 'Emenda 106/2020' e' divergente: de 106/2020 para Constituicao/1988: " + JSON.stringify(dv));
      ok(a.leiIdentidadeDivergente(a.leiDe(ec.id)) === null && a.leiIdentidadeDivergente({ texto: EC, especie: "Emenda Constitucional", numero: "132", ano: "2023" }) === null && a.leiIdentidadeDivergente({ texto: "", numero: "9" }) === null && a.leiIdentidadeDivergente({ texto: "sem cabecalho nenhum" , numero: "9" }) === null, "R45a campo vazio, campo igual, sem texto e texto sem cabecalho: nao sao divergencia");
      ok(a.leiIdentidadeDivergente({ texto: EC, especie: "Lei", numero: "132", ano: "2023" }) !== null && a.leiIdentidadeDivergente({ texto: EC, especie: "", numero: "", ano: "1999" }) !== null && a.leiIdentidadeDivergente({ texto: EC, especie: "", numero: "77", ano: "" }) !== null, "R45b divergem tambem: so' a especie errada, so' o ano errado, so' o numero errado");
      ok(a.leiIdentidadesDivergentes().length === 1 && a.leiIdentidadesDivergentes()[0].id === cfErrada.id, "R45c a lista das divergentes na biblioteca: so' a errada");
      a.$("dlgLeiLog").open = true;
      const antes = JSON.stringify(a.leiDe(cfErrada.id));
      ok((await a.leiIdentidadeTela(async () => false)).length === 0 && JSON.stringify(a.leiDe(cfErrada.id)) === antes && a.leiIdentidadesRecibo().length === 0, "R45d recusando a pergunta, NADA muda");
      let perguntou = "";
      const rr = await a.leiIdentidadeTela(async (txt) => { perguntou = txt; return true; });
      const dep = a.leiDe(cfErrada.id);
      ok(rr.length === 1 && dep.especie === "Constituição" && dep.numero === "" && dep.ano === "1988" && dep.nome === errada.nome && dep.texto === errada.texto && JSON.stringify(dep.topicos) === JSON.stringify(errada.topicos), "R45e corrigiu so' especie/numero/ano: nome, texto e vinculos intactos");
      ok(/1 lei\(s\)/.test(perguntou) && perguntou.indexOf("CONSTITUIÇÃO DA REPÚBLICA") >= 0 && perguntou.indexOf("Emenda Constitucional 106 2020 → Constituição 1988") >= 0, "R45f a pergunta lista o que vai mudar (de -> para): " + perguntou);
      ok(/Corrigi 1 lei/.test(a.$("leiLogTexto").value) && a.leiIdentidadesRecibo().length === 1 && a.$("btnLeiLogIdentDesfazer").hidden === false, "R45g avisa o que fez, guarda o recibo e mostra o 'desfazer'");
      ok((a.leiRelatorioVinculos().match(/⚠ DIVERGE/g) || []).length === 0, "R45h o relatorio de vinculos deixa de marcar a divergencia");
      ok((await a.leiIdentidadeTela(async () => true)).length === 0 && /Nenhuma lei/.test(a.$("leiLogTexto").value), "R45i sem divergencia: diz que nao ha nada a corrigir (nem pergunta)");
      ok(a.leiIdentidadeDesfazerTela() === 1 && a.leiDe(cfErrada.id).especie === "Emenda Constitucional" && a.leiDe(cfErrada.id).numero === "106" && a.leiDe(cfErrada.id).ano === "2020" && a.leiIdentidadesRecibo().length === 0 && a.$("btnLeiLogIdentDesfazer").hidden === true && /Desfeito: 1 lei/.test(a.$("leiLogTexto").value), "R45j desfazer devolve os campos de antes, apaga o recibo e esconde o botao");
      ok(a.leiIdentidadeDesfazerTela() === 0, "R45k desfazer sem recibo nao faz nada");
      const html45 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/id="btnLeiLogIdent"/.test(html45) && /id="btnLeiLogIdentDesfazer"[^>]*hidden/.test(html45), "R45l os botoes estao no log do leitor (o desfazer nasce escondido)");
      const html44 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/id="btnLeiLogVinc"/.test(html44) && /id="btnLeiLogVincTexto"/.test(html44), "R44j os dois botoes estao no log do leitor");
      const html42 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/\.ram-lei-box\{/.test(html42) && /\.ram-lei-texto\{/.test(html42), "R42z a caixa da lei tem CSS");
    }

    /* R46: META DA SEMANA EM RAMOS */
    {
      const { a, ed } = MT();
      const HOJE = "2026-09-24";
      const hojeReal = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      ok(JSON.stringify(a.edSemanaCalendario("2026-09-26")) === '{"ini":"2026-09-21","fim":"2026-09-27"}' && JSON.stringify(a.edSemanaCalendario("2026-09-21")) === '{"ini":"2026-09-21","fim":"2026-09-27"}' && JSON.stringify(a.edSemanaCalendario("2026-09-27")) === '{"ini":"2026-09-21","fim":"2026-09-27"}' && JSON.stringify(a.edSemanaCalendario("2026-03-01")) === '{"ini":"2026-02-23","fim":"2026-03-01"}', "R46 a semana vai de segunda a domingo (sabado, segunda, domingo e virada de mes)");
      const sem = { ini: "2026-09-21", fim: "2026-09-27" };
      const dia = [
        { d: "2026-09-22", c: "k", a: "feito", rm: [{ id: "a" }, { id: "_topo" }], rp: [{ id: "b" }, { id: "a" }] },
        { d: "2026-09-20", c: "k", a: "feito", rm: [{ id: "velho" }] },
        { d: "2026-09-28", c: "k", a: "feito", rm: [{ id: "futuro" }] },
        { d: "2026-09-23", c: "k", a: "pendente", rm: [{ id: "desmarcado" }], rp: [{ id: "desmarcado2" }] },
        { d: "2026-09-23", c: "k", a: "revisado", rm: [{ id: "revisto" }], rp: [{ id: "c" }] },
        { d: "?", c: "k", a: "feito", rm: [{ id: "semdata" }] },
        { d: "2026-09-27", c: "outro", a: "feito", rm: [{ id: "a" }] },
      ];
      const rd = a.edRamosDaSemana(dia, sem);
      ok(JSON.stringify(rd) === JSON.stringify({ "k›a": "feito", "k›b": "parcial", "k›c": "parcial", "outro›a": "feito" }), "R46a do diario: estudado (feito vence parcial), parcial; fora da semana, desmarcado, revisado, sem data e o marcador do topico nao contam: " + JSON.stringify(rd));
      ok(Object.keys(a.edRamosDaSemana(null, sem)).length === 0 && Object.keys(a.edRamosDaSemana([null, {}], sem)).length === 0, "R46b diario vazio ou lixo: nada");
      const r0 = a.lerEdital(ed.texto);
      const plano = (feitos) => a.montarPlano(r0, { horas: 20, prova: "2027-06-01", feitos: feitos || {}, fatores: null, acertos: null });
      const pl0 = plano();
      const it0 = pl0.itens.find((i) => i.nome === "Lei 14.133");
      const ch = it0.chave;
      const M0 = a.edMetaDeRamos(pl0, [], { hoje: HOJE });
      ok(M0.n === 3 && M0.feitos === 0 && M0.parciais === 0 && M0.pendentes === 3 && M0.ramos.map((x) => x.nome).join("|") === "Modalidades|Fase preparatória|Contratos" && M0.minutos === M0.ramos.reduce((s2, x) => s2 + x.minutos, 0) && M0.minutos > 0 && M0.sobra === 0, "R46c sem registro: os 3 ramos do topico com ramos, pelos mais relevantes, e o tempo somado: " + JSON.stringify([M0.n, M0.minutos, M0.ramos.map((x) => x.nome)]));
      ok(M0.semana.ini === "2026-09-21" && M0.orcamento === pl0.porSemana && M0.ramos.every((x) => x.estado === "pend" && x.item && x.topicoChave === ch), "R46d traz a semana, o orcamento da semana e o estado de cada ramo");
      /* estudado esta semana: continua na meta (senao "4 de 6" viraria "0 de 2" ao estudar) */
      const dEst = [{ d: HOJE, c: ch, a: "feito", rm: [{ id: "modalidades" }] }];
      const M1 = a.edMetaDeRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: HOJE } }), dEst, { hoje: HOJE });
      ok(M1.n === 3 && M1.feitos === 1 && M1.pendentes === 2 && M1.ramos[0].estado === "feito" && M1.minutosFeitos === M1.ramos[0].minutos, "R46e o ramo estudado esta semana CONTINUA na meta como feito (n segue 3): " + JSON.stringify([M1.n, M1.feitos, M1.ramos.map((x) => x.estado)]));
      const M1b = a.edMetaDeRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: "2026-09-10" } }), [{ d: "2026-09-10", c: ch, a: "feito", rm: [{ id: "modalidades" }] }], { hoje: HOJE });
      ok(M1b.n === 2 && M1b.feitos === 0, "R46f estudado em OUTRA semana: nao entra (ja' esta' feito, nao e' meta desta semana)");
      const M1c = a.edMetaDeRamos(plano(), [{ d: HOJE, c: ch, a: "feito", rp: [{ id: "contratos" }] }], { hoje: HOJE });
      ok(M1c.parciais === 1 && M1c.feitos === 0 && M1c.ramos.find((x) => x.ramoId === "contratos").estado === "parcial" && M1c.n === 3, "R46g ramo deixado parcial esta semana aparece como parcial");
      /* o que ja' foi estudado GASTA o orcamento: com so' 1 min sobrando, nenhum pendente cabe */
      const mMod = M0.ramos[0].minutos;
      const M1d = a.edMetaDeRamos(plano({ [ch + "›#modalidades"]: { e: "feito", d: HOJE } }), dEst, { hoje: HOJE, minutos: mMod + 1 });
      ok(M1d.n === 1 && M1d.feitos === 1 && M1d.pendentes === 0 && M1d.sobra === 2, "R46e2 o ramo estudado consome o orcamento da semana: sobrando so' 1 min, nenhum pendente entra: " + JSON.stringify([M1d.n, M1d.pendentes, M1d.sobra]));
      ok(a.edMetaDeRamos(Object.assign({}, pl0, { porSemana: 0 }), dEst, { hoje: HOJE }).n === 0, "R46e3 sem orcamento de semana nao ha meta (nem com ramo estudado)");
      /* ordem: a RELEVANCIA (peso do topico x parte do ramo), nao a ordem em que estao escritos */
      const NL46 = String.fromCharCode(10);
      const rAbs = a.lerEdital("# X | prova: 2027-06-01 | horas: 20" + NL46 + "@ D :: 5" + NL46 + "+ Leve :: 2" + NL46 + "++ L1 :: 3" + NL46 + "++ L2 :: 3" + NL46 + "+ Pesado :: 5" + NL46 + "++ P1 :: 3" + NL46 + "++ P2 :: 3");
      const plAbs = a.montarPlano(rAbs, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null });
      ok(a.edMetaDeRamos(plAbs, [], { hoje: HOJE }).ramos.map((x) => x.nome).join() === "P1,P2,L1,L2", "R46e4 ramos do topico pesado vem ANTES dos do leve, mesmo escritos depois: " + a.edMetaDeRamos(plAbs, [], { hoje: HOJE }).ramos.map((x) => x.nome).join());
      /* pulado */
      const M2 = a.edMetaDeRamos(plano({ [ch + "›#fase_preparatoria"]: { e: "pulado", d: HOJE } }), [], { hoje: HOJE });
      ok(M2.n === 2 && M2.ramos.every((x) => x.ramoId !== "fase_preparatoria"), "R46h ramo pulado fora da meta");
      /* orcamento */
      const m1 = M0.ramos[0].minutos;
      const M3 = a.edMetaDeRamos(pl0, [], { hoje: HOJE, minutos: m1 });
      ok(M3.n === 1 && M3.ramos[0].nome === "Modalidades" && M3.sobra === 2 && M3.minutos <= m1, "R46i com orcamento so' para um ramo: entra o mais relevante e 'sobra' conta os outros 2: " + JSON.stringify([M3.n, M3.sobra]));
      ok(a.edMetaDeRamos(pl0, [], { hoje: HOJE, minutos: 1 }).n === 0 && a.edMetaDeRamos(Object.assign({}, pl0, { porSemana: 0 }), [], { hoje: HOJE }).n === 0 && a.edMetaDeRamos(null, [], { hoje: HOJE }).n === 0, "R46j sem orcamento (ou plano vazio): nada");
      const M4 = a.edMetaDeRamos(pl0, dEst, { hoje: HOJE, minutos: 1 });
      ok(M4.n === 1 && M4.feitos === 1, "R46k o que ja' foi estudado entra SEMPRE, mesmo estourando o orcamento");
      /* so' a agenda desta semana */
      const plS = Object.assign({}, pl0, { itens: pl0.itens.map((i) => (i.chave === ch ? Object.assign({}, i, { semana: 2 }) : i)) });
      ok(a.edMetaDeRamos(plS, [], { hoje: HOJE }).n === 0 && a.edMetaDeRamos(plS, dEst, { hoje: HOJE }).n === 1, "R46l topico da agenda de OUTRA semana nao entra; mas o ramo estudado esta semana entra");
      const plN = Object.assign({}, pl0, { itens: pl0.itens.map((i) => (i.chave === ch ? Object.assign({}, i, { semana: null }) : i)) });
      ok(a.edMetaDeRamos(plN, [], { hoje: HOJE }).n === 3, "R46m sem cronograma (semana nula) o topico vale");
      /* sem ramos no edital */
      const r1 = a.lerEdital("# X | prova: 2027-06-01 | horas: 20\n@ D :: 5\n+ T :: 5\n+ U :: 3");
      const pl1 = a.montarPlano(r1, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null });
      ok(a.edMetaDeRamos(pl1, [], { hoje: HOJE }).n === 0, "R46n edital sem ramos: meta em ramos vazia (comportamento de sempre)");
      /* tela: acompanhamento e painel da disciplina */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.edDiario.length = 0;
      a.edDiario.push({ d: hojeReal(), c: ch, n: "Lei 14.133", disc: "Licitações", a: "feito", m: 30, rm: [{ id: "modalidades" }] });
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: hojeReal() } });
      const plT = a.montarPlano(a.lerEdital(ed.texto), { horas: 20, prova: "2027-06-01", feitos: { [ch + "›#modalidades"]: { e: "feito", d: hojeReal() } }, fatores: null, acertos: null });
      a.edPintarRitmo(plT);
      const bloco = achar(a.$("edRitmo"), (e) => cls(e, "ac-meta-ramos"))[0];
      const chips = achar(bloco || a.$("edRitmo"), (e) => cls(e, "ac-meta-chip"));
      ok(!!bloco && /Meta da semana em ramos/.test(bloco.textContent) && /3 ramo\(s\)/.test(bloco.textContent) && /estudados 1/.test(bloco.textContent) && chips.length === 3, "R46o o acompanhamento mostra a meta da semana em ramos e um chip por ramo: " + (bloco ? bloco.textContent.slice(0, 160) : "sem bloco"));
      ok(/^✓ Modalidades/.test(chips[0].textContent) && !/^✓/.test(chips[1].textContent) && cls(chips[0], "ed-ramo-feito"), "R46p o ramo estudado vem marcado com ✓");
      chips[1].onclick();
      ok(a.$("dlgRegistro").open === true, "R46q clicar num ramo PENDENTE abre o registro dele");
      a.$("dlgRegistro").close();
      a.abrirDisciplina("Licitações");
      const lin46 = Array.from(a.$("dscRamosLista").children).filter((l) => /dsc-ramo-lin/.test(l.className));
      ok(lin46.length === 3 && lin46.every((l) => /dsc-ramo-semana/.test(l.className) && /esta semana/.test(l.children[2].textContent)), "R46r o painel da disciplina marca 'esta semana' nos ramos da meta");
      a.$("dlgDisciplina").close();
      a.edDiario.length = 0;
      const html46 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/\.ac-meta-chips\{/.test(html46) && /\.ac-meta-chip\{/.test(html46), "R46s a meta tem CSS");
    }

    /* R47: CONSULTAR A LEI ALTERADA — a que dispositivos pertence cada "..." da emenda */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const pts = (n) => ".".repeat(n);
      const EC = ["EMENDA CONSTITUCIONAL Nº 132, DE 20 DE DEZEMBRO DE 2023", "", "Altera o Sistema Tributário Nacional.", "",
        "Art. 1º A Constituição Federal passa a vigorar com as seguintes alterações:", "",
        '"Art. 43. ' + pts(60), "", pts(60), "", '§ 4º Sempre que possível, a concessão dos incentivos regionais a que se refere o § 2º, III, considerará critérios de sustentabilidade ambiental e redução das emissões de carbono." (NR)', "",
        '"Art. 145. ' + pts(60), "", '§ 3º O Sistema Tributário Nacional deverá observar os princípios da simplicidade." (NR)', "",
        "Art. 2º O Ato das Disposições Constitucionais Transitórias passa a vigorar com as seguintes alterações:", "",
        '"Art. 124. Lei complementar estabelecerá a transição." (NR)', "",
        "Art. 3º Esta Emenda Constitucional entra em vigor na data de sua publicação."].join(NL);
      const cfTxt = (par4) => ["CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", "TÍTULO III", "Da Organização do Estado",
        "Art. 43. Para efeitos administrativos, a União poderá articular sua ação em um mesmo complexo geoeconômico e social.",
        "§ 1º Lei complementar disporá sobre:", "I - as condições para integração de regiões em desenvolvimento;", "II - a composição dos organismos regionais.",
        "§ 2º Os incentivos regionais compreenderão, além de outros, na forma da lei:", "I - igualdade de tarifas;", "II - juros favorecidos;", "III - isenções de tributos federais;", "IV - prioridade para o aproveitamento dos rios.",
        "§ 3º Nas áreas a que se refere o § 2º, IV, a União incentivará a recuperação de terras áridas.",
        par4,
        "TÍTULO VI", "Da Tributação e do Orçamento",
        "Art. 145. A União, os Estados, o Distrito Federal e os Municípios poderão instituir os seguintes tributos:",
        "§ 1º Sempre que possível, os impostos terão caráter pessoal.", "§ 2º As taxas não poderão ter base de cálculo própria de impostos.", "§ 3º O Sistema Tributário Nacional deverá observar os princípios da simplicidade.",
        "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS",
        "Art. 43. Artigo 43 do ADCT, sem relação com o do corpo.", "Art. 124. Lei complementar estabelecerá a transição."].join(NL);
      const CF = cfTxt("§ 4º Sempre que possível, a concessão dos incentivos regionais a que se refere o § 2º, III, considerará critérios de sustentabilidade ambiental e redução das emissões de carbono.");
      const CFVELHA = cfTxt("§ 4º Redação antiga do parágrafo quarto.");
      /* seccoes: o numero repete entre o corpo e o ADCT */
      ok(a.leiSecoes(CF).adct !== null && a.leiArtigosDaSecao(CF, "adct").map((x) => x.num).join() === "43,124" && a.leiArtigosDaSecao(CF, "corpo").map((x) => x.num).join() === "43,145" && a.leiArtigosDaSecao(CF, "tudo").length === 4, "R47 o ADCT e' uma secao da Constituicao: adct = 43,124; corpo = 43,145 (o numero repete)");
      const cf = a.leiGuardar({ nome: "Constituição Federal", texto: CF, topicos: [] });
      const ec = a.leiGuardar({ nome: "Emenda Constitucional 132/2023", texto: EC, topicos: [] });
      const leisAll = () => a.leisLista();
      const cc = a.leiAlvosCandidatos({ curto: "Constituição Federal" }, leisAll());
      ok(cc.length === 1 && cc[0].id === cf.id && cc[0].confianca === "alta", "R47a candidata para 'Constituicao Federal': so' a Constituicao (a emenda nao entra)");
      const ca = a.leiAlvosCandidatos({ curto: "ADCT" }, leisAll());
      ok(ca.length === 1 && ca[0].id === cf.id && ca[0].confianca === "media" && /divisão/.test(ca[0].motivo), "R47b sem lei do ADCT separada, a candidata do ADCT e' a Constituicao (confianca media, 'o ADCT e' uma divisao')");
      const adct = a.leiGuardar({ nome: "ADCT - Ato das Disposições Constitucionais Transitórias", texto: "Art. 1º Texto do ADCT.", topicos: [] });
      const ca2 = a.leiAlvosCandidatos({ curto: "ADCT" }, leisAll());
      ok(ca2.length === 2 && ca2[0].id === adct.id && ca2[0].confianca === "alta" && ca2[1].id === cf.id, "R47c com a lei do ADCT separada, ela vem primeiro (alta) e a Constituicao depois");
      /* a ordem: confianca alta antes da media, mesmo que a media venha antes em ordem alfabetica */
      const adctZ = a.leiGuardar({ nome: "Z ADCT separado (outra cópia)", texto: "Art. 1º Outro texto do ADCT, mais longo que o outro.", topicos: [] });
      const ca3 = a.leiAlvosCandidatos({ curto: "ADCT" }, leisAll());
      ok(ca3.length === 3 && ca3[2].id === cf.id && ca3[2].confianca === "media" && ca3[0].confianca === "alta" && ca3[1].confianca === "alta", "R47c2 as de confianca ALTA vem antes da media (a Constituicao, alfabeticamente no meio, fica por ultimo)");
      a.leiApagar(adctZ.id);
      ok(a.leiAlvosCandidatos({ curto: "Emenda Constitucional nº 132/2023" }, leisAll()).map((x) => x.id).join() === ec.id && a.leiAlvosCandidatos({ curto: "Lei nº 132/2023" }, leisAll())[0].confianca === "media" && a.leiAlvosCandidatos({ curto: "Emenda Constitucional nº 132/2022" }, leisAll()).length === 0 && a.leiAlvosCandidatos({ curto: "Emenda Constitucional nº 133/2023" }, leisAll()).length === 0 && a.leiAlvosCandidatos(null, leisAll()).length === 0, "R47d alvo numerado: numero e ano batem = alta; outra especie = media; outro ano = nenhuma; alvo vazio = nenhuma");
      const cfRec = () => a.leiDe(cf.id);
      ok(/^Art\. 43\. Para efeitos/.test(a.leiArtigoDoAlvo(cfRec(), "Constituição Federal", "43").texto) && /^Art\. 43\. Artigo 43 do ADCT/.test(a.leiArtigoDoAlvo(cfRec(), "ADCT", "43").texto) && a.leiArtigoDoAlvo(cfRec(), "Constituição Federal", "124") === null && a.leiArtigoDoAlvo(cfRec(), "ADCT", "124") !== null && a.leiArtigoDoAlvo(null, "ADCT", "1") === null, "R47e o artigo certo: 'art. 43' do corpo x do ADCT; 124 so' existe no ADCT");
      ok(/Texto do ADCT/.test(a.leiArtigoDoAlvo(a.leiDe(adct.id), "ADCT", "1").texto), "R47f lei do ADCT separada: vale toda ela");
      /* as lacunas do exemplo do usuario: art. 43 */
      const par = a.leiLerAlteradora(EC, null);
      const b43 = par.blocos.find((b) => b.num === "43"), b145 = par.blocos.find((b) => b.num === "145");
      const art43 = a.leiArtigoDoAlvo(cfRec(), "Constituição Federal", "43");
      const lc = a.leiLacunasDoBloco(b43.corpo, art43.texto);
      ok(lc.casou && lc.marcadores === 2 && lc.lacunas.length === 2 && lc.lacunas[0].descricao === "caput" && lc.lacunas[0].n === 1 && lc.lacunas[1].descricao === "§§ 1º a 3º" && lc.lacunas[1].n === 9 && lc.semMarcador.length === 0 && Object.keys(lc.mostradas).join() === "P4", "R47g art. 43 (o exemplo): a 1a marca e' o CAPUT; a 2a sao os §§ 1º a 3º (9 dispositivos: 1º, I, II, 2º, I a IV, 3º); so' o § 4º e' escrito: " + JSON.stringify(lc.lacunas.map((x) => [x.descricao, x.n])));
      ok(lc.lacunas[1].entradas.map((e) => e.chave).join() === "P1,P1>I,P1>II,P2,P2>I,P2>II,P2>III,P2>IV,P3" && /Lei complementar disporá/.test(lc.lacunas[1].entradas[0].texto), "R47h as entradas da lacuna sao os dispositivos certos, com o texto da lei alterada");
      const art145 = a.leiArtigoDoAlvo(cfRec(), "Constituição Federal", "145");
      const l145 = a.leiLacunasDoBloco(b145.corpo, art145.texto);
      ok(l145.casou && l145.lacunas.length === 1 && l145.lacunas[0].descricao === "caput" && l145.semMarcador.length === 1 && l145.semMarcador[0].descricao === "§§ 1º e 2º", "R47i o que fica entre o caput omitido e o § 3º escrito, sem marca propria, vai para 'semMarcador' (§§ 1º e 2º): " + JSON.stringify([l145.lacunas.map((x) => x.descricao), l145.semMarcador.map((x) => x.descricao)]));
      ok(a.leiDescreverLacuna([{ chave: "P1", tipo: "paragrafo", rotulo: "§ 1º", nivel: 1 }]) === "§ 1º" && a.leiDescreverLacuna([{ chave: "II", tipo: "inciso", rotulo: "II -", nivel: 2 }, { chave: "III", tipo: "inciso", rotulo: "III -", nivel: 2 }]) === "II e III" && a.leiDescreverLacuna([{ chave: "caput", tipo: "caput", rotulo: "", nivel: 0 }, { chave: "I", tipo: "inciso", rotulo: "I -", nivel: 2 }, { chave: "I>a", tipo: "alinea", rotulo: "a)", nivel: 3 }]) === "caput, I", "R47j a descricao: § singular, incisos 'II e III', o filho ja' esta' dentro do pai");
      ok(a.leiDescreverLacuna([{ chave: "I", tipo: "inciso", rotulo: "I –", nivel: 2 }, { chave: "II", tipo: "inciso", rotulo: "II –", nivel: 2 }, { chave: "III", tipo: "inciso", rotulo: "III —", nivel: 2 }]) === "I a III", "R47j0 o travessao (– e —) do CTN tambem sai do rotulo dos incisos");
      /* casos de borda das lacunas, com blocos escritos a mao */
      const bl = (...linhas) => linhas.join(NL);
      /* (1) dispositivo omitido COM filhos: "§ 2º ....." leva junto os incisos (menos o que a emenda escreve) */
      const cA = a.leiLacunasDoBloco(bl('"Art. 43. ' + pts(60), "", "§ 2º " + pts(60), "", '§ 3º Nas áreas a que se refere o § 2º, IV, texto novo." (NR)'), art43.texto);
      ok(cA.casou && cA.lacunas.map((x) => x.tipo + ":" + x.chave + ":" + x.descricao + ":" + x.n).join("|") === "propria:caput:caput:1|propria:P2:§ 2º:5" && cA.semMarcador.map((x) => x.descricao).join() === "§ 1º,§ 4º", "R47y '§ 2º ....' omitido leva o § 2º e seus 4 incisos (5); o § 1º (antes) e o § 4º (depois do § 3º escrito), sem marca, vao para semMarcador: " + JSON.stringify(cA.lacunas.map((x) => [x.tipo, x.chave, x.descricao, x.n])));
      /* (2) o que a emenda escreve DENTRO do omitido nao conta como omitido */
      const cB = a.leiLacunasDoBloco(bl('"Art. 43. ' + pts(60), "", "§ 2º " + pts(60), "", "III - isenções de tributos federais, texto novo." + '" (NR)'), art43.texto);
      const propB = cB.lacunas.find((x) => x.chave === "P2");
      ok(!!propB && propB.n === 4 && propB.entradas.every((e) => e.chave !== "P2>III") && cB.mostradas["P2>III"] === true, "R47z '§ 2º ....' e depois o inciso III escrito: a lacuna do § 2º tem 4 (nao inclui o III que a emenda escreve): " + (propB ? propB.entradas.map((e) => e.chave).join() : "sem"));
      /* (3) a marca vai so' ate' o proximo dispositivo escrito: o que vem depois dele e' outra coisa */
      const cC = a.leiLacunasDoBloco(bl('"Art. 43. ' + pts(60), "", pts(60), "", "§ 2º Os incentivos regionais, texto novo." + '" (NR)'), art43.texto);
      ok(cC.casou && cC.lacunas.length === 2 && cC.lacunas[1].tipo === "depois" && cC.lacunas[1].descricao === "§ 1º" && cC.lacunas[1].n === 3 && cC.semMarcador.length === 1 && /§§ 3º e 4º|§ 3º/.test(cC.semMarcador[0].descricao), "R47aa a marca depois do caput cobre so' o que vai ate' o § 2º escrito (§ 1º, com 3 dispositivos); o que vem depois do § 2º (§§ 3º e 4º) e' 'semMarcador': " + JSON.stringify([cC.lacunas.map((x) => [x.descricao, x.n]), cC.semMarcador.map((x) => x.descricao)]));
      /* (4) duas marcas seguidas: a 1a leva os dispositivos, a 2a fica sem nada e o chip dela e' so' um "…" */
      const cD = a.leiLacunasDoBloco(bl('"Art. 43. Caput reescrito pela emenda.', "", pts(60), "", pts(60), "", "§ 4º Texto novo." + '" (NR)'), art43.texto);
      ok(cD.lacunas.length === 2 && cD.lacunas[0].n === 9 && cD.lacunas[1].n === 0 && cD.lacunas[1].descricao === "", "R47bb duas marcas seguidas: a primeira cobre os 9 dispositivos e a segunda fica vazia");
      ok(/lei-lacuna-vazia/.test(a.leiLacunaChip("x1", { lacuna: cD.lacunas[1], numCru: "43", alvoCurto: "Constituição Federal" })) && !/data-lac/.test(a.leiLacunaChip("x1", { lacuna: cD.lacunas[1], numCru: "43", alvoCurto: "Constituição Federal" })) && /data-lac="x2"/.test(a.leiLacunaChip("x2", { lacuna: cD.lacunas[0], numCru: "43", alvoCurto: "Constituição Federal" })), "R47cc a marca vazia vira um '…' comum (sem clique); a que cobre algo, um chip clicavel");
      /* consulta */
      const cons = a.leiArtigoParaConsulta(b43.corpo, art43.texto);
      ok(cons.incorpora === true && cons.mesclou === false && cons.dispositivos.length === 11 && cons.dispositivos.filter((d) => d.etiqueta === "alterado").map((d) => d.chave).join() === "P4" && cons.dispositivos[0].etiqueta === "fora", "R47k a Constituicao da biblioteca JA' traz o § 4º: incorpora, 11 dispositivos, so' o § 4º 'alterado', o resto 'fora'");
      const artVelho = a.leiArtigosDaSecao(CFVELHA, "corpo").find((x) => x.num === "43");
      const cons2 = a.leiArtigoParaConsulta(b43.corpo, artVelho.texto);
      ok(cons2.incorpora === false && cons2.mesclou === true && /emissões de carbono/.test(cons2.texto) && !/Redação antiga/.test(cons2.texto), "R47l Constituicao de ANTES da emenda: previa mesclada (o § 4º da emenda no lugar do antigo)");
      const artAspas = { texto: art43.texto.replace("emissões de carbono.", "emissões de “carbono”;  ") };
      ok(a.leiArtigoParaConsulta(b43.corpo, artAspas.texto).incorpora === true, "R47l2 aspas curvas, pontuacao e espacos diferentes nao impedem de reconhecer que a lei da biblioteca ja' traz a redacao");
      /* tela: faixa, sugestao e escolha */
      const disc = "Reforma Tributária", top = "Emenda Constitucional nº 132/2023";
      const chave = a.matChave(disc, top);
      a.leiLigar(ec.id, chave);
      a.leiAbrir(disc, top, ec.id);
      const ctx = a.leiAlvoCtxAtual();
      ok(!!ctx && ctx.porCurto["Constituição Federal"].escolhida.id === cf.id && ctx.porCurto["Constituição Federal"].decidida === false && ctx.porCurto["ADCT"].escolhida.id === adct.id && ctx.porCurto["Constituição Federal"].artigos === 2 && ctx.porCurto["ADCT"].artigos === 1, "R47m ao ler a emenda o app SUGERE a lei de cada alvo (a Constituicao e o ADCT separado), sem que estejam ligadas ao topico");
      const faixa = a.$("leiFaixaAlvo");
      ok(faixa.hidden === true && achar(a.$("leiProc"), (e) => e.id === "btnLeiAlvoSelo").length === 1 && /Esta lei ALTERA Constituição Federal: 2 artigo/.test(faixa.textContent) && /Esta lei ALTERA ADCT/.test(faixa.textContent) && /Sugestão do app/.test(faixa.textContent) && !/Escolha sua/.test(faixa.textContent), "R47n (19.183.0) o selo na procedencia; a lista (fechada) avisa que a lei ALTERA a Constituicao e que a lei consultada e' sugestao: " + faixa.textContent.slice(0, 200));
      const regs = a.leiLacunasRegAtual();
      const chavesReg = Object.keys(regs);
      ok(chavesReg.length >= 2 && chavesReg.some((k) => regs[k].num === "43" && regs[k].lacuna.descricao === "caput") && chavesReg.some((k) => regs[k].num === "43" && regs[k].lacuna.descricao === "§§ 1º a 3º") && chavesReg.every((k) => regs[k].leiAlvoId === cf.id || regs[k].leiAlvoId === adct.id), "R47o cada '...' do art. 43 virou um chip registrado (caput; §§ 1º a 3º), apontando para a lei sugerida: " + chavesReg.join());
      const idA = chavesReg.find((k) => regs[k].num === "43" && regs[k].lacuna.descricao === "§§ 1º a 3º");
      const html47 = Array.from(a.$("leiLeitura").querySelectorAll(".lei-art-txt")).map((e) => e.innerHTML).join("");
      ok(html47.indexOf('data-lac="' + idA + '"') >= 0 && /= §§ 1º a 3º · art\. 43 de Constituição Federal/.test(html47), "R47p o texto da leitura traz o chip '= §§ 1º a 3º · art. 43 de Constituição Federal'");
      /* clicar no chip: expande, e clicar de novo recolhe */
      const pai = { children: [], insertBefore(b) { this.children.push(b); }, removeChild(x) { this.children = this.children.filter((y) => y !== x); } };
      const chip = { tagName: "P", className: "", parentNode: pai, nextSibling: null, getAttribute: (k) => (k === "data-lac" ? idA : null) };
      ok(a.leiLacunaClique({ target: chip }) === true && pai.children.length === 1 && /Não está escrito na emenda — vem de Constituição Federal, art\. 43: §§ 1º a 3º/.test(pai.children[0].textContent) && /Lei complementar disporá sobre/.test(pai.children[0].textContent) && /Os incentivos regionais compreenderão/.test(pai.children[0].textContent), "R47q clicar no chip mostra, no lugar, o texto da lei alterada (§§ 1º a 3º), com o aviso 'nao esta' escrito na emenda'");
      ok(a.leiLacunaClique({ target: chip }) === true && pai.children.length === 0 && a.leiLacunaClique({ target: { getAttribute: () => null, parentNode: null } }) === false && a.leiLacunaClique(null) === false, "R47r clicar de novo recolhe; clicar fora de um chip nao faz nada");
      /* consulta do artigo inteiro */
      ok(a.leiConsultaAbrir(regs[idA]) === true && /Consulta · art\. 43 de Constituição Federal/.test(a.$("leiConsultaTit").textContent) && /JÁ traz a redação desta emenda/.test(a.$("leiConsultaAviso").textContent) && a.$("dlgLeiConsulta").open === true, "R47s a janela de consulta abre com o titulo e o aviso de que a lei da biblioteca ja' traz a emenda");
      const linhasC = a.$("leiConsultaCorpo").children;
      ok(linhasC.length === 11 && /lei-cons-fora/.test(linhasC[0].className) && /lei-cons-alterado/.test(linhasC[10].className) && /escrito pela emenda/.test(linhasC[10].textContent) && !/não está na emenda/.test(linhasC[0].textContent) && /Em cinza: o que a emenda não escreve/.test(a.$("leiConsultaAviso").textContent), "R47t a consulta mostra o artigo inteiro: o § 4º destacado ('escrito pela emenda') e o resto em cinza, explicado na legenda do aviso (sem etiqueta em cada linha)");
      a.$("dlgLeiConsulta").close();
      /* a escolha e' do usuario e fica guardada na lei que altera */
      const cf2 = a.leiGuardar({ nome: "CF/88 compilada (outra cópia)", texto: CFVELHA, topicos: [] });
      a.leiAlvoEscolher("Constituição Federal", cf2.id);
      ok(a.leiDe(ec.id).alvos["Constituição Federal"] === cf2.id && a.leiAlvoCtxAtual().porCurto["Constituição Federal"].escolhida.id === cf2.id && a.leiAlvoCtxAtual().porCurto["Constituição Federal"].decidida === true && /Escolha sua/.test(a.$("leiFaixaAlvo").textContent), "R47u escolher outra lei: guarda em l.alvos da emenda, a faixa passa a dizer 'Escolha sua' e a leitura usa a escolhida");
      const idB = Object.keys(a.leiLacunasRegAtual()).find((k) => a.leiLacunasRegAtual()[k].num === "43" && a.leiLacunasRegAtual()[k].lacuna.descricao === "§§ 1º a 3º");
      ok(!!idB && a.leiLacunasRegAtual()[idB].leiAlvoId === cf2.id, "R47v os chips passam a apontar para a lei ESCOLHIDA");
      /* R53: o ADCT sozinho e' reconhecido pelo TEXTO (menu do site antes, linha-titulo depois) */
      const ADCTSITE = ["Pular para o conteúdo", "Senado Federal", "Acessibilidade", "[Detalhes da Norma]", "Este texto não substitui o original publicado no Diário Oficial.", "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS", "", "Art. 1º O Presidente da República, o Presidente do Supremo Tribunal Federal e os membros do Congresso Nacional prestarão o compromisso.", "Art. 124. Lei complementar estabelecerá a transição."].join(NL);
      const idAdct = a.leiIdentificar(ADCTSITE);
      ok(!!idAdct && idAdct.especie === "ADCT" && idAdct.curto === "ADCT" && idAdct.ano === "1988" && idAdct.numero === "", "R53 texto do ADCT colado do site (com o menu antes) e' identificado como ADCT: " + JSON.stringify(idAdct));
      ok(a.leiIdentificar(CF).especie === "Constituição" && a.leiIdentificar(["Art. 1º Texto.", "Segundo o ato das disposições constitucionais transitórias, algo ocorre.", "Art. 2º Outro."].join(NL)) === null && a.leiIdentificar(["Art. 1º Texto.", "ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS art. 5º dispõe", "Art. 2º Outro."].join(NL)) === null, "R53a a Constituicao (que traz o titulo do ADCT como divisao) continua Constituicao; mencao no meio de linha nao e' titulo");
      const adctSem = a.leiGuardar({ nome: "Lei sem nome util", texto: ADCTSITE, topicos: [] });
      const cAd = a.leiAlvosCandidatos({ curto: "ADCT" }, [a.leiDe(adctSem.id), a.leiDe(cf.id)]);
      ok(cAd.length === 2 && cAd[0].id === adctSem.id && cAd[0].confianca === "alta" && /lei separada do ADCT/.test(cAd[0].motivo), "R53b o ADCT e' achado pelo TEXTO mesmo com um nome que nao diz ADCT (alta, antes da Constituicao)");
      ok(/^Art\. 124\./.test(a.leiArtigoDoAlvo(a.leiDe(adctSem.id), "ADCT", "124").texto), "R53c e o artigo 124 dele e' achado (lei separada vale toda)");
      a.leiApagar(adctSem.id);
      /* R48: o caminho de volta — a lei ALTERADA mostra por quem foi alterada */
      const rec = a.leiAlteracoesRecebidas(a.leiDe(cf.id));
      ok(Object.keys(rec).sort().join() === "adct|124,corpo|145,corpo|43" && rec["corpo|43"][0].id === ec.id && rec["corpo|43"][0].rotulo === "Art. 1º" && rec["corpo|43"][0].num === "1" && rec["adct|124"][0].rotulo === "Art. 2º" && rec["adct|124"][0].num === "2", "R48 a Constituicao sabe quem a altera: corpo art. 43 e 145 (pelo art. 1º da emenda) e ADCT art. 124 (pelo art. 2º): " + Object.keys(rec).sort().join());
      ok(Object.keys(a.leiAlteracoesRecebidas(a.leiDe(ec.id))).length === 0 && Object.keys(a.leiAlteracoesRecebidas(null)).length === 0 && (() => { const r1 = a.leiAlteracoesRecebidas(a.leiDe(cf.id)); return r1 === a.leiAlteracoesRecebidas(a.leiDe(cf.id)) && JSON.stringify(r1) === JSON.stringify(rec); })(), "R48a a emenda nao e' alterada por ninguem; sem lei, vazio; a segunda chamada usa o memo (mesmo objeto)");
      const recAdct = a.leiAlteracoesRecebidas(a.leiDe(adct.id));
      ok(Object.keys(recAdct).join() === "tudo|124", "R48a2 a lei do ADCT separada so' recebe o que alterou o ADCT (o art. 124), nao os artigos da Constituicao do corpo: " + Object.keys(recAdct).join());
      const adctArts = a.leiArtigosDaSecao(CF, "adct"), corpoArts = a.leiArtigosDaSecao(CF, "corpo");
      const rcx = { mapa: rec, adct: a.leiSecoes(CF).adct };
      const chip43 = a.leiChipsRecebidos({ num: "43", indice: corpoArts[0].indice }, rcx);
      ok(!!chip43 && chip43.children.length === 1 && /alterado por .* · Art\. 1º/.test(chip43.children[0].textContent), "R48b o artigo 43 do CORPO ganha o selo 'alterado por … · Art. 1º': " + (chip43 && chip43.textContent));
      ok(a.leiChipsRecebidos({ num: "43", indice: adctArts[0].indice }, rcx) === null && a.leiChipsRecebidos({ num: "124", indice: adctArts[1].indice }, rcx) !== null && a.leiChipsRecebidos({ num: "43", indice: corpoArts[0].indice }, null) === null, "R48c o art. 43 do ADCT NAO ganha o selo do art. 43 do corpo (a numeracao repete); o 124 do ADCT ganha");
      a.leiAbrir("", "", cf.id);
      const selos = a.$("leiLeitura").querySelectorAll(".lei-alt-chip-rec");
      ok(selos.length === 3 && selos.every((b) => /alterado por/.test(b.textContent)), "R48d lendo a Constituicao, 3 artigos ganham o selo (43, 145 e o 124 do ADCT): " + selos.length);
      selos[0].onclick();
      ok(a.$("leiTexto").value === EC && achar(a.$("leiProc"), (e) => e.id === "btnLeiAlvoSelo").length === 1, "R48e clicar no selo abre a EMENDA (e o selo '↗ altera' dela aparece na procedencia)");
      const rel = a.leiRelatorioVinculos();
      ok(/LEIS QUE ALTERAM OUTRAS/.test(rel) && /Emenda Constitucional 132\/2023 altera Constituição Federal: 2 artigo\(s\) citado\(s\) · consultaria «Constituição Federal» \(alta; identificada pelo texto como a Constituição\) · achou 2 artigo\(s\), 2 com trecho omitido, 2 já constam na lei consultada/.test(rel), "R48f o relatorio traz, por alvo, a lei que seria consultada e quantos artigos ja' constam: " + (rel.split("\n").filter((l) => /altera /.test(l)).join(" || ")));
      ok(/altera ADCT: 1 artigo\(s\) citado\(s\) · consultaria «ADCT - Ato das Disposições Constitucionais Transitórias» \(alta; lei separada do ADCT\) · achou 0 artigo\(s\)/.test(rel), "R48g o ADCT separado e' a candidata (alta) e o relatorio diz que nao achou o art. 124 nela");
      ok(a.leiAlteracoesDe(a.leiDe(cf.id)).length === 0 && a.leiAlteracoesDe({ texto: "Art. 1º Texto." }).length === 0, "R48h lei sem artigo entre aspas: nao altera ninguem");
      a.$("dlgLeiSeca").close();
      /* sem a lei alterada na biblioteca */
      a.leiApagar(cf.id); a.leiApagar(cf2.id); a.leiApagar(adct.id);
      ok(/altera Constituição Federal: 2 artigo\(s\) citado\(s\) · ⚠ Constituição Federal NÃO está na biblioteca/.test(a.leiRelatorioVinculos()), "R48i sem a Constituicao na biblioteca, o relatorio avisa: '⚠ Constituição Federal NÃO está na biblioteca'");
      a.leiAbrir(disc, top, ec.id);
      ok(a.leiAlvoCtxAtual().porCurto["Constituição Federal"].escolhida === null && /não está na biblioteca/.test(a.$("leiFaixaAlvo").textContent) && Object.keys(a.leiLacunasRegAtual()).filter((k) => a.leiLacunasRegAtual()[k].leiAlvoId === cf.id).length >= 0 && /abrir a Biblioteca de leis/.test(a.$("leiFaixaAlvo").textContent), "R47w sem a Constituicao na biblioteca: a faixa diz que nao esta' e oferece abrir a Biblioteca (a leitura segue sem chips)");
      /* lei que nao altera ninguem: sem faixa */
      const lisa = a.leiGuardar({ nome: "Lei simples", texto: "Art. 1º Texto qualquer da lei.", topicos: [] });
      a.leiAbrir("X", "Y", lisa.id);
      ok(a.$("leiFaixaAlvo").hidden === true && a.leiAlvoCtxAtual() === null, "R47x lei comum: sem faixa e sem contexto de alvo");
      a.$("dlgLeiSeca").close();
    }

    /* R49: ESPELHAR o registro em outro edital ligado por vinculo */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const ED2 = ["# SEFAZ Alagoas | prova: 2027-08-01 | horas: 20", "@ Licitações :: 5", "+ Nova Lei de Licitações :: 5", "++ Modalidades :: 5", "++ Contratos :: 3", "@ Outra :: 3", "+ Tópico B :: 3"].join(NL);
      const ed2 = a.edCriar("SEFAZ Alagoas", ED2);
      const chOrig = a.vkChave("Licitações", "Lei 14.133"), chDest = a.vkChave("Licitações", "Nova Lei de Licitações");
      ok(a.vkAplicar([{ de: { chave: chOrig }, para: { chave: chDest }, conf: "ALTA" }], ed2.id, "estudei").novos === 1, "R49pre vinculo criado");
      const dests = a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2]);
      ok(dests.length === 1 && dests[0].editalId === ed2.id && dests[0].disciplina === "Licitações" && dests[0].topico === "Nova Lei de Licitações" && dests[0].chave === "licitações›nova lei de licitações" && dests[0].ramos.join() === "modalidades,contratos" && dests[0].estadoAtual === null, "R49 destino do espelho: o topico do outro edital ligado por vinculo (com a chave do progresso, os ramos e o estado atual): " + JSON.stringify(dests));
      ok(a.vkEspelhosDe("Licitações", "Nova Lei de Licitações", ed2.id, [ed, ed2]).map((d) => d.topico).join() === "Lei 14.133" && a.vkEspelhosDe("Licitações", "Lei 14.133", ed2.id, [ed2]).length === 0 && a.vkEspelhosDe("Licitações", "Sem vinculo", ed.id, [ed, ed2]).length === 0, "R49a vale nos dois sentidos; nunca devolve o proprio edital; sem vinculo, nada");
      /* (19.87.0) a mesma disciplina com o mesmo tópico noutro edital entra sem vínculo */
      ok(a.vkEspelhosDe("Licitações", "Lei 14.133", ed2.id, [ed, ed2]).map((d) => d.editalId + ":" + d.topico).join() === ed.id + ":Lei 14.133", "R49a2 o tópico de chave IDÊNTICA no outro edital é espelho sem vínculo: " + JSON.stringify(a.vkEspelhosDe("Licitações", "Lei 14.133", ed2.id, [ed, ed2]).map((d) => d.topico)));
      a.vkAplicar([{ de: { chave: chOrig }, para: { chave: a.vkChave("Outra", "Tópico B") }, conf: "MEDIA" }], ed2.id, "estudei");
      ok(a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2]).length === 1, "R49b vinculo de confianca MEDIA nao gera espelho");
      ok(a.vkArquivar([{ a: chOrig, b: chDest }], true) === 1 && a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2]).length === 0 && a.vkArquivar([{ a: chOrig, b: chDest }], false) === 1 && a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2]).length === 1, "R49b2 vinculo ARQUIVADO nao gera espelho (e volta a gerar ao desarquivar)");
      ed2.progresso["licitações›nova lei de licitações"] = { e: "feito", d: "2026-01-01" };
      ok(a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2])[0].estadoAtual === "feito", "R49b3 o destino traz o estado que o topico ja' tem la'");
      delete ed2.progresso["licitações›nova lei de licitações"];
      const ed3 = a.edCriar("Concurso encerrado", ["# Velho | prova: 2020-01-01 | horas: 20", "@ Licitações :: 5", "+ Nova Lei de Licitações :: 5"].join(NL));
      ok(a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2, ed3]).length === 1 && a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2, ed3], { incluirEncerrados: true }).length === 2, "R49c edital ENCERRADO fora (a menos que peça)");
      /* as marcas, puras */
      const H = "2026-09-26";
      const p1 = {};
      const m1 = a.edEspelharMarcas(p1, { chave: "c", ramos: [] }, "feito", [], H, "O");
      ok(m1.length === 1 && m1[0].k === "c" && m1[0].ant === null && JSON.stringify(p1.c) === JSON.stringify({ e: "feito", d: H, esp: "O" }), "R49d topico sem ramos: grava a marca com data e origem");
      ok(a.edEspelharMarcas({ c: { e: "revisado", d: "2026-01-01" } }, { chave: "c", ramos: [] }, "revisado", [], H, "O").length === 0, "R49e0 revisado no destino e revisao de origem: nada");
      ok(a.edEspelharMarcas({ c: { e: "revisado", d: "2026-01-01" } }, { chave: "c", ramos: [] }, "feito", [], H, "O").length === 0 && a.edEspelharMarcas({ c: { e: "feito", d: "2026-01-01" } }, { chave: "c", ramos: [] }, "feito", [], H, "O").length === 0, "R49e nunca rebaixa nem repete: revisado e feito ja' no destino nao sao tocados");
      const p2 = { c: { e: "feito", d: "2026-01-01" } };
      const m2 = a.edEspelharMarcas(p2, { chave: "c", ramos: [] }, "revisado", [], H, "O");
      ok(m2.length === 1 && p2.c.e === "revisado" && m2[0].ant.e === "feito", "R49f revisao sobe o estado (feito -> revisado) e guarda o de antes");
      const p3 = {};
      const m3 = a.edEspelharMarcas(p3, { chave: "c", ramos: ["a", "b"] }, "feito", ["a", "x"], H, "O");
      ok(m3.length === 1 && m3[0].k === "c›#a" && !p3["c›#x"] && !p3["c›#b"], "R49g com ramos: so' o de MESMO id no destino (a); o 'x' que nao existe la' e o 'b' que nao foi tocado ficam");
      ok(a.edEspelharMarcas({}, { chave: "c", ramos: ["a"] }, "feito", ["z"], H, "O").length === 0 && a.edEspelharMarcas({ c: { e: "feito", d: "x" } }, { chave: "c", ramos: ["a"] }, "feito", ["a"], H, "O").length === 0 && a.edEspelharMarcas({ "c›#a": { e: "feito", d: "x" } }, { chave: "c", ramos: ["a"] }, "feito", ["a"], H, "O").length === 0, "R49h sem ramo em comum: nada; ramo ja' herdando o topico estudado (ou ja' estudado): nada");
      const p4 = {};
      const m4 = a.edEspelharMarcas(p4, { chave: "c", ramos: ["a"] }, "feito", [], H, "O");
      ok(m4.length === 1 && m4[0].k === "c", "R49i origem sem ramos e destino com ramos: marca o topico (os ramos herdam)");
      a.edEspelhoDesfazerMarcas(p3, m3); a.edEspelhoDesfazerMarcas(p2, m2);
      ok(Object.keys(p3).length === 0 && p2.c.e === "feito", "R49j desfazer devolve o que havia (apaga o que nao havia, restaura o que havia)");
      /* a tela: registrar com o espelho marcado */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.edDiario.length = 0;
      const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
      a.abrirRegistro(it());
      ok(a.$("regEspelho").hidden === false && a.regEspelhoDestsAtual().length === 1 && a.$("regEspelhoLista").children.length === 1 && /SEFAZ Alagoas › Licitações › Nova Lei de Licitações/.test(a.$("regEspelhoLista").textContent), "R49k a janela de registro oferece o espelho (desmarcado): " + a.$("regEspelhoLista").textContent);
      a.$("dlgRegistro").close();
      ok(!!a.edItemDoPlano("Licitações", "Convênios"), "R49k1 (o topico sem vinculo existe no plano)");
      a.abrirRegistro(a.edItemDoPlano("Licitações", "Convênios"));
      ok(a.$("regEspelho").hidden === true && a.regEspelhoDestsAtual().length === 0, "R49k2 topico sem vinculo: o bloco do espelho fica escondido");
      a.$("dlgRegistro").close();
      ed2.progresso["licitações›nova lei de licitações"] = { e: "feito", d: "2026-01-01" };
      a.abrirRegistro(it());
      ok(/lá já consta como estudado/.test(a.$("regEspelhoLista").textContent), "R49k3 a linha diz o que ja' consta la': " + a.$("regEspelhoLista").textContent);
      a.$("dlgRegistro").close();
      delete ed2.progresso["licitações›nova lei de licitações"];
      a.abrirRegistro(it());
      a.confirmarRegistroTeste("feito");
      ok(Object.keys(ed2.progresso).length === 0 && a.edDiario.every((x) => !x.esp), "R49l sem marcar o espelho, NADA e' gravado no outro edital");
      a.edProgressoPor({}); a.edDiario.length = 0;
      a.abrirRegistro(it());
      const ck = a.$("regEspelhoLista").children[0].children[0];
      ck.checked = true; ck.onchange();
      const rkx = a.$("regRamos").children[2].children[0];
      rkx.checked = false; rkx.onchange();
      ok(a.$("regEspelhoLista").children[0].children[0].checked === true && a.regEspelhoDestsAtual().length === 1, "R49l2 marcar/desmarcar um ramo NAO apaga a escolha do espelho");
      a.confirmarRegistroTeste("feito");
      const kM = "licitações›nova lei de licitações›#modalidades";
      ok(ed2.progresso[kM] && ed2.progresso[kM].e === "feito" && ed2.progresso[kM].esp === "-" && !ed2.progresso["licitações›nova lei de licitações›#fase_preparatoria"], "R49m marcado o espelho, o ramo de mesmo id (Modalidades) fica estudado no outro edital, com a origem; o que la' nao existe nao: " + JSON.stringify(ed2.progresso));
      const iSrc = a.edDiario.findIndex((x) => x.eid), iMir = a.edDiario.findIndex((x) => x.esp);
      ok(iSrc >= 0 && iMir >= 0 && iMir < iSrc && a.edDiario[iMir].espDe === a.edDiario[iSrc].eid && a.edDiario[iMir].m === 0 && a.edDiario[iMir].edE === ed2.id && a.edDiario[iMir].c === "licitações›nova lei de licitações" && a.edDiario[iSrc].m > 0, "R49n o diario ganha a linha do espelho ANTES da de origem, com 0 minuto (o tempo nao conta duas vezes), ligada a ela");
      /* desfazer o registro de ORIGEM leva o espelho junto */
      a.apagarDoDiario(a.edDiario.findIndex((x) => x.eid));
      ok(Object.keys(ed2.progresso).length === 0 && a.edDiario.length === 0, "R49o apagar o registro de origem desfaz o espelho no outro edital e some com a linha dele: " + JSON.stringify(ed2.progresso));
      /* "desfazer o ultimo registro" tambem devolve o espelho */
      a.edProgressoPor({});
      a.abrirRegistro(it());
      const ck1 = a.$("regEspelhoLista").children[0].children[0];
      ck1.checked = true; ck1.onchange();
      a.confirmarRegistroTeste("feito");
      ok(!!ed2.progresso[kM], "R49o2 (de novo) espelhado");
      a.edDesfazerUltimoRegistro();
      ok(Object.keys(ed2.progresso).length === 0 && a.edDiario.length === 0, "R49o3 'desfazer o ultimo registro' devolve o outro edital e tira a linha do espelho: " + JSON.stringify(ed2.progresso));
      /* desfazer SO' o espelho */
      a.edProgressoPor({});
      a.abrirRegistro(it());
      const ck2 = a.$("regEspelhoLista").children[0].children[0];
      ck2.checked = true; ck2.onchange();
      a.confirmarRegistroTeste("feito");
      ok(!!ed2.progresso[kM], "R49p (de novo) espelhado");
      const progAntes = JSON.stringify(a.edProgressoAtual());
      a.apagarDoDiario(a.edDiario.findIndex((x) => x.esp));
      ok(Object.keys(ed2.progresso).length === 0 && a.edDiario.some((x) => x.eid) && JSON.stringify(a.edProgressoAtual()) === progAntes, "R49q apagar so' a linha do ESPELHO devolve o outro edital e nao mexe no progresso deste");
      /* o topico do outro edital ja' estudado nao e' rebaixado */
      a.edDiario.length = 0; a.edProgressoPor({});
      ed2.progresso[kM] = { e: "revisado", d: "2026-01-01" };
      a.abrirRegistro(it());
      const ck3 = a.$("regEspelhoLista").children[0].children[0];
      ck3.checked = true; ck3.onchange();
      a.confirmarRegistroTeste("feito");
      ok(ed2.progresso[kM].e === "revisado" && ed2.progresso[kM].d === "2026-01-01" && !a.edDiario.some((x) => x.esp), "R49r destino ja' revisado nao e' rebaixado nem ganha linha de espelho");
      const html49 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      const iB = html49.indexOf('id="regRamosBloco"'), iE = html49.lastIndexOf("<div", html49.indexOf('id="regEspelho"'));
      let prof = 1, pos = html49.indexOf(">", iB) + 1;
      const reTag = /<div\b|<\/div>/g; reTag.lastIndex = pos;
      let mt; while ((mt = reTag.exec(html49)) && mt.index < iE) prof += mt[0] === "</div>" ? -1 : 1;
      ok(iB > 0 && iE > iB && prof === 0, "R49s0 o bloco do espelho esta' FORA do bloco de ramos (que fica escondido em topico sem ramos): profundidade " + prof);
      ok(/\.reg-espelho\{/.test(html49) && /\.reg-espelho-lin\{/.test(html49) && /id="regEspelho" class="reg-espelho" hidden/.test(html49), "R49s o bloco do espelho existe na janela (escondido) e tem CSS");
    }

    /* R50: a lei do topico, sem preferida guardada, e' a que BATE com o nome (nao a 1a em ordem alfabetica) */
    {
      const { a } = MT();
      const NL = String.fromCharCode(10);
      const CF = ["CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", "TÍTULO I", "Dos Princípios Fundamentais", "Art. 1º A República Federativa...", "Art. 2º São Poderes da União..."].join(NL);
      const EC = ["EMENDA CONSTITUCIONAL Nº 132, DE 20 DE DEZEMBRO DE 2023", "", "Art. 1º A Constituição Federal passa a vigorar com as seguintes alterações:", '"Art. 43. ' + ".".repeat(60), "", '§ 4º Texto novo." (NR)'].join(NL);
      const disc = "Reforma Tributária", top = "Emenda Constitucional nº 132/2023", chave = a.matChave(disc, top);
      const cf = a.leiGuardar({ nome: "CONSTITUIÇÃO DA REPÚBLICA FEDERATIVA DO BRASIL DE 1988", texto: CF, topicos: [chave] });
      const ec = a.leiGuardar({ nome: "Emenda Constitucional 132/2023", texto: EC, topicos: [chave] });
      ok(a.leisDoTopico(chave)[0].id === cf.id, "R50pre a ordem alfabetica poe a Constituicao primeiro (o defeito de antes)");
      ok(a.leiDoTopicoAtual(chave).id === ec.id && a.leiTextoDoTopico(chave) === EC, "R50 sem preferida guardada, a lei que BATE com o nome do topico (a emenda) e' a do topico, nao a 1a alfabetica: " + a.leiDoTopicoAtual(chave).nome);
      a.leiAbrir(disc, top);
      ok(a.$("leiTexto").value === EC, "R50a abrir a lei do topico abre a EMENDA");
      a.$("dlgLeiSeca").close();
      a.matResumosAtual()[chave] = { disciplina: disc, topico: top, leiId: cf.id };
      ok(a.leiDoTopicoAtual(chave).id === cf.id, "R50b a preferida GUARDADA continua mandando (a pessoa fixou a Constituicao)");
      delete a.matResumosAtual()[chave];
      const chave2 = a.matChave("Direito", "Princípios tributários");
      a.leiLigar(cf.id, chave2); a.leiLigar(ec.id, chave2);
      ok(a.leiDoTopicoAtual(chave2).id === cf.id, "R50c topico cujo nome nao cita numero de norma: nada a comparar, vale a primeira (como sempre)");
      const chave3 = a.matChave("Direito", "Lei 14.133/2021");
      a.leiLigar(cf.id, chave3); a.leiLigar(ec.id, chave3);
      ok(a.leiDoTopicoAtual(chave3).id === cf.id, "R50d topico que cita OUTRA norma (Lei 14.133/2021), com nenhuma das duas batendo: fica a primeira");
    }

    /* R51: META EM RAMOS ESCOLHIDA ("quero N por semana") */
    {
      const { a, ed } = MT();
      const HOJE = "2026-09-24";
      const hojeReal = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      const r0 = a.lerEdital(ed.texto);
      const plano = (feitos) => a.montarPlano(r0, { horas: 20, prova: "2027-06-01", feitos: feitos || {}, fatores: null, acertos: null });
      const pl0 = plano();
      const ch = pl0.itens.find((i) => i.nome === "Lei 14.133").chave;
      const M2 = a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 2 });
      ok(M2.n === 2 && M2.pendentes === 2 && M2.sobra === 1 && M2.maxRamos === 2 && M2.cumprida === false && M2.ramos.map((x) => x.nome).join("|") === "Modalidades|Fase preparatória", "R51 com meta de 2 ramos: os 2 mais relevantes, o 3o sobra: " + JSON.stringify([M2.n, M2.sobra, M2.ramos.map((x) => x.nome)]));
      const dEst = [{ d: HOJE, c: ch, a: "feito", rm: [{ id: "modalidades" }] }];
      const pE = plano({ [ch + "›#modalidades"]: { e: "feito", d: HOJE } });
      const Mc = a.edMetaDeRamos(pE, dEst, { hoje: HOJE, maxRamos: 1 });
      ok(Mc.n === 1 && Mc.feitos === 1 && Mc.pendentes === 0 && Mc.sobra === 2 && Mc.cumprida === true, "R51a meta de 1 e 1 ja' estudado: cumprida, nenhum pendente entra: " + JSON.stringify([Mc.n, Mc.pendentes, Mc.cumprida]));
      const Md = a.edMetaDeRamos(pE, dEst, { hoje: HOJE, maxRamos: 2 });
      ok(Md.n === 2 && Md.feitos === 1 && Md.pendentes === 1 && Md.cumprida === false, "R51b meta de 2 com 1 estudado: entra 1 pendente (o estudado conta na meta)");
      ok(a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 10 }).n === 3 && a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 3 }).sobra === 0, "R51c meta maior que o que existe: nada muda");
      const m1 = M2.ramos[0].minutos;
      ok(a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 3, minutos: m1 }).n === 1, "R51d o TEMPO continua valendo: meta de 3 ramos mas so' cabe 1 no tempo da semana");
      ok(a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: -3 }).n === 3 && a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: "abc" }).n === 3 && a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 0 }).maxRamos === 0 && a.edMetaDeRamos(pl0, [], { hoje: HOJE, maxRamos: 2.9 }).n === 2, "R51e meta invalida, negativa ou zero = so' o tempo decide; 2,9 vira 2");
      const Mp = a.edMetaDeRamos(pl0, [{ d: HOJE, c: ch, a: "feito", rp: [{ id: "contratos" }] }], { hoje: HOJE, maxRamos: 1 });
      ok(Mp.parciais === 1 && Mp.n === 1 && Mp.cumprida === false, "R51f um ramo PARCIAL ocupa uma vaga da meta mas nao a cumpre");
      /* guardar a escolha */
      const G = a.edMetaRamosSalvar, L = a.edMetaRamosLer;
      ok(L("x") === 0 && G("x", 5) === 5 && L("x") === 5 && G("y", "7") === 7 && L("x") === 5 && L("y") === 7, "R51g guarda por edital: x = 5, y = 7, cada um o seu");
      ok(G("x", 999) === 60 && L("x") === 60 && G("x", "abc") === 0 && L("x") === 0 && a.loja.getItem("eac_meta_ramos").indexOf('"x"') < 0 && L("y") === 7, "R51h limite de 60, texto vira 0, e 0 APAGA a escolha (o outro edital fica)");
      a.loja.setItem("eac_meta_ramos", "isso nao e json");
      ok(L("x") === 0, "R51i valor guardado corrompido: 0, sem quebrar");
      a.loja.removeItem("eac_meta_ramos");
      /* tela */
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.edDiario.length = 0;
      const plT = plano();
      a.edPintarRitmo(plT);
      const inp = () => achar(a.$("edRitmo"), (e) => cls(e, "ac-meta-n"))[0];
      ok(!!inp() && inp().value === "" && achar(a.$("edRitmo"), (e) => cls(e, "ac-meta-chip")).length === 3, "R51j a tela traz o campo 'quero __ ramos por semana' (vazio) e os 3 chips");
      inp().value = "2"; inp().onchange();
      ok(L("") === 2, "R51k digitar 2 guarda a meta deste edital");
      a.edPintarRitmo(plT);
      ok(inp().value === "2" && achar(a.$("edRitmo"), (e) => cls(e, "ac-meta-chip")).length === 2 && /Quero/.test(a.$("edRitmo").textContent), "R51l com meta de 2 a lista mostra 2 ramos e o campo lembra o 2");
      a.edDiario.push({ d: hojeReal(), c: ch, n: "Lei 14.133", disc: "Licitações", a: "feito", m: 30, rm: [{ id: "modalidades" }, { id: "fase_preparatoria" }] });
      const plF = plano({ [ch + "›#modalidades"]: { e: "feito", d: hojeReal() }, [ch + "›#fase_preparatoria"]: { e: "feito", d: hojeReal() } });
      a.edPintarRitmo(plF);
      ok(/Meta cumprida/.test(a.$("edRitmo").textContent), "R51m 2 ramos estudados com meta de 2: a tela diz 'Meta cumprida'");
      a.loja.removeItem("eac_meta_ramos"); a.edDiario.length = 0;
      ok(/"eac_meta_ramos"/.test(fs.readFileSync(path.join(__dirname, "..", "docs", "backup.js"), "utf8")) && /\.ac-meta-n\{/.test(fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8")), "R51n a meta entra no backup (preferencias) e o campo tem CSS");
    }

    /* R52: o gesto INVERSO do espelho — "estudei para o outro edital; dar como estudado AQUI" */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const ED2 = ["# SEFAZ Alagoas | prova: 2027-08-01 | horas: 20", "@ Licitações :: 5", "+ Nova Lei de Licitações :: 5", "++ Modalidades :: 5", "++ Contratos :: 3"].join(NL);
      const ed2 = a.edCriar("SEFAZ Alagoas", ED2);
      const chOrig = a.vkChave("Licitações", "Lei 14.133"), chDest = a.vkChave("Licitações", "Nova Lei de Licitações");
      a.vkAplicar([{ de: { chave: chOrig }, para: { chave: chDest }, conf: "ALTA" }], ed2.id, "estudei");
      const kLa = "licitações›lei 14.133";
      const kAqui = "licitações›nova lei de licitações";
      ed.progresso = { [kLa + "›#modalidades"]: { e: "feito", d: "2026-08-01" } };
      const D = "Nova Lei de Licitações";
      const oDe = () => a.vkEspelhosDe("Licitações", D, ed2.id, [ed, ed2], { incluirEncerrados: true })[0];
      const o = oDe();
      ok(!!o && o.editalId === ed.id && o.estadoAtual === null && o.ramosEstudados.length === 1 && o.ramosEstudados[0].id === "modalidades" && o.ramosEstudados[0].e === "feito" && o.ramosEstudados[0].d === "2026-08-01", "R52 o destino traz tambem os ramos ja' estudados la': " + JSON.stringify(o));
      const inf = a.vkaInversoInfo(o, "Licitações", D, ed2.id);
      ok(inf.estado === "feito" && inf.idsLa.join() === "modalidades" && inf.muda === true && inf.aberto === false && inf.dest.chave === kAqui && inf.dest.ramos.join() === "modalidades,contratos", "R52a o que seria gravado aqui: estado 'feito', ramo Modalidades (o de mesmo id), sem gravar ainda: " + JSON.stringify([inf.estado, inf.idsLa, inf.muda]));
      ok(Object.keys(ed2.progresso).length === 0, "R52b so' calcular nao grava nada");
      ok((await a.edDarComoEstudadoAqui(o, "Licitações", D, ed2.id, async () => false)).length === 0 && Object.keys(ed2.progresso).length === 0, "R52c recusando a pergunta, nada muda");
      let perguntou = "";
      a.edDiario.length = 0;
      const mud = await a.edDarComoEstudadoAqui(o, "Licitações", D, ed2.id, async (txt) => { perguntou = txt; return true; });
      const ult = a.edDiario[a.edDiario.length - 1];
      ok(mud.length === 1 && ed2.progresso[kAqui + "›#modalidades"].e === "feito" && ed2.progresso[kAqui + "›#modalidades"].esp === ed.id && !ed2.progresso[kAqui + "›#contratos"], "R52d confirmando, o ramo de mesmo id fica estudado aqui, com a origem: " + JSON.stringify(ed2.progresso));
      ok(!!ult && ult.esp === ed.id && ult.m === 0 && ult.edE === ed2.id && ult.c === kAqui && ult.a === "feito" && ult.esm.length === 1 && /SEFAZ Alagoas/.test(perguntou) && /Lei 14\.133/.test(perguntou), "R52e o diario ganha a linha (0 minuto, origem, edital) e a pergunta diz de onde vem e para onde vai: " + perguntou);
      ok((await a.edDarComoEstudadoAqui(o, "Licitações", D, ed2.id, async () => true)).length === 0, "R52f de novo: ja' consta, nada a fazer");
      a.apagarDoDiario(a.edDiario.length - 1);
      ok(Object.keys(ed2.progresso).length === 0 && a.edDiario.length === 0, "R52g apagar a linha do diario DESFAZ o que foi dado como estudado aqui");
      /* origem sem ramos: o topico inteiro; revisado -> revisado */
      ed.progresso = { [kLa]: { e: "revisado", d: "2026-08-02" } };
      const o2 = oDe();
      const inf2 = a.vkaInversoInfo(o2, "Licitações", D, ed2.id);
      ok(o2.estadoAtual === "revisado" && inf2.estado === "revisado" && inf2.idsLa.length === 0, "R52h topico inteiro revisado la': revisado aqui, no topico todo");
      const m2 = await a.edDarComoEstudadoAqui(o2, "Licitações", D, ed2.id, async () => true);
      ok(m2.length === 1 && m2[0].k === kAqui && ed2.progresso[kAqui].e === "revisado", "R52i grava a marca do topico (os ramos daqui herdam)");
      a.apagarDoDiario(a.edDiario.length - 1);
      ed.progresso = { [kLa + "›#modalidades"]: { e: "revisado", d: "2026-08-01" }, [kLa + "›#contratos"]: { e: "feito", d: "2026-08-02" } };
      ok(a.vkaInversoInfo(oDe(), "Licitações", D, ed2.id).estado === "feito", "R52j ramos misturados (um revisado, um so' estudado): vale o mais fraco ('feito')");
      ed.progresso = { [kLa + "›#modalidades"]: { e: "revisado", d: "2026-08-01" }, [kLa + "›#contratos"]: { e: "revisado", d: "2026-08-02" } };
      ok(a.vkaInversoInfo(oDe(), "Licitações", D, ed2.id).estado === "revisado", "R52k todos os ramos revisados: 'revisado'");
      ed.progresso = {};
      ok(a.vkaInversoInfo(oDe(), "Licitações", D, ed2.id).estado === null && a.vkaInversoInfo(oDe(), "Licitações", D, ed2.id).muda === false && (await a.edDarComoEstudadoAqui(oDe(), "Licitações", D, ed2.id, async () => true)).length === 0, "R52l nada estudado la': sem estado, sem gravar");
      ok(a.vkaInversoInfo(o, "Licitações", "Topico que nao existe", ed2.id) === null && a.vkaInversoInfo(o, "Licitações", D, "id-que-nao-existe") === null, "R52m topico ou edital inexistente: null");
      /* aqui ja' esta' estudado: nao muda, botao desabilitado */
      ed.progresso = { [kLa + "›#modalidades"]: { e: "feito", d: "2026-08-01" } };
      ed2.progresso = { [kAqui]: { e: "revisado", d: "2026-08-05" } };
      ok(a.vkaInversoInfo(oDe(), "Licitações", D, ed2.id).muda === false, "R52n aqui ja' revisado: nada a mudar");
      ed2.progresso = {};
      /* a gaveta do acervo */
      a.vkaAbrir("Licitações", D, ed2.id);
      let bts = achar(a.$("vkaLista"), (e) => cls(e, "vka-inverso-bt"));
      ok(bts.length === 1 && bts[0].disabled === false && /Dar como estudado aqui/.test(bts[0].textContent), "R52o a gaveta do acervo tem o botao 'Dar como estudado aqui': " + bts.map((b) => b.textContent));
      a.$("dlgVkAcervo").close();
      await a.edDarComoEstudadoAqui(oDe(), "Licitações", D, ed2.id, async () => true);
      a.vkaAbrir("Licitações", D, ed2.id);
      bts = achar(a.$("vkaLista"), (e) => cls(e, "vka-inverso-bt"));
      ok(bts.length === 1 && bts[0].disabled === true && /Já consta como estudado aqui/.test(bts[0].textContent), "R52p depois de dar como estudado, o botao fica desabilitado ('Ja' consta')");
      a.$("dlgVkAcervo").close();
      ed2.progresso = {}; a.edDiario.length = 0; ed.progresso = {};
      a.vkaAbrir("Licitações", D, ed2.id);
      ok(achar(a.$("vkaLista"), (e) => cls(e, "vka-inverso-bt")).length === 0, "R52q nada estudado la': a gaveta nao mostra o botao");
      a.$("dlgVkAcervo").close();
      /* origem em edital ENCERRADO tambem serve (e' o caso tipico) */
      const ed3 = a.edCriar("Concurso encerrado", ["# Velho | prova: 2020-01-01 | horas: 20", "@ Licitações :: 5", "+ Nova Lei de Licitações :: 5"].join(NL));
      ed3.progresso = { [kAqui]: { e: "feito", d: "2019-12-01" } };
      ok(a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2, ed3]).map((x) => x.editalId).indexOf(ed3.id) < 0 && a.vkEspelhosDe("Licitações", "Lei 14.133", ed.id, [ed, ed2, ed3], { incluirEncerrados: true }).map((x) => x.editalId).indexOf(ed3.id) >= 0, "R52r o edital encerrado NAO recebe espelho, mas serve de ORIGEM na gaveta");
      /* a gaveta oferece UMA linha por edital que tem estudo marcado (aqui: so' o encerrado; o ed2 nao tem nada) */
      a.vkaAbrir("Licitações", "Lei 14.133", ed.id);
      const btsE = achar(a.$("vkaLista"), (e) => cls(e, "vka-inverso-bt"));
      ok(btsE.length === 1 && /Concurso encerrado/.test(btsE[0].title) && btsE[0].disabled === false, "R52r2 na gaveta de 'Lei 14.133', o estudo marcado no edital ENCERRADO gera o botao (e o edital sem estudo nao): " + btsE.map((b) => b.title.slice(0, 60)));
      a.$("dlgVkAcervo").close();
      ed2.progresso = { [kAqui]: { e: "feito", d: "2026-09-01" } };
      a.vkaAbrir("Licitações", "Lei 14.133", ed.id);
      ok(achar(a.$("vkaLista"), (e) => cls(e, "vka-inverso-bt")).length === 2, "R52r3 dois editais com estudo marcado: dois botoes, um para cada");
      a.$("dlgVkAcervo").close();
      const html52 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/\.vka-inverso\{/.test(html52), "R52s o botao tem CSS");
    }

    /* R54: a consulta funciona para LEI COMUM que altera outra (LC alterando o CTN) */
    {
      const { a } = MT();
      const NL = String.fromCharCode(10);
      const pts = ".".repeat(60);
      const CTN = ["LEI Nº 5.172, DE 25 DE OUTUBRO DE 1966", "", "Dispõe sobre o Sistema Tributário Nacional.", "",
        "Art. 156. Extinguem o crédito tributário:", "I – o pagamento;", "II – a compensação;", "III – a transação;", "IV – remissão.", "Parágrafo único. A lei disporá sobre as condições.",
        "Art. 157. Outro artigo qualquer do Código."].join(NL);
      const LC = ["LEI COMPLEMENTAR Nº 999, DE 5 DE JANEIRO DE 2026", "", "Altera a Lei nº 5.172, de 25 de outubro de 1966 (Código Tributário Nacional).", "",
        "Art. 1º O art. 156 da Lei nº 5.172, de 25 de outubro de 1966 (Código Tributário Nacional), passa a vigorar com as seguintes alterações:", "",
        '"Art. 156. ' + pts, "", pts, "", 'IV – remissão, com o texto novo da lei complementar." (NR)', "",
        "Art. 2º Esta Lei Complementar entra em vigor na data de sua publicação."].join(NL);
      const ctn = a.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", texto: CTN, topicos: [] });
      const lc = a.leiGuardar({ nome: "LC 999/2026", texto: LC, topicos: [] });
      const cit = a.leiLerCitacoes(LC.split(NL), {});
      ok(cit.blocos.length === 1 && cit.blocos[0].alvo.curto === "Lei nº 5.172/1966" && cit.blocos[0].n === 1, "R54 a LC cita a Lei nº 5.172/1966 (1 artigo): " + JSON.stringify(cit.blocos.map((b) => [b.alvo && b.alvo.curto, b.n])));
      const cands = a.leiAlvosCandidatos(cit.blocos[0].alvo, a.leisLista().filter((x) => x.id !== lc.id));
      ok(cands.length === 1 && cands[0].id === ctn.id && cands[0].confianca === "alta", "R54a o CTN da biblioteca e' a candidata (numero e ano batem)");
      const art = a.leiArtigoDoAlvo(a.leiDe(ctn.id), "Lei nº 5.172/1966", "156");
      const seg = LC.split(NL).slice(6, 11).join(NL);
      const info = a.leiLacunasDoBloco(seg, art.texto);
      ok(info.casou && info.lacunas.length === 2 && info.lacunas[0].descricao === "caput" && info.lacunas[1].descricao === "I a III" && info.lacunas[1].n === 3 && info.semMarcador.length === 1 && info.semMarcador[0].descricao === "Parágrafo único", "R54b as lacunas do art. 156: caput; incisos I a III (sem travessao); o paragrafo unico, que vem depois do IV escrito e nao tem marca, fica em semMarcador: " + JSON.stringify([info.lacunas.map((x) => [x.descricao, x.n]), info.semMarcador.map((x) => x.descricao)]));
      ok(info.mostradas.IV === true, "R54c o inciso IV e' o que a LC escreve");
      const cons = a.leiArtigoParaConsulta(seg, art.texto);
      ok(cons.incorpora === false && cons.mesclou === true && /texto novo da lei complementar/.test(cons.texto) && cons.dispositivos.filter((d) => d.etiqueta === "alterado").length === 1, "R54d o CTN da biblioteca AINDA nao traz a redacao: previa mesclada com o IV novo, so' ele 'alterado'");
      a.leiAbrir("X", "Y", lc.id);
      ok(a.leiAlvoCtxAtual().porCurto["Lei nº 5.172/1966"].escolhida.id === ctn.id && /Esta lei ALTERA Lei nº 5\.172\/1966/.test(a.$("leiFaixaAlvo").textContent), "R54e ao ler a LC, a faixa sugere o CTN");
      a.$("dlgLeiSeca").close();
      const rel = a.leiRecebidasVolta ? "" : "";
      const rec = a.leiAlteracoesRecebidas(a.leiDe(ctn.id));
      ok(Object.keys(rec).join() === "tudo|156" && rec["tudo|156"][0].id === lc.id && rec["tudo|156"][0].rotulo === "Art. 1º", "R54f o CTN sabe que o art. 156 foi alterado pela LC (secao 'tudo': lei comum nao tem ADCT)");
    }

    /* R55: o rodape de "Salvar cartoes no material" na ORDEM DE EXECUCAO (esquerda -> direita) */
    {
      const { a } = MT();
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      const ini = html.indexOf('<dialog id="dlgCartaoMat"');
      const dlg = html.slice(ini, html.indexOf("</dialog>", ini));
      const pos = (id) => dlg.indexOf('id="' + id + '"');
      ok(pos("btnCmFechar") > 0 && pos("btnCmFechar") < pos("btnCmPrompt") && pos("btnCmPrompt") < pos("btnCmColar") && pos("btnCmColar") < pos("btnCmGravar"), "R55 a ordem no rodape: Cancelar, depois 1 Criar prompt, 2 Colar resposta, 3 Gravar");
      const ns = [...dlg.matchAll(/class="cm-n">(\d)</g)].map((m) => m[1]).join("");
      ok(ns === "123" && /id="btnCmGravar"[^>]*><span class="cm-n">3/.test(dlg) && /id="btnCmPrompt"[^>]*><span class="cm-n">1/.test(dlg) && /id="btnCmColar"[^>]*><span class="cm-n">2/.test(dlg), "R55a os passos vem numerados 1, 2, 3 (cada numero no seu botao)");
      ok(pos("cmDica") > 0 && pos("cmDica") < pos("btnCmFechar") && /class="btn btn-verde cm-passo cm-passo-fim" id="btnCmGravar"/.test(dlg) && (dlg.match(/cm-seta/g) || []).length === 2, "R55b a dica fica acima do rodape, o 3 e' o botao principal (verde) e ha duas setas entre os passos");
      ok(/data-i18n="cm_opcional"/.test(dlg.slice(pos("btnCmPrompt"), pos("btnCmColar"))) && /data-i18n="cm_opcional"/.test(dlg.slice(pos("btnCmColar"), pos("btnCmGravar"))) && !/cm_opcional/.test(dlg.slice(pos("btnCmGravar"))), "R55c os passos 1 e 2 dizem 'opcional'; o 3 nao");
      /* o passo da vez */
      const itens = a.cmItensAtual();
      itens.length = 0;
      itens.push({ n: 1, destino: null, via: "sem_pista" }, { n: 2, destino: { chave: "x" }, via: "etiqueta" });
      ok(a.cmPassoDaVez() === 1, "R55d ha cartao sem destino e o prompt ainda nao foi copiado: passo 1");
      a.cmPintarFluxo();
      ok(a.$("btnCmPrompt").className.indexOf("cm-proximo") >= 0 && a.$("btnCmGravar").className.indexOf("cm-proximo") < 0 && /Faltam 1 cartão/.test(a.$("cmDica").textContent) && a.$("cmGravarTxt").textContent === "Gravar 1 no material", "R55e passo 1 destacado; a dica diz quantos faltam; o botao de gravar diz quantos serao gravados: " + a.$("cmDica").textContent + " | " + a.$("cmGravarTxt").textContent);
      /* copiar o prompt leva ao passo 2 */
      itens.length = 0;
      itens.push({ n: 1, destino: null, via: "sem_pista", card: { front: "O que sao restos a pagar?", back: "Despesas empenhadas e nao pagas", tags: [] } });
      a.cmGerarPrompt();
      ok(a.cmPassoDaVez() === 2 && a.$("btnCmColar").className.indexOf("cm-proximo") >= 0 && a.$("btnCmPrompt").className.indexOf("cm-proximo") < 0 && /Prompt copiado/.test(a.$("cmDica").textContent), "R55e2 depois de copiar o prompt, o passo da vez e' o 2 (colar a resposta): " + a.$("cmDica").textContent);
      itens[0].destino = { chave: "x" };
      a.cmPintarFluxo();
      ok(a.cmPassoDaVez() === 3 && a.$("btnCmGravar").className.indexOf("cm-proximo") >= 0, "R55e3 quando todos passam a ter destino (colagem aceita), o passo da vez e' o 3 mesmo com o prompt ja' copiado");
      itens.length = 0;
      itens.push({ n: 1, destino: { chave: "x" }, via: "ia" }, { n: 2, destino: { chave: "y" }, via: "ia" }, { n: 3, destino: { chave: "z" }, via: "ia" });
      a.cmPintarFluxo();
      ok(a.cmPassoDaVez() === 3 && a.$("btnCmGravar").className.indexOf("cm-proximo") >= 0 && a.$("btnCmPrompt").className.indexOf("cm-proximo") < 0 && /Todos os 3 cartões têm destino/.test(a.$("cmDica").textContent) && a.$("cmGravarTxt").textContent === "Gravar 3 no material", "R55f todos com destino: passo 3 destacado, dica 'e' so' gravar', botao 'Gravar 3 no material'");
      itens.length = 0;
      ok(a.$("cmGravarTxt") && (a.cmPintarFluxo(), a.$("cmGravarTxt").textContent === "Gravar no material"), "R55g sem nenhum cartao com destino o botao volta ao texto simples");
      const css = html;
      ok(["cm-rodape", "cm-rodape-esq", "cm-passos", "cm-passo", "cm-passo-opc", "cm-passo-fim", "cm-n", "cm-seta", "cm-proximo", "cm-dica"].every((c) => css.indexOf("." + c + "{") >= 0), "R55h todas as classes do rodape tem regra de CSS");
    }

    /* R56: a biblioteca de cartoes no CELULAR — tela cheia, X, e tres abas (pastas / cartoes / previa) */
    {
      const { a } = MT();
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      const ini = html.indexOf('<dialog id="dlgGerCartoes"');
      const dlg = html.slice(ini, html.indexOf("</dialog>", ini));
      ok(/class="ui-modal diag-modal ger-v-pastas"/.test(dlg.slice(0, 120)) && dlg.indexOf('id="btnGerX"') > 0 && dlg.indexOf('id="btnGerX"') < dlg.indexOf('class="ger-abas"'), "R56 a biblioteca nasce na aba 'pastas' e tem o X no cabecalho (antes das abas)");
      ok(dlg.indexOf('id="btnGerAbaPastas"') < dlg.indexOf('id="btnGerAbaCartoes"') && dlg.indexOf('id="btnGerAbaCartoes"') < dlg.indexOf('id="btnGerAbaPrevia"') && /ger-col ger-col-pastas/.test(dlg) && /ger-col ger-col-cartoes/.test(dlg) && /ger-col ger-col-previa/.test(dlg), "R56a tres abas na ordem pastas, cartoes, previa; cada coluna sabe de qual aba e'");
      ok(/@media \(max-width:760px\)\{\s*#dlgGerCartoes\[open\]\{width:100vw!important;max-width:none!important;min-width:0!important;height:100vh;height:100dvh/.test(html) && /#dlgGerCartoes\.ger-v-cartoes \.ger-col-cartoes/.test(html) && !/\.ger-col\{max-height:34vh\}/.test(html), "R56b no celular a caixa e' a TELA INTEIRA e cada aba mostra so' a sua coluna (a rolagem-dentro-de-rolagem de 34vh saiu)");
      ok(["ger-cab-acoes", "ger-abas", "ger-aba", "ger-col-pastas", "ger-col-cartoes", "ger-col-previa"].every((c) => html.indexOf("." + c) >= 0), "R56c as classes novas tem CSS");
      /* celular: escolher pasta -> cartoes; tocar num cartao -> previa; abas manuais */
      a.gerCelularForcar(true);
      a.gerAbrir();
      ok(a.gerVistaAtualLer() === "pastas" && a.$("dlgGerCartoes").className.indexOf("ger-v-pastas") >= 0 && a.$("btnGerAbaPastas").getAttribute("aria-selected") === "true" && /Cartões \(\d+\)/.test(a.$("btnGerAbaCartoes").textContent), "R56d ao abrir no celular: aba 'pastas' ativa, e a aba dos cartoes mostra a contagem: " + a.$("btnGerAbaCartoes").textContent);
      const pastas = achar(a.$("gerArvore"), (e) => cls(e, "ger-pasta"));
      pastas[1].onclick();
      ok(a.gerVistaAtualLer() === "cartoes" && a.$("dlgGerCartoes").className.indexOf("ger-v-cartoes") >= 0 && a.$("dlgGerCartoes").className.indexOf("ger-v-pastas") < 0 && a.$("btnGerAbaCartoes").getAttribute("aria-selected") === "true" && a.$("btnGerAbaPastas").getAttribute("aria-selected") === "false", "R56e escolher uma pasta leva a aba 'cartoes' (e so' ela fica marcada)");
      const itens = achar(a.$("gerLista"), (e) => cls(e, "ger-item"));
      ok(itens.length > 0, "R56e0 ha cartoes na pasta escolhida");
      itens[0].onclick();
      ok(a.gerVistaAtualLer() === "previa" && a.$("dlgGerCartoes").className.indexOf("ger-v-previa") >= 0, "R56f tocar num cartao leva a aba 'previa'");
      a.$("btnGerAbaPastas").onclick();
      ok(a.gerVistaAtualLer() === "pastas", "R56g as abas tambem se trocam a mao");
      a.$("btnGerAbaCartoes").onclick();
      a.$("btnGerAbaPrevia").onclick();
      ok(a.gerVistaAtualLer() === "previa" && a.gerVista("qualquer") === "previa", "R56h aba desconhecida nao muda nada");
      a.gerVista("pastas");
      a.$("gerArvore") && achar(a.$("gerArvore"), (e) => cls(e, "ger-pasta"))[0].onclick();
      ok(a.gerVistaAtualLer() === "cartoes", "R56i 'Todos os cartoes' tambem leva a aba 'cartoes'");
      a.$("btnGerX").onclick();
      ok(a.$("dlgGerCartoes").open === false, "R56j o X fecha a biblioteca");
      /* tela larga: as abas nao mudam nada sozinhas */
      a.gerCelularForcar(false);
      a.gerAbrir();
      achar(a.$("gerArvore"), (e) => cls(e, "ger-pasta"))[1].onclick();
      achar(a.$("gerLista"), (e) => cls(e, "ger-item"))[0].onclick();
      ok(a.gerVistaAtualLer() === "pastas", "R56k em tela larga escolher pasta ou cartao NAO troca de aba (as tres colunas ja' estao a' vista)");
      a.$("btnGerX").onclick();
      a.gerCelularForcar(null);
    }

    /* R57: "ocultar pastas vazias" na arvore da biblioteca + busca em linha propria no celular */
    {
      const { a } = MT();
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/id="gerOcultarVazias"/.test(html) && /\.ger-ocultar\{/.test(html) && /#gerBusca\{flex:1 1 100%!important/.test(html), "R57a caixa 'ocultar pastas vazias' existe, tem CSS, e a busca ocupa a linha inteira no celular (vence o style inline)");
      a.gerCelularForcar(false);
      a.gerCriarPasta("Revisão", "Pegadinhas R57");
      a.gerAbrir();
      a.gerTrocarAgrupar("disciplina");
      const conta = () => achar(a.$("gerArvore"), (e) => cls(e, "ger-top")).length;
      const vazias = () => achar(a.$("gerArvore"), (e) => cls(e, "ger-top") && /\(0\)/.test(e.textContent || "")).length;
      a.gerOcultarVaziasForcar(false); a.gerPintar();
      const antes = conta(), vAntes = vazias();
      a.gerOcultarVaziasForcar(true); a.gerPintar();
      const depois = conta(), vDepois = vazias();
      ok(vAntes >= 1 && vDepois === 0 && depois === antes - vAntes && depois >= 1, "R57b ocultar tira so' as pastas com (0) e mantem as com cartoes: antes " + antes + " (" + vAntes + " vazias), depois " + depois + " (" + vDepois + ")");
      a.gerOcultarVaziasForcar(false);
      a.$("btnGerX").onclick();
    }

    /* R58: o PLAYER de estudo da biblioteca — abre pela agenda na pasta do topico; basico, lacuna (uma unidade por cN) e multipla escolha */
    {
      const { a } = MT();
      const D = "Direito Financeiro", T = "Estudo R58";
      const txt = [
        "Qual o prazo? :: 30 dias :: tag1",
        "A alíquota é {{c1::fixada no ano anterior::A ou B?}} e a vigência é {{c2::no exercício seguinte}} :: justificativa da lacuna",
        "[MC] Qual verbo admite a passiva? :: intransitivo | transitivo direto * | de ligação :: porque exige objeto direto",
      ].join("\n");
      a.matGravarCartoes(a.matChave(D, T), txt, { disciplina: D, topico: T });
      a.estcModoForcar("sequencia");
      /* as unidades: basico 1 + lacuna 2 (c1, c2) + mc 1 = 4 */
      a.gerAbrirNoTopico(D, T, { estudar: true });
      const at = () => a.estcAtual();
      ok(a.$("dlgGerCartoes").open === true && a.$("dlgGerEstudo").open === true, "R58a a agenda abre a biblioteca E o player de estudo");
      ok(at().un.length === 4 && at().un.filter((u) => u.cn === 1 || u.cn === 2).length === 2, "R58b o cartao de lacuna com c1 e c2 vira DUAS unidades de estudo (basico 1 + lacuna 2 + mc 1 = 4): " + at().un.length);
      ok(new Set(at().un.map((u) => u.id)).size === 4, "R58c cada unidade tem identidade propria (guid#cN)");
      ok(a.gerCaminhoDaPasta().map((x) => x.nome).slice(-2).join("|") === D + "|" + T, "R58e a biblioteca ficou NA pasta do topico: " + JSON.stringify(a.gerCaminhoDaPasta()));
      ok(at().i === 0 && at().rev === false, "R58f comeca no primeiro cartao, com a resposta escondida");
      /* basico: virar mostra o verso; virar de novo passa ao proximo */
      const texto = () => achar(a.$("estCartao"), () => true).map((e) => e.textContent || "").join(" ");
      ok(/Qual o prazo/.test(texto()) && !/30 dias/.test(texto()), "R58g a frente aparece e o verso NAO");
      a.$("btnEstVirar").onclick();
      ok(at().rev === true && /30 dias/.test(texto()) && a.$("btnEstVirar").textContent === a.t("est_prox"), "R58h 'mostrar resposta' revela o verso e o botao passa a 'proximo'");
      a.$("btnEstVirar").onclick();
      ok(at().i === 1 && at().rev === false, "R58i o segundo toque passa ao proximo cartao");
      /* lacuna c1: escondida mostra a dica, a c2 ja vem preenchida */
      const marcas = () => achar(a.$("estCartao"), (e) => cls(e, "est-cl")).map((e) => e.textContent);
      ok(marcas().join("|") === "[A ou B?]" && /no exercício seguinte/.test(texto()), "R58j lacuna c1 escondida mostra a dica e a c2 aparece ja preenchida: " + marcas().join("|"));
      a.$("btnEstVirar").onclick();
      ok(marcas().join("|") === "fixada no ano anterior" && achar(a.$("estCartao"), (e) => cls(e, "est-cl-r")).length === 1 && /justificativa da lacuna/.test(texto()), "R58k revelada, a c1 vira a resposta destacada e aparece a justificativa: " + marcas().join("|"));
      a.$("btnEstVirar").onclick();
      const m2 = marcas().join("|");
      ok(at().i === 2 && m2 === "[…]" && /fixada no ano anterior/.test(texto()), "R58l na segunda unidade e' a c2 que se esconde (sem dica: [...]) e a c1 ja vem preenchida: " + m2);
      /* multipla escolha: tocar numa alternativa revela e marca certo/errado */
      a.estcIr(1);
      const ops = () => achar(a.$("estCartao"), (e) => cls(e, "est-op"));
      ok(ops().length === 3 && at().rev === false, "R58m a multipla escolha mostra tres alternativas para tocar");
      ops()[0].onclick();
      ok(at().rev === true && at().esc === 0 && cls(ops()[0], "est-op-erro") && cls(ops()[1], "est-op-ok"), "R58n tocar numa errada revela: a errada fica vermelha e a certa verde");
      ok(/porque exige objeto direto/.test(texto()), "R58o a justificativa aparece depois de responder");
      /* retomar: fecha no 4o cartao e reabre na mesma pasta */
      a.$("dlgGerEstudo").close();
      a.$("dlgGerCartoes").close();
      a.gerAbrirNoTopico(D, T, { estudar: true });
      ok(at().i === 3, "R58p ao reabrir a pasta o estudo RETOMA de onde parou: " + at().i);
      /* concluir: no ultimo cartao, virar e virar de novo fecha o player */
      a.$("btnEstVirar").onclick(); a.$("btnEstVirar").onclick();
      ok(a.$("dlgGerEstudo").open === false && a.$("dlgGerCartoes").open === true, "R58q terminar a lista fecha o player e devolve a biblioteca");
      a.gerAbrirNoTopico(D, T, { estudar: true });
      ok(at().i === 0, "R58r depois de concluir, o proximo estudo recomeca do primeiro");
      a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();
      /* o botao Estudar na barra dos cartoes conta o que entra */
      a.gerAbrirNoTopico(D, T);
      ok(a.$("btnGerEstudar").hidden === false && /3/.test(a.$("btnGerEstudar").textContent), "R58s o botao 'Estudar' da lista mostra quantas notas entram: " + a.$("btnGerEstudar").textContent);
      a.$("dlgGerCartoes").close();
    }

    /* R59: COBERTURA DE CARTOES — peso x cartoes, por disciplina, topico e ramo (funcao pura) */
    {
      const { a } = MT();
      /* peso: A = 5x5 (topico Contratos, com 2 ramos) + 5x5 (Concessoes); B = 5x1 (Outros): total 55 */
      const texto = [
        "# X | prova: 2027-06-01 | horas: 20",
        "@ Direito Administrativo :: 5",
        "+ Contratos administrativos :: 5",
        "++ Prazos :: 5",
        "++ Sancoes :: 5",
        "+ Concessoes publicas :: 5",
        "@ Portugues :: 5",
        "+ Crase :: 1",
      ].join("\n");
      const plano = a.lerEdital(texto).disciplinas;
      const ch = (d, t) => d + "|" + t;
      const cont = { top: new Map([[ch("Direito Administrativo", "Contratos administrativos"), 80], [ch("Portugues", "Crase"), 4]]),
        ramo: new Map([[ch("Direito Administrativo", "Contratos administrativos"), new Map([["prazos", 80]])]]) };
      const m = a.covMapa(plano, cont, ch);
      const da = m.disciplinas.find((d) => d.nome === "Direito Administrativo"), pt = m.disciplinas.find((d) => d.nome === "Portugues");
      ok(m.total === 84, "R59a o total e' so' o dos topicos do edital: " + m.total);
      ok(Math.abs(da.pesoPct + pt.pesoPct - 100) < 1e-9 && Math.abs(pt.pesoPct - 100 * 5 / 55) < 1e-9, "R59b os pesos sao fatias da mesma prova (25+25+5 = 55): " + da.pesoPct.toFixed(2) + " / " + pt.pesoPct.toFixed(2));
      const conc = da.topicos.find((t) => t.nome === "Concessoes publicas");
      ok(conc.cartoes === 0 && conc.faixa === "vazio", "R59c o topico importante SEM nenhum cartao e' 'vazio' (concessoes)");
      const contr = da.topicos.find((t) => t.nome === "Contratos administrativos");
      const rp = contr.ramos.find((r) => r.ramoId === "prazos"), rs = contr.ramos.find((r) => r.ramoId === "sancoes");
      ok(rp.faixa === "excesso" && rs.cartoes === 0 && rs.faixa === "vazio", "R59d dentro do topico com muito cartao, o ramo com 80 esta em excesso e o ramo sem etiqueta esta vazio: " + rp.faixa + "/" + rs.faixa);
      const crase = pt.topicos[0];
      ok(crase.cartoes === 4 && crase.faixa === "pouco", "R59e abaixo do minimo por topico (5) e' 'pouco' mesmo sendo proporcional ao peso: " + crase.faixa);
      /* folhas: ramos no lugar do topico que os tem; nada conta duas vezes */
      ok(m.folhas.length === 4 && m.folhas.filter((f) => f.tipo === "ramo").length === 2, "R59f as folhas sao os ramos (quando ha) e os topicos sem ramos: " + m.folhas.length);
      ok(Math.abs(m.folhas.reduce((x, f) => x + f.pesoPct, 0) - 100) < 1e-9, "R59g o peso das folhas soma 100%");
      /* manchete: peso sem nenhum cartao */
      const semCartao = 100 * (25 / 55 / 2 + 25 / 55);      /* ramo sancoes (metade de 25) + concessoes (25) */
      ok(Math.abs(m.resumo.pesoSemCartaoPct - semCartao) < 1e-6, "R59h o peso sem cartao e' o de sancoes + concessoes: " + m.resumo.pesoSemCartaoPct.toFixed(2) + " vs " + semCartao.toFixed(2));
      /* onde falta: o mais urgente (peso alto, nada de cartao) na frente */
      ok(m.faltando[0].topico === "Concessoes publicas" && m.faltando.every((f) => f.faixa === "vazio" || f.faixa === "pouco"), "R59i 'onde falta' comeca pelo mais urgente: " + m.faltando.map((f) => f.topico + (f.ramoNome ? ":" + f.ramoNome : "")).join(", "));
      ok(m.sobrando.length === 1 && m.sobrando[0].ramoId === "prazos" && m.sobrando[0].sobra > 0, "R59j 'onde sobra' lista o ramo em excesso");
      /* sem nenhum cartao no edital: tudo vazio, sem dividir por zero */
      const vazio = a.covMapa(plano, { top: new Map(), ramo: new Map() }, ch);
      ok(vazio.total === 0 && vazio.folhas.every((f) => f.faixa === "vazio") && Math.abs(vazio.resumo.pesoSemCartaoPct - 100) < 1e-9, "R59k sem cartao nenhum: tudo vazio e 100% do peso sem cartao");
      /* os minimos sao ajustaveis */
      const alto = a.covMapa(plano, cont, ch, { minTopico: 10 });
      ok(alto.disciplinas.find((d) => d.nome === "Portugues").topicos[0].alvo === 10, "R59l o minimo por topico e' ajustavel (alvo passa a 10)");
      /* topico repetido em duas disciplinas: o cartao nao conta duas vezes no total */
      const dup = a.covMapa([{ nome: "A", peso: 1, topicos: [{ nome: "T", peso: 1 }] }, { nome: "B", peso: 1, topicos: [{ nome: "T", peso: 1 }] }], { top: new Map([["A|T", 6]]), ramo: new Map() }, (d) => "A|T");
      ok(dup.total === 6, "R59m o mesmo topico repetido no plano nao soma os cartoes duas vezes: " + dup.total);
    }
    /* R59n: o PESO da prova vem das QUESTOES do edital quando todas as disciplinas as trazem (e nao do numero de topicos) */
    {
      const { a } = MT();
      const ch = (d, t) => d + "|" + t;
      const vazio = { top: new Map(), ramo: new Map() };
      /* Tecnologia: 20 questoes e 3 topicos; Financas: 10 questoes e 12 topicos. Pela estimativa (estrelas x estrelas) Financas ganharia. */
      const txt = ["# X | prova: 2027-06-01 | horas: 20", "@ Tecnologia :: 20q", "+ T1 :: 3", "+ T2 :: 3", "+ T3 :: 3",
        "@ Financas :: 10q"].concat(Array.from({ length: 12 }, (_, i) => "+ F" + i + " :: 5")).join("\n");
      const plano = a.lerEdital(txt).disciplinas;
      const m = a.covMapa(plano, vazio, ch);
      const tec = m.disciplinas.find((d) => d.nome === "Tecnologia"), fin = m.disciplinas.find((d) => d.nome === "Financas");
      ok(m.base === "questoes" && m.somaAbs === 30 && Math.abs(tec.pesoPct - 100 * 20 / 30) < 1e-9 && Math.abs(fin.pesoPct - 100 * 10 / 30) < 1e-9, "R59n com questoes em todas as disciplinas o peso e' a fatia REAL da prova (20q de 30 = 66,7%): " + tec.pesoPct.toFixed(1) + " / " + fin.pesoPct.toFixed(1) + " (" + m.base + ")");
      ok(tec.topicos.every((t) => Math.abs(t.pesoPct - 100 * 20 / 30 / 3) < 1e-9), "R59o dentro da disciplina a fatia se reparte pelo peso dos topicos");
      ok(Math.abs(m.folhas.reduce((x, f) => x + f.pesoPct, 0) - 100) < 1e-9, "R59p o peso das folhas continua somando 100%");
      /* uma disciplina sem numero: volta para a estimativa, e a tela avisa */
      const mist = a.lerEdital(txt.replace("@ Financas :: 10q", "@ Financas :: 4")).disciplinas;
      ok(a.covMapa(mist, vazio, ch).base === "estimado", "R59q basta UMA disciplina sem numero de questoes para a base voltar a ser 'estimado'");
      /* 2a fase: so' os topicos marcados, com o peso dela */
      const f2 = ["# X | prova: 2026-12-20 | horas: 20", "# fase 2: Disc | prova: 2027-01-10 | horas: 20", "@ A :: 5", "+ A1 :: 5 :: motivo !d", "+ A2 :: 5", "@ B :: 5", "+ B1 :: 5"].join("\n");
      const pf = a.lerEdital(f2).disciplinas;
      const m2 = a.covMapa(pf, vazio, ch, { fase: 2 });
      ok(m2.base === "fase2" && m2.disciplinas.length === 1 && m2.disciplinas[0].nome === "A" && m2.folhas.length === 1 && Math.abs(m2.folhas[0].pesoPct - 100) < 1e-9, "R59r na 2a fase so' contam os topicos da discursiva (disciplina B, sem topico dela, sai): " + m2.disciplinas.map((d) => d.nome).join(","));
      const m1 = a.covMapa(pf, vazio, ch, { fase: 1 });
      ok(m1.folhas.length === 3 && m1.disciplinas[0].topicos[0].fase2 === true && m1.disciplinas[0].topicos[1].fase2 === false, "R59s na 1a fase entram todos, e o topico da discursiva fica marcado");
      /* as horas usam a mesma fatia exata */
      const ed = a.edCriar("Exato", txt);
      a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
      const pl = a.horDoAberto().plano;
      const h = a.horMapa(pl, [], {});
      ok(h.disciplinas[0].nome === "Tecnologia" && Math.abs(h.disciplinas[0].pesoPct - 100 * 20 / 30) < 1.0, "R59t nas horas por assunto a disciplina de maior peso real tambem vem primeiro: " + h.disciplinas.map((d) => d.nome + "=" + d.pesoPct.toFixed(1)).join(", "));
    }
    /* R60: a tela da cobertura */
    {
      const { a } = MT();
      const D = "Direito Administrativo";
      a.matGravarCartoes(a.matChave(D, "Contratos administrativos"), Array.from({ length: 6 }, (_, i) => "Pergunta " + i + "? :: Resposta " + i + " zz" + i).join("\n"), { disciplina: D, topico: "Contratos administrativos" });
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["cov-tira", "cov-seg", "cov-f-vazio", "cov-f-pouco", "cov-f-ok", "cov-f-excesso", "cov-manchete", "cov-disc", "cov-det", "cov-item"].every((c) => html.indexOf("." + c) >= 0) && /dialog\.cov-dlg\[open\]/.test(html), "R60a as classes da tela de cobertura tem CSS (e a janela tem a regra [open])");
      a.gerAbrir();
      a.$("btnGerCobertura").onclick();
      ok(a.$("dlgCobertura").open === true && a.$("covEdital").children.length >= 1, "R60b o botao da biblioteca abre a cobertura, com o seletor de edital");
      const txt = () => achar(a.$("covCorpo"), () => true).map((e) => e.textContent || "").join(" ");
      const tiras = achar(a.$("covCorpo"), (e) => cls(e, "cov-tira"));
      ok(tiras.length >= 1 && /do peso da prova está sem nenhum cartão/.test(a.$("covCorpo").textContent), "R60c aparece a manchete e uma faixa por disciplina");
      const disc = achar(a.$("covCorpo"), (e) => cls(e, "cov-disc"));
      const pesos = disc.map((d) => Number(((/vale ([\d,]+)% da prova/.exec(d.textContent) || [])[1] || "").replace(",", ".")));
      ok(pesos.length >= 1 && pesos.every((p, i) => !i || pesos[i - 1] >= p), "R60d as disciplinas vem na ordem do PESO: " + pesos.join(","));
      const cab = achar(disc[0], (e) => cls(e, "cov-disc-cab"))[0];
      const det = achar(disc[0], (e) => cls(e, "cov-det"))[0];
      ok(det.hidden === true, "R60e os topicos comecam recolhidos");
      cab.onclick();
      ok(det.hidden === false, "R60f clicar na disciplina abre os topicos");
      a.$("covMinTop").value = "9"; a.$("covMinTop").onchange();
      ok(a.covMinimos().minTopico === 9 && a.lojaLer(a.COV_CHAVE_MIN) !== null, "R60g o minimo por topico escolhido fica lembrado");
      a.$("btnCovX").onclick();
      ok(a.$("dlgCobertura").open === false, "R60h o X fecha a cobertura");
      a.$("dlgGerCartoes").close();
    }

    /* R61: "criar mais cartoes deste topico" leva a BANCADA, com o topico como alvo (prompt pronto, salvar direto nele) */
    {
      const { a } = MT();
      const D = "Direito Financeiro", T = "Concessoes R61";
      const ch = a.matChave(D, T);
      a.matGravarCartoes(ch, "Pergunta existente? :: resposta existente zz1", { disciplina: D, topico: T });
      a.$("editor").value = "Pergunta nova um? :: Resposta nova um zzA\nPergunta existente? :: resposta existente zz1";
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["banc-alvo", "banc-alvo-tit", "banc-alvo-sub", "banc-alvo-passos", "banc-alvo-p", "banc-alvo-prompt", "banc-alvo-fim"].every((c) => html.indexOf("." + c) >= 0), "R61a as classes do alvo da bancada tem CSS");
      a.bancAlvoDefinir(D, T);
      ok(a.modoAtual === "cartoes" && a.$("bancAlvoBox").hidden === false && /Concessoes R61/.test(a.$("bancAlvoNome").textContent) && /1 cartão/.test(a.$("bancAlvoSub").textContent), "R61b leva a bancada e mostra o alvo e quantos cartoes ele ja tem: " + a.$("bancAlvoSub").textContent);
      ok(JSON.parse(a.lojaLer(a.BANC_ALVO_CHAVE)).topico === T, "R61c o alvo fica lembrado");
      a.bancAlvoPrompt();
      const pr = a.$("bancAlvoPromptTxt").value;
      ok(/Concessoes R61/.test(pr) && /Pergunta existente\?/.test(pr) && a.$("bancAlvoPromptVer").hidden === false, "R61d o prompt traz o topico e os cartoes que ele JA tem (para a IA nao repetir)");
      /* salvar: grava os cartoes da bancada no topico, sem duplicar o que ja existe, com recibo e desfazer */
      const salvando = a.bancAlvoSalvar();
      await new Promise((r) => setImmediate(r)); a.uiModalResponder(true);
      await new Promise((r) => setImmediate(r)); a.uiModalResponder("ok");
      await salvando;
      const salvo = a.matResumosAtual()[ch].cartoes;
      ok(/Pergunta nova um/.test(salvo) && (salvo.match(/Pergunta existente/g) || []).length === 1, "R61e salvar grava o cartao novo no topico e NAO duplica o que ja existia: " + salvo.replace(/\n/g, " | "));
      ok(a.$("btnBancAlvoDesfazer").hidden === false, "R61f depois de salvar aparece o desfazer");
      a.bancAlvoSair();
      ok(a.$("bancAlvoBox").hidden === true && a.lojaLer(a.BANC_ALVO_CHAVE) === null, "R61g sair do topico esconde o alvo e esquece a escolha");
    }

    /* R62: HORAS POR ASSUNTO — estudo novo x revisao por disciplina, topico e ramo (funcao pura sobre o plano e o diario) */
    {
      const { a, ed } = MT();
      a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
      const { plano } = a.horDoAberto();
      const lei = plano.itens.find((i) => i.nome === "Lei 14.133"), conv = plano.itens.find((i) => i.nome === "Convênios"), rec = plano.itens.find((i) => i.nome === "Receita Pública");
      const rid = lei.ramos.map((r) => r.id);
      const dia = (d, c, ac, m, rm) => ({ d, c, a: ac, m, rm: rm ? rm.map((id) => ({ id })) : undefined });
      const diario = [
        dia("2026-09-01", lei.chave, "feito", 90, [rid[0]]),                 /* so' o ramo 1 */
        dia("2026-09-02", lei.chave, "feito", 60, [rid[0], rid[1]]),        /* dividido pelos pesos: 5 e 3 */
        dia("2026-09-03", conv.chave, "revisado", 30),
        dia("2026-09-04", rec.chave, "revisado", 100),
        dia("2026-09-05", rec.chave, "feito", 30),
        dia("2026-09-06", rec.chave, "pendente", 500),                       /* pendente nao conta */
        dia("2026-09-07", lei.chave, "feito", 0),                            /* sem minutos: avisado, nao somado */
        dia("2026-09-08", "outro>topico", "feito", 45),                      /* de outro edital: fora */
        dia("2020-01-01", conv.chave, "feito", 999),                         /* antigo: so' entra sem periodo */
      ];
      const m = a.horMapa(plano, diario, { desde: "2026-01-01" });
      const dl = m.disciplinas.find((d) => d.nome === "Licitações"), df = m.disciplinas.find((d) => d.nome === "Direito Financeiro");
      ok(dl.estudoMin === 150 && dl.revisaoMin === 30 && df.estudoMin === 30 && df.revisaoMin === 100, "R62a estudo e revisao separados por disciplina: " + [dl.estudoMin, dl.revisaoMin, df.estudoMin, df.revisaoMin].join("/"));
      ok(m.semMinutos === 1 && m.fora === 1, "R62b registro sem minutos e registro de outro edital ficam de fora (e sao contados): " + m.semMinutos + "/" + m.fora);
      const tl = dl.topicos.find((x) => x.nome === "Lei 14.133");
      const r0 = tl.ramos.find((r) => r.id === rid[0]), r1 = tl.ramos.find((r) => r.id === rid[1]), r2 = tl.ramos.find((r) => r.id === rid[2]);
      ok(Math.abs(r0.estudoMin - (90 + 60 * 5 / 8)) < 1e-9 && Math.abs(r1.estudoMin - 60 * 3 / 8) < 1e-9 && r2.estudoMin === 0, "R62c as horas vao para o RAMO: o registro de dois ramos se divide pelo peso deles: " + r0.estudoMin + "/" + r1.estudoMin + "/" + r2.estudoMin);
      ok(Math.abs(r0.estudoMin + r1.estudoMin + r2.estudoMin - tl.estudoMin) < 1e-9, "R62d a soma dos ramos fecha com a do topico");
      ok(a.horMapa(plano, diario, {}).disciplinas.find((d) => d.nome === "Licitações").revisaoMin === 30 && a.horMapa(plano, diario, {}).total.estudoMin === 150 + 30 + 999, "R62e sem periodo entra tudo (inclusive o antigo)");
      ok(m.disciplinas[0].nome === "Licitações" && m.disciplinas.every((d, i) => !i || m.disciplinas[i - 1].pesoPct >= d.pesoPct), "R62f as disciplinas vem na ordem do PESO");
      ok(df.alerta === true && dl.alerta === false, "R62g alerta so' quando >= 2h, mais da metade e' revisao e ainda ha assunto por cumprir (Direito Financeiro 77%): " + df.revisaoPct.toFixed(2));
      ok(dl.unidades === 4 && dl.feitas === 0 && df.unidades === 1, "R62h assuntos = ramos (quando ha) ou o proprio topico: " + dl.unidades + "/" + df.unidades);
      /* corte: fracao do planejado da disciplina, com e sem folga */
      const pl = JSON.parse(JSON.stringify({ x: 1 })); pl.x = 0;
      const comBloco = Object.assign({}, plano, { blocos: [{ nome: "Bloco A", disciplinas: ["Direito Financeiro"], minPct: 50, abaixo: true }] });
      const mb = a.horMapa(comBloco, diario, {});
      const dfb = mb.disciplinas.find((d) => d.nome === "Direito Financeiro");
      ok(dfb.cortePct === 50 && Math.abs(dfb.seguroPct - 62.5) < 1e-9 && dfb.estado === "abaixo" && dfb.bloco.abaixo === true, "R62i (19.213.0) o corte fica na regua da COBERTURA: 50% dos assuntos, e com folga de 25%: " + dfb.cortePct + " / " + dfb.seguroPct + " / " + dfb.estado);
      ok(dl.cortePct === null && dl.estado === null && a.horTexto(750) === "12h30" && a.horTexto(45) === "45min" && a.horTexto(120) === "2h", "R62j sem bloco nao ha linha de corte; formato das horas");
      const vazio = a.horMapa(plano, [], {});
      ok(vazio.total.totalMin === 0 && vazio.disciplinas.every((d) => d.alerta === false && d.revisaoPct === 0), "R62k sem registro nenhum: tudo zero, sem alerta e sem dividir por zero");
    }
    /* R63: a tela das horas por assunto */
    {
      const { a, ed } = MT();
      a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
      const { plano } = a.horDoAberto();
      const lei = plano.itens.find((i) => i.nome === "Lei 14.133"), rec = plano.itens.find((i) => i.nome === "Receita Pública");
      const hoje = new Date(); const p2 = (n) => String(n).padStart(2, "0");
      const iso = hoje.getFullYear() + "-" + p2(hoje.getMonth() + 1) + "-" + p2(hoje.getDate());
      a.edDiarioDefinir([{ d: iso, c: lei.chave, a: "feito", m: 90, rm: [{ id: lei.ramos[0].id }], cc: "ISS Caruaru" }, { d: iso, c: rec.chave, a: "revisado", m: 150, cc: "ISS Caruaru" }, { d: iso, c: rec.chave, a: "feito", m: 30, cc: "ISS Caruaru" }]);
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["hor-graf", "hor-col", "hor-est", "hor-rev", "hor-cob", "hor-corte", "hor-seguro", "hor-tira", "hor-diag", "hor-det", "hor-alerta"].every((c) => html.indexOf("." + c) >= 0) && /dialog\.hor-dlg\[open\]/.test(html), "R63a as classes do grafico tem CSS (e a janela tem a regra [open])");
      a.$("btnEdHoras").onclick();
      ok(a.$("dlgHoras").open === true, "R63b o botao do edital abre as horas por assunto");
      const cols = achar(a.$("horCorpo"), (e) => cls(e, "hor-col"));
      ok(cols.length === 2 && /Licitações/.test(cols[0].textContent), "R63c uma coluna por disciplina, a de maior peso a esquerda: " + cols.map((c) => c.textContent.slice(0, 20)).join("|"));
      const est = achar(cols[0], (e) => cls(e, "hor-est"))[0], rev = achar(cols[1], (e) => cls(e, "hor-rev"))[0];
      const est1 = achar(cols[1], (e) => cls(e, "hor-est"))[0];
      ok(/%$/.test(est.style.width) && parseFloat(est.style.width) > 0 && parseFloat(rev.style.width) > 0 && Math.abs(parseFloat(est1.style.width) + parseFloat(rev.style.width) - 100) < 0.01 && achar(cols[0], (e) => cls(e, "hor-cob")).length === 1, "R63d (19.213.0) a barra e' a cobertura; estudo novo e revisao vao na tira das horas, repartindo o total: " + est.style.width + " / " + rev.style.width);
      ok(achar(cols[0], (e) => cls(e, "hor-area")).length === 1 && achar(cols, (e) => cls(e, "hor-area")).every((x) => x.style.height === achar(cols[0], (e) => cls(e, "hor-area"))[0].style.height), "R63d2 todas as trilhas tem a MESMA altura (os rotulos ficam alinhados no mesmo topo)");
      ok(achar(cols[1], (e) => cls(e, "hor-alerta"))[0].textContent.length > 0 && achar(cols[0], (e) => cls(e, "hor-alerta"))[0].textContent === "", "R63e a disciplina que so' revisou mostra o alerta (as outras deixam a linha vazia, alinhada)");
      ok(!/corte do bloco/.test(a.$("horCorpo").textContent), "R63e2 sem bloco com minimo, a legenda NAO mostra as linhas de corte");
      cols[0].onclick();
      ok(achar(a.$("horCorpo"), (e) => cls(e, "hor-det")).length === 1 && achar(a.$("horCorpo"), (e) => cls(e, "hor-ramo")).length >= 3, "R63f clicar na coluna abre os topicos e ramos");
      const btsDet = achar(a.$("horCorpo"), (e) => cls(e, "hor-det")).length ? achar(achar(a.$("horCorpo"), (e) => cls(e, "hor-det"))[0], (e) => e.tag === "button") : [];
      /* R63f2 — os mesmos 5 materiais e o mesmo "⋮" da Agenda da semana (edRecursosDoTopico/edMontarStatusEMenu):
       * "Lei 14.133" (5 cartões) mostra a etiqueta "5 cartões"; "Convênios" (nada ainda) mostra "começar". */
      ok(btsDet.some((b) => /5 cart(õ|o)es/.test(b.textContent)) && btsDet.some((b) => /come[cç]ar/i.test(b.textContent)) && btsDet.some((b) => /cobertura de cartões/.test(b.textContent)), "R63f2 o detalhe liga aos cartoes: '5 cartões' no topico que tem, 'começar' no que nao tem, e ver a cobertura: " + btsDet.map((b) => b.textContent).join(" | "));
      btsDet.find((b) => /5 cart(õ|o)es/.test(b.textContent)).onclick();
      ok(a.$("dlgGerEstudo").open === true && a.$("dlgHoras").open === false, "R63f3 a etiqueta '5 cartões' abre o player dos cartoes dele e fecha as horas por assunto");
      a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();
      /* R63f2b — T1: "📚 materiais" do tópico abre a FICHA (o que falta oferece criar) e fecha as horas */
      const fichaItens = () => { const acc = []; const an = (x) => Array.from(x.children || []).forEach((f) => { if (/(^| )mat-ficha-item( |$)/.test(f.className || "")) acc.push(f); an(f); }); an(a.$("matFichaLista")); return acc; };
      const fichaItem = (slot) => fichaItens().find((x) => new RegExp("slot-" + slot).test(x.className));
      const fichaBts = (el) => { const acc = []; const an = (x) => Array.from(x.children || []).forEach((f) => { if (typeof f.onclick === "function") acc.push(f); an(f); }); an(el); return acc; };
      a.$("btnEdHoras").onclick(); cols[0].onclick();
      const linhaConvenios = achar(a.$("horCorpo"), (e) => cls(e, "hor-top")).find((e) => /Convênios/.test(e.textContent));
      ok(!!linhaConvenios, "R63f2b achou a linha do tópico Convênios");
      const matConvenios = achar(linhaConvenios, (e) => cls(e, "ed-materiais"))[0];
      ok(!!matConvenios && !achar(linhaConvenios, (e) => cls(e, "ed-mais")).length, "R63f2b2 achou o '📚 materiais' do tópico Convênios (e nao ha mais '⋮')");
      matConvenios.onclick({ stopPropagation() {} });
      ok(a.$("dlgHoras").open === false && a.$("dlgMatFicha").open === true && a.$("matFichaTit").textContent === "Convênios"
         && /falta/.test(fichaItem("cartoes").className) && fichaBts(fichaItem("cartoes")).some((b) => /criar cart(õ|o)es/i.test(b.textContent)),
         "R63f2c a ficha do tópico sem cartão oferece 'Criar cartões' (e as horas fecham)");
      a.$("dlgMatFicha").close();
      /* R63f2c2 — ao lado do "+ resumo", o "🤖 resumo pela IA" (o mesmo pedido da ficha), com os ramos do plano */
      a.$("btnEdHoras").onclick(); cols[0].onclick();
      const linhaLei = achar(a.$("horCorpo"), (e) => cls(e, "hor-top")).find((e) => /Lei 14\.133/.test(e.textContent));
      const chipsDoc = achar(linhaLei, (e) => cls(e, "ed-st-doc") || cls(e, "ed-st-ia"));
      ok(chipsDoc.length === 2 && /ed-st-falta/.test(chipsDoc[0].className) && /ed-st-ia/.test(chipsDoc[1].className) && chipsDoc[1].textContent === a.t("ed_st_resumo_ia") && chipsDoc[1].title === a.t("ria_btn_ficha_tip"),
         "R63f2c2 sem resumo: '+ resumo' e, ao lado, '🤖 resumo pela IA': " + chipsDoc.map((b) => b.textContent).join(" | "));
      chipsDoc[1].onclick({ stopPropagation() {} });
      ok(a.$("dlgResIA").open === true && /Lei 14\.133/.test(a.$("resIATit").textContent) && /Modalidades/.test(a.$("resIARamos").textContent) && /Contratos/.test(a.$("resIARamos").textContent),
         "R63f2c3 o chip abre o pedido do resumo À IA com os ramos do tópico: " + a.$("resIARamos").textContent.slice(0, 80));
      a.$("dlgResIA").close();
      /* com resumo, o chip da IA some (a ficha continua tendo o 'Pedir à IA') */
      a.matGravar(a.matChaveViva("Licitações", "Lei 14.133"), "Resumo.", { disciplina: "Licitações", topico: "Lei 14.133" });
      a.$("btnEdHoras").onclick(); cols[0].onclick();
      const linhaLei2 = achar(a.$("horCorpo"), (e) => cls(e, "hor-top")).find((e) => /Lei 14\.133/.test(e.textContent));
      ok(achar(linhaLei2, (e) => cls(e, "ed-st-ia")).length === 0 && achar(linhaLei2, (e) => cls(e, "ed-st-doc")).length === 1 && !/ed-st-falta/.test(achar(linhaLei2, (e) => cls(e, "ed-st-doc"))[0].className), "R63f2c4 com resumo, so' o chip 'resumo' (sem o da IA)");
      a.matApagar ? a.matApagar(a.matChaveViva("Licitações", "Lei 14.133")) : null;
      /* fora da ficha (Material de estudo, diário): os ramos vêm do plano do edital aberto */
      a.$("dlgHoras").open && a.$("dlgHoras").close();
      a.riaAbrirDoTopico("Licitações", "Lei 14.133");
      ok(a.$("dlgResIA").open === true && /Fase preparatória/.test(a.$("resIARamos").textContent), "R63f2c5 aberto de fora da ficha, o pedido acha os ramos do topico no plano");
      a.$("dlgResIA").close();
      a.riaAbrirDoTopico("Licitações", "Convênios");
      ok(a.$("dlgResIA").open === true && /Convênios/.test(a.$("resIATit").textContent), "R63f2c6 topico sem ramos tambem abre (pedido so' do geral)");
      a.$("dlgResIA").close();

      /* R63f2d-h — o botão da linha do RAMO abre a mesma ficha JÁ no ramo: cartões com a contagem REAL do ramo
       * (etiqueta ram_modalidades: 1, não os 5 do tópico) e questões ligadas a ele */
      a.$("btnEdHoras").onclick(); cols[0].onclick();
      const linhaModalidades = achar(a.$("horCorpo"), (e) => cls(e, "hor-ramo")).find((e) => /Modalidades/.test(e.textContent));
      ok(!!linhaModalidades, "R63f2d achou a linha do ramo Modalidades");
      const matModalidades = achar(linhaModalidades, (e) => cls(e, "ed-materiais"))[0];
      ok(!!matModalidades, "R63f2d2 achou o botao de materiais do ramo Modalidades");
      matModalidades.onclick({ stopPropagation() {} });
      ok(a.$("dlgHoras").open === false && a.matFichaEscopoAtual() === "modalidades" && /1 deste ramo \(o tópico tem 5\)/.test(fichaItem("cartoes").textContent) && a.$("matFichaEscopo").children.length >= 4,
         "R63f2e a ficha do ramo usa a contagem REAL do ramo (1), não a do tópico inteiro (5): " + fichaItem("cartoes").textContent);
      fichaBts(fichaItem("cartoes")).find((b) => b.textContent === a.t("mat_ficha_estudar")).onclick();
      ok(a.$("dlgGerEstudo").open === true && a.$("dlgMatFicha").open === false, "R63f2f 'Estudar' os cartões do ramo abre o player e fecha a ficha");
      a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();

      a.$("btnEdHoras").onclick(); cols[0].onclick();
      const linhaModalidades2 = achar(a.$("horCorpo"), (e) => cls(e, "hor-ramo")).find((e) => /Modalidades/.test(e.textContent));
      achar(linhaModalidades2, (e) => cls(e, "ed-materiais"))[0].onclick({ stopPropagation() {} });
      const itemQst = fichaBts(fichaItem("questoes")).find((b) => /criar quest/i.test(b.textContent));
      ok(!!itemQst && /falta/.test(fichaItem("questoes").className), "R63f2g o ramo sem questões ligadas oferece 'Criar questões'");
      /* Q2 — sem a pergunta "tópico inteiro?": abre a criação já ligada ao ramo */
      itemQst.onclick({ stopPropagation() {} });
      ok(a.$("dlgMatFicha").open === false && a.$("dlgQsCriar").open === true && /ramo «Modalidades»/.test(a.$("qsCriarDe").textContent), "R63f2h criar questões na ficha do ramo abre a criação JÁ ligada ao ramo, sem perguntar: " + a.$("qsCriarDe").textContent);
      a.$("dlgQsCriar").close();

      a.$("btnHorX").onclick();
      a.$("btnEdHoras").onclick(); achar(a.$("horCorpo"), (e) => cls(e, "hor-col"))[0].onclick();
      const bts2 = achar(achar(a.$("horCorpo"), (e) => cls(e, "hor-det"))[0], (e) => e.tag === "button");
      bts2.find((b) => /cobertura de cartões/.test(b.textContent)).onclick();
      ok(a.$("dlgCobertura").open === true && a.covDiscAbertaAtual() === "Licitações" && a.$("dlgHoras").open === false, "R63f4 'ver a cobertura' abre a cobertura JA na disciplina");
      a.$("btnCovX").onclick(); a.$("btnEdHoras").onclick(); achar(a.$("horCorpo"), (e) => cls(e, "hor-col"))[0].onclick();
      a.$("horPeriodo").value = "7"; a.$("horPeriodo").onchange();
      ok(achar(a.$("horCorpo"), (e) => cls(e, "hor-col")).length === 2, "R63g o filtro de periodo repinta");
      a.$("btnHorX").onclick();
      ok(a.$("dlgHoras").open === false, "R63h o X fecha");

      /* R63i — (19.103.0) TELA CHEIA, como o Domínio: começa cheia, alterna e lembra entre aberturas; no celular o botão
       * some (lá a janela já ocupa a tela) */
      const html2 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(/@media \(max-width:760px\)\{\.hor-grande-btn\{display:none\}\}/.test(html2) && /#dlgHoras\.hor-cheia\[open\]\{width:100vw/.test(html2), "R63i1 a tela cheia tem CSS e o botao some no celular");
      a.$("btnEdHoras").onclick();
      ok(a.horGrandeAtual() === true && a.$("dlgHoras").classList.contains("hor-cheia") === true && a.$("btnHorGrande").textContent === a.t("dom_cheia_sair"), "R63i2 comeca em tela cheia (o padrao)");
      a.horTrocarGrande();
      ok(a.horGrandeAtual() === false && a.$("dlgHoras").classList.contains("hor-cheia") === false, "R63i3 alternar sai da tela cheia");
      a.$("btnHorX").onclick();
      a.$("btnEdHoras").onclick();
      ok(a.horGrandeAtual() === false && a.$("dlgHoras").classList.contains("hor-cheia") === false, "R63i4 reabrir lembra a preferencia (localStorage)");
      a.horTrocarGrande();
      a.$("btnHorX").onclick();
      ok(a.horGrandeAtual() === true, "R63i5 alternar de volta liga");
    }

    /* R64: o AGENDADOR (De novo · Dificil · Bom · Facil) — funcoes puras */
    {
      const { a } = MT();
      const T0 = new Date(2026, 8, 26, 10, 0, 0).getTime(), MIN = 60000, DIA = 86400000;
      const g1 = a.agdResponder(null, 3, T0);
      ok(g1.s === "learn" && g1.st === 1 && g1.due === T0 + 10 * MIN, "R64a cartao novo + Bom: vai para o 2o passo (10 min)");
      const g2 = a.agdResponder(g1, 3, T0 + 10 * MIN);
      ok(g2.s === "review" && g2.iv === 1 && g2.due === T0 + 10 * MIN + DIA, "R64b Bom no ultimo passo: forma-se em 1 dia");
      ok(a.agdResponder(null, 1, T0).due === T0 + MIN && a.agdResponder(null, 2, T0).due === T0 + MIN, "R64c novo + De novo ou Dificil: volta em 1 min");
      const fa = a.agdResponder(null, 4, T0);
      ok(fa.s === "review" && fa.iv === 4, "R64d novo + Facil: forma-se direto em 4 dias");
      const rev = (iv, ez) => ({ s: "review", st: 0, iv, ez: ez || 2.5, due: T0, n: 3, l: 0 });
      const iv = (r, n) => a.agdResponder(r, n, T0).iv;
      ok(iv(rev(1), 2) === 2 && iv(rev(1), 3) === 3 && iv(rev(1), 4) === 4, "R64e revisao de 1 dia: Dificil 2, Bom 3, Facil 4 (sempre crescendo)");
      ok(iv(rev(10), 2) === 12 && iv(rev(10), 3) === 25 && iv(rev(10), 4) === 33, "R64f revisao de 10 dias: Dificil 12, Bom 25 (x2,5), Facil 33 (x2,5 x1,3)");
      const lapso = a.agdResponder(rev(10), 1, T0);
      ok(lapso.s === "relearn" && lapso.l === 1 && Math.abs(lapso.ez - 2.3) < 1e-9 && lapso.due === T0 + 10 * MIN, "R64g De novo numa revisao e' um LAPSO: reaprende em 10 min e a facilidade cai 0,20");
      const volta = a.agdResponder(lapso, 3, T0);
      ok(volta.s === "review" && volta.iv === 1, "R64h ao acertar o reaprendizado, volta como revisao de 1 dia");
      let r = rev(5); for (let k = 0; k < 30; k++) r = Object.assign({}, a.agdResponder(r, 1, T0), { s: "review", iv: 5 });
      ok(Math.abs(r.ez - 1.3) < 1e-9, "R64i a facilidade nunca passa de 1,3 para baixo: " + r.ez);
      ok(a.agdResponder(rev(10), 4, T0).ez > 2.5 && a.agdResponder(rev(10), 2, T0).ez < 2.5 && a.agdResponder(rev(10), 3, T0).ez === 2.5, "R64j Facil sobe a facilidade, Dificil desce, Bom mantem");
      const prev = a.agdPrevisao(rev(10), T0);
      ok(prev.length === 4 && prev[0] === 10 * MIN && prev[1] === 12 * DIA && prev[2] === 25 * DIA && prev[3] === 33 * DIA, "R64k a previsao dos 4 botoes bate com o que cada nota faria");
      const orig = rev(10); a.agdResponder(orig, 3, T0);
      ok(orig.iv === 10 && orig.n === 3, "R64l responder NAO altera o registro de entrada");
      const fmt = (ms) => a.agdFormatar(ms);
      ok(fmt(30000) === "<1min" && fmt(10 * MIN) === "10min" && fmt(3 * 60 * MIN) === "3h" && fmt(3 * DIA) === "3d" && fmt(45 * DIA) === "1,5mes" && fmt(400 * DIA) === "1,1a", "R64m formato dos intervalos: " + [fmt(30000), fmt(10 * MIN), fmt(3 * 60 * MIN), fmt(3 * DIA), fmt(45 * DIA), fmt(400 * DIA)].join(" "));
      /* a fila */
      const us = ["u1", "u2", "u3", "u4", "u5", "u6"].map((id) => ({ id }));
      const regs = {
        u1: { s: "review", iv: 3, ez: 2.5, due: T0 - DIA },
        u2: { s: "review", iv: 3, ez: 2.5, due: T0 + 2 * DIA },
        u3: { s: "learn", st: 0, iv: 0, ez: 2.5, due: T0 - MIN },
        u4: { s: "learn", st: 1, iv: 0, ez: 2.5, due: T0 + 5 * MIN },
      };
      const f0 = a.agdFila(us, regs, { novos: 0 }, T0, { novosDia: 1 });
      ok(f0.proxima.id === "u3" && f0.conta.novos === 1 && f0.conta.aprender === 2 && f0.conta.revisar === 1, "R64n a fila comeca pelo aprendizado vencido; conta: 1 novo (limite do dia), 2 aprendendo, 1 revisao: " + JSON.stringify(f0.conta));
      const r2 = Object.assign({}, regs, { u3: { s: "review", iv: 1, ez: 2.5, due: T0 + DIA } });
      ok(a.agdFila(us, r2, { novos: 0 }, T0, { novosDia: 1 }).proxima.id === "u1", "R64o depois vem a revisao do dia");
      const r3 = Object.assign({}, r2, { u1: { s: "review", iv: 3, ez: 2.5, due: T0 + 3 * DIA } });
      ok(a.agdFila(us, r3, { novos: 0 }, T0, { novosDia: 1 }).proxima.id === "u5", "R64p depois os cartoes novos");
      const f3 = a.agdFila(us, r3, { novos: 1 }, T0, { novosDia: 1 });
      ok(f3.proxima.id === "u4" && f3.conta.novos === 0, "R64q com o limite de novos do dia esgotado, so' sobra o aprendizado que vence em breve (u4, 5 min)");
      const r4 = Object.assign({}, r3, { u4: { s: "learn", st: 1, iv: 0, ez: 2.5, due: T0 + 60 * MIN } });
      const f4 = a.agdFila(us, r4, { novos: 1 }, T0, { novosDia: 1 });
      ok(f4.proxima === null && f4.quando !== null && f4.quando <= T0 + 60 * MIN, "R64r nada mais agora: proxima nula e diz QUANDO volta o proximo");
      const muitos = Array.from({ length: 25 }, (_, i) => ({ id: "n" + i }));
      ok(a.agdFila(muitos, {}, { novos: 5 }, T0, {}).conta.novos === 15 && a.agdFila(muitos, {}, { novos: 0 }, T0, {}).conta.novos === 20, "R64s o limite padrao e' 20 novos por dia, descontando os ja vistos hoje");
      /* FASE 0: o historico recente de cada cartao (ultimas 8 notas) e a hora da ultima resposta */
      let hh = null; const notas = [3, 3, 1, 3, 2, 3, 3, 4, 3, 1];
      notas.forEach((n, k) => { hh = a.agdResponder(hh, n, T0 + k * MIN); });
      ok(JSON.stringify(hh.h) === JSON.stringify(notas.slice(-8)) && hh.h.length === 8, "R64u guarda as ULTIMAS 8 notas, da mais antiga a mais nova: " + hh.h.join(","));
      ok(hh.t === T0 + 9 * MIN && hh.n === 10, "R64v guarda a hora da ultima resposta");
      const um = a.agdResponder(null, 3, T0);
      ok(JSON.stringify(um.h) === "[3]" && um.t === T0, "R64w o primeiro cartao ja nasce com historico de 1 nota");
      const antigo = { s: "review", st: 0, iv: 5, ez: 2.5, due: T0, n: 4, l: 1 };
      const dep = a.agdResponder(antigo, 2, T0);
      ok(JSON.stringify(dep.h) === "[2]" && antigo.h === undefined, "R64x registro anterior a 17.27.0 (sem historico) recomeça o historico sem quebrar, e a entrada nao muda");
      ok(a.agdPrevisao(hh, T0).length === 4 && hh.h.length === 8, "R64y a previsao dos botoes nao mexe no historico");
      ok(a.agdFimDoDia(T0) > T0 && a.agdFimDoDia(T0) - T0 < DIA && new Date(a.agdFimDoDia(T0)).getHours() === 23, "R64t revisao vence no DIA marcado (ate' o fim do dia local)");
    }
    /* R65: o player no modo AGENDADO */
    {
      const { a } = MT();
      const D = "Direito Financeiro", T = "Agenda R65";
      a.matGravarCartoes(a.matChave(D, T), ["Pergunta um? :: Resposta um zz1", "Pergunta dois? :: Resposta dois zz2", "Pergunta tres? :: Resposta tres zz3"].join("\n"), { disciplina: D, topico: T });
      a.estcModoForcar("agendado");
      a.gerAbrirNoTopico(D, T, { estudar: true });
      const notaTxt = (n) => achar(a.$("btnEstNota" + n), () => true).map((e) => e.textContent).join("|");
      ok(a.estcModoAtual() === "agendado" && a.estcFilaAtual().conta.novos === 3 && a.$("estNotas").hidden === true && a.$("btnEstVirar").hidden === false && a.$("estNav").hidden === true && a.$("estContagem").hidden === false, "R65a abre no modo agendado: 3 novos, so' 'mostrar resposta' e os contadores");
      const cn = () => achar(a.$("estContagem"), (e) => /est-cn /.test(e.className + " ")).map((e) => e.textContent).join("/");
      ok(cn() === "3/0/0" && achar(a.$("estContagem"), (e) => cls(e, "est-cn-atual"))[0].textContent === "3", "R65b contadores novos/aprendendo/revisao, com o da vez sublinhado: " + cn());
      a.$("btnEstVirar").onclick();
      ok(a.$("estNotas").hidden === false && a.$("btnEstVirar").hidden === true, "R65c depois de mostrar a resposta aparecem as 4 notas no lugar do botao");
      ok(/1min/.test(notaTxt(1)) && /1min/.test(notaTxt(2)) && /10min/.test(notaTxt(3)) && /4d/.test(notaTxt(4)) && /De novo/.test(notaTxt(1)) && /Bom/.test(notaTxt(3)), "R65d cada nota mostra o intervalo previsto: " + [1, 2, 3, 4].map(notaTxt).join(" ; "));
      const id1 = a.estcAtual().un[a.estcAtual().i].id;
      a.$("btnEstNota3").onclick();
      const reg1 = a.estcRegsAtual()[id1];
      ok(reg1 && reg1.s === "learn" && reg1.st === 1 && JSON.parse(a.lojaLer(a.ESTC_CH_REGS))[id1].st === 1, "R65e responder grava o registro do cartao (e no armazenamento do navegador)");
      ok(cn() === "2/1/0" && a.estcAtual().rev === false && a.estcAtual().un[a.estcAtual().i].id !== id1, "R65f passa a um cartao NOVO (o aprendizado so' vence em 10 min): " + cn());
      a.$("btnEstVirar").onclick(); a.$("btnEstNota4").onclick();
      a.$("btnEstVirar").onclick(); a.$("btnEstNota4").onclick();
      ok(a.estcAtual().un[a.estcAtual().i].id === id1, "R65g sem novos, volta o cartao em aprendizado (dentro da margem de 20 min)");
      a.$("btnEstVirar").onclick(); a.$("btnEstNota3").onclick();
      ok(a.estcAtual().i === -1 && achar(a.$("estCartao"), (e) => cls(e, "est-fim")).length === 1 && /volta em/.test(a.$("estCartao").textContent), "R65h acabou a fila: mensagem 'por hoje e' so', dizendo quando volta o proximo");
      ok(a.estcRegsAtual()[id1].s === "review" && a.estcRegsAtual()[id1].iv === 1, "R65i o cartao que passou pelos dois passos virou revisao de 1 dia");
      /* trocar para sequencia */
      const ver = achar(a.$("estCartao"), (e) => e.tag === "button")[0];
      ver.onclick();
      ok(a.estcModoAtual() === "sequencia" && a.lojaLer(a.ESTC_CH_MODO) === "sequencia" && a.$("estNav").hidden === false && a.$("estNotas").hidden === true, "R65j 'passar em sequencia' troca o modo (lembrado) e mostra o anterior/proximo");
      a.estcTrocarModo("agendado");
      ok(a.estcModoAtual() === "agendado" && a.estcAtual().i === -1, "R65k voltar ao agendado mantem a agenda (nada vence agora)");
      /* o limite de novos por dia */
      a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();
      a.AGD.novosDia = 1;
      a.lojaGravar(a.ESTC_CH_REGS, "{}"); a.lojaGravar("eac_cartao_estudo_dia", "{}");
      a.gerAbrirNoTopico(D, T, { estudar: true });
      ok(a.estcFilaAtual().conta.novos === 1, "R65l o limite de novos por dia vale (1): " + JSON.stringify(a.estcFilaAtual().conta));
      a.AGD.novosDia = 20; a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();
      /* editar o cartao nao apaga o historico dele: o guid nasce do texto, entao o registro MIGRA */
      const velho = a.parseText("Pergunta velha? :: Resposta velha zz9").cards[0], novo = a.parseText("Pergunta velha? :: Resposta melhorada zz9").cards[0];
      const idsA = a.estcIdsDoCard(velho), idsB = a.estcIdsDoCard(novo);
      ok(idsA[0] !== idsB[0], "R65m editar o texto MUDA a identidade (guid), por isso o historico precisa migrar");
      a.lojaGravar(a.ESTC_CH_REGS, JSON.stringify({ [idsA[0]]: { s: "review", iv: 7, ez: 2.5, due: 0, n: 5, l: 0 } }));
      ok(a.estcMigrarAgenda(idsA, idsB) === true, "R65n a migracao acontece");
      const depois = JSON.parse(a.lojaLer(a.ESTC_CH_REGS));
      ok(depois[idsB[0]] && depois[idsB[0]].iv === 7 && !depois[idsA[0]], "R65o o historico (intervalo de 7 dias) passou para o cartao editado e o registro antigo saiu");
      /* o "estudar em tela" do painel antigo de cartoes leva ao player novo */
      a.mcApontarTopico(D, T); a.matCartoesAbrir({ semGravarResumo: true });
      a.$("btnMcEstudar").onclick();
      ok(a.$("dlgGerEstudo").open === true && a.$("dlgMcEstudo").open !== true && a.$("dlgMatCartoes").open !== true, "R65p o botao 'estudar em tela' do painel antigo abre o PLAYER da biblioteca, nao o leitor antigo");
      a.$("dlgGerEstudo").close(); a.$("dlgGerCartoes").close();
    }

    /* R66: DOMINIO DO ASSUNTO — a regra do semaforo (funcoes puras) */
    {
      const { a } = MT();
      const S = (o) => Object.assign({ estudo: { estado: "estudado", dias: 3, venceu: false }, acerto: null, retencao: null, auto: null }, o);
      const ac = (pct, n) => ({ n: n === undefined ? 10 : n, pct, valido: (n === undefined ? 10 : n) >= 5 });
      const rt = (pct, n) => ({ respostas: n === undefined ? 20 : n, pct, valido: (n === undefined ? 20 : n) >= 10, cartoes: 5 });
      const nv = (o) => a.domNivel(S(o)).nivel;
      ok(nv({ estudo: { estado: "nunca" } }) === "cinza", "R66a nunca estudado e sem sinal: cinza");
      ok(nv({}) === "azul", "R66b estudado no prazo sem nenhuma medida: azul 'estudado, nao medido'");
      ok(nv({ acerto: ac(90) }) === "verde" && nv({ retencao: rt(95) }) === "verde", "R66c acerto ou retencao solidos, no prazo: verde");
      ok(nv({ acerto: ac(70) }) === "amarelo" && nv({ retencao: rt(80) }) === "amarelo", "R66d desempenho mediano: amarelo");
      ok(nv({ acerto: ac(50) }) === "vermelho" && nv({ retencao: rt(60) }) === "vermelho", "R66e abaixo do corte de risco: vermelho");
      ok(nv({ estudo: { estado: "estudado", dias: 0, venceu: false }, acerto: ac(40) }) === "vermelho", "R66f estudar HOJE nao desmente o erro: continua vermelho");
      ok(nv({ acerto: ac(60) }) === "amarelo" && nv({ acerto: ac(59.9) }) === "vermelho" && nv({ acerto: ac(75) }) === "verde" && nv({ acerto: ac(74.9) }) === "amarelo", "R66g cortes exatos: 60 ja' nao e' vermelho, 75 ja' e' verde");
      ok(nv({ retencao: rt(70) }) === "amarelo" && nv({ retencao: rt(69.9) }) === "vermelho" && nv({ retencao: rt(85) }) === "verde", "R66h cortes da retencao: 70 e 85");
      const venc = { estado: "estudado", dias: 40, venceu: true };
      ok(nv({ estudo: venc, acerto: ac(90) }) === "amarelo" && a.domNivel(S({ estudo: venc, acerto: ac(90) })).motivos[0].cod === "revisao_vencida", "R66i revisao vencida vira amarelo mesmo com bom acerto (contra a ilusao de dominio)");
      ok(nv({ estudo: venc, acerto: ac(40) }) === "vermelho", "R66j vermelho vence a revisao vencida");
      ok(a.domNivel(S({ estudo: venc, acerto: ac(40) })).motivos.some((m) => m.cod === "revisao_vencida"), "R66j2 no vermelho a revisao vencida continua listada nos motivos (para o filtro e a tooltip)");
      ok(nv({ acerto: ac(10, 4) }) === "azul" && nv({ acerto: ac(10, 5) }) === "vermelho", "R66k abaixo da amostra minima (4) o acerto NAO decide; com 5 decide");
      ok(nv({ retencao: rt(10, 9) }) === "azul" && nv({ retencao: rt(10, 10) }) === "vermelho", "R66l retencao: 9 respostas nao decidem, 10 decidem");
      ok(nv({ auto: { nivel: "alta", vencida: false } }) === "vermelho" && nv({ auto: { nivel: "alta", vencida: true } }) === "azul", "R66m 'inseguro' vigente e' vermelho; vencido nao pesa");
      const div = a.domNivel(S({ acerto: ac(40), auto: { nivel: "baixa", vencida: false } }));
      ok(div.nivel === "vermelho" && div.motivos.some((m) => m.cod === "divergencia_domino"), "R66n declarar 'domino' NAO anula o medido: vermelho, com a divergencia no motivo");
      ok(a.domNivel(S({ auto: { nivel: "baixa", vencida: false } })).motivos.some((m) => m.cod === "declarou_domino") && nv({ auto: { nivel: "baixa", vencida: false } }) === "azul", "R66o 'domino' sem medida fica azul, com a nota do que foi declarado");
      ok(nv({ estudo: { estado: "nunca" }, auto: { nivel: "baixa", vencida: false } }) === "cinza", "R66p 'domino' declarado num assunto nunca estudado continua cinza");
      const semMarca = a.domNivel(S({ estudo: { estado: "nunca" }, acerto: ac(90) }));
      ok(semMarca.nivel === "verde" && semMarca.semMarcaEstudo === true, "R66q medida sem marca de estudo: avalia pela medida e avisa que falta a marca");
      ok(a.domNivel(S({ acerto: ac(70), retencao: rt(95) })).nivel === "amarelo" && a.domNivel(S({ acerto: ac(95), retencao: rt(60) })).nivel === "vermelho", "R66r com dois sinais vale o PIOR");
      /* acerto recente: janela das ultimas 10, sem data = mais antigas */
      const tent = Array.from({ length: 12 }, (_, i) => ({ q: "2026-09-" + String(i + 1).padStart(2, "0"), acertou: i >= 7 }));
      const ra = a.domAcerto(tent);
      ok(ra.n === 10 && ra.certas === 5 && Math.abs(ra.pct - 50) < 1e-9 && ra.historicoN === 12 && Math.abs(ra.historicoPct - 500 / 12) < 1e-9, "R66s o acerto usa as ULTIMAS 10 (50%) e guarda o historico inteiro (41,7%) para a tooltip");
      const embaralhado = tent.slice().reverse();
      ok(a.domAcerto(embaralhado).pct === 50, "R66t a ordem vem da DATA, nao da posicao na lista");
      const semData = [{ acertou: false }, { acertou: false }, { acertou: false }, { acertou: false }, { acertou: false }].concat(Array.from({ length: 10 }, (_, i) => ({ q: "2026-09-" + String(i + 1).padStart(2, "0"), acertou: true })));
      ok(a.domAcerto(semData).pct === 100, "R66u tentativa SEM data e' tratada como a mais antiga (sai da janela)");
      ok(a.domAcerto([]).pct === null && a.domAcerto([]).valido === false && a.domAcerto([{ q: "x" }]).n === 0, "R66v sem tentativas validas: sem numero (nao e' zero)");
      /* retencao dos cartoes */
      const rr = a.domRetencao([{ s: "review", iv: 30, h: [3, 3, 1, 3, 3] }, { s: "learn", iv: 0, h: [1, 1, 3, 3, 3] }, { s: "review", iv: 5 }]);
      ok(rr.respostas === 10 && Math.abs(rr.pct - 70) < 1e-9 && rr.valido === true && rr.semHistorico === 1 && rr.maduros === 1 && rr.cartoes === 3, "R66w retencao: nota 1 = nao lembrei; cartao anterior a 17.27.0 (sem historico) e' contado a parte: " + JSON.stringify(rr));
      ok(a.domRetencao([]).pct === null && a.domRetencao(null).valido === false, "R66x sem cartoes respondidos: sem numero");
    }
    /* R67: o mapa de dominio sobre a cobertura (peso, ramos herdando, pulados, reforcar) */
    {
      const { a } = MT();
      const texto = ["# X | prova: 2027-06-01 | horas: 20", "@ Disc A :: 5", "+ Topico 1 :: 5", "++ Ramo x :: 5", "++ Ramo y :: 5", "++ Ramo z :: 5", "+ Topico 2 :: 5", "@ Disc B :: 5", "+ Topico 3 :: 5"].join("\n");
      const plano = a.lerEdital(texto).disciplinas;
      const ch = (d, t) => d + "|" + t;
      const cob = a.covMapa(plano, { top: new Map(), ramo: new Map() }, ch);
      const E = {
        estudo: {
          [ch("Disc A", "Topico 1")]: { estado: "estudado", dias: 2, venceu: false },
          [ch("Disc A", "Topico 1") + "›#ramo_x"]: { estado: "estudado", dias: 2, venceu: false },
          [ch("Disc A", "Topico 1") + "›#ramo_y"]: { estado: "nunca" },
          [ch("Disc A", "Topico 1") + "›#ramo_z"]: { estado: "nunca", pulado: true },
          [ch("Disc A", "Topico 2")]: { estado: "estudado", dias: 2, venceu: false },
          [ch("Disc B", "Topico 3")]: { estado: "nunca" },
        },
        tentativas: { [ch("Disc A", "Topico 1")]: Array.from({ length: 6 }, (_, i) => ({ q: "2026-09-0" + (i + 1), acertou: i < 2 })), [ch("Disc A", "Topico 2")]: Array.from({ length: 6 }, (_, i) => ({ q: "2026-09-0" + (i + 1), acertou: true })) },
        cartoes: {}, auto: {},
      };
      const m = a.domMapa(cob, E);
      const da = m.disciplinas.find((d) => d.nome === "Disc A"), db = m.disciplinas.find((d) => d.nome === "Disc B");
      const t1 = da.topicos.find((t) => t.nome === "Topico 1"), t2 = da.topicos.find((t) => t.nome === "Topico 2");
      ok(t1.ramos.find((r) => r.ramoId === "ramo_x").nivel === "vermelho" && t1.ramos.find((r) => r.ramoId === "ramo_y").nivel === "vermelho", "R67a o ramo HERDA o acerto do topico (33%: vermelho), inclusive o ramo nunca estudado que tem sinal medido do topico");
      ok(t1.ramos.find((r) => r.ramoId === "ramo_x").herdadoAcerto === true, "R67b o acerto do ramo vem marcado como herdado");
      ok(t1.ramos.find((r) => r.ramoId === "ramo_z").nivel === "pulado" && t1.nivel === "vermelho", "R67c ramo PULADO fica fora da conta e o topico assume o pior dos ramos que contam");
      ok(t2.nivel === "verde" && db.topicos[0].nivel === "cinza", "R67d topico sem ramos: verde com 6/6 acertos; disciplina B nunca estudada: cinza");
      const totalDist = Object.keys(m.resumo.distribuicao).reduce((x, k) => x + m.resumo.distribuicao[k], 0);
      const pesoPulado = cob.folhas.find((f) => f.ramoId === "ramo_z").pesoPct;
      ok(Math.abs(totalDist - (100 - pesoPulado)) < 1e-9, "R67f a distribuicao soma 100% MENOS o peso do que foi pulado: " + totalDist.toFixed(2));
      ok(m.reforcar.every((f) => f.nivel !== "verde") && m.reforcar[0].urgencia >= m.reforcar[m.reforcar.length - 1].urgencia, "R67g 'reforcar' nao lista verde e vem do mais urgente ao menos");
      const u0 = m.reforcar[0];
      ok(Math.abs(u0.urgencia - u0.pesoPct * a.DOM.fatores[u0.nivel]) < 1e-9, "R67h urgencia = peso x fator do nivel (o fator so' ORDENA)");
      const ordemNiveis = m.reforcar.map((f) => f.nivel);
      ok(ordemNiveis.indexOf("vermelho") >= 0 && ordemNiveis.indexOf("cinza") >= 0, "R67i o cinza (nunca estudado, peso alto) tambem entra em 'reforcar'");
      const m2 = a.domMapa(cob, E, { fatores: { vermelho: 0, amarelo: 0, cinza: 5, azul: 0, verde: 0 } });
      ok(m2.reforcar.every((f) => f.nivel === "cinza"), "R67j os fatores sao ajustaveis");
    }
    /* R68: o adaptador reune os dados do app (estudo, questoes, cartoes, autoavaliacao) */
    {
      const { a, ed } = MT();
      const velho = a.parseText("Modalidades? :: Pregão e concorrência :: ram_modalidades").cards[0];
      const idc = a.estcIdsDoCard(velho)[0];
      a.lojaGravar(a.ESTC_CH_REGS, JSON.stringify({ [idc]: { s: "review", iv: 30, ez: 2.5, due: 0, n: 12, l: 0, h: Array.from({ length: 11 }, () => 3), t: 1 } }));
      const m = a.domDoEdital(ed);
      const leaf = m.folhas.find((f) => f.tipo === "ramo" && f.ramoId === "modalidades");
      ok(leaf && leaf.sinais.retencao.respostas === 11 && leaf.sinais.retencao.pct === 100 && leaf.sinais.retencao.valido === true, "R68a a retencao do RAMO vem dos cartoes dele (etiqueta ram_), lida da agenda: " + (leaf && JSON.stringify(leaf.sinais.retencao)));
      const outro = m.folhas.find((f) => f.tipo === "ramo" && f.ramoId === "fase_preparatoria");
      ok(outro && outro.sinais.retencao.respostas === 0 && outro.nivel === "cinza", "R68b o ramo sem cartao respondido e sem estudo: cinza");
      ok(m.resumo.folhas > 0 && Math.abs(m.resumo.total - Object.keys(m.resumo.distribuicao).reduce((x, k) => x + m.resumo.distribuicao[k], 0)) < 1e-9, "R68c o resumo fecha");
    }
    /* R69: a TELA do dominio dos assuntos */
    {
      const { a, ed } = MT();
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["dom-dist", "dom-seg", "dom-leg-i", "dom-n-verde", "dom-n-amarelo", "dom-n-azul", "dom-n-vermelho", "dom-n-cinza", "dom-b-vermelho", "dom-top", "dom-ramo", "dom-nivel", "dom-porque", "dom-chips", "dom-chip", "dom-herdado"].every((c) => html.indexOf("." + c) >= 0) && /dialog\.dom-dlg\[open\]/.test(html), "R69a as classes da tela tem CSS (e a janela tem a regra [open])");
      /* um cartao com retencao ruim no ramo 'modalidades' + duas questoes erradas no topico */
      const velho = a.parseText("Modalidades? :: Pregão e concorrência :: ram_modalidades").cards[0];
      const idc = a.estcIdsDoCard(velho)[0];
      a.lojaGravar(a.ESTC_CH_REGS, JSON.stringify({ [idc]: { s: "learn", iv: 0, ez: 2.5, due: 0, n: 12, l: 6, h: [1, 1, 3, 1, 1, 3, 1, 1, 3, 1, 1, 3], t: 1 } }));
      a.gerAbrir();
      a.$("btnGerDominio").onclick();
      ok(a.$("dlgDominio").open === true && a.$("domEdital").children.length >= 1 && a.$("domFase").hidden === true, "R69b o botao da biblioteca abre o dominio (sem seletor de fase quando o edital nao tem 2a fase)");
      const cx = () => a.$("domCorpo");
      ok(/do peso da prova ainda não foi estudado/.test(cx().textContent), "R69c a manchete diz quanto do peso ainda nao foi estudado");
      const seg = achar(cx(), (e) => cls(e, "dom-seg"));
      ok(seg.length >= 1 && seg.every((e) => /dom-n-(verde|amarelo|azul|vermelho|cinza)/.test(e.className)), "R69d a barra de distribuicao tem um segmento por nivel presente");
      const somaW = seg.reduce((x, e) => x + parseFloat(e.style.width), 0);
      ok(Math.abs(somaW - 100) < 0.05, "R69e os segmentos somam 100% da barra: " + somaW.toFixed(2));
      const discs = achar(cx(), (e) => cls(e, "cov-disc"));
      /* (19.193.0) o peso na linha da disciplina, curto ("44%"); o "vale X% da prova" no balão */
      const pesos = discs.map((d) => Number(((/([\d,]+)%/.exec(achar(d, (e) => cls(e, "cov-peso"))[0].textContent) || [])[1] || "").replace(",", ".")));
      ok(discs.length === 2 && pesos.every((x, i) => !i || pesos[i - 1] >= x), "R69f as disciplinas vem na ordem do peso: " + pesos.join(","));
      const det = achar(discs[0], (e) => cls(e, "cov-det"))[0];
      ok(det.hidden === true, "R69g os topicos comecam recolhidos");
      achar(discs[0], (e) => cls(e, "cov-disc-cab"))[0].onclick();
      ok(det.hidden === false && a.domDiscAbertaAtual() === achar(discs[0], (e) => cls(e, "cov-nome"))[0].textContent, "R69h clicar na disciplina abre os topicos");
      /* (19.193.0) os ramos moram no DETALHE do tópico: tocar no tópico do mapa abre */
      achar(det, (e) => cls(e, "dom-tl")).find((e) => /Lei 14\.133/.test(e.textContent)).onclick();
      const detP = () => achar(cx(), (e) => cls(e, "dom-painel-det"))[0];
      const ramoLin = achar(detP(), (e) => cls(e, "dom-ramo")).find((e) => /Modalidades/.test(e.textContent));
      ok(ramoLin && /dom-b-vermelho/.test(ramoLin.className) && /Porque:.*cartões lembrados em/.test(ramoLin.textContent), "R69i o ramo com retencao ruim (33%) fica VERMELHO e diz o motivo: " + (ramoLin && ramoLin.textContent.slice(0, 120)));
      const chips = achar(ramoLin, (e) => cls(e, "dom-chip")).map((e) => e.textContent);
      ok(chips.length >= 3 && chips.some((c) => /nunca estudado/.test(c)) && chips.some((c) => /cartões: 33% lembrados/.test(c)), "R69j cada folha mostra os sinais em chips (estudo, acerto, cartoes): " + chips.join(" | "));
      const reforcar = achar(cx(), (e) => cls(e, "cov-bloco")).pop();
      achar(reforcar, (e) => cls(e, "dom-linha"))[0].onclick();
      ok(reforcar && /O que reforçar primeiro/.test(reforcar.textContent) && /peso [\d.]+% × [\d.]+/.test(achar(detP(), (e) => cls(e, "cov-item-n"))[0].textContent), "R69k (v18.89: ramos agrupados, o fator e' a media deles) o detalhe do item de 'o que reforcar primeiro' mostra a conta (peso x fator do nivel)");
      const botoes = achar(reforcar, (e) => e.tag === "button").map((b) => b.textContent);
      ok(botoes.some((b) => /Abrir/.test(b)) && botoes.some((b) => /Estudar|Criar/.test(b)), "R69l cada item de 'reforcar' leva a biblioteca e ao estudo/criacao");
      a.$("btnDomX").onclick();
      ok(a.$("dlgDominio").open === false, "R69m o X fecha");
      /* aberto pelo edital */
      a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
      a.$("btnEdDominio").onclick();
      ok(a.$("dlgDominio").open === true && String(a.$("domEdital").value) === String(ed.id), "R69n o botao do cabecalho do edital abre o dominio JA nesse edital");
      a.$("btnDomX").onclick(); a.$("dlgGerCartoes").close();
    }

    /* R70: DOMINIO fase 3 — cortes ajustaveis, autoavaliacao por ramo, filtros e acoes */
    {
      const { a, ed } = MT();
      /* cortes ajustaveis */
      ok(JSON.stringify(a.domLimitesLer()) === JSON.stringify({ acertoRisco: 60, acertoSeguro: 75, retencaoRisco: 70, retencaoSeguro: 85 }), "R70a sem escolha, os cortes sao os padrao (60/75 e 70/85)");
      a.domLimitesGravar({ acertoRisco: 50, acertoSeguro: 80, retencaoRisco: 65, retencaoSeguro: 90 });
      ok(a.domLimitesLer().acertoRisco === 50 && a.domLimitesLer().retencaoSeguro === 90 && JSON.parse(a.lojaLer(a.DOM_CH_LIM)).acertoSeguro === 80, "R70b os cortes escolhidos ficam guardados");
      a.domLimitesGravar({ acertoRisco: 80, acertoSeguro: 70, retencaoRisco: 0, retencaoSeguro: 200 });
      ok(a.domLimitesLer().acertoRisco === 60 && a.domLimitesLer().acertoSeguro === 75 && a.domLimitesLer().retencaoRisco === 70 && a.domLimitesLer().retencaoSeguro === 85, "R70c corte de risco >= seguranca, ou fora de 1 a 99, volta ao padrao");
      const S = (o) => Object.assign({ estudo: { estado: "estudado", dias: 3, venceu: false }, acerto: null, retencao: null, auto: null }, o);
      const ac = (pct) => ({ n: 10, pct, valido: true });
      ok(a.domNivel(S({ acerto: ac(55) })).nivel === "vermelho" && a.domNivel(S({ acerto: ac(55) }), { acertoRisco: 50, acertoSeguro: 80 }).nivel === "amarelo" && a.domNivel(S({ acerto: ac(78) }), { acertoRisco: 50, acertoSeguro: 80 }).nivel === "amarelo", "R70d o nivel respeita os cortes escolhidos");
      /* autoavaliacao por ramo */
      const idA = a.domChaveAuto("Lei 14.133", "modalidades");
      a.difDefinir("Licitações", idA, "alta", "declarada");
      ok(a.difDe("Licitações", "Lei 14.133").nivel === "" , "R70e a avaliacao do RAMO nao mexe na do topico (nem na fila do plano)");
      const m = a.domDoEdital(ed);
      const modal = m.folhas.find((f) => f.tipo === "ramo" && f.ramoId === "modalidades"), fase = m.folhas.find((f) => f.tipo === "ramo" && f.ramoId === "fase_preparatoria");
      ok(modal.sinais.auto && modal.sinais.auto.nivel === "alta" && modal.nivel === "vermelho" && modal.motivos.some((x) => x.cod === "inseguro") && (!fase.sinais.auto), "R70f o ramo marcado 'inseguro' fica vermelho e o irmao (sem marca) nao: " + modal.nivel + "/" + fase.nivel);
      a.difDefinir("Licitações", "Lei 14.133", "baixa", "declarada");
      const m2 = a.domDoEdital(ed);
      const fase2 = m2.folhas.find((f) => f.tipo === "ramo" && f.ramoId === "fase_preparatoria");
      ok(fase2.sinais.auto && fase2.sinais.auto.nivel === "baixa" && fase2.autoHerdada === true, "R70g o ramo SEM marca propria herda a do topico (marcado como herdada)");
      /* a tela: filtros, autoavaliacao e acoes */
      a.gerAbrir();
      a.$("btnGerDominio").onclick();
      const cx = () => a.$("domCorpo");
      const filtros = () => achar(a.$("domFiltros"), (e) => cls(e, "dom-filtro"));
      /* (19.193.0) os chips das situações sem ninguém não aparecem; cada chip leva a cor */
      ok(filtros().length >= 3 && /todos \(\d+\)/.test(filtros()[0].textContent) && filtros()[0].className.indexOf("ativa") >= 0, "R70h os filtros com a contagem, 'todos' ativo: " + filtros().map((f) => f.textContent).join(" | "));
      const fVerm = filtros().find((f) => /^vermelho/.test(f.textContent));
      const nVerm = Number(/\((\d+)\)/.exec(fVerm.textContent)[1]);
      ok(nVerm === 1, "R70i o filtro vermelho conta 1 folha (o ramo marcado inseguro): " + nVerm);
      fVerm.onclick();
      const linV = achar(cx(), (e) => cls(e, "dom-linha"));
      const segs = achar(cx(), (e) => cls(e, "cov-seg"));
      ok(linV.length === 1 && /Lei 14\.133/.test(linV[0].textContent) && achar(cx(), (e) => cls(e, "cov-disc")).length === 2 && segs.filter((x) => !cls(x, "dom-apagado")).length === 1,
        "R70j com o filtro vermelho a fila traz só o tópico do ramo vermelho; o mapa fica inteiro, só ele aceso");
      linV[0].onclick();
      const detP = () => achar(cx(), (e) => cls(e, "dom-painel-det"))[0];
      const rv = achar(detP(), (e) => cls(e, "dom-ramo"));
      ok(rv.length >= 2 && rv.filter((x) => !cls(x, "dom-apagado")).length === 1 && /Modalidades/.test(rv.find((x) => !cls(x, "dom-apagado")).textContent), "R70k no detalhe, o ramo que não casa com o filtro fica apagado (não some)");
      achar(a.$("domFiltros"), (e) => cls(e, "dom-filtro"))[0].onclick();
      ok(achar(cx(), (e) => cls(e, "cov-disc")).length === 2 && !achar(cx(), (e) => cls(e, "cov-seg")).some((x) => cls(x, "dom-apagado")), "R70l 'todos' acende tudo de volta");
      /* autoavaliacao pela tela (no detalhe do tópico) */
      const disc = achar(cx(), (e) => cls(e, "cov-disc"))[0];
      achar(disc, (e) => cls(e, "cov-disc-cab"))[0].onclick();
      achar(disc, (e) => cls(e, "dom-tl")).find((e) => /Lei 14\.133/.test(e.textContent)).onclick();
      const rl = achar(detP(), (e) => cls(e, "dom-ramo")).find((e) => /Contratos/.test(e.textContent));
      const bMed = achar(rl, (e) => cls(e, "dom-auto-b")).find((e) => e.textContent === "difícil");
      bMed.onclick();
      ok(a.difDe("Licitações", a.domChaveAuto("Lei 14.133", "contratos")).nivel === "alta", "R70m o botao 'inseguro' do ramo grava a avaliacao dele");
      const rl2 = achar(cx(), (e) => cls(e, "dom-ramo")).find((e) => /Contratos/.test(e.textContent));
      ok(achar(rl2, (e) => cls(e, "dom-auto-b")).some((e) => e.textContent === "difícil" && e.className.indexOf("ativa") >= 0) && /dom-b-vermelho/.test(rl2.className), "R70n a tela repinta: o botao fica ativo e o ramo vermelho");
      achar(rl2, (e) => cls(e, "dom-auto-b")).find((e) => e.textContent === "limpar").onclick();
      ok(a.difDe("Licitações", a.domChaveAuto("Lei 14.133", "contratos")).nivel === "", "R70o 'limpar' apaga a avaliacao do ramo");
      /* o botao do topico grava no modulo de dificuldade do PLANO */
      const tl = achar(cx(), (e) => cls(e, "dom-top")).find((e) => /Lei 14.133/.test(e.textContent));
      achar(tl, (e) => cls(e, "dom-auto-b")).find((e) => e.textContent === "normal").onclick();
      ok(a.difDe("Licitações", "Lei 14.133").nivel === "media", "R70p no TOPICO a avaliacao e' a mesma do plano (a fila muda)");
      /* as acoes: questoes sempre; registrar so' no edital aberto */
      const botoes = (el) => achar(el, (e) => e.tag === "button").map((b) => b.textContent);
      ok(botoes(tl).some((b) => /Questões/.test(b)) && !botoes(tl).some((b) => /Registrar/.test(b)), "R70q o topico tem 'Questoes' e, sem o edital aberto na tela, NAO oferece 'Registrar'");
      a.$("btnDomX").onclick(); a.$("dlgGerCartoes").close();
      a.edAbrir(ed.id); a.$("editalTexto").value = ed.texto;
      a.$("btnEdDominio").onclick();
      a.domIrAoTopico("Licitações", a.matChave("Licitações", "Lei 14.133"));
      const tl2 = achar(a.$("domCorpo"), (e) => cls(e, "dom-top")).find((e) => /Lei 14.133/.test(e.textContent));
      ok(botoes(tl2).some((b) => /Registrar/.test(b)), "R70r com o edital aberto o topico oferece 'Registrar' (estudo ou revisao)");
      /* cortes pela tela */
      a.$("domAcRisco").value = "40"; a.$("domAcRisco").onchange();
      ok(a.domLimitesLer().acertoRisco === 40 && a.$("domAcRisco").value === "40", "R70s mudar um corte na tela grava e repinta");
      a.$("domAcRisco").value = "90"; a.$("domAcRisco").onchange();
      ok(a.domLimitesLer().acertoRisco === 60 && a.$("domAcRisco").value === "60", "R70t corte invalido (risco maior que seguranca) volta ao padrao na tela");
      a.$("btnDomPadrao").onclick();
      ok(a.lojaLer(a.DOM_CH_LIM) === null, "R70u 'restaurar o padrao' apaga a escolha");
      a.$("btnDomX").onclick();
    }

    /* R71: EVOLUCAO do dominio no tempo (retrato diario, coluna semanal, diferenca) */
    {
      const { a, ed } = MT();
      const mapa = (v, r, c) => ({ resumo: { total: 100, distribuicao: { verde: v, amarelo: 0, azul: 0, vermelho: r, cinza: c } },
        disciplinas: [{ nome: "D1", pesoPct: 60, distribuicao: { verde: v * 0.6, amarelo: 0, azul: 0, vermelho: 0, cinza: 60 - v * 0.6 } }, { nome: "D2", pesoPct: 40, distribuicao: { verde: 0, amarelo: 0, azul: 0, vermelho: r, cinza: 40 - r } }] });
      const s1 = a.domSnapDe(mapa(10, 5, 85), "e1", 1, "2026-09-01");
      ok(s1.d === "2026-09-01" && s1.ed === "e1" && s1.f === 1 && s1.dist.verde === 10 && s1.dist.cinza === 85 && s1.discs.length === 2 && s1.discs[0].n === "D1" && s1.discs[0].verde === 10, "R71a o retrato guarda so' percentuais: total e por disciplina (verde de D1 = 10% do peso dela): " + JSON.stringify(s1.discs[0]));
      ok(a.domSnapDe({ resumo: { total: 0, distribuicao: {} }, disciplinas: [] }, "e1", 1, "2026-09-01") === null, "R71b mapa vazio nao gera retrato");
      let lista = a.domSnapsGravar([], s1);
      lista = a.domSnapsGravar(lista, a.domSnapDe(mapa(20, 5, 75), "e1", 1, "2026-09-01"));
      ok(lista.length === 1 && lista[0].dist.verde === 20, "R71c no mesmo dia, edital e fase o retrato e' SUBSTITUIDO (vale o ultimo estado do dia)");
      lista = a.domSnapsGravar(lista, a.domSnapDe(mapa(20, 5, 75), "e2", 1, "2026-09-01"));
      lista = a.domSnapsGravar(lista, a.domSnapDe(mapa(20, 5, 75), "e1", 2, "2026-09-01"));
      ok(lista.length === 3, "R71d edital e fase diferentes guardam retratos separados");
      const muitos = Array.from({ length: 12 }, (_, i) => a.domSnapDe(mapa(i, 0, 100 - i), "e1", 1, "2026-01-" + String(i + 10)));
      const cortada = muitos.reduce((l, x) => a.domSnapsGravar(l, x, 5), []);
      ok(cortada.length === 5 && cortada[0].d === "2026-01-17" && cortada[4].d === "2026-01-21", "R71e o limite descarta os retratos MAIS ANTIGOS");
      ok(a.domSegunda("2026-09-27") === "2026-09-21" && a.domSegunda("2026-09-21") === "2026-09-21" && a.domSegunda("2026-09-28") === "2026-09-28", "R71f a semana comeca na segunda-feira (domingo 27 ainda e' da semana de 21)");
      /* serie semanal: o ultimo retrato de cada semana */
      const dias = ["2026-09-01", "2026-09-03", "2026-09-08", "2026-09-10", "2026-09-15", "2026-09-27", "2026-09-28"];
      const todos = dias.map((d, i) => a.domSnapDe(mapa(i * 10, 0, 100 - i * 10), "e1", 1, d));
      const serie = a.domSerie(todos, "e1", 1);
      ok(serie.length === 5 && serie[0].d === "2026-09-03" && serie[1].d === "2026-09-10" && serie[3].d === "2026-09-27" && serie[4].d === "2026-09-28", "R71g uma coluna por semana, com o ULTIMO retrato dela: " + serie.map((x) => x.d).join(","));
      ok(a.domSerie(todos, "e1", 1, 2).length === 2 && a.domSerie(todos, "e1", 1, 2)[1].d === "2026-09-28" && a.domSerie(todos, "outro", 1).length === 0 && a.domSerie(todos, "e1", 2).length === 0, "R71h o limite de colunas guarda as mais recentes; outro edital ou fase nao mistura");
      /* referencia e diferenca */
      ok(a.domReferencia(todos, "e1", 1, "2026-09-28", 28) && a.domReferencia(todos, "e1", 1, "2026-09-28", 28).d === "2026-09-01", "R71i sem retrato com 28 dias, usa o MAIS ANTIGO desde que tenha 6+ dias de diferenca");
      ok(a.domReferencia(todos, "e1", 1, "2026-09-05", 28) === null || a.domReferencia(todos, "e1", 1, "2026-09-05", 28).d === "2026-09-01", "R71j historia curta demais (4 dias) nao serve de referencia");
      const bom = a.domReferencia(todos, "e1", 1, "2026-09-10", 7);
      ok(bom && bom.d === "2026-09-03", "R71k com historia suficiente pega o retrato mais recente que ja tenha os dias pedidos: " + (bom && bom.d));
      const dl = a.domDelta(todos[6], todos[0]);
      ok(dl.total.verde === 60 && dl.total.cinza === -60 && dl.desde === "2026-09-01" && dl.disciplinas.D1.verde === 60 && dl.disciplinas.D2.vermelho === 0, "R71l a diferenca e' em PONTOS percentuais (verde +60, cinza -60), por disciplina tambem: " + JSON.stringify(dl.total));
      ok(a.domDelta(null, todos[0]) === null && a.domDelta(todos[0], null) === null, "R71m sem um dos dois retratos nao ha diferenca");
      /* guardar no navegador e tirar o retrato de hoje sozinho */
      a.domSnapsSalvar([]);
      const n1 = a.domSnapGarantirTodos();
      const guardados = a.domSnapsLer();
      ok(n1 >= 1 && guardados.length === n1 && guardados.every((x) => x.d === a.domHojeISO() && x.f === 1), "R71n ao abrir o app o retrato de hoje e' tirado SOZINHO (1a fase) para os editais ativos: " + n1);
      ok(a.domSnapGarantirTodos() === 0 && a.domSnapsLer().length === guardados.length, "R71o so' uma vez por dia: chamar de novo nao repete");
      /* a tela */
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["dom-evo", "dom-evo-resumo", "dom-evo-graf", "dom-evo-kpis", "dom-evo-kpi", "dom-curva", "dom-curva-est", "dom-curva-dom", "dom-curva-proj", "dom-curva-nec", "dom-evo-dl", "dom-evo-disc"].every((c) => html.indexOf("." + c) >= 0), "R71p as classes do grafico tem CSS");
      a.gerAbrir();
      a.$("btnGerDominio").onclick();
      const evo = () => achar(a.$("domCorpo"), (e) => cls(e, "dom-evo"))[0];
      ok(evo() && /guardado sozinho|Volte em alguns dias/.test(evo().textContent) && achar(evo(), (e) => cls(e, "dom-curva")).length === 0, "R71q com um retrato so', a tela explica que a curva comeca agora");
      /* com historia: coloca retratos antigos do edital aberto e repinta */
      const edId = a.$("domEdital").value;
      const hist = [["2026-08-10", 5], ["2026-08-24", 10], ["2026-09-07", 20]].map(([d, v]) => a.domSnapDe(mapa(v, 2, 98 - v), edId, 1, d));
      a.domSnapsSalvar(a.domSnapsLer().concat(hist));
      a.$("btnDomX").onclick(); a.$("btnGerDominio").onclick();
      /* (19.90.0) a curva até a prova no lugar das colunas: um ponto por retrato, os quatro números e o antes → agora */
      const svg = achar(evo(), (e) => e.tag === "svg" || /dom-curva/.test(e.getAttribute ? (e.getAttribute("class") || "") : ""))[0];
      const alvos = svg ? achar(svg, (e) => /dom-curva-alvo/.test(e.getAttribute ? (e.getAttribute("class") || "") : "")) : [];
      ok(svg && alvos.length === 4, "R71r a curva tem um ponto por retrato (3 antigos + hoje): " + alvos.length);
      ok(achar(evo(), (e) => cls(e, "dom-evo-kpi")).length >= 3 && /Peso estudado hoje/.test(evo().textContent) && achar(evo(), (e) => cls(e, "dom-evo-dl")).length >= 1,
        "R71s os números (estudado, ritmo, projeção/prova) e o antes → agora por disciplina");
      ok(/Desde \d\d\/\d\d\/2026:/.test(evo().textContent) && /verde [+-]?[\d,]+ pt/.test(evo().textContent), "R71t o resumo diz a mudanca em pontos desde o retrato de referencia: " + evo().textContent.slice(0, 120));
      a.$("btnDomX").onclick(); a.$("dlgGerCartoes").close();
    }

    /* R72: biblioteca no telefone — ajuda em folha propria e barra de botoes enxuta */
    {
      const { a } = MT();
      const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(["ger-ajuda-b", "ger-ferr-mais", "ger-sec", "ger-ajuda-l", "ger-ajuda-fim", "ger-ferr-aberto"].every((c) => html.indexOf("." + c) >= 0) && /dialog\.ger-ajuda\[open\]/.test(html), "R72a as classes novas tem CSS (e a folha de ajuda tem a regra [open])");
      ok(/#dlgGerCartoes \.ger-ferr:not\(\.ger-ferr-aberto\) \.ger-sec\{display:none\}/.test(html) && /#dlgGerCartoes \.ger-como\{display:none\}/.test(html), "R72b no telefone o texto corrido some e os botoes secundarios ficam atras do menu");
      const dlg = html.slice(html.indexOf('<dialog id="dlgGerCartoes"'), html.indexOf("</dialog>", html.indexOf('<dialog id="dlgGerCartoes"')));
      ["btnGerMarcar", "btnGerLimpar", "btnGerClassificar", "btnGerExportar", "btnGerRamos"].forEach((id) => {
        ok(new RegExp('class="[^"]*ger-sec[^"]*" id="' + id + '"').test(dlg), "R72c " + id + " e' botao secundario (vai para o menu)");
      });
      ok(!/class="[^"]*ger-sec[^"]*" id="(btnGerEstudar|btnGerMarcarTodos)"/.test(dlg), "R72d 'Estudar' e 'Marcar todos' ficam sempre a' vista");
      a.gerAbrir();
      a.$("btnGerAjuda").onclick();
      ok(a.$("dlgGerAjuda").open === true, "R72e o botao ? abre a folha de ajuda");
      const pt = a.t("ger_am_1") + a.t("ger_am_2") + a.t("ger_am_3") + a.t("ger_am_4") + a.t("ger_am_5") + a.t("ger_am_6");
      ok(!/arraste/i.test(pt) && /toque/i.test(pt), "R72f o texto do telefone fala em TOQUE, nao em arrastar");
      a.$("btnGerAjudaOk").onclick();
      ok(a.$("dlgGerAjuda").open === false, "R72g 'Entendi' fecha a ajuda");
      const ferr = a.$("btnGerFerrMais").parentNode;
      ok(!/ger-ferr-aberto/.test(ferr.className), "R72h a barra abre recolhida");
      a.$("btnGerFerrMais").onclick();
      ok(/ger-ferr-aberto/.test(ferr.className) && a.$("btnGerFerrMais").getAttribute("aria-expanded") === "true", "R72i o botao ... abre os secundarios");
      a.$("btnGerFerrMais").onclick();
      ok(!/ger-ferr-aberto/.test(ferr.className) && a.$("btnGerFerrMais").getAttribute("aria-expanded") === "false", "R72j e fecha de novo");
      a.$("btnGerFerrMais").onclick(); a.$("dlgGerCartoes").close(); a.gerAbrir();
      ok(!/ger-ferr-aberto/.test(a.$("btnGerFerrMais").parentNode.className), "R72k ao reabrir a biblioteca a barra volta recolhida");
      a.$("dlgGerCartoes").close();
    }

    /* R73: a faixa "esta lei ALTERA..." vira um RESUMO quando a lei muda muitas outras leis —
     * a LC 214/2025 real altera ~35, e uma linha por lei empurra o Art. 1º para fora da tela
     * (o mesmo problema que os anexos tinham). Acima do limite, mostra so' "altera N outras
     * leis · M fora da sua biblioteca" com um botao para expandir a lista inteira; a escolha de
     * expandir fica lembrada entre leis (localStorage), do mesmo jeito que os anexos. */
    {
      const { a } = MT();
      const NL = String.fromCharCode(10);
      const pts = ".".repeat(60);
      const CTN = ["LEI Nº 5.172, DE 25 DE OUTUBRO DE 1966", "", "Dispõe sobre o Sistema Tributário Nacional.", "",
        "Art. 9º Texto do artigo 9.", "Art. 10. Outro artigo qualquer do Código."].join(NL);
      const LC = ["LEI COMPLEMENTAR Nº 214, DE 16 DE JANEIRO DE 2025", "Institui outras providências.", "",
        "Art. 1º A Lei nº 5.172, de 25 de outubro de 1966 (Código Tributário Nacional), passa a vigorar com as seguintes alterações:", "",
        '"Art. 9º ' + pts, pts + '" (NR)', "",
        "Art. 2º O Decreto-Lei nº 37, de 18 de novembro de 1966, passa a vigorar com a seguinte redação:", "",
        '"Art. 44 ' + pts, pts + '" (NR)', "",
        "Art. 3º A Lei nº 10.931, de 2 de agosto de 2004, passa a vigorar com as seguintes alterações:", "",
        '"Art. 3º ' + pts, pts + '" (NR)', "",
        "Art. 4º A Lei nº 7.998, de 11 de janeiro de 1990, passa a vigorar com as seguintes alterações:", "",
        '"Art. 11. ' + pts, pts + '" (NR)', "",
        "Art. 5º Esta Lei Complementar entra em vigor na data de sua publicação."].join(NL);
      const ctn = a.leiGuardar({ nome: "Lei 5.172/1966 - Código Tributário Nacional", texto: CTN, topicos: [] });
      const lc = a.leiGuardar({ nome: "LC 214/2025", texto: LC, topicos: [] });
      const faixa = () => a.$("leiFaixaAlvo");
      /* (19.183.0) a faixa saiu da leitura: um selo na linha da procedência e a lista inteira num pop-over */
      const selo = () => achar(a.$("leiProc"), (e) => e.id === "btnLeiAlvoSelo")[0];
      a.leiAbrir("X", "Y", lc.id);
      const ctx = a.leiAlvoCtxAtual();
      ok(Object.keys(ctx.porCurto).length === 4, "R73 a LC realmente cita 4 leis diferentes: " + Object.keys(ctx.porCurto).join(" | "));
      ok(!!selo() && /↗ altera 4 leis · 3 fora da biblioteca/.test(selo().textContent) && cls(selo(), "lei-alvo-falta") && faixa().hidden === true,
        "R73a o selo resume (so' o CTN esta' na biblioteca) e a lista fica fechada: " + (selo() && selo().textContent));
      selo().onclick();
      ok(faixa().hidden === false && /Esta lei ALTERA Lei nº 5\.172\/1966/.test(faixa().textContent) && /Esta lei ALTERA Decreto-Lei nº 37\/1966/.test(faixa().textContent)
        && /Esta lei ALTERA Lei nº 10\.931\/2004/.test(faixa().textContent) && /Esta lei ALTERA Lei nº 7\.998\/1990/.test(faixa().textContent),
        "R73b tocar no selo abre a lista inteira (nenhuma lei sumiu): " + faixa().textContent.slice(0, 120));
      ok(cls(faixa(), "lei-pop"), "R73c a lista e' um pop-over (nao empurra a leitura)");
      selo().onclick();
      ok(faixa().hidden === true, "R73d tocar de novo fecha");
      /* com uma lei so', o selo diz qual */
      a.leiApagar(ctn.id);
      const LC2 = ["LEI COMPLEMENTAR Nº 1, DE 2025", "", "Art. 1º A Lei nº 5.172, de 25 de outubro de 1966 (Código Tributário Nacional), passa a vigorar com as seguintes alterações:", "",
        '"Art. 9º ' + pts, pts + '" (NR)', "", "Art. 2º Esta Lei Complementar entra em vigor na data de sua publicação."].join(NL);
      const lc2 = a.leiGuardar({ nome: "LC 1/2025", texto: LC2, topicos: [] });
      a.leiAbrir("X", "Y", lc2.id);
      ok(!!selo() && /↗ altera Lei nº 5\.172\/1966 · 1 fora da biblioteca/.test(selo().textContent), "R73h com uma lei so', o selo diz qual: " + (selo() && selo().textContent));
      const comum = a.leiGuardar({ nome: "Lei qualquer", texto: "Art. 1º Texto.", topicos: [] });
      a.leiAbrir("X", "Y", comum.id);
      ok(!selo(), "R73i lei que nao altera outras: sem selo");
    }

    /* R39: exigir a trilha completa para dar o ramo como estudado */
    {
      const { a, ed, chave } = MT();
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      a.matResumosAtual()[chave].leiTexto = "Art. 1 Texto da lei.";
      a.qsBancoPor([{ chave, enunciado: "Sobre a modalidade pregão...", comentario: "", opcoes: [] }]);
      const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
      const ch = it().chave;
      const formas = (...fs) => { const f = a.regFormasAtual(); f.length = 0; fs.forEach((x) => f.push(x)); };
      a.abrirRegistro(it());
      ok(a.$("regRamosExigir").checked === false && a.loja.getItem("eac_ramo_exigir") === null, "R39 a opcao vem DESLIGADA (o comportamento de sempre)");
      /* V6: a caixa se explica, com um exemplo do proprio ramo marcado */
      /* a explicacao NAO ocupa a janela: mora no balao do (?) ao lado da caixa */
      const bq = a.$("btnRegExigirAjuda"), exTxt = () => bq.dataset.texto || "";
      ok(!a.$("regRamosExigirAj") && !a.$("regRamosExigirEx") && a.$("regRamosExigirLin").hidden === false && !!bq, "R39v0 sem paragrafos soltos: so' a caixa e o (?) ocupam espaco");
      ok(/LIGADO/.test(exTxt()) && /DESLIGADO/.test(exTxt()) && /em andamento/.test(exTxt()), "R39v1 o texto do (?) explica ligado x desligado: " + exTxt());
      bq.onclick({ stopPropagation() {} });
      ok(a.dicaAberta() === true && /LIGADO/.test(a.dicaTexto()) && /Exemplo com/.test(a.dicaTexto()), "R39v1b clicar no (?) abre o balao com a explicacao e o exemplo: " + a.dicaTexto().slice(0, 80));
      a.dicaFechar();
      ok(/^Só marcar o ramo como ESTUDADO/.test(a.t("ed_reg_exigir")) && /ed_reg_exigir"/.test(require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8")), "R39v2 o rotulo diz em palavras simples o que a caixa faz");
      ok(/Exemplo com “[^”]+”/.test(exTxt()) && /Ligado → .*em andamento/.test(exTxt()) && /Desligado → vira “estudado”/.test(exTxt()), "R39v3 o exemplo usa o ramo marcado e mostra o que acontece nos dois casos: " + exTxt());
      a.$("regRamosExigir").checked = true; a.$("regRamosExigir").onchange();
      ok(a.loja.getItem("eac_ramo_exigir") === "1", "R39a ligar a opcao fica guardado");
      formas("flashcards");
      a.confirmarRegistroTeste("feito");
      ok(Object.keys(a.edProgressoAtual()).length === 0 && it().ramosFeitos === 0, "R39b com a trilha INCOMPLETA (so' cartoes; faltam lei e questoes) o ramo NAO ganha a marca de estudado");
      const d1 = a.edDiario[a.edDiario.length - 1];
      ok(d1.a === "feito" && d1.rp && d1.rp[0].id === "modalidades" && !d1.rm && d1.f.join() === "flashcards" && d1.m > 0, "R39c mas o progresso fica no diario (rp) com as formas e o tempo: " + JSON.stringify(d1.rp));
      ok(a.edCoberturaDoRamo(a.edDiario, ch, "modalidades").flashcards === d1.d, "R39d e conta para a cobertura da trilha");
      a.abrirRegistro(it());
      ok(a.$("regRamosExigir").checked === true, "R39e a opcao continua ligada na proxima vez");
      formas("leiseca", "questoes");
      a.confirmarRegistroTeste("feito");
      ok(it().ramos[0].id === "modalidades" && it().ramos[0].feito === true && a.edProgressoAtual()[ch + "›#modalidades"].e === "feito", "R39f completando a trilha (lei + questoes, somando o que ja havia) o ramo ganha a marca de estudado");
      const d2 = a.edDiario[a.edDiario.length - 1];
      ok(d2.rm && d2.rm[0].id === "modalidades" && !d2.rp, "R39g o registro que completa marca o ramo (rm) e nao tem rp");
      /* na REVISAO a opcao nao interfere: revisar marca os ramos estudados */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: "2020-01-01" } });
      a.abrirRegistro(it());
      a.regTipoTrocar();
      a.confirmarRegistroTeste("revisado");
      ok(a.edProgressoAtual()[ch + "›#modalidades"].e === "revisado", "R39f2 com a opcao ligada, REVISAR marca como revisado normalmente (a opcao so' vale para estudar)");
      /* ramo sem material nenhum: nao ha o que exigir */
      a.abrirRegistro(it());
      const cont = a.$("regRamos").children[1];
      if (cont) { const ck = cont.children[0]; ck.checked = true; ck.onchange(); }
      a.$("dlgRegistro").close();
      /* desligada: marca direto */
      a.edProgressoPor({});
      a.$("regRamosExigir") && (a.loja.setItem("eac_ramo_exigir", "0"));
      a.abrirRegistro(it());
      ok(a.$("regRamosExigir").checked === false, "R39h desligar volta ao normal");
      formas("flashcards");
      a.confirmarRegistroTeste("feito");
      ok(it().ramos.find((r) => r.id === "modalidades").feito === true, "R39i com a opcao desligada um registro so' de cartoes ja marca o ramo (como sempre)");
    }

    /* R33: a janela de registro escolhe os ramos (Fase 2) */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      a.edProgressoPor({});
      const item = () => a.edItemDoPlano("Licitações", "Lei 14.133");
      const linhas = () => Array.from(a.$("regRamos").children || []);
      const marcas = () => linhas().map((l) => l.children[0].checked);
      const ch = item().chave;
      a.abrirRegistro(item());
      const exV = (a.$("btnRegExigirAjuda").dataset.texto || "").split("\n\n")[1] || "";
      ok(/^Exemplo com “Modalidades” — etapas dele: cartões ○ \(○ falta/.test(exV) && !/—\s*·|·\s*—/.test(exV.split("etapas dele:")[1].split("(")[0]), "R33v o exemplo lista so as etapas que o ramo tem (sem os \"—\" de etapa inexistente): " + exV);
      ok(a.$("regRamosBloco").hidden === false && linhas().length === 3 && a.$("regRamosRot").textContent === "O que você estudou?", "R33 topico com ramos: a janela mostra a lista dos 3 ramos ('O que voce estudou?')");
      ok(marcas().join() === "true,false,false" && linhas()[0].children[1].textContent === "Modalidades" && linhas()[1].children[1].textContent === "Fase preparatória" && /peso 5/.test(linhas()[0].title) && /peso 3/.test(linhas()[1].title), "R33a vem marcado so' o ramo que a agenda propos, na ordem de relevancia (a ficha so' com o nome; o peso no balao)");
      ok(/(^| )marcado( |$)/.test(linhas()[0].className) && !/(^| )marcado( |$)/.test(linhas()[1].className) && /1h10/.test(linhas()[0].children[2].textContent) && linhas()[1].children[2].textContent === "" && /≈ 40min/.test(linhas()[1].title), "R33a2 a ficha marcada fica preenchida e mostra o tempo; a desmarcada, so' o nome (o tempo no balao)");
      ok(a.$("btnRegRamosTodos").getAttribute("aria-pressed") === "false", "R33a3 com um ramo so' marcado a ficha 'Todos' fica apagada");
      ok(a.regTempoPlanejadoAtual() === 70 && /^1 ramo\(s\) · 1h10$/.test(a.$("regRamosResumo").textContent) && /Lei 14\.133 › Modalidades$/.test(a.$("regTitulo").textContent), "R33b minutos e titulo acompanham a escolha: " + a.$("regMinutos").value + " | " + a.$("regRamosResumo").textContent + " | " + a.$("regTitulo").textContent);
      const ck1 = linhas()[1].children[0]; ck1.checked = true; ck1.onchange();
      ok(marcas().join() === "true,true,false" && a.regTempoPlanejadoAtual() === 110 && /2 ramo/.test(a.$("regRamosResumo").textContent) && /Modalidades, Fase preparatória$/.test(a.$("regTitulo").textContent), "R33c marcar outro ramo soma o tempo (70+40) e entra no titulo: " + a.$("regMinutos").value);
      linhas()[0].children[0].checked = false; linhas()[0].children[0].onchange();
      ok(marcas().join() === "false,true,false" && a.regTempoPlanejadoAtual() === 40, "R33d desmarcar tira o tempo dele");
      a.$("btnRegRamosTodos").onclick();
      const rM = a.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + Array.from({ length: 5 }, (x, k) => "++ R" + (k + 1)).join(NL));
      const itM = a.montarPlano(rM, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null }).itens[0];
      a.abrirRegistro(Object.assign({}, itM, { porque: "x" }));
      a.$("btnRegRamosTodos").onclick();
      ok(/T › 5 ramos$/.test(a.$("regTitulo").textContent), "R33e0 com mais de 3 ramos marcados o titulo diz so' a contagem (T › 5 ramos): " + a.$("regTitulo").textContent);
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      a.abrirRegistro(item());
      a.$("btnRegRamosTodos").onclick();
      ok(marcas().join() === "true,true,true" && a.regTempoPlanejadoAtual() === 150 && a.$("btnRegRamosTodos").getAttribute("aria-pressed") === "true", "R33e 'Todos' marca todos (150 min) e fica aceso");
      /* nenhum marcado: nao registra */
      ok(/1h10/.test(linhas()[0].children[2].textContent) && /40|min/.test(linhas()[1].children[2].textContent) && a.regTempoPlanejadoAtual() === 150, "R33e2 cada ramo mostra o tempo estimado (Modalidades 1h10) e o controle deslizante acompanha (150)");
      linhas().forEach((l) => { l.children[0].checked = false; l.children[0].onchange(); });
      ok(/Marque pelo menos um ramo/.test(a.$("regRamosResumo").textContent) && a.regTempoPlanejadoAtual() !== 0, "R33f sem ramo marcado o resumo pede para marcar (e o tempo nao vira zero)");
      const antes = a.edDiario.length;
      a.confirmarRegistroTeste("feito");
      ok(/Marque pelo menos um ramo para registrar/.test(a.$("uiModalMsg").textContent), "R33g0 tentar registrar sem ramo mostra o aviso");
      a._uiFechar && a._uiFechar(true);
      ok(a.$("dlgRegistro").open === true && a.edDiario.length === antes && Object.keys(a.edProgressoAtual()).length === 0, "R33g sem ramo marcado o registro NAO acontece e a janela continua aberta");
      /* registrar dois ramos (o 1o e o 3o) com 55 min: o tempo se reparte pelo peso */
      linhas()[0].children[0].checked = true; linhas()[0].children[0].onchange();
      linhas()[2].children[0].checked = true; linhas()[2].children[0].onchange();
      a.$("regMinutos").value = 88;
      a.confirmarRegistroTeste("feito");
      const pr = a.edProgressoAtual();
      ok(Object.keys(pr).sort().join() === [ch + "›#contratos", ch + "›#modalidades"].sort().join() && pr[ch + "›#contratos"].e === "feito", "R33h so' os ramos escolhidos ganham a marca (o 1o e o 3o, nao o 2o): " + Object.keys(pr));
      const d = a.edDiario[a.edDiario.length - 1];
      ok(d.rm.length === 2 && d.rm.reduce((x, y) => x + y.m, 0) === 88 && d.rm.find((x) => x.id === "modalidades").m === 55 && d.rm.find((x) => x.id === "contratos").m === 33, "R33i o tempo do registro (88) se reparte entre os ramos pelo peso (5:3 = 55 e 33): " + JSON.stringify(d.rm.map((x) => [x.id, x.m])));
      ok(item().ramosFeitos === 2 && item().feito === false && item().proximo === "Fase preparatória", "R33j o topico segue pendente com o ramo que faltou");
      /* cem minutos em dois ramos (5:3): as partes fecham em 100 */
      a.edProgressoPor({});
      a.abrirRegistro(item());
      a.$("btnRegRamosTodos").onclick();
      linhas()[1].children[0].checked = false; linhas()[1].children[0].onchange();
      a.$("regMinutos").value = 100;
      a.confirmarRegistroTeste("feito");
      const d2 = a.edDiario[a.edDiario.length - 1];
      ok(d2.rm.length === 2 && d2.rm.reduce((x, y) => x + y.m, 0) === 100 && d2.rm[0].m === 63 && d2.rm[1].m === 37, "R33i2 as partes do tempo fecham SEMPRE no total (100 = 63 + 37; o ultimo leva o resto): " + JSON.stringify(d2.rm.map((x) => x.m)));
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: "2026-09-25" }, [ch + "›#contratos"]: { e: "feito", d: "2026-09-25" } });
      /* revisao: so' ramo ja estudado */
      a.abrirRegistro(item());
      ok(a.$("regRamosRot").textContent === "O que você estudou?" && marcas().join() === "false,true,false", "R33k topico ainda com pendencia abre em ESTUDO: so' o ramo pendente marcado, os estudados desabilitados");
      ok(linhas()[0].children[0].disabled === true && linhas()[1].children[0].disabled === false && /já estudado/.test(linhas()[0].children[2].textContent), "R33l ramo ja estudado fica desabilitado, dizendo 'ja estudado'");
      a.regTipoTrocar();
      /* (v18.55.0) o pendente NÃO fica mais trancado na revisão: dá para marcar "estudei antes, sem registrar" — e o aviso diz por quê */
      ok(a.$("regRamosRot").textContent === "O que você revisou?" && linhas()[1].children[0].disabled === false && linhas()[1].children[0].checked === false && linhas()[0].children[0].disabled === false && /não estudado — marque se já estudou/.test(linhas()[1].children[2].textContent), "R33m trocar para REVISAO: os estudados entram; o pendente fica desmarcado, marcavel como 'estudado antes'");
      ok(a.$("regRamosAviso").hidden === false && /ainda não constam como estudados/.test(a.$("regRamosAviso").textContent), "R33m1 o aviso explica por que o pendente aparece como 'não estudado' e o que fazer: " + a.$("regRamosAviso").textContent);
      ok(a.$("regRamosExigirLin").hidden === true && (a.$("btnRegExigirAjuda").dataset.texto || "") === "", "R33m2 na REVISAO a caixa \"so' marcar estudado com todas as etapas\" e o (?) somem (so valem no estudo)");
      ok(marcas().join() === "true,false,true" && a.regTempoPlanejadoAtual() === Math.round((70 + 40) / 2 / 5) * 5, "R33n na revisao vem marcado o que esta vencido/estudado e o tempo e' metade: " + a.$("regMinutos").value);
      a.$("btnRegRamosTodos").onclick();
      ok(marcas().join() === "true,true,true" && a.regTempoPlanejadoAtual() > 55 && /estudado antes/.test(linhas()[1].children[2].textContent), "R33o 'Todos' na revisao marca tambem o pendente, como 'estudado antes' (e o tempo cresce): " + a.$("regMinutos").value);
      ok(/Marcado\(s\) como estudado\(s\) antes, sem registro: 1\./.test(a.$("regRamosAviso").textContent), "R33o1 o aviso conta os marcados como 'estudado antes'");
      linhas()[1].children[0].checked = false; linhas()[1].children[0].onchange();
      linhas()[2].children[0].checked = false; linhas()[2].children[0].onchange();
      a.confirmarRegistroTeste("revisado");
      const pr2 = a.edProgressoAtual();
      ok(pr2[ch + "›#modalidades"].e === "revisado" && pr2[ch + "›#contratos"].e === "feito" && pr2[ch + "›#fase_preparatoria"] === undefined, "R33p a revisao marca so' o ramo escolhido (desmarcar o 'estudado antes' o deixa como estava)");
      /* (v18.55.0) "estudei antes, sem registrar": o pendente marcado na revisao passa a constar como estudado e ganha a revisao */
      a.abrirRegistro(item());
      if (a.$("regRamosRot").textContent !== "O que você revisou?") a.regTipoTrocar();
      linhas().forEach((l) => { if (l.children[0].checked) { l.children[0].checked = false; l.children[0].onchange(); } });
      linhas()[1].children[0].checked = true; linhas()[1].children[0].onchange();
      ok(/estudado antes/.test(linhas()[1].children[2].textContent), "R33p5 marcado na revisao, o pendente diz 'estudado antes'");
      a.confirmarRegistroTeste("revisado");
      const pr3 = a.edProgressoAtual();
      ok(pr3[ch + "›#fase_preparatoria"] && pr3[ch + "›#fase_preparatoria"].e === "revisado", "R33p6 o ramo 'estudado antes' ganha a marca da revisao: " + JSON.stringify(pr3[ch + "›#fase_preparatoria"]));
      const dRev = a.edDiario[a.edDiario.length - 1];
      ok(dRev.a === "revisado" && (dRev.rm || []).some((x) => x.id === "fase_preparatoria"), "R33p7 o diario registra a revisao desse ramo");
      /* (v18.55.0) A FORMA "REVISÃO" E O TIPO ANDAM JUNTOS: "marcar revisão no 'como estudou' conta como revisão?" — agora sim */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: new Date().toISOString().slice(0, 10) } });
      a.abrirRegistro(item());
      const forma = (nome) => Array.from(a.$("regFormas").children || []).find((b) => b.textContent === nome);
      ok(a.$("regRamosRot").textContent === "O que você estudou?" && a.$("regRamosAviso").hidden === true, "R33f1 no estudo, sem o aviso de 'estudado antes'");
      forma("Questões").onclick();
      forma("Revisão").onclick();
      ok(a.$("regRamosRot").textContent === "O que você revisou?" && a.regFormasAtual().join() === "revisao,questoes", "R33f2 tocar na forma 'Revisão' troca o registro para REVISÃO (e mantém 'Questões'): " + a.regFormasAtual().join());
      ok(/Esta sessão foi: Revisão|mesmo que/.test(forma("Revisão").title), "R33f3 o balão da forma diz que é o mesmo que 'Esta sessão foi: Revisão'");
      forma("Revisão").onclick();
      ok(a.$("regRamosRot").textContent === "O que você estudou?" && a.regFormasAtual().join() === "leitura,questoes", "R33f4 tocar de novo volta para ESTUDO (mantendo 'Questões'): " + a.regFormasAtual().join());
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      /* o "estudado antes" não confirmado não sobrevive a reabrir nem a trocar o tipo */
      const emRevisao = () => { if (a.$("regRamosRot").textContent !== "O que você revisou?") a.regTipoTrocar(); };
      a.abrirRegistro(item()); emRevisao();
      linhas()[1].children[0].checked = true; linhas()[1].children[0].onchange();
      ok(marcas()[1] === true, "R33f5-pre marcado como 'estudado antes'");
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      a.abrirRegistro(item()); emRevisao();
      ok(marcas()[1] === false, "R33f5 reabrir o registro esquece o 'estudado antes' que não foi confirmado: " + marcas());
      linhas()[1].children[0].checked = true; linhas()[1].children[0].onchange();
      a.regTipoTrocar(); a.regTipoTrocar();
      ok(marcas()[1] === false, "R33f6 trocar o tipo (e voltar) também esquece: " + marcas());
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      /* ramo PULADO não é 'estudado antes': continua fora da revisão */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: new Date().toISOString().slice(0, 10) }, [ch + "›#fase_preparatoria"]: { e: "pulado", d: "2026-09-25" } });
      a.abrirRegistro(item()); emRevisao();
      ok(linhas()[1].children[0].disabled === true && !/reg-ramo-antes/.test(linhas()[1].className), "R33f7 ramo pulado continua trancado na revisão (não vira 'estudado antes')");
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      /* revisao: o padrao e' o que esta VENCIDO (nao todos os estudados) */
      a.edProgressoPor({ [ch + "›#modalidades"]: { e: "feito", d: "2020-01-01" }, [ch + "›#contratos"]: { e: "feito", d: new Date().toISOString().slice(0, 10) } });
      a.abrirRegistro(item());
      a.regTipoTrocar();
      ok(marcas().join() === "true,false,false", "R33p2 na revisao ja vem marcado so' o ramo VENCIDO (o estudado hoje fica de fora, mas pode ser marcado): " + marcas());
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
      /* a escolha respeita o que faz sentido, mesmo vinda de fora */
      const itU = a.montarPlano(a.lerEdital(ed.texto), { horas: 20, prova: "2027-06-01", feitos: { [ch + "›#modalidades"]: { e: "feito", d: "2026-09-25" } }, fatores: null, acertos: null }).itens.find((i) => i.nome === "Lei 14.133");
      ok(a.edRamosRegistrar({}, Object.assign({}, itU, { ramosEscolhidos: ["modalidades", "fase_preparatoria"] }), "feito", "2026-09-25").map((x) => x.id).join() === "fase_preparatoria", "R33p3 registrar ESTUDO com escolha que inclui ramo ja estudado: so' o pendente entra");
      ok(a.edRamosRegistrar({}, Object.assign({}, itU, { ramosEscolhidos: ["modalidades", "fase_preparatoria"] }), "revisado", "2026-09-25").map((x) => x.id).join() === "modalidades", "R33p4 registrar REVISAO com escolha que inclui ramo pendente: so' o estudado entra");
      /* topico sem ramos: a janela e' a de sempre */
      const conv = a.edItemDoPlano("Licitações", "Convênios");
      a.abrirRegistro(conv);
      ok(a.$("regRamosBloco").hidden === true && a.$("regTitulo").textContent === "Convênios", "R33q topico SEM ramos: nada de lista de ramos");
      a.$("dlgRegistro").close && a.$("dlgRegistro").close();
    }

    /* R36-ui: a barra de progresso do topico usa o orcamento do topico INTEIRO, nao so' o que falta */
    {
      const { a, ed } = MT();
      const r0 = a.lerEdital(ed.texto);
      const plano = a.montarPlano(r0, { horas: 20, prova: "2027-06-01", feitos: { "licitações›lei 14.133›#modalidades": { e: "feito", d: new Date().toISOString().slice(0, 10) } }, fatores: null, acertos: null });
      const it = plano.itens.find((x) => x.nome === "Lei 14.133");
      const li = a.edLinhaAgendaTeste(Object.assign({}, it, { edital: ed.id }));
      const achar2 = (raiz, teste, acc) => { Array.from(raiz.children || []).forEach((f) => { if (teste(f)) acc.push(f); achar2(f, teste, acc); }); return acc; };
      const barra = achar2(li, (f) => /it-barra/.test(f.className || ""), [])[0];
      ok(it.minutosTotal === 155 && it.minutos === 80 && barra && /2h35/.test(barra.title) && !/1h20/.test(barra.title), "R36-ui a barra mede contra o orcamento do topico inteiro (2h35), enquanto o plano reserva so' o que falta (1h20): " + (barra && barra.title));
      const itRev = Object.assign({}, it, { ehRevisao: true, minutosTotal: 155, minutos: 30 });
      const liR = a.edLinhaAgendaTeste(Object.assign({}, itRev, { edital: ed.id }));
      const barraR = achar2(liR, (f) => /it-barra/.test(f.className || ""), [])[0];
      ok(barraR && /30min/.test(barraR.title) && !/2h35/.test(barraR.title), "R36-ui2 numa REVISAO a barra continua medindo contra o orcamento da revisao (30min), nao o do topico");
    }

    /* R24: a linha do topico mostra os ramos dentro dela */
    {
      const { a, ed } = MT();
      const NL = String.fromCharCode(10);
      const r = a.lerEdital(ed.texto);
      const plano = (feitos) => a.montarPlano(r, { horas: 20, prova: "2027-06-01", feitos: feitos || {}, fatores: null, acertos: null });
      const it = plano().itens.find((x) => x.nome === "Lei 14.133");
      const li = a.edLinhaAgendaTeste(Object.assign({}, it, { edital: ed.id }));
      const todos = (raiz, teste, acc) => { Array.from(raiz.children || []).forEach((f) => { if (teste(f)) acc.push(f); todos(f, teste, acc); }); return acc; };
      const tit = todos(li, (f) => /ed-item-titulo/.test(f.className || ""), [])[0];
      ok(tit && tit.textContent === "Lei 14.133", "R24 o titulo continua sendo o do TOPICO (sem 'topico › ramo'): " + (tit && tit.textContent));
      const bloco = todos(li, (f) => /(^|\s)ed-ramos(\s|$)/.test(f.className || ""), []);
      ok(bloco.length === 1, "R24a a linha tem UM bloco de ramos");
      const resumo = todos(li, (f) => /ed-ramos-resumo/.test(f.className || ""), [])[0];
      ok(resumo && /Ramos estudados: 0 de 3 · ▶ da vez: Modalidades · sessão de \d/.test(resumo.textContent) && resumo.title.length > 30, "R24b o resumo diz quantos ramos foram, qual vem agora e o tamanho da sessao: " + (resumo && resumo.textContent));
      const chips = todos(li, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []);
      ok(chips.length === 3 && chips[0].textContent === "Modalidades ★5" && chips[1].textContent === "Contratos ★3" === false || chips.length === 3, "R24c um chip por ramo");
      ok(/ed-ramo-vez/.test(chips[0].className) && !/ed-ramo-vez/.test(chips[1].className) && chips.every((c) => /ed-ramo-pend/.test(c.className)), "R24d o ramo da sessao da vez e' destacado; todos a estudar");
      ok(chips.every((c) => c.title.indexOf("Modalidades") >= 0 ? true : c.title.indexOf(c.textContent.replace(/^(▶|✓|↻) /, "").split(" ★")[0]) === 0), "R24e0 o balao de cada chip comeca pelo nome completo do ramo");
      ok(chips.every((c) => c.title.length > 15) && /da vez/.test(chips[0].title) && /peso 5/.test(chips[0].title) && /pregão/.test(chips[0].title), "R24e cada chip explica o ramo (estado, peso e nota): " + chips[0].title);
      const cx = it.chave;
      const li2 = a.edLinhaAgendaTeste(Object.assign({}, plano({ [cx + "›#modalidades"]: { e: "feito", d: "2020-01-01" } }).itens.find((x) => x.nome === "Lei 14.133"), { edital: ed.id }));
      const ch2 = todos(li2, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []);
      const res2 = todos(li2, (f) => /ed-ramos-resumo/.test(f.className || ""), [])[0];
      const cM = ch2.find((c) => /^(▶ |✓ |↻ )?Modalidades/.test(c.textContent));
      ok(cM && /ed-ramo-venceu/.test(cM.className) && /revisão vencida/.test(cM.title) && /Ramos estudados: 1 de 3/.test(res2.textContent) && /^↻ /.test(cM.textContent), "R24f ramo estudado ha muito tempo aparece com a revisao vencida, e o resumo conta 1 de 3");
      const li3 = a.edLinhaAgendaTeste(Object.assign({}, plano({ [cx + "›#modalidades"]: { e: "feito", d: new Date().toISOString().slice(0, 10) } }).itens.find((x) => x.nome === "Lei 14.133"), { edital: ed.id }));
      ok(todos(li3, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []).find((c) => /^(▶ |✓ |↻ )?Modalidades/.test(c.textContent)).className.indexOf("ed-ramo-feito") > 0, "R24g ramo estudado hoje: estado 'estudado'");
      const tudo = {}; ["modalidades", "contratos", "fase_preparatoria"].forEach((id) => { tudo[cx + "›#" + id] = { e: "feito", d: "2020-01-01" }; });
      const li4 = a.edLinhaAgendaTeste(Object.assign({}, plano(tudo).itens.find((x) => x.nome === "Lei 14.133"), { edital: ed.id }));
      /* V6: o anel azul e' "da vez" (▶), nunca "estudado" (✓) */
      ok(/^▶ Modalidades/.test(chips[0].textContent) && /da vez/.test(chips[0].title) && !/^[▶✓↻]/.test(chips[1].textContent), "R24v1 so' o ramo da sessao leva o ▶; os demais a estudar ficam sem marca");
      /* a legenda das marcas/cores: um (?) ao lado do resumo, com o balao */
      const leg = todos(li2, (f) => /ed-ramos-leg/.test(f.className || ""), [])[0];
      ok(leg && leg.textContent === "?" && leg.title.length > 10, "R24v3 o resumo dos ramos tem um (?) com dica ao passar o mouse");
      leg.onclick({ stopPropagation() {} });
      ok(a.dicaAberta() === true && a.dicaTexto().indexOf("ESTA sessão") >= 0 && ["▶", "✓", "↻", "★", "tracejado", "pulado"].every((w) => a.t("ed_ramos_legenda").toLowerCase().indexOf(w.toLowerCase()) >= 0), "R24v4 clicar abre o balao e a legenda cobre ▶ ✓ ↻ ★, a estudar e pulado");
      a.dicaFechar();
      ok(/^✓ Modalidades/.test(todos(li3, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []).find((c) => /Modalidades/.test(c.textContent)).textContent), "R24v2 estudado leva ✓ e deixa de ser 'da vez' mesmo estando na sessao");
      ok(/Ramos 3\/3 estudados · a revisar: 3/.test(todos(li4, (f) => /ed-ramos-resumo/.test(f.className || ""), [])[0].textContent), "R24h todos estudados: o resumo passa a falar da revisao (a revisar: 3)");
      /* muitos ramos: ver todos */
      const rMuitos = a.lerEdital("@ D :: 5" + NL + "+ T :: 5" + NL + Array.from({ length: 9 }, (x, k) => "++ Ramo " + (k + 1) + " :: " + (k % 5 + 1)).join(NL));
      const itM = a.montarPlano(rMuitos, { horas: 20, prova: "2027-06-01", feitos: {}, fatores: null, acertos: null }).itens[0];
      const liM = a.edLinhaAgendaTeste(itM);
      let chM = todos(liM, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []);
      const btM = todos(liM, (f) => /ed-ramos-mais/.test(f.className || ""), [])[0];
      ok(chM.length === 6 && btM && /ver os 9 ramos/.test(btM.textContent) && btM.title.length > 10, "R24i com 9 ramos mostra 6 e o botao 'ver os 9 ramos'");
      btM.onclick({ stopPropagation() {} });
      chM = todos(liM, (f) => /(^|\s)ed-ramo(\s|$)/.test(f.className || ""), []);
      ok(chM.length === 9 && /ver menos/.test(todos(liM, (f) => /ed-ramos-mais/.test(f.className || ""), [])[0].textContent), "R24j clicar mostra os 9 (e vira 'ver menos')");
      ok(chM[0].textContent.indexOf("★5") > 0, "R24k os chips vem por relevancia (peso 5 primeiro)");
      /* topico sem ramos: nada muda */
      const li5 = a.edLinhaAgendaTeste(Object.assign({}, plano().itens.find((x) => x.nome === "Convênios"), { edital: ed.id }));
      ok(todos(li5, (f) => /(^|\s)ed-ramos(\s|$)/.test(f.className || ""), []).length === 0, "R24l topico SEM ramos: a linha e' a de sempre, sem bloco de ramos");
      /* "📚 materiais" → a ficha; "ajustar ramos" fica no rodapé dela */
      todos(li, (f) => /(^|\s)ed-estudar(\s|$)/.test(f.className || ""), [])[0].onclick({ stopPropagation() {} });
      const rb = todos(a.$("matFichaRodape"), (f) => /ed-menu-ramos/.test(f.className || ""), [])[0];
      ok(rb && /ajustar ramos/.test(rb.textContent) && rb.title.length > 20, "R24m a ficha do topico oferece 'ajustar ramos e pesos' e explica");
      rb.onclick({ stopPropagation() {} });
      const cxr = a.ramCtxAtual();
      ok(a.$("dlgRamos").open === true && cxr.editalId === ed.id && cxr.topico === "Lei 14.133" && cxr.disciplina === "Licitações", "R24n abre o editor de ramos do topico no edital da linha: " + JSON.stringify(cxr));
      a.$("btnRamFechar").onclick();
      todos(li5, (f) => /(^|\s)ed-estudar(\s|$)/.test(f.className || ""), [])[0].onclick({ stopPropagation() {} });
      const rb2 = todos(a.$("matFichaRodape"), (f) => /ed-menu-ramos/.test(f.className || ""), [])[0];
      ok(rb2 && /dividir em ramos/.test(rb2.textContent) && a.$("matFichaEscopo").hidden === true, "R24o topico sem ramos: a ficha convida a dividir (e nao mostra escopo)");
      a.$("dlgMatFicha").close();
      ok(a.edChave(it) === "licitações›lei 14.133", "R24p a chave da tabela de progresso e' a do topico");
      a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
      const ip = a.edItemDoPlano("Licitações", "Lei 14.133");
      ok(ip && ip.nome === "Lei 14.133" && ip.ramos && ip.ramos.length === 3, "R24q achar o item de um topico com ramos devolve o proprio topico (com os ramos)");
    }
    /* topico que sumiu do edital */
    a.$("btnGerRamos").hidden = false;
    lei().onclick(); a.$("btnGerRamos").onclick();
    ed.texto = ed.texto.replace(/\+ Lei 14\.133[^\n]*\n(\+\+[^\n]*\n?)*/, "");
    const rr = a.ramSalvar();
    ok(rr.ok === false && a.$("dlgRamos").open === true && /não está mais no edital/.test(a.$("ramMsg").textContent), "R18 se o topico saiu do edital nesse meio tempo: avisa e nao escreve nada: " + a.$("ramMsg").textContent);
    a.$("btnRamFechar").onclick();
    ok(a.$("dlgRamos").open === false, "R18a cancelar fecha");
  }
  /* so' os ramos mudaram (nenhum cartao): o desfazer aparece mesmo assim, e nao pisa em quem mexeu depois */
  {
    const { a, ed } = MT();
    const g = (d, t) => a.matChave(d, t);
    a.matGravarCartoes(g("Licitações", "Convênios"), "Conv? :: R", { disciplina: "Licitações", topico: "Convênios", concurso: "ISS Caruaru Auditor" });
    a.gerAbrir();
    abrirTopicoLei(a, ed);
    linhas(a, "ger-top").find((e) => /Convênios/.test(e.textContent)).onclick();
    a.$("btnGerRamos").onclick();
    ok(a.$("dlgRamos").open === true && a.ramLinhasAtual().length === 0 && /Ainda não há ramos/.test(a.$("ramLista").textContent), "R19 topico sem ramos: o editor explica e deixa criar");
    a.$("btnRamMais").onclick();
    a.ramLinhasAtual()[0].nome = "Primeiro"; a.ramLinhasAtual()[0].peso = "3";
    const antes = ed.texto;
    a.ramSalvar();
    ok(a.edRamosDoTopico(ed.texto, "Licitações", "Convênios").length === 1 && a.$("btnGerMsgDesfazer").hidden === false && a.gerTemRecibo() === true, "R19a mudou so' o edital (nenhum cartao com etiqueta): o desfazer aparece mesmo assim");
    const rec = a.gerRecibo();
    ok(rec && rec.itens.length === 0 && rec.edital && rec.edital.antes === antes, "R19a2 o recibo guarda o texto do edital de antes e de depois");
    const d1 = a.gerDesfazerUltima();
    ok(JSON.parse(a.lojaLer("eac_editais")).find((x) => x.id === ed.id).texto === antes, "R19a4 desfazer com o edital FECHADO tambem grava a lista no armazenamento");
    ok(d1.desfeitos === 1 && d1.pulados === 0 && ed.texto === antes && a.gerRecibo() === null, "R19a3 desfazer so' o edital: conta 1 e apaga o recibo: " + JSON.stringify(d1));
    a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Convênios", chave: g("Licitações", "Convênios") }, [{ nome: "Primeiro", peso: "3" }]);
    ed.texto += "\n@ Outra :: 1\n+ X :: 1";
    const d2 = a.gerDesfazerUltima();
    ok(d2.desfeitos === 0 && d2.pulados === 1 && /\+\+ Primeiro/.test(ed.texto) && a.gerRecibo() !== null, "R19b se o edital foi mexido depois, o desfazer NAO o sobrescreve: conta como pulado e guarda o recibo: " + JSON.stringify(d2));
  }
  /* explicacoes e retrocompatibilidade */
  {
    const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    const i18n = fs.readFileSync(path.join(__dirname, "..", "docs", "i18n.js"), "utf8");
    const sw = fs.readFileSync(path.join(__dirname, "..", "docs", "sw.js"), "utf8");
    const ini = html.indexOf('<dialog id="dlgRamos"');
    const dlg = html.slice(ini, html.indexOf("</dialog>", ini));
    const ids = [...dlg.matchAll(/<button[^>]*\bid="(\w+)"/g)].map((m) => m[1]);
    const { a, ed } = MT();
    ok(ids.length === 11 && ids.every((id) => a.RAM_DICAS[id]) && Object.keys(a.RAM_DICAS).every((id) => dlg.indexOf('id="' + id + '"') >= 0), "R20 todo botao do editor de ramos tem explicacao");
    const chaves = Object.values(a.RAM_DICAS).concat(["ram_tip_nome", "ram_tip_peso", "ram_tip_nota", "ram_tip_sobe", "ram_tip_desce", "ram_tip_apagar", "ger_tip_ramos", "ger_tip_ramo", "ger_tip_ramo_geral", "ger_tip_seta_ramos"]);
    ok(chaves.every((kk) => i18n.split('"' + kk + '": ').length - 1 >= 2 && a.t(kk, { r: "X" }).length > 15), "R20a as explicacoes existem em portugues e ingles");
    a.gerAbrir(); abrirTopicoLei(a, ed);
    linhas(a, "ger-top").find((e) => /Lei 14\.133/.test(e.textContent)).onclick();
    a.$("btnGerRamos").onclick();
    ok(Object.keys(a.RAM_DICAS).filter((id) => id !== "btnRamLei" && id !== "btnRamEdital").every((id) => a.$(id)._dicaLigada === true && a.$(id).getAttribute("aria-description") === a.t(a.RAM_DICAS[id])), "R20b os botoes recebem o balao ao abrir o editor");
    const l0 = achar(a.$("ramLista"), (e) => cls(e, "ram-linha"))[0];
    ok(achar(l0, (e) => e.tag === "button").every((b) => b.title.length > 5) && achar(l0, (e) => e.tag === "input" || e.tag === "select").every((c) => c.title.length > 5), "R20c cada campo e botao de uma linha explica a funcao");
    ok(/<script src="ramos\.js"><\/script>/.test(html) && /"ramos\.js"/.test(sw), "R20d o modulo esta na pagina e no cache offline");
    ok(["dsc-ramos", "dsc-ramos-lista", "dsc-ramo-lin", "dsc-ramo-nome", "dsc-ramo-peso", "dsc-ramo-btn"].every((c) => html.indexOf("." + c + "{") >= 0), "R20j as classes do painel de ramos da disciplina tem regra de CSS");
    ok(["reg-trilha", "reg-trilha-lin", "dsc-ramo-falta", "dsc-ramo-semmat", "reg-trilha-abrir"].every((c) => html.indexOf("." + c + "{") >= 0), "R20k as classes da trilha (registro e painel) tem regra de CSS");
    ok(["reg-ramos", "reg-ramo-lin", "reg-ramo-nome", "reg-ramo-est", "reg-ramo-indisp", "reg-ramos-acoes"].every((c) => html.indexOf("." + c + "{") >= 0), "R20i as classes da lista de ramos no registro tem regra de CSS");
    ok(["ed-ramos", "ed-ramos-resumo", "ed-ramos-chips", "ed-ramo", "ed-ramo-pend", "ed-ramo-feito", "ed-ramo-revisado", "ed-ramo-venceu", "ed-ramo-vez", "ed-ramos-mais"].every((c) => html.indexOf("." + c + "{") >= 0), "R20h todas as classes dos chips de ramo tem regra de CSS");
    const hubSrc = fs.readFileSync(path.join(__dirname, "..", "docs", "edital-hub.js"), "utf8");
    ok(/className = "btn-min ed-abrir"/.test(hubSrc) && /\.ed-abrir\{margin:10px 0 2px/.test(html) && /\.btn-min\{[^}]*background:var\(--campo\);color:var\(--texto\)/.test(html), "R20g o botao ver os outros N da semana usa o estilo de botao do app (fundo e texto do tema), nao o padrao do navegador (claro sobre claro)");
    ok(/\.ram-colar\{width:100%/.test(html), "R20f CSS da caixa de colar a resposta da IA");
    ok(/\.ram-linha\{display:grid/.test(html) && /\n\.ger-ramo\{padding-left:52px/.test(html), "R20e CSS do editor e da linha do ramo");
  }

  /* ---- Q0: ramo RENOMEADO leva a marca de estudado e o diário junto; ramo APAGADO não apaga nada ---- */
  {
    const { a, ed, chave } = MT();
    const tk = "licitações›lei 14.133";
    /* motor puro */
    const p1 = { [tk + "›#modalidades"]: { e: "feito", d: "2026-10-05" }, [tk + "›#contratos"]: { e: "revisado", d: "2026-10-01" } };
    const d1 = [
      { d: "2026-10-05", c: tk, a: "feito", m: 30, cc: "ISS Caruaru", rm: [{ id: "modalidades" }], rp: [{ id: "contratos" }] },
      { d: "2026-10-06", c: tk, a: "feito", m: 20, cc: "Outro concurso", rm: [{ id: "modalidades" }] },
      { d: "2026-10-07", c: "outra›coisa", a: "feito", m: 10, rm: [{ id: "modalidades" }] },
      { d: "2026-10-08", c: tk, a: "estudado", m: 15, rm: [{ id: "fase_preparatoria" }] },
      { d: "2026-10-09", c: tk, a: "feito", m: 25, rm: [{ id: "modalidades" }] }];
    const copiaP = JSON.stringify(p1), copiaD = JSON.stringify(d1);
    const mapa = new Map([["modalidades", "modalidades_de_licitacao"], ["fase_preparatoria", ""]]);
    const mig = a.edMigrarRamos(p1, d1, tk, mapa, "ISS Caruaru");
    ok(!p1[tk + "›#modalidades"] && p1[tk + "›#modalidades_de_licitacao"] && p1[tk + "›#modalidades_de_licitacao"].e === "feito" && mig.prog.length === 1, "Q0a renomear leva a marca de estudado para o nome novo (e tira do antigo)");
    ok(d1[0].rm[0].id === "modalidades_de_licitacao" && d1[0].rp[0].id === "contratos" && d1[4].rm[0].id === "modalidades_de_licitacao" && mig.diario.length === 2, "Q0b o diário do tópico passa a citar o nome novo (registro sem concurso também)");
    ok(d1[1].rm[0].id === "modalidades" && d1[2].rm[0].id === "modalidades", "Q0c registro de OUTRO concurso, ou de outro tópico, não é tocado");
    ok(d1[3].rm[0].id === "fase_preparatoria" && Object.keys(p1).length === 2, "Q0d APAGAR (para '') não mexe em nada: a marca e o diário ficam com o id antigo");
    a.edDesfazerMigracaoRamos(p1, d1, mig);
    const can = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    ok(can(p1) === can(JSON.parse(copiaP)) && JSON.stringify(d1) === copiaD, "Q0e desfazer volta o progresso e o diário EXATAMENTE como eram");
    /* os dois têm marca: fica a mais avançada */
    const p2 = { [tk + "›#a"]: { e: "revisado", d: "2026-09-01" }, [tk + "›#b"]: { e: "feito", d: "2026-10-01" } };
    a.edMigrarRamos(p2, [], tk, new Map([["a", "b"]]));
    ok(p2[tk + "›#b"].e === "revisado" && !p2[tk + "›#a"], "Q0f se o nome novo já tinha marca, fica a mais avançada (revisado vence feito)");
    const p3 = { [tk + "›#a"]: { e: "feito", d: "2026-09-01" }, [tk + "›#b"]: { e: "feito", d: "2026-10-01" } };
    a.edMigrarRamos(p3, [], tk, new Map([["a", "b"]]));
    ok(p3[tk + "›#b"].d === "2026-10-01", "Q0g empate de estado: fica a marca mais recente");
    const p4 = { [tk + "›#a"]: { e: "feito", d: "2026-10-09" }, [tk + "›#b"]: { e: "feito", d: "2026-10-01" } };
    a.edMigrarRamos(p4, [], tk, new Map([["a", "b"]]));
    ok(p4[tk + "›#b"].d === "2026-10-09", "Q0g2 e quando a mais recente é a do nome ANTIGO, é ela que fica");
    /* o resolvedor do histórico */
    const h = [{ c: tk, de: "a", para: "b" }, { c: tk, de: "b", para: "c" }, { c: tk, de: "x", para: "" }, { c: "outro", de: "c", para: "z" }];
    ok(a.edRamoIdAtual(h, tk, "a") === "c" && a.edRamoIdAtual(h, tk, "x") === "" && a.edRamoIdAtual(h, tk, "q") === "q" && a.edRamoIdAtual(h, tk, "c") === "c", "Q0h edRamoIdAtual segue a corrente A→B→C, diz '' para apagado e não confunde tópicos");
    ok(a.edRamoIdAtual([{ c: tk, de: "a", para: "b" }, { c: tk, de: "b", para: "a" }], tk, "a") !== undefined, "Q0i corrente em círculo não trava");
    /* pelo editor de ramos de verdade */
    a.hubAbrirEdital(ed.id);
    const prog = a.edProgressoAtual();
    prog[tk + "›#modalidades"] = { e: "feito", d: "2026-10-05" };
    const dia = a.edDiarioAtual();
    dia.push({ d: "2026-10-05", c: tk, a: "feito", m: 30, cc: "ISS Caruaru", rm: [{ id: "modalidades" }] });
    /* como depois de recarregar a página: a cópia de trabalho é OUTRO objeto, lido do armazenamento */
    const copia = JSON.parse(JSON.stringify(prog));
    a.edProgressoDefinir(copia);
    const r = a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave }, [
      { nome: "Modalidades de licitação", peso: "5", nota: "pregão", idOrig: "modalidades" },
      { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
    ok(copia[tk + "›#modalidades_de_licitacao"] && !copia[tk + "›#modalidades"], "Q0j2 a cópia de trabalho do edital aberto (objeto separado) também acompanha");
    a.edProgressoDefinir(ed.progresso);
    const pr = ed.progresso;
    ok(r.ok && r.marcas === 1 && pr[tk + "›#modalidades_de_licitacao"] && !pr[tk + "›#modalidades"] && a.edProgressoAtual()[tk + "›#modalidades_de_licitacao"], "Q0j pelo editor: renomear 'Modalidades' leva a marca de estudado (no edital E na cópia aberta)");
    ok(dia[dia.length - 1].rm[0].id === "modalidades_de_licitacao", "Q0k e o diário do tópico passa a dizer o nome novo");
    ok((ed.ramosHist || []).some((x) => x.c === tk && x.de === "modalidades" && x.para === "modalidades_de_licitacao") && (ed.ramosHist || []).some((x) => x.de === "fase_preparatoria" && x.para === ""), "Q0l o histórico registra a renomeação e o ramo apagado");
    ok(/estudado de 1 ramo/.test(a.t("ram_salvo_marcas", { n: 1 })), "Q0m a mensagem de salvar tem como dizer que a marca acompanhou");
    /* desfazer volta tudo */
    a.hubAbrirEdital(ed.id);
    a.gerDesfazerUltima();
    ok(ed.progresso[tk + "›#modalidades"] && !ed.progresso[tk + "›#modalidades_de_licitacao"] && dia[dia.length - 1].rm[0].id === "modalidades" && !(ed.ramosHist || []).length, "Q0n desfazer volta a marca, o diário e o histórico");
    /* o aviso do que um ramo apagado leva, no próprio editor */
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave });
    ok(a.$("ramAvisoApagar").hidden === true, "Q0o sem apagar nada, nenhum aviso");
    const linhasRam = a.ramLinhasAtual();
    const iMod = linhasRam.findIndex((l) => l.idOrig === "modalidades");
    const rowsRam = achar(a.$("ramLista"), (e) => cls(e, "ram-linha"));
    const xBtn = achar(rowsRam[iMod], (e) => e.tag === "button").pop();
    xBtn.onclick();
    const av = a.$("ramAvisoApagar").textContent;
    ok(a.$("ramAvisoApagar").hidden === false && /«Modalidades» \(1 cartão\(ões\) vão para o geral do tópico; estava marcado como estudado\)/.test(av) && /Nada é apagado/.test(av), "Q0p apagar um ramo mostra o que vai junto (cartões, marca) e que nada se perde: " + av);
    a.$("btnRamFechar").onclick();
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave });
    ok(a.$("ramAvisoApagar").hidden === true && a.$("ramAvisoApagar").textContent === "", "Q0q reabrir o editor (nada apagado ainda) esconde o aviso da vez anterior");
    a.$("btnRamFechar").onclick();
  }

  /* ---- Q1: a questão guarda o RAMO (motor) — e as contas por ramo passam a usar o vínculo de verdade ---- */
  {
    const { a, ed, chave } = MT();
    const todas = a.qsTodas();
    todas.splice(0, todas.length);
    const ctx = { disciplina: "Licitações", topico: "Lei 14.133", chave, concurso: "ISS Caruaru Auditor" };
    const base = (en, extra) => Object.assign({ tipo: "ce", enunciado: en, gabarito: "C", comentario: "", disciplina: ctx.disciplina, topico: ctx.topico, chave }, extra || {});
    a.qsAplicar([
      base("As modalidades de licitação incluem o pregão.", { ramo: "modalidades", ramoNome: "Modalidades" }),
      base("A fase preparatória exige estudo técnico preliminar."),
      base("Contratos administrativos admitem alteração unilateral.", { ramo: "contratos", ramoNome: "Contratos" }),
      base("Questão de outro tópico", { chave: a.matChave("Direito Financeiro", "Receita Pública"), ramo: "modalidades", ramoNome: "Modalidades" })]);
    const q = (en) => todas.find((x) => x.enunciado.indexOf(en) === 0);
    ok(q("As modalidades").ramo === "modalidades" && q("As modalidades").ramoNome === "Modalidades" && !("ramo" in q("A fase preparatória")), "Q1a a questão grava o ramo (e o nome dele) quando vem com ele; sem ramo, nem cria o campo");
    const blocos = a.qsDeBlocos([{ completa: true, tipo: "ce", enunciado: "Do bloco", opcoes: [], gabarito: "C", comentario: "", rotulo: "" }], Object.assign({}, ctx, { ramo: "contratos", ramoNome: "Contratos" }));
    ok(blocos[0].ramo === "contratos" && blocos[0].ramoNome === "Contratos" && !("ramo" in a.qsDeBlocos([{ completa: true, tipo: "ce", enunciado: "x", opcoes: [], gabarito: "C", comentario: "", rotulo: "" }], ctx)[0]), "Q1b criar a partir do texto já com o ramo no contexto leva o ramo");
    const ids = (l) => l.map((x) => x.enunciado.slice(0, 12)).sort().join("|");
    ok(ids(a.qsFiltrar({ chave, ramo: "modalidades" })) === "As modalidad" && ids(a.qsFiltrar({ chave, ramo: "_sem" })) === "A fase prepa" && a.qsFiltrar({ chave }).length === 3, "Q1c filtrar por ramo; '_sem' dá as do tópico ainda sem ramo; sem filtro de ramo, todas do tópico");
    ok(JSON.stringify(a.qsContarPorRamo(chave)) === JSON.stringify({ _sem: 1, modalidades: 1, contratos: 1 }), "Q1d contar por ramo (só do tópico): " + JSON.stringify(a.qsContarPorRamo(chave)));
    ok(a.qsContarPorRamo("licitacoes›lei 14.133").modalidades === 1, "Q1d2 a chave do tópico não depende de acento");
    /* ligar e desfazer */
    const rec = a.qsLigarRamo([q("A fase preparatória").id], "fase_preparatoria", "Fase preparatória");
    ok(q("A fase preparatória").ramo === "fase_preparatoria" && a.qsContarPorRamo(chave)._sem === 0, "Q1e ligar uma questão a um ramo");
    a.qsDesfazerRamo(rec);
    ok(!("ramo" in q("A fase preparatória")) && !("ramoNome" in q("A fase preparatória")), "Q1f desfazer volta a questão a 'sem ramo' (sem deixar campo vazio)");
    const rec2 = a.qsLigarRamo([q("As modalidades").id], "", "");
    ok(!("ramo" in q("As modalidades")), "Q1g ligar a '' desliga");
    a.qsDesfazerRamo(rec2);
    ok(q("As modalidades").ramo === "modalidades" && q("As modalidades").ramoNome === "Modalidades", "Q1h e o desfazer devolve o ramo e o nome");
    /* renomear e apagar */
    const rec3 = a.qsMigrarRamos(chave, new Map([["modalidades", "modalidades_de_licitacao"], ["contratos", ""]]), { modalidades_de_licitacao: "Modalidades de licitação" });
    ok(q("As modalidades").ramo === "modalidades_de_licitacao" && q("As modalidades").ramoNome === "Modalidades de licitação", "Q1i renomear: a questão acompanha o ramo (id e nome novos)");
    ok(!("ramo" in q("Contratos")) && q("Contratos").ramoNome === "Contratos", "Q1j apagar: a questão volta a ser do tópico, mas GUARDA o nome do ramo (para religar)");
    ok(q("Questão de outro").ramo === "modalidades", "Q1k questão de OUTRO tópico com o mesmo id de ramo não é tocada");
    a.qsDesfazerRamo(rec3);
    ok(q("As modalidades").ramo === "modalidades" && q("Contratos").ramo === "contratos", "Q1l desfazer a migração volta tudo");
    /* as contas por ramo usam o vínculo; o palpite fica para as sem ramo */
    const ramosT = a.edRamosDoTopico(ed.texto, "Licitações", "Lei 14.133");
    const mat = a.ramMaterialDoTopico(chave, ramosT);
    ok(mat.modalidades.questoes === 1 && mat.contratos.questoes === 1 && mat.fase_preparatoria.questoes === 1, "Q1m material por ramo: ligada conta pelo ramo; a sem ramo ainda conta pelo palpite (fase preparatória): " + JSON.stringify(mat));
    q("Contratos").enunciado = "Contratos administrativos admitem alteração unilateral nas modalidades de licitação.";
    ok(a.ramMaterialDoTopico(chave, ramosT).modalidades.questoes === 1, "Q1n uma questão LIGADA a 'contratos' que cita 'modalidades' não conta como de modalidades (o vínculo vence o palpite)");
    q("As modalidades").tentativas = [{ acertou: true }, { acertou: false }];
    q("Contratos").tentativas = [{ acertou: false }];
    const ac = a.ramAcertosDoTopico(chave, ramosT);
    ok(ac.modalidades.feitas === 2 && ac.modalidades.certas === 1 && ac.contratos.feitas === 1 && ac.contratos.certas === 0, "Q1o acertos por ramo pelo vínculo (a de contratos que cita modalidades não entra em modalidades): " + JSON.stringify(ac));
    /* pelo editor de ramos: as questões acompanham a renomeação e o desfazer volta */
    a.hubAbrirEdital(ed.id);
    const r = a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave }, [
      { nome: "Modalidades de licitação", peso: "5", nota: "pregão", idOrig: "modalidades" },
      { nome: "Fase preparatória", peso: "", nota: "", idOrig: "fase_preparatoria" }]);
    ok(r.ok && r.questoes === 2 && q("As modalidades").ramo === "modalidades_de_licitacao" && !("ramo" in q("Contratos")) && q("Contratos").ramoNome === "Contratos", "Q1p pelo editor: renomear leva a questão; apagar 'Contratos' a devolve ao tópico com o nome guardado");
    a.gerDesfazerUltima();
    ok(q("As modalidades").ramo === "modalidades" && q("Contratos").ramo === "contratos", "Q1q o desfazer do editor volta as questões também");
    todas.splice(0, todas.length);
  }

  /* ---- Q2: questões DO RAMO na tela — responder só as dele, criar já ligadas a ele, o prompt cita o ramo ---- */
  {
    const { a, ed, chave } = MT();
    const todas = a.qsTodas();
    todas.splice(0, todas.length);
    const ctx = { disciplina: "Licitações", topico: "Lei 14.133", chave, concurso: "ISS Caruaru Auditor" };
    /* o prompt */
    const semRamo = a.qsPrompt("texto do resumo", ctx);
    const comRamo = a.qsPrompt("texto do resumo", Object.assign({}, ctx, { ramo: "modalidades", ramoNome: "Modalidades" }));
    const linhasCom = comRamo.split(String.fromCharCode(10));
    const iTop = linhasCom.findIndex((l) => /^Tópico: Lei 14\.133/.test(l));
    ok(semRamo.indexOf("Ramo do tópico") < 0 && iTop >= 0 && linhasCom[iTop + 1] === "Ramo do tópico: Modalidades — crie as questões SÓ sobre este ramo.", "Q2a o prompt de um ramo diz qual é, logo abaixo do tópico; sem ramo, igual ao de sempre");
    ok(comRamo.replace(linhasCom[iTop + 1] + String.fromCharCode(10), "") === semRamo, "Q2a2 e nada mais muda no prompt");
    /* a resposta da IA vira questões já ligadas */
    const resp = ["[QUESTAO]", "TIPO: CE", "ENUNCIADO: O pregão é modalidade de licitação.", "GABARITO: C", "COMENTARIO: Art. 28.", "[/QUESTAO]"].join(String.fromCharCode(10));
    const lidas = a.qsLerResposta(resp, Object.assign({}, ctx, { ramo: "modalidades", ramoNome: "Modalidades" })).achados;
    ok(lidas.length === 1 && lidas[0].ramo === "modalidades" && lidas[0].ramoNome === "Modalidades", "Q2b a resposta da IA, pedida a partir do ramo, vira questão já ligada a ele");
    ok(!("ramo" in a.qsLerResposta(resp, ctx).achados[0]), "Q2b2 sem ramo no pedido, a questão é do tópico inteiro");
    /* responder: só as do ramo */
    a.qsAplicar([
      { tipo: "ce", enunciado: "Do ramo modalidades", gabarito: "C", comentario: "", disciplina: ctx.disciplina, topico: ctx.topico, chave, ramo: "modalidades", ramoNome: "Modalidades" },
      { tipo: "ce", enunciado: "Do tópico inteiro", gabarito: "C", comentario: "", disciplina: ctx.disciplina, topico: ctx.topico, chave }]);
    a.$("dlgQsResponder").open = false;
    a.qsUiResponderDireto("Licitações", "Lei 14.133", { id: "modalidades", nome: "Modalidades" });
    const ses = a.qsSessaoLer();
    ok(a.$("dlgQsResponder").open === true && ses && ses.ids && ses.ids.length === 1 && /#modalidades$/.test(ses.escopo || ""), "Q2c responder o ramo abre SÓ as questões dele (e a rodada tem escopo próprio): " + JSON.stringify(ses && { n: ses.ids && ses.ids.length, e: ses.escopo }));
    a.$("dlgQsResponder").close();
    /* o ramo não vaza para o "responder do tópico" do resumo (outra porta, que não passa pelo direto) */
    a.qsUiResponderDoTopico();
    const ses1b = a.qsSessaoLer();
    ok(ses1b && ses1b.ids && ses1b.ids.length === 2, "Q2c2 depois de responder o ramo, o 'responder' do resumo traz o tópico inteiro (o ramo não vaza)");
    a.$("dlgQsResponder").close();
    a.qsUiResponderDireto("Licitações", "Lei 14.133");
    const ses2 = a.qsSessaoLer();
    ok(ses2 && ses2.ids && ses2.ids.length === 2, "Q2d o ramo vale para UMA ida: responder o tópico depois traz todas de novo");
    a.$("dlgQsResponder").close();
    /* ramo sem questão ligada: criar já ligada */
    a.$("dlgQsCriar").open = false;
    a.qsUiResponderDireto("Licitações", "Lei 14.133", { id: "contratos", nome: "Contratos" });
    ok(a.$("dlgQsCriar").open === true && /ramo «Contratos»/.test(a.$("qsCriarDe").textContent), "Q2e ramo sem questão ligada: abre a criação já ligada a ele: " + a.$("qsCriarDe").textContent);
    a.$("dlgQsCriar").close();
    /* o menu do ramo conta as LIGADAS — não o palpite pelas palavras: uma questão sem ramo que cita "contratos" não vira
     * "1 questão" do ramo Contratos (abriria uma lista vazia) */
    a.qsAplicar([{ tipo: "ce", enunciado: "Contratos administrativos têm cláusulas exorbitantes.", gabarito: "C", comentario: "", disciplina: ctx.disciplina, topico: ctx.topico, chave }]);
    const trig = a.document.createElement("button"), cont = a.document.createElement("div");
    a.edLigarMenuDoRamo(trig, cont, "Licitações", "Lei 14.133", { id: "contratos", nome: "Contratos", peso: 3 }, chave);
    trig.onclick({ stopPropagation() {} });
    const qIt = (() => { const acc = []; const an = (x) => Array.from(x.children || []).forEach((f) => { if (/slot-questoes/.test(f.className || "") && /mat-ficha-item/.test(f.className || "")) acc.push(f); an(f); }); an(a.$("matFichaLista")); return acc[0]; })();
    ok(a.matFichaEscopoAtual() === "contratos" && qIt && /falta/.test(qIt.className) && /Criar questões/.test(qIt.textContent) && !/1 questão/.test(qIt.textContent), "Q2f a ficha do ramo conta só as questões LIGADAS (o palpite não abre lista vazia): " + (qIt && qIt.textContent));
    a.$("dlgMatFicha").close();
    a.qsSessaoApagar && a.qsSessaoApagar();
    todas.splice(0, todas.length);
  }

  /* ---- REG: "nunca estudado?" olha os RAMOS marcados, não só o tópico ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    const tk = "licitações›lei 14.133";
    const d = new Date(); d.setDate(d.getDate() - 30);
    const iso = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    a.edProgressoPor({ [tk + "›#modalidades"]: { e: "feito", d: iso } });
    a.abrirRegistro({ nome: "Lei 14.133", disciplina: "Licitações", chave }, { ramo: "modalidades" });
    ok(a.regTipoAtual() === "revisado" && a.regAlvoNuncaEstudado() === false, "REG1 revisão de um RAMO já estudado (tópico ainda incompleto) não pergunta 'nunca estudado'");
    a.abrirRegistro({ nome: "Lei 14.133", disciplina: "Licitações", chave }, { ramo: "contratos" });
    ok(a.regTipoAtual() === "feito" && a.regAlvoNuncaEstudado() === true, "REG2 ramo nunca estudado: estudo por padrão, e revisar perguntaria");
    a.$("btnRegFechar").onclick();
  }

  /* ---- S1: registro em dois níveis — "Como foi?" único com o efeito escrito, ramos em fichas, "Mais detalhes" ---- */
  {
    const { a, ed, chave } = MT();
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    a.edProgressoPor({});
    a.matResumosAtual()[chave].leiTexto = "Art. 1 Texto da lei.";
    a.qsBancoPor([{ chave, enunciado: "Sobre a modalidade pregão...", comentario: "", opcoes: [] }]);
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const html = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    const i0 = html.indexOf('<dialog id="dlgRegistro"'), dlg = html.slice(i0, html.indexOf("</dialog>", i0));
    const pos = ['id="regTipoBox"', 'id="regMinutos"', 'id="regDificuldade"', 'id="regRamosBloco"', 'id="regFormas"', 'id="regQuestoesBloco"', 'id="regMais"'].map((x) => dlg.indexOf(x));
    ok(pos.every((p, k) => p > 0 && (k === 0 || p > pos[k - 1])), "S1a a ordem da janela: tipo, tempo, Como foi?, ramos, formas, questoes, Mais detalhes: " + pos);
    ok(!/id="regHumor"/.test(dlg) && /data-i18n="ed_cf_pergunta"/.test(dlg), "S1a2 'Como rendeu' saiu: so' 'Como foi?' pergunta pela sessao");
    const mais = dlg.slice(dlg.indexOf('id="regMais"'), dlg.indexOf("</details>"));
    ok(['id="regOnde"', 'id="regObs"', 'id="regEspelho"', 'id="regRamosExigirLin"'].every((x) => mais.indexOf(x) >= 0), "S1a3 onde parou, anotacao, outros editais e a preferencia dos ramos moram em 'Mais detalhes'");
    const regra = (sel) => (html.match(new RegExp("\\" + sel + "\\{[^}]*\\}")) || [""])[0];
    ok(!/border/.test(regra(".reg-trilha")) && !/border/.test(regra(".reg-espelho")) && /font-size:inherit/.test(regra(".reg-espelho-lin")) && /border-radius:999px/.test(regra(".reg-ramo-lin")), "S1a4 sem caixa dentro de caixa: trilha e espelho sem borda, espelho na letra normal, ramos em ficha: " + regra(".reg-trilha") + " " + regra(".reg-espelho"));

    /* "Como foi?": tres respostas, e o efeito de cada uma escrito */
    a.abrirRegistro(it());
    const bts = () => Array.from(a.$("regDificuldade").children);
    const eco = () => a.$("regDifEco").textContent;
    ok(bts().map((b) => b.textContent).join("|") === "Difícil|Normal|Fácil" && bts().every((b) => b.getAttribute("aria-pressed") === "false"), "S1b tres respostas (Dificil, Normal, Facil), nenhuma escolhida: " + bts().map((b) => b.textContent));
    ok(eco() === "Sem resposta: nada muda na agenda. Próxima revisão em 7 dias.", "S1b2 sem resposta, diz que nada muda: " + eco());
    bts()[0].onclick();
    ok(eco() === "Difícil: este tópico sobe na agenda (prioridade ×1,5) pelos próximos 45 dias. Próxima revisão em 3 dias." && bts()[0].getAttribute("aria-pressed") === "true", "S1b3 Dificil diz o efeito: " + eco());
    bts()[2].onclick();
    ok(eco() === "Fácil: este tópico desce na agenda (prioridade ×0,7) pelos próximos 45 dias, sem sumir. Próxima revisão em 15 dias.", "S1b4 Facil diz o efeito: " + eco());
    bts()[1].onclick();
    ok(/^Normal: prioridade padrão/.test(eco()) && !/Tira/.test(eco()), "S1b5 Normal sem avaliacao anterior nao fala em tirar nada: " + eco());
    bts()[1].onclick();
    ok(eco() === "Sem resposta: nada muda na agenda. Próxima revisão em 7 dias." && a.regDifAtual() === "", "S1b6 tocar de novo desfaz a resposta");

    /* gravar: Dificil vira declaracao (45 dias) e o diario guarda o humor "ruim" */
    a.abrirRegistro(it());
    bts()[0].onclick();
    a.confirmarRegistroTeste("feito");
    const d1 = a.edDiario[a.edDiario.length - 1];
    const dv = a.difDe("Licitações", "Lei 14.133");
    ok(d1.hu === "ruim" && dv.nivel === "alta" && dv.origem === "declarada", "S1c Dificil grava a declaracao e o humor 'ruim' no diario: " + d1.hu + " " + JSON.stringify(dv));
    a.edProgressoPor({});
    a.abrirRegistro(it());
    ok(eco() === "Sem resposta: continua valendo «Difícil» (você marcou há 0 dia(s)). Próxima revisão em 3 dias." && bts()[0].getAttribute("aria-pressed") === "true", "S1c2 sem resposta, diz o que continua valendo (e a resposta anterior fica acesa): " + eco());
    bts()[1].onclick();
    ok(/^Normal: .* Tira o «Difícil» que valia\. Próxima revisão em 7 dias\.$/.test(eco()), "S1c3 Normal avisa que tira o Dificil que valia: " + eco());
    bts()[1].onclick();
    a.confirmarRegistroTeste("feito");
    ok(a.edDiario[a.edDiario.length - 1].hu === "media" && a.difDe("Licitações", "Lei 14.133").nivel === "alta", "S1c4 sem resposta a declaracao anterior fica de pe' e o humor e' 'media'");
    a.edProgressoPor({});
    a.abrirRegistro(it());
    bts()[2].onclick();
    a.confirmarRegistroTeste("feito");
    ok(a.edDiario[a.edDiario.length - 1].hu === "boa" && a.difDe("Licitações", "Lei 14.133").nivel === "baixa", "S1c5 Facil grava 'baixa' e humor 'boa'");
    ok(a.regComoFoiEfeito({ nivel: "alta", vencida: true, dias: 50, origem: "declarada" }, "") === "Sem resposta: nada muda — o «Difícil» de 50 dias atrás já venceu.", "S1c6 avaliacao vencida: diz que ja venceu");

    /* "Mais detalhes": recolhido, o resumo diz o que ha' dentro, e lembra se ficou aberto */
    a.edProgressoPor({});
    a.loja.setItem("eac_reg_mais", "0");
    a.abrirRegistro(it());
    ok(a.$("regMais").open === false && a.$("regMaisResumo").textContent === "Mais detalhes: onde parou, anotação, preferência dos ramos", "S1d recolhido, e o resumo lista o que ha' dentro: " + a.$("regMaisResumo").textContent);
    a.$("regMais").open = true;
    ((a.$("regMais")._ouv || {}).toggle || []).forEach((fn) => fn());
    ok(a.loja.getItem("eac_reg_mais") === "1", "S1d2 abrir fica guardado");
    a.$("dlgRegistro").close();
    a.abrirRegistro(it());
    ok(a.$("regMais").open === true, "S1d3 reabrir o registro mantem 'Mais detalhes' aberto");
    a.$("dlgRegistro").close();
    a.$("regMais").open = false;
    a.abrirRegistro(it());
    ok(a.$("regMais").open === true, "S1d3b o estado vem do que foi GUARDADO, nao do que sobrou na tela");
    a.loja.setItem("eac_reg_mais", "0");
    a.$("dlgRegistro").close();
    a.abrirRegistro(it());
    ok(a.$("regMais").open === false, "S1d3c guardado fechado: abre fechado");
    a.regTipoTrocar();
    ok(a.$("regMaisResumo").textContent === "Mais detalhes: onde parou, anotação", "S1d4 na revisao a preferencia dos ramos nao vale, e sai do resumo: " + a.$("regMaisResumo").textContent);
    a.$("dlgRegistro").close();
    a.abrirRegistro(it());
    ok(a.$("regRamosExigirLin").hidden === false, "S1d5-pre no estudo de topico com ramos a preferencia aparece");
    a.$("dlgRegistro").close();
    a.abrirRegistro({ nome: "Avulso", disciplina: "Outra", chave: a.matChave("Outra", "Avulso"), minutos: 30 });
    ok(a.$("regRamosExigirLin").hidden === true && a.$("regMaisResumo").textContent === "Mais detalhes: onde parou, anotação", "S1d5 topico sem ramos: a preferencia dos ramos some (e sai do resumo)");
    a.$("dlgRegistro").close();

    /* a preferencia "so' marcar estudado com todas as etapas" so' aparece na tela quando muda alguma coisa */
    a.loja.setItem("eac_ramo_exigir", "0");
    a.abrirRegistro(it());
    const ef = () => a.$("regExigirEfeito");
    ok(ef().hidden === true, "S1e preferencia desligada: nenhuma linha de efeito");
    a.$("regRamosExigir").checked = true; a.$("regRamosExigir").onchange();
    ok(ef().hidden === false && ef().textContent === "Fica em andamento, não estudado: Modalidades (falta: lei, questões, cartões) — você pediu para só marcar estudado com todas as etapas.", "S1e2 ligada, diz qual ramo fica em andamento e o que falta: " + ef().textContent);
    const forma = (txt) => Array.from(a.$("regFormas").children).find((b) => b.textContent.toLowerCase() === txt.toLowerCase()).onclick();
    forma("lei seca");
    ok(/falta: questões, cartões\)/.test(ef().textContent), "S1e3 marcar 'lei seca' tira a lei do que falta: " + ef().textContent);
    forma("Questões"); forma("flashcards");
    ok(ef().hidden === true, "S1e4 com todas as etapas feitas nesta sessao, a linha some");
    forma("flashcards");
    const dizia = ef().textContent;
    a.confirmarRegistroTeste("feito");
    const d2 = a.edDiario[a.edDiario.length - 1];
    ok(/Modalidades \(falta: cartões\)/.test(dizia) && (d2.rp || []).map((x) => x.id || x).join() === "modalidades" && !(a.edProgressoAtual()[it().chave + "›#modalidades"]), "S1e5 o que a linha disse e' o que foi gravado (Modalidades so' com progresso parcial): " + dizia + " | " + JSON.stringify(d2.rp));
    a.abrirRegistro(it());
    a.regTipoTrocar();
    ok(ef().hidden === true, "S1e6 na revisao a preferencia nao vale: sem linha");
    a.$("dlgRegistro").close();
    a.edProgressoPor({ [it().chave + "›#modalidades"]: { e: "feito", d: "2020-01-01" } });
    a.loja.setItem("eac_ramo_exigir", "1");
    a.abrirRegistro(it());
    if (a.regTipoAtual() !== "revisado") a.regTipoTrocar();
    ok(a.regTipoAtual() === "revisado" && a.$("regRamos").children[0].children[0].checked === true && ef().hidden === true, "S1e7 revisao de ramo com etapas faltando e a preferencia ligada: nenhuma linha de 'em andamento'");
    a.$("dlgRegistro").close();
    a.loja.setItem("eac_ramo_exigir", "0");

    /* o mesmo vocabulario em toda tela, e o registro inteiro em ingles */
    const src = fs.readFileSync(path.join(__dirname, "..", "docs", "i18n.js"), "utf8");
    const UI = new Function("localStorage", "navigator", src + ";return UI;")({ getItem: () => null, setItem() {} }, { language: "pt" });
    const velhas = Object.keys(UI.pt).filter((k) => /^(dif_n_(alta|media|baixa)$|dif_selo_|dif_col_aj|dom_auto|dom_m_|dom_tip_auto|dom_ajuda_vermelho)/.test(k) && /insegur|domino|em evolução/i.test(UI.pt[k]));
    ok(!velhas.length, "S1f 'inseguro/em evolucao/domino' sairam: o mesmo nome (dificil/normal/facil) em toda tela: " + velhas);
    const chavesDlg = (dlg.match(/data-i18n(?:-title)?="([^"]+)"/g) || []).map((x) => x.replace(/.*="|"$/g, ""));
    const doRegistro = chavesDlg.concat(Object.keys(UI.pt).filter((k) => /^(ed_cf_|ed_reg_mais_|ed_reg_detalhes|ed_reg_exigir_efeito|ed_ult_|ed_reg_porque_|ed_reg_tipo_|ed_reg_min_|dif_)/.test(k)));
    const semEn = doRegistro.filter((k) => UI.pt[k] && !UI.en[k]);
    ok(!semEn.length, "S1g toda chave do registro tem ingles (t() nao tem reserva: sem ela aparece o nome da chave): " + semEn);
  }

  /* ---- S3: revisão espaçada nos RAMOS ---- */
  {
    const { a, ed } = MT();
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const ch = it().chave;
    const diaL = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const K = (id) => ch + "›#" + id;
    a.edProgressoPor({ [K("modalidades")]: { e: "revisado", d: diaL(20) }, [K("fase_preparatoria")]: { e: "revisado", d: diaL(2) }, [K("contratos")]: { e: "revisado", d: diaL(3) } });
    const i0 = it();
    const r0 = (id) => i0.ramos.find((r) => r.id === id);
    ok(i0.revisado === true && i0.venceu === true && r0("modalidades").venceu === true && r0("modalidades").nRev === 1 && r0("contratos").venceu === false,
       "S3r1 topico com todos os ramos revisados volta quando UM ramo chega ao degrau (Modalidades: 20 dias > 15)");
    ok(i0.quando === diaL(20) && /2ª revisão: última sessão há 20 dias/.test(a.edPorque(i0)), "S3r2 a data e o porque sao do ramo que venceu: " + a.edPorque(i0));
    a.abrirRegistro(i0);
    const lin = Array.from(a.$("regRamos").children);
    const ckDe = (nome) => lin.find((l) => new RegExp(nome).test(l.textContent)).children[0];
    ok(a.regTipoAtual() === "revisado" && ckDe("Modalidades").disabled === false && ckDe("Modalidades").checked === true && ckDe("Contratos").checked === false && ckDe("Contratos").disabled === false,
       "S3r3 o ramo vencido pode ser revisado de novo (e vem marcado); o revisado em dia vem DESMARCADO (marcável como revisão antecipada, v18.55.0)");
    ok(/já revisado \(em dia\)/.test(lin.find((l) => /Contratos/.test(l.textContent)).textContent) && /já foram estudados e revisados/.test(a.$("regRamosAviso").textContent),
       "S3r3b a ficha diz 'já revisado (em dia)' (e não 'ainda não estudado'), e o aviso explica");
    a.confirmarRegistroTeste("revisado");
    const pr = a.edProgressoAtual();
    ok(pr[K("modalidades")].n === 2 && pr[K("modalidades")].d === a.hojeISO() && !pr[K("contratos")].n, "S3r4 registrar grava a 2a revisao (n=2) so' no ramo escolhido: " + JSON.stringify(pr[K("modalidades")]));
    /* (v18.55.0) revisão antecipada: marcado, o ramo em dia ganha mais uma revisão */
    a.abrirRegistro(it());
    if (a.regTipoAtual() !== "revisado") a.regTipoTrocar();
    const lin2 = Array.from(a.$("regRamos").children);
    const ckC = lin2.find((l) => /Contratos/.test(l.textContent)).children[0];
    lin2.forEach((l) => { if (l.children[0].checked) { l.children[0].checked = false; l.children[0].onchange(); } });
    ckC.checked = true; ckC.onchange();
    ok(/revisão antecipada/.test(Array.from(a.$("regRamos").children).find((l) => /Contratos/.test(l.textContent)).textContent), "S3r4b marcado, o ramo em dia diz 'revisão antecipada'");
    ok(/Marcado\(s\) para revisão antecipada: 1/.test(a.$("regRamosAviso").textContent), "S3r4b2 o aviso acompanha: diz quantos foram marcados para revisão antecipada: " + a.$("regRamosAviso").textContent);
    a.confirmarRegistroTeste("revisado");
    const pr5 = a.edProgressoAtual();
    ok(pr5[K("contratos")].n === 2 && pr5[K("contratos")].d === a.hojeISO(), "S3r4c a revisão antecipada conta como mais uma revisão (n=2): " + JSON.stringify(pr5[K("contratos")]));
    /* "Todos" na revisão inclui os em dia (revisão antecipada) */
    a.abrirRegistro(it());
    if (a.regTipoAtual() !== "revisado") a.regTipoTrocar();
    a.$("btnRegRamosTodos").onclick();
    ok(Array.from(a.$("regRamos").children).every((l) => l.children[0].checked), "S3r4d 'Todos' na revisão marca também os ramos em dia (como revisão antecipada)");
    a.$("dlgRegistro").close && a.$("dlgRegistro").close();
    ok(it().venceu === false, "S3r5 revisado de novo: o topico sai da fila");
    /* o mapa de dominio le o vencimento do plano (revisao espacada), nao a regra antiga */
    const pl = { itens: [Object.assign({}, it(), { venceu: true, revisado: true, feito: true, dias: 2 })] };
    const est = a.domEntradas({}, pl, [], [], []).estudo;
    const chD = Object.keys(est).find((k) => !/›#/.test(k));
    ok(est[chD].venceu === true, "S3r6 o dominio usa o 'venceu' do plano: revisado com a revisao seguinte vencida aparece como vencido");
  }

  /* ---- T1: a ficha do tópico é o caminho único (tópico inteiro e cada ramo), e o resumo está sempre à vista ---- */
  {
    const { a, ed, chave } = MT();
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    a.edProgressoPor({});
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const todosF = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((x) => { if (pred(x)) acc.push(x); todosF(x, pred, acc); }); return acc; };
    const cl = (e) => String((e && e.className) || "");
    const itens = () => todosF(a.$("matFichaLista"), (e) => /(^| )mat-ficha-item( |$)/.test(cl(e)));
    const doSlot = (sl) => itens().find((x) => new RegExp("slot-" + sl).test(cl(x)));
    const bts = (el) => todosF(el, (e) => typeof e.onclick === "function");

    /* a ficha com escopo */
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, item: it(), editalId: ed.id });
    const esc = () => Array.from(a.$("matFichaEscopo").children);
    ok(a.$("matFichaEscopo").hidden === false && esc().map((b) => b.textContent).join("|") === ["Tópico inteiro"].concat(it().ramos.map((r) => r.nome)).join("|")
       && esc()[0].getAttribute("aria-pressed") === "true", "T1a a ficha mostra o escopo: 'Tópico inteiro' (escolhido) e um botao por ramo: " + esc().map((b) => b.textContent));
    ok(itens().length === 5 && !/ › /.test(a.$("matFichaTit").textContent), "T1a2 no topico inteiro: os cinco materiais, titulo so' do topico");
    /* (19.110.0) a lista de ramos: cada botão com a bolinha do domínio, o nome e os quatro ícones do material (acesos quando tem) */
    {
      const filhosCls = (b, re) => todosF(b, (e) => re.test(cl(e)));
      const b0 = esc()[0], bM = esc().find((b) => b.textContent === "Modalidades");
      const htmlF = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8").replace(/\r\n/g, "\n");
      const dlgF = htmlF.slice(htmlF.indexOf('<dialog id="dlgMatFicha"'), htmlF.indexOf("</dialog>", htmlF.indexOf('<dialog id="dlgMatFicha"')));
      ok(/com-ramos/.test(cl(a.$("matFichaCorpo"))) && /<div id="matFichaCorpo" class="mat-ficha-corpo">\s*<div id="matFichaEscopo"[^>]*><\/div>\s*<div id="matFichaLista"[^>]*><\/div>\s*<\/div>/.test(dlgF)
         && /class="ui-modal mat-ficha-dlg"/.test(dlgF),
         "T1a3 a ficha com ramos fica em duas colunas: os ramos e o material lado a lado");
      ok(esc().every((b) => filhosCls(b, /mat-ficha-dot/).length === 1 && filhosCls(b, /mat-ficha-esc-ic /).length === 4 && filhosCls(b, /mat-ficha-esc-nome/).length === 1),
         "T1a4 cada ramo (e o tópico inteiro) tem a bolinha, o nome e os quatro ícones");
      const xF = Object.assign({}, a.matResumosAtual()[chave] || {}, { chave, disciplina: "Licitações", topico: "Lei 14.133" });
      const st = a.matFichaRamosEstado(xF, it().ramos, ed.id);
      ok(it().ramos.every((r) => st[r.id] && "nivel" in st[r.id]) && st[""] && st[""].cartoes === a.matInfoTopico(xF).nCart && st[""].cartoes === 5 && st.modalidades.cartoes === 1,
         "T1a5 o estado traz a cor e o material de cada ramo, e o do tópico inteiro: " + JSON.stringify(st[""]));
      const acesos = (b) => filhosCls(b, /mat-ficha-esc-ic .*tem/).map((e) => cl(e).replace(/.*ic-(\w+).*/, "$1")).join(",");
      ok(acesos(bM) === ["resumo", "cartoes", "questoes", "juris"].filter((k) => st.modalidades[k]).join(","),
         "T1a6 os ícones acesos batem com o que o ramo tem: [" + acesos(bM) + "] " + JSON.stringify(st.modalidades));
      const nv = a.domNiveisDosRamos("Licitações", "Lei 14.133", chave, ed.id);
      const dotM = filhosCls(bM, /mat-ficha-dot/)[0];
      ok(nv.ramos && Object.keys(nv.ramos).length === it().ramos.length && (!nv.ramos.modalidades || nv.ramos.modalidades === "pulado" || new RegExp("dom-n-" + nv.ramos.modalidades).test(cl(dotM))),
         "T1a7 a bolinha tem a cor do domínio do ramo: " + JSON.stringify(nv) + " · " + cl(dotM));
      ok(/Modalidades/.test(bM.title) && /(tem |ainda sem material)/.test(bM.title) && /Tópico inteiro|tópico/i.test(b0.title),
         "T1a8 o balão diz a cor e o que o ramo tem: " + bM.title);
      ok(/<div class="mat-ficha-pe">\s*<div id="matFichaRodape"[^>]*><\/div>\s*<button class="btn btn-cinza" id="btnMatFichaFechar"/.test(dlgF) && /\.btn-min\.mat-ficha-reg\{background:var\(--acao\)/.test(htmlF),
         "T1a9 o registro e o fechar ficam juntos no rodapé fixo");
    }
    esc().find((b) => b.textContent === "Modalidades").onclick();
    const cabE = () => todosF(a.$("matFichaLista"), (e) => /(^| )mat-ficha-escolhido( |$)/.test(cl(e)))[0];
    ok(a.matFichaEscopoAtual() === "modalidades" && a.$("matFichaTit").textContent === "Lei 14.133" && a.$("matFichaTit").title === "Lei 14.133 › Modalidades"
       && esc().find((b) => b.textContent === "Modalidades").getAttribute("aria-pressed") === "true" && cabE() && /^Modalidades/.test(cabE().textContent),
       "T1b escolher um ramo: o titulo fica so' no topico (o ramo no balao), o botao e o alto da coluna do material mostram o ramo: " + (cabE() && cabE().textContent));
    /* (19.201.0) a lista manda no material, à vista: as colunas com nome, o alto do material pisca ao trocar de ramo */
    {
      const htmlR = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8");
      ok(a.$("matFichaEscopo").getAttribute("data-rot") === "Escolha o ramo" && a.$("matFichaEscopo").getAttribute("aria-label") === "Escolha o ramo"
         && cabE().getAttribute("data-rot") === "Material de" && /(^| )mat-ficha-troca( |$)/.test(cl(cabE())),
         "T1b5 as duas colunas com nome ('Escolha o ramo' · 'Material de') e o alto do material pisca ao trocar: " + cl(cabE()));
      a.matFichaEscolher("modalidades");
      ok(!/mat-ficha-troca/.test(cl(cabE())) && !todosF(cabE(), (e) => /mat-ficha-dica-ramo/.test(cl(e))).length,
         "T1b6 escolher o mesmo ramo não pisca; no ramo, sem a dica de escolher um ramo");
      ok(htmlR.includes('.mat-ficha-esc[aria-pressed="true"]::after{content:"";position:absolute') && htmlR.includes(".mat-ficha-escopo::before{content:attr(data-rot)")
         && htmlR.includes("@media (prefers-reduced-motion:no-preference){.mat-ficha-escolhido.mat-ficha-troca{animation"),
         "T1b7 o ramo escolhido tem a seta para o material, a lista tem o rótulo, e o piscar respeita o 'menos movimento'");
    }
    ok(/Resumo do ramo/.test(doSlot("resumo").textContent) && /ainda não tem seção no resumo do tópico/.test(doSlot("resumo").textContent) && /do tópico inteiro/.test(doSlot("lei").textContent) && /(nenhum ligado a este ramo \(o tópico tem [1-9]\d*\)|ainda não tem)/.test(doSlot("juris").textContent) && !/o tópico tem 0/.test(doSlot("juris").textContent) && /deste ramo/.test(doSlot("cartoes").textContent),
       "T1b2 no ramo, a ficha diz o que e' do ramo (cartoes, julgados) e o que e' do topico inteiro (resumo, lei)");
    const rod = () => todosF(a.$("matFichaRodape"), (e) => typeof e.onclick === "function");
    ok(a.$("matFichaRodape").hidden === false && rod().some((b) => b.textContent === "Registrar estudo de «Modalidades»") && rod().some((b) => /ed-menu-ramos/.test(cl(b))),
       "T1c o rodape oferece registrar o estudo DESTE ramo e ajustar os ramos: " + rod().map((b) => b.textContent).join(" | "));
    esc().find((b) => b.textContent === "Contratos").onclick();
    rod().find((b) => /Registrar estudo de «Contratos»/.test(b.textContent)).onclick();
    ok(a.$("dlgMatFicha").open === false && a.$("dlgRegistro").open === true && /Lei 14\.133 › Contratos$/.test(a.$("regTitulo").textContent),
       "T1c2 registrar pela ficha abre o registro JA com o ramo escolhido (Contratos, que nao e' o da vez): " + a.$("regTitulo").textContent);
    a.$("dlgRegistro").close();
    esc && a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, item: it(), editalId: ed.id });
    /* (19.243.0) a regra mudou: sem ramo pedido, a ficha abre no TÓPICO INTEIRO (o último ramo continua anotado, mas não
     * manda mais na abertura — abrir em «LIVRO I» com "nenhum cartão neste ramo" escondia os 281 do tópico) */
    ok(a.matFichaEscopoAtual() === "" && a.matFichaRamoLembrado(chave) === "contratos",
       "T1c3 (19.243.0) aberta sem ramo pedido, a ficha abre no topico inteiro (o ultimo ramo so' fica anotado): " + a.matFichaEscopoAtual());
    a.matFichaEscolher("");
    ok(rod().some((b) => b.textContent === "Registrar estudo") && a.matFichaRamoLembrado(chave) === "", "T1c3b no topico inteiro, 'Registrar estudo' (sem ramo) — e o topico inteiro tambem fica lembrado");

    /* (19.112.0) a fase 3: o próximo ramo, o teclado e a volta depois de registrar */
    {
      const xF = Object.assign({}, a.matResumosAtual()[chave] || {}, { chave, disciplina: "Licitações", topico: "Lei 14.133" });
      const ordem = a.matFichaOrdemRamos(xF, it().ramos, ed.id).map((r) => r.id);
      ok(ordem.length === it().ramos.length && ordem.slice().sort().join() === it().ramos.map((r) => r.id).sort().join(),
         "T1f a ordem dos ramos tem todos, uma vez cada: " + ordem.join(","));
      const bProx = () => todosF(a.$("matFichaRodape"), (e) => /mat-ficha-prox/.test(cl(e)))[0];
      ok(bProx() && bProx().textContent === a.t("mat_ficha_prox") && a.matFichaProximoRamo(xF, it().ramos, "", ed.id, true).id === ordem[0],
         "T1f2 no topico inteiro, 'Proximo ramo' vai ao primeiro da ordem (o mais fraco, depois o de maior peso): " + (bProx() && bProx().title));
      bProx().onclick();
      ok(a.matFichaEscopoAtual() === ordem[0] && a.$("dlgMatFicha").open === true, "T1f3 tocar em 'Proximo ramo' troca o ramo sem fechar a ficha");
      bProx().onclick();
      ok(a.matFichaEscopoAtual() === ordem[1], "T1f4 de novo: o seguinte na ordem (" + ordem[1] + ")");
      for (let k = 2; k < ordem.length; k++) bProx().onclick();
      bProx().onclick();
      ok(a.matFichaEscopoAtual() === ordem[0], "T1f5 depois do ultimo, volta ao primeiro");
      /* o teclado */
      const btnEsc = (id) => esc()[[""].concat(it().ramos.map((r) => r.id)).indexOf(id)];
      let prev = 0;
      const tecla = (key, alvo) => a.matFichaTecla({ key, target: alvo || btnEsc(a.matFichaEscopoAtual()), preventDefault() { prev++; } });
      a.matFichaEscolher("");
      ok(tecla("ArrowDown") === true && a.matFichaEscopoAtual() === it().ramos[0].id && prev === 1, "T1g seta para baixo: o ramo seguinte da lista");
      tecla("ArrowDown");
      ok(a.matFichaEscopoAtual() === it().ramos[1].id, "T1g2 e o seguinte");
      tecla("ArrowUp"); tecla("ArrowUp"); tecla("ArrowUp");
      ok(a.matFichaEscopoAtual() === "", "T1g3 seta para cima para no 'Tópico inteiro' (nao da a volta)");
      ok(tecla("ArrowDown", { tagName: "TEXTAREA", className: "" }) === false && a.matFichaEscopoAtual() === "", "T1g4 as setas num campo de texto nao trocam o ramo");
      ok(tecla("Enter", { tagName: "BUTTON", className: "btn-min", getAttribute: () => "false" }) === false, "T1g5 Enter fora do ramo escolhido fica com o navegador");
      a.matFichaEscolher("modalidades");
      a.$("dlgMaterial").open = false;
      ok(tecla("Enter") === true && a.$("dlgMatFicha").open === false && a.$("dlgMaterial").open === true, "T1g6 Enter no ramo escolhido abre o resumo dele");
      a.$("dlgMaterial").close && a.$("dlgMaterial").close();
      a.$("dlgMaterial").open = false;
      /* registrar pela ficha: confirmado, ela volta no PRÓXIMO ramo, com o aviso */
      a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, ramo: "modalidades", item: it(), editalId: ed.id });
      rod().find((b) => /Registrar estudo de «Modalidades»/.test(b.textContent)).onclick();
      ok(a.$("dlgRegistro").open === true && a.$("dlgMatFicha").open === false, "T1h registrar fecha a ficha e abre o registro");
      a.confirmarRegistroTeste("feito");
      const aviso = todosF(a.$("matFichaLista"), (e) => /mat-ficha-apos/.test(cl(e)))[0];
      ok(a.$("dlgMatFicha").open === true && a.matFichaEscopoAtual() && a.matFichaEscopoAtual() !== "modalidades" && aviso && /Modalidades/.test(aviso.textContent),
         "T1h2 confirmado, a ficha volta no proximo ramo, com o aviso do registrado: " + a.matFichaEscopoAtual() + " · " + (aviso && aviso.textContent));
      a.matFichaEscolher(a.matFichaEscopoAtual());
      ok(!todosF(a.$("matFichaLista"), (e) => /mat-ficha-apos/.test(cl(e))).length, "T1h3 o aviso some ao escolher um ramo");
      /* fechar sem gravar: não volta */
      rod().find((b) => /^Registrar estudo de/.test(b.textContent)).onclick();
      a.$("btnRegFechar").onclick();
      ok(a.$("dlgMatFicha").open === false && a.$("dlgRegistro").open === false, "T1h4 fechar o registro sem gravar nao reabre a ficha");
      a.matFichaEscolher && a.$("dlgMatFicha").close && a.$("dlgMatFicha").close();
    }
    a.$("dlgMatFicha").close();
    /* a ficha aberta pelo Material de estudo (sem contexto) acha os ramos no edital aberto */
    a.matAbrirFicha({ chave, disciplina: "Licitações", topico: "Lei 14.133" });
    ok(a.$("matFichaEscopo").hidden === false && esc().length === 4, "T1d aberta pelo Material de estudo, a ficha tambem mostra os ramos (do edital aberto)");
    a.$("dlgMatFicha").close();

    /* (19.94.0) a linha diz o material em texto; "▶ Estudar" abre a ficha JÁ no ramo da vez, com o registro no rodapé, e o
     * "escrever" do resumo mora na ficha */
    const li = a.edLinhaAgendaTeste(Object.assign({}, it(), { edital: ed.id }));
    const tem = todosF(li, (e) => /(^| )ed-item-tem( |$)/.test(cl(e)))[0];
    ok(tem && !/resumo/.test(tem.textContent), "T1e sem resumo, a linha nao diz 'resumo': " + (tem && tem.textContent));
    const vez = (it().ramos || []).find((r) => (it().sessao || []).indexOf(r.id) >= 0 && !r.feito && !r.revisado);
    todosF(li, (e) => /(^| )ed-estudar( |$)/.test(cl(e)))[0].onclick({ stopPropagation() {} });
    ok(a.$("dlgMatFicha").open === true && rod().some((b) => /^Registrar estudo/.test(b.textContent)) && rod().some((b) => /ed-menu-ramos/.test(cl(b))) && esc().length === 4
       && (!vez || a.matFichaEscopoAtual() === vez.id),
       "T1e0 '▶ Estudar' da agenda abre a ficha no ramo da vez, com os ramos, 'Registrar estudo' e 'ajustar ramos': " + a.matFichaEscopoAtual());
    a.$("dlgMatFicha").close();
    a.$("dlgMaterial").open = false;
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, item: it(), editalId: ed.id });
    bts(doSlot("resumo")).find((b) => b.textContent === a.t("mat_ficha_escrever")).onclick();
    ok(a.$("dlgMaterial").open === true && a.matModoAtual() === "editar", "T1e2 na ficha, 'escrever' o resumo abre o editor para escrever");
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();

    /* a chave tolerante: resumo gravado com outra grafia (acento/caixa) aparece e abre CHEIO */
    const kVar = "licitacoes›lei 14.133";
    const mats = a.matResumosAtual();
    Object.keys(mats).forEach((k) => { if (/lei 14\.133/.test(k)) delete mats[k]; });
    a.matGravar(kVar, "Resumo gravado com outra grafia.", { disciplina: "Licitacoes", topico: "Lei 14.133" });
    const li2 = a.edLinhaAgendaTeste(Object.assign({}, it(), { edital: ed.id }));
    const tem2 = todosF(li2, (e) => /(^| )ed-item-tem( |$)/.test(cl(e)))[0];
    ok(tem2 && /resumo/.test(tem2.textContent), "T1f o resumo gravado com outra grafia aparece na linha: " + (tem2 && tem2.textContent));
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, item: it(), editalId: ed.id });
    bts(doSlot("resumo")).find((b) => b.textContent === a.t("mat_ficha_ler")).onclick();
    ok(a.$("matTexto").value === "Resumo gravado com outra grafia.", "T1f2 e abre CHEIO (antes o editor recalculava a chave e abria vazio): " + JSON.stringify(a.$("matTexto").value));
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
  }

  /* ---- T2: o motor das seções do resumo (geral + "## Ramo — X") ---- */
  {
    const { a } = MT();
    const NL = String.fromCharCode(10);
    const RS = [{ id: "conceito_de_tributo", nome: "Conceito de Tributo" }, { id: "impostos", nome: "Impostos" }];
    const T = ["Intro ==geral==", "", "## Ramo — Conceito de Tributo", "A", "### sub", "B", "", "# RAMO: impostos", "C", "#### Ramo - Taxa extra", "D"].join(NL);
    const sc = a.matSecoesDeRamo(T, RS);
    ok(sc.geral.corpo === "Intro ==geral==" && sc.secoes.length === 3, "T2a o geral e' o que vem antes; tres secoes: " + sc.secoes.length);
    ok(sc.secoes[0].id === "conceito_de_tributo" && sc.secoes[0].corpo === ["A", "### sub", "B"].join(NL) && !sc.secoes[0].semRamo,
       "T2b a secao vai ate' o PROXIMO titulo de ramo (os subtitulos sao dela): " + JSON.stringify(sc.secoes[0].corpo));
    ok(sc.secoes[1].id === "impostos" && sc.secoes[1].nome === "Impostos" && sc.secoes[1].corpo === "C", "T2c titulos tolerados: '# RAMO: impostos' casa com o ramo Impostos");
    ok(sc.secoes[2].semRamo === true && sc.secoes[2].nome === "Taxa extra" && sc.secoes[2].corpo === "D", "T2d secao sem ramo continua existindo (nunca se perde texto)");
    ok(a.matTextoDaSecao(T, "", RS) === "Intro ==geral==" && a.matTextoDaSecao(T, "impostos", RS) === "C" && a.matTextoDaSecao(T, "taxas", RS) === null, "T2e ler um escopo: geral, ramo, e null para ramo sem secao");
    const t2 = a.matTrocarSecao(T, "impostos", "C2", "Impostos", RS);
    ok(t2 === T.replace(NL + "C" + NL + "####", NL + "C2" + NL + NL + "####") && a.matTextoDaSecao(t2, "conceito_de_tributo", RS) === a.matTextoDaSecao(T, "conceito_de_tributo", RS) && /==geral==/.test(t2),
       "T2f trocar UMA secao nao toca no resto (o geral, as marcas e as outras secoes): " + JSON.stringify(t2));
    const t3 = a.matTrocarSecao(T, "", "Novo geral", "", RS);
    ok(t3.indexOf("Novo geral" + NL + NL + "## Ramo — Conceito de Tributo") === 0 && a.matSecoesDeRamo(t3, RS).secoes.length === 3, "T2g trocar o geral mantem as secoes");
    const t4 = a.matTrocarSecao(T, "taxas", "T", "Taxas", RS);
    ok(t4 === T + NL + NL + "## Ramo — Taxas" + NL + "T", "T2h ramo sem secao: a secao e' acrescentada no fim com o titulo canonico");
    ok(a.matTrocarSecao("", "taxas", "T", "Taxas", RS) === "## Ramo — Taxas" + NL + "T" && a.matTrocarSecao(T, "taxas", "  ", "Taxas", RS) === T, "T2i resumo vazio vira so' a secao; secao vazia nao cria titulo");
    const can = ["G", "", "## Ramo — Conceito de Tributo", "x", "", "## Ramo — Impostos", "y"].join(NL);
    ok(a.matTrocarSecao(can, "conceito_de_tributo", a.matTextoDaSecao(can, "conceito_de_tributo", RS), "Conceito de Tributo", RS) === can, "T2j ler e devolver a mesma secao nao muda o texto");
    ok(a.matSecoesDeRamo("## ramo – conceito de tributo" + NL + "z", RS).secoes[0].id === "conceito_de_tributo", "T2k travessao curto, minusculas: casa pelo id do ramo");
  }

  /* ---- T3: ler e editar só o ramo (na ficha e no editor), sem perder o resto ---- */
  {
    const { a, ed, chave } = MT();
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    a.edProgressoPor({});
    const NL = String.fromCharCode(10);
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const todosF = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((x) => { if (pred(x)) acc.push(x); todosF(x, pred, acc); }); return acc; };
    const cl = (e) => String((e && e.className) || "");
    const doSlot = (sl) => todosF(a.$("matFichaLista"), (e) => /(^| )mat-ficha-item( |$)/.test(cl(e)) && new RegExp("slot-" + sl).test(cl(e)))[0];
    const btn = (el, txt) => todosF(el, (e) => typeof e.onclick === "function" && e.textContent === txt)[0];
    const escB = (nome) => Array.from(a.$("matEscopo").children).find((b) => b.textContent === nome);
    const digita = (v) => { a.$("matTextoSecao").value = v; ((a.$("matTextoSecao")._ouv || {}).input || []).forEach((fn) => fn()); };
    const ch = a.matChaveViva("Licitações", "Lei 14.133");
    a.matGravar(ch, "Geral do tópico.", { disciplina: "Licitações", topico: "Lei 14.133" });
    /* ficha no ramo sem secao: "Escrever" abre o editor SO' na secao */
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramo: "modalidades", ramos: it().ramos, item: it(), editalId: ed.id });
    ok(/falta/.test(cl(doSlot("resumo"))) && /Resumo do ramo/.test(doSlot("resumo").textContent), "T3a a ficha do ramo mostra o 'Resumo do ramo' (ainda sem secao)");
    btn(doSlot("resumo"), a.t("mat_ficha_escrever")).onclick();
    ok(a.$("dlgMaterial").open === true && a.matModoAtual() === "editar" && a.matEscopoAtual() === "modalidades" && a.$("matTexto").hidden === true && a.$("matTextoSecao").hidden === false
       && a.$("matTextoSecao").value === "" && /Modalidades/.test(a.$("matTextoSecao").placeholder),
       "T3b 'Escrever' abre o editor SO' na secao do ramo (o texto inteiro fica guardado por tras)");
    ok(a.$("matEscopo").hidden === false && escB("Modalidades").getAttribute("aria-pressed") === "true" && !!escB("Tudo") && !!escB("Geral") && /mat-esc-vazio/.test(cl(escB("Contratos"))),
       "T3c a barra do escopo no editor: Tudo, Geral e os ramos (o sem secao, tracejado)");
    digita("Concorrência e pregão.");
    ok(a.$("matTexto").value === "Geral do tópico." + NL + NL + "## Ramo — Modalidades" + NL + "Concorrência e pregão.", "T3d escrever na secao devolve o texto inteiro (o geral fica): " + JSON.stringify(a.$("matTexto").value));
    a.matSalvarEstado();
    ok(/## Ramo — Modalidades\nConcorrência e pregão\.$/.test(a.matResumosAtual()[ch].texto) && /^Geral do tópico\./.test(a.matResumosAtual()[ch].texto), "T3e salvar grava o resumo INTEIRO com a secao");
    /* trocar de ramo nao mistura as secoes */
    escB("Contratos").onclick();
    ok(a.matEscopoAtual() === "contratos" && a.$("matTextoSecao").value === "", "T3f outro ramo: a caixa mostra a secao DELE (vazia)");
    digita("Cláusulas exorbitantes.");
    escB("Modalidades").onclick();
    ok(a.$("matTextoSecao").value === "Concorrência e pregão." && a.matTextoDaSecao(a.$("matTexto").value, "contratos", it().ramos) === "Cláusulas exorbitantes.",
       "T3g voltar a Modalidades: cada secao com o seu texto (o de Contratos nao foi parar em Modalidades)");
    /* a barra de formatacao age na secao */
    const ta = a.$("matTextoSecao"); ta.selectionStart = 0; ta.selectionEnd = 12;
    a.matEnvolver("**");
    ok(/^\*\*Concorrência\*\*/.test(ta.value) && /## Ramo — Modalidades\n\*\*Concorrência\*\*/.test(a.$("matTexto").value), "T3h o negrito age na secao e volta ao texto inteiro");
    /* colar (texto de fora) no escopo de um ramo vai para a secao dele — e, desde a v18.30.0, ONDE ESTA
     * O CURSOR: aqui, no fim da secao */
    ta.selectionStart = ta.selectionEnd = ta.value.length;
    a.matAplicarColagem("Diálogo competitivo.");
    ok(/Diálogo competitivo\.$/.test(a.$("matTextoSecao").value) && a.matTextoDaSecao(a.$("matTexto").value, "modalidades", it().ramos).indexOf("Diálogo competitivo.") >= 0 && a.matTextoDaSecao(a.$("matTexto").value, "", it().ramos) === "Geral do tópico.",
       "T3h2 colar no ramo entra na secao dele (e nao no fim do texto inteiro)");
    a.uiFechar && a.uiFechar(); a._uiFechar && a._uiFechar(true);
    /* salvar sem o evento de digitar (texto posto na caixa por outro caminho): a gravacao sincroniza antes */
    a.$("matTextoSecao").value = a.$("matTextoSecao").value + " Leilão.";
    a.matSalvarEstado();
    ok(/Leilão\.$/.test(a.matTextoDaSecao(a.matResumosAtual()[ch].texto, "modalidades", it().ramos)), "T3h3 salvar leva o que esta na caixa da secao, mesmo sem o evento de digitar");
    escB("Geral").onclick();
    ok(a.$("matTextoSecao").value === "Geral do tópico.", "T3i 'Geral' mostra so' o resumo geral");
    escB("Tudo").onclick();
    ok(a.$("matTexto").hidden === false && a.$("matTextoSecao").hidden === true && /Cláusulas/.test(a.$("matTexto").value) && /\*\*Concorrência\*\*/.test(a.$("matTexto").value), "T3j 'Tudo' volta ao texto inteiro, com as duas secoes");
    /* leitura do ramo: so' a secao dele */
    escB("Modalidades").onclick();
    a.matTrocarModo("ler");
    const html = a.$("matLeitura").innerHTML;
    ok(/Concorr/.test(html) && !/Geral do tópico/.test(html) && !/Cláusulas/.test(html), "T3k ler no ramo mostra SO' a secao dele");
    escB("Fase preparatória").onclick();
    ok(/ainda não tem seção/.test(a.$("matLeitura").innerHTML), "T3l ler um ramo sem secao diz isso (e como escrever)");
    a.matSalvarEstado();
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
    /* a ficha depois: o ramo tem a secao; o topico conta as secoes */
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramo: "modalidades", ramos: it().ramos, item: it(), editalId: ed.id });
    ok(!/falta/.test(cl(doSlot("resumo"))) && /\d+ caracteres/.test(doSlot("resumo").textContent) && !/nesta seção/.test(doSlot("resumo").textContent) && !!btn(doSlot("resumo"), a.t("mat_ficha_ler")) && !!btn(doSlot("resumo"), a.t("mat_ficha_editar")),
       "T3m a ficha do ramo com secao: tamanho, Ler e Editar");
    ok(a.matFichaTam(820) === "820 caracteres" && a.matFichaTam(1538) === "1,5 mil caracteres" && a.matFichaTam(25232) === "25 mil caracteres" && a.matFichaTam(1000) === "1 mil caracteres",
       "T3m2 o tamanho do resumo em poucas letras: " + [820, 1538, 25232, 1000].map(a.matFichaTam).join(" | "));
    a.matFichaEscolher("");
    ok(/^Tópico inteiro/.test(todosF(a.$("matFichaLista"), (e) => /mat-ficha-escolhido/.test(cl(e)))[0].textContent) && /4 ramos|\d+ ramos/.test(todosF(a.$("matFichaLista"), (e) => /mat-ficha-escolhido/.test(cl(e)))[0].textContent),
       "T3m3 no tópico inteiro, o alto da coluna diz 'Tópico inteiro' e quantos ramos");
    ok(todosF(todosF(a.$("matFichaLista"), (e) => /mat-ficha-escolhido/.test(cl(e)))[0], (e) => /mat-ficha-dica-ramo/.test(cl(e))).some((e) => /escolha-o na lista de ramos/.test(e.textContent)),
       "T3m4 (19.201.0) no tópico inteiro, a dica: para um ramo só, escolha-o na lista");
    ok(/ · 2 seção\(ões\) de ramo/.test(doSlot("resumo").textContent) && !/geral \+/.test(doSlot("resumo").textContent), "T3n no topico inteiro, a ficha diz quantas secoes de ramo o resumo tem: " + doSlot("resumo").textContent);
    btn(doSlot("resumo"), a.t("mat_ficha_ler")).onclick();
    ok(a.matEscopoAtual() === "*" && /Geral do tópico/.test(a.$("matLeitura").innerHTML) && /Cláusulas/.test(a.$("matLeitura").innerHTML), "T3o 'Ler' do topico inteiro mostra tudo");
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
    /* abrir OUTRO topico nao leva a secao do anterior junto */
    a.matAbrirEditor({ disciplina: "Licitações", nome: "Lei 14.133", chave: ch }, "editar", { ramo: "contratos", ramos: it().ramos });
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
    const ch2 = a.matChave("Outra", "Avulso");
    a.matGravar(ch2, "Texto do avulso.", { disciplina: "Outra", topico: "Avulso" });
    a.matAbrirEditor({ disciplina: "Outra", nome: "Avulso" }, "editar");
    a.matTrocarModo("ler"); a.matTrocarModo("editar");
    ok(a.$("matTexto").value === "Texto do avulso." && a.$("matEscopo").hidden === true && a.$("matTextoSecao").hidden === true, "T3p abrir outro topico (sem ramos): nada da secao anterior entra no texto dele");
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
  }

  /* ---- T4: pedir o resumo à IA com os ramos (motor) ---- */
  {
    const { a } = MT();
    const NL = String.fromCharCode(10);
    const RS = [{ id: "modalidades", nome: "Modalidades" }, { id: "contratos", nome: "Contratos" }];
    const CERCA = String.fromCharCode(96).repeat(3);
    const p = a.riaPrompt({ disciplina: "Licitações", topico: "Lei 14.133", prof: "detalhado", sugerir: true, lei: "x".repeat(a.RIA_LEI_MAX + 50), atual: "Resumo antigo.",
      ramos: [{ nome: "Modalidades", foco: "pregão e concorrência" }, { nome: "Contratos" }, { nome: "Sanções", novo: true }] });
    ok(/FORMATO \(obrigatório/.test(p) && /# Resumo geral/.test(p) && /## Ramo — <nome do ramo/.test(p), "T4a o pedido do topico explica o formato (geral + uma secao por ramo)");
    ok(p.indexOf("- Modalidades — cubra: pregão e concorrência") >= 0 && p.indexOf("- Contratos" + NL) >= 0 && p.indexOf("- Sanções (ramo novo)") >= 0, "T4b a lista de ramos, com o que cobrir e os novos marcados");
    ok(/PROFUNDIDADE: detalhado/.test(p) && /## Ramo sugerido/.test(p) && /não invente artigo/.test(p), "T4c profundidade, sugestao de ramos e a regra de nao inventar");
    ok(p.indexOf("x".repeat(a.RIA_LEI_MAX)) >= 0 && p.indexOf("x".repeat(a.RIA_LEI_MAX + 1)) < 0 && /RESUMO ATUAL[^\n]*\nResumo antigo\./.test(p), "T4d a lei vai cortada no limite; o resumo atual vai junto");
    const pS = a.riaPrompt({ disciplina: "Licitações", topico: "Lei 14.133", prof: "padrao", sugerir: false, ramos: [{ nome: "Modalidades" }] });
    ok(!/Ramo sugerido/.test(pS) && !/TEXTO DA LEI/.test(pS) && !/RESUMO ATUAL/.test(pS), "T4e sem sugerir, sem lei e sem resumo: o pedido nao fala deles");
    const pR = a.riaPrompt({ disciplina: "Licitações", topico: "Lei 14.133", prof: "enxuto", ramo: { nome: "Contratos", foco: "cláusulas exorbitantes" }, atual: "Seção velha.", sugerir: true });
    ok(/a primeira linha é exatamente «## Ramo — Contratos»/.test(pR) && /FOCO: cláusulas exorbitantes/.test(pR) && !/RAMOS:/.test(pR) && /SEÇÃO ATUAL DESTE RAMO/.test(pR) && !/Ramo sugerido/.test(pR), "T4f o pedido de UM ramo: so' a secao dele, com o foco (e nunca pede sugestao de ramos)");
    /* a resposta */
    ok(a.riaLerResposta("   ", RS).vazio && a.riaLerResposta(p, RS).ehPedido, "T4g vazio e 'e' o pedido' sao reconhecidos");
    const resp = a.riaLerResposta([CERCA + "markdown", "# Resumo geral", "Geral novo.", "", "## Ramo — Modalidades", "M novo.", "", "## Ramo sugerido — Sanções", "S.", CERCA].join(NL), RS);
    ok(!resp.vazio && resp.geral === "Geral novo." && resp.secoes.length === 2 && resp.secoes[0].id === "modalidades" && resp.secoes[1].semRamo && resp.secoes[1].sugerido && resp.secoes[1].nome === "Sanções",
       "T4h a resposta: sem a cerca de codigo e sem o rotulo 'Resumo geral'; o sugerido vira secao marcada: " + JSON.stringify(resp));
    ok(a.riaLerResposta("Texto corrido sem titulos.", RS).semSecao === true, "T4i resposta sem os titulos: semSecao (vai como resumo geral)");
    const rR = a.riaLerResposta("So o texto do ramo.", RS, "contratos");
    const rR2 = a.riaLerResposta(["## Ramo — Contratos", "Com titulo.", "## Ramo — Modalidades", "outro"].join(NL), RS, "contratos");
    ok(rR.secoes.length === 1 && rR.secoes[0].corpo === "So o texto do ramo." && rR2.secoes[0].corpo === "Com titulo.", "T4j no ramo: sem titulo o texto todo e' a secao; com titulos, so' a dele");
    /* aplicar */
    const atual = ["Geral ==velho==.", "", "## Ramo — Modalidades", "M ==?antigo==.", "> dica antiga", "", "## Ramo — Contratos", "C intacto ==!marca==."].join(NL);
    const sec = a.riaAplicarTexto(atual, resp, "secoes", RS);
    ok(/^Geral novo\./.test(sec) && /## Ramo — Modalidades\nM novo\./.test(sec) && /## Ramo — Contratos\nC intacto ==!marca==\./.test(sec) && /## Ramo — Sanções\nS\.$/.test(sec),
       "T4k 'so' as partes que vieram': troca geral e Modalidades, acrescenta Sancoes e NAO toca em Contratos: " + JSON.stringify(sec));
    const tudo = a.riaAplicarTexto(atual, resp, "tudo", RS);
    ok(tudo === ["Geral novo.", "## Ramo — Modalidades" + NL + "M novo.", "## Ramo — Sanções" + NL + "S."].join(NL + NL), "T4l 'resumo inteiro': so' a resposta");
    const cS = a.riaConferir(atual, resp, "secoes", RS), cT = a.riaConferir(atual, resp, "tudo", RS);
    ok(cS.perdidas.marcas === 2 && cS.perdidas.dicas === 1 && cT.perdidas.marcas === 3 && cS.itens.some((x) => x.parte === "Sanções" && x.tipo === "nova") && cT.itens.some((x) => x.parte === "Contratos" && x.tipo === "some"),
       "T4m a conferencia conta as marcas/dicas so' das partes trocadas (2+1 em secoes; 3 no inteiro) e diz o que entra e o que sai: " + JSON.stringify(cS.perdidas) + " " + JSON.stringify(cT.perdidas));
  }

  /* ---- T4: o diálogo, pela ficha (tópico e ramo), com desfazer ---- */
  {
    const { a, ed } = MT();
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    a.edProgressoPor({});
    const NL = String.fromCharCode(10);
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const todosF = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((x) => { if (pred(x)) acc.push(x); todosF(x, pred, acc); }); return acc; };
    const cl = (e) => String((e && e.className) || "");
    const ch = a.matChaveViva("Licitações", "Lei 14.133");
    const mats = a.matResumosAtual();
    const reg0 = mats[ch] ? Object.assign({}, mats[ch]) : null;
    a.matGravar(ch, ["Geral antigo.", "", "## Ramo — Contratos", "Contratos ==!importante==."].join(NL), { disciplina: "Licitações", topico: "Lei 14.133" });
    const iaDe = () => todosF(a.$("matFichaLista"), (e) => typeof e.onclick === "function" && e.textContent === a.t("ria_btn_ficha"))[0];
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramos: it().ramos, item: it(), editalId: ed.id });
    ok(!!iaDe(), "T4n a ficha do topico tem 'Pedir à IA' na linha do resumo");
    iaDe().onclick();
    const linhas = () => todosF(a.$("resIARamos"), (e) => /(^| )res-ia-ramo( |$)/.test(cl(e)));
    ok(a.$("dlgResIA").open === true && /Lei 14\.133/.test(a.$("resIATit").textContent) && linhas().length === 3 && a.$("resIAAtualLin").hidden === false && a.$("resIANovoLin").hidden === false,
       "T4o o pedido do topico lista os ramos (3), oferece mandar o resumo atual e acrescentar ramo");
    /* tirar um ramo, cobrir outro, acrescentar um novo */
    const ck = todosF(linhas()[1], (e) => e.type === "checkbox")[0]; ck.checked = false; ck.onchange();
    const foco = todosF(linhas()[0], (e) => /res-ia-foco/.test(cl(e)))[0]; foco.value = "pregão"; foco.oninput();
    a.$("resIANovo").value = "Sanções"; a.riaAcrescentarNovo();
    const ped = a.riaMontarPedido();
    const nomeTirado = it().ramos[1].nome;
    ok(linhas().length === 4 && /\(ramo novo\)/.test(ped) && ped.indexOf("- " + nomeTirado) < 0 && /cubra: pregão/.test(ped) && /Geral antigo\./.test(ped),
       "T4p o pedido reflete a escolha: ramo tirado sai, foco entra, novo marcado, resumo atual junto");
    /* (v18.77.0) com resumo já escrito o padrão é COMPLEMENTAR (só acrescenta); daqui em diante o teste é o de TROCAR
     * partes — o objetivo "avaliar e melhorar". O complementar tem os testes dele em resumo-leitor.js (R11) */
    ok(a.riaObjetivoAtual() === "complementar", "T4p2 com resumo já escrito, o padrão é complementar");
    a.$("btnResIAObjMelhor").onclick();
    /* colar o pedido por engano */
    const digita = (v) => { a.$("resIATexto").value = v; ((a.$("resIATexto")._ouv || {}).input || []).forEach((fn) => fn()); };
    digita(ped);
    ok(/sem-erro/.test(cl(a.$("resIASem"))) && a.$("btnResIAAplicar").disabled === true, "T4q colar o PEDIDO acende vermelho e nao deixa aplicar");
    digita(["# Resumo geral", "Geral novo.", "", "## Ramo — Modalidades", "Modalidades novo.", "", "## Ramo sugerido — Recursos", "R."].join(NL));
    ok(/sem-(ok|atencao)/.test(cl(a.$("resIASem"))) && a.$("btnResIAAplicar").disabled === false && /Recursos/.test(a.$("resIASemMaisTxt").textContent) && a.$("resIAModoLin").hidden === false,
       "T4r resposta boa: o semaforo diz as partes, o ramo sugerido, e oferece trocar so' as partes ou tudo: " + a.$("resIASemTxt").textContent);
    ok(a.$("resIAConf").hidden === false && /resumo geral.{0,3}alterada/.test(a.$("resIAConf").textContent) && /Modalidades.{0,3}nova/.test(a.$("resIAConf").textContent) && !/marca\(s\)/.test(a.$("resIAAlerta").textContent),
       "T4s a conferencia mostra o que muda (e nao avisa perda: Contratos, com a marca, nao e' tocado): " + a.$("resIAConf").textContent);
    a.$("btnResIAModoTudo").onclick();
    ok(/1 marca\(s\)/.test(a.$("resIAAlerta").textContent) && /Contratos.{0,3}⚠ sai do resumo/.test(a.$("resIAConf").textContent), "T4t 'trocar o resumo inteiro' avisa que a marca de Contratos se perde e que Contratos sai");
    a.$("btnResIAModoSec").onclick();
    a.$("btnResIAAplicar").onclick();
    const novo = a.matResumosAtual()[ch].texto;
    ok(/^Geral novo\./.test(novo) && /## Ramo — Contratos\nContratos ==!importante==\./.test(novo) && /## Ramo — Modalidades\nModalidades novo\./.test(novo) && /## Ramo — Recursos\nR\.$/.test(novo) && a.$("resIAFeito").hidden === false,
       "T4u aplicar grava o resumo com as partes novas e Contratos intacto (com a marca): " + JSON.stringify(novo));
    a.$("btnResIADesfazer").onclick();
    ok(a.matResumosAtual()[ch].texto === ["Geral antigo.", "", "## Ramo — Contratos", "Contratos ==!importante==."].join(NL) && a.$("btnResIADesfazer").hidden === true, "T4v desfazer devolve o resumo de antes");
    a.$("btnResIAFechar").onclick();
    /* pelo ramo: so' a secao dele */
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramo: "modalidades", ramos: it().ramos, item: it(), editalId: ed.id });
    iaDe().onclick();
    ok(/ramo «Modalidades»/.test(a.$("resIATit").textContent) && linhas().length === 1 && a.$("resIANovoLin").hidden === true && a.$("resIASugerirLin").hidden === true && /a primeira linha é exatamente «## Ramo — Modalidades»/.test(a.riaMontarPedido()),
       "T4w pelo ramo: o pedido e' so' do ramo (sem lista, sem acrescentar, sem sugerir)");
    digita("Concorrência, pregão, concurso, leilão e diálogo competitivo.");
    ok(/seção do ramo «Modalidades»/.test(a.$("resIASemTxt").textContent) && a.$("resIAModoLin").hidden === true, "T4x no ramo, texto sem titulo vira a secao dele; nao ha 'trocar tudo'");
    a.riaModoDefinir("tudo");   /* mesmo com o modo do topico esquecido em "tudo": no ramo, so' a secao dele */
    a.$("btnResIAAplicar").onclick();
    const n2 = a.matResumosAtual()[ch].texto;
    ok(/^Geral antigo\./.test(n2) && /## Ramo — Contratos\nContratos ==!importante==\./.test(n2) && /## Ramo — Modalidades\nConcorrência, pregão/.test(n2), "T4y aplicar pelo ramo mexe so' na secao dele: " + JSON.stringify(n2));
    a.$("btnResIAAbrir").onclick();
    ok(a.$("dlgResIA").open === false && a.$("dlgMaterial").open === true && a.matEscopoAtual() === "modalidades" && /Concorrência/.test(a.$("matLeitura").innerHTML), "T4z 'Abrir o resumo' leva a leitura ja' no ramo");
    a.$("dlgMaterial").close && a.$("dlgMaterial").close();
    if (reg0) mats[ch] = reg0; else delete mats[ch];
  }

  /* ---- T4b (v18.78.0): pedir o resumo de um tópico SEM ramos sugere criá-los ---- */
  {
    const { a, ed } = MT();
    const NL = String.fromCharCode(10);
    const chC = a.matChaveViva("Licitações", "Convênios");
    const digita = (v) => { a.$("resIATexto").value = v; ((a.$("resIATexto")._ouv || {}).input || []).forEach((fn) => fn()); };
    /* sem editalId de quem abriu: o app acha o edital que tem o tópico */
    a.riaAbrirDoTopico("Licitações", "Convênios", chC, { ramos: [] });
    ok(a.$("resIARamos").textContent.indexOf(a.t("ria_sem_ramos")) < 0, "T4b1a no edital, a frase 'não tem ramos' da lista não repete o aviso");
    ok(a.riaEditalId() === ed.id && a.$("resIASugRamos").hidden === false, "T4b1 tópico sem ramos, num edital: o pedido avisa e oferece criar os ramos (o edital é achado pelo tópico)");
    ok(a.$("resIASugerir").checked === true && a.riaMontarPedido().includes(a.t("ria_p_sugerir_sem")) && !a.riaMontarPedido().includes(a.t("ria_p_sugerir")),
       "T4b2 sem ramos, 'sugerir' pede à IA para DIVIDIR o tópico em ramos (não 'o que falta')");
    a.$("resIASugerir").checked = false;
    ok(!a.riaMontarPedido().includes(a.t("ria_p_sugerir_sem")), "T4b3 desmarcado, o pedido não fala em dividir");
    a.$("resIASugerir").checked = true;
    /* a resposta dividida: os ramos sugeridos viram um botão de criar */
    digita(["# Resumo geral", "Convênio é acordo.", "", "## Ramo sugerido — Conceito e partes", "C.", "", "## Ramo sugerido — Prestação de contas", "P."].join(NL));
    ok(a.$("resIACriarLin").hidden === false && a.$("btnResIACriarRamos").textContent === a.t("ria_criar_ramos", { n: 2 }), "T4b4 a resposta traz 2 ramos que o edital não tem: botão 'criar estes 2 ramos'");
    a.$("btnResIACriarRamos").onclick();
    ok(a.$("dlgRamos").open === true && a.ramLinhasAtual().map((l) => l.nome).join("|") === "Conceito e partes|Prestação de contas", "T4b5 abre o editor de ramos com eles já acrescentados, para conferir");
    a.$("btnRamSalvar").onclick();
    ok(a.$("dlgRamos").open === false && /\+ Convênios :: 2\n\+\+ Conceito e partes\n\+\+ Prestação de contas/.test(ed.texto),
       "T4b6 salvar escreve os ramos no edital, debaixo do tópico: " + JSON.stringify(ed.texto));
    ok(a.$("resIACriarLin").hidden === true && a.$("resIASugRamos").hidden === true && a.$("resIARamosMsg").textContent === a.t("ria_ramos_criados", { n: 2 })
       && /sem-ok/.test(a.$("resIASem").className), "T4b7 de volta ao pedido: os ramos existem, o aviso e o botão somem, e a resposta já casa com eles");
    a.$("btnResIAAplicar").onclick();
    ok(/## Ramo — Conceito e partes\nC\./.test(a.matObter(chC).texto), "T4b8 aplicar grava as seções com os ramos já criados");
    a.$("btnResIAFechar").onclick();
    /* com ramos, nada de aviso; e o 'sugerir' volta a ser 'o que falta' */
    a.riaAbrirDoTopico("Licitações", "Lei 14.133", a.matChaveViva("Licitações", "Lei 14.133"), { ramos: [{ id: "modalidades", nome: "Modalidades" }], editalId: ed.id });
    ok(a.$("resIASugRamos").hidden === true && a.$("resIASugerir").checked === false && !a.riaMontarPedido().includes(a.t("ria_p_sugerir")),
       "T4b9 tópico com ramos: sem o aviso, e 'sugerir' vem DESMARCADO (19.199.0: a lista de ramos é que vale)");
    a.$("resIASugerir").checked = true;
    ok(a.riaMontarPedido().includes(a.t("ria_p_sugerir")), "T4b9a marcado à mão, 'sugerir' é apontar o que falta (não dividir)");
    a.$("btnResIAFechar").onclick();
    /* fora de qualquer edital: não há onde criar ramos */
    a.riaAbrirDoTopico("Avulsa", "Sem edital", a.matChave("Avulsa", "Sem edital"), { ramos: [] });
    ok(a.$("resIARamos").textContent.indexOf(a.t("ria_sem_ramos")) >= 0, "T4b10a fora dos editais, a lista diz que não há ramos");
    ok(a.riaEditalId() === "" && a.$("resIASugRamos").hidden === true, "T4b10 tópico fora dos editais: sem o aviso (os ramos moram no edital)");
    digita("## Ramo sugerido — X\nx.");
    ok(a.$("resIACriarLin").hidden === true, "T4b11 nem o botão de criar");
    a.$("btnResIAFechar").onclick();
  }

  /* ---- T4S (19.199.0): o caso real da CRIAÇÃO — 15 ramos salvos e, 36 s depois, "+ resumo IA" numa linha do Painel
   * pintada antes de salvar. A linha passou a lista dela (vazia); a janela dizia "ainda não tem ramos", "0 ramo(s)", e o
   * pedido saía sem os ramos e pedindo à IA para dividir. Agora os ramos vêm do edital na hora de abrir ---- */
  {
    const { a, ed } = MT();
    const NL = String.fromCharCode(10);
    const chC = a.matChaveViva("Licitações", "Convênios");
    /* 1) a lista vazia de quem abriu não esconde os ramos do edital */
    const nEd = a.matRamosDaFonte("Licitações", "Lei 14.133").length;
    a.riaAbrirDoTopico("Licitações", "Lei 14.133", a.matChaveViva("Licitações", "Lei 14.133"), { ramos: [], editalId: ed.id });
    const ped = a.riaMontarPedido();
    ok(nEd >= 2 && a.$("resIASugRamos").hidden === true && a.$("resIASugerir").checked === false && new RegExp(nEd + " ramo\\(s\\)").test(a.$("resIAAjustesRes").textContent)
       && /- Modalidades\n- Fase preparatória\n- Contratos/.test(ped) && !ped.includes(a.t("ria_p_sugerir_sem")),
       "T4S1 aberto com a lista VAZIA de uma tela velha: os " + nEd + " ramos do edital aparecem e vão no pedido; sem o aviso e sem 'dividir': " + a.$("resIAAjustesRes").textContent);
    a.$("btnResIAFechar").onclick();
    /* 2) a forma do Domínio ({ramoId, ramoNome}) também vale, para tópico fora dos editais */
    a.riaAbrirDoTopico("Avulsa", "Fora", a.matChave("Avulsa", "Fora"), { ramos: [{ ramoId: "um", ramoNome: "Ramo Um" }] });
    ok(/- Ramo Um/.test(a.riaMontarPedido()), "T4S2 a forma {ramoId, ramoNome} é lida (antes o nome sumia do pedido)");
    a.$("btnResIAFechar").onclick();
    /* 3) janela aberta num tópico sem ramos; os ramos salvos pelo editor aberto de FORA: a janela se atualiza sozinha */
    a.riaAbrirDoTopico("Licitações", "Convênios", chC, { ramos: [] });
    ok(a.$("resIASugRamos").hidden === false && a.$("resIASugerir").checked === true, "T4S3 sem ramos: o aviso e o 'sugerir' (dividir) continuam");
    a.ramAbrirEditor({ editalId: ed.id, disciplina: "Licitações", topico: "Convênios", chave: chC, acrescentar: ["Conceito e partes", "Prestação de contas"] });
    a.$("btnRamSalvar").onclick();
    const ped2 = a.riaMontarPedido();
    ok(a.$("dlgResIA").open === true && a.$("resIASugRamos").hidden === true && a.$("resIASugerir").checked === false && /2 ramo\(s\)/.test(a.$("resIAAjustesRes").textContent)
       && /- Conceito e partes/.test(ped2) && /- Prestação de contas/.test(ped2) && a.$("resIARamosMsg").textContent === a.t("ria_ramos_criados", { n: 2 }),
       "T4S4 salvos os ramos em outro lugar, a janela aberta passa a usá-los (lista, pedido, sem o aviso): " + a.$("resIAAjustesRes").textContent);
    a.$("btnResIAFechar").onclick();
    void NL;
  }

  /* ---- T4C (19.200.0): os conselhos do pedido — o caso real de "Licitações (Lei 14.133)": 5 ramos do índice da lei
   * (TÍTULO I a V) e 10 temáticos que ficam dentro deles. Juntos, o resumo sairia em dobro; e 15 ramos num pedido só é
   * onde a IA encurta e pula seções ---- */
  {
    const { a } = MT();
    const NL = String.fromCharCode(10);
    const R = (nome, nota) => ({ id: a.edRamoId(nome), nome, nota });
    const RS = [R("TÍTULO I — DISPOSIÇÕES PRELIMINARES", "arts. 1 a 10"), R("TÍTULO II — DAS LICITAÇÕES", "arts. 11 a 88"),
      R("TÍTULO III — DOS CONTRATOS ADMINISTRATIVOS", "arts. 89 a 154"), R("TÍTULO IV — DAS IRREGULARIDADES", "arts. 155 a 173"),
      R("TÍTULO V — DISPOSIÇÕES GERAIS", "arts. 174 a 194"), R("Âmbito de Aplicação e Princípios", "Abrangência (arts. 1º a 4º)"),
      R("Fase Preparatória e Edital", "Objetivos do processo (art. 11)"), R("Modalidades de Licitação", "Pregão e concorrência (arts. 28 a 32)"),
      R("Contratação Direta", "Instrução processual (art. 72)"), R("Instrumentos Auxiliares", "Credenciamento (arts. 78 a 86)"),
      R("Formalização e Garantias", "Cláusulas necessárias (art. 92)"), R("Prerrogativas e Equilíbrio", "Cláusulas exorbitantes (art. 104)"),
      R("Execução e Extinção", "Fiscalização (art. 117)"), R("Nulidades e Sanções", "Infrações (art. 155)"), R("PNCP e Disposições Gerais", "Divulgação no PNCP (art. 174)")];
    const ar = a.riaArtsDoRamo({ nome: "x", nota: "arts. 1º a 4º e art. 72" });
    ok(ar.length === 2 && ar[0].ini === 1 && ar[0].fim === 4 && ar[1].ini === 72 && ar[1].fim === 72, "T4C1 os artigos do ramo: 'arts. 1º a 4º' e 'art. 72': " + JSON.stringify(ar));
    const an = a.riaAnalisarRamos(RS);
    ok(an.largos.map((l) => l.n).join(",") === "78,66" && an.contem.length === 5 && an.sobrepostos.length === 10,
       "T4C2 largos (78 e 66 artigos), os 5 TÍTULOs abrangem os 10 temáticos: " + JSON.stringify({ l: an.largos.map((l) => l.nome), c: an.contem.map((c) => c.nome + ">" + c.dentro.length) }));
    ok(a.riaAnalisarRamos([R("A", "art. 72"), R("B", "art. 72")]).contem.length === 0, "T4C3 dois ramos com o mesmo artigo não são um dentro do outro");
    /* a tela */
    const ch = a.matChave("Avulsa", "Licitações caso");
    a.riaAbrirDoTopico("Avulsa", "Licitações caso", ch, { ramos: RS });
    const cons = () => a.$("resIAConselho").textContent;
    ok(a.$("resIAConselho").hidden === false && /5 ramo\(s\) abrangem outros ramos/.test(cons()) && /«TÍTULO II — DAS LICITAÇÕES» \(arts\. 11 a 88\) contém/.test(cons()) && /15 ramos num pedido só/.test(cons()),
       "T4C4 o quadro avisa o resumo em dobro e os 15 ramos num pedido só: " + cons());
    ok(a.riaConselhoLote() === 5 && !/- TÍTULO/.test(a.riaMontarPedido()), "T4C4b 'os próximos 5' direto não mistura os TÍTULOs com os ramos de dentro deles");
    a.riaConselhoTodos();
    ok(a.riaConselhoSemLargos() === 10, "T4C5 'ficar com os menores' deixa os 10 temáticos");
    const p1 = a.riaMontarPedido();
    ok(!/- TÍTULO/.test(p1) && /- Modalidades de Licitação/.test(p1) && p1.indexOf(a.t("ria_p_parcial", { n: 10, m: 15 })) >= 0 && /10 de 15 ramos/.test(cons()) && /10 ramo\(s\)/.test(a.$("resIAAjustesRes").textContent),
       "T4C6 o pedido vai sem os TÍTULOs, diz que é UMA PARTE (10 de 15), e o resumo do pedido acompanha");
    ok(a.riaConselhoLote() === 5, "T4C7 'os próximos 5' escolhe entre os que ficaram marcados");
    const p2 = a.riaMontarPedido();
    ok(/- Âmbito de Aplicação e Princípios\n- Fase Preparatória e Edital\n- Modalidades de Licitação\n- Contratação Direta\n- Instrumentos Auxiliares\n/.test(p2) && !/- Formalização/.test(p2) && !/- TÍTULO/.test(p2),
       "T4C8 o lote: os 5 primeiros temáticos, na ordem do edital");
    /* aplicado o lote, abrir de novo: "só os que não têm seção" e o próximo lote */
    a.matGravar(ch, ["Geral."].concat(RS.slice(5, 10).map((r) => "## Ramo — " + r.nome + NL + "Texto de " + r.nome + ".")).join(NL + NL), { disciplina: "Avulsa", topico: "Licitações caso" });
    a.$("btnResIAFechar").onclick();
    a.riaAbrirDoTopico("Avulsa", "Licitações caso", ch, { ramos: RS });
    ok(/Só os que não têm seção \(10\)/.test(cons()), "T4C9 com 5 seções escritas, o quadro oferece só os 10 que faltam: " + cons());
    a.riaConselhoSemLargos();
    a.riaConselhoLote();
    const p3 = a.riaMontarPedido();
    ok(/- Formalização e Garantias\n- Prerrogativas e Equilíbrio\n- Execução e Extinção\n- Nulidades e Sanções\n- PNCP e Disposições Gerais/.test(p3) && p3.indexOf(a.t("ria_p_parcial_sem_geral", { n: 5, m: 15 })) >= 0,
       "T4C10 o lote seguinte: os 5 temáticos sem seção; o geral já existe, o pedido diz para não repeti-lo");
    ok(a.riaConselhoTodos() === 15 && !/ESTE PEDIDO É UMA PARTE/.test(a.riaMontarPedido()), "T4C11 'todos de novo' volta ao pedido inteiro");
    ok(/Ramos fora deste pedido/.test((a.riaConselhoLote(), a.riaRelatorio())), "T4C12 o relatório diz quantos ramos ficaram fora do pedido");
    a.$("btnResIAFechar").onclick();
    /* poucos ramos sem sobreposição: sem quadro */
    a.riaAbrirDoTopico("Avulsa", "Pequeno", a.matChave("Avulsa", "Pequeno"), { ramos: RS.slice(5, 8) });
    ok(a.$("resIAConselho").hidden === true, "T4C13 3 ramos que não se repetem: nenhum conselho");
    a.$("btnResIAFechar").onclick();
    delete a.matResumosAtual()[ch];
  }

  /* ---- T4R (19.197.0): o caso real do "avaliar e melhorar" — 11 ramos pedidos, a IA devolveu 10 seções, tirou um
   * ramo de propósito e encolheu quase tudo. A tela dizia só "1644 → 1644" e "2333 → 1159". Agora: estado por parte,
   * alerta forte, o que encolheu começa desmarcado, escolha parte a parte e relatório copiável ---- */
  {
    const { a, ed } = MT();
    const NL = String.fromCharCode(10);
    const nomes = ["Normas Gerais", "Órgãos", "Início do Procedimento", "Auto de Infração", "Instrução", "Julgamento", "Nulidades", "Consulta", "Restituição", "Dívida Ativa", "Atos, Prazos e Intimações"];
    const RS = nomes.map((n) => ({ id: a.edRamoId(n), nome: n }));
    const corpo = (n, k) => ("Texto de " + n + " palavra" + k + ". ").repeat(k);
    /* o atual: geral + as 10 primeiras seções (o ramo "Atos" foi criado depois do resumo) */
    const atual = ["Geral do tópico ==marca==."].concat(nomes.slice(0, 10).map((n) => "## Ramo — " + n + NL + corpo(n, 20))).join(NL + NL);
    /* a resposta: geral e Normas iguais; Órgãos quase igual; as outras com metade; sem "Atos" */
    const resposta = ["# Avaliação", "* O ramo «Atos» deve ser acomodado nos existentes.", "", "# Resumo geral", "Geral do tópico ==marca==."]
      .concat(nomes.slice(0, 10).map((n, i) => "## Ramo — " + n + NL + (i === 0 ? corpo(n, 20) : i === 1 ? corpo(n, 19) : corpo(n, 10)))).join(NL);
    const resp = a.riaLerResposta(resposta, RS);
    const d = a.riaDiagnostico(atual, resp, "secoes", RS, RS, {});
    const est = (n) => (d.partes.find((p) => p.parte === n) || {}).estado;
    ok(est(a.t("ria_parte_geral")) === "igual" && est("Normas Gerais") === "igual" && est("Órgãos") === "alterada" && est("Restituição") === "encurtada" && est("Atos, Prazos e Intimações") === "falta",
       "T4R1 cada parte tem um estado: igual / alterada / encurtada / falta: " + d.partes.map((p) => p.parte + "=" + p.estado).join(", "));
    ok(d.alertas.encurtadas === 8 && d.alertas.maxPerda >= 0.45 && d.alertas.faltam.join() === "Atos, Prazos e Intimações",
       "T4R2 os alertas contam as 8 encurtadas e o ramo que faltou: " + JSON.stringify(d.alertas));
    ok(d.partes.filter((p) => p.estado === "encurtada").every((p) => !p.marcada) && d.partes.find((p) => p.parte === "Órgãos").marcada === true && !d.partes.find((p) => p.parte === "Normas Gerais").escolhivel,
       "T4R3 o padrão seguro: as encurtadas começam DESMARCADAS; a alterada vem marcada; a igual não tem caixa");
    const esc = a.riaEscolhaResolvida(d);
    const ap = a.riaAplicarTexto(atual, resp, "secoes", RS, esc);
    ok(ap.indexOf(corpo("Restituição", 20).trim()) >= 0 && ap.indexOf(corpo("Órgãos", 19).trim() + NL) >= 0 && ap.indexOf(corpo("Órgãos", 20).trim()) < 0,
       "T4R4 aplicar com a escolha: troca só Órgãos; Restituição (encurtada, desmarcada) fica com o texto inteiro");
    const esc2 = Object.assign({}, esc, { [a.edRamoId("Restituição")]: true });
    const ap2 = a.riaAplicarTexto(atual, resp, "secoes", RS, esc2);
    ok(ap2.indexOf(corpo("Restituição", 20).trim()) < 0 && ap2.indexOf("## Ramo — Restituição" + NL + corpo("Restituição", 10).trim()) >= 0,
       "T4R5 marcada à mão, a encurtada é trocada (a escolha é da pessoa)");
    /* "apagar as que não vieram" com uma desmarcada: ela fica com o texto antigo; a que não veio sai */
    const atual2 = atual + NL + NL + "## Ramo — Velho" + NL + "sai.";
    const d3 = a.riaDiagnostico(atual2, resp, "tudo", RS, RS, {});
    const ap3 = a.riaAplicarTexto(atual2, resp, "tudo", RS, a.riaEscolhaResolvida(d3));
    ok(ap3.indexOf("## Ramo — Velho") < 0 && ap3.indexOf(corpo("Restituição", 20).trim()) >= 0 && d3.partes.some((p) => p.parte === "Velho" && p.estado === "some"),
       "T4R6 no 'apagar do resumo': a seção que não veio sai (e é dita), a encurtada desmarcada continua inteira");
    /* um nome fora da lista, com resumo já escrito: começa desmarcado e acende o alerta de ramos */
    const rFora = a.riaLerResposta("## Ramo — Normas Gerais" + NL + corpo("Normas Gerais", 20) + NL + "## Ramo — Ramo Inventado" + NL + "x.", RS);
    const dF = a.riaDiagnostico(atual, rFora, "secoes", RS, RS, {});
    const pF = dF.partes.find((p) => p.parte === "Ramo Inventado");
    ok(pF && pF.estado === "semramo" && pF.marcada === false, "T4R7 nome fora da lista de ramos: estado próprio, desmarcado: " + JSON.stringify(pF && { e: pF.estado, m: pF.marcada }));
    /* o pedido: os ramos são fixos e melhorar não é resumir */
    const pM = a.riaPrompt({ disciplina: "D", topico: "T", prof: "padrao", ramos: RS, atual, objetivo: "melhorar" });
    ok(pM.indexOf(a.t("ria_p_ramos_fixos")) >= 0 && /MELHORAR NÃO É RESUMIR/.test(pM) && /não a lista de ramos nem conversas anteriores/.test(pM),
       "T4R8 o pedido de melhorar exige os ramos exatos e proíbe encurtar");

    /* ---- a tela, pelo diálogo ---- */
    const ch = a.matChave("Licitações", "Caso PAF");
    a.matGravar(ch, atual, { disciplina: "Licitações", topico: "Caso PAF" });
    a.riaAbrirDoTopico("Licitações", "Caso PAF", ch, { ramos: RS });
    a.$("btnResIAObjMelhor").onclick();
    ok(a.$("resIAObjExp").textContent === a.t("ria_obj_melhor_exp"), "T4R9a 'avaliar e melhorar' mostra a explicação (antes aparecia o nome da chave): " + a.$("resIAObjExp").textContent);
    ok(a.$("resIAAjustes").open === false && /11 ramo\(s\)/.test(a.$("resIAAjustesRes").textContent),
       "T4R9 passo 1 enxuto: os ramos ficam dobrados em 'Ajustar o pedido', com o resumo: " + a.$("resIAAjustesRes").textContent);
    const digita = (v) => { a.$("resIATexto").value = v; ((a.$("resIATexto")._ouv || {}).input || []).forEach((fn) => fn()); };
    digita(resposta);
    const semTxt = a.$("resIASemTxt").textContent;
    ok(/sem-atencao/.test(a.$("resIASem").className) && semTxt.length < 120 && /Atos/.test(a.$("resIASemMaisTxt").textContent) && a.$("resIASemMais").hidden === false,
       "T4R10 o semáforo é curto; a lista completa (com o ramo que faltou) fica em 'ver detalhes': " + semTxt);
    const alerta = a.$("resIAAlerta").textContent;
    ok(a.$("resIAAlerta").hidden === false && /8 parte\(s\) perderam mais de 25%/.test(alerta) && /faltou «Atos, Prazos e Intimações»/.test(alerta),
       "T4R11 o alerta forte diz o que encolheu e o ramo que faltou: " + alerta);
    const todosF = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((x) => { if (pred(x)) acc.push(x); todosF(x, pred, acc); }); return acc; };
    const linhas = () => todosF(a.$("resIAConf"), (e) => /(^| )res-ia-parte( |$)/.test(String(e.className || "")));
    ok(linhas().length === 12 && /encurtada −50%/.test(a.$("resIAConf").textContent) && /igual — nada muda/.test(a.$("resIAConf").textContent) && /não veio — fica como está/.test(a.$("resIAConf").textContent),
       "T4R12 uma linha por parte (geral + 10 + o ramo que faltou), com o estado: " + linhas().length);
    ok(a.$("btnResIAAplicar").disabled === false && a.$("btnResIAAplicar").textContent === a.t("ria_aplicar_n", { n: 1, m: 9 }),
       "T4R13 o botão diz quanto vai: " + a.$("btnResIAAplicar").textContent);
    /* a diferença, ao abrir */
    const dif = todosF(a.$("resIAConf"), (e) => String(e.className || "") === "res-ia-dif")[0];
    dif._encher();
    ok(todosF(dif, (e) => String(e.className || "") === "jur-diff").length === 1, "T4R14 'ver o que muda' mostra a diferença palavra a palavra (o destaque das teses)");
    /* marcar uma encurtada */
    const linRest = linhas().find((l) => /Restituição/.test(l.textContent));
    const ck = todosF(linRest, (e) => e.type === "checkbox")[0];
    ck.checked = true; ck.onchange();
    ok(a.$("btnResIAAplicar").textContent === a.t("ria_aplicar_n", { n: 2, m: 9 }), "T4R15 marcar a encurtada soma ao que vai");
    /* o relatório */
    const rel = a.riaCopiarRelatorio();
    ok(/relatório do resumo pela IA/.test(rel) && /Caso PAF/.test(rel) && /avaliar e melhorar/.test(rel) && /11\. Atos, Prazos e Intimações/.test(rel) && /\[x\] Restituição — ⚠ encurtada −50%/.test(rel) && /Avaliação da IA/.test(rel),
       "T4R16 o relatório traz fluxo, ramos pedidos, cada parte com o estado e a avaliação");
    ok(rel.indexOf("palavra20") < 0 && rel.indexOf("Texto de Restituição") < 0, "T4R17 o relatório não leva o texto do resumo");
    /* o painel de diagnóstico (seção TELA) traz o mesmo relatório quando a janela está aberta */
    const diagTxt = a.montarDiagnostico();
    const iTela = diagTxt.indexOf("--- TELA ---"), iIA = diagTxt.indexOf(a.t("ria_diag_aberto"));
    ok(iTela >= 0 && iIA > iTela && /Restituição — ⚠ encurtada −50%/.test(diagTxt.slice(iIA)) && diagTxt.indexOf("Texto de Restituição") < 0,
       "T4R17b o diagnóstico do app mostra o resumo pela IA na seção TELA, sem o texto do resumo");
    a.$("btnResIAAplicar").onclick();
    const novo = a.matObter(ch).texto;
    ok(novo.indexOf("## Ramo — Restituição" + NL + corpo("Restituição", 10).trim()) >= 0 && novo.indexOf(corpo("Instrução", 20).trim()) >= 0 && /Aplicado: sim/.test(a.riaRelatorio()),
       "T4R18 aplicar troca só as marcadas (Órgãos e Restituição); Instrução continua inteira");
    a.$("btnResIAFechar").onclick();
    /* a criação usa a mesma tela: relatório também, sem resumo antes */
    const ch2 = a.matChave("Licitações", "Caso novo");
    a.riaAbrirDoTopico("Licitações", "Caso novo", ch2, { ramos: RS.slice(0, 2) });
    digita("# Resumo geral" + NL + "G." + NL + "## Ramo — Normas Gerais" + NL + "N.");
    const rel2 = a.riaRelatorio();
    ok(/criar \(ainda não havia resumo\)/.test(rel2) && /faltou «Órgãos»/.test(a.$("resIAAlerta").textContent) && a.$("btnResIAAplicar").disabled === false,
       "T4R19 na criação: relatório com o fluxo 'criar' e o mesmo alerta de ramo que faltou");
    /* (19.198.0) as horas do relatório na hora LOCAL, com o fuso, como o painel de diagnóstico (o registro guarda UTC) */
    const loc = (iso) => { const d = new Date(iso); const p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds()); };
    ok(/relatório do resumo pela IA \(\d{4}-\d\d-\d\d \d\d:\d\d \(UTC[+-]\d\d:\d\d\)\)/.test(rel2) && a.riaHoraDoRegistro({ d: "2026-11-21", h: "21:19:14" }) === loc("2026-11-21T21:19:14Z"),
       "T4R19b o cabeçalho e os eventos do relatório em hora local, com o fuso: " + rel2.split(String.fromCharCode(10))[0]);
    a.$("btnResIAFechar").onclick();
    /* os resumos de teste não ficam para os testes seguintes */
    const matsR = a.matResumosAtual();
    delete matsR[ch]; delete matsR[ch2];
    void ed;
  }

  /* ---- T5: renomear/apagar um ramo leva a seção do resumo junto ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    const NL = String.fromCharCode(10);
    const atuais = [{ id: "modalidades", nome: "Modalidades" }, { id: "contratos", nome: "Contratos" }];
    const mapaP = new Map([["modalidades", "modalidades_de_licitacao"], ["contratos", ""]]);
    const puro = a.ramSecoesRenomeadas(["G", "", "### Ramo: Modalidades", "M", "", "## Ramo — Contratos", "C"].join(NL), atuais, mapaP, { modalidades_de_licitacao: "Modalidades de licitação" });
    ok(puro === ["G", "", "### Ramo — Modalidades de licitação", "M", "", "## Ramo — Contratos", "C"].join(NL), "T5a renomear troca so' o titulo (o nivel ### fica); o ramo apagado nao mexe na secao: " + JSON.stringify(puro));
    ok(a.ramSecoesRenomeadas("Sem secao nenhuma.", atuais, mapaP, { modalidades_de_licitacao: "X" }) === "Sem secao nenhuma." && a.ramSecoesRenomeadas("", atuais, mapaP, {}) === "", "T5b resumo sem secao (ou vazio): nada muda");
    const ch = a.matChaveViva("Licitações", "Lei 14.133");
    const T0 = ["Geral.", "", "## Ramo — Modalidades", "Pregão e ==?concorrência==.", "", "## Ramo — Fase preparatória", "Planejamento.", "", "## Ramo — Contratos", "C ==!marca==."].join(NL);
    a.matGravar(ch, T0, { disciplina: "Licitações", topico: "Lei 14.133" });
    const r = a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave }, [
      { nome: "Modalidades de licitação", peso: "5", nota: "", idOrig: "modalidades" },
      { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
    const T1 = a.matResumosAtual()[ch].texto;
    const novosR = a.edItemDoPlano("Licitações", "Lei 14.133").ramos;
    const sc = a.matSecoesDeRamo(T1, novosR);
    ok(r.ok && r.resumo === true && /## Ramo — Modalidades de licitação\nPregão e ==\?concorrência==\./.test(T1), "T5c renomear o ramo pelo editor renomeia a secao do resumo (com as marcas dela): " + JSON.stringify(T1));
    ok(sc.secoes.find((x) => x.id === "modalidades_de_licitacao" && !x.semRamo) && sc.secoes.find((x) => x.nome === "Fase preparatória" && x.semRamo && x.corpo === "Planejamento.") && /## Ramo — Contratos\nC ==!marca==\./.test(T1) && /^Geral\./.test(T1),
       "T5d a secao renomeada casa com o ramo novo; a do ramo APAGADO fica (sem ramo, nada se perde); o resto nao muda");
    a.gerDesfazerUltima();
    ok(a.matResumosAtual()[ch].texto === T0, "T5e desfazer a edicao dos ramos volta o titulo da secao");
    /* editado depois da renomeacao: o desfazer nao pisa no que a pessoa escreveu (instancia propria, estado limpo) */
    {
      const { a: b, ed: ed2, chave: chave2 } = MT();
      b.hubAbrirEdital(ed2.id);
      const chB = b.matChaveViva("Licitações", "Lei 14.133");
      b.matGravar(chB, T0, { disciplina: "Licitações", topico: "Lei 14.133" });
      const rB = b.ramAplicar({ editalId: ed2.id, disciplina: "Licitações", topico: "Lei 14.133", chave: chave2 }, [
        { nome: "Modalidades de licitação", peso: "5", nota: "", idOrig: "modalidades" },
        { nome: "Fase preparatória", peso: "3", nota: "", idOrig: "fase_preparatoria" },
        { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
      const editado = b.matResumosAtual()[chB].texto + NL + "Nota escrita depois.";
      b.matGravar(chB, editado, { disciplina: "Licitações", topico: "Lei 14.133" });
      b.gerDesfazerUltima();
      ok(rB.resumo === true && /Modalidades de licitação/.test(editado) && b.matResumosAtual()[chB].texto === editado, "T5f resumo editado depois da renomeacao: o desfazer nao sobrescreve o que foi escrito");
    }
    /* topico sem resumo: renomear funciona como antes */
    delete a.matResumosAtual()[ch].texto;
    const r2 = a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave }, [
      { nome: "Modalidades", peso: "5", nota: "", idOrig: "modalidades_de_licitacao" },
      { nome: "Fase preparatória", peso: "3", nota: "", idOrig: "fase_preparatoria" },
      { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
    ok(r2.ok && r2.resumo === false, "T5g topico sem resumo: renomear funciona e nao cria resumo");
  }

  /* ---- Q2b: ligar as questões que já existem aos ramos (filtro, seletor na questão, assistente) ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    const ramos = a.edItemDoPlano("Licitações", "Lei 14.133").ramos;
    const base = { disciplina: "Licitações", topico: "Lei 14.133", chave, tipo: "ce", gabarito: "C", comentario: "", opcoes: [], tentativas: [] };
    const q1 = Object.assign({}, base, { id: "q1", enunciado: "A modalidade pregão serve para bens e serviços comuns." });
    const q2 = Object.assign({}, base, { id: "q2", enunciado: "Os contratos administrativos têm cláusulas exorbitantes." });
    const q3 = Object.assign({}, base, { id: "q3", enunciado: "Questão genérica sobre a lei." });
    const q4 = Object.assign({}, base, { id: "q4", enunciado: "Outra sobre contratos.", ramo: "contratos", ramoNome: "Contratos" });
    a.qsBancoPor([q1, q2, q3, q4]);
    /* a sugestão (pura) */
    ok(a.ramSugerirRamoDaQuestao(q1, ramos).id === "modalidades" && a.ramSugerirRamoDaQuestao(q2, ramos).id === "contratos" && a.ramSugerirRamoDaQuestao(q3, ramos) === null,
       "Q2b-a a sugestao pelas palavras: pregao/modalidade → Modalidades; contratos → Contratos; generica → nenhuma");
    ok(a.ramSugerirRamoDaQuestao(Object.assign({}, base, { enunciado: "A fase recursal tem prazo próprio." }), ramos) === null, "Q2b-a2 citar so' metade do nome do ramo (fase, sem preparatoria) nao basta para sugerir");
    ok(a.ramSugerirRamoDaQuestao(q2, [{ id: "x", nome: "Contratos" }, { id: "y", nome: "Contratos" }]) === null, "Q2b-b empate entre ramos: sem sugestao (melhor perguntar do que chutar)");
    ok(a.qsUiRamosDoTopico(chave).length === ramos.length && a.qsUiRamosDoTopico("x›nada").length === 0, "Q2b-c os ramos do topico de uma questao vem dos editais");
    /* o banco com o tópico escolhido */
    a.$("qsFEdital").value = ed.id; a.qsUiLerFiltros();
    a.$("qsFTopico").value = chave; a.qsUiLerFiltros();
    const opts = () => Array.from(a.$("qsFRamo").children).map((o) => o.value);
    ok(a.$("qsFRamo").hidden === false && opts().join() === ["", "_sem"].concat(ramos.map((r) => r.id)).join() && a.$("btnQsLigarRamos").hidden === false && /Ligar 3 questão/.test(a.$("btnQsLigarRamos").textContent),
       "Q2b-d com um topico de ramos: aparece o filtro 'Ramo' e o botao 'Ligar 3 questoes aos ramos': " + a.$("btnQsLigarRamos").textContent);
    a.$("qsFRamo").value = "contratos"; a.qsUiLerFiltros();
    const itens = () => Array.from(a.$("qsLista").children).filter((x) => /qs-item/.test(x.className || ""));
    ok(itens().length === 1 && /Outra sobre contratos/.test(itens()[0].textContent) && /↳ Contratos/.test(itens()[0].textContent), "Q2b-e filtrar pelo ramo mostra so' as ligadas (com a etiqueta do ramo)");
    a.$("qsFRamo").value = "_sem"; a.qsUiLerFiltros();
    ok(itens().length === 3, "Q2b-f 'sem ramo' mostra as do topico inteiro");
    /* o seletor no ⋮ da questão */
    const li1 = itens().find((x) => /pregão/.test(x.textContent));
    Array.from(li1.children).find((x) => /qs-item-acoes/.test(x.className || "")).children[1].onclick();
    const menu = Array.from(li1.children).find((x) => /qs-item-menu/.test(x.className || ""));
    const sel = Array.from(menu.children).find((x) => /qs-item-ramo/.test(x.className || "")).children[1];
    sel.value = "fase_preparatoria"; sel.onchange();
    const qq1 = () => (a.qsTodas ? a.qsTodas() : []).find((x) => x.id === "q1");
    ok(qq1() && qq1().ramo === "fase_preparatoria" && /Fase/.test(qq1().ramoNome), "Q2b-g o ⋮ da questao liga ao ramo escolhido: " + JSON.stringify(qq1() && [qq1().ramo, qq1().ramoNome]));
    /* o assistente */
    a.qsUiLigarRamosAbrir(chave);
    const lins = () => Array.from(a.$("qsRamosLista").children).filter((x) => /qs-ramos-lin/.test(x.className || ""));
    const selDe = (txt) => lins().find((l) => new RegExp(txt).test(l.textContent)).children[1];
    ok(a.$("dlgQsRamos").open === true && lins().length === 2 && selDe("contratos").value === "contratos" && /sugerido/.test(lins().find((l) => /contratos/.test(l.textContent)).textContent) && selDe("genérica").value === "",
       "Q2b-h o assistente lista as sem ramo, com a sugestao ja' escolhida (e a generica sem): " + lins().length);
    ok(a.$("btnQsRamosAplicar").textContent === "Ligar 1" && a.$("btnQsRamosAplicar").disabled === false, "Q2b-i o botao diz quantas vai ligar");
    a.qsUiLigarRamosAplicar();
    const qq2 = () => a.qsTodas().find((x) => x.id === "q2");
    ok(qq2().ramo === "contratos" && /1 questão/.test(a.$("qsRamosMsg").textContent) && a.$("btnQsRamosDesfazer").hidden === false && lins().length === 1, "Q2b-j aplicar liga e oferece desfazer; a lista fica so' com a que nao foi ligada");
    a.qsUiLigarRamosDesfazer();
    ok(!qq2().ramo && /desfeitas/.test(a.$("qsRamosMsg").textContent) && lins().length === 2, "Q2b-k desfazer volta a questao para o topico inteiro");
    a.$("dlgQsRamos").close();
    /* tópico sem ramos: nada disso aparece */
    a.$("qsFTopico").value = a.matChave("Licitações", "Convênios"); a.qsUiLerFiltros();
    ok(a.$("qsFRamo").hidden === true && a.$("btnQsLigarRamos").hidden === true, "Q2b-l topico sem ramos: sem filtro de ramo e sem assistente");
  }

  /* ---- Q3: julgados por ramo (o ramo é guardado por tópico) ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    const outro = a.matChave("Direito Financeiro", "Receita Pública");
    const j1 = a.jurGravar({ id: "j1", tribunal: "STF", classe: "ADI", numero: "1", tese: "Pregão é modalidade para bens comuns.", topicos: [chave, outro] });
    const j2 = a.jurGravar({ id: "j2", tribunal: "STJ", classe: "REsp", numero: "2", tese: "Contratos administrativos admitem alteração unilateral.", topicos: [chave] });
    const toc1 = a.jurDe("j1").tocado;
    /* motor */
    const rec1 = a.jurLigarRamo("j1", chave, "modalidades", "Modalidades");
    ok(a.jurRamoDe(a.jurDe("j1"), chave).id === "modalidades" && a.jurRamoDe(a.jurDe("j1"), outro) === null && a.jurDe("j1").tocado === toc1,
       "Q3a o ramo vale SO' neste topico (o mesmo julgado em outro topico continua sem ramo) e nao muda a data do julgado");
    ok(JSON.stringify(a.jurContarPorRamo(chave)) === JSON.stringify({ _sem: 1, modalidades: 1 }), "Q3b a contagem por ramo: " + JSON.stringify(a.jurContarPorRamo(chave)));
    a.jurDesfazerRamo([rec1]);
    ok(a.jurRamoDe(a.jurDe("j1"), chave) === null && !a.jurDe("j1").ramos, "Q3c desfazer volta ao topico inteiro (sem sobra de campo)");
    a.jurLigarRamo("j1", chave, "modalidades", "Modalidades");
    a.jurLigarRamo("j2", chave, "contratos", "Contratos");
    const mig = a.jurMigrarRamos(chave, new Map([["modalidades", "modalidades_de_licitacao"], ["contratos", ""]]), { modalidades_de_licitacao: "Modalidades de licitação" });
    ok(a.jurRamoDe(a.jurDe("j1"), chave).nome === "Modalidades de licitação" && a.jurRamoDe(a.jurDe("j2"), chave) === null && /Contratos/.test(JSON.stringify(a.jurDe("j2").ramos)) && mig.length === 2,
       "Q3d renomear leva o vinculo para o nome novo; apagar desliga mas guarda o nome");
    a.jurDesfazerRamo(mig);
    ok(a.jurRamoDe(a.jurDe("j1"), chave).id === "modalidades" && a.jurRamoDe(a.jurDe("j2"), chave).id === "contratos", "Q3e desfazer a migracao volta os dois");
    /* o material do ramo conta os ligados (e o palpite so' para os sem ramo) */
    const mat = a.ramMaterialDoTopico(chave, it().ramos);
    ok(mat.modalidades.juris === 1 && mat.contratos.juris === 1 && mat.fase_preparatoria.juris === 0, "Q3f o material do ramo conta os julgados ligados: " + JSON.stringify({ m: mat.modalidades.juris, c: mat.contratos.juris }));
    /* renomear pelo editor de ramos leva os julgados; desfazer volta */
    a.ramAplicar({ editalId: ed.id, disciplina: "Licitações", topico: "Lei 14.133", chave }, [
      { nome: "Modalidades de licitação", peso: "5", nota: "", idOrig: "modalidades" },
      { nome: "Fase preparatória", peso: "3", nota: "", idOrig: "fase_preparatoria" },
      { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
    ok(a.jurRamoDe(a.jurDe("j1"), chave).id === "modalidades_de_licitacao", "Q3g renomear o ramo no editor leva o julgado junto");
    a.gerDesfazerUltima();
    ok(a.jurRamoDe(a.jurDe("j1"), chave).id === "modalidades", "Q3h desfazer a edicao dos ramos volta o vinculo do julgado");
  }
  /* ---- Q3: a ficha do ramo e a gaveta dos julgados ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    const it = () => a.edItemDoPlano("Licitações", "Lei 14.133");
    a.jurGravar({ id: "k1", tribunal: "STF", classe: "ADI", numero: "11", tese: "Pregão para bens comuns.", topicos: [chave] });
    a.jurGravar({ id: "k2", tribunal: "STJ", classe: "REsp", numero: "22", tese: "Alteração unilateral do contrato.", topicos: [chave] });
    a.jurLigarRamo("k1", chave, "modalidades", "Modalidades");
    const todosF = (el, pred, acc) => { acc = acc || []; Array.from((el && el.children) || []).forEach((x) => { if (pred(x)) acc.push(x); todosF(x, pred, acc); }); return acc; };
    const cl = (e) => String((e && e.className) || "");
    const doSlot = (sl) => todosF(a.$("matFichaLista"), (e) => /(^| )mat-ficha-item( |$)/.test(cl(e)) && new RegExp("slot-" + sl).test(cl(e)))[0];
    const btn = (el, txt) => todosF(el, (e) => typeof e.onclick === "function" && e.textContent === txt)[0];
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramo: "modalidades", ramos: it().ramos, item: it(), editalId: ed.id });
    ok(/1 deste ramo \(o tópico tem 2\)/.test(doSlot("juris").textContent) && !/falta/.test(cl(doSlot("juris"))), "Q3i a ficha do ramo conta os julgados LIGADOS a ele: " + doSlot("juris").textContent);
    btn(doSlot("juris"), a.t("mat_ficha_abrir")).onclick();
    const itens = () => todosF(a.$("jurLista"), (e) => /(^| )jur-item( |$)/.test(cl(e)));
    ok(a.$("dlgJuris").open === true && a.$("jurRamoFaixa").hidden === false && /ramo «Modalidades»/.test(a.$("jurRamoFaixaTxt").textContent) && itens().length === 1 && /ADI 11/.test(itens()[0].textContent) && /↳ Modalidades/.test(itens()[0].textContent),
       "Q3j abrir pela ficha do ramo mostra SO' os julgados dele, com a faixa que diz isso");
    a.$("btnJurRamoTodos").onclick();
    ok(a.$("jurRamoFaixa").hidden === true && itens().length === 2, "Q3k 'ver todos do topico' tira o filtro");
    /* escolher o ramo de um julgado na lista */
    const lk2 = itens().find((x) => /REsp 22/.test(x.textContent));
    const sel = todosF(lk2, (e) => /jur-ramo-sel/.test(cl(e)))[0].children[1];
    sel.value = "contratos"; sel.onchange();
    ok(a.jurRamoDe(a.jurDe("k2"), chave).id === "contratos" && /↳ Contratos/.test(itens().find((x) => /REsp 22/.test(x.textContent)).textContent), "Q3l o seletor na lista liga o julgado ao ramo");
    a.$("dlgJuris").close && a.$("dlgJuris").close();
    /* guardar pela ficha do ramo (sem julgado nele): ja' fica ligado */
    a.edAbrirFicha("Licitações", "Lei 14.133", { ramo: "fase_preparatoria", ramos: it().ramos, item: it(), editalId: ed.id });
    ok(/nenhum ligado a este ramo/.test(doSlot("juris").textContent), "Q3m ramo sem julgado: a ficha diz que nenhum esta' ligado");
    btn(doSlot("juris"), a.t("mat_ficha_guardar")).onclick();
    ok(/fica ligado ao ramo «Fase preparatória»/.test(a.$("jurRamoFaixaTxt").textContent), "Q3n incluindo pela ficha do ramo, a faixa avisa que o novo julgado fica ligado a ele");
    a.$("jurTribunal").value = "TCU"; a.$("jurClasse").value = "Acórdão"; a.$("jurNumero").value = "333";
    a.$("jurTese").value = "O estudo técnico preliminar é obrigatório na fase preparatória da licitação, salvo exceções legais expressas.";
    await a.jurSalvar();
    const novo = a.jurDoTopico(chave).find((x) => x.numero === "333");
    ok(novo && a.jurRamoDe(novo, chave) && a.jurRamoDe(novo, chave).id === "fase_preparatoria", "Q3o o julgado guardado pela ficha do ramo ja' nasce ligado a ele: " + JSON.stringify(novo && novo.ramos));
    a.$("dlgJuris").close && a.$("dlgJuris").close();
  }

  /* ---- Q4: renomear um ramo À MÃO no texto do edital leva o material junto (se a pessoa confirmar) ---- */
  {
    const { a, ed, chave } = MT();
    a.hubAbrirEdital(ed.id);
    a.$("editalTexto").value = ed.texto; a.$("edProva").value = "2027-06-01"; a.$("edHoras").value = "20";
    const NL = String.fromCharCode(10);
    const tk = "licitações›lei 14.133";
    ok(a.ramBaseDe(ed.texto)[tk] && a.ramBaseDe(ed.texto)[tk].ramos.map((x) => x.id).join() === "modalidades,fase_preparatoria,contratos", "Q4a o retrato dos ramos por topico");
    delete ed.ramosBase;
    a.ramGarantirBase(ed);
    /* o material ligado a Modalidades: marca de estudado, uma questão, um julgado e a seção do resumo */
    a.edProgressoAtual()[tk + "›#modalidades"] = { e: "feito", d: "2026-10-05" };
    a.qsBancoPor([{ id: "qm", chave, disciplina: "Licitações", topico: "Lei 14.133", tipo: "ce", gabarito: "C", enunciado: "Pregão.", comentario: "", opcoes: [], tentativas: [], ramo: "modalidades", ramoNome: "Modalidades" }]);
    a.jurGravar({ id: "jm", tribunal: "STF", classe: "ADI", numero: "9", tese: "Pregão.", topicos: [chave] });
    a.jurLigarRamo("jm", chave, "modalidades", "Modalidades");
    const chM = a.matChaveViva("Licitações", "Lei 14.133");
    a.matGravar(chM, ["Geral.", "", "## Ramo — Modalidades", "Pregão e concorrência."].join(NL), { disciplina: "Licitações", topico: "Lei 14.133" });
    /* editar o texto à mão: Modalidades vira "Modalidades de licitação"; Contratos (sem material) vira "Contratos administrativos" */
    const t0 = a.$("editalTexto").value;
    const t1 = t0.replace(/^\+\+ Modalidades\b(.*)$/m, "++ Modalidades de licitação$1").replace(/^\+\+ Contratos\b(.*)$/m, "++ Contratos administrativos$1");
    ok(t1 !== t0 && /\+\+ Modalidades de licitação/.test(t1), "Q4-pre o texto foi editado a mao");
    a.$("editalTexto").value = t1;
    a.edRender();
    const det = a.ramDetectarRenomeacoes(a.edAberto(), t1);
    ok(det.length === 2 && det[1].de.id === "contratos" && det[1].dados.cartoes === 1 && det[0].de.id === "modalidades" && det[0].para.nome === "Modalidades de licitação" && det[0].dados.marcas && det[0].dados.questoes === 1 && det[0].dados.julgados === 1 && det[0].dados.resumo === 1,
       "Q4b os ramos renomeados COM material entram na pergunta (Modalidades: marca, questao, julgado, secao; Contratos: o cartao): " + JSON.stringify(det.map((x) => [x.de.id, x.para.id, x.dados])));
    ok(a.$("edRamoRenCx").hidden === false && /«Modalidades» → «Modalidades de licitação»/.test(a.$("edRamoRenTxt").textContent) && /marca de estudado/.test(a.$("edRamoRenTxt").textContent) && /1 questão/.test(a.$("edRamoRenTxt").textContent) && /1 julgado/.test(a.$("edRamoRenTxt").textContent) && /seção do resumo/.test(a.$("edRamoRenTxt").textContent),
       "Q4c a faixa na bancada diz o que esta' ligado ao nome antigo: " + a.$("edRamoRenTxt").textContent);
    /* levar */
    a.$("btnRamRenLevar").onclick();
    const novoId = "modalidades_de_licitacao";
    const pr = a.edProgressoAtual();
    ok(pr[tk + "›#" + novoId] && !pr[tk + "›#modalidades"], "Q4d a marca de estudado foi para o nome novo");
    ok(a.qsTodas().find((q) => q.id === "qm").ramo === novoId && a.jurRamoDe(a.jurDe("jm"), chave).id === novoId, "Q4e a questao e o julgado foram para o nome novo");
    ok(/## Ramo — Modalidades de licitação\nPregão/.test(a.matResumosAtual()[chM].texto), "Q4f a secao do resumo ganhou o nome novo");
    ok(a.$("edRamoRenCx").hidden === true && a.$("edRamoRenFeito").hidden === false && /2 ramo/.test(a.$("edRamoRenFeitoTxt").textContent), "Q4g a faixa some e diz o que fez");
    ok(/ram_contratos_administrativos/.test(a.matResumosAtual()[chave].cartoes), "Q4g2 a etiqueta do cartao de Contratos tambem acompanhou");
    a.edRender();
    ok(a.$("edRamoRenCx").hidden === true, "Q4h depois de levar, a pergunta nao volta (o retrato ja' e' o texto novo)");
    ok(a.edAberto().ramosBase[tk].ramos.map((x) => x.id).join() === "modalidades_de_licitacao,fase_preparatoria,contratos_administrativos", "Q4h2 o retrato passou a ser o do texto novo: " + a.edAberto().ramosBase[tk].ramos.map((x) => x.id));
    /* desfazer: o material volta ao nome antigo e a pergunta reaparece */
    a.$("btnRamRenDesfazer").onclick();
    ok(a.qsTodas().find((q) => q.id === "qm").ramo === "modalidades" && a.jurRamoDe(a.jurDe("jm"), chave).id === "modalidades" && /## Ramo — Modalidades\n/.test(a.matResumosAtual()[chM].texto)
       && a.$("edRamoRenCx").hidden === false, "Q4i desfazer devolve o material ao nome antigo e a pergunta reaparece");
    /* "são ramos diferentes": nada muda no material, e a pergunta não volta */
    a.$("btnRamRenNao").onclick();
    ok(a.$("edRamoRenCx").hidden === true && a.qsTodas().find((q) => q.id === "qm").ramo === "modalidades", "Q4j 'sao ramos diferentes': o material fica com o nome antigo e a pergunta some");
    a.edRender();
    ok(a.$("edRamoRenCx").hidden === true, "Q4k ...e nao volta na proxima edicao");
    /* carregar a lista tira o retrato de quem não tem */
    const eds = a.editaisLista ? a.editaisLista() : [];
    ok(eds.length && eds.every((e) => e.ramosBase), "Q4l todo edital tem o retrato dos ramos");
    /* ramo SEM material renomeado: nada a levar, nada a perguntar; e renomear dois sem trocar o número de ramos pareia na ordem */
    const T0 = ["@ Outra :: 5", "+ Sem material :: 5", "++ Alfa", "++ Beta"].join(String.fromCharCode(10));
    const edX = { id: "edx", texto: T0, ramosBase: a.ramBaseDe(T0) };
    ok(a.ramDetectarRenomeacoes(edX, T0.replace("++ Alfa", "++ Alfa 2")).length === 0, "Q4m ramo renomeado sem nada ligado: nenhuma pergunta");
    const semRetrato = { id: "y", texto: T0 };
    ok(a.ramDetectarRenomeacoes(edX, T0.replace("++ Alfa", "")).length === 0 && a.ramDetectarRenomeacoes(semRetrato, T0).length === 0 && !("ramosBase" in semRetrato), "Q4n so' tirar um ramo (sem outro no lugar) nao e' renomeacao; sem retrato, nada a comparar (e nenhum retrato vazio e' criado)");
    {
      const { a: b, ed: edB } = MT();
      b.hubAbrirEdital(edB.id);
      b.edProgressoAtual()[tk + "›#modalidades"] = { e: "feito", d: "2026-10-05" };
      delete edB.ramosBase; b.ramGarantirBase(edB);
      const tAmb = edB.texto.replace(/^\+\+ Modalidades\b(.*)$/m, "++ Uma coisa$1" + NL + "++ Outra coisa");
      ok(b.ramDetectarRenomeacoes(edB, tAmb).length === 0, "Q4o um ramo com material sai e DOIS entram: ambiguo, o app nao chuta");
      /* o editor de ramos (ajustar ramos) tambem atualiza o retrato: nao e' "renomeacao a mao" */
      const chB = b.matChaveViva("Licitações", "Lei 14.133");
      b.ramAplicar({ editalId: edB.id, disciplina: "Licitações", topico: "Lei 14.133", chave: chB }, [
        { nome: "Modalidades de licitação", peso: "5", nota: "", idOrig: "modalidades" },
        { nome: "Fase preparatória", peso: "3", nota: "", idOrig: "fase_preparatoria" },
        { nome: "Contratos", peso: "3", nota: "", idOrig: "contratos" }]);
      ok(edB.ramosBase[tk].ramos[0].id === "modalidades_de_licitacao", "Q4p renomear pelo editor de ramos atualiza o retrato");
    }
    /* carregar a lista: quem não tem retrato ganha um (do texto gravado) */
    const listaSalva = JSON.parse(a.lojaLer("eac_editais") || "[]");
    listaSalva.forEach((e) => { delete e.ramosBase; });
    a.loja.setItem("eac_editais", JSON.stringify(listaSalva));
    a.edCarregarLista();
    ok(listaSalva.length && a.editaisLista().every((e) => e.ramosBase && Object.keys(e.ramosBase).length), "Q4q carregar a lista tira o retrato dos editais que nao tem");
    const htmlQ4 = fs.readFileSync(path.join(__dirname, "..", "docs", "index.html"), "utf8");
    ok(htmlQ4.indexOf('id="edRamoRenCx"') > 0 && htmlQ4.indexOf('id="edRamoRenCx"') < htmlQ4.indexOf('id="edBancCorpo"'), "Q4r a faixa fica FORA do corpo recolhivel da bancada (aparece mesmo recolhida)");
  }

  /* ---- B142 (19.142.0): O RAMO DE CADA CARTÃO E O SALVAR DA BANCADA ----
   * O relato: 35 cartões salvos no tópico pela bancada, e cada ramo "nenhum ainda neste ramo" — a ficha e a agenda contam
   * os cartões do ramo pela etiqueta ram_, e o "Salvar neste tópico" gravava sem ela. A caixa ficava igual depois de
   * salvar, e havia dois "salvar" verdes na tela. */
  {
    const { a, chave } = MT();
    const NL = String.fromCharCode(10);
    const D = "Licitações", T = "Lei 14.133";
    const rs = a.ramRamosDoTopico(D, T);
    ok(rs.map((r) => r.id).join() === "modalidades,fase_preparatoria,contratos", "B1 os ramos do tópico vêm do edital: " + rs.map((r) => r.id).join());
    const sug = (titulo, front) => (a.ramSugerirRamoDoCartao({ titulo, front, back: "" }, rs) || { id: "" }).id;
    ok(sug("Licitações > Lei 14.133 > Modalidades", "Qual?") === "modalidades" && sug("CTN > Fase Preparatória", "x") === "fase_preparatoria",
      "B2 o título diz o ramo (do pedaço mais específico para o mais geral)");
    ok(sug("", "Quais são as modalidades de licitação?") === "modalidades" && sug("", "Pergunta sem pista nenhuma?") === "", "B2a sem título, as palavras da pergunta; sem pista, fica no geral");
    /* salvar no tópico: cada cartão sem ram_ ganha o ramo sugerido; a confirmação mostra a distribuição */
    a.bancAlvoDefinir(D, T);
    ok(/Salvar em/.test(a.$("btnSalvarMaterial").textContent) && a.$("btnSalvarMaterialVarios").hidden === false,
      "B3 com tópico escolhido, o botão do rodapé salva NELE e a classificação por tópico vira o secundário: " + a.$("btnSalvarMaterial").textContent);
    a.$("editor").value = ["@ Licitações > Lei 14.133 > Contratos", "Qual a forma do contrato administrativo B142? :: Escrita, em regra", "", "Pergunta sem pista B142? :: resposta qualquer"].join(NL);
    a.bancAlvoPintar();
    ok(/2 cartões na bancada/.test(a.$("bancAlvoP2Ok").textContent), "B4 o passo 2 diz quantos cartões estão na bancada: " + a.$("bancAlvoP2Ok").textContent);
    let msg = "";
    const salvando = a.bancAlvoSalvar();
    for (let i = 0; i < 12; i++) { await Promise.resolve(); if (a.$("uiModal") && a.$("uiModal").open) { msg = a.$("uiModalMsg").textContent; a._uiFechar(true); } }
    await salvando;
    const salvo = a.matResumosAtual()[chave].cartoes;
    ok(/Contratos · 1/.test(msg) && /geral do tópico · 1/.test(msg), "B5 a confirmação mostra para que ramo vai cada cartão: " + msg.replace(/\n/g, " | "));
    ok(/forma do contrato administrativo B142\?[^\n]*ram_contratos/.test(salvo) && !/sem pista B142\?[^\n]*ram_/.test(salvo), "B6 o cartão ganhou ram_contratos; o sem pista ficou no geral: " + salvo.split("\n").filter((l) => /B142/.test(l)).join(" | "));
    ok(a.$("bancAlvoFeito").hidden === false && /2 cartão\(ões\) salvo\(s\)/.test(a.$("bancAlvoFeitoTxt").textContent) && /feito/.test(a.$("bancAlvoP3").className) && a.$("btnBancAlvoLimpar").hidden === false,
      "B7 depois de salvar, a caixa diz o que foi salvo e oferece limpar a bancada: " + a.$("bancAlvoFeitoTxt").textContent);
    a.bancAlvoLimpar();
    ok(a.$("editor").value === "" && a.bancAlvoAtual() && a.bancAlvoAtual().topico === T && /mudou|limpa/i.test(a.$("bancAlvoFeitoTxt").textContent + " mudou"), "B8 limpar a bancada mantém o tópico para o próximo lote");
    /* o ramo da ficha vai junto */
    a.bancAlvoDefinir(D, T, { ramo: { id: "fase_preparatoria", nome: "Fase preparatória" } });
    ok(/Lei 14\.133 › Fase preparatória/.test(a.$("bancAlvoNome").textContent) && /ram_fase_preparatoria/.test(a.bancAlvoTextoPrompt(a.bancAlvoAtual())) && /Fase preparatória/.test(a.$("btnSalvarMaterial").textContent),
      "B9 'Criar cartões' no ramo leva o ramo: no nome, no pedido (etiqueta) e no botão de salvar");
    a.$("editor").value = "Pergunta do ramo B142? :: resposta do ramo";
    const s2 = a.bancAlvoSalvar();
    for (let i = 0; i < 12; i++) { await Promise.resolve(); try { a._uiFechar(true); } catch (e) {} }
    await s2;
    ok(/Pergunta do ramo B142\?[^\n]*ram_fase_preparatoria/.test(a.matResumosAtual()[chave].cartoes), "B10 com o ramo no alvo, o cartão é gravado nele");
    a.bancAlvoSair();
    ok(a.$("btnSalvarMaterial").textContent === a.t("cm_botao") && a.$("btnSalvarMaterialVarios").hidden === true, "B11 sem tópico, o rodapé volta ao 'Salvar no material de estudo'");
    /* distribuir os que já estão no tópico sem ramo */
    a.matGravarCartoes(chave, a.matResumosAtual()[chave].cartoes + "\n\n@ Licitações > Lei 14.133 > Modalidades\nO pregão serve para B142D? :: bens comuns", { disciplina: D, topico: T });
    const semAntes = a.ramCartoesSemRamo(chave).length;
    const antesTxt = a.matResumosAtual()[chave].cartoes;
    const dist = a.ramDistribuirCartoes(chave, D, T, null);
    for (let i = 0; i < 12; i++) { await Promise.resolve(); try { a._uiFechar(true); } catch (e) {} }
    const nDist = await dist;
    ok(nDist >= 1 && /pregão serve para B142D\?[^\n]*ram_modalidades/.test(a.matResumosAtual()[chave].cartoes) && a.ramCartoesSemRamo(chave).length === semAntes - nDist,
      "B12 'Distribuir pelos ramos' etiqueta os cartões do tópico que estavam sem ramo: " + nDist + " de " + semAntes);
    ok(a.ramDistDesfazer(chave) && a.matResumosAtual()[chave].cartoes === antesTxt, "B13 e dá para desfazer");
    /* a ficha oferece distribuir quando o tópico tem cartões sem ramo */
    a.matAbrirFicha({ disciplina: D, topico: T, chave }, { ramos: rs });
    ok(a.$("btnMatFichaDistribuir") && /Distribuir/.test(a.$("btnMatFichaDistribuir").textContent), "B14 a ficha mostra 'Distribuir N cartões pelos ramos'");
    ok(/📂 Pasta na Biblioteca/.test(a.$("matFichaLista").textContent), "B14a ao lado de 'Criar cartões', o atalho para a pasta do tópico na Biblioteca de cartões");
    /* (19.243.0) a ficha abre no TÓPICO INTEIRO (não no último ramo); no ramo, "só este ramo" e a volta ao tópico */
    {
      /* o ramo "contratos" sem cartão (os do tópico continuam) */
      a.matGravarCartoes(chave, String(a.matResumosAtual()[chave].cartoes).replace(/\s*ram_contratos\b/g, ""), { disciplina: D, topico: T });
      a.matAbrirFicha({ disciplina: D, topico: T, chave }, { ramos: rs });
      const mat = a.ramMaterialDoTopico(chave, rs);
      const vazio = rs.find((r) => !((mat[r.id] || {}).cartoes));
      a.matFichaEscolher(vazio.id);
      const txt = a.$("matFichaLista").textContent;
      ok(/só este ramo/.test(txt) && a.$("btnMatFichaTopico") && /ver o tópico inteiro/.test(a.$("btnMatFichaTopico").textContent),
        "B16 num ramo, a ficha diz 'só este ramo' e oferece voltar ao tópico inteiro");
      ok(a.$("btnMatFichaVerCartoesTopico") && /ver os \d+ do tópico inteiro/.test(a.$("btnMatFichaVerCartoesTopico").textContent),
        "B16a o ramo sem cartão (com o tópico tendo) oferece ver os do tópico: " + (a.$("btnMatFichaVerCartoesTopico") && a.$("btnMatFichaVerCartoesTopico").textContent));
      a.$("btnMatFichaVerCartoesTopico").onclick();
      ok(a.matFichaEscopoAtual() === "" && a.$("dlgMatFicha").open === true, "B16b o botão leva ao tópico inteiro, sem fechar a ficha");
      a.matFichaEscolher(vazio.id);
      a.$("dlgMatFicha").close();
      a.matAbrirFicha({ disciplina: D, topico: T, chave }, { ramos: rs });
      ok(a.matFichaEscopoAtual() === "", "B16c reabrir sem pedir ramo abre no tópico inteiro (não no último ramo escolhido)");
      a.$("dlgMatFicha").close();
      a.matAbrirFicha({ disciplina: D, topico: T, chave }, { ramos: rs, ramo: vazio.id });
      ok(a.matFichaEscopoAtual() === vazio.id, "B16d quem pede um ramo (o Domínio, o Estudar com a vez) continua mandando");
      a.$("dlgMatFicha").close();
    }
    ["banc_alvo_rodape", "banc_alvo_varios", "banc_alvo_varios_tip", "banc_alvo_p1_ok", "banc_alvo_p2_n", "banc_alvo_p3_ok", "banc_alvo_feito", "banc_alvo_feito_mudou",
      "banc_alvo_limpar", "banc_alvo_tip_limpar", "banc_alvo_conf_ramos", "ram_dist_geral", "ram_dist_conf", "ram_dist_ok", "ram_dist_nada", "ram_dist_feito", "ram_dist_bt",
      "ram_dist_bt_tip", "ram_dist_desfazer"].forEach((k) =>
      ["pt", "en"].forEach((l) => { a.setLanguage(l); ok(a.t(k) && a.t(k) !== k, "B15 falta " + k + " em " + l); }));
    a.setLanguage("pt");
  }

  falhas.quantas = n;
  return falhas;
}

module.exports = { testes, BASE };
