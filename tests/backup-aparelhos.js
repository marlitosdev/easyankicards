/* =====================================================================
 * TROCAR DE APARELHO SEM PERDER O MAIS AVANÇADO (19.348.0)
 *
 * O CASO. 28/12/2026: "reduzir as chances de uma perda de dados de backup ao abrir aplicativo em um dispositivo diferente e salvar
 * por cima de um save mais avançado". Cada bloco refaz, com o código do app e uma pasta de mentira, um jeito de perder que a 19.347.0
 * ainda deixava.
 *
 * O QUE PRECISA SER VERDADE:
 *  N1. Dois aparelhos com o mesmo nome não gravam no mesmo arquivo: o segundo muda de nome, diz, e continua sendo avisado do outro. Vale
 *      também contra um aparelho que ainda está na versão antiga (arquivo sem código), e o meu próprio arquivo nunca me faz mudar.
 *  N2. Depois de trocar tudo por um arquivo antigo, a cópia mais completa do dia vira "-antes"; as seguintes não criam outra; sem o que
 *      guardar, não guarda; se não deu para guardar, não grava por cima.
 *  N3. A cópia "-antes" sai com 30 dias, não é tomada por novidade, e aparece na comparação com a hora dela.
 *  N4. O que o outro salvou à mão na pasta também avisa; o que é daqui, não.
 *  N5. App já aberto: voltar a ele procura (com folga de 3 minutos), e a faixa aparece.
 *  N6. Permissão vencida, pasta esquecida ou pasta muda, havendo outro aparelho: a faixa diz que não deu para conferir. Sem outro
 *      aparelho, silêncio. "Conferir agora" resolve.
 *  N7. "Agora não" fecha até haver novidade nova.
 *  N8. Trocar tudo pergunta quando algo sai do app, ainda que os números sejam os mesmos.
 *  N9. O código do aparelho vai no arquivo e não vai nos dados; os textos existem nas duas línguas.
 * ===================================================================== */
const fs = require("fs");
const path = require("path");
const { ajudantes, copia } = require("./backup-comparar.js");

const Q = (n, p) => Array.from({ length: n }, (_, i) => ({ id: (p || "q") + i, enunciado: "Questão " + (p || "q") + i, criado: "2026-12-01T10:00:00.000Z" }));
const J = JSON.stringify;
const N = (ap, fim) => "easyankicards-auto-" + ap + "-20261228" + (fim || "") + ".json.gz";

async function testes() {
  const falhas = [];
  const ok = (c, m) => { if (!c) falhas.push(m); };
  const MIN = 60000, HORA = 60 * MIN, DIA = 24 * HORA;
  let agora = 0;
  const { pasta, preparar, conduzir } = ajudantes(() => agora);
  const zerar = () => { agora = new Date(2026, 11, 28, 9, 0).getTime(); };
  const conta = (P, n) => (P.arqs.has(n) ? JSON.parse(P.ler(n).dados.material.eac_questoes).length : -1);
  const abrir = (P, ap, qs) => { const r = preparar(P); r.L.setItem("eac_aparelho", ap); r.L.setItem("eac_questoes", J(qs)); return r; };
  const ligar = async (P, ap, qs) => { const r = abrir(P, ap, qs); await conduzir(r.api, r.api.bkaConectar()); agora += HORA; return r; };
  const salvar = async (r, m) => (await conduzir(r.api, r.api.bkaGravarAgora(m || "periódico"))).r;
  const trocar = async (r, nome, bk) => { await r.api.bkLerArquivo({ name: nome, text: async () => J(bk) }); return conduzir(r.api, r.api.$("btnBkConfAplicar").onclick()); };
  const tx = (r, id) => r.api.$(id).textContent;
  const faixa = (r) => { const x = r.api.bknFaixaEstado(); return x ? x.k : ""; };

  /* ---- N1: o mesmo nome em dois aparelhos ---- */
  {
    zerar();
    const P = pasta(), b = await ligar(P, "notebook", Q(30)), a = await ligar(P, "notebook", Q(40)), novo = a.api.bkaAparelho();
    ok(/^notebook-[a-z0-9]{3}$/.test(novo) && conta(P, N("notebook")) === 30 && conta(P, N(novo)) === 40, "N1a o segundo aparelho não mudou de nome: " + P.nomes().join());
    ok(a.log().some((x) => /outro aparelho já usa este nome/.test(x)) && /notebook/.test(J(a.api.bkaEstado().trocouNome)), "N1b mudou sem deixar registro");
    b.L.setItem("eac_questoes", J(Q(31)));
    const x = await salvar(b);
    ok(x.ok && b.api.bkaAparelho() === "notebook" && conta(P, N(novo)) === 40, "N1c o avançado foi mexido, ou o primeiro também mudou de nome: " + J(x) + " " + P.nomes().join());
    ok(b.api.bkaEstado().travado && b.api.bkaEstado().travado.aparelho === novo && faixa(b) === "novo", "N1d o primeiro não soube do outro: " + J(b.api.bkaEstado().travado));
    a.L.setItem("eac_questoes", J(Q(41))); await salvar(a); a.L.setItem("eac_questoes", J(Q(42))); agora += HORA; await salvar(a);
    ok(a.api.bkaAparelho() === novo, "N1e o aparelho mudou de nome por causa do próprio arquivo: " + a.api.bkaAparelho());
  }
  {
    /* o outro ainda na 19.347.0: o arquivo dele não diz o código; a hora diz */
    zerar();
    const P = pasta(), a = await ligar(P, "notebook", Q(30));
    const velho = copia(P.ler(N("notebook"))); delete velho.aparelho_id; velho.dados.material.eac_questoes = J(Q(40)); velho.gerado = new Date(agora).toISOString();
    P.por(N("notebook"), velho, agora); agora += HORA;
    a.L.setItem("eac_questoes", J(Q(31)));
    await salvar(a);
    ok(conta(P, N("notebook")) === 40 && a.api.bkaAparelho() !== "notebook" && a.api.bkaEstado().travado, "N1f a cópia do aparelho na versão antiga foi regravada: " + P.nomes().join());
    /* e o meu arquivo da versão antiga continua sendo meu */
    zerar();
    const P2 = pasta(), c = await ligar(P2, "pc-gc2", Q(30)), meu = P2.ler(N("pc-gc2")), mod = P2.arqs.get(N("pc-gc2")).mod;
    delete meu.aparelho_id; P2.por(N("pc-gc2"), meu, mod);
    const est = c.api.bkaEstado(); delete est.nomeVisto; delete est.ultimo.gerado; c.L.setItem("eac_bk_auto", J(est));
    c.L.setItem("eac_questoes", J(Q(29)));
    await salvar(c);
    ok(c.api.bkaAparelho() === "pc-gc2" && P2.nomes().join() === N("pc-gc2") && conta(P2, N("pc-gc2")) === 29, "N1g ao atualizar o app, o arquivo daqui pareceu de outro: " + P2.nomes().join());
  }

  /* ---- N2, N3: trocar tudo por um arquivo antigo ---- */
  {
    zerar();
    const P = pasta(); await ligar(P, "celular-1d3", Q(30));
    const pc = await ligar(P, "pc-gc2", Q(40)), velho = P.ler(N("celular-1d3"));
    const c = await trocar(pc, N("celular-1d3"), velho);
    ok(c.msgs.some((m) => /10 questões/.test(m)), "N2a trocar não disse o que sai: " + J(c.msgs));
    agora += 10 * MIN;
    const x = await salvar(pc, "ao abrir"), antes = P.nomes().filter((n) => /-antes\./.test(n));
    ok(x.ok && antes.length === 1 && /^easyankicards-auto-pc-gc2-20261228-\d{4}-antes\.json\.gz$/.test(antes[0]) && conta(P, antes[0]) === 40 && conta(P, N("pc-gc2")) === 30, "N2b a cópia mais completa se perdeu: " + P.nomes().map((n) => n + "=" + conta(P, n)).join());
    pc.L.setItem("eac_questoes", J(Q(31))); agora += HORA; await salvar(pc);
    pc.L.setItem("eac_questoes", J(Q(30))); agora += HORA; await salvar(pc);
    ok(P.nomes().filter((n) => /-antes\./.test(n)).length === 1 && conta(P, N("pc-gc2")) === 30, "N2c o que a pessoa apagou aqui também virou cópia de antes: " + P.nomes().join());
    const m = pc.api.bkaLerNome(antes[0]);
    ok(m.antes && !m.encolheu && !m.separado && m.aparelho === "pc-gc2" && pc.api.bkaLerNome(N("pc-gc2", "-0910-encolheu")).encolheu === true, "N3a o nome não foi entendido: " + J(m));
    const linhas = await pc.api.bkwAbrir(), la = [].concat(...(linhas || []).map((l) => l.arqs)).filter((a) => a.nome === antes[0])[0];
    ok(la && la.antes && new Date(la.quando).getHours() === Number(m.hora.slice(0, 2)), "N3b a cópia de antes não está na comparação, ou com a hora errada: " + J(la));
    /* outro aparelho não a toma por novidade */
    const cel = await ligar(P, "outro-zz9", Q(30));
    const mn = await cel.api.bkaProcurarMaisNovo();
    ok(!mn || !/-antes\./.test(mn.nome), "N3c a cópia de antes virou novidade: " + J(mn && mn.nome));
    agora += 29 * DIA; await pc.api.bkaRodar(new Date(agora));
    ok(P.arqs.has(antes[0]), "N3d a cópia de antes saiu cedo");
    agora += 2 * DIA; await pc.api.bkaRodar(new Date(agora));
    ok(!P.arqs.has(antes[0]), "N3e a cópia de antes nunca sai");
  }
  {
    /* nada a guardar: o que entrou tem tudo o que a cópia do dia tinha */
    zerar();
    const P = pasta(), pc = await ligar(P, "pc-gc2", Q(30)), mais = copia(P.ler(N("pc-gc2")));
    mais.dados.material.eac_questoes = J(Q(35)); mais.aparelho = "celular-1d3"; mais.aparelho_id = "x";
    await trocar(pc, "easyankicards-20261227-2100.json", mais); agora += 10 * MIN; await salvar(pc);
    ok(P.nomes().join() === N("pc-gc2") && conta(P, N("pc-gc2")) === 35, "N2d guardou sem precisar: " + P.nomes().join());
    /* não deu para guardar: a de lá fica como está */
    const menos = copia(mais); menos.dados.material.eac_questoes = J(Q(20));
    await trocar(pc, "easyankicards-20261226-2100.json", menos); agora += 10 * MIN;
    const gf = P.getFileHandle; P.getFileHandle = async (nm, o) => { if (/-antes\./.test(nm)) throw new Error("sem espaço"); return gf(nm, o); };
    const x = await salvar(pc);
    ok(!x.ok && conta(P, N("pc-gc2")) === 35, "N2e sem conseguir guardar, gravou por cima: " + J(x) + " " + conta(P, N("pc-gc2")));
    P.getFileHandle = gf; agora += 10 * MIN; const y = await salvar(pc);
    ok(y.ok && conta(P, N("pc-gc2")) === 20 && P.nomes().some((n) => /-antes\./.test(n) && conta(P, n) === 35), "N2f a nova tentativa não guardou: " + P.nomes().join());
  }

  /* ---- N4: o que o outro salvou à mão ---- */
  {
    zerar();
    const P = pasta(), pc = await ligar(P, "pc-gc2", Q(30)), cel = abrir(P, "celular-1d3", Q(40)), aMao = (r) => r.api.bkComRegistro(r.api.montarBackup()), mao = "easyankicards-20261228-1000.json.gz";
    P.por("easyankicards-20261228-0930.json.gz", aMao(pc), agora);
    P.por(mao, aMao(cel), agora);
    const m = await pc.api.bkaProcurarMaisNovo();
    ok(m && m.nome === mao && m.aparelho === "celular-1d3" && faixa(pc) === "novo", "N4a o arquivo salvo à mão no outro aparelho não avisou: " + J(m && m.nome));
    pc.api.bknFaixaPintar();
    ok(/celular-1d3 está mais avançado/.test(tx(pc, "bknTit")) && /10 questões/.test(tx(pc, "bknTxt")) && tx(pc, "btnBknFazer") === "Trazer para cá" && !pc.api.$("bknFaixa").hidden, "N4b a faixa: " + tx(pc, "bknTit") + " / " + tx(pc, "bknTxt"));
    P.arqs.delete(mao);
    ok(!(await pc.api.bkaProcurarMaisNovo()) && !faixa(pc), "N4c o que eu mesmo salvei à mão virou novidade");
  }

  /* ---- N5, N7: o app já aberto ---- */
  {
    zerar();
    const P = pasta(), pc = await ligar(P, "pc-gc2", Q(30)), cel = await ligar(P, "celular-1d3", Q(40));
    ok(!faixa(pc) && (await pc.api.bknVoltou()) === true && faixa(pc) === "novo", "N5a voltar ao app não procurou");
    ok((await pc.api.bknVoltou()) === false, "N5b voltou a procurar em seguida, sem folga");
    pc.api.bknFaixaPintar(); pc.api.$("btnBknDepois").onclick();
    ok(!faixa(pc) && pc.api.$("bknFaixa").hidden, "N7a “Agora não” não fechou a faixa");
    cel.L.setItem("eac_questoes", J(Q(41))); agora += HORA; await salvar(cel); agora += 5 * MIN; await pc.api.bknVoltou();
    ok(faixa(pc) === "novo", "N7b houve novidade nova e a faixa não voltou");
    /* os dois lados com trabalho: diz o que há em cada um */
    pc.L.setItem("eac_questoes", J(Q(30).concat(Q(2, "z")))); agora += 5 * MIN; await pc.api.bknVoltou(); pc.api.bknFaixaPintar();
    ok(tx(pc, "btnBknFazer") === "Juntar os dois" && /Só lá: 11 questões\. Só aqui: 2 questões\./.test(tx(pc, "bknTxt")), "N7c os dois lados: " + tx(pc, "bknTxt") + " [" + tx(pc, "btnBknFazer") + "]");
  }

  /* ---- N6: não deu para conferir ---- */
  {
    zerar();
    const P = pasta(), so = await ligar(P, "pc-gc2", Q(30));
    P.queryPermission = async () => "prompt"; await so.api.bkaPermitido(false);
    ok(!faixa(so), "N6a sem outro aparelho, a faixa apareceu à toa");
    P.queryPermission = async () => "granted"; await so.api.bkaPermitido(false);
    await ligar(P, "celular-1d3", Q(30)); await so.api.bkaProcurarMaisNovo();
    ok(!faixa(so), "N6b os dois iguais e a faixa apareceu: " + J(so.api.bkaMaisNovo));
    P.queryPermission = async () => "prompt"; await so.api.bkaPermitido(false); so.api.bknFaixaPintar();
    ok(faixa(so) === "cego" && /Ainda não deu para ver/.test(tx(so, "bknTit")) && /permissão/.test(tx(so, "bknTxt")) && tx(so, "btnBknFazer") === "Conferir agora" && so.api.$("btnBknVer").hidden === true, "N6c com a permissão vencida: " + tx(so, "bknTit") + " / " + tx(so, "bknTxt"));
    P.requestPermission = async () => { P.queryPermission = async () => "granted"; return "granted"; };
    await conduzir(so.api, so.api.$("btnBknFazer").onclick());
    ok(!faixa(so) && /Conferido/.test(tx(so, "toast")), "N6d “Conferir agora” não resolveu: " + faixa(so) + " / " + tx(so, "toast"));
    const en = P.entries; P.entries = async function* () { throw new Error("drive fora"); };
    agora += HORA; await so.api.bknVoltou();
    ok(faixa(so) === "cego", "N6e a pasta que não lista passou por “tudo certo”");
    P.entries = en; agora += HORA; await so.api.bknVoltou();
    ok(!faixa(so), "N6f a pasta voltou e a faixa ficou");
  }

  /* ---- N8: os números iguais, o conteúdo não ---- */
  {
    zerar();
    const P = pasta(), pc = await ligar(P, "pc-gc2", Q(30)), bk = copia(P.ler(N("pc-gc2")));
    pc.L.setItem("eac_questoes", J(Q(29).concat(Q(1, "nova"))));
    ok(!pc.api.compararBackup(bk).perdeAlgo, "N8a o caso mudou: os números já acusam");
    const c = await trocar(pc, "easyankicards-20261227-2100.json", bk);
    ok(c.msgs.some((m) => /Trocar tudo mesmo assim\?[\s\S]*1 questão/.test(m)), "N8b trocou sem perguntar: " + J(c.msgs));
  }

  /* ---- N9 ---- */
  {
    const P = pasta(), r = abrir(P, "pc-gc2", Q(3)), bk = r.api.bkComRegistro(r.api.montarBackup());
    ok(bk.aparelho_id && bk.aparelho_id === r.api.bknId() && J(bk.dados).indexOf("eac_aparelho_id") < 0, "N9a o código do aparelho no arquivo: " + bk.aparelho_id);
    const js = fs.readFileSync(path.join(__dirname, "..", "docs", "i18n.js"), "utf8"), usa = new Set();
    ["backup-aparelhos.js", "backup-auto.js", "backup-comparar.js", "backup-ui.js", "index.html"].forEach((f) => (fs.readFileSync(path.join(__dirname, "..", "docs", f), "utf8").match(/"bkn_[a-z_]+"/g) || []).forEach((k) => usa.add(k)));
    const faltam = [...usa].filter((k) => js.split(k + ":").length !== 3);
    ok(usa.size >= 18 && !faltam.length, "N9b textos sem as duas línguas: " + faltam.join() + " (" + usa.size + ")");
  }
  return falhas;
}
module.exports = { testes };
