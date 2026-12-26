/* =====================================================================
 * OS REGISTROS E AS MELHORIAS PELOS COMANDOS, E OS NÚMEROS EXPLICADOS DO EDITAL (19.320.0)
 *
 * O QUE PRECISA SER VERDADE:
 *  G1. O nível é o que aconteceu: "falhou"/"não gravou" é aviso, em qualquer lugar da linha; "0 linhas ignoradas", a
 *      recusa feita pela pessoa e "Conflito de leis" (matéria) não são; o que diz "não gravou" não roda com a rotina.
 *  G2. A esteira, os agentes e o backup têm assunto, e o botão deles existe no Diagnóstico.
 *  G3. registros.resumo agrupa pelo que se repete (os números não contam), com versões, e diz o que ainda acontece hoje.
 *  G4. registros.listar: os filtros, a página seguinte sem repetir nem pular, "perto" na ordem em que aconteceu.
 *  G5. Um id é do mesmo evento depois que outros entram, também com dois iguais no mesmo segundo. A hora leva o fuso.
 *  G6. Chave, e-mail, CPF e telefone não saem; ler não muda nada; pedido errado diz o que está errado.
 *  G7. melhorias.listar/ler: abertas por padrão, com o relatório só no ler.
 *  G8. As fichas do edital: os números são os da tela, sem nome de concurso, disciplina ou tópico.
 *  G9. Abertura lenta: a repintura antes do edIniciar não apaga as marcações do edital aberto.
 *  G10. O botão do Diagnóstico copia o pedido; tudo está ligado no index.html e no sw.js, na ordem certa.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { rodar } = require("./fumaca.js");
const src = (a) => fs.readFileSync(path.join(__dirname, "..", "docs", a), "utf8");

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const AGORA = Date.now(), seg = (k) => new Date(AGORA - k * 1000);
  const ev = (k, tipo, msg, extra, v, s) => { const d = seg(k).toISOString(); return { h: d.slice(11, 19), d: d.slice(0, 10), s: s || "aaaa", v: v || "19.320.0", tipo, msg, extra: extra || "" }; };

  /* ---- G1 ---- */
  {
    const { api } = rodar({});
    const nv = (g, m, x, quer) => { const r = api.rtNivel(g, m, x || ""); ok(r === quer, "G1 [" + g + "] " + m + " | " + (x || "") + " = " + r + ", e não " + quer); };
    nv("BACKUP", "automático não gravou", "sem permissão", "aviso");
    nv("BACKUP", "automático falhou", "", "aviso");
    nv("JURIS", "consulta", "falha ao ler a página", "aviso");
    nv("ARMAZEN", "não consegui abrir", "", "aviso");
    nv("EDITAL-TEXTO", "15 disciplinas, 256 tópicos", "0 linhas ignoradas, 0 sem peso", "info");
    nv("EDITAL-TEXTO", "15 disciplinas, 256 tópicos", "3 linhas ignoradas, 0 sem peso", "aviso");
    nv("EDITAL-TEXTO", "15 disciplinas, 256 tópicos", "10 linhas ignoradas", "aviso");
    nv("ESTEIRA", "recusada: cartões", "motivo: repetido", "info");
    nv("ESTEIRA", "aplicar falhou", "", "aviso");
    nv("EDITAL", "gravacao recusada", "", "aviso");
    nv("LEI", "lei aberta", "Conflito de leis no tempo", "detalhe");
    nv("ERRO", "x", "", "erro");
    ok(api.regEhFixo({ tipo: "BACKUP", msg: "automático não gravou" }) && api.regEhFixo({ tipo: "ESTEIRA", msg: "aplicar falhou" }) && !api.regEhFixo({ tipo: "ESTEIRA", msg: "recusada: cartões" }), "G1b o que fica fora do rodízio");
  }

  /* ---- G2 a G6 ---- */
  {
    const L = [];
    for (let k = 0; k < 130; k++) L.push(ev(9000 - k * 20, "LEI", "lei aberta " + k, "x"));
    L.push(ev(3000, "BACKUP", "automático não gravou", "tentativa 1 fulano@exemplo.com 123.456.789-09 AIzaSyA1234567890abcdefghijklmnopqrstuv", "19.310.0", "bbbb"));
    L.push(ev(2900, "ESTEIRA", "proposta recebida", "", "", "cccc"));
    L.push(ev(2000, "BACKUP", "automático não gravou", "tentativa segunda", "19.320.0", "cccc"));
    L.push(ev(1990, "MODO", "modo cartoes", "", "", "cccc"));
    L.push(ev(1980, "AGENTES", "falhou o pedido 12", "", "19.311.0", "cccc"));
    L.push(ev(1000, "AGENTES", "falhou o pedido 99", "resposta de fulano@exemplo.com", "19.312.0", "cccc"));
    L.push(ev(700, "MODO", "um"), ev(700, "MODO", "dois"), ev(500, "LEI", "igual", "z"), ev(500, "LEI", "igual", "z"));
    const r = rodar({ lojaInicial: { eac_registro: JSON.stringify(L) } }), { api, janela } = r, eac = janela.eac;
    api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    const ler = async (n, a) => { const x = await eac.executar(n, a || {}); return x; };

    const T = api.rtTudo({});
    const as = (tag) => (T.find((x) => x.tag === tag) || { assuntos: [] }).assuntos.join();
    ok(as("BACKUP") === "backup" && as("ESTEIRA") === "ia" && as("AGENTES") === "ia", "G2 os assuntos: " + [as("BACKUP"), as("ESTEIRA"), as("AGENTES")]);
    api.rtIniciarTela({ assunto: "ia" });
    ok(Array.from(api.$("diagAssuntos").children).some((b) => /^IA e agentes/.test(b.textContent)) && Array.from(api.$("diagAssuntos").children).some((b) => /^Backup/.test(b.textContent)), "G2b faltam os botões");

    const antes = JSON.stringify(api.rtTudo({}).length);
    const s = (await ler("registros.resumo")).resultado;
    const g = s.problemas.find((x) => x.tipo === "BACKUP"), ga = s.problemas.find((x) => x.tipo === "AGENTES");
    ok(g && g.vezes === 2 && g.versoes.join() === "19.320.0,19.310.0" && g.aconteceNaVersaoAtual === (s.versaoAtual === "19.320.0"), "G3a o grupo do backup: " + JSON.stringify(g));
    ok(ga && ga.vezes === 2 && ga.aconteceNaVersaoAtual === false && ga.primeira < ga.ultima, "G3b os números separaram o mesmo problema: " + JSON.stringify(ga));
    ok(s.porNivel.aviso === 4 && s.porAssunto.ia === 4 /* mais o "agente novo" desta leitura */ && !("tudo" in s.porAssunto) && /^\d{4}-\d\d-\d\dT/.test(s.guarda[0].desde), "G3c as contas: " + JSON.stringify([s.porNivel, s.porAssunto, s.guarda[0]]));
    ok(s.guarda.some((x) => x.origem === "geracao") && s.guarda.some((x) => x.origem === "vinculo"), "G3d a origem do resumo não é a dos eventos");

    const l1 = (await ler("registros.listar", { assunto: "leis", limite: 50 })).resultado;
    const l2 = (await ler("registros.listar", { assunto: "leis", limite: 50, antesDe: l1.continuarEm })).resultado;
    const l3 = (await ler("registros.listar", { assunto: "leis", limite: 200, antesDe: l2.continuarEm })).resultado;
    const todos = l1.eventos.concat(l2.eventos, l3.eventos), nomes = todos.map((x) => x.mensagem);
    ok(l1.total === 132 && l1.eventos.length === 50 && todos.length === 131 && new Set(nomes).size === 131 && l3.continuarEm === null, "G4a as páginas: " + [l1.total, todos.length, new Set(nomes).size, l3.continuarEm]);
    ok(l1.eventos[0].mensagem === "igual" && l1.eventos[0].vezes === 2 && l1.eventos[1].mensagem === "lei aberta 129", "G4b os iguais não se juntaram: " + JSON.stringify(l1.eventos[0]));
    const u1 = (await ler("registros.listar", { assunto: "leis", limite: 1 })).resultado, u2 = (await ler("registros.listar", { assunto: "leis", limite: 1, antesDe: u1.continuarEm })).resultado;
    ok(u1.eventos[0].vezes === 2 && u2.eventos[0].mensagem === "lei aberta 129", "G4j a página que acaba num grupo repete: " + u2.eventos[0].mensagem);
    const no = api.rgEventos().map((x) => x.msg);
    ok(no.indexOf("dois") >= 0 && no.indexOf("dois") < no.indexOf("um"), "G4k no mesmo segundo, o último gravado não vem antes");
    const p = (await ler("registros.listar", { gravidade: "problemas" })).resultado;
    ok(p.eventos.length === 4 && p.eventos.every((x) => x.nivel === "aviso"), "G4c problemas: " + p.eventos.length);
    const b = (await ler("registros.listar", { busca: "GRAVOU segunda" })).resultado;
    ok(b.total === 1 && b.eventos[0].detalhe === "tentativa segunda", "G4d a busca: " + b.total);
    ok((await ler("registros.listar", { sessao: "bbbb" })).resultado.total === 1 && (await ler("registros.listar", { versao: "19.311.0" })).resultado.total === 1, "G4e sessão e versão");
    const nav = (await ler("registros.listar", { sessao: "cccc" })).resultado, nav2 = (await ler("registros.listar", { sessao: "cccc", telas: true })).resultado;
    ok(nav.trocasDeTela === 1 && nav2.total === nav.total + 1, "G4f as trocas de tela: " + [nav.trocasDeTela, nav.total, nav2.total]);
    const pt = (await ler("registros.listar", { perto: b.eventos[0].id, minutos: 16 })).resultado;
    ok(pt.eventos.map((x) => x.tipo).join() === "ESTEIRA,BACKUP,MODO,AGENTES" && pt.eventos[1].id === pt.alvo, "G4g perto: " + pt.eventos.map((x) => x.tipo).join());
    const p3 = (await ler("registros.listar", { perto: b.eventos[0].id, minutos: 240, limite: 3 })).resultado;
    ok(p3.eventos.length === 3 && p3.eventos.some((x) => x.id === p3.alvo) && p3.foraDoLimite === p3.total - 3, "G4h perto com limite: " + p3.eventos.length + " " + p3.foraDoLimite);
    const pl = (await ler("registros.listar", { perto: b.eventos[0].id, minutos: 240, limite: 200 })).resultado.eventos.map((x) => x.quando);
    ok(pl.length > 20 && pl.every((x, i) => !i || pl[i - 1] <= x), "G4l perto fora da ordem em que aconteceu");
    const h = l1.eventos[5].quando;
    const de = (await ler("registros.listar", { desde: h.slice(0, 16), assunto: "leis", limite: 200 })).resultado;
    ok(de.total >= 6 && de.total < 20 && (await ler("registros.listar", { ate: h.slice(0, 10), limite: 1 })).resultado.total > 0, "G4i desde/até: " + de.total);

    const ids = api.rgEventos().map((x) => x.id);
    const dup = api.rgEventos().filter((x) => x.msg === "igual").map((x) => x.id);
    ok(new Set(ids).size === ids.length && dup[0] === dup[1] + "-2", "G5a ids repetidos, ou o mais antigo dos iguais não ficou com o id sem número: " + dup);
    api.reg("LEI", "igual", "z"); api.reg("LEI", "novo");
    const dep = api.rgEventos().map((x) => x.id);
    ok(ids.every((x) => dep.indexOf(x) >= 0), "G5b um id mudou quando outro evento entrou");
    ok(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(h) && Math.abs(new Date(api.rgQuando(1700000000000)).getTime() - 1700000000000) < 1000, "G5c a hora: " + h);

    const tudo = JSON.stringify([s, p, (await ler("registros.listar", { busca: "tentativa 1" }))]);
    ok(/tentativa 1/.test(tudo) && !/fulano@|456\.789|AIzaSyA12345/.test(tudo), "G6a saiu dado pessoal ou chave");
    ok(api.rtTudo({}).filter((x) => x.tag !== "AGENTES").length >= Number(antes) - 2 && ["registros.resumo", "registros.listar", "melhorias.listar", "melhorias.ler"].every((n) => { const c = eac.comandos().find((x) => x.nome === n); return c && !c.altera; }), "G6b um comando de leitura diz que altera");
    const er = async (a) => { try { const x = await ler("registros.listar", a); return x.ok === false ? JSON.stringify(x) : "passou"; } catch (e) { return e.message; } };
    ok(/não achei o evento/.test(await er({ perto: "zzz" })) && /não entendi a data/.test(await er({ desde: "ontem" })) && (await er({ limite: 5000 })) !== "passou" && (await er({ assunto: "nada" })) !== "passou", "G6c o pedido errado passou calado: " + [await er({ perto: "zzz" }), await er({ desde: "ontem" })]);

    /* ---- G7 ---- */
    api.relGravar([{ id: "m1", q: seg(90).toISOString(), versao: "19.317.0", tela: "dlgEsteira", nome: "Para conferir", chips: ["entendi"], comentario: "some o botão fulano@exemplo.com", rel: "RELATÓRIO UM", medidas: null, estado: "aberta" },
      { id: "m2", q: seg(80).toISOString(), versao: "19.318.0", tela: "pagina:edital", nome: "Edital", chips: [], comentario: "", rel: "RELATÓRIO DOIS", estado: "resolvida", rv: "19.319.0" }]);
    const m = (await ler("melhorias.listar")).resultado, mt = (await ler("melhorias.listar", { estado: "todas" })).resultado;
    ok(m.total === 1 && m.melhorias[0].id === "m1" && m.abertas === 1 && m.resolvidas === 1 && mt.total === 2 && mt.melhorias[0].id === "m2" && !/RELATÓRIO|fulano@/.test(JSON.stringify(mt)), "G7a a lista: " + JSON.stringify(m));
    ok(m.melhorias[0].marcas.length === 1 && !/rel_c_/.test(m.melhorias[0].marcas[0]), "G7b a marca sem texto: " + m.melhorias[0].marcas);
    const m1 = (await ler("melhorias.ler", { id: "m2" })).resultado;
    ok(m1.relatorio === "RELATÓRIO DOIS" && m1.resolvidaNa === "19.319.0" && (await ler("melhorias.listar", { estado: "todas", tela: "dlgEsteira" })).resultado.total === 1, "G7c ler: " + JSON.stringify(m1));

    /* ---- G10 ---- */
    const cop = []; janela.navigator.clipboard = { writeText: async (x) => { cop.push(x); } };
    api.rgIniciar(); await api.$("btnRgPedir").onclick();
    ok(cop.length === 1 && /registros\.resumo/.test(cop[0]) && /melhorias\.listar/.test(cop[0]) && /Não mude nada/.test(cop[0]), "G10a o pedido copiado: " + cop);
    ok(/cole na conversa do Claude/.test(api.$("toast").textContent), "G10b o aviso fala de outra coisa: " + api.$("toast").textContent);
  }

  /* ---- G8 ---- */
  const dia = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const TXT = ["# Zeta | prova: " + dia(60) + " | horas: 20", "# ficha | banca: FGV | zerar: elimina", "& Basicos | minimo: 60%", "@ Portuga :: 10p", "+ Crasex :: 3", "+ Regenciax :: 2",
    "& Especiais | minimo: 50%", "@ Contabilix :: 30p", "+ Pcaspx :: 5", "+ Balancox :: 4"].join("\n");
  const TX2 = ["# Gama | prova: " + dia(90) + " | horas: 10", "@ Direitox :: 5", "+ Atosx :: 5"].join("\n");
  const prog = { "portuga›crasex": { e: "feito", d: dia(-1) } };
  /* estudo nos sete dias: com os cinco de sempre, no fim de semana é folga, nada entra em "Hoje" e o teste reprovava */
  const loja = () => ({ eac_estudo_dias: "7", eac_editais: JSON.stringify([{ id: "e1", nome: "Zeta", texto: TXT, progresso: prog }, { id: "e2", nome: "Gama", texto: TX2, progresso: {} }]), eac_edital_atual: "e1", eac_edital_texto_de: "e1", eac_edital_texto: TXT, eac_edital_progresso: JSON.stringify(prog) });
  {
    const { api, janela } = rodar({ lojaInicial: loja() });
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.edRender(); api.hubPintarAgenda();
    const a = api.relFichaAgenda(), tx = a.n.join("\n"), ag = (await janela.eac.executar("plano.agenda", {})).resultado;
    const nHoje = (/entram os (\d+) primeiros/.exec(tx) || [])[1], n = (/dos (\d+) tópicos? da semana/.exec(tx) || [])[1];
    ok(Number(n) === 4 && /o edital aberto: 3/.test(tx) && /outro edital \(1\): 1/.test(tx), "G8a a soma por edital: " + tx.split("\n")[0]);
    ok(Number(nHoje) >= 1 && JSON.stringify(ag).length > 100 && /÷ \d+ dias? de estudo que rest/.test(tx), "G8b Hoje e os dias: " + tx);
    ok(!a.ck.some((x) => /não bate/.test(x)), "G8c acusou diferença onde não há: " + a.ck);
    const e = janela.eac && api.edAberto(), P = api.relFichaPlano(e), D = api.relFichaDiag(e);
    ok(/2 disciplinas e 4 tópicos/.test(P.n[0]) && /^1 tópico estudado; \d+% do peso/.test(P.n[1]) && P.n.some((x) => /com 20h por semana/.test(x)), "G8d o plano: " + P.n.join(" / "));
    ok(D.n.some((x) => /^bloco 1: 60% coberto, corte em 60%: apertado/.test(x)) && D.n.some((x) => /^bloco 2: 0% coberto, corte em 50%: abaixo/.test(x)), "G8e os blocos: " + D.n.join(" / "));
    ok(!/zeta|gama|portuga|crasex|contabilix|especiais|direitox/i.test([a, P, D].map((x) => JSON.stringify(x)).join()), "G8f um nome da pessoa saiu na explicação");
    const g = api.REL_FICHAS["pagina:edital"]();
    ok(g.filtro[0] === "aba: Agenda", "G8g a página não achou a ficha: " + g.filtro);
  }

  /* ---- G9 ---- */
  {
    const r = rodar({ lojaInicial: loja() }), { api, janela } = r, ls = janela.localStorage;
    const marcas = () => [Object.keys(JSON.parse(ls.getItem("eac_edital_progresso"))).length, Object.keys(JSON.parse(ls.getItem("eac_editais"))[0].progresso).length].join();
    api.edRender();
    ok(marcas() === "1,1" && ls.getItem("eac_edital_texto") === TXT, "G9a a repintura antes da hora gravou vazio: " + marcas());
    api.matIniciar(); api.edIniciar(); api.hubIniciar(); api.edRender();
    ok(marcas() === "1,1", "G9b depois de abrir, as marcações sumiram: " + marcas());
    /* a cópia de trabalho já vazia, de uma perda antiga pela metade */
    const L2 = loja(); L2.eac_edital_texto = ""; L2.eac_edital_progresso = "{}";
    const r2 = rodar({ lojaInicial: L2 }), l2 = r2.janela.localStorage;
    r2.api.matIniciar(); r2.api.edIniciar(); r2.api.hubIniciar(); r2.api.edRender();
    ok(Object.keys(JSON.parse(l2.getItem("eac_editais"))[0].progresso).length === 1 && Object.keys(JSON.parse(l2.getItem("eac_edital_progresso"))).length === 1, "G9c o texto voltou sem as marcações");
  }

  /* ---- G10b ---- */
  const h = src("index.html"), sw = src("sw.js"), pos = (x) => h.indexOf('<script src="' + x + '">');
  ok(pos("comandos.js") > 0 && pos("registros-comandos.js") > pos("comandos.js") && pos("relatar-fichas.js") > pos("relatar-tela.js") && /rgIniciar\(\)/.test(h) && /id="btnRgPedir"/.test(h) && /"registros-comandos\.js"/.test(sw) && /"relatar-fichas\.js"/.test(sw), "G10b falta ligar uma parte");
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
