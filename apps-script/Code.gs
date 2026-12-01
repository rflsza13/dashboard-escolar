/**
 * Backend do sistema da escola (Google Apps Script).
 * Deve ficar "preso" à planilha: Extensões > Apps Script, dentro do arquivo da escola.
 *
 * Segurança: o site faz login com Google (ID token). Este script confere o token e só deixa
 * passar e-mails ativos listados na aba Usuarios, aplicando o perfil (Admin, Informática, Inglês, Secretaria, Diretor).
 */

// ID de cliente OAuth (Google Cloud > APIs e serviços > Credenciais). É público, não é segredo.
const CLIENT_ID = 'COLE-AQUI-O-ID-DE-CLIENTE.apps.googleusercontent.com';

const SCHEMA = {
  Alunos:     [['id','t'],['nome','t'],['responsavel','t'],['contato','t'],['ativo','t'],['obs','t'],['dataNascimento','d'],['genero','t']],
  Cursos:     [['id','t'],['nome','t'],['cor','t'],['ativo','t'],['grupo','t']],
  Professores: [['id','t'],['nome','t'],['contato','t'],['cor','t'],['ativo','t'],['obs','t']],
  Escala:     [['id','t'],['professorId','t'],['dia','t'],['inicio','h'],['fim','h'],['cursoId','t'],['obs','t']],
  Modulos:    [['id','t'],['cursoId','t'],['ordem','n'],['nome','t'],['pontos','n'],['fase','t']],
  Matriculas: [['id','t'],['alunoId','t'],['cursoId','t'],['dia','t'],['inicio','h'],['duracao','n'],['modalidade','t'],['moduloAtual','n'],['dataInicio','d'],['status','t'],['obs','t']],
  Aulas:      [['id','t'],['data','d'],['matriculaId','t'],['status','t'],['tipo','t'],['hora','h'],['modalidade','t'],['modulo','n'],['reposicaoDe','t'],['obs','t'],['professorId','t']],
  Progresso:  [['id','t'],['matriculaId','t'],['moduloId','t'],['concluidoEm','d'],['obs','t'],['nota','n']],
  Pontos:     [['id','t'],['data','d'],['alunoId','t'],['tipo','t'],['pontos','n'],['descricao','t'],['moduloId','t'],['registradoPor','t']],
  Premios:    [['id','t'],['nome','t'],['custo','n'],['ativo','t'],['estoque','n']],
  Migracao:   [['id','t'],['matriculaId','t'],['presencas','n'],['faltas','n'],['reposicoesPendentes','n'],['obs','t']],
  Movimentacoes: [['id','t'],['data','d'],['alunoId','t'],['matriculaId','t'],['tipo','t'],['motivo','t'],['obs','t'],['registradoPor','t']],
  Avaliacoes: [['id','t'],['matriculaId','t'],['tipo','t'],['data','d'],['conceito','t'],['nota','n'],['comentario','t'],['professorId','t'],['pontosFortes','t'],['aDesenvolver','t']],
  Feriados:   [['id','t'],['data','d'],['nome','t'],['aula','t']],
  Ferias:     [['id','t'],['inicio','d'],['fim','d'],['nome','t']],
  Usuarios:   [['email','t'],['nome','t'],['perfil','t'],['ativo','t']]
};
const CHAVE_DADOS = { Alunos: 'alunos', Professores: 'professores', Escala: 'escala', Cursos: 'cursos', Modulos: 'modulos', Matriculas: 'matriculas', Aulas: 'aulas', Progresso: 'progresso', Pontos: 'pontos', Premios: 'premios', Migracao: 'migracao', Movimentacoes: 'movimentacoes', Avaliacoes: 'avaliacoes', Feriados: 'feriados', Ferias: 'ferias' };
const PREFIXO = { Alunos: 'A', Professores: 'PRF', Escala: 'ESC', Cursos: 'C', Modulos: 'MOD', Matriculas: 'MAT', Aulas: 'AUL', Progresso: 'PRG', Pontos: 'P', Premios: 'PR', Migracao: 'MIG', Movimentacoes: 'MOV', Avaliacoes: 'AVA', Feriados: 'FER', Ferias: 'FRS' };
// Perfis (aba Usuarios): Admin altera tudo, inclusive as configurações; Secretaria e Diretor gerenciam os cadastros e movimentações (tudo, menos as configurações);
// Informática e Inglês (instrutores) veem só a própria área e marcam aulas, pontos manuais, notas e avaliações dela.
// 'Professor' (perfil antigo) continua valendo como instrutor das duas áreas, e 'Consulta' como somente leitura.
const PERFIS_GESTAO = ['Admin', 'Secretaria', 'Diretor'];
const PERFIS_INSTRUTOR = ['Informática', 'Inglês', 'Professor'];
const PERFIS_OPERACAO = PERFIS_GESTAO.concat(PERFIS_INSTRUTOR);
const QUEM_GRAVA = {
  Aulas: PERFIS_OPERACAO, Pontos: PERFIS_OPERACAO, Migracao: PERFIS_OPERACAO, Avaliacoes: PERFIS_OPERACAO,
  Movimentacoes: PERFIS_GESTAO, Feriados: ['Admin'], Ferias: ['Admin'],
  Alunos: PERFIS_GESTAO, Cursos: PERFIS_GESTAO, Modulos: PERFIS_GESTAO, Matriculas: PERFIS_GESTAO, Progresso: PERFIS_GESTAO, Premios: PERFIS_GESTAO,
  Professores: PERFIS_GESTAO, Escala: PERFIS_GESTAO
};
// Abas criadas pela função prepararNovidades; se ainda não existirem, o sistema segue funcionando sem elas
const OPCIONAIS = ['Professores', 'Escala', 'Migracao', 'Movimentacoes', 'Avaliacoes', 'Feriados', 'Ferias'];
const OBRIGATORIOS = {
  Alunos: ['nome'], Cursos: ['nome'], Modulos: ['cursoId', 'ordem', 'nome'],
  Matriculas: ['alunoId', 'cursoId', 'dia', 'inicio', 'modalidade', 'status'],
  Aulas: ['data', 'matriculaId', 'tipo'], Progresso: ['matriculaId', 'moduloId', 'concluidoEm'],
  Pontos: ['data', 'alunoId', 'tipo', 'pontos'], Premios: ['nome', 'custo'],
  Professores: ['nome'], Escala: ['professorId', 'dia', 'inicio', 'fim'], Migracao: ['matriculaId'],
  Movimentacoes: ['data', 'alunoId', 'tipo'], Avaliacoes: ['matriculaId', 'tipo', 'data', 'conceito'], Feriados: ['data', 'nome'], Ferias: ['inicio', 'fim', 'nome']
};
const VALORES = {
  'Aulas.tipo': ['Regular', 'Reposição', 'Avulsa', 'Experimental', 'Colônia de férias'],
  'Aulas.status': ['', 'Presente', 'Falta', 'Reposição agendada', 'Reposição realizada', 'Cancelada'],
  'Feriados.aula': ['', 'Sim', 'Não'],
  'Aulas.modalidade': ['', 'Presencial', 'Online'],
  'Matriculas.status': ['Ativa', 'Concluída', 'Trancada', 'Saiu', 'Experimental'],
  'Movimentacoes.tipo': ['Entrada', 'Saída', 'Trancamento', 'Retorno', 'Conclusão', 'Troca de horário', 'Certificado'],
  'Avaliacoes.tipo': ['Final', 'Anual'],
  'Avaliacoes.conceito': ['Excelente', 'Muito bom', 'Bom', 'Regular', 'Precisa melhorar'],
  'Matriculas.modalidade': ['Presencial', 'Online'],
  'Matriculas.dia': ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
  'Pontos.tipo': ['Ganho (módulo)', 'Ganho (manual)', 'Resgate'],
  'Escala.dia': ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
};
// Não deixa excluir um registro se outro aponta para ele
const REFERENCIAS = {
  Alunos: [['Matriculas', 'alunoId'], ['Pontos', 'alunoId'], ['Movimentacoes', 'alunoId']],
  Cursos: [['Matriculas', 'cursoId'], ['Modulos', 'cursoId'], ['Escala', 'cursoId']],
  Professores: [['Escala', 'professorId']],
  Modulos: [['Progresso', 'moduloId']],
  Matriculas: [['Aulas', 'matriculaId'], ['Progresso', 'matriculaId'], ['Movimentacoes', 'matriculaId'], ['Avaliacoes', 'matriculaId']]
};
const CONFIG_CHAVES = {
  'Nome da escola': 'nomeEscola', 'Pontos padrão por módulo': 'pontosPadrao', 'Ranking de faltas: janela (dias)': 'rankingDias',
  'Grade: hora inicial': 'gradeInicio', 'Grade: hora final': 'gradeFim', 'Cor: aulas online': 'corOnline',
  'Cor: reposições': 'corReposicao', 'Cor: aula experimental': 'corExperimental',
  'Alerta de evasão: faltas seguidas': 'riscoFaltasSeguidas', 'Alerta de evasão: reposições pendentes': 'riscoReposicoes',
  'Recurso: feriados': 'recursoFeriados', 'Recurso: curso de inglês': 'recursoIngles', 'Recurso: saldo do sistema anterior': 'recursoMigracao', 'Recurso: avaliações': 'recursoAvaliacoes', 'Recurso: alertas de evasão': 'recursoAlertas',
  'Recurso: pontos e recompensas': 'recursoPontos', 'Recurso: professores e escala': 'recursoProfessores', 'Recurso: aulas experimentais': 'recursoExperimentais',
  'Recurso: limitar reposições': 'recursoLimitarReposicao'
};
// Funcionalidades ligáveis/desligáveis (valor Sim/Não na aba Config; sem a linha, a funcionalidade fica ligada)
function ehRecurso(chave) { return chave.indexOf('recurso') === 0; }
function simNao(v) { return ['não', 'nao', 'false', '0', 'n'].indexOf(String(v).trim().toLowerCase()) === -1; }

/* ---------- entrada ---------- */

function doGet() {
  return saida({ ok: true, msg: 'API da escola ativa. Use POST.' });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const usuario = autenticar(req.token);
    const lock = LockService.getScriptLock();
    lock.waitLock(25000);
    try {
      return saida(executar(req, usuario));
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return saida({ ok: false, code: err.code || 'ERRO', error: String(err.message || err) });
  }
}

// Rode UMA vez no editor (botão Executar) para o Google pedir as permissões necessárias.
function autorizar() {
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=teste', { muteHttpExceptions: true });
  Logger.log('Autorizado para: ' + planilha().getName());
}

function executar(req, u) {
  switch (req.action) {
    case 'entrar':
      return { ok: true, sessao: criarSessao(u.email) };
    case 'sair':
      encerrarSessao(req.token);
      return { ok: true };
    case 'carregar':
      return carregar(u);
    case 'salvar': {
      exigir(u, QUEM_GRAVA[req.tabela]);
      const reg = req.registro || {};
      exigirAreaDoRegistro(u, req.tabela, reg);
      if (req.tabela === 'Pontos' && PERFIS_GESTAO.indexOf(u.perfil) === -1) {
        if (reg.tipo !== 'Ganho (manual)') throw falha('FORBIDDEN', 'Seu perfil só pode lançar pontos manuais.');
        const T = lerTabela('Pontos');
        const atual = T.registros.find(function (r) { return r.id === reg.id; });
        if (atual && atual.tipo !== 'Ganho (manual)') throw falha('FORBIDDEN', 'Este lançamento só pode ser alterado por um Admin.');
      }
      const salvo = salvarRegistro(req.tabela, reg, u);
      return { ok: true, id: salvo.id, registro: salvo };
    }
    case 'excluir': {
      exigir(u, QUEM_GRAVA[req.tabela]);
      exigirAreaDoRegistro(u, req.tabela, (lerTabela(req.tabela).registros.find(function (r) { return r.id === req.id; })) || {});
      if (req.tabela === 'Pontos' && PERFIS_GESTAO.indexOf(u.perfil) === -1) {
        const T = lerTabela('Pontos');
        const atual = T.registros.find(function (r) { return r.id === req.id; });
        if (atual && atual.tipo !== 'Ganho (manual)') throw falha('FORBIDDEN', 'Este lançamento só pode ser excluído por um Admin.');
      }
      excluirRegistro(req.tabela, req.id);
      return { ok: true };
    }
    case 'concluirModulo':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDaMatricula(u, req.matriculaId);
      return concluirModulo(req, u);
    case 'resgatar':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDoAluno(u, req.alunoId);
      return resgatar(req.alunoId, req.premioId, u);
    case 'criarExperimental':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDoCurso(u, req.cursoId);
      return criarExperimental(req, u);
    case 'converterExperimental':
      exigir(u, PERFIS_GESTAO);
      return converterExperimental(req, u);
    case 'movimentar':
      exigir(u, PERFIS_GESTAO);
      return movimentar(req, u);
    case 'estoquePremio':
      exigir(u, PERFIS_GESTAO);
      return estoquePremio(req, u);
    case 'avaliacaoAnual':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDaMatricula(u, req.matriculaId);
      return avaliacaoAnual(req, u);
    case 'avaliacaoFinal':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDaMatricula(u, req.matriculaId);
      return avaliacaoFinal(req, u);
    case 'notaModulo':
      exigir(u, PERFIS_OPERACAO);
      exigirAreaDaMatricula(u, req.matriculaId);
      return notaModulo(req, u);
    case 'salvarConfig':
      exigir(u, ['Admin']);
      return salvarConfig(req.config || {});
    default:
      throw falha('ERRO', 'Ação desconhecida: ' + req.action);
  }
}

/* ---------- autenticação (login Google) ---------- */

// Sessão própria: depois de entrar com a conta Google uma vez, o app guarda um código de sessão (válido por SESSAO_DIAS)
// e não precisa mais pedir o login do Google. O código de sessão começa com 'S1.'.
const SESSAO_DIAS = 180;
function hashDe(txt) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, txt));
}
function emailDaSessao(token) {
  const cache = CacheService.getScriptCache();
  const chave = 'ss_' + hashDe(token);
  const emCache = cache.get(chave);
  if (emCache) return emCache;
  const props = PropertiesService.getScriptProperties();
  const bruto = props.getProperty('sess_' + hashDe(token));
  if (!bruto) throw falha('AUTH', 'Sua sessão expirou. Entre novamente.');
  const s = JSON.parse(bruto);
  if (Number(s.exp) <= Date.now()) {
    props.deleteProperty('sess_' + hashDe(token));
    throw falha('AUTH', 'Sua sessão expirou. Entre novamente.');
  }
  cache.put(chave, s.email, 300);
  return s.email;
}
function criarSessao(email) {
  const props = PropertiesService.getScriptProperties();
  const todas = props.getProperties();
  Object.keys(todas).forEach(function (k) {
    if (k.indexOf('sess_') !== 0) return;
    try { if (Number(JSON.parse(todas[k]).exp) <= Date.now()) props.deleteProperty(k); } catch (e) { props.deleteProperty(k); }
  });
  const token = 'S1.' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  props.setProperty('sess_' + hashDe(token), JSON.stringify({ email: email, exp: Date.now() + SESSAO_DIAS * 24 * 3600 * 1000 }));
  return token;
}
function encerrarSessao(token) {
  if (!token || String(token).indexOf('S1.') !== 0) return;
  PropertiesService.getScriptProperties().deleteProperty('sess_' + hashDe(token));
  CacheService.getScriptCache().remove('ss_' + hashDe(token));
}

function autenticar(token) {
  if (!token) throw falha('AUTH', 'Faça login para continuar.');
  const cache = CacheService.getScriptCache();
  const sessao = String(token).indexOf('S1.') === 0;
  const chave = 'tk_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  let email = sessao ? emailDaSessao(token) : cache.get(chave);
  if (!email) {
    const resp = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) throw falha('AUTH', 'Sessão inválida ou expirada. Entre novamente.');
    const info = JSON.parse(resp.getContentText());
    const agora = Math.floor(Date.now() / 1000);
    if (info.aud !== CLIENT_ID) throw falha('AUTH', 'Token de outro aplicativo.');
    if (String(info.email_verified) !== 'true') throw falha('AUTH', 'E-mail não verificado.');
    if (Number(info.exp) <= agora) throw falha('AUTH', 'Sessão expirada. Entre novamente.');
    email = String(info.email).toLowerCase();
    cache.put(chave, email, Math.max(30, Math.min(600, Number(info.exp) - agora - 30)));
  }
  const linha = lerTabela('Usuarios').registros.find(function (r) { return String(r.email).toLowerCase() === email; });
  if (!linha || String(linha.ativo).toLowerCase() === 'não' || String(linha.ativo).toLowerCase() === 'nao') {
    throw falha('NOUSER', 'O e-mail ' + email + ' não tem acesso. Peça para ser incluído na aba Usuarios.');
  }
  return { email: email, nome: linha.nome || email, perfil: normalizarPerfil(linha.perfil) };
}

// Aceita o perfil digitado sem acento ou em minúsculas (ex.: "informatica", "INGLES"); desconhecido vira Consulta (só leitura)
function normalizarPerfil(p) {
  const t = String(p || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const mapa = { admin: 'Admin', informatica: 'Informática', ingles: 'Inglês', secretaria: 'Secretaria', diretor: 'Diretor', professor: 'Professor', consulta: 'Consulta' };
  return mapa[t] || 'Consulta';
}

function exigir(u, perfis) {
  if (!perfis || perfis.indexOf(u.perfil) === -1) throw falha('FORBIDDEN', 'Seu perfil (' + u.perfil + ') não pode fazer esta alteração.');
}

/* ---------- utilidades ---------- */

function saida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function falha(code, msg) {
  const e = new Error(msg);
  e.code = code;
  return e;
}
function planilha() { return SpreadsheetApp.getActiveSpreadsheet(); }
function fuso() { return planilha().getSpreadsheetTimeZone(); }
function hojeIso() { return Utilities.formatDate(new Date(), fuso(), 'yyyy-MM-dd'); }
function novoId(nome) { return PREFIXO[nome] + Utilities.getUuid().replace(/-/g, '').slice(0, 6).toUpperCase(); }
function siglaDia(iso) {
  const p = iso.split('-');
  return ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
}

function paraIso(v) {
  if (v instanceof Date) return Utilities.formatDate(v, fuso(), 'yyyy-MM-dd');
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[0];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}
function paraHora(v) {
  if (v instanceof Date) return Utilities.formatDate(v, fuso(), 'HH:mm');
  const m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function paraNumero(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').replace(/\s/g, '');
  if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}
function deCelula(tipo, v) {
  if (v === '' || v === null || v === undefined) return tipo === 'n' ? null : '';
  if (tipo === 'n') return paraNumero(v);
  if (tipo === 'd') return paraIso(v);
  if (tipo === 'h') return paraHora(v);
  return String(v).trim();
}
function paraCelula(tipo, v) {
  if (v === '' || v === null || v === undefined) return '';
  if (tipo === 'n') return Number(v);
  if (tipo === 'd') {
    const p = String(v).split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0);
  }
  return String(v);
}

/* ---------- leitura e escrita genéricas ---------- */

// Colunas novas inseridas ANTES das colunas calculadas: Aulas!K "ProfessorID (aula experimental)" e Modulos!F "Fase".
// Em planilhas antigas elas são criadas sozinhas na primeira leitura, empurrando as colunas calculadas para a direita.
const _colunasOk = {};
function garantirColuna(aba, indice, prefixo, titulo, largura) {
  const chave = aba + indice;
  if (_colunasOk[chave]) return;
  const sh = planilha().getSheetByName(aba);
  // a planilha pode ter menos colunas que o necessário: acrescenta as que faltam no fim
  if (sh && indice > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), indice - sh.getMaxColumns());
  const atual = sh ? String(sh.getRange(1, indice).getValue()) : '';
  if (sh && atual.indexOf(prefixo) !== 0) {
    // só abre espaço (inserindo coluna) se a posição já estiver ocupada por outra coisa
    if (atual.trim() !== '') sh.insertColumnBefore(indice);
    sh.getRange(1, indice - 1).copyTo(sh.getRange(1, indice), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(1, indice).setValue(titulo);
    sh.setColumnWidth(indice, largura);
    sh.getRange(2, indice, Math.max(sh.getMaxRows() - 1, 1), 1).clearContent().clearDataValidations();
  }
  _colunasOk[chave] = true;
}
function garantirColunasNovas() {
  garantirColuna('Alunos', 7, 'Data de nascimento', 'Data de nascimento', 150);
  garantirColuna('Alunos', 8, 'Gênero', 'Gênero / Sexo', 130);
  garantirColuna('Aulas', 11, 'ProfessorID', 'ProfessorID (aula experimental)', 180);
  garantirColuna('Modulos', 6, 'Fase', 'Fase (opcional)', 130);
  garantirColuna('Progresso', 6, 'Nota', 'Nota do módulo (0 a 10)', 150);
  garantirColuna('Premios', 5, 'Estoque', 'Estoque (vazio = sem controle)', 150);
  garantirColuna('Avaliacoes', 9, 'Pontos fortes', 'Pontos fortes (avaliação anual)', 200);
  garantirColuna('Avaliacoes', 10, 'A desenvolver', 'A desenvolver (avaliação anual)', 200);
}

function lerTabela(nome) {
  if (nome === 'Alunos') {
    garantirColuna('Alunos', 7, 'Data de nascimento', 'Data de nascimento', 150);
    garantirColuna('Alunos', 8, 'Gênero', 'Gênero / Sexo', 130);
  }
  if (nome === 'Aulas') garantirColuna('Aulas', 11, 'ProfessorID', 'ProfessorID (aula experimental)', 180);
  if (nome === 'Modulos') garantirColuna('Modulos', 6, 'Fase', 'Fase (opcional)', 130);
  if (nome === 'Progresso') garantirColuna('Progresso', 6, 'Nota', 'Nota do módulo (0 a 10)', 150);
  if (nome === 'Premios') garantirColuna('Premios', 5, 'Estoque', 'Estoque (vazio = sem controle)', 150);
  if (nome === 'Avaliacoes') {
    garantirColuna('Avaliacoes', 9, 'Pontos fortes', 'Pontos fortes (avaliação anual)', 200);
    garantirColuna('Avaliacoes', 10, 'A desenvolver', 'A desenvolver (avaliação anual)', 200);
  }
  const campos = SCHEMA[nome];
  const n = campos.length;
  let sh = planilha().getSheetByName(nome);
  if (!sh && ABAS_AUTO[nome]) sh = criarAba(nome);
  if (!sh && OPCIONAIS.indexOf(nome) > -1) return { sh: null, registros: [], linhas: [], livre: 2 };
  if (!sh) throw falha('ERRO', 'A aba "' + nome + '" não existe na planilha.');
  const max = sh.getMaxRows();
  const valores = max > 1 ? sh.getRange(2, 1, max - 1, n).getValues() : [];
  const registros = [];
  const linhas = [];
  const semId = [];
  let livre = -1;
  valores.forEach(function (row, i) {
    const vazio = row.every(function (v) { return v === '' || v === null; });
    if (vazio) { if (livre === -1) livre = i; return; }
    const reg = {};
    campos.forEach(function (c, j) { reg[c[0]] = deCelula(c[1], row[j]); });
    if (nome !== 'Usuarios' && !reg.id) { reg.id = novoId(nome); semId.push([i + 2, reg.id]); }
    registros.push(reg);
    linhas.push(i + 2);
  });
  semId.forEach(function (p) { sh.getRange(p[0], 1).setValue(p[1]); });
  return { sh: sh, registros: registros, linhas: linhas, livre: livre === -1 ? max + 1 : livre + 2 };
}

function gravarLinha(nome, T, linha, reg) {
  const campos = SCHEMA[nome];
  const sh = T.sh;
  if (!sh) throw falha('ERRO', 'A aba "' + nome + '" ainda não existe. Rode a função prepararNovidades no Apps Script.');
  if (linha > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50);
  // a coluna cursoId da Escala guarda a área (ex.: "area:Inglês"); uma lista de validação antiga com os IDs dos cursos bloquearia a gravação
  if (nome === 'Escala') sh.getRange(linha, 6).clearDataValidations();
  campos.forEach(function (c, j) {
    if (c[1] === 'h') sh.getRange(linha, j + 1).setNumberFormat('@');
    if (c[1] === 'd') sh.getRange(linha, j + 1).setNumberFormat('dd/mm/yyyy');
  });
  sh.getRange(linha, 1, 1, campos.length).setValues([campos.map(function (c) { return paraCelula(c[1], reg[c[0]]); })]);
}

function validar(nome, reg) {
  (OBRIGATORIOS[nome] || []).forEach(function (k) {
    if (reg[k] === '' || reg[k] === null || reg[k] === undefined) throw falha('VALIDACAO', 'Campo obrigatório: ' + k + ' (' + nome + ').');
  });
  SCHEMA[nome].forEach(function (c) {
    const v = reg[c[0]];
    if (c[1] === 'd' && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw falha('VALIDACAO', 'Data inválida em ' + c[0] + '.');
    if (c[1] === 'n' && v !== '' && v !== null && v !== undefined && isNaN(Number(v))) throw falha('VALIDACAO', 'Número inválido em ' + c[0] + '.');
  });
  Object.keys(VALORES).forEach(function (chave) {
    const p = chave.split('.');
    if (p[0] !== nome) return;
    const v = reg[p[1]] === undefined || reg[p[1]] === null ? '' : String(reg[p[1]]);
    if (VALORES[chave].indexOf(v) === -1) throw falha('VALIDACAO', 'Valor inválido em ' + p[1] + ': "' + v + '".');
  });
  if (nome === 'Pontos' && !(Number(reg.pontos) > 0)) throw falha('VALIDACAO', 'Pontos deve ser maior que zero.');
  if (nome === 'Premios' && !(Number(reg.custo) > 0)) throw falha('VALIDACAO', 'O custo deve ser maior que zero.');
  if (nome === 'Premios' && reg.estoque !== '' && reg.estoque !== null && reg.estoque !== undefined) {
    const e = Number(reg.estoque);
    if (!isFinite(e) || e < 0 || Math.floor(e) !== e) throw falha('VALIDACAO', 'O estoque deve ser um número inteiro, zero ou maior (ou fique em branco para não controlar).');
  }
  if (nome === 'Escala') {
    const h = function (x) { const m = String(x).match(/^(\d{1,2}):(\d{2})$/); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };
    if (h(reg.inicio) < 0 || h(reg.fim) < 0) throw falha('VALIDACAO', 'Horário inválido na escala.');
    if (h(reg.fim) <= h(reg.inicio)) throw falha('VALIDACAO', 'O horário final deve ser depois do inicial.');
  }
}

// Abas criadas sozinhas na primeira leitura, se ainda não existirem (título e largura de cada coluna).
const ABAS_AUTO = {
  Migracao: {
    titulos: ['ID', 'MatriculaID', 'Presenças (sistema anterior)', 'Faltas (sistema anterior)', 'Reposições pendentes (sistema anterior)', 'Observações'],
    larguras: [90, 110, 150, 150, 200, 280]
  },
  Movimentacoes: {
    titulos: ['ID', 'Data', 'AlunoID', 'MatriculaID', 'Tipo', 'Motivo', 'Observações', 'Registrado por'],
    larguras: [90, 90, 90, 110, 120, 200, 280, 200]
  },
  Avaliacoes: {
    titulos: ['ID', 'MatriculaID', 'Tipo', 'Data', 'Conceito', 'Nota', 'Comentário', 'ProfessorID', 'Pontos fortes (avaliação anual)', 'A desenvolver (avaliação anual)'],
    larguras: [90, 110, 70, 90, 130, 60, 320, 110, 200, 200]
  },
  Feriados: {
    titulos: ['ID', 'Data', 'Nome do feriado ou dia sem aula', 'Tem aula? (Sim/Não)'],
    larguras: [90, 100, 320, 150]
  },
  Ferias: {
    titulos: ['ID', 'Início', 'Fim', 'Nome do período de férias'],
    larguras: [90, 100, 100, 320]
  }
};
function criarAba(nome) {
  const cfg = ABAS_AUTO[nome];
  const ss = planilha();
  let sh = ss.getSheetByName(nome);
  if (sh) return sh;
  sh = ss.insertSheet(nome);
  sh.getRange(1, 1, 1, cfg.titulos.length).setValues([cfg.titulos]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#111111').setHorizontalAlignment('center');
  cfg.larguras.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });
  sh.setFrozenRows(1);
  return sh;
}

function salvarRegistro(nome, reg, usuario) {
  if (!SCHEMA[nome] || nome === 'Usuarios') throw falha('ERRO', 'Tabela inválida: ' + nome);
  validar(nome, reg);
  if (nome === 'Ferias' && String(reg.fim) < String(reg.inicio)) throw falha('VALIDACAO', 'A data final das férias deve ser igual ou depois da inicial.');
  if (nome === 'Migracao') {
    ['presencas', 'faltas', 'reposicoesPendentes'].forEach(function (k) {
      const v = Number(reg[k] === '' || reg[k] === null || reg[k] === undefined ? 0 : reg[k]);
      if (!isFinite(v) || v < 0 || Math.floor(v) !== v) throw falha('VALIDACAO', 'Use números inteiros, 0 ou mais.');
      reg[k] = v;
    });
    // uma linha por matrícula: se já existe, atualiza em vez de criar outra
    const existente = lerTabela('Migracao').registros.find(function (r) { return r.matriculaId === reg.matriculaId; });
    if (existente) reg.id = existente.id;
  }
  const T = lerTabela(nome);
  let i = reg.id ? T.registros.findIndex(function (r) { return r.id === reg.id; }) : -1;
  // evita duplicar a marcação de uma mesma aula regular (mesma matrícula e data)
  if (i === -1 && nome === 'Aulas' && (reg.tipo || 'Regular') === 'Regular') {
    i = T.registros.findIndex(function (r) {
      return r.matriculaId === reg.matriculaId && r.data === reg.data && (r.tipo || 'Regular') === 'Regular';
    });
  }
  let id, linha;
  if (i >= 0) {
    id = T.registros[i].id;
    linha = T.linhas[i];
  } else {
    const ok = reg.id && /^[A-Z]{1,3}[0-9A-Z]{3,12}$/.test(reg.id) && !T.registros.some(function (r) { return r.id === reg.id; });
    id = ok ? reg.id : novoId(nome);
    linha = T.livre;
  }
  const final = Object.assign({}, reg, { id: id });
  if (nome === 'Pontos' && i === -1) final.registradoPor = usuario.email;
  gravarLinha(nome, T, linha, final);
  return final;
}

function excluirRegistro(nome, id) {
  if (!SCHEMA[nome] || nome === 'Usuarios') throw falha('ERRO', 'Tabela inválida: ' + nome);
  (REFERENCIAS[nome] || []).forEach(function (ref) {
    const T2 = lerTabela(ref[0]);
    if (T2.registros.some(function (r) { return r[ref[1]] === id; })) {
      throw falha('REFERENCIA', 'Não dá para excluir: há registros em ' + ref[0] + ' ligados a este item. Desative ou encerre em vez de excluir.');
    }
  });
  const T = lerTabela(nome);
  const i = T.registros.findIndex(function (r) { return r.id === id; });
  if (i === -1) throw falha('ERRO', 'Registro não encontrado. Recarregue a página.');
  if (!T.sh) throw falha('ERRO', 'Aba inexistente.');
  T.sh.getRange(T.linhas[i], 1, 1, SCHEMA[nome].length).clearContent();
}

function lerConfig() {
  const cfg = {};
  const sh = planilha().getSheetByName('Config');
  if (!sh || sh.getLastRow() < 2) return cfg;
  sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    const k = CONFIG_CHAVES[String(r[0]).trim()];
    if (k && r[1] !== '') cfg[k] = ehRecurso(k) ? simNao(r[1]) : r[1];
  });
  return cfg;
}

// Grava na aba Config (colunas: Parâmetro | Valor | O que faz) só os parâmetros conhecidos de CONFIG_CHAVES.
function salvarConfig(cfg) {
  const sh = planilha().getSheetByName('Config');
  if (!sh) throw falha('ERRO', 'A aba Config não existe na planilha.');
  const COR = /^#[0-9a-fA-F]{6}$/;
  const validar = {
    nomeEscola: function (v) { v = String(v).trim(); if (!v || v.length > 60) throw falha('ERRO', 'Nome da escola: de 1 a 60 caracteres.'); return v; },
    pontosPadrao: function (v) { v = Number(v); if (!isFinite(v) || v < 0 || Math.floor(v) !== v) throw falha('ERRO', 'Pontos padrão: número inteiro, 0 ou mais.'); return v; },
    rankingDias: function (v) { v = Number(v); if (!isFinite(v) || v < 1 || Math.floor(v) !== v) throw falha('ERRO', 'Janela do ranking: número inteiro de dias, 1 ou mais.'); return v; },
    gradeInicio: function (v) { v = Number(v); if (!isFinite(v) || v < 0 || v > 23) throw falha('ERRO', 'Hora inicial inválida.'); return v; },
    gradeFim: function (v) { v = Number(v); if (!isFinite(v) || v < 1 || v > 24) throw falha('ERRO', 'Hora final inválida.'); return v; },
    corOnline: corValida, corReposicao: corValida, corExperimental: corValida,
    recursoPontos: boolSim, recursoProfessores: boolSim, recursoExperimentais: boolSim, recursoAvaliacoes: boolSim, recursoAlertas: boolSim, recursoMigracao: boolSim, recursoFeriados: boolSim, recursoIngles: boolSim, recursoLimitarReposicao: boolSim,
    riscoFaltasSeguidas: inteiroMin1, riscoReposicoes: inteiroMin1
  };
  function inteiroMin1(v) { v = Number(v); if (!isFinite(v) || v < 1 || Math.floor(v) !== v) throw falha('ERRO', 'Os limites do alerta devem ser números inteiros, 1 ou mais.'); return v; }
  function boolSim(v) { return v === true || String(v).trim().toLowerCase() === 'sim' || String(v).trim().toLowerCase() === 'true' ? 'Sim' : 'Não'; }
  function corValida(v) { v = String(v).trim(); if (!COR.test(v)) throw falha('ERRO', 'Cor inválida (use o formato #RRGGBB).'); return v.toUpperCase(); }
  const ultima = sh.getLastRow();
  const rotulos = ultima > 1 ? sh.getRange(2, 1, ultima - 1, 1).getValues().map(function (r) { return String(r[0]).trim(); }) : [];
  let proxima = Math.max(ultima, 1) + 1;
  Object.keys(CONFIG_CHAVES).forEach(function (rotulo) {
    const chave = CONFIG_CHAVES[rotulo];
    if (!(chave in cfg) || !validar[chave]) return;
    const valor = validar[chave](cfg[chave]);
    const i = rotulos.indexOf(rotulo);
    if (i === -1) { sh.getRange(proxima, 1, 1, 2).setValues([[rotulo, valor]]); proxima += 1; }
    else sh.getRange(i + 2, 2).setValue(valor);
  });
  return { ok: true, config: lerConfig() };
}

// ---- Área do usuário: Informática vê só Programação/Robótica e Inglês vê só Inglês (os demais perfis veem tudo) ----
function areaDoPerfil(u) {
  return u.perfil === 'Informática' ? 'Programação' : u.perfil === 'Inglês' ? 'Inglês' : '';
}
function areaDoCurso(c) {
  return /ingl[eê]s|english/i.test(String((c && c.nome) || '') + ' ' + String((c && c.grupo) || '')) ? 'Inglês' : 'Programação';
}
function rotuloArea(area) { return area === 'Inglês' ? 'inglês' : 'informática (programação e robótica)'; }

function exigirAreaDoCurso(u, cursoId) {
  const area = areaDoPerfil(u);
  if (!area) return;
  const curso = lerTabela('Cursos').registros.find(function (c) { return c.id === cursoId; });
  if (!curso || areaDoCurso(curso) !== area) throw falha('FORBIDDEN', 'Seu perfil só acessa os dados de ' + rotuloArea(area) + '.');
}
function exigirAreaDaMatricula(u, matriculaId) {
  if (!areaDoPerfil(u)) return;
  const mat = lerTabela('Matriculas').registros.find(function (m) { return m.id === matriculaId; });
  if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
  exigirAreaDoCurso(u, mat.cursoId);
}
function exigirAreaDoAluno(u, alunoId) {
  const area = areaDoPerfil(u);
  if (!area) return;
  const cursos = lerTabela('Cursos').registros;
  const tem = lerTabela('Matriculas').registros.some(function (m) {
    if (m.alunoId !== alunoId) return false;
    const c = cursos.find(function (x) { return x.id === m.cursoId; });
    return c && areaDoCurso(c) === area;
  });
  if (!tem) throw falha('FORBIDDEN', 'Seu perfil só acessa os dados de ' + rotuloArea(area) + '.');
}
// confere a área nas tabelas que os instrutores podem gravar (aula, nota, avaliação, saldo anterior e pontos)
function exigirAreaDoRegistro(u, tabela, reg) {
  if (!areaDoPerfil(u)) return;
  if (tabela === 'Pontos') { if (reg.alunoId) exigirAreaDoAluno(u, reg.alunoId); return; }
  if (['Aulas', 'Migracao', 'Avaliacoes'].indexOf(tabela) > -1 && reg.matriculaId) exigirAreaDaMatricula(u, reg.matriculaId);
}

function filtrarPorArea(dados, area) {
  if (!area) return dados;
  const cursos = dados.cursos.filter(function (c) { return areaDoCurso(c) === area; });
  const idsCurso = {};
  cursos.forEach(function (c) { idsCurso[c.id] = true; });
  const mats = dados.matriculas.filter(function (m) { return idsCurso[m.cursoId]; });
  const idsMat = {};
  const idsAluno = {};
  mats.forEach(function (m) { idsMat[m.id] = true; idsAluno[m.alunoId] = true; });
  const daMat = function (lista) { return lista.filter(function (x) { return idsMat[x.matriculaId]; }); };
  return Object.assign({}, dados, {
    cursos: cursos,
    modulos: dados.modulos.filter(function (m) { return idsCurso[m.cursoId]; }),
    matriculas: mats,
    alunos: dados.alunos.filter(function (a) { return idsAluno[a.id]; }),
    aulas: daMat(dados.aulas), progresso: daMat(dados.progresso), migracao: daMat(dados.migracao),
    avaliacoes: daMat(dados.avaliacoes), movimentacoes: daMat(dados.movimentacoes),
    pontos: dados.pontos.filter(function (p) { return idsAluno[p.alunoId]; }),
    escala: dados.escala.filter(function (b) { return !b.cursoId || b.cursoId === 'area:' + area || idsCurso[b.cursoId]; })
  });
}

function carregar(u) {
  let dados = {};
  Object.keys(CHAVE_DADOS).forEach(function (nome) { dados[CHAVE_DADOS[nome]] = lerTabela(nome).registros; });
  dados = filtrarPorArea(dados, areaDoPerfil(u));
  return { ok: true, eu: u, dados: dados, config: lerConfig() };
}

/* ---------- ações compostas ---------- */

// Nota de 0 a 10 (vazia = sem nota). Aceita vírgula.
function lerNota(v) {
  if (v === '' || v === null || v === undefined) return '';
  const n = Number(String(v).replace(',', '.'));
  if (!isFinite(n) || n < 0 || n > 10) throw falha('VALIDACAO', 'A nota deve estar entre 0 e 10.');
  return Math.round(n * 10) / 10;
}

// Nota de um módulo já concluído (cria o registro de progresso se o módulo foi concluído antes do sistema novo)
function notaModulo(req, u) {
  const mat = lerTabela('Matriculas').registros.find(function (r) { return r.id === req.matriculaId; });
  if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
  const modulo = lerTabela('Modulos').registros.find(function (m) { return m.id === req.moduloId && m.cursoId === mat.cursoId; });
  if (!modulo) throw falha('ERRO', 'Módulo não encontrado neste curso.');
  const nota = lerNota(req.nota);
  const existente = lerTabela('Progresso').registros.find(function (p) { return p.matriculaId === mat.id && p.moduloId === modulo.id; });
  let data = existente ? existente.concluidoEm : '';
  if (!existente) {
    const concluido = mat.status === 'Concluída' || Number(modulo.ordem) < Number(mat.moduloAtual);
    if (!concluido) throw falha('VALIDACAO', 'Só dá para dar nota a módulos já concluídos.');
    data = req.data || hojeIso();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw falha('VALIDACAO', 'Data inválida.');
  }
  const reg = salvarRegistro('Progresso', { id: existente ? existente.id : undefined, matriculaId: mat.id, moduloId: modulo.id, concluidoEm: data, obs: existente ? existente.obs : '', nota: nota }, u);
  return { ok: true, mudancas: { progresso: [reg] } };
}

// Pontos ao concluir o módulo = pontos do módulo (ou o padrão da Config) + bônus de bom comportamento
const BONUS_BOM_COMPORTAMENTO = 10;

function concluirModulo(req, u) {
  const matriculaId = req.matriculaId;
  const bom = req.bomComportamento === true || String(req.bomComportamento) === 'true';
  const obsModulo = String(req.obs || '').slice(0, 300);
  const notaDoModulo = lerNota(req.nota);
  const TM = lerTabela('Matriculas');
  const mat = TM.registros.find(function (r) { return r.id === matriculaId; });
  if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
  if (mat.status !== 'Ativa') throw falha('VALIDACAO', 'Só é possível concluir módulos de matrículas ativas.');
  const modulos = lerTabela('Modulos').registros
    .filter(function (m) { return m.cursoId === mat.cursoId; })
    .sort(function (a, b) { return a.ordem - b.ordem; });
  const atual = modulos.find(function (m) { return Number(m.ordem) === Number(mat.moduloAtual); });
  if (!atual) throw falha('VALIDACAO', 'O módulo atual não existe no curso. Confira a aba Modulos.');
  const prog = lerTabela('Progresso').registros;
  if (prog.some(function (p) { return p.matriculaId === mat.id && p.moduloId === atual.id; })) {
    throw falha('VALIDACAO', 'Este módulo já foi concluído.');
  }
  const curso = lerTabela('Cursos').registros.find(function (c) { return c.id === mat.cursoId; });
  const cfg = lerConfig();
  const hoje = hojeIso();

  const progresso = salvarRegistro('Progresso', { matriculaId: mat.id, moduloId: atual.id, concluidoEm: hoje, obs: obsModulo, nota: notaDoModulo }, u);
  const base = atual.pontos !== null && atual.pontos !== '' ? Number(atual.pontos) : Number(cfg.pontosPadrao || 10);
  const pts = base + (bom ? BONUS_BOM_COMPORTAMENTO : 0);
  let pontos = null;
  const jaTem = lerTabela('Pontos').registros.some(function (p) {
    return p.alunoId === mat.alunoId && p.moduloId === atual.id && p.tipo === 'Ganho (módulo)';
  });
  if (pts > 0 && !jaTem && cfg.recursoPontos !== false) {
    pontos = salvarRegistro('Pontos', {
      data: hoje, alunoId: mat.alunoId, tipo: 'Ganho (módulo)', pontos: pts,
      descricao: 'Concluiu o módulo ' + atual.ordem + ' de ' + (curso ? curso.nome : '') + (bom ? ' (bom comportamento)' : ''), moduloId: atual.id
    }, u);
  }
  const proximo = modulos.find(function (m) { return Number(m.ordem) > Number(atual.ordem); });
  const novaMat = Object.assign({}, mat);
  if (proximo) novaMat.moduloAtual = proximo.ordem; else novaMat.status = 'Concluída';
  salvarRegistro('Matriculas', novaMat, u);

  const mudancas = { matriculas: [novaMat], progresso: [progresso] };
  if (pontos) mudancas.pontos = [pontos];
  if (!proximo) {
    mudancas.movimentacoes = [salvarRegistro('Movimentacoes', { data: hoje, alunoId: mat.alunoId, matriculaId: mat.id, tipo: 'Conclusão', motivo: 'Concluiu todos os módulos', obs: '', registradoPor: u.email }, u)];
  }
  return { ok: true, mudancas: mudancas, pontosGanhos: pontos ? pts : 0, concluiuCurso: !proximo };
}

// Saída, trancamento e retorno de matrículas: muda a situação e guarda o histórico na aba Movimentacoes
const NOVO_STATUS = { 'Saída': 'Saiu', 'Trancamento': 'Trancada', 'Retorno': 'Ativa' };

function movimentar(req, u) {
  const tipo = String(req.tipo || '');
  if (!NOVO_STATUS[tipo]) throw falha('VALIDACAO', 'Movimentação inválida.');
  const data = req.data || hojeIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw falha('VALIDACAO', 'Data inválida.');
  const ids = (req.matriculaIds || []).map(String);
  if (!ids.length) throw falha('VALIDACAO', 'Escolha pelo menos uma matrícula.');
  const motivo = String(req.motivo || '').trim().slice(0, 80);
  const obs = String(req.obs || '').trim().slice(0, 300);
  if (tipo === 'Saída' && !motivo) throw falha('VALIDACAO', 'Informe o motivo da saída.');
  const mats = lerTabela('Matriculas').registros;
  const matriculas = [];
  const movimentacoes = [];
  ids.forEach(function (id) {
    const mat = mats.find(function (r) { return r.id === id; });
    if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
    const permitidos = tipo === 'Retorno' ? ['Saiu', 'Trancada'] : ['Ativa', 'Trancada'];
    if (permitidos.indexOf(mat.status) === -1) throw falha('VALIDACAO', 'A matrícula está com a situação "' + mat.status + '" e não pode receber essa movimentação.');
    const nova = Object.assign({}, mat, { status: NOVO_STATUS[tipo] });
    salvarRegistro('Matriculas', nova, u);
    matriculas.push(nova);
    movimentacoes.push(salvarRegistro('Movimentacoes', { data: data, alunoId: mat.alunoId, matriculaId: mat.id, tipo: tipo, motivo: motivo, obs: obs, registradoPor: u.email }, u));
  });
  // o aluno fica inativo quando não sobra matrícula ativa, trancada ou experimental (e volta a ativo no retorno)
  const alunosMudados = [];
  const frescas = lerTabela('Matriculas').registros;
  const alunosTab = lerTabela('Alunos').registros;
  matriculas.map(function (m) { return m.alunoId; }).filter(function (id, i, a) { return a.indexOf(id) === i; }).forEach(function (alunoId) {
    const aluno = alunosTab.find(function (x) { return x.id === alunoId; });
    if (!aluno) return;
    const resta = frescas.some(function (m) { return m.alunoId === alunoId && ['Ativa', 'Trancada', 'Experimental'].indexOf(m.status) > -1; });
    const ativo = resta ? 'Sim' : 'Não';
    if (String(aluno.ativo) !== ativo) {
      const novo = Object.assign({}, aluno, { ativo: ativo });
      salvarRegistro('Alunos', novo, u);
      alunosMudados.push(novo);
    }
  });
  return { ok: true, mudancas: { matriculas: matriculas, movimentacoes: movimentacoes, alunos: alunosMudados } };
}

// Avaliação final do curso (uma por matrícula; salvar de novo atualiza). Pode concluir o curso junto.
function avaliacaoFinal(req, u) {
  const mat = lerTabela('Matriculas').registros.find(function (r) { return r.id === req.matriculaId; });
  if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
  if (['Ativa', 'Concluída'].indexOf(mat.status) === -1) throw falha('VALIDACAO', 'A avaliação final é para matrículas ativas ou concluídas.');
  const data = req.data || hojeIso();
  let nota = '';
  if (req.nota !== '' && req.nota !== null && req.nota !== undefined) {
    nota = Number(req.nota);
    if (!isFinite(nota) || nota < 0 || nota > 10) throw falha('VALIDACAO', 'A nota deve estar entre 0 e 10.');
  }
  const professorId = String(req.professorId || '').trim();
  if (professorId && !lerTabela('Professores').registros.some(function (p) { return p.id === professorId; })) throw falha('VALIDACAO', 'Professor não encontrado.');
  const existente = lerTabela('Avaliacoes').registros.find(function (a) { return a.matriculaId === mat.id && a.tipo === 'Final'; });
  const avaliacao = salvarRegistro('Avaliacoes', {
    id: existente ? existente.id : undefined, matriculaId: mat.id, tipo: 'Final', data: data, conceito: String(req.conceito || ''),
    nota: nota, comentario: String(req.comentario || '').trim().slice(0, 600), professorId: professorId
  }, u);
  const mudancas = { avaliacoes: [avaliacao] };
  if ((req.concluir === true || String(req.concluir) === 'true') && mat.status === 'Ativa') {
    const nova = Object.assign({}, mat, { status: 'Concluída' });
    salvarRegistro('Matriculas', nova, u);
    mudancas.matriculas = [nova];
    mudancas.movimentacoes = [salvarRegistro('Movimentacoes', { data: data, alunoId: mat.alunoId, matriculaId: mat.id, tipo: 'Conclusão', motivo: 'Avaliação final', obs: '', registradoPor: u.email }, u)];
  }
  return { ok: true, mudancas: mudancas };
}

function estoqueDe(premio) {
  const v = premio.estoque;
  return v === '' || v === null || v === undefined || !isFinite(Number(v)) ? null : Number(v);
}

function resgatar(alunoId, premioId, u) {
  const premio = lerTabela('Premios').registros.find(function (p) { return p.id === premioId; });
  if (!premio || String(premio.ativo).toLowerCase() === 'não') throw falha('VALIDACAO', 'Prêmio não disponível.');
  const estoque = estoqueDe(premio);
  if (estoque !== null && estoque <= 0) throw falha('VALIDACAO', 'Sem estoque: "' + premio.nome + '" acabou. Adicione estoque no catálogo de prêmios.');
  const aluno = lerTabela('Alunos').registros.find(function (a) { return a.id === alunoId; });
  if (!aluno) throw falha('VALIDACAO', 'Aluno não encontrado.');
  let saldo = 0;
  lerTabela('Pontos').registros.forEach(function (p) {
    if (p.alunoId !== alunoId) return;
    if (p.tipo === 'Resgate') saldo -= Number(p.pontos); else saldo += Number(p.pontos);
  });
  if (saldo < Number(premio.custo)) throw falha('VALIDACAO', 'Saldo insuficiente: ' + saldo + ' ponto(s), o prêmio custa ' + premio.custo + '.');
  const reg = salvarRegistro('Pontos', {
    data: hojeIso(), alunoId: alunoId, tipo: 'Resgate', pontos: Number(premio.custo), descricao: 'Resgate: ' + premio.nome, moduloId: ''
  }, u);
  const mudancas = { pontos: [reg] };
  // desconta uma unidade do estoque (prêmio sem controle de estoque não muda)
  if (estoque !== null) mudancas.premios = [salvarRegistro('Premios', Object.assign({}, premio, { estoque: estoque - 1 }), u)];
  return { ok: true, mudancas: mudancas };
}

// Entrada de estoque: soma a quantidade ao estoque do prêmio (se ele não tinha controle, passa a ter, começando por essa quantidade)
function estoquePremio(req, u) {
  const premio = lerTabela('Premios').registros.find(function (p) { return p.id === req.premioId; });
  if (!premio) throw falha('VALIDACAO', 'Prêmio não encontrado.');
  const qtd = Number(req.quantidade);
  if (!isFinite(qtd) || Math.floor(qtd) !== qtd || qtd < 1 || qtd > 100000) throw falha('VALIDACAO', 'Informe uma quantidade inteira de 1 em diante.');
  const atual = estoqueDe(premio);
  const novo = salvarRegistro('Premios', Object.assign({}, premio, { estoque: (atual === null ? 0 : atual) + qtd }), u);
  return { ok: true, mudancas: { premios: [novo] } };
}

// Avaliação de desempenho anual do aluno (uma por aluno e ano). Só pode ser criada de 24/11 a 14/12.
function avaliacaoAnual(req, u) {
  const mats = lerTabela('Matriculas').registros;
  const ancora = mats.find(function (m) { return m.id === req.matriculaId; });
  if (!ancora || ancora.alunoId !== req.alunoId) throw falha('VALIDACAO', 'Matrícula não encontrada para este aluno.');
  if (ancora.status === 'Experimental') throw falha('VALIDACAO', 'Aluno em aula experimental não tem avaliação anual.');
  const data = req.data || hojeIso();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw falha('VALIDACAO', 'Data inválida.');
  const ano = data.slice(0, 4);
  const idsAluno = mats.filter(function (m) { return m.alunoId === req.alunoId; }).map(function (m) { return m.id; });
  const existente = lerTabela('Avaliacoes').registros.find(function (a) {
    return a.tipo === 'Anual' && idsAluno.indexOf(a.matriculaId) > -1 && String(a.data).slice(0, 4) === ano;
  });
  const md = hojeIso().slice(5, 10);
  if (!existente && (md < '11-24' || md > '12-14')) throw falha('VALIDACAO', 'A avaliação anual só pode ser feita de 24/11 a 14/12.');
  if (!req.conceito) throw falha('VALIDACAO', 'Escolha o conceito.');
  let nota = '';
  if (req.nota !== '' && req.nota !== null && req.nota !== undefined) {
    nota = Number(req.nota);
    if (!isFinite(nota) || nota < 0 || nota > 10) throw falha('VALIDACAO', 'A nota deve estar entre 0 e 10.');
  }
  const professorId = String(req.professorId || '').trim();
  if (professorId && !lerTabela('Professores').registros.some(function (p) { return p.id === professorId; })) throw falha('VALIDACAO', 'Professor não encontrado.');
  const avaliacao = salvarRegistro('Avaliacoes', {
    id: existente ? existente.id : undefined, matriculaId: existente ? existente.matriculaId : ancora.id, tipo: 'Anual', data: data,
    conceito: String(req.conceito), nota: nota, comentario: String(req.comentario || '').trim().slice(0, 1000), professorId: professorId,
    pontosFortes: String(req.pontosFortes || '').trim().slice(0, 400), aDesenvolver: String(req.aDesenvolver || '').trim().slice(0, 400)
  }, u);
  return { ok: true, mudancas: { avaliacoes: [avaliacao] } };
}

// "João  da Silva" e "joao da silva" são o mesmo nome
function normalizarNome(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function soDigitos(t) { return String(t || '').replace(/\D/g, ''); }
function acharAlunoPorNome(alunos, nome, contato) {
  const n = normalizarNome(nome);
  if (!n) return null;
  const iguais = alunos.filter(function (a) { return normalizarNome(a.nome) === n; });
  if (iguais.length <= 1) return iguais[0] || null;
  const c = soDigitos(contato);
  const peloContato = c ? iguais.filter(function (a) { return soDigitos(a.contato) === c; }) : [];
  return peloContato[0] || iguais.filter(function (a) { return String(a.ativo) === 'Sim'; })[0] || iguais[0];
}

function criarExperimental(req, u) {
  if (!req.nome || !String(req.nome).trim()) throw falha('VALIDACAO', 'Informe o nome do aluno.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.data || '')) throw falha('VALIDACAO', 'Data inválida.');
  if (!/^\d{1,2}:\d{2}$/.test(req.hora || '')) throw falha('VALIDACAO', 'Hora inválida.');
  const curso = lerTabela('Cursos').registros.find(function (c) { return c.id === req.cursoId; });
  if (!curso) throw falha('VALIDACAO', 'Curso não encontrado.');
  const modalidade = req.modalidade === 'Online' ? 'Online' : 'Presencial';
  const professorId = String(req.professorId || '').trim();
  if (professorId && !lerTabela('Professores').registros.some(function (p) { return p.id === professorId; })) throw falha('VALIDACAO', 'Professor não encontrado.');

  // se o aluno já foi cadastrado (ex.: marcou a experimental e não veio), reaproveita o cadastro em vez de duplicar
  let aluno = acharAlunoPorNome(lerTabela('Alunos').registros, req.nome, req.contato);
  const reaproveitado = !!aluno;
  const mats = lerTabela('Matriculas').registros;
  if (aluno) {
    if (mats.some(function (m) { return m.alunoId === aluno.id && m.cursoId === curso.id && (m.status === 'Ativa' || m.status === 'Trancada'); })) {
      throw falha('VALIDACAO', 'Este aluno já está matriculado neste curso. Use "Aula avulsa" para marcar uma aula extra.');
    }
    if (req.contato && !String(aluno.contato || '').trim()) aluno = salvarRegistro('Alunos', Object.assign({}, aluno, { contato: String(req.contato) }), u);
  } else {
    aluno = salvarRegistro('Alunos', { nome: String(req.nome).trim(), responsavel: '', contato: req.contato || '', ativo: 'Experimental', obs: 'Aula experimental' }, u);
  }
  const dadosMat = { cursoId: curso.id, dia: siglaDia(req.data), inicio: req.hora, duracao: Number(req.duracao) || 60, modalidade: modalidade, moduloAtual: 1, dataInicio: req.data };
  const existente = mats.find(function (m) { return m.alunoId === aluno.id && m.cursoId === curso.id && m.status === 'Experimental'; });
  const mat = existente
    ? salvarRegistro('Matriculas', Object.assign({}, existente, dadosMat), u)
    : salvarRegistro('Matriculas', Object.assign({ alunoId: aluno.id, status: 'Experimental', obs: '' }, dadosMat), u);
  // aula experimental ainda sem marcação: só muda data e hora; se já tem presença/falta, vira uma nova aula (o histórico fica)
  const pendente = lerTabela('Aulas').registros.find(function (a) { return a.matriculaId === mat.id && a.tipo === 'Experimental' && !a.status; });
  const aula = salvarRegistro('Aulas', Object.assign({}, pendente || {}, {
    data: req.data, matriculaId: mat.id, status: '', tipo: 'Experimental', hora: req.hora, modalidade: '', modulo: 1, reposicaoDe: '', obs: '', professorId: professorId
  }), u);
  return { ok: true, reaproveitado: reaproveitado, mudancas: { alunos: [aluno], matriculas: [mat], aulas: [aula] } };
}

// Converte a aula experimental em matrícula de verdade: ativa a matrícula, define o dia/horário semanal, ativa o aluno e registra a entrada
function converterExperimental(req, u) {
  const mat = lerTabela('Matriculas').registros.find(function (m) { return m.id === req.matriculaId; });
  if (!mat) throw falha('ERRO', 'Matrícula não encontrada.');
  if (mat.status !== 'Experimental') throw falha('VALIDACAO', 'Só dá para converter matrículas em aula experimental.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.dataInicio || '')) throw falha('VALIDACAO', 'Informe a data de início.');
  if (!/^\d{1,2}:\d{2}$/.test(req.inicio || '')) throw falha('VALIDACAO', 'Informe o horário da aula.');
  if (['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].indexOf(req.dia) === -1) throw falha('VALIDACAO', 'Escolha o dia da semana.');
  const nova = salvarRegistro('Matriculas', Object.assign({}, mat, {
    dia: req.dia, inicio: req.inicio, duracao: 90, modalidade: req.modalidade === 'Online' ? 'Online' : 'Presencial', moduloAtual: 1, dataInicio: req.dataInicio, status: 'Ativa'
  }), u);
  const alunos = [];
  const aluno = lerTabela('Alunos').registros.find(function (x) { return x.id === mat.alunoId; });
  if (aluno) alunos.push(salvarRegistro('Alunos', Object.assign({}, aluno, { ativo: 'Sim', obs: aluno.obs === 'Aula experimental' ? '' : aluno.obs }), u));
  const movimentacoes = [salvarRegistro('Movimentacoes', { data: hojeIso(), alunoId: mat.alunoId, matriculaId: mat.id, tipo: 'Entrada', motivo: 'Conversão de aula experimental', obs: '', registradoPor: u.email }, u)];
  return { ok: true, mudancas: { matriculas: [nova], alunos: alunos, movimentacoes: movimentacoes } };
}

/* ---------- atualização de uma planilha já em uso ---------- */

// Rode UMA vez (botão Executar) se aparecer "Valor inválido - Escolha um valor da lista" ao salvar.
// Refaz as listas suspensas da planilha com os valores que o sistema usa (ex.: a situação "Saiu" da matrícula).
function corrigirValidacoes() {
  const ss = planilha();
  const ATE = 500;
  const feitos = [];
  Object.keys(VALORES).forEach(function (chave) {
    const p = chave.split('.');
    const sh = ss.getSheetByName(p[0]);
    if (!sh || !SCHEMA[p[0]]) return;
    const col = SCHEMA[p[0]].findIndex(function (c) { return c[0] === p[1]; }) + 1;
    if (col < 1) return;
    const lista = VALORES[chave].filter(function (v) { return v !== ''; });
    sh.getRange(2, col, ATE - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(lista, true).setAllowInvalid(false).build());
    feitos.push(chave);
  });
  Logger.log('Listas atualizadas: ' + feitos.join(', '));
}

// Rode UMA vez (botão Executar) se a sua planilha foi criada antes dos professores e do grupo da legenda.
// Cria as abas Professores e Escala e a coluna "Grupo (legenda)" em Cursos, sem mexer nos seus dados.
function prepararNovidades() {
  const ss = planilha();
  const ATE = 500;
  const cabecalho = function (sh, titulos, larguras) {
    sh.getRange(1, 1, 1, titulos.length).setValues([titulos]).setFontWeight('bold').setFontColor('#FFFFFF').setBackground('#111111').setHorizontalAlignment('center');
    larguras.forEach(function (w, i) { sh.setColumnWidth(i + 1, w * 7); });
    sh.setFrozenRows(1);
  };
  const lista = function (sh, col, valores) {
    sh.getRange(2, col, ATE - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(valores, true).setAllowInvalid(false).build());
  };
  const ref = function (sh, col, intervalo) {
    sh.getRange(2, col, ATE - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(ss.getRange(intervalo), true).setAllowInvalid(false).build());
  };
  const busca = function (aba, colRet, chave) {
    const f = [];
    for (let r = 2; r <= ATE; r++) f.push(['=IFERROR(INDEX(' + aba + '!$' + colRet + '$2:$' + colRet + '$' + ATE + ',MATCH(' + chave + r + ',' + aba + '!$A$2:$A$' + ATE + ',0)),"")']);
    return f;
  };

  if (!ss.getSheetByName('Professores')) {
    const sh = ss.insertSheet('Professores');
    cabecalho(sh, ['ID', 'Nome', 'Contato', 'Cor (hex)', 'Ativo', 'Observações'], [12, 30, 22, 14, 10, 40]);
    lista(sh, 5, ['Sim', 'Não']);
  }
  if (!ss.getSheetByName('Escala')) {
    const sh = ss.insertSheet('Escala');
    cabecalho(sh, ['ID', 'ProfessorID', 'Dia', 'Início', 'Fim', 'Área (ou CursoID)', 'Observações', 'Professor', 'Curso'], [12, 14, 8, 10, 10, 20, 32, 26, 28]);
    sh.getRange(2, 4, ATE - 1, 2).setNumberFormat('@');
    lista(sh, 3, ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']);
    ref(sh, 2, 'Professores!A2:A' + ATE);
    sh.getRange(2, 8, ATE - 1, 1).setFormulas(busca('Professores', 'B', 'B'));
    sh.getRange(2, 9, ATE - 1, 1).setFormulas(busca('Cursos', 'B', 'F'));
  }
  garantirColunasNovas();
  Object.keys(ABAS_AUTO).forEach(function (n) { criarAba(n); });
  corrigirValidacoes();
  const escala = ss.getSheetByName('Escala');
  if (escala) {
    escala.getRange(2, 6, ATE - 1, 1).clearDataValidations();
    escala.getRange(1, 6).setValue('Área (ou CursoID)');
  }
  const cursos = ss.getSheetByName('Cursos');
  if (cursos && !String(cursos.getRange(1, 5).getValue()).trim()) {
    cursos.getRange(1, 4).copyTo(cursos.getRange(1, 5), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    cursos.getRange(1, 5).setValue('Grupo (legenda)');
    cursos.setColumnWidth(5, 170);
  }
  Logger.log('Planilha atualizada. Agora crie uma nova versão da implantação (Implantar > Gerenciar implantações).');
}
