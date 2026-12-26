/* =====================================================================
 * QUAL BACKUP ESTÁ MAIS AVANÇADO (19.333.0)
 *
 * O CASO. Em 25/12/2026 o computador passou o dia sem gravar porque o arquivo do celular era "mais novo", e ele era igual ao
 * daqui. A conferência dos dois dizia só "troca · 1 ajuste", e a pessoa não soube dizer qual estava mais avançado.
 *
 * O QUE PRECISA SER VERDADE:
 *  B1. O que muda sozinho (retrato do dia, hora de abrir, edital aberto, jeito da tela) não é diferença.
 *  B2. Item por item: o que um tem e o outro não; a data desempata a versão; com a base comum, sabe-se quem mudou o quê.
 *  B3. Novidade é o que nunca passou por aqui: o cartão que saiu do app não volta como novidade de uma cópia antiga.
 *  B4. Sem novidade, o automático grava como sempre, e quem estava parado na versão antiga volta sozinho.
 *  B5. Com novidade lá e trabalho aqui, o daqui vai para um arquivo à parte; sem trabalho aqui, não há o que gravar.
 *  B6. A janela compara vários: o que mais acrescenta primeiro, depois os iguais, depois os que têm menos; os iguais entre si
 *      numa linha; um botão azul só; o arquivo estragado não derruba os outros.
 *  B7. Arquivos escolhidos à mão: um vai direto para a conferência; vários entram na comparação.
 *  B8. A conferência diz "igual" quando o conteúdo é igual, e o que entra e o que sai quando não é.
 *  B9. O app que voltou no tempo (restauro de um arquivo velho): a cópia deste aparelho que tem mais é a mais avançada.
 *  B10. Sair logo depois de abrir espera pela pasta. O relatório diz o que sabe dos outros aparelhos.
 *  B11. Erro de extensão do navegador não é erro do app.
 *  B12. Os textos existem nas duas línguas.
 * ===================================================================== */
const zlib = require("zlib");
const { rodar } = require("./fumaca.js");

const QS = (n) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: "q" + i, enunciado: "Questão " + i, criado: "2026-12-01T10:00:00.000Z" })));
const RES = (o) => JSON.stringify(o);
const copia = (x) => JSON.parse(JSON.stringify(x));
const CEL = "easyankicards-auto-celular-1d3-20261224.json.gz", PC24 = "easyankicards-auto-pc-gc2-20261224.json.gz", PC25 = "easyankicards-auto-pc-gc2-20261225.json.gz", SEP = "easyankicards-auto-pc-gc2-20261225-separado.json.gz";
/* a pasta de mentira, o app com ela ligada, e quem responde às janelas do caminho ("hora" diz que horas são). backup-juntar.js também usa */
function ajudantes(hora) {
  const pasta = () => {
    const arqs = new Map(), P = { kind: "directory", name: "Backups", arqs, escritas: 0 };
    const fh = (nm) => ({ kind: "file", name: nm,
      createWritable: async () => { let buf = null; return { write: async (d) => { buf = d; }, close: async () => { arqs.set(nm, { dados: buf, mod: hora() }); P.escritas++; }, abort: async () => {} }; },
      getFile: async () => { if (!arqs.has(nm)) throw Object.assign(new Error("a cópia saiu da pasta"), { name: "NotFoundError" });
        const a = arqs.get(nm), b = typeof a.dados === "string" ? new TextEncoder().encode(a.dados) : a.dados;
        return { name: nm, lastModified: a.mod, size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), text: async () => new TextDecoder().decode(b) }; } });
    P.queryPermission = async () => "granted"; P.requestPermission = async () => "granted";
    P.getFileHandle = async (nm) => fh(nm);
    P.removeEntry = async (nm) => { arqs.delete(nm); };
    P.entries = async function* () { for (const nm of [...arqs.keys()]) yield [nm, fh(nm)]; };
    P.por = (nm, bk, mod) => arqs.set(nm, { dados: new Uint8Array(zlib.gzipSync(typeof bk === "string" ? bk : JSON.stringify(bk))), mod: mod || hora() });
    P.ler = (nm) => JSON.parse(zlib.gunzipSync(Buffer.from(arqs.get(nm).dados)).toString("utf8"));
    P.nomes = () => [...arqs.keys()].sort();
    return P;
  };
  const preparar = (P, est) => {
    const r = rodar(), L = r.api.loja, guarda = { h: null };
    L.setItem("eac_questoes", QS(30));
    L.setItem("eac_texto", "A bancada :: um cartão");
    L.setItem("eac_aparelho", "pc-gc2");
    if (est) L.setItem("eac_bk_auto", JSON.stringify(est));
    r.api.bkaRelogioDefinir(hora);
    r.api.bkAntesLojaDefinir({ ler: async () => [], gravar: async () => {} });
    r.api.bkaPastaLojaDefinir({ ler: async () => guarda.h, gravar: async (h) => { guarda.h = h; } });
    r.janela.showDirectoryPicker = async () => P;
    r.api.bkIniciar();
    return Object.assign(r, { L, guarda, log: () => r.api.registroAtual().filter((x) => x.tipo === "BACKUP").map((x) => x.msg + " | " + (x.extra || "")) });
  };
  const conduzir = async (api, promessa) => {
    let pronto = false; const msgs = [];
    Promise.resolve(promessa).then(() => { pronto = true; }, () => { pronto = true; });
    const ate = Date.now() + 20000;
    while (!pronto && Date.now() < ate) { await new Promise((r) => setImmediate(r)); const m = api.$("uiModalMsg") ? api.$("uiModalMsg").textContent : ""; if (m && msgs[msgs.length - 1] !== m) msgs.push(m); try { api._uiFechar(true); } catch (e) {} }
    return { r: await promessa, msgs };
  };
  return { pasta, preparar, conduzir };
}

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  let agora = new Date(2026, 11, 25, 10, 0).getTime();
  const HORA = 3600000;
  const { pasta, preparar, conduzir } = ajudantes(() => agora);

  /* ---- B1, B2, B3: a conta, pura ---- */
  {
    const { api } = rodar();
    const ed = (toc, prog, texto) => JSON.stringify([{ id: "e1", nome: "ISS", texto: texto || "# ISS\n@ D :: 5\n+ T :: 5", progresso: prog || {}, tocado: toc }]);
    const D = (mais) => ({ cartoes: { eac_texto: "" }, edital: Object.assign({ eac_editais: ed("2026-12-24T01:00:00Z"), eac_plano_snaps: "[1]", eac_edital_atual: "e1" }, (mais || {}).edital), material: Object.assign({ eac_questoes: QS(3),
      eac_resumos: RES({ "d|a": { texto: "resumo a", cartoes: "P1 :: R1\nP2 :: R2", tocado: "2026-12-10T10:00:00Z" } }) }, (mais || {}).material), preferencias: Object.assign({ eac_theme: "dark" }, (mais || {}).pref) });
    const cmp = (x, y, b) => { const r = api.bkcComparar(api.bkcItens(x), api.bkcItens(y), b && api.bkcItens(b)); return { traz: api.bkcContar(r.traz), falta: api.bkcContar(r.falta) }; };
    const igual = cmp(D(), D({ edital: { eac_editais: ed("2026-12-25T09:00:00Z"), eac_plano_snaps: "[1,2]", eac_edital_atual: "e9" }, pref: { eac_theme: "light" } }));
    ok(!api.bkcSoma(igual.traz) && !api.bkcSoma(igual.falta), "B1a o que muda sozinho contou como diferença: " + JSON.stringify(igual));
    ok(api.bkcTrabalho(D()) === api.bkcTrabalho(D({ edital: { eac_editais: ed("2026-12-25T09:00:00Z"), eac_plano_snaps: "[9]" }, pref: { eac_theme: "light" } })) && api.bkcTrabalho(D()) !== api.bkcTrabalho(D({ material: { eac_questoes: QS(4) } })), "B1b a impressão do trabalho");
    const a = cmp(D({ material: { eac_questoes: QS(5), eac_fatos: JSON.stringify([{ id: "f1", t: "2026-12-24T10:00:00Z" }, { id: "f2", t: "2026-12-24T10:01:00Z" }]) }, edital: { eac_editais: ed("x", { "D|T": { e: "feito", d: "2026-12-24" } }) } }), D());
    ok(a.traz.questoes === 2 && a.traz.respostas === 2 && a.traz.marcados === 1 && !a.traz.editais && !api.bkcSoma(a.falta), "B2a o que um tem a mais, por tipo: " + JSON.stringify(a));
    const novo = { "d|a": { texto: "resumo a melhor", cartoes: "P1 :: R1\nP2 :: R2 corrigida", tocado: "2026-12-24T10:00:00Z" } };
    const v = cmp(D({ material: { eac_resumos: RES(novo) } }), D());
    ok(v.traz.resumos === 1 && !v.falta.resumos && v.traz.cartoes === 1 && v.falta.cartoes === 1, "B2b a data não desempatou a versão do resumo: " + JSON.stringify(v));
    const semData = cmp(D({ edital: { eac_editais: ed("x", {}, "# ISS\n@ D :: 5\n+ Outro :: 5") } }), D());
    ok(semData.traz.editais === 1 && semData.falta.editais === 1, "B2c sem data e sem base, a mudança conta para os dois lados: " + JSON.stringify(semData));
    const comBase = cmp(D({ edital: { eac_editais: ed("x", {}, "# ISS\n@ D :: 5\n+ Outro :: 5") }, material: { eac_resumos: RES(novo) } }), D(), D());
    ok(comBase.traz.editais === 1 && !api.bkcSoma(comBase.falta), "B2d com a base comum, só o outro mudou: " + JSON.stringify(comBase));
    const ord = cmp(D({ material: { eac_questoes: JSON.stringify(JSON.parse(QS(3)).map((q) => ({ criado: q.criado, enunciado: q.enunciado, id: q.id })).reverse()) } }), D());
    ok(!api.bkcSoma(ord.traz) && !api.bkcSoma(ord.falta), "B2e a ordem das chaves e da lista contou como diferença: " + JSON.stringify(ord));
    const antigo = api.bkcItens({ edital: { eac_edital_texto: "# X", eac_edital_progresso: "{}" } });
    ok(antigo.size === 1, "B2f no arquivo antigo, sem lista, o edital aberto é o único e conta: " + antigo.size);
    /* o registro de estudo editado é o mesmo registro; dois iguais no mesmo dia são dois; e os cartões repetidos contam todos */
    const dia = (l) => D({ edital: { eac_editais: ed("x"), eac_edital_diario: JSON.stringify(l) } }), r1 = { d: "2026-12-12", c: "D|T", a: "feito" };
    const edt = cmp(dia([r1, r1]), dia([Object.assign({ fase: "pre" }, r1), r1, { d: "2026-12-13", c: "D|T", a: "feito" }]));
    ok(!edt.traz.diario && edt.falta.diario === 1, "B2i o registro editado virou novidade: " + JSON.stringify(edt));
    const rep = D({ material: { eac_resumos: RES({ "d|a": { texto: "t", cartoes: "P :: R\nP :: R\n# título :: não é cartão", tocado: "" }, "d|b": { texto: "", cartoes: "Q :: S" } }) } });
    const tt = api.bkcTotais(rep, api.bkcItens(rep));
    ok(tt.cartoes === 3 && tt.resumos === 2 && tt.cartoes === api.resumirBackup(rep).cartoesTopicos && tt.resumos === api.resumirBackup(rep).resumos, "B2j os totais não batem com os das outras telas: " + JSON.stringify(tt));
    ok(api.bkcFrase({ cartoes: 1, respostas: 34 }) === "34 respostas e revisões e 1 cartão" && api.bkcFrase({}) === "" && /mais 9 itens$/.test(api.bkcFrase({ respostas: 1, diario: 1, resumos: 1, leis: 2, outros: 7 })), "B2g a frase: " + api.bkcFrase({ respostas: 1, diario: 1, resumos: 1, leis: 2, outros: 7 }));
    /* de onde o outro partiu: a linhagem; antes dela, o último restauro que está no registro (um de antes dele não vale mais) */
    const ev = (d, de, nome) => ({ d, h: "10:00:00", tipo: "BACKUP", msg: "restaurado", extra: "70 chaves, de " + de + (nome ? " · " + nome : "") });
    const eventos = [ev("2026-12-20", "2026-12-19T01:02:03.456Z"), ev("2026-12-24", "2026-12-24T04:23:20.944Z", PC24), ev("2026-12-22", "2026-12-21T01:00:00.000Z")];
    const sem = api.bkcPartiuDe({ registro: { eventos } }), com = api.bkcPartiuDe({ registro: { eventos }, linhagem: [{ de: "2026-12-25T01:00:00.000Z", nome: CEL, desde: "" }, { de: "2026-12-23T01:00:00.000Z", nome: PC24 }] });
    ok(sem.length === 1 && sem[0].de === "2026-12-24T04:23:20.944Z" && sem[0].nome === PC24 && sem[0].aparelho === "pc-gc2" && sem[0].desde === undefined && !api.bkcPartiuDe({}).length, "B2h o último restauro do registro: " + JSON.stringify(sem));
    ok(com.map((x) => x.de.slice(0, 10)).join() === "2026-12-25,2026-12-23" && com[0].aparelho === "celular-1d3" && com[0].desde === "", "B2h2 a linhagem, do último para trás: " + JSON.stringify(com));
    ok(api.bkcDesde({ registro: { eventos } }) === "2026-12-24T10:00:00Z" && api.bkcDesde({ registro: { eventos }, desfeitos: [{ de: "a", ate: "2026-12-25T03:00:00.000Z" }] }) === "2026-12-25T03:00:00.000Z" && api.bkcDesde({}) === "", "B2h3 desde quando a história de um aparelho corre sem restauro");
  }

  /* ---- B4: o caso real — o do celular é igual, e o computador estava parado pela versão antiga ---- */
  {
    const P = pasta();
    const { api, L, guarda, log } = preparar(P);
    await conduzir(api, api.bkaConectar());
    agora = new Date(2026, 11, 24, 1, 23).getTime();
    const bk = api.montarBackup();
    P.arqs.clear();
    P.por(PC24, bk, agora);
    const doCel = copia(bk); doCel.dados.edital.eac_plano_snaps = JSON.stringify([{ d: "2026-12-24" }]);
    P.por(CEL, doCel, agora + 20 * HORA);
    /* o estado como a 19.332.0 deixou: sem a impressão do trabalho, e travado */
    L.setItem("eac_bk_auto", JSON.stringify({ ligado: true, pasta: "Backups", base: new Date(agora).toISOString(), ultimo: { quando: new Date(agora).toISOString(), nome: PC24, hash: "x", resumo: bk.resumo }, travado: { nome: CEL, aparelho: "celular-1d3" } }));
    agora = new Date(2026, 11, 25, 11, 12).getTime();
    L.setItem("eac_questoes", QS(31));
    const m = await api.bkaProcurarMaisNovo();
    ok(m === null && !api.bkaEstado().travado && log().some((x) => /não tem nada que falte aqui \| celular-1d3/.test(x)), "B4a o backup igual do celular ainda trava: " + JSON.stringify(m && m.novos) + " " + log().slice(-3).join(" // "));
    ok(/de volta ao normal: o de celular-1d3/.test(api.$("toast").textContent), "B4b voltou ao normal sem avisar: " + api.$("toast").textContent);
    await new Promise((r) => setTimeout(r, 30)); await api.bkaGravarAgora("ao sair");
    ok(P.nomes().includes(PC25) && !P.nomes().includes(SEP) && P.ler(PC25).dados.material.eac_questoes === QS(31), "B4c não gravou como sempre: " + P.nomes().join());
    /* visto uma vez, não abre o arquivo de novo; e o relatório diz o que sabe */
    const vz = Object.keys(api.bkaEstado().vistos || {});
    ok(vz.length === 1 && vz[0] === CEL && api.bkaEstado().vistos[CEL].n === 0 && /outro aparelho: celular-1d3 · .* · nada que falte aqui/.test(api.bkaRelatorio()) && !/travado|parado:/.test(api.bkaRelatorio()), "B4d o relatório: " + api.bkaRelatorio().split("\n").filter((x) => /outro aparelho|parado|travado/.test(x)).join(" // "));
    void guarda;
  }

  /* ---- B3: o cartão que saiu daqui não é novidade só porque uma cópia antiga do celular ainda o tem ---- */
  {
    const P = pasta();
    const { api, L } = preparar(P);
    L.setItem("eac_questoes", QS(33));
    await conduzir(api, api.bkaConectar());
    const velho = api.montarBackup();
    agora += 24 * HORA;
    L.setItem("eac_questoes", QS(30));      /* três questões apagadas aqui, depois */
    await conduzir(api, api.bkaGravarAgora("periódico", { forcar: true }));
    P.por(CEL, velho, agora + HORA);
    agora += 2 * HORA;
    ok(await api.bkaProcurarMaisNovo() === null, "B3a o que saiu daqui voltou como novidade do celular: " + JSON.stringify((api.bkaMaisNovoAtual() || {}).novos));
    velho.dados.material.eac_questoes = JSON.stringify(JSON.parse(QS(33)).concat([{ id: "nova", enunciado: "Do celular" }]));
    P.por(CEL, velho, agora);
    const m = await api.bkaProcurarMaisNovo();
    ok(m && m.n === 1 && m.novos.questoes === 1, "B3b a questão que nunca passou por aqui é a única novidade: " + JSON.stringify(m && m.novos));
  }

  /* ---- B5: novidade lá e trabalho aqui ---- */
  {
    agora = new Date(2026, 11, 25, 10, 0).getTime();
    const P = pasta();
    const { api, L, log } = preparar(P);
    await conduzir(api, api.bkaConectar());
    const outro = api.montarBackup(), normal = P.arqs.get(PC25).dados;
    outro.dados.material.eac_fatos = JSON.stringify([{ id: "f1", t: "2026-12-25T13:30:00Z" }, { id: "f2", t: "2026-12-25T13:31:00Z" }]);
    agora += HORA; P.por(CEL, outro, agora); agora += HORA;
    /* aqui só mudou o retrato do dia: nada a guardar, e o arquivo daqui não passa a parecer o mais novo */
    L.setItem("eac_plano_snaps", JSON.stringify([{ d: "2026-12-25" }]));
    const n0 = P.escritas, r0 = await api.bkaGravarAgora("periódico");
    ok(r0.ok && r0.igual && P.escritas === n0 && !api.bkaEstado().travado && api.bkaMaisNovoAtual().n === 2, "B5a sem trabalho aqui, gravou: " + JSON.stringify(r0));
    /* agora há trabalho dos dois lados */
    L.setItem("eac_questoes", QS(32));
    const r = await api.bkaGravarAgora("ao sair");
    ok(r.ok && r.separado && r.nome === SEP && P.nomes().includes(SEP) && P.arqs.get(PC25).dados === normal, "B5b o daqui não foi guardado à parte: " + JSON.stringify(r) + " " + P.nomes().join());
    ok(P.ler(SEP).dados.material.eac_questoes === QS(32) && api.bkaTentativas()[0].r === "separado" && /à parte/.test(api.bkaTentLinha(api.bkaTentativas()[0])) && log().some((x) => /^guardado à parte/.test(x)), "B5c o arquivo à parte, a tentativa e o registro");
    const n1 = P.escritas, r2 = await api.bkaGravarAgora("ao sair");
    ok(r2.igual && P.escritas === n1, "B5d nada mudou, e gravou à parte de novo: " + JSON.stringify(r2));
    ok(api.bkaLerNome(SEP).separado && !api.bkaLerNome(PC25).separado && !/^easyankicards-auto-([a-z0-9-]+?)-(\d{8})(?:-(\d{4})-encolheu)?\.json(?:\.gz)?$/.test(SEP), "B5e a versão antiga do app tomaria o arquivo à parte por cópia nova");
    ok(/bb-aviso/.test(api.$("bkaBolha").className) && /novidades/.test(api.$("bkaBolha").title), "B5f o balão: " + api.$("bkaBolha").className + " " + api.$("bkaBolha").title);
    await api.bkAbrirPainel();
    const cx = api.$("bkaAvancado").textContent;
    ok(/Cada um tem algo que o outro não tem\. Só no backup de celular-1d3 \(.*\): 2 respostas e revisões\. Só aqui: 2 questões\./.test(cx) && cx.includes(SEP), "B5g a frase do painel: " + cx);
    ok(/Nada está em risco/.test(api.$("bkSitTxt").textContent) && api.$("btnBkSitAcao").hidden === true, "B5h a situação: " + api.$("bkSitTxt").textContent);
    /* salvar agora: diz que foi à parte */
    L.setItem("eac_questoes", QS(33));
    const s = await conduzir(api, api.bkaGravarPedido());
    ok(s.r.separado && s.msgs.some((x) => /salvo à parte/.test(x)), "B5i salvar agora não explica: " + s.msgs.join(" / "));
    /* a rotação guarda a última à parte enquanto a pessoa não escolhe, mesmo velha */
    P.por("easyankicards-auto-pc-gc2-20261201-separado.json.gz", outro, agora); P.por("easyankicards-auto-pc-gc2-20261202-separado.json.gz", outro, agora);
    await api.bkaRodar(new Date(agora));
    ok(P.nomes().includes(SEP) && !P.nomes().some((x) => /2026120[12]-separado/.test(x)), "B5j a limpeza das guardadas à parte: " + P.nomes().join());
    await api.bkaRodar(new Date(agora + 240 * HORA));
    ok(P.nomes().includes(SEP), "B5j2 dez dias sem escolher, e a única cópia do trabalho daqui foi apagada: " + P.nomes().join());
    /* ficar com o daqui: volta a gravar no arquivo de sempre, sem apagar nada */
    const k = await conduzir(api, api.bkaManterDesteAparelho());
    ok(k.r.ok && !k.r.separado && k.r.nome === PC25 && P.nomes().includes(CEL) && !api.bkaEstado().travado && !api.bkaEstado().separado, "B5k ficar com o daqui: " + JSON.stringify(k.r));
    ok(await api.bkaProcurarMaisNovo() === null, "B5l o que a pessoa recusou voltou a avisar");
  }

  /* ---- B6: a janela com vários, na ordem do que mais acrescenta ---- */
  {
    agora = new Date(2026, 11, 25, 10, 0).getTime();
    const P = pasta();
    const { api, L, log } = preparar(P);
    L.setItem("eac_resumos", RES({ "d|a": { texto: "resumo a", cartoes: "P1 :: R1", tocado: "2026-12-10T10:00:00Z" } }));
    api.matCarregar();
    await conduzir(api, api.bkaConectar());
    const app = api.montarBackup(), com = (f) => { const b = copia(app); f(b.dados.material); return b; };
    P.por("easyankicards-auto-tablet-20261225.json.gz", com((m) => { m.eac_questoes = QS(32); }), agora + 5 * HORA);
    P.por("easyankicards-auto-celular-1d3-20261225.json.gz", com((m) => { m.eac_fatos = JSON.stringify(Array.from({ length: 5 }, (_, i) => ({ id: "f" + i, t: "2026-12-25T1" + i + ":00:00Z" }))); }), agora + HORA);
    P.por("easyankicards-auto-pc-gc2-20261223.json.gz", com((m) => { m.eac_questoes = JSON.stringify(JSON.parse(QS(28)).concat([{ id: "tirada", enunciado: "x" }])); }), agora - 48 * HORA);
    P.por("easyankicards-auto-pc-gc2-20261220.json.gz", com((m) => { m.eac_questoes = QS(10); }), agora - 120 * HORA);
    P.por("easyankicards-auto-notebook-20261225.json.gz", app, agora + 2 * HORA);
    P.por("easyankicards-20261026-2155.json.gz", "isto não é um backup", agora - 1400 * HORA);
    P.por("fotos.zip", "x", agora);
    const ls = await api.bkRestaurarPedido();
    ok(api.$("dlgBkComparar").open && ls && ls.map((l) => l.arqs.map((a) => a.aparelho || "?").join("+")).join(" > ") === "celular-1d3 > tablet > notebook+pc-gc2 > pc-gc2 > pc-gc2 > ?", "B6a a ordem: " + (ls || []).map((l) => l.arqs.map((a) => a.aparelho || "?").join("+")).join(" > "));
    ok(ls[0].n === 5 && ls[1].n === 2 && ls[2].igual && ls[3].n === 0 && ls[3].nFalta === 2 && ls[3].nSaiu === 1 && ls[4].nFalta === 20 && ls[5].erro, "B6b os vereditos: " + JSON.stringify(ls.map((l) => [l.n, l.nFalta, l.nSaiu, !!l.igual, !!l.erro])));
    ok(/^O backup de celular-1d3, de .*: acrescenta 5 respostas e revisões\. E nada do que está aqui falta nele\.$/.test(api.$("bkwResp").textContent), "B6c a resposta: " + api.$("bkwResp").textContent);
    const li = Array.from(api.$("bkwLista").children), tx = (i) => li[i].textContent;
    const botoes = li.map((x) => [].concat(...Array.from(x.children).filter((y) => /bkw-bts/.test(y.className)).map((y) => Array.from(y.children))));
    ok(li.length === 7 && /O app aberto agora/.test(tx(0)) && /30 questões/.test(tx(0)) && /Acrescenta: 5 respostas/.test(tx(1)) && /igual ao app/.test(tx(3)) && /versão antiga do que você mudou ou tirou depois: 1 questão/.test(tx(4)) && /Não tem o que entrou ou mudou aqui: 2 questões/.test(tx(4)) && /2 cópias iguais entre si/.test(tx(3)) && /não pôde ser lido/.test(tx(6)), "B6d as linhas: " + li.map((x) => x.textContent).join(" ## "));
    ok(botoes.map((b) => b.map((y) => (/btn-azul/.test(y.className) ? "A" : "c")).join("")).join("|") === "|Ac|cc||c|c|" && botoes[1].map((y) => y.textContent).join("|") === "Juntar com o app|Trocar tudo por este" && /^Juntar com o app: 📱 celular-1d3/.test(botoes[1][0].getAttribute("aria-label")), "B6e um azul só (juntar, no que mais acrescenta), trocar ao lado, e nada a restaurar no igual: " + botoes.map((b) => b.map((y) => y.className).join()).join("|"));
    ok(log().some((x) => /^backups comparados \| 7 de 7 · easyankicards-auto-celular-1d3-20261225/.test(x)), "B6f o registro: " + log().slice(-2).join(" // "));
    await botoes[1][1].onclick();
    ok(api.$("dlgBkConf").open && api.$("btnBkConfJuntar").hidden && /celular-1d3/.test(api.$("bkConfOrigem").textContent) && /▲ Entra no app: 5 respostas e revisões/.test(api.$("bkConfMuda").textContent) && !/▼/.test(api.$("bkConfMuda").textContent), "B6g trocar tudo abre a conferência daquele arquivo: " + api.$("bkConfMuda").textContent);
    api.$("dlgBkConf").close(); api.bkwFechar();
    /* fechada no meio, a comparação para */
    const p = api.bkwAbrir(); api.bkwFechar();
    ok(await p === null && !api.$("dlgBkComparar").open, "B6h fechada, seguiu comparando");
  }

  /* ---- B6i: nenhum acrescenta: não precisa restaurar ---- */
  {
    const P = pasta();
    const { api } = preparar(P);
    await conduzir(api, api.bkaConectar());
    P.por(CEL, api.montarBackup(), agora - HORA);
    await api.bkRestaurarPedido();
    ok(/^Não precisa restaurar/.test(api.$("bkwResp").textContent) && /bkc-ok/.test(api.$("bkwResp").className), "B6i: " + api.$("bkwResp").textContent);
    api.bkwFechar();
    await api.bkAbrirPainel();
    ok(/O app aberto agora\. Nenhum backup/.test(api.$("bkaAvancado").textContent) && api.$("btnBkaAvTodos") && /\(2\)/.test(api.$("btnBkaAvTodos").textContent) && /Comparar e restaurar/.test(api.$("btnBkCarregar").textContent), "B6j o painel responde: " + api.$("bkaAvancado").textContent);
  }

  /* ---- B7: arquivos escolhidos à mão, sem pasta ligada ---- */
  {
    const { api } = preparar(pasta());
    const arq = (nome, bk) => ({ name: nome, lastModified: agora, text: async () => JSON.stringify(bk), arrayBuffer: async () => { const b = Buffer.from(JSON.stringify(bk)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
    const app = api.montarBackup(), mais = copia(app); mais.dados.material.eac_questoes = QS(40);
    const menos = copia(app); menos.dados.material.eac_questoes = QS(5);
    await api.bkwEscolhidos([arq("a.json", menos)]);
    ok(api.$("dlgBkConf").open && !api.$("dlgBkComparar").open, "B7a um arquivo não foi direto para a conferência");
    api.$("dlgBkConf").close();
    const ls = await api.bkwEscolhidos([arq("menos.json", menos), arq(CEL, mais)]);
    ok(api.$("dlgBkComparar").open && !api.$("dlgBkConf").open && ls.length === 2 && ls[0].arqs[0].nome === CEL && ls[0].n === 10 && ls[1].nFalta === 25, "B7b vários não entraram na comparação: " + JSON.stringify((ls || []).map((l) => [l.arqs[0].nome, l.n, l.nFalta])));
    const l3 = await api.bkwEscolhidos([arq("igual.json", app)]);
    ok(l3.length === 3 && l3[1].igual, "B7c com a janela aberta, mais um arquivo se junta aos outros: " + l3.length);
    ok(/multiple/.test((/<input[^>]*id="bkArquivo"[^>]*>/.exec(require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "index.html"), "utf8")) || [""])[0]), "B7d a escolha de arquivos só aceita um");
  }

  /* ---- B8: a conferência ---- */
  {
    const { api, L } = preparar(pasta());
    L.setItem("eac_plano_snaps", JSON.stringify([{ d: "2026-12-24" }]));
    const bk = api.montarBackup();
    L.setItem("eac_plano_snaps", JSON.stringify([{ d: "2026-12-24" }, { d: "2026-12-25" }]));      /* o "1 ajuste" do caso real */
    await api.bkLerArquivo({ name: CEL, text: async () => JSON.stringify(bk) });
    ok(/igual/.test(api.$("bkConfAviso").className) && /é IGUAL ao do app agora.*Só mudariam ajustes/.test(api.$("bkConfAviso").textContent) && api.$("bkConfMuda").hidden === true && /cinza/.test(api.$("btnBkConfAplicar").className), "B8a o mesmo conteúdo ainda é 'troca · 1 ajuste': " + api.$("bkConfAviso").textContent);
    api.$("dlgBkConf").close();
    const b2 = copia(bk); b2.dados.material.eac_questoes = JSON.stringify(JSON.parse(QS(29)).concat([{ id: "n1", enunciado: "z" }]));
    await api.bkLerArquivo({ name: CEL, text: async () => JSON.stringify(b2) });
    ok(/▲ Entra no app: 1 questão/.test(api.$("bkConfMuda").textContent) && /▼ Sai do app: 1 questão/.test(api.$("bkConfMuda").textContent), "B8b com a mesma contagem, não diz o que entra e o que sai: " + api.$("bkConfMuda").textContent);
    api.$("dlgBkConf").close();
    b2.dados.material.eac_fatos = JSON.stringify([{ id: "f9", t: "2026-12-25T10:00:00Z" }]);
    await api.bkLerArquivo({ name: CEL, text: async () => JSON.stringify(b2) });
    ok(/cada um tem algo que o outro não tem\.$/.test(api.$("bkConfIdade").textContent) && !/mais novo que/.test(api.$("bkConfIdade").textContent), "B8c trabalho dos dois lados, e a tela só diz que o backup é mais novo: " + api.$("bkConfIdade").textContent);
    api.$("dlgBkConf").close();
  }

  /* ---- B9: o app voltou no tempo ---- */
  {
    agora = new Date(2026, 11, 25, 10, 0).getTime();
    const P = pasta();
    const { api, L } = preparar(P);
    await conduzir(api, api.bkaConectar());
    const rico = api.montarBackup(); rico.dados.material.eac_questoes = QS(50);
    P.por(PC24, rico, agora - 10 * HORA);
    let ls = await api.bkRestaurarPedido(); api.bkwFechar();
    const de = (x) => x.filter((l) => l.arqs[0].nome === PC24)[0];
    ok(de(ls).n === 0 && de(ls).nSaiu === 20, "B9a sem restauro, o que falta foi a pessoa que tirou: " + JSON.stringify([de(ls).n, de(ls).nSaiu]));
    L.setItem("eac_bk_restauro", JSON.stringify({ ok: true, quando: new Date(agora).toISOString(), gerado: new Date(agora - 100 * HORA).toISOString() }));
    ls = await api.bkRestaurarPedido(); api.bkwFechar();
    ok(ls[0].arqs[0].nome === PC24 && ls[0].n === 20, "B9b restaurou um arquivo velho, e a cópia com mais não é apontada: " + JSON.stringify(ls.map((l) => [l.arqs[0].nome, l.n])));
  }

  /* ---- B10: sair logo depois de abrir ---- */
  {
    const P = pasta();
    const r = preparar(P, { ligado: true, pasta: "Backups" });
    let solta;
    r.api.bkaPastaLojaDefinir({ ler: () => new Promise((ok2) => { solta = () => ok2(P); }), gravar: async () => {} });
    const abre = r.api.bkaIniciar(), sai = r.api.bkaGravarAgora("ao sair");
    solta();
    const s = await sai; await abre;
    ok(s.ok && P.nomes().some((x) => /pc-gc2/.test(x)) && !r.log().some((x) => /sem_pasta/.test(x)), "B10a saiu antes de a pasta ser lida, e não gravou: " + JSON.stringify(s));
  }

  /* ---- B11: a MetaMask não é o app ---- */
  {
    const { api } = rodar();
    const pilha = { message: "Failed to connect to MetaMask", stack: "Error: x\n at Object.connect (chrome-extension://nkbihf/scripts/inpage.js:9:5362)" };
    const n0 = api.registroAtual().length;
    ok(api.regDeFora("", pilha) && api.regDeFora("moz-extension://a/b.js", null) && !api.regDeFora("https://x/app.js", { stack: "at f (https://x/app.js:1:1)" }), "B11a reconhecer a extensão");
    const novos = api.registroAtual().slice(0, api.registroAtual().length - n0).concat(api.registroAtual().slice(n0)).filter((x) => x.tipo === "NAVEGADOR");
    ok(novos.length >= 1 && !api.registroAtual().some((x) => x.tipo === "ERRO" && /MetaMask/.test(x.msg)), "B11b uma linha que diz de quem é");
    const av = api.bkaAvisosRecentes(Date.parse("2026-12-25T15:00:00Z"), [{ d: "2026-12-25", h: "14:08:08", tipo: "ERRO", msg: "promessa rejeitada: Failed to connect to MetaMask", extra: "pilha: at Object.connect (chrome-extension://nk/inpage.js:9)" }]);
    ok(/nenhum$/.test(av[0]), "B11c o erro antigo da extensão ainda vai no relatório: " + av.join(" / "));
  }

  /* ---- B12: textos ---- */
  {
    const { api } = rodar(), i = require("fs").readFileSync(require("path").join(__dirname, "..", "docs", "i18n.js"), "utf8");
    const ks = new Set(Array.from(i.matchAll(/^ {2}"((?:bkc_|bkw_|bka_av_|bk_conf_|bka_mantido|bka_liberado|bka_gravado_parte|bk_comparar|bk_sit_)[a-z0-9_]*)":/gm), (x) => x[1]));
    ok(ks.size > 60, "B12a poucas chaves achadas: " + ks.size);
    ks.forEach((k) => ["pt", "en"].forEach((l) => { api.setLanguage(l); ok(api.t(k) && api.t(k) !== k, "B12 falta " + k + " em " + l); }));
    api.setLanguage("pt");
  }
  return falhas;
}
module.exports = { testes, ajudantes, QS, RES, copia, CEL, PC24, PC25, SEP };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
