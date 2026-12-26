/* =====================================================================
 * BACKUP — um arquivo único para o aplicativo inteiro
 *
 * Regras que este arquivo existe para garantir:
 *  1. UM arquivo, todos os modos. Backup dividido é backup que se restaura
 *     pela metade e deixa o app num estado que ninguém conhecia.
 *  2. FORMATO VERSIONADO. Campo desconhecido é ignorado, campo ausente
 *     ganha padrão — é o que permite restaurar hoje um backup de dezembro.
 *  3. NUNCA restaurar sem dizer ANTES o que vai mudar, com os números dos
 *     dois lados.
 *  4. Restauração é tudo-ou-nada (de verdade desde a v19.15.0 — ver restaurarBackup) e tem volta: antes de trocar,
 *     uma cópia completa do que havia fica neste aparelho (bkGuardarAntes).
 * ===================================================================== */

const BK_FORMATO = "backup/1";

/* Tudo que o app guarda, com o papel de cada chave. A lista é explícita de
 * propósito: varrer o localStorage inteiro levaria junto lixo de outras
 * origens e qualquer coisa que um dia alguém guardar sem pensar. */
const BK_CHAVES = {
  /* (v19.16.0) "eac_hist" FICA DE FORA, de propósito.
   *
   * É o histórico de desfazer da bancada DESTE aparelho (até 12 versões do texto inteiro, teto de 1,2 milhão de
   * caracteres) — 1,1 MB num backup de 7,4 MB. Levado a outro aparelho, deixa "desfazer" para um texto que nunca existiu
   * ali. E fazia pior: o restauro gravava o histórico do ARQUIVO por cima do local, apagando a versão "antes de
   * restaurar backup" que acabara de ser guardada. A mesma lógica de "eac_backup_hist": histórico local não viaja.
   * Backup antigo que traz "eac_hist" é restaurado normalmente — a chave só não é lida. */
  /* (19.74.0) as pastas do gerenciador e o registro do "elevar ao padrão" também são trabalho seu */
  cartoes: ["eac_texto", "eac_recortes", "eac_revisados", "eac_ger_pastas", "eac_ce_revisados", "eac_cartao_avaliacao"],
  /* "eac_editais" é a lista nova; os dois "eac_edital_*" continuam no backup
   * porque um arquivo gerado antes da v8.68 os traz, e restaurá-lo tem de
   * reconstituir o edital único — que a migração então converte na lista. */
  /* "eac_dificuldade" é o seu julgamento sobre cada tópico — meses de
   * "isto eu não domino" que não se reconstituem de lugar nenhum, e que
   * mandam na ordem da agenda. Ficar de fora do backup faria a agenda
   * voltar ao peso puro do edital depois de restaurar, sem uma linha de
   * aviso: exatamente como "eac_rascunhos" ficou de fora por meses.
   * "eac_plano_snaps" é a série de instantâneos da recomendação. */
  edital: ["eac_editais", "eac_edital_atual", "eac_vinculos", "eac_vk_sug_recusados", "eac_cm_recibo", "eac_mat_log",
           "eac_edital_texto", "eac_edital_progresso", "eac_edital_diario",
           "eac_dificuldade", "eac_plano_snaps", "eac_dominio_snaps",
           /* a jurisprudência é material do mesmo nível do resumo e da
            * lei seca: meses de teses copiadas dos tribunais, que não
            * se reconstituem de lugar nenhum */
           "eac_juris",
           /* (19.74.0) decisões e registros que estavam ficando de fora: o treino e as redações da discursiva, os itens
            * marcados "o edital não informa", o modo de estudo, a meta e o ritmo, e o que você escondeu da agenda */
           "eac_disc_treino", "eac_disc_redacoes", "eac_disc_propostas", "eac_ds_etapas", "eac_ed_conferencia", "eac_ag_modo", "eac_ag_meta_min",
           "eac_ag_ritmo_real", "eac_ag_ritmo_recusa", "eac_agenda_disc_ocultas", "eac_ag_editais_ocultos",
           /* (19.172.0) os blocos da Revisão 360° (revisao-360.js): o plano da reta final não se refaz sozinho */
           "eac_rv360"],
  /* FORA DO BACKUP, DE PROPÓSITO: "eac_chave_gemini".
   *
   * Toda a lógica deste arquivo é "não esqueça de incluir" — e esta é a
   * única chave em que esquecer seria o certo, então ela precisa estar
   * escrita, ou alguém a acrescenta em seis meses achando que corrige
   * um descuido.
   *
   * Um arquivo de backup é feito para circular: vai para a nuvem, para
   * o e-mail, para o pen drive. Uma chave de API dentro dele vira
   * cobrança na fatura de quem a gerou. Perder a chave num backup custa
   * dez segundos para colar de novo; vazá-la custa dinheiro. */
  /* as questões têm arquivo próprio (não vivem na gaveta do tópico), então
   * precisam entrar no backup por conta: sem esta linha, salvar e carregar
   * a base apagava o banco inteiro em silêncio. */
  /* a rodada em andamento também é trabalho: sem ela no backup, trocar de
   * base joga fora "12 de 31 respondidas" — que é justamente o que a
   * pessoa não quer refazer. */
  /* "eac_leis" é a biblioteca: o texto da lei NÃO fica mais dentro do
   * tópico, então sem esta chave o backup levaria os resumos e deixaria
   * as leis para trás — e a perda só apareceria ao restaurar.
   *
   * "eac_rascunhos" e "eac_fora_da_agenda" estavam faltando desde que
   * foram criados. Restaurar apagava os rabiscos das questões e todos os
   * adiamentos e dispensas, sem uma linha de aviso: o pior tipo de
   * perda, porque a tela depois parece apenas "vazia", não quebrada. */
  material: ["eac_resumos", "eac_questoes", "eac_qs_sessao", "eac_mat_prova",
             /* (19.175.0) o "tentar lembrar" do mapa do resumo: o que você não lembrou fica marcado (mapa-mental.js) */
             "eac_mm_treino", "eac_mm_curadoria",
             /* (19.189.0) os artigos importantes de cada lei, por edital (IA e você): lei-importantes.js */
             "eac_lei_importantes",
             "eac_leis", "eac_cit_vinculos", "eac_rascunhos", "eac_fora_da_agenda", "eac_qs_hist", "eac_mc_parei", "eac_lixeira",
             /* (19.122.0) o livro de fatos (fatos.js): cada resposta e cada revisão de cartão; mora no IndexedDB */
             "eac_fatos",
             /* (19.132.0) as figuras das questões (figuras.js): moram no IndexedDB */
             "eac_figuras",
             "eac_decisoes", "eac_decisoes_resumo",
             /* (v19.8.0) as marcas do lápis: moram no IndexedDB e só entram com a opção ligada (tnParaBackup) */
             "eac_tinta",
             /* (v19.11.0) as seções do resumo já lidas: o trabalho de saber o que falta ler */
             "eac_mat_lidas",
             /* (v19.12.0) as pastas livres de leis e julgados (só nomes e atalhos) */
             "eac_pastas",
             /* (v19.97.0) o que foi posto à mão na pasta de um edital */
             "eac_pastas_ed",
             /* (19.139.0) as leis do edital: as lacunas dispensadas e a última conferência da IA, por edital */
             "eac_led_dispensadas", "eac_led_ia",
             /* (v19.102.0) o recibo da virada do edital: o backup leva junto o que permite desfazê-la */
             "eac_virada_recibos",
             /* (19.295.0) as propostas da IA que esperam avaliação (esteira.js); as decididas ficam no aparelho */
             "eac_esteira"],
  /* O HISTÓRICO DAS CÓPIAS FICA DE FORA, de propósito.
   *
   * Ele é sobre ESTE aparelho: quais arquivos existem na pasta de
   * downloads daqui. Levado num backup para outro computador, listaria
   * cópias que não estão lá — e a lista serve justamente para você
   * achar o arquivo certo. Uma lista que aponta para o nada é pior do
   * que nenhuma. */
  preferencias: ["eac_estudo_dias", "eac_estudo_inicio",
                 /* (19.341.0) os horários de estudo de cada dia da semana (horarios.js) */
                 "eac_estudo_grade",
                 "eac_deck", "eac_titulo", "eac_lang", "eac_theme", "eac_cor",
    "eac_style", "eac_alinha", "eac_2col", "eac_destaque", "eac_gaveta",
    "eac_maisCampos", "eac_modo", "eac_ampliar", "eac_edital_vista",
    /* o tamanho da caixa de responder: quem escolheu letra maior
     * escolheu por precisar dela, e restaurar num aparelho novo com
     * a letra pequena de volta é desfazer uma decisão de acessibilidade */
    "eac_qs_tamanho",
    /* a meta de ramos por semana, por edital */
    "eac_meta_ramos",
    /* a agenda de estudo dos cartões (quando cada um volta), o modo e o limite de novos por dia */
    "eac_cartao_estudo", "eac_cartao_estudo_dia", "eac_est_modo", "eac_est_novos_dia",
    /* (19.317.0) a lista Melhorias: os relatórios de tela guardados (relatar-tela.js) */
    "eac_melhorias",
    /* (19.318.0) os grupos que você disse que não são repetidos: sem isto, o app sugeriria todos de novo */
    "eac_cq_ignorados",
    /* (19.319.0) o que você recusou, com o motivo: sem isto, a IA mandaria tudo de novo */
    "eac_recusas",
    /* (19.313.0) o que cada agente pode propor (agentes.js): uma decisão sua, como as outras preferências */
    "eac_agentes"],
};

function bkLer(k) {
  try { return localStorage.getItem(k); } catch (e) { return null; }
}

/* "eac_leis" (17.38.0) pode já não estar no localStorage — migrou para o IndexedDB, e
 * leisLerTudo() sabe de onde ler de qualquer jeito (cache em memória ou localStorage,
 * conforme a migração já tenha terminado ou não). Ler/gravar essa chave sempre passa por
 * leisLerTudo/leisGravarTudo em vez do localStorage direto, senão um backup feito depois
 * da migração sairia sem lei nenhuma. */
function bkLerLeis() {
  try { return typeof leisLerTudo === "function" ? JSON.stringify(leisLerTudo()) : bkLer("eac_leis"); }
  catch (e) { return bkLer("eac_leis"); }
}

/* "eac_decisoes" (17.39.0, Fase B) — mesma história de "eac_leis": pode já ter migrado
 * para o IndexedDB, e decLer() sabe de onde ler de qualquer jeito. */
function bkLerDecisoes() {
  try { return typeof decLer === "function" ? JSON.stringify(decLer()) : bkLer("eac_decisoes"); }
  catch (e) { return bkLer("eac_decisoes"); }
}

/* "eac_juris" (18.44.0, JM6) — a mesma história: depois de migrar, o localStorage não tem mais a chave e o backup
 * sairia SEM os julgados; jurLerTudo() sabe ler de onde estiverem. */
function bkLerJuris() {
  try { return typeof jurLerTudo === "function" ? JSON.stringify(jurLerTudo()) : bkLer("eac_juris"); }
  catch (e) { return bkLer("eac_juris"); }
}

/* (v18.45.0) AS GRAVAÇÕES DO INDEXEDDB TERMINARAM? Leis, decisões e julgados são gravados em segundo plano; restaurar um
 * backup e recarregar a página logo depois pode cortar a gravação no meio — e o recarregamento acharia o IndexedDB vazio
 * (visto no navegador: restaurar + recarregar na hora deixou 0 leis e 0 julgados). Quem vai recarregar espera por isto. */
function bkAguardarGravacoes() {
  const p = [];
  try { if (typeof _leisGravando !== "undefined" && _leisGravando) p.push(_leisGravando); } catch (e) {}
  try { if (typeof _decGravando !== "undefined" && _decGravando) p.push(_decGravando); } catch (e) {}
  try { if (typeof _tnGravando !== "undefined" && _tnGravando) p.push(_tnGravando); } catch (e) {}
  try { if (typeof _jurGravando !== "undefined" && _jurGravando) p.push(_jurGravando); } catch (e) {}
  try { if (typeof _qsGravando !== "undefined" && _qsGravando) p.push(_qsGravando); } catch (e) {}
  try { if (typeof _matGravando !== "undefined" && _matGravando) p.push(_matGravando); } catch (e) {}
  try { if (typeof _cmReciboGravando !== "undefined" && _cmReciboGravando) p.push(_cmReciboGravando); } catch (e) {}
  try { if (typeof _rsGravando !== "undefined" && _rsGravando) p.push(_rsGravando); } catch (e) {}
  try { if (typeof _estGravando !== "undefined" && _estGravando) p.push(_estGravando); } catch (e) {}
  try { if (typeof _fatosGravando !== "undefined" && _fatosGravando) p.push(_fatosGravando); } catch (e) {}
  try { if (typeof _figsGravando !== "undefined" && _figsGravando) p.push(_figsGravando); } catch (e) {}
  return Promise.all(p).then(() => p.length, () => p.length);
}

function montarBackup() {
  const dados = {};
  Object.keys(BK_CHAVES).forEach((grupo) => {
    dados[grupo] = {};
    BK_CHAVES[grupo].forEach((k) => {
      const v = k === "eac_leis" ? bkLerLeis() : k === "eac_decisoes" ? bkLerDecisoes() : k === "eac_juris" ? bkLerJuris()
        : k === "eac_questoes" ? (typeof qsParaBackup === "function" ? qsParaBackup() : bkLer(k))
        : k === "eac_resumos" ? (typeof matParaBackup === "function" ? matParaBackup() : bkLer(k))
        : k === "eac_cm_recibo" ? (typeof cmReciboParaBackup === "function" ? cmReciboParaBackup() : bkLer(k))
        : k === "eac_tinta" ? (typeof tnParaBackup === "function" ? tnParaBackup() : null)
        : k === "eac_rascunhos" ? (typeof rsNoIdb === "function" && rsNoIdb() ? JSON.stringify(rsLerTudo()) : bkLer(k))
        : k === "eac_fatos" ? (typeof fatosParaBackup === "function" ? fatosParaBackup() : null)
        : k === "eac_esteira" ? (typeof estParaBackup === "function" ? estParaBackup() : null)
        : k === "eac_figuras" ? (typeof figsParaBackup === "function" ? figsParaBackup() : null) : bkLer(k);
      if (v !== null) dados[grupo][k] = v;
    });
  });
  return {
    app: "EasyAnkiCards",
    formato: BK_FORMATO,
    gerado: new Date(bkaRelogio()).toISOString(),
    versao_app: typeof VERSAO === "string" ? VERSAO : "?",
    resumo: resumirBackup(dados),
    dados,
  };
}

/* O resumo vai DENTRO do arquivo. Assim dá para dizer o que tem num backup
 * sem restaurá-lo — que é a pergunta de quem está com dois arquivos na mão
 * e não sabe qual é o bom. */
function resumirBackup(dados) {
  const conta = (txt, re) => (String(txt || "").match(re) || []).length;
  const jsonN = (s) => { try { const o = JSON.parse(s); return Array.isArray(o)
    ? o.length : Object.keys(o || {}).length; } catch (e) { return 0; } };
  const c = (dados.cartoes || {}), e = (dados.edital || {}), m = (dados.material || {});
  /* com vários editais, contar só o "edital único" mentiria: o resumo soma a
   * lista inteira, que é o que a pessoa reconhece ao olhar dois backups */
  let lista = [];
  try { lista = JSON.parse(e.eac_editais || "[]"); } catch (x) { lista = []; }
  if (!Array.isArray(lista)) lista = [];
  /* (19.261.0) A BANCADA É ESPELHO DO EDITAL ABERTO. Com a lista cheia, eac_edital_texto é uma cópia do edital que
   * está na tela — somá-la contava o mesmo edital duas vezes, e só TROCAR de edital mudava o total: em 06/12, abrir a
   * Receita (122 tópicos) no lugar da SEFAZ (569) "derrubou" os tópicos de 2044 para 1597 e pausou o automático sem
   * nada perdido. A bancada só conta quando é o único lugar do edital (o formato antigo, sem lista). */
  const textoTodos = lista.map((x) => x.texto || "").join("\n")
    + (lista.length ? "" : "\n" + (e.eac_edital_texto || ""));
  const progTodos = lista.reduce((a, x) => a + Object.keys(x.progresso || {}).length, 0);
  return {
    cartoes: conta(c.eac_texto, /^[^\n#].*::/gm),
    /* (19.239.1) OS CARTÕES SALVOS NOS TÓPICOS. "cartoes" conta só a BANCADA (o rascunho): o acervo de verdade — os
     * cartões gravados em cada tópico do material — não era contado, e uma perda ali não pausava o backup automático */
    cartoesTopicos: (() => {
      let o = {};
      try { o = JSON.parse(m.eac_resumos || "{}") || {}; } catch (x) { o = {}; }
      return Object.keys(o).reduce((soma, k) => {
        const v = (o[k] || {}).cartoes;
        return soma + conta(Array.isArray(v) ? v.join("\n") : String(v || ""), /^[^\n#].*::/gm);
      }, 0);
    })(),
    bandeja: jsonN(c.eac_recortes),
    editais: lista.length,
    disciplinas: conta(textoTodos, /^\s*@/gm),
    topicos: conta(textoTodos, /^\s*\+/gm),
    /* qual regra contou disciplinas/tópicos: 2 = sem a bancada (19.261.0). Um resumo sem ela foi contado com a bancada
     * e não se compara com este nessas duas linhas (ver bkaEncolheu) */
    regraTopicos: 2,
    progresso: progTodos || jsonN(e.eac_edital_progresso),
    diario: jsonN(e.eac_edital_diario),
    resumos: jsonN(m.eac_resumos),
    questoes: jsonN(m.eac_questoes),
    /* (19.132.0) as figuras anexadas às questões */
    figuras: jsonN(m.eac_figuras),
    /* =================================================================
     * OS TRÊS QUE FALTAVAM NA CONFERÊNCIA
     *
     * "questoes" já era contado aqui e não aparecia na tabela — só
     * faltava o rótulo. Lei seca e jurisprudência não eram contadas de
     * jeito nenhum, embora as duas estejam no backup desde que foram
     * criadas.
     *
     * O efeito era ruim justamente no momento mais perigoso do
     * aplicativo: escolher qual arquivo restaurar. A tabela dizia
     * "cartões, editais, tópicos, resumos" e calava sobre três acervos
     * inteiros — dava para trocar uma base com 8 julgados por outra com
     * 0 sem que uma linha da tela mencionasse julgados.
     *
     * ARTIGOS, e não só o número de leis: "3 leis" não distingue três
     * artigos colados às pressas de três códigos inteiros, e é essa
     * diferença que se quer ver comparando dois arquivos.
     * ================================================================= */
    leis: jsonN(m.eac_leis),
    artigos: (() => {
      let o = {};
      try { o = JSON.parse(m.eac_leis || "{}") || {}; } catch (x) { o = {}; }
      return Object.keys(o).reduce((soma, k) => soma
        + conta((o[k] || {}).texto, /^\s*Art\.?\s*\d/gmi), 0);
    })(),
    juris: jsonN(e.eac_juris),
    /* (19.295.0) as propostas da IA esperando avaliação */
    propostas: jsonN(m.eac_esteira),
  };
}

function resumoAtual() { return resumirBackup(montarBackup().dados); }

/* =====================================================================
 * (19.129.0) O REGISTRO VAI JUNTO NO ARQUIVO
 *
 * No incidente de 14/11/2026 a cópia "encolheu" mostrava O QUE tinha sumido, e nada sobre COMO: o registro de eventos
 * ficava só no aparelho. Agora cada arquivo de backup leva o registro daquele momento, em "registro" — FORA de
 * "dados": não entra na impressão que decide se algo mudou (senão toda tentativa viraria gravação), não aparece na
 * conferência e NUNCA é restaurado (o registro é a memória deste aparelho; restaurar não pode reescrevê-la).
 * ===================================================================== */
function bkComRegistro(bk) {
  try {
    if (bk && typeof registro !== "undefined" && Array.isArray(registro))
      bk.registro = { ate: new Date().toISOString(), n: registro.length, eventos: registro.slice() };
  } catch (e) {}
  /* (19.335.0) de qual aparelho é, e de onde veio: também fora de "dados" (backup-juntar.js) */
  return bkjMarcar(bk);
}

/* Compara o backup com o que está no app AGORA. É o que a tela mostra antes
 * de perguntar "substituir?" — sem isto o usuário decide no escuro. */
/* o nome de cada linha da conferência (também usado pelo backup automático para dizer o que encolheu) */
const BK_ROTULOS = {
  cartoes: "cartões na bancada", cartoesTopicos: "cartões salvos nos tópicos", bandeja: "cartões na bandeja",
  editais: "editais cadastrados",
  disciplinas: "disciplinas", topicos: "tópicos do edital",
  progresso: "tópicos marcados", diario: "registros de estudo",
  resumos: "resumos",
  /* os três que a tabela calava — ver resumirBackup */
  questoes: "questões", figuras: "figuras das questões", leis: "leis guardadas",
  artigos: "artigos de lei", juris: "julgados",
  propostas: "propostas da IA para conferir",
};
function compararBackup(bk) {
  const agora = resumoAtual();
  /* CONTA O QUE ESTÁ NO ARQUIVO, e não o que ele diz de si mesmo.
   *
   * "bk.resumo" é o resumo gravado por QUEM GEROU o arquivo — uma
   * versão anterior do aplicativo, que não conhecia lei seca nem
   * jurisprudência nem questões na tabela. Confiar nele faria as linhas
   * novas mostrarem ZERO num arquivo que tem os dados lá dentro; e zero
   * na coluna "backup" é lido como "vai perder tudo isso", que é o
   * oposto da verdade.
   *
   * Recontar dos dados custa um JSON.parse e responde pelo arquivo que
   * está na mão. O resumo gravado fica como último recurso, para o caso
   * de um arquivo sem "dados" — que a validação já recusa, mas que não
   * custa nada respeitar aqui. */
  const dele = (bk && bk.dados)
    ? resumirBackup(bk.dados)
    : ((bk && bk.resumo) || resumirBackup({}));
  const linhas = [];
  const rotulos = BK_ROTULOS;
  Object.keys(rotulos).forEach((k) => {
    const a = agora[k] || 0, b = dele[k] || 0;
    if (!a && !b) return;
    /* um arquivo de antes da esteira não traz as propostas, e o restauro não mexe nelas: "0" seria lido como perda */
    if (k === "propostas" && bk && bk.dados && (bk.dados.material || {}).eac_esteira === undefined) return;
    linhas.push({ chave: k, rotulo: rotulos[k], agora: a, backup: b,
      perde: b < a, ganha: b > a });
  });
  return { linhas, agora, backup: dele,
    perdeAlgo: linhas.some((l) => l.perde) };
}

/* =====================================================================
 * (19.283.0) A CONFERÊNCIA DIZ O QUE MUDA DE VERDADE, NÃO SÓ QUANTOS
 *
 * Em 14/12/2026 a tela comparava só contagens. O backup do PC de 13/12 trazia o edital da Receita ANTES de ser
 * reescrito — e a única pista era "tópicos do edital: perde 148". Um edital reescrito com o mesmo número de tópicos
 * aparecia como "sem mudança" em tudo; e um arquivo idêntico ao app dizia "contém tudo que o app tem agora, ou mais".
 * Agora, além das contagens: de onde e de quando o arquivo é (e se é mais novo ou mais antigo que o que está aqui), em
 * qual das quatro situações ele cai (igual, traz mais, troca conteúdo, apaga coisas) e, edital por edital, o que muda.
 * ===================================================================== */

/* de onde veio o arquivo, pelo nome: { tipo: "auto"|"manual"|"antes", aparelho, celular, deste } */
function bkOrigemDoArquivo(nome) {
  const n = String(nome || "");
  const m = typeof bkaLerNome === "function" ? bkaLerNome(n) : null;
  if (m) {
    let meu = "";
    try { meu = typeof bkaAparelho === "function" ? String(bkaAparelho()) : ""; } catch (e) { meu = ""; }
    const slug = (x) => (typeof bkaSlug === "function" ? bkaSlug(x) : String(x || "").toLowerCase());
    return { tipo: "auto", aparelho: m.aparelho, celular: /^(celular|tablet)/.test(m.aparelho), deste: !!meu && slug(meu) === m.aparelho };
  }
  if (/antes-de-restaurar|antes do restauro|^cópia de antes|before restor|pre-restore/i.test(n)) return { tipo: "antes", aparelho: "", celular: false, deste: true };
  return { tipo: "manual", aparelho: "", celular: false, deste: false };
}

/* a última vez que os DADOS foram mexidos: o "tocado" mais novo dos editais e dos resumos ("" se não houver) */
function bkUltimaMudanca(dados) {
  const d = dados || {};
  let max = "";
  const olha = (v) => { if (typeof v === "string" && v > max) max = v; };
  const ler = (g, k, vazio) => { try { return JSON.parse(((d[g] || {})[k]) || vazio); } catch (e) { return JSON.parse(vazio); } };
  const eds = ler("edital", "eac_editais", "[]");
  (Array.isArray(eds) ? eds : []).forEach((e) => { if (e) { olha(e.tocado); olha(e.criado); } });
  const rs = ler("material", "eac_resumos", "{}");
  Object.keys(rs || {}).forEach((k) => olha(rs[k] && rs[k].tocado));
  return max;
}

/* o mesmo conteúdo escrito em outra ordem não é diferença (versões diferentes do app gravam as chaves em outra ordem) */
function bkCanonico(v) {
  if (v == null) return "";
  const s = String(v);
  let o;
  try { o = JSON.parse(s); } catch (e) { return s; }
  const ord = (x) => {
    if (Array.isArray(x)) return x.map(ord);
    if (x && typeof x === "object") { const r = {}; Object.keys(x).sort().forEach((k) => { r[k] = ord(x[k]); }); return r; }
    return x;
  };
  return JSON.stringify(ord(o));
}

/* o nome de cada parte para a pessoa; o que não está aqui conta como "ajustes e preferências" */
const BK_PARTES = {
  eac_texto: "cartões na bancada", eac_recortes: "cartões na bandeja", eac_resumos: "resumos e cartões dos tópicos",
  eac_questoes: "questões", eac_figuras: "figuras das questões", eac_edital_diario: "diário de estudos",
  eac_leis: "leis", eac_decisoes: "decisões na lei seca", eac_juris: "julgados", eac_tinta: "marcas do lápis",
  eac_disc_redacoes: "redações da discursiva", eac_disc_propostas: "propostas da discursiva",
  eac_esteira: "propostas da IA para conferir", eac_melhorias: "melhorias anotadas das telas", eac_recusas: "itens que você recusou, com o motivo",
};
/* as chaves do edital aberto e da bancada são contadas edital por edital (bkMudancasDeConteudo.editais) */
const BK_PARTES_DO_EDITAL = ["eac_editais", "eac_edital_texto", "eac_edital_progresso", "eac_edital_atual", "eac_edital_texto_de"];

function bkLinhasDoTexto(s) { return String(s || "").split("\n").filter((l) => l.trim()).length; }
function bkTopicosDoTexto(s) { return (String(s || "").match(/^\s*\+/gm) || []).length; }

/* o que o arquivo TROCA, comparado com o app agora:
 * { igual, partes:[{chave, rotulo}], ajustes:n, editais:[{id, nome, tipo, ...}], aberto:{agora, depois, muda} } */
function bkMudancasDeConteudo(bk, atual) {
  const dele = (bk && bk.dados) || {};
  let meu = (atual && atual.dados) || (typeof montarBackup === "function" ? montarBackup().dados : {}) || {};
  /* as marcas do lápis ficam fora do backup com a opção desligada; se o arquivo as traz (a cópia de antes sempre traz), compara com as daqui */
  if (!atual && typeof bkcComLapis === "function") meu = bkcComLapis(meu, dele);
  const partes = [];
  let ajustes = 0, difEdital = false;
  Object.keys(BK_CHAVES).forEach((g) => {
    const a = dele[g] || {}, b = meu[g] || {};
    BK_CHAVES[g].forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(a, k)) return;   /* o arquivo não traz: o restauro não mexe */
      const va = a[k] == null ? "" : String(a[k]), vb = b[k] == null ? "" : String(b[k]);
      if (va === vb || bkCanonico(va) === bkCanonico(vb)) return;
      if (BK_PARTES_DO_EDITAL.indexOf(k) >= 0) { difEdital = true; return; }
      if (BK_PARTES[k]) partes.push({ chave: k, rotulo: BK_PARTES[k] });
      else ajustes++;
    });
  });
  const lista = (d) => { try { const L = JSON.parse(((d.edital || {}).eac_editais) || "[]"); return Array.isArray(L) ? L.filter(Boolean) : []; } catch (e) { return []; } };
  const A = lista(meu), B = lista(dele);
  const marc = (e) => Object.keys((e && e.progresso) || {}).length;
  const editais = [];
  if ((dele.edital || {}).eac_editais !== undefined) {
    A.forEach((a) => {
      const b = B.filter((x) => String(x.id) === String(a.id))[0];
      if (!b) { editais.push({ id: a.id, nome: a.nome || a.id, tipo: "sai", topicos: bkTopicosDoTexto(a.texto), marcados: marc(a) }); return; }
      const it = { id: a.id, nome: b.nome || a.nome || a.id, tipo: "muda", mudou: [] };
      if (String(a.texto || "") !== String(b.texto || "")) {
        it.mudou.push("plano");
        it.linhas = [bkLinhasDoTexto(a.texto), bkLinhasDoTexto(b.texto)];
        it.topicos = [bkTopicosDoTexto(a.texto), bkTopicosDoTexto(b.texto)];
      }
      if (marc(a) !== marc(b)) { it.mudou.push("marcas"); it.marcados = [marc(a), marc(b)]; }
      if (String(a.nome || "") !== String(b.nome || "")) { it.mudou.push("nome"); it.nomes = [a.nome || "", b.nome || ""]; }
      if (it.mudou.length) editais.push(it);
    });
    B.forEach((b) => {
      if (!A.some((a) => String(a.id) === String(b.id)))
        editais.push({ id: b.id, nome: b.nome || b.id, tipo: "entra", topicos: bkTopicosDoTexto(b.texto), marcados: marc(b) });
    });
  }
  const nomeDe = (L, id) => { const e = L.filter((x) => String(x.id) === String(id))[0]; return e ? (e.nome || e.id) : ""; };
  const idAgora = (meu.edital || {}).eac_edital_atual || "", idDepois = (dele.edital || {}).eac_edital_atual;
  const aberto = { agora: nomeDe(A, idAgora), depois: idDepois === undefined ? nomeDe(A, idAgora) : nomeDe(B, idDepois),
    muda: idDepois !== undefined && String(idDepois || "") !== String(idAgora || "") };
  return { igual: !partes.length && !ajustes && !difEdital, partes, ajustes, editais, aberto };
}

/* a situação da conferência: "perde" (algo encolhe), "ganha" (algo cresce, nada encolhe), "troca" (mesmos números,
 * conteúdo diferente) ou "igual" (restaurar não muda nada) */
function bkSituacaoDoRestauro(cmp, mud) {
  if (cmp && cmp.perdeAlgo) return "perde";
  if (cmp && cmp.linhas && cmp.linhas.some((l) => l.ganha)) return "ganha";
  if (mud && mud.igual) return "igual";
  return "troca";
}

function validarBackup(obj) {
  if (!obj || typeof obj !== "object") return "arquivo não é um backup";
  if (obj.app !== "EasyAnkiCards") return "este arquivo não é do EasyAnkiCards";
  if (!obj.dados || typeof obj.dados !== "object") return "backup sem dados";
  /* formato futuro: avisa mas deixa tentar — campo desconhecido é ignorado
   * na restauração, e recusar por número de versão trava quem voltou de um
   * aparelho mais novo */
  return null;
}

/* =====================================================================
 * (v19.15.0) TUDO-OU-NADA DE VERDADE
 *
 * A regra 4 lá de cima estava escrita, mas não era cumprida: cada chave era gravada com um "catch" vazio. Faltou
 * espaço no meio (o localStorage tem teto) e metade das chaves vinha do arquivo, metade ficava como estava — e a
 * tela dizia "restaurado". Uma parte estragada do arquivo (JSON quebrado na lei, nos julgados) era pulada calada.
 * Agora, em três passos:
 *  1. LER E CONFERIR TUDO antes de gravar qualquer coisa — parte estragada recusa o arquivo inteiro;
 *  2. gravar o localStorage guardando o valor de antes de cada chave, e CONFERIR o que ficou gravado; falhou → volta
 *     cada chave ao que era;
 *  3. só então leis, julgados, decisões e marcas do lápis (que vão para o IndexedDB pelas funções deles); falhou →
 *     volta estas e as do passo 2.
 * O erro diz se o desfazer deu certo ("desfeito") — se não deu, a pessoa precisa saber que há a cópia de antes.
 * ===================================================================== */
const BK_ESPECIAIS = {
  /* (v19.19.0) "false" = gravação recusada (a gaveta ainda chegando do IndexedDB, ou sem espaço): é falha — desfaz tudo */
  eac_leis: { pode: () => typeof leisGravarTudo === "function", ler: () => bkLerLeis(), gravar: (o) => bkExigir(leisGravarTudo(o), "eac_leis"), vazio: () => ({}), serve: bkEhObjeto },
  /* (JM6) os julgados também passam pela função (que sabe gravar no IndexedDB, se já migrou) */
  eac_juris: { pode: () => typeof jurGravarTudo === "function", ler: () => bkLerJuris(), gravar: (o) => bkExigir(jurGravarTudo(o), "eac_juris"), vazio: () => ({}), serve: bkEhObjeto },
  eac_decisoes: { pode: () => typeof decDefinirTudo === "function", ler: () => bkLerDecisoes(), gravar: (o) => bkExigir(decDefinirTudo(o), "eac_decisoes"), vazio: () => [], serve: Array.isArray },
  /* (v19.18.0) as questões, quando já moram no IndexedDB (idb-questoes.js); antes disso, são uma chave comum */
  eac_questoes: { pode: () => typeof qsNoIdb === "function" && qsNoIdb(), ler: () => qsParaBackup(), vazio: () => [], serve: Array.isArray,
    gravar: (o) => {
      if (qsEsperandoIdb || qsFalhouLer) throw new Error("as questões ainda não carregaram");
      qsBanco = o;
      qsIdbGravar(JSON.stringify(o));
    } },
  /* (v19.20.0) os resumos, quando já moram no IndexedDB (idb-resumos.js); antes disso, são uma chave comum */
  eac_resumos: { pode: () => typeof matNoIdb === "function" && matNoIdb(), ler: () => matParaBackup(), vazio: () => ({}), serve: bkEhObjeto,
    gravar: (o) => {
      if (!idbGuardaPodeGravar("resumos")) throw new Error("os resumos ainda não carregaram");
      matResumos = o;
      matIdbGravar(JSON.stringify(o));
    } },
  /* (v19.21.0) o recibo do "Salvar no material", quando há IndexedDB (idb-recibo.js); "null" = nenhum recibo */
  eac_cm_recibo: { pode: () => typeof cmReciboSuportado === "function" && cmReciboSuportado(), ler: () => cmReciboParaBackup(), vazio: () => null,
    serve: (o) => o === null || bkEhObjeto(o), gravar: (o) => { cmReciboGuardar(o); } },
  /* (19.115.0) os rascunhos, quando já moram no IndexedDB (rascunho.js); antes disso, são uma chave comum */
  eac_rascunhos: { pode: () => typeof rsNoIdb === "function" && rsNoIdb(), ler: () => JSON.stringify(rsLerTudo()), vazio: () => ({}), serve: bkEhObjeto,
    gravar: (o) => bkExigir(rsGravarTudo(o), "eac_rascunhos") },
  /* (19.122.0) o livro de fatos nunca vai ao localStorage; restaurar troca o livro pelo do arquivo */
  eac_fatos: { pode: () => typeof fatosSuportado === "function" && fatosSuportado(), ler: () => fatosParaBackup(), vazio: () => [], serve: Array.isArray,
    gravar: (o) => { fatosDefinirTudo(o); } },
  /* (19.132.0) as figuras das questões */
  eac_figuras: { pode: () => typeof figSuportado === "function" && figSuportado(), ler: () => figsParaBackup(), vazio: () => [], serve: Array.isArray,
    gravar: (o) => { figsDefinirTudo(o); } },
  /* (19.295.0) as propostas pendentes: moram na fila da esteira, nunca soltas no localStorage */
  eac_esteira: { pode: () => typeof estRestaurar === "function", vazio: () => [], serve: Array.isArray,
    /* fila ainda não lida: "null" = não sei o que havia, e desfazer o restauro não mexe nela (em vez de esvaziá-la) */
    ler: () => estParaBackup() || "null", gravar: (o) => { if (o) estRestaurar(o); } },
  /* as marcas do lápis nunca vão ao localStorage; o "ler" pega as guardadas mesmo com a opção de backup desligada */
  eac_tinta: { pode: () => true, ler: () => bkLerTintaToda(), gravar: (o) => { if (typeof tnRestaurarTudo === "function") tnRestaurarTudo(o); }, vazio: () => ({}), serve: bkEhObjeto },
};
function bkExigir(r, k) { if (r === false) throw new Error("gravação recusada: " + k); return r; }
function bkEhObjeto(o) { return !!o && typeof o === "object" && !Array.isArray(o); }
function bkLerTintaToda() {
  try { return typeof tnSalvos !== "undefined" && tnSalvos ? JSON.stringify(tnSalvos) : null; } catch (e) { return null; }
}
function bkErro(tipo, k, desfeito, causa) {
  const nome = (causa && causa.name) || "";
  const txt = typeof t === "function" ? t("bk_err_" + tipo, { k }) : tipo + ": " + k;
  const e = new Error(txt);
  e.tipo = tipo; e.chave = k; e.desfeito = desfeito !== false; e.causa = nome;
  return e;
}

/* Tudo-ou-nada: confere o conjunto inteiro primeiro, grava depois, e desfaz se algo falhar no meio.
 *
 * opc.exato (lista de chaves): VOLTAR A UMA CÓPIA tem de ser exato. O restauro comum só grava as chaves que o arquivo
 * traz (um backup de dezembro não conhece as chaves novas, e apagá-las seria perder dado); mas a cópia de antes do
 * restauro foi tirada DESTE app — uma chave da lista dela que não está nela não existia naquela hora, e o que o arquivo
 * restaurado trouxe a mais tem de sair. Só as chaves da lista gravada na cópia: uma chave criada numa versão posterior
 * nunca é apagada por uma cópia antiga. */
function restaurarBackup(bk, opc) {
  const erro = validarBackup(bk);
  if (erro) throw new Error(erro);
  const aplicar = [];
  Object.keys(BK_CHAVES).forEach((grupo) => {
    const g = bk.dados[grupo] || {};
    BK_CHAVES[grupo].forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(g, k)) aplicar.push([k, g[k]]);
    });
  });
  const exato = opc && Array.isArray(opc.exato) ? opc.exato : null;
  if (exato) {
    const tem = {};
    aplicar.forEach(([k]) => { tem[k] = true; });
    Object.keys(BK_CHAVES).forEach((g) => BK_CHAVES[g].forEach((k) => {
      if (!tem[k] && exato.indexOf(k) >= 0) aplicar.push([k, undefined]);
    }));
  }
  if (!aplicar.length) throw new Error("backup vazio");

  /* 1. ler e conferir — nada gravado ainda */
  const loc = [], esp = [];
  aplicar.forEach(([k, v]) => {
    const E = BK_ESPECIAIS[k];
    if (v === undefined) { if (E && E.pode()) esp.push([k, E.vazio()]); else loc.push([k, null]); return; }   /* exato: não existia */
    if (!E || !E.pode()) { loc.push([k, v == null ? "" : String(v)]); return; }
    let o;
    try { o = v == null || v === "" ? null : JSON.parse(v); } catch (x) { throw bkErro("parte", k); }
    if (o == null) o = E.vazio();
    if (!E.serve(o)) throw bkErro("parte", k);
    esp.push([k, o]);
  });

  /* 2. o localStorage, com o valor de antes de cada chave */
  const antes = [];
  const desfazerLoc = () => {
    let ok = true;
    antes.slice().reverse().forEach(([k, velho]) => {
      try { if (velho === null) localStorage.removeItem(k); else localStorage.setItem(k, velho); }
      catch (x) { ok = false; }
    });
    return ok;
  };
  for (const [k, v] of loc) {
    const velho = bkLer(k);
    /* setItem que falha não muda a chave: ela não entra na lista do desfazer */
    try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    catch (x) { const ok = desfazerLoc(); throw bkErro(x && /quota/i.test(x.name + " " + x.message) ? "espaco" : "gravar", k, ok, x); }
    antes.push([k, velho]);
    if (bkLer(k) !== v) { const ok = desfazerLoc(); throw bkErro("conferir", k, ok); }
  }

  /* 3. leis, julgados, decisões, lápis */
  const antesEsp = [];
  for (const [k, o] of esp) {
    const E = BK_ESPECIAIS[k];
    const velho = E.ler();
    try { E.gravar(o); antesEsp.push([k, velho]); }
    catch (x) {
      let ok = true;
      /* a que falhou também é posta de volta, por garantia — mas recusar de novo não conta como "não desfeito": quem
       * recusou gravar, em regra, não chegou a gravar nada */
      try { E.gravar(velho == null ? E.vazio() : JSON.parse(velho)); } catch (y) {}
      antesEsp.slice().reverse().forEach(([k2, s]) => {
        const E2 = BK_ESPECIAIS[k2];
        try { E2.gravar(s == null ? E2.vazio() : JSON.parse(s)); } catch (y) { ok = false; }
      });
      ok = desfazerLoc() && ok;
      throw bkErro("gravar", k, ok, x);
    }
  }

  /* 4. AS FUNÇÕES DO PASSO 3 TAMBÉM GRAVAM NO localStorage. decDefinirTudo regrava "eac_decisoes_resumo" com o resumo
   * que está na MEMÓRIA — o deste aparelho —, por cima do que acabou de vir do arquivo (visto no navegador, ao voltar a
   * uma cópia). Cada chave do passo 2 é relida e, se mudou, gravada de novo como veio. */
  for (const [k, v] of loc) {
    if (bkLer(k) === v) continue;
    try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (x) { /* conferido abaixo */ }
    if (bkLer(k) !== v) {
      let ok = true;
      antesEsp.slice().reverse().forEach(([k2, s2]) => {
        const E2 = BK_ESPECIAIS[k2];
        try { E2.gravar(s2 == null ? E2.vazio() : JSON.parse(s2)); } catch (y) { ok = false; }
      });
      ok = desfazerLoc() && ok;
      throw bkErro("conferir", k, ok);
    }
  }
  /* (19.281.0) a marca de quem é o texto da bancada acompanha o que veio do arquivo */
  try { bkAcertarDonoDaBancada(aplicar.map(([k]) => k)); } catch (e) {}
  /* (19.284.0) um backup de antes guarda as siglas na linha separada por espaço: viram a lista `chamadas` */
  try { if (typeof leisMigrarChamadas === "function") leisMigrarChamadas(); } catch (e) {}
  /* (19.285.0) e o lugar (federal, estado, cidade) que o backup ainda não tem */
  try { if (typeof leisMigrarLugar === "function") leisMigrarLugar(); } catch (e) {}
  /* (19.227.0) um backup de antes guarda números de artigo como "8O-A": passam ao número de hoje ("8-A") */
  try { if (typeof leisMigrarNumOrdinal === "function") leisMigrarNumOrdinal(); } catch (e) {}
  return aplicar.length;
}

/* (19.335.0) GRAVAR, ESPERAR O BANCO, E SÓ ENTÃO DIZER QUE DEU CERTO. restaurarBackup confere a memória e o localStorage; as gavetas grandes
 * vão para o banco do navegador em segundo plano, e ele pode recusar (sem espaço) quando a tela já disse "restaurado". Aqui, se o banco
 * recusou, ou se não passa a prova de quem chama (opc.prova(antes, agora) → a lista do que está errado), tudo volta ao que era e o erro é
 * o de sempre (e.desfeito). opc.exato: o de restaurarBackup. Devolve quantas chaves gravou */
async function bkGravarConferido(bk, opc) {
  const o = opc || {}, antes = bkCopiaCompleta().dados, volta = {}, chaves = [];
  idbGuardaRecusas();
  const n = restaurarBackup(bk, o.exato ? { exato: o.exato } : null);
  await bkAguardarGravacoes();
  const rec = idbGuardaRecusas(), agora = bkCopiaCompleta().dados, prob = rec.length || !o.prova ? [] : o.prova(antes, agora);
  if (!rec.length && !prob.length) return n;
  /* volta o que ficou diferente, também a chave que o arquivo não trazia e outra função regravou */
  Object.keys(BK_CHAVES).forEach((g) => BK_CHAVES[g].forEach((k) => {
    const era = (antes[g] || {})[k], ficou = (agora[g] || {})[k];
    if (era === ficou) return;
    chaves.push(k);
    volta[g] = volta[g] || {};
    if (era != null) volta[g][k] = era;
  }));
  let ok = true;
  try {
    if (chaves.length) restaurarBackup({ app: "EasyAnkiCards", dados: volta }, { exato: chaves });
    await bkAguardarGravacoes();
    /* a gaveta que recusou nas duas vezes continua com o que tinha */
    ok = !idbGuardaRecusas().some((x) => !rec.some((y) => y.nome === x.nome));
  } catch (e) { ok = false; }
  throw rec.length ? bkErro("banco", idbGuardaRotulo(rec[0].nome), ok) : bkErro("prova", prob[0], ok);
}

/* (19.281.0) A MARCA DO DONO DA BANCADA DEPOIS DO RESTAURO.
 * "eac_edital_texto_de" diz de qual edital é o texto da bancada; é deste aparelho e não vai no arquivo. O restauro traz o
 * edital aberto e o texto da bancada do arquivo — e a marca ficava apontando para o edital que estava aberto ANTES, aqui.
 * A trava do editais.js (edPodeGravarNo) passava a recusar toda gravação do edital aberto como "de outro edital" (visto
 * em 14/12/2026, com o mesmo nome dos dois lados). Agora: se o texto que veio é o do edital aberto que veio (igual, ou o
 * cabeçalho dá o nome dele), a marca passa a ser dele. Se não combinam, a marca vira "restauro-sem-par": a trava segue
 * recusando (gravar um texto que não é do edital aberto é o estrago que ela existe para impedir) até a pessoa abrir um
 * edital, que recarrega o texto dele e marca de novo. Devolve o que fez, para o registro e os testes. */
function bkAcertarDonoDaBancada(chaves) {
  const veio = Array.isArray(chaves) ? chaves : [];
  if (veio.indexOf("eac_edital_atual") < 0 && veio.indexOf("eac_edital_texto") < 0) return "";
  const CH = typeof ED_DONO_CHAVE !== "undefined" ? ED_DONO_CHAVE : "eac_edital_texto_de";
  const id = bkLer("eac_edital_atual") || "";
  const txt = bkLer("eac_edital_texto") || "";
  let lista = [];
  try { lista = JSON.parse(bkLer("eac_editais") || "[]"); } catch (e) { lista = []; }
  const e = Array.isArray(lista) ? lista.filter((x) => x && String(x.id) === String(id))[0] : null;
  let cab = "";
  try { cab = typeof edConcursoDoTexto === "function" ? edConcursoDoTexto(txt) : ""; } catch (x) {}
  const mesmo = (a, b) => (typeof edMesmoNome === "function" ? edMesmoNome(a, b) : String(a) === String(b));
  const par = !!e && (txt === String(e.texto || "") || (!!cab && mesmo(cab, e.nome)));
  const marca = par ? String(e.id) : "restauro-sem-par";
  try { localStorage.setItem(CH, marca); } catch (x) {}
  try { reg("BACKUP", par ? "marca da bancada: do edital aberto que veio no arquivo" : "marca da bancada: o texto que veio não é do edital aberto que veio (gravar fica travado até abrir um edital)", (e ? (e.nome || e.id) : "sem edital aberto")); } catch (x) {}
  return marca;
}

/* =====================================================================
 * (v19.15.0) A CÓPIA DE ANTES DO RESTAURO
 *
 * A confirmação prometia "o estado atual vai para o histórico de versões". Era só o texto da bancada — e nem ele
 * sobrevivia: o restauro gravava por cima o histórico que vinha no arquivo. Restaurar o arquivo errado não tinha volta
 * para questões, resumos, edital, leis.
 *
 * Agora, antes de trocar, o app guarda uma CÓPIA COMPLETA do que tem (o mesmo conteúdo de um backup, mais as marcas do
 * lápis) no IndexedDB deste aparelho. Ficam as 3 últimas; "voltar" passa pela mesma tabela de conferência de um
 * arquivo. Uma cópia igual à mais recente não entra de novo — restaurar três vezes o mesmo arquivo errado não pode
 * empurrar para fora a cópia boa. Não vai no backup: é sobre ESTE aparelho, como "eac_backup_hist".
 * ===================================================================== */
const BK_ANTES_MAX = 3;
const BK_ANTES_IDB = "eac_idb_backup";
const BK_ANTES_LOJA = "antes";
let bkAntesLojaUsada = null;   /* {ler(): Promise<lista>, gravar(lista): Promise} — trocável nos testes */

/* (v19.17.0) um IndexedDB só para o backup, com duas lojas: "antes" (as cópias de antes do restauro) e "pasta" (a pasta
 * do backup automático — o navegador só deixa guardar a ALÇA da pasta no IndexedDB). Versão 2 cria as duas: quem já
 * tinha a versão 1 (só "antes") ganha a "pasta" sem perder as cópias. */
const BK_IDB_VERSAO = 2;
function bkIdbAbrir() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined" || !indexedDB) { reject(new Error("sem indexedDB")); return; }
    let req;
    try { req = indexedDB.open(BK_ANTES_IDB, BK_IDB_VERSAO); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      [BK_ANTES_LOJA, "pasta"].forEach((n) => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("erro ao abrir o indexedDB do backup"));
    req.onblocked = () => reject(new Error("indexedDB bloqueado"));
  });
}
function bkIdbTx(loja, modo, fn) {
  return bkIdbAbrir().then((db) => new Promise((resolve, reject) => {
    const x = db.transaction([loja], modo);
    let out;
    const req = fn(x.objectStore(loja));
    if (req) req.onsuccess = () => { out = req.result; };
    x.oncomplete = () => { db.close(); resolve(out); };
    x.onerror = () => { db.close(); reject(x.error || new Error("erro no indexedDB do backup")); };
    x.onabort = () => { db.close(); reject(x.error || new Error("gravação abortada (sem espaço?)")); };
  }));
}
function bkAntesLojaIdb() {
  return {
    ler: () => bkIdbTx(BK_ANTES_LOJA, "readonly", (l) => l.get("lista")).then((v) => (Array.isArray(v) ? v : [])),
    gravar: (lista) => bkIdbTx(BK_ANTES_LOJA, "readwrite", (l) => { l.put(lista, "lista"); return null; }),
  };
}
function bkAntesLoja() { return bkAntesLojaUsada || (bkAntesLojaUsada = bkAntesLojaIdb()); }
function bkAntesLojaDefinir(l) { bkAntesLojaUsada = l; }

function bkChavesTodas() { return Object.keys(BK_CHAVES).reduce((a, g) => a.concat(BK_CHAVES[g]), []); }
/* o backup inteiro de agora, com as marcas do lápis mesmo se a opção de levá-las no backup estiver desligada */
function bkCopiaCompleta() {
  const b = montarBackup();
  const tinta = bkLerTintaToda();
  if (tinta && b.dados.material && !b.dados.material.eac_tinta) b.dados.material.eac_tinta = tinta;
  return bkjMarcar(b);
}
function bkAntesLer() { return bkAntesLoja().ler().catch(() => []); }
/* (v19.18.0) QUEM LÊ O APP INTEIRO ESPERA AS QUESTÕES. Moram no IndexedDB e chegam alguns milissegundos depois de a
 * página abrir; uma cópia tirada antes sairia SEM elas. Se não chegaram de jeito nenhum, recusa — melhor nenhuma
 * cópia do que uma que parece completa e não é. */
async function bkEsperarDados() {
  try { if (typeof qsPronto === "function") await qsPronto(); } catch (e) {}
  /* (v19.19.0) e leis, julgados e decisões (idb-guarda.js) */
  let pend = [];
  try { if (typeof idbGuardaPronto === "function") pend = await idbGuardaPronto(); } catch (e) {}
  /* (19.295.0) as propostas da esteira, se a fila ainda não chegou. Com prazo: a fila que não responde não impede o
   * backup do material (o arquivo sai sem essa parte) */
  if (typeof estEsperarFila === "function") { const p = estEsperarFila(); if (p) await p; }
  if (pend && pend.length) throw new Error((typeof t === "function" ? t("bk_err_gaveta_nao_chegou", { g: pend.map(idbGuardaRotulo).join(", ") }) : "não carregaram: " + pend.join(", ")));
  if (typeof qsIdbEstado === "function") {
    const e = qsIdbEstado();
    if (e.noIdb && (e.esperando || e.falhou)) throw new Error(typeof t === "function" ? t("bk_err_qs_nao_chegou") : "as questões não carregaram");
  }
}
/* (19.335.0) as gavetas que o app não conseguiu ler nesta abertura, com o nome da tela ([] = leu tudo). Delas a memória diz "vazio" sem
 * estarem. O recibo do desfazer fica de fora: ninguém o junta, e a falta dele não apaga nada */
function bkNaoLidas() {
  const L = idbGuardaFalhas().filter((k) => k !== "recibo");
  if (!estLida) L.push("esteira");
  return L.map(idbGuardaRotulo);
}
/* guarda a cópia; devolve a cópia guardada (ou a que já era igual). Rejeita se não conseguiu — quem chama decide. */
async function bkGuardarAntes(motivo) {
  await bkEsperarDados();
  const cegas = bkNaoLidas();
  if (cegas.length) throw new Error(t("bk_err_gaveta_nao_chegou", { g: cegas.join(", ") }));
  const bk = bkCopiaCompleta();
  const lista = await bkAntesLoja().ler();
  const ult = lista[0];
  if (ult && ult.bk && JSON.stringify(ult.bk.dados) === JSON.stringify(bk.dados)) return ult;
  /* "chaves": as que este app conhecia ao tirar a cópia — o voltar exato só mexe nelas */
  const copia = { quando: new Date().toISOString(), motivo: String(motivo || ""), chaves: bkChavesTodas(), bk };
  await bkAntesLoja().gravar([copia].concat(lista).slice(0, BK_ANTES_MAX));
  return copia;
}

function nomeArquivoBackup() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return "easyankicards-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
    + "-" + p(d.getHours()) + p(d.getMinutes()) + ".json";
}

/* Idade da base em dias, para o app poder dizer de quando é o que você está
 * usando — a informação que faltava para alguém perceber que abriu o app num
 * aparelho onde o backup é de três semanas atrás. */
/* DIAS DE CALENDÁRIO, e não horas divididas por 24.
 *
 * O defeito: uma cópia feita ONTEM às 20:47, olhada hoje às 15:44, tem
 * 19 horas de idade — menos de um dia. Dividindo por 86400000 dá zero,
 * e a tela dizia "hoje, 20:47" para um arquivo de ontem, mostrando uma
 * hora que ainda não chegou. É o mesmo erro do "há 0d" que este trecho
 * tinha acabado de substituir, com outra roupa: "quanto tempo passou"
 * não responde "que dia foi".
 *
 * A conta certa zera as horas dos dois lados e conta as viradas de
 * meia-noite entre eles — que é o que "ontem" quer dizer para quem
 * fala. E usa horário LOCAL: a virada do dia é a do aparelho, não a de
 * Greenwich, ou quem salva às 22h no Brasil vê "amanhã". */
function bkDiasDeCalendario(iso, agora) {
  const a = new Date(iso);
  const b = agora ? new Date(agora) : new Date();
  if (isNaN(a.getTime())) return 0;
  const meiaNoite = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((meiaNoite(b) - meiaNoite(a)) / 86400000);
}

function idadeBase() {
  const q = bkLer("eac_backup_em");
  if (!q) return null;
  return { quando: q, dias: bkDiasDeCalendario(q) };
}

/* =====================================================================
 * O HISTÓRICO DAS CÓPIAS
 *
 * "base de 04/09/2026 · há 0d" não responde a pergunta que se faz de
 * verdade: salvei três vezes hoje — esta que está carregada é qual das
 * três? Data sem hora não distingue nada dentro do mesmo dia, e "há 0d"
 * é a informação menos útil possível.
 *
 * O que responde é o NOME DO ARQUIVO, porque ele já carrega hora e
 * minuto (easyankicards-20260904-2047.json) e é o que aparece na pasta
 * de downloads. Guardando as últimas cópias com hora, destino e nome, a
 * pergunta vira uma leitura.
 * ===================================================================== */
const BK_HIST_CHAVE = "eac_backup_hist";
const BK_HIST_MAX = 8;

function bkHistorico() {
  try {
    const L = JSON.parse(localStorage.getItem(BK_HIST_CHAVE) || "[]");
    return Array.isArray(L) ? L : [];
  } catch (e) { return []; }
}

/* "onde" é download, pasta ou compartilhado; "nome" é o arquivo. O
 * resumo vai junto porque é o que permite reconhecer a cópia mesmo sem
 * o arquivo à mão: "aquela com 47 disciplinas". */
function bkRegistrarCopia(onde, nome, quando) {
  const q = quando || new Date().toISOString();
  const item = { quando: q, onde: onde || "?", nome: nome || "",
                 resumo: resumoAtual() };
  const L = [item].concat(bkHistorico()).slice(0, BK_HIST_MAX);
  try { localStorage.setItem(BK_HIST_CHAVE, JSON.stringify(L)); } catch (e) {}
  return L;
}

/* A cópia que corresponde ao que está carregado agora — casada pelo
 * instante, que é o mesmo que "eac_backup_em" guarda. */
function bkCopiaAtual() {
  const q = bkLer("eac_backup_em");
  if (!q) return null;
  return bkHistorico().filter((x) => x && x.quando === q)[0] || null;
}

/* Quantas cópias foram feitas no MESMO dia desta. É o número que
 * explica por que a data sozinha não bastava. */
function bkCopiasNoDia(iso) {
  const dia = String(iso || "").slice(0, 10);
  if (!dia) return 0;
  return bkHistorico().filter((x) => String(x.quando || "").slice(0, 10) === dia).length;
}
