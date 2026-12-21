/* =====================================================================
 * A SEGUNDA FASE NO PLANO DO EDITAL (19.303.0)
 *
 * O RELATO: "na janela de plano do edital não tem nada explícito e claro de que o concurso tem segunda fase e qual a data".
 * A objetiva tinha passado na véspera, e a tela dizia "0 semanas até a prova (-1 dias)".
 *
 * O QUE PRECISA SER VERDADE:
 *  P1. o guia mostra as duas provas, com data, e destaca a que vem agora; com uma prova só, mostra uma;
 *  P2. os campos: a data de cada fase tem o seu; na 2ª fase, o prazo e as horas são os dela;
 *  P3. mudar a data ou as horas grava no texto do plano, na linha da fase certa, e nada mais muda ali;
 *  P4. na 2ª fase, a régua de horas e a meta da semana mudam o que cabe (5h e 60h davam o mesmo).
 * ===================================================================== */
const { rodar } = require("./fumaca.js");

async function testes() {
  const falhas = [];
  let n = 0;
  const ok = (c, m) => { n++; if (!c) falhas.push(m); };
  const NL = String.fromCharCode(10);
  const dia = (d) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() + d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const br = (iso) => iso.split("-").reverse().join("/");
  const tops = Array.from({ length: 60 }, (_, i) => "+ Assunto " + (i + 1) + " :: 5 :: cai" + (i < 50 ? " !d" : ""));
  const DISC = "# discursiva | pontos: 40 | objetiva: 160 | minimo: 50% | corrigida: 500 | disciplinas: Dados";
  const FICHA = "# ficha | banca: Cebraspe | cargo: Auditor";
  const abrir = (p1, p2, extra, nome) => {
    const { api } = rodar();
    api.matIniciar(); api.edIniciar(); api.hubIniciar();
    const N = nome || "SEFAZ Teste";
    const L = ["# " + N + (p1 ? " | prova: " + p1 : "") + " | horas: 12"].concat(p2 ? ["# fase 2: Discursivas | prova: " + p2 + " | horas: 30"] : [], extra || [], ["@ Dados :: 5"], tops);
    const e = api.edCriar(N, L.join(NL));
    api.hubAbrirEdital(e.id);
    return { api, e, texto: L.join(NL) };
  };
  const guia = (api) => Array.from(api.$("edGuia").querySelectorAll(".gc-fase")).map((x) => ({ tx: x.textContent, cls: x.className }));
  const sim = (api) => api.$("edSimTxt").textContent;

  /* P1 e P2, depois da objetiva (a situação do relato) */
  {
    const p1 = dia(-1), p2 = dia(20);
    const { api } = abrir(p1, p2, [DISC, FICHA]);
    const g = guia(api);
    ok(g.length === 2, "P1 duas provas no guia: " + g.length);
    ok(g[0].tx === "1ª fase · objetiva" + br(p1) + "✓ já foi" && /gc-fase-foi/.test(g[0].cls), "P1a a que passou diz que passou: " + JSON.stringify(g[0]));
    ok(g[1].tx.indexOf("2ª fase" + br(p2) + "em 20 dia(s)") === 0 && /gc-fase-agora/.test(g[1].cls), "P1b a próxima em destaque, com a data: " + JSON.stringify(g[1]));
    ok(/Discursivas · 40 pontos · mínimo 50% · só os 500 primeiros/.test(g[1].tx), "P1c e o que se sabe dela: " + g[1].tx);
    ok(!/>?Prova\d/.test(Array.from(api.$("edGuia").querySelectorAll(".gc-ficha-item")).map((x) => x.textContent).join("|")), "P1d a data não se repete na ficha");
    ok(api.$("edRestam").textContent === "2ª fase em " + br(p2) + ": 2 semana(s) (20 dias). A objetiva foi em " + br(p1) + ".", "P2 o prazo é o da 2ª fase, sem dias negativos nem o aviso de 100%: " + api.$("edRestam").textContent);
    ok(api.$("edProvaRot").textContent === "Data da objetiva" && api.$("edProva").value === p1 && !api.$("edProva2Cx").hidden && api.$("edProva2").value === p2, "P2a um campo para cada data");
    ok(api.$("edHorasRot").textContent === "Horas por semana (2ª fase)" && String(api.$("edHoras").value) === "30", "P2b as horas são as da 2ª fase: " + api.$("edHoras").value);
    api.setLanguage("en");
    api.edRender();
    ok(/2nd stage/.test(guia(api)[1].tx) && /2nd stage on/.test(api.$("edRestam").textContent), "P1e em inglês também");
  }
  /* P1, antes da objetiva */
  {
    const p1 = dia(30), p2 = dia(51);
    const { api } = abrir(p1, p2);
    const g = guia(api);
    ok(g.length === 2 && /gc-fase-agora/.test(g[0].cls) && /em 30 dia/.test(g[0].tx) && /gc-fase-depois/.test(g[1].cls) && /em 51 dia/.test(g[1].tx), "P1f antes da objetiva, ela é a da vez e a 2ª já aparece: " + JSON.stringify(g));
    ok(api.$("edHorasRot").textContent === "Horas por semana" && String(api.$("edHoras").value) === "12" && !api.$("edProva2Cx").hidden, "P2c as horas são as da 1ª fase");
    ok(/semanas até a prova \(30 dias\)/.test(api.$("edRestam").textContent) && api.$("edRestam").textContent.indexOf(br(p2)) > 0, "P2d o prazo da 1ª, com a data da 2ª em dia/mês/ano: " + api.$("edRestam").textContent);
    ok(/Acima de 40%/.test(api.$("edRestam").textContent), "P2e o aviso dos muitos marcados continua na 1ª fase, onde serve");
  }
  /* P1, uma prova só; as duas no mesmo dia; sem data; tudo passou */
  {
    const p1 = dia(40);
    let x = abrir(p1, "");
    ok(guia(x.api).length === 1 && guia(x.api)[0].tx === "Prova" + br(p1) + "em 40 dia(s)" && x.api.$("edProva2Cx").hidden && x.api.$("edProvaRot").textContent === "Data da prova", "P1g uma prova só: " + JSON.stringify(guia(x.api)));
    x = abrir(p1, p1);
    ok(guia(x.api).length === 1 && /Prova objetiva e discursiva, no mesmo dia/.test(guia(x.api)[0].tx), "P1h no mesmo dia é um cartão: " + JSON.stringify(guia(x.api)));
    x = abrir("", "");
    ok(guia(x.api).length === 0, "P1i sem data, nada inventado");
    x = abrir(dia(-30), dia(-5));
    ok(guia(x.api).length === 2 && guia(x.api).every((y) => /gc-fase-foi/.test(y.cls)), "P1j as duas passaram: nenhuma em destaque");
    ok(x.api.$("edRestam").textContent.indexOf("Esta prova foi em " + br(dia(-5)) + ", há 5 dia(s)") === 0, "P2f a data que passou é a da 2ª fase: " + x.api.$("edRestam").textContent);
    x = abrir(dia(0), dia(21));
    ok(/é hoje/.test(guia(x.api)[0].tx) && /gc-fase-agora/.test(guia(x.api)[0].cls), "P1k no dia da prova");
  }
  /* P2, trocar de edital: o sem data não herda a data do anterior */
  {
    const p1 = dia(34);
    const { api } = abrir(p1, "");
    const pre = api.edCriar("OAB Teste", ["# OAB Teste | previsto: " + dia(200).slice(0, 7) + " | horas: 10", "@ Dados :: 5"].concat(tops).join(NL));
    api.hubAbrirEdital(pre.id);
    ok(api.$("edProva").value === "" && !/34 dias/.test(api.$("edRestam").textContent) && /janela prevista/.test(api.$("edRestam").textContent), "P2g o pré-edital conta pela janela dele: " + api.$("edRestam").textContent);
  }
  /* P3 */
  {
    const p1 = dia(30), p2 = dia(51), n1 = dia(33), n2 = dia(60);
    const { api, texto } = abrir(p1, p2, [DISC, FICHA]);
    const mudar = (id, v) => { api.$(id).value = v; api.$(id).onchange(); };
    mudar("edProva", n1);
    let quer = texto.replace("prova: " + p1, "prova: " + n1);
    ok(api.$("editalTexto").value === quer, "P3 a data da objetiva vai para o texto, e só ela: " + api.$("editalTexto").value.slice(0, 200));
    ok(/Data da prova gravada: /.test(api.$("toast").textContent), "P3a e o app diz que gravou");
    mudar("edProva2", n2);
    quer = quer.replace("prova: " + p2, "prova: " + n2);
    ok(api.$("editalTexto").value === quer && /2ª fase gravada/.test(api.$("toast").textContent), "P3b a da 2ª fase, na linha dela");
    mudar("edProva2", "0202-03-10");
    ok(api.$("editalTexto").value === quer && api.$("edProva2").value === "0202-03-10", "P3c no meio da digitação do ano, nada é gravado nem apagado");
    mudar("edProva", "");
    ok(api.$("editalTexto").value === quer && api.$("edProva").value === n1, "P3d apagar o campo volta à data do plano");
    mudar("edHoras", 18);
    ok(/^# SEFAZ Teste \| prova: \S+ \| horas: 18$/m.test(api.$("editalTexto").value) && /^# fase 2: .*horas: 30$/m.test(api.$("editalTexto").value), "P3e na 1ª fase, as horas são da linha principal");
    const y = abrir(dia(-1), p2, [DISC]);
    y.api.$("edHoras").value = 18; y.api.$("edHoras").onchange();
    ok(y.api.$("editalTexto").value === y.texto.replace("horas: 30", "horas: 18") && String(y.api.$("edHoras").value) === "18", "P3f na 2ª, só as da linha dela");
    /* sem data e sem horas escritas */
    const z = abrir("", "");
    z.api.$("edProva").value = p1; z.api.$("edProva").onchange();
    ok(z.api.$("editalTexto").value.split(NL)[0] === "# SEFAZ Teste | horas: 12 | prova: " + p1, "P3g sem data no plano, ela entra: " + z.api.$("editalTexto").value.split(NL)[0]);
    ok(z.api.edCabecalhoTrocar("# X | prova: 2026-01-01" + NL + "# fase 2 | prova: 2026-02-02" + NL + "@ A :: 1", 2, "horas", 9) === "# X | prova: 2026-01-01" + NL + "# fase 2 | prova: 2026-02-02 | horas: 9" + NL + "@ A :: 1", "P3h fase 2 sem horas próprias ganha as suas");
  }
  /* P4 */
  {
    const { api, e } = abrir(dia(-1), dia(20));
    const cabem = (h) => { api.$("edHorasSlider").value = h; api.edSimular(); return sim(api); };
    ok(cabem(5) !== cabem(60).replace("60", "5") && /tópicos|ficam/.test(cabem(5)), "P4 a régua muda o resultado: " + cabem(5) + " / " + cabem(60));
    const r = api.lerEdital(e.texto);
    ok(api.montarPlano(r, { horas: 12 }).fila.length === api.montarPlano(r, {}).fila.length, "P4a quem não diz de que fase são as horas continua com as da fase");
    const plan = () => { const m = api.$("edAgendaTopo").textContent.match(/registradas de (?:(\d+)h)?(\d*)(?:min)? planejadas/); return m ? Number(m[1] || 0) + Number(m[2] || 0) / 60 : -1; };
    api.agdAba("agenda"); api.hubRender();
    const sem = plan();
    api.loja.setItem("eac_ag_meta_min", "300"); api.hubRender();
    const com = plan();
    ok(sem > 20 && com > 0 && com <= 5, "P4b a meta da semana vale na 2ª fase: " + sem + "h → " + com + "h");
    ok(/5h/.test(api.$("btnHubHoras").parentNode.textContent), "P4c e aparece nos ajustes da agenda: " + api.$("btnHubHoras").parentNode.textContent);
  }
  falhas.quantas = n;
  return falhas;
}
module.exports = { testes };
if (require.main === module) testes().then((f) => { console.log(f.length ? f.join("\n") : "ok"); process.exit(f.length ? 1 : 0); });
