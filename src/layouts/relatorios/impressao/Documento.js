import React from "react";

import { DIAS_GRADE, INTERVALOS_GRADE, formatarData } from "utils/escola";
import estilos from "layouts/relatorios/impressao/estilos";
import { BarraH, GraficoColunas, GraficoLinhas } from "layouts/relatorios/impressao/graficos";

const fmt = (n) => (n === null || n === undefined ? "—" : String(Math.round(n * 10) / 10).replace(".", ","));
const faixa = (f) => f.replace(" - ", "–");
const LIMITE_LISTA = 20;

function Titulo({ texto, detalhe }) {
  return (
    <div className="titulo">
      <h2>{texto}</h2>
      {detalhe && <span>{detalhe}</span>}
    </div>
  );
}

function Cmp({ atual, anterior, sufixo = "", melhorSeMenor = false }) {
  if (atual === null || atual === undefined || anterior === null || anterior === undefined) return null;
  const dif = atual - anterior;
  if (Math.abs(dif) < 0.05) return <div className="cmp neutro">→ igual ao período anterior</div>;
  const sobe = dif > 0;
  const bom = melhorSeMenor ? !sobe : sobe;
  return (
    <div className={`cmp ${bom ? "bom" : "ruim"}`}>
      {sobe ? "↑" : "↓"} {fmt(Math.abs(dif))}
      {sufixo} {sobe ? "a mais" : "a menos"} que no período anterior
    </div>
  );
}

function Kpi({ rotulo, valor, detalhe, cor, children }) {
  return (
    <div className="kpi" style={{ "--c": cor }}>
      <div className="rot">{rotulo}</div>
      <div className="val">{valor}</div>
      <div className="det">{detalhe}</div>
      {children}
    </div>
  );
}

function Tile({ rotulo, valor, detalhe }) {
  return (
    <div className="tile">
      <div className="rot">{rotulo}</div>
      <div className="val">{valor}</div>
      {detalhe && <div className="det">{detalhe}</div>}
    </div>
  );
}

function Tabela({ colunas, linhas, vazio }) {
  if (!linhas.length) return <div className="vazio">{vazio}</div>;
  return (
    <table>
      <thead>
        <tr>
          {colunas.map((c) => (
            <th key={c.rotulo} className={c.alinha}>
              {c.rotulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={i}>
            {l.map((v, j) => (
              <td key={j} className={colunas[j].alinha}>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const cor = (n, a, b) => (n >= a ? "#12805a" : n >= b ? "#b26a00" : "#c62828");

export default function Documento({ escola, periodoRotulo, intervalo, geradoEm, m, atual, anterior, evolucao, motivos, funil, concl, faltasDH, repos, ocupacao, expProf, mostrarProfessores, grupos }) {
  const mais = (lista) => (lista.length > LIMITE_LISTA ? `+ ${lista.length - LIMITE_LISTA} aluno(s) não listados` : "");
  const titulo = `Relatório Geral - ${escola} - ${periodoRotulo}`;
  // a permanência conta matrículas (um aluno em dois cursos entra duas vezes), então o total é a soma da própria caixa
  const totalPermanencia = Object.values(m.faixasPermanencia).reduce((s, q) => s + q, 0);

  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <title>{titulo}</title>
        <style dangerouslySetInnerHTML={{ __html: estilos(`${escola} · ${periodoRotulo}`) }} />
      </head>
      <body>
        <div className="topo">
          <div className="escola">{escola}</div>
          <h1>Relatório Geral &amp; Indicadores</h1>
          <div className="meta">
            <span>Período: {periodoRotulo}</span>
            {intervalo && <span>{intervalo}</span>}
            <span>Gerado em {geradoEm}</span>
          </div>
        </div>

        {/* 1. resumo */}
        <section className="bloco">
          <Titulo texto="Resumo do período" />
          <div className="grade5">
            <Kpi rotulo="Alunos ativos" valor={m.alunosAtivos} detalhe={`${m.alunosInativos} saíram · ${m.alunosConcluidos || 0} formados`} cor="#1d7fb8">
              {anterior && (
                <div className={`cmp ${atual.saldo > 0 ? "bom" : atual.saldo < 0 ? "ruim" : "neutro"}`}>
                  {atual.saldo > 0 ? "↑" : atual.saldo < 0 ? "↓" : "→"} saldo {atual.saldo > 0 ? "+" : ""}
                  {atual.saldo} ({atual.novos} novos, {atual.saidas} saídas)
                </div>
              )}
            </Kpi>
            <Kpi rotulo="Permanência média" valor={`${fmt(m.permanenciaMediaMeses)} meses`} detalhe="Tempo médio de casa" cor="#7b4fd1" />
            <Kpi rotulo="Taxa de retenção" valor={`${m.taxaRetencao}%`} detalhe={`Evasão de ${m.taxaEvasao}% no período`} cor="#12805a">
              {anterior && <Cmp atual={atual.saidas} anterior={anterior.saidas} sufixo=" saída(s)" melhorSeMenor />}
            </Kpi>
            <Kpi rotulo="Frequência média" valor={`${m.taxaPresenca}%`} detalhe={`${m.totalPresencas} presenças / ${m.totalFaltas} faltas`} cor="#2f9e6e">
              {anterior && <Cmp atual={atual.frequencia} anterior={anterior.frequencia} sufixo=" pp" />}
            </Kpi>
            <Kpi rotulo="Conversão exp." valor={`${m.taxaConversaoExp}%`} detalhe={`${m.matriculadosExp} de ${m.expRealizadas} realizadas (${m.totalExp} marcadas)`} cor="#c98200">
              {anterior && <Cmp atual={atual.conversaoExp} anterior={anterior.conversaoExp} sufixo=" pp" />}
            </Kpi>
          </div>
        </section>

        <section className="bloco">
          <div className="secao">
            <h1>Alunos</h1>
            <p>Evolução, motivos de saída e perfil dos alunos ativos</p>
          </div>

          <Titulo texto="Evolução de alunos" detalhe={evolucao.descricao} />
          <GraficoLinhas
            pontos={evolucao.pontos}
            series={[
              { chave: "novos", cor: "#12805a" },
              { chave: "saidas", cor: "#c62828" },
              { chave: "saldo", cor: "#1d7fb8", tracejado: true },
            ]}
          />
          <div className="legenda">
            <span>
              <i style={{ background: "#12805a" }} />
              Novos alunos ({evolucao.pontos.reduce((s, p) => s + p.novos, 0)})
            </span>
            <span>
              <i style={{ background: "#c62828" }} />
              Saídas ({evolucao.pontos.reduce((s, p) => s + p.saidas, 0)})
            </span>
            <span>
              <i style={{ background: "#1d7fb8" }} />
              Saldo ({evolucao.pontos.reduce((s, p) => s + p.saldo, 0)})
            </span>
          </div>
        </section>

        <section className="bloco">
          <Titulo texto="Saídas por motivo" detalhe={`${motivos.total} saída(s)`} />
          {motivos.lista.length === 0 ? (
            <div className="vazio">Nenhuma saída registrada no período.</div>
          ) : (
            motivos.lista.slice(0, 8).map((x, i) => <BarraH key={x.motivo} rotulo={x.motivo} valor={x.total} total={motivos.total} cor={["#c62828", "#e0702d", "#d9a21b", "#7b4fd1", "#1d7fb8", "#12805a", "#c2478f", "#6b7487"][i % 8]} />)
          )}
        </section>

        {/* 3. perfil */}
        <section className="bloco">
          <Titulo texto="Perfil dos alunos ativos" />
          <div className="grade3">
            <div className="caixa">
              <h3>Faixa etária</h3>
              {Object.entries(m.faixasEtarias).map(([f, q]) => (
                <BarraH key={f} rotulo={f} valor={q} total={m.alunosAtivos} cor="#1d7fb8" />
              ))}
            </div>
            <div className="caixa">
              <h3>Gênero</h3>
              <BarraH rotulo="Meninos" valor={m.distribuicaoGenero.meninos} total={m.alunosAtivos} cor="#1d7fb8" />
              <BarraH rotulo="Meninas" valor={m.distribuicaoGenero.meninas} total={m.alunosAtivos} cor="#c2478f" />
              <BarraH rotulo="Não informado" valor={m.distribuicaoGenero.naoInformado} total={m.alunosAtivos} cor="#8a92a3" />
            </div>
            <div className="caixa">
              <h3>Tempo de permanência (matrículas ativas)</h3>
              {Object.entries(m.faixasPermanencia).map(([f, q]) => (
                <BarraH key={f} rotulo={f} valor={q} total={totalPermanencia} cor="#7b4fd1" />
              ))}
            </div>
          </div>
        </section>


        {/* 4. faltas e reposições */}
        <section className="bloco">
          <div className="secao">
            <h1>Frequência e grade de horários</h1>
            <p>Onde estão as faltas, o que acontece depois delas e como a grade está ocupada</p>
          </div>

          <Titulo texto="Faltas por dia e horário" detalhe="faltas / aulas registradas" />
          {faltasDH.total === 0 ? (
            <div className="vazio">Nenhuma presença ou falta registrada no período.</div>
          ) : (
            <>
              <table className="calor">
                <thead>
                  <tr>
                    <th>Horário</th>
                    {DIAS_GRADE.map((d) => (
                      <th key={d} className="c">
                        {d}
                      </th>
                    ))}
                    <th className="c">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {INTERVALOS_GRADE.map((f, i) => (
                    <tr key={f}>
                      <td>{faixa(f)}</td>
                      {DIAS_GRADE.map((d) => {
                        const c = faltasDH.celulas[d][f];
                        const a = c.total >= faltasDH.minimo ? 0.12 + Math.min(1, c.faltas / c.total / 0.4) * 0.65 : 0.05;
                        return (
                          <td key={d} className="cel" style={{ background: c.total ? `rgba(214,64,69,${a})` : "#f4f5f8" }}>
                            {c.total ? `${c.faltas}/${c.total}` : "—"}
                          </td>
                        );
                      })}
                      <td className="c">
                        <b>{faltasDH.faixas[i].total ? `${faltasDH.faixas[i].pct}%` : "—"}</b>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <b>Total</b>
                    </td>
                    {faltasDH.dias.map((d) => (
                      <td key={d.dia} className="c">
                        <b>{d.total ? `${d.pct}%` : "—"}</b>
                      </td>
                    ))}
                    <td />
                  </tr>
                </tbody>
              </table>
              <p className="nota">
                {faltasDH.piorDia && `Pior dia: ${faltasDH.piorDia.dia} (${faltasDH.piorDia.pct}% de faltas). `}
                {faltasDH.piorFaixa && `Pior horário: ${faixa(faltasDH.piorFaixa.faixa)} (${faltasDH.piorFaixa.pct}%). `}
                {faltasDH.piorCelula && `Maior concentração: ${faltasDH.piorCelula.dia} ${faixa(faltasDH.piorCelula.faixa)} (${faltasDH.piorCelula.faltas} de ${faltasDH.piorCelula.total} aulas). `}
                Só entram nas conclusões dias e horários com {faltasDH.minimo} aulas ou mais.
              </p>
            </>
          )}
        </section>

        <section className="bloco">
          <Titulo texto="Reposições" detalhe="o que acontece depois de cada falta" />
          {repos.faltas === 0 ? (
            <div className="vazio">Nenhuma falta registrada no período.</div>
          ) : (
            <>
              <div className="tiles">
                <Tile rotulo="Faltas" valor={repos.faltas} />
                <Tile rotulo="Realizadas" valor={repos.realizadas} />
                <Tile rotulo="Agendadas" valor={repos.agendadas} detalhe={repos.vencidas ? `${repos.vencidas} com data vencida` : ""} />
                <Tile rotulo="Sem reposição" valor={repos.semReposicao.length} />
                <Tile rotulo="Tempo médio" valor={repos.tempoMedioDias !== null ? `${fmt(repos.tempoMedioDias)} dias` : "—"} detalhe="da falta à reposição" />
              </div>
              <p className="nota">{repos.taxa}% das faltas já têm reposição realizada ou agendada.</p>
              {repos.semReposicao.length > 0 && (
                <Tabela
                  colunas={[{ rotulo: "Faltas sem reposição (as mais antigas)" }, { rotulo: "Curso" }, { rotulo: "Data", alinha: "c" }, { rotulo: "Há", alinha: "d" }]}
                  linhas={repos.semReposicao.slice(0, 6).map((x) => [x.nome, x.curso, formatarData(x.data), `${x.diasDesde} dia(s)`])}
                  vazio=""
                />
              )}
            </>
          )}
        </section>

        {/* 5. ocupação */}
        <section className="bloco">
          <Titulo texto="Ocupação da grade" detalhe="alunos ativos por dia e horário (aulas semanais)" />
          {ocupacao.totalAlunos === 0 ? (
            <div className="vazio">Nenhuma matrícula ativa com dia e horário.</div>
          ) : (
            <>
              <table className="calor">
                <thead>
                  <tr>
                    <th>Horário</th>
                    {DIAS_GRADE.map((d) => (
                      <th key={d} className="c">
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {INTERVALOS_GRADE.map((f) => (
                    <tr key={f}>
                      <td>{faixa(f)}</td>
                      {DIAS_GRADE.map((d) => {
                        const c = ocupacao.celulas[d][f];
                        return (
                          <td key={d} className="cel" style={{ background: c.alunos ? `rgba(29,127,184,${0.14 + (c.alunos / ocupacao.maximo) * 0.6})` : "#f4f5f8", outline: c.alunos === 0 && c.professores > 0 ? "1px dashed #d9a21b" : "none" }}>
                            {c.alunos || "—"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="nota">
                {ocupacao.vazias.length} de {ocupacao.faixasTotal} faixas sem alunos
                {ocupacao.temEscala ? `, ${ocupacao.ociosas.length} delas com professor na escala (borda tracejada)` : ""}.
                {ocupacao.maisCheias.length > 0 && ` Mais cheias: ${ocupacao.maisCheias.map((x) => `${x.dia} ${faixa(x.faixa)} (${x.alunos})`).join(", ")}.`}
              </p>
            </>
          )}
        </section>

        <section className="bloco">
          <div className="secao">
            <h1>Aulas experimentais</h1>
            <p>Funil de conversão e resultado de cada professor</p>
          </div>

          <Titulo texto="Funil das experimentais" />
          {funil.marcadas === 0 ? (
            <div className="vazio">Nenhuma aula experimental marcada no período.</div>
          ) : (
            <>
              <BarraH rotulo="Marcadas" valor={funil.marcadas} total={funil.marcadas} cor="#d9a21b" />
              <BarraH rotulo="Compareceram" valor={funil.compareceram} total={funil.marcadas} cor="#1d7fb8" />
              <BarraH rotulo="Viraram matrícula" valor={funil.matriculados} total={funil.marcadas} cor="#12805a" />
              <p className="nota">
                Comparecimento de {funil.taxaComparecimento}% · de quem compareceu, {funil.taxaConversao}% se matriculou.
              </p>
              {funil.motivos.map((g) => (
                <div key={g.chave}>
                  <span className="chip" style={{ background: `${g.cor}26`, color: "#14181f" }}>
                    {g.rotulo}: {g.itens.length}
                  </span>
                  <div className="nota">{g.itens.slice(0, 6).map((it) => it.nome).join(", ")}{g.itens.length > 6 ? ` e mais ${g.itens.length - 6}` : ""}</div>
                </div>
              ))}
            </>
          )}
        </section>

        {mostrarProfessores && (
          <>
        <section className="bloco longo">
          <Titulo texto="Experimentais por professor" detalhe="aulas feitas e quantas viraram matrícula" />
          {expProf.lista.length === 0 ? (
            <div className="vazio">Nenhuma aula experimental no período.</div>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Professor</th>
                    <th className="c">Marcadas</th>
                    <th className="c">Feitas</th>
                    <th className="c">Convertidas</th>
                    <th className="c">Conversão</th>
                  </tr>
                </thead>
                <tbody>
                  {expProf.lista.map((g) => (
                    <tr key={g.professorId || "sem"}>
                      <td>
                        <i className="ponto" style={{ background: /^#[0-9a-fA-F]{6}$/.test(g.cor || "") ? g.cor : "#8a92a3" }} />
                        {g.nome}
                      </td>
                      <td className="c">{g.marcadas}</td>
                      <td className="c">{g.feitas}</td>
                      <td className="c">{g.convertidas}</td>
                      <td className="c">
                        <b style={{ color: g.taxa === null ? "#7a8294" : cor(g.taxa, 50, 25) }}>{g.taxa === null ? "—" : `${g.taxa}%`}</b>
                      </td>
                    </tr>
                  ))}
                  <tr className="grupo">
                    <td>Total</td>
                    <td className="c">{expProf.total.marcadas}</td>
                    <td className="c">{expProf.total.feitas}</td>
                    <td className="c">{expProf.total.convertidas}</td>
                    <td className="c">{expProf.total.taxa === null ? "—" : `${expProf.total.taxa}%`}</td>
                  </tr>
                </tbody>
              </table>
              {expProf.lista.map((g) => (
                <div className="caixa" key={`d-${g.professorId || "sem"}`} style={{ marginTop: 8 }}>
                  <h3>
                    {g.nome} · {g.marcadas} aluno(s): {g.feitas} compareceram, {g.convertidas} se matricularam
                  </h3>
                  <Tabela
                    colunas={[{ rotulo: "Aluno" }, { rotulo: "Curso" }, { rotulo: "Experimental", alinha: "c" }, { rotulo: "Resultado" }]}
                    linhas={g.alunos.map((al) => [al.nome, al.curso, formatarData(al.data), `${al.rotulo}${al.detalhe ? ` ${al.detalhe}` : ""}${al.obs ? ` · “${al.obs}”` : ""}`])}
                    vazio=""
                  />
                </div>
              ))}
            </>
          )}
        </section>

          </>
        )}
        {/* 6. conclusões */}
        <section className="bloco">
          <Titulo texto="Conclusões e certificados" detalhe={`cursos concluídos ${evolucao.descricao}`} />
          <div className="tiles">
            <Tile rotulo="Concluídos no período" valor={concl.concluidosNoPeriodo} />
            <Tile rotulo="Certificados emitidos" valor={concl.emitidosNoPeriodo} detalhe={concl.tempoMedioEmissao !== null ? `em média ${fmt(concl.tempoMedioEmissao)} dia(s) após concluir` : ""} />
            <Tile rotulo="Pendentes" valor={concl.pendentes.length} />
          </div>
          <GraficoColunas pontos={evolucao.pontos} chave="concluidos" largura={680} altura={120} />
          {concl.pendentes.length > 0 && (
            <Tabela
              colunas={[{ rotulo: "Certificados pendentes (os mais antigos)" }, { rotulo: "Curso" }, { rotulo: "Concluído em", alinha: "c" }, { rotulo: "Espera", alinha: "d" }]}
              linhas={concl.pendentes.slice(0, 8).map((p) => [p.aluno, p.curso, formatarData(p.concluidoEm), `${p.diasEspera} dia(s)`])}
              vazio=""
            />
          )}
        </section>

        {/* 8. risco */}
        <section className="bloco longo">
          <Titulo texto="Alunos em risco de evasão" detalhe="ativos com faltas seguidas sem reposição" />
          <Tabela
            colunas={[{ rotulo: "Aluno" }, { rotulo: "Curso" }, { rotulo: "Faltas", alinha: "c" }, { rotulo: "Última falta", alinha: "c" }, { rotulo: "Contato" }]}
            linhas={m.alunosRisco.map((a) => [a.nome, a.curso, a.faltas, a.ultimaFalta ? formatarData(a.ultimaFalta) : "—", a.contato || "—"])}
            vazio="Nenhum aluno em risco no momento."
          />
        </section>


        {/* anexos */}
        <section className="bloco longo">
          <div className="secao">
            <h1>Movimentações</h1>
            <p>Alunos que saíram e que concluíram o curso</p>
          </div>

          <Titulo texto="Alunos que saíram e que concluíram" detalhe="com contato para acompanhamento" />
          <div className="caixa" style={{ marginBottom: 8 }}>
            <h3>Alunos que saíram ({m.listaEvadidos.length})</h3>
            <Tabela colunas={[{ rotulo: "Aluno" }, { rotulo: "Curso" }, { rotulo: "Início", alinha: "c" }, { rotulo: "Contato" }]} linhas={m.listaEvadidos.slice(0, LIMITE_LISTA).map((a) => [a.nome, a.curso, a.dataInicio ? formatarData(a.dataInicio) : "—", a.contato || "—"])} vazio="Nenhum aluno saiu." />
            {mais(m.listaEvadidos) && <p className="nota">{mais(m.listaEvadidos)}</p>}
          </div>
          <div className="caixa" style={{ marginBottom: 8 }}>
            <h3>Alunos que concluíram o curso ({m.listaConcluidos.length})</h3>
            <Tabela colunas={[{ rotulo: "Aluno" }, { rotulo: "Curso" }, { rotulo: "Conclusão", alinha: "c" }, { rotulo: "Contato" }]} linhas={m.listaConcluidos.slice(0, LIMITE_LISTA).map((a) => [a.nome, a.curso, a.dataConclusao ? formatarData(a.dataConclusao) : "—", a.contato || "—"])} vazio="Nenhum aluno concluiu curso." />
            {mais(m.listaConcluidos) && <p className="nota">{mais(m.listaConcluidos)}</p>}
          </div>
        </section>

        {/* 9. performance por curso */}
        <section className="bloco">
          <Titulo texto="Performance por curso" detalhe="agrupada por tipo de curso" />
          <table>
            <thead>
              <tr>
                <th>Curso</th>
                <th className="c">Alunos ativos</th>
                <th className="c">Frequência</th>
                <th className="c">Média de notas</th>
                <th className="c">Módulos concluídos</th>
              </tr>
            </thead>
            <tbody>
              {grupos.flatMap((g) => [
                <tr key={`g-${g.grupo}`} className="grupo">
                  <td>{g.grupo}</td>
                  <td className="c">{g.alunosAtivos}</td>
                  <td className="c">{g.frequencia}%</td>
                  <td className="c">{g.mediaNota !== null ? `${fmt(g.mediaNota)} / 10` : "—"}</td>
                  <td className="c">{g.modulosConcluidos}</td>
                </tr>,
                ...g.cursos.map((c) => (
                  <tr key={c.cursoId}>
                    <td>
                      <i className="ponto" style={{ background: c.cor }} />
                      {c.nome}
                    </td>
                    <td className="c">{c.alunosAtivos}</td>
                    <td className="c">
                      <b style={{ color: cor(c.frequencia, 85, 70) }}>{c.frequencia}%</b>
                    </td>
                    <td className="c">{c.mediaNota !== null ? `${fmt(c.mediaNota)} / 10` : "—"}</td>
                    <td className="c">{c.modulosConcluidos}</td>
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </section>
      </body>
    </html>
  );
}
