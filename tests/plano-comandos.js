/* =====================================================================
 * A AGENDA E O DIAGNÓSTICO PELOS COMANDOS (19.309.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. plano.agenda devolve a MESMA lista que a tela mostra, na mesma ordem, cada item com tipo, minutos, quanto vale,
 *      o porquê e por onde começar; a semana tem os 7 dias; o filtro por edital e "hoje" funcionam.
 *  P2. plano.diagnostico tem os MESMOS números do painel de disciplinas (panoramaDisciplinas do plano da agenda).
 *  P3. Os riscos vêm com a frase pronta (sem chave nem {lugar} vazio) e os dados; o grave primeiro. "zerar elimina"
 *      com disciplina sem nada estudado é risco grave; sem a regra na ficha, não há.
 *  P4. Ler não muda nada: nem os dados guardados, nem a esteira.
 *  P5. Sem agenda (todas as provas passaram), a resposta diz por quê; edital que não existe é erro.
 *  P6. O pedido de "🤖 Pedir à IA" leva o que o plano diz da disciplina.
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const dia = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const achar = (raiz, f, acc) => { const out = acc || []; if (!raiz) return out; Array.from(raiz.children || []).forEach((c) => { if (f(c)) out.push(c); achar(c, f, out); }); return out; };
  const A = ["# Alfa | prova: " + dia(60) + " | horas: 20", "# ficha | banca: FGV | zerar: elimina",
    "& Básicos | minimo: 60%", "@ Português Alfa :: 10p", "+ Crase Alfa :: 3", "+ Regência Alfa :: 2",
    "& Específicos | minimo: 50%", "@ Contabilidade Alfa :: 30p", "+ PCASP Alfa :: 5", "+ Balanço Alfa :: 4", "@ Auditoria Alfa :: 20p", "+ Amostragem Alfa :: 4"].join("\n");
  const B = ["# Beta | prova: " + dia(120) + " | horas: 10", "@ Direito Beta :: 5", "+ Atos Beta :: 5", "+ Contratos Beta :: 3"].join("\n");

  /* Crase estudada: o bloco Básicos fica APERTADO (60% de 60%) e vem antes, no texto, do Específicos ABAIXO do corte */
  const PROG = { "português alfa›crase alfa": { e: "feito", d: dia(-3) } };
  const { api, janela } = rodar({ lojaInicial: {
    eac_editais: JSON.stringify([{ id: "a", nome: "Alfa", texto: A, progresso: PROG }, { id: "b", nome: "Beta", texto: B, progresso: {} }]),
    eac_edital_atual: "a", eac_edital_texto: A, eac_edital_progresso: JSON.stringify(PROG),
    eac_edital_diario: JSON.stringify([{ d: dia(-3), c: "português alfa›crase alfa", n: "Crase Alfa", disc: "Português Alfa", m: 50, a: "estudo" }]),
  } });
  api.matIniciar(); api.edIniciar(); api.hubIniciar();
  const a = { id: "a" }, b = { id: "b" };
  api.hubAbrirEdital(a.id);
  api.edAbaDefinir("agenda");
  api.hubRender();
  const eac = janela.eac;
  const le = async (n, x) => { const r = await eac.executar(n, x); ok(r.ok, n + " falhou: " + JSON.stringify(r)); return r.resultado || {}; };
  const foto = () => JSON.stringify(["eac_editais", "eac_edital_diario", "eac_edital_progresso", "eac_edital_texto"].map((k) => api.loja.getItem(k))) + "|" + api.estPendentes().length;
  const antes = foto();

  /* ---- P1: a agenda ---- */
  const ag = await le("plano.agenda");
  const todos = (ag.hoje || []).concat(ag.depois || []);
  ok(todos.length > 0 && ag.total === todos.length, "P1 a agenda veio vazia: " + JSON.stringify(ag).slice(0, 300));
  ok(ag.semana && ag.semana.dias.length === 7 && ag.semana.metaMin > 0 && typeof ag.cotaHojeMin === "number", "P1a a semana sem os 7 dias ou sem meta: " + JSON.stringify(ag.semana));
  ok(ag.editais.length === 2 && ag.editais.every((e) => e.nome && e.id), "P1b os editais da agenda: " + JSON.stringify(ag.editais));
  ok(todos.every((i) => ["novo", "revisao", "vencida", "fraco", "andamento"].indexOf(i.tipo) >= 0 && i.minutos > 0 && i.topico && i.disciplina && i.chave && i.porque && typeof i.valeNaProva === "number"),
    "P1c item sem tipo, minutos, porquê ou quanto vale: " + JSON.stringify(todos[0]));
  /* a mesma ordem da tela: cada tópico aparece depois do anterior no texto da agenda */
  const cx = achar(api.$("edAgendaTopo"), (x) => / ed-agenda-cx /.test(" " + x.className + " ")).slice(-1)[0];
  const tx = cx ? cx.textContent : "";
  /* a tela mostra os primeiros e esconde o resto atrás de "ver os outros N": os mostrados na ordem, e os N que faltam */
  let pos = -1, ordem = true, faltam = 0;
  todos.forEach((i) => { const p = tx.indexOf(i.topico, pos + 1); if (p < 0) faltam++; else if (faltam) ordem = false; else pos = p; });
  const outros = (tx.match(/ver os outros (\d+)/) || [0, "0"])[1];
  ok(cx && ordem && faltam === Number(outros), "P1d a lista do comando não é a da tela, na mesma ordem: faltam " + faltam + ", a tela esconde " + outros);
  ok(todos.some((i) => /risco de corte/.test(i.reforco)) && todos.every((i) => typeof i.reforco === "string"), "P1g o reforço pelo corte, que a tela escreve, não veio no item");
  const soB = await le("plano.agenda", { edital: String(b.id) });
  ok(soB.total > 0 && soB.hoje.concat(soB.depois).every((i) => i.edital === String(b.id)) && soB.total < ag.total, "P1e o filtro por edital: " + soB.total + " de " + ag.total);
  const soHoje = await le("plano.agenda", { periodo: "hoje" });
  ok(soHoje.depois === undefined && soHoje.hoje.length === (ag.hoje || []).length, "P1f 'hoje' trouxe o depois ou outra lista");
  const nHoje = Number((tx.match(/Hoje\s*(\d+) tarefa/) || [0, -1])[1]);
  ok(nHoje === ag.hoje.length, "P1h 'Hoje' tem " + ag.hoje.length + " no comando e " + nHoje + " na tela");

  /* ---- P2 e P3: o diagnóstico ---- */
  const dg = await le("plano.diagnostico", { edital: String(a.id) });
  let ea = null; api.edListaTeste((l) => { ea = l.find((x) => x.id === a.id); });
  const pan = api.panoramaDisciplinas(api.plPlanoDe(ea).plano);
  ok(dg.disciplinas.length === pan.length && dg.disciplinas.every((d, k) => d.nome === pan[k].nome && d.valeNaProva === pan[k].fatia && d.pesoEstudadoPct === pan[k].pesoFeito
    && d.faltaPct === pan[k].lacuna && d.topicos === pan[k].total && d.estudados === pan[k].feitos), "P2 os números não são os do painel: " + JSON.stringify(dg.disciplinas[0]) + " × " + JSON.stringify({ f: pan[0].fatia, l: pan[0].lacuna }));
  ok(dg.prova.data === dia(60) && dg.prova.dias > 50 && dg.tempo.planejadoMinSemana > 0 && dg.zerarElimina === true && dg.edital.nome === "Alfa", "P2a prova, tempo e regra do zero: " + JSON.stringify([dg.prova, dg.tempo, dg.zerarElimina]));
  const R = dg.riscos;
  ok(R.length && R.every((x) => x.tipo && typeof x.frase === "string" && x.frase.length > 10 && !/\{|pn_|undefined/.test(x.frase)), "P3 risco sem frase pronta: " + JSON.stringify(R));
  const z = R.find((x) => x.tipo === "zerar");
  ok(z && z.grave && R[0].grave && z.dados.disciplinas.indexOf("Contabilidade Alfa") >= 0 && /Contabilidade Alfa/.test(z.frase) && z.dados.disciplinas.length === 2 && z.dados.disciplinas.indexOf("Português Alfa") < 0,
    "P3a zerar elimina com disciplina sem estudo não é risco grave: " + JSON.stringify(z));
  const bAb = R.findIndex((x) => x.tipo === "bloco" && x.grave && x.dados.cortePct === 50), bAp = R.findIndex((x) => x.tipo === "bloco" && !x.grave && x.dados.cortePct === 60);
  ok(bAb >= 0 && bAp >= 0, "P3b os blocos abaixo e perto do corte não viraram risco: " + JSON.stringify(R.map((x) => [x.tipo, x.grave, x.frase])));
  ok(bAb < bAp, "P3e o bloco abaixo do corte (grave) veio depois do apertado (leve)");
  ok(dg.disciplinas.some((d) => d.nome === "Português Alfa" && d.pesoEstudadoPct === 60 && d.pesoRevisadoPct === 0 && d.estudados === 1), "P2b o estudado e o revisado de Português: " + JSON.stringify(dg.disciplinas.find((d) => /Port/.test(d.nome))));
  ok(R.findIndex((x) => !x.grave) < 0 || R.slice(R.findIndex((x) => !x.grave)).every((x) => !x.grave), "P3c um risco grave depois de um leve");
  const dgB = await le("plano.diagnostico", { edital: String(b.id) });
  ok(dgB.zerarElimina === null && !dgB.riscos.some((x) => x.tipo === "zerar"), "P3d sem a regra na ficha, apareceu o risco do zero");

  /* ---- P4: ler não muda nada ---- */
  ok(foto() === antes, "P4 ler a agenda ou o diagnóstico mudou dados ou a esteira");

  /* ---- P5: erros e agenda vazia ---- */
  const x1 = await eac.executar("plano.diagnostico", { edital: "nao-existe" });
  const x2 = await eac.executar("plano.agenda", { edital: "nao-existe" });
  const x3 = await eac.executar("plano.agenda", { periodo: "mes" });
  ok(!x1.ok && x1.erro === "falhou" && !x2.ok && x2.erro === "falhou" && !x3.ok && x3.erro === "argumentos", "P5 edital inexistente ou período errado passou");
  {
    const r2 = rodar();
    r2.api.matIniciar(); r2.api.edIniciar(); r2.api.hubIniciar();
    r2.api.edCriar("Velho", "# Velho | prova: " + dia(-20) + " | horas: 10\n@ Matéria :: 3\n+ Tópico :: 3");
    r2.api.hubRender();
    const v = await r2.janela.eac.executar("plano.agenda");
    ok(v.ok && v.resultado.total === 0 && /prova/.test(v.resultado.aviso), "P5a sem edital ativo, a agenda não disse por quê: " + JSON.stringify(v));
  }

  /* ---- P6: o pedido de "Pedir à IA" ---- */
  const ctx = api.piaContexto({ disciplina: "Contabilidade Alfa", topico: "PCASP Alfa", chave: "contabilidade alfa›pcasp alfa" }, a.id);
  const ped = api.piaPedido(ctx, { cartoes: true }, "anexo");
  ok(/O QUE O APP VÊ/.test(ped) && /Contabilidade Alfa vale \d+% da prova/.test(ped) && /Nenhuma questão/.test(ped), "P6 o pedido não leva o que o plano diz da disciplina");
  ok(api.pnContextoIA({ editalId: a.id, disciplina: "Não Existe", topico: "x" }) === "", "P6a disciplina fora do plano deveria dar trecho vazio");

  return falhas;
}

module.exports = { testes };
