import { useMemo, useState } from "react";
import { useHistory, useParams } from "react-router-dom";

import PageLayout from "examples/LayoutContainers/PageLayout";

import { useEscola } from "context/escola";
import themeConfig from "themeConfig";
import { DIAS_LONGOS, avaliacoesAnuaisDoAluno, descricaoModulo, ehFalta, ehPresenca, faseDoModulo, formatarData, formatarNota, hojeIso, indexarAulas, resumoAluno, rotuloSituacao } from "utils/escola";

// Estilos de impressão: a folha vira a página inteira e os botões somem
const CSS_IMPRESSAO = `
  @page { size: A4; margin: 14mm; }
  @media print {
    html, body { background: #ffffff !important; }
    .no-print { display: none !important; }
    .folha-boletim { box-shadow: none !important; margin: 0 !important; padding: 0 !important; max-width: none !important; border-radius: 0 !important; }
    .bloco-boletim { break-inside: avoid; }
  }
`;

const cor = themeConfig.primary || "#e3242b";
const cinza = "#555555";

const Titulo = ({ children }) => (
  <h3 style={{ margin: "22px 0 8px", fontSize: 15, color: cor, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `2px solid ${cor}`, paddingBottom: 4 }}>{children}</h3>
);

const Info = ({ rotulo, valor }) => (
  <div style={{ minWidth: 130 }}>
    <div style={{ fontSize: 11, color: cinza, textTransform: "uppercase" }}>{rotulo}</div>
    <div style={{ fontSize: 16, fontWeight: 700 }}>{valor}</div>
  </div>
);

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

// Avaliação de desempenho anual (pontos fortes, a desenvolver e parecer)
function BlocoAvaliacaoAnual({ aval, profs }) {
  const nota = aval.nota !== "" && aval.nota !== null && aval.nota !== undefined ? ` · nota ${String(aval.nota).replace(".", ",")}` : "";
  const secao = (rotulo, texto) =>
    texto ? (
      <div style={{ marginTop: 8 }}>
        <div style={{ fontSize: 11, color: cinza, textTransform: "uppercase" }}>{rotulo}</div>
        <div style={{ fontSize: 13 }}>{texto}</div>
      </div>
    ) : null;
  return (
    <div className="bloco-boletim" style={{ marginBottom: 10, padding: "10px 14px", border: `1px solid ${cor}`, borderRadius: 8 }}>
      <div style={{ fontSize: 11, color: cinza, textTransform: "uppercase" }}>
        Avaliação de desempenho anual {String(aval.data).slice(0, 4)} · {formatarData(aval.data)}
        {aval.professorId && profs[aval.professorId] ? ` · ${profs[aval.professorId].nome}` : ""}
      </div>
      <div style={{ fontSize: 17, fontWeight: 700 }}>
        {aval.conceito}
        {nota}
      </div>
      {secao("Pontos fortes", aval.pontosFortes)}
      {secao("A desenvolver", aval.aDesenvolver)}
      {secao("Parecer do ano", aval.comentario)}
    </div>
  );
}

function Boletim() {
  const { id } = useParams();
  const history = useHistory();
  const { dados, recursos } = useEscola();
  const aluno = dados.alunos.find((a) => a.id === id);
  const idx = useMemo(() => indexarAulas(dados), [dados]);
  const r = useMemo(() => (aluno ? resumoAluno(dados, id, idx) : null), [dados, id, idx, aluno]);
  // "ano": só as aulas e módulos do ano escolhido, para acompanhar a avaliação anual; "completo": todo o histórico do aluno
  const [modo, setModo] = useState("ano");
  const anoAtual = hojeIso().slice(0, 4);
  const [ano, setAno] = useState(anoAtual);
  const anosDisponiveis = useMemo(() => {
    const set = new Set([anoAtual]);
    (r ? r.aulas : []).forEach((a) => a.data && set.add(String(a.data).slice(0, 4)));
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [r, anoAtual]);
  const doAno = modo === "ano";
  const aulasDoAno = useMemo(() => (r ? r.aulas.filter((a) => String(a.data || "").slice(0, 4) === ano) : []), [r, ano]);
  const freqAno = useMemo(() => {
    const meses = Array.from({ length: 12 }, () => ({ presencas: 0, faltas: 0 }));
    let presencas = 0;
    let faltas = 0;
    aulasDoAno.forEach((a) => {
      const m = Number(String(a.data).slice(5, 7)) - 1;
      if (ehPresenca(a.status)) {
        presencas += 1;
        meses[m].presencas += 1;
      } else if (ehFalta(a.status)) {
        faltas += 1;
        meses[m].faltas += 1;
      }
    });
    return { meses, presencas, faltas, pct: presencas + faltas ? presencas / (presencas + faltas) : null };
  }, [aulasDoAno]);

  if (!aluno) {
    return (
      <PageLayout>
        <div style={{ padding: 32, color: "#fff", fontFamily: "Arial, sans-serif" }}>
          Aluno não encontrado.{" "}
          <button type="button" onClick={() => history.push("/alunos")}>
            Voltar
          </button>
        </div>
      </PageLayout>
    );
  }

  const profs = dados.professores.reduce((m, p) => ({ ...m, [p.id]: p }), {});
  const cursosPorId = dados.cursos.reduce((m, c) => ({ ...m, [c.id]: c }), {});
  const matriculas = r.matriculas.filter((x) => x.matricula.status !== "Experimental");
  const observacoes = (doAno ? aulasDoAno : r.aulas)
    .filter((a) => a.obs && String(a.obs).trim())
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    .slice(0, 8)
    .map((a) => ({ ...a, curso: (cursosPorId[(dados.matriculas.find((m) => m.id === a.matriculaId) || {}).cursoId] || {}).nome || "" }));
  const escola = (dados.config && dados.config.nomeEscola) || "Escola";
  const avaliacoesAnuais = recursos.avaliacoes ? avaliacoesAnuaisDoAluno(dados, id).filter((a) => !doAno || String(a.data).slice(0, 4) === ano) : [];
  const botaoModo = (valor, rotulo) => (
    <button
      type="button"
      onClick={() => setModo(valor)}
      style={{ padding: "10px 16px", borderRadius: 10, border: modo === valor ? "none" : "1px solid #888", background: modo === valor ? cor : "transparent", color: "#fff", cursor: "pointer", fontSize: 14, fontWeight: modo === valor ? 700 : 400 }}
    >
      {rotulo}
    </button>
  );

  return (
    <PageLayout>
      <style>{CSS_IMPRESSAO}</style>
      <div className="no-print" style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", padding: "20px 16px 0", fontFamily: "Arial, sans-serif" }}>
        <button type="button" onClick={() => history.push(`/alunos/${id}`)} style={{ padding: "10px 18px", borderRadius: 10, border: "1px solid #888", background: "transparent", color: "#fff", cursor: "pointer", fontSize: 14 }}>
          Voltar para a ficha
        </button>
        {botaoModo("ano", "Boletim do ano")}
        {botaoModo("completo", "Relatório completo")}
        {doAno && (
          <select value={ano} onChange={(e) => setAno(e.target.value)} aria-label="Ano do boletim" style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #888", background: "transparent", color: "#fff", fontSize: 14 }}>
            {anosDisponiveis.map((a) => (
              <option key={a} value={a} style={{ color: "#111" }}>
                {a}
              </option>
            ))}
          </select>
        )}
        <button type="button" onClick={() => window.print()} style={{ padding: "10px 18px", borderRadius: 10, border: "none", background: cor, color: "#fff", cursor: "pointer", fontSize: 14, fontWeight: 700 }}>
          Imprimir / salvar PDF
        </button>
      </div>

      <div className="folha-boletim" style={{ background: "#ffffff", color: "#111111", maxWidth: 820, margin: "16px auto 40px", padding: "34px 38px", borderRadius: 12, boxShadow: "0 10px 40px rgba(0,0,0,0.4)", fontFamily: "Arial, Helvetica, sans-serif", lineHeight: 1.45 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 8, borderBottom: `4px solid ${cor}`, paddingBottom: 10 }}>
          <div>
            <div style={{ fontSize: 13, color: cinza, textTransform: "uppercase", letterSpacing: "0.08em" }}>{escola}</div>
            <h1 style={{ margin: "2px 0 0", fontSize: 26 }}>{doAno ? `Boletim do aluno · ${ano}` : "Relatório completo do aluno"}</h1>
          </div>
          <div style={{ fontSize: 12, color: cinza }}>Emitido em {formatarData(hojeIso())}</div>
        </div>

        <div className="bloco-boletim" style={{ marginTop: 16 }}>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{aluno.nome}</div>
          <div style={{ fontSize: 13, color: cinza }}>{[aluno.responsavel && `Responsável: ${aluno.responsavel}`, aluno.contato].filter(Boolean).join(" · ")}</div>
        </div>

        {avaliacoesAnuais.length > 0 && (
          <>
            <Titulo>{doAno ? `Avaliação de desempenho anual ${ano}` : "Avaliações de desempenho anual"}</Titulo>
            {avaliacoesAnuais.map((a) => (
              <BlocoAvaliacaoAnual key={a.id} aval={a} profs={profs} />
            ))}
          </>
        )}
        {doAno && recursos.avaliacoes && avaliacoesAnuais.length === 0 && (
          <p style={{ color: cinza, fontSize: 13, margin: "14px 0 0" }}>Avaliação de desempenho anual de {ano} ainda não registrada.</p>
        )}

        <Titulo>{doAno ? `Resumo de frequência em ${ano}` : "Resumo de frequência"}</Titulo>
        <div className="bloco-boletim" style={{ display: "flex", flexWrap: "wrap", gap: 22 }}>
          {doAno ? (
            <>
              <Info rotulo="Presença" valor={freqAno.pct === null ? "—" : `${Math.round(freqAno.pct * 100)}%`} />
              <Info rotulo="Presenças" valor={freqAno.presencas} />
              <Info rotulo="Faltas" valor={freqAno.faltas} />
            </>
          ) : (
            <>
              <Info rotulo="Presença" valor={r.pctPresenca === null ? "—" : `${Math.round(r.pctPresenca * 100)}%`} />
              <Info rotulo="Presenças" valor={r.presencas} />
              <Info rotulo="Faltas" valor={r.faltas} />
            </>
          )}
          <Info rotulo="Reposições pendentes" valor={r.reposicoesPendentes} />
          {recursos.pontos && <Info rotulo="BuddyCoins (saldo)" valor={r.saldo} />}
        </div>

        {doAno && freqAno.presencas + freqAno.faltas > 0 && (
          <div className="bloco-boletim">
            <Titulo>Aulas de {ano}, mês a mês</Titulo>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#f2f2f2", textAlign: "left" }}>
                  <th style={{ padding: "6px 8px" }}>Mês</th>
                  <th style={{ padding: "6px 8px", textAlign: "center" }}>Aulas registradas</th>
                  <th style={{ padding: "6px 8px", textAlign: "center" }}>Presenças</th>
                  <th style={{ padding: "6px 8px", textAlign: "center" }}>Faltas</th>
                  <th style={{ padding: "6px 8px", textAlign: "right" }}>Presença</th>
                </tr>
              </thead>
              <tbody>
                {freqAno.meses.map((m, i) => {
                  const total = m.presencas + m.faltas;
                  if (!total) return null;
                  return (
                    <tr key={MESES[i]} style={{ borderBottom: "1px solid #e5e5e5" }}>
                      <td style={{ padding: "5px 8px" }}>{MESES[i]}</td>
                      <td style={{ padding: "5px 8px", textAlign: "center" }}>{total}</td>
                      <td style={{ padding: "5px 8px", textAlign: "center" }}>{m.presencas}</td>
                      <td style={{ padding: "5px 8px", textAlign: "center" }}>{m.faltas}</td>
                      <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 700 }}>{Math.round((m.presencas / total) * 100)}%</td>
                    </tr>
                  );
                })}
                <tr style={{ background: "#fafafa", fontWeight: 700 }}>
                  <td style={{ padding: "6px 8px" }}>Total do ano</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>{freqAno.presencas + freqAno.faltas}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>{freqAno.presencas}</td>
                  <td style={{ padding: "6px 8px", textAlign: "center" }}>{freqAno.faltas}</td>
                  <td style={{ padding: "6px 8px", textAlign: "right" }}>{freqAno.pct === null ? "—" : `${Math.round(freqAno.pct * 100)}%`}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {doAno && freqAno.presencas + freqAno.faltas === 0 && <p style={{ color: cinza, fontSize: 13 }}>Nenhuma aula registrada em {ano}.</p>}

        {matriculas.length === 0 && <p style={{ color: cinza }}>Este aluno ainda não tem matrícula.</p>}

        {matriculas.map(({ matricula: m, curso, progresso }) => {
          const avalFinal = (dados.avaliacoes || []).find((a) => a.matriculaId === m.id && a.tipo === "Final");
          // no boletim do ano, a avaliação final só aparece se foi feita naquele ano
          const aval = avalFinal && (!doAno || String(avalFinal.data).slice(0, 4) === ano) ? avalFinal : null;
          const mods = progresso.itens.map((i) => i.modulo);
          // no boletim do ano: módulos concluídos no ano + o módulo em andamento
          const itensVisiveis = doAno ? progresso.itens.filter((i) => (i.estado === "concluido" && String(i.data || "").slice(0, 4) === ano) || i.estado === "atual") : progresso.itens;
          const anteriores = doAno ? progresso.itens.filter((i) => i.estado === "concluido" && String(i.data || "").slice(0, 4) !== ano).length : 0;
          return (
            <div key={m.id} className="bloco-boletim">
              <Titulo>{curso.nome}</Titulo>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 22, marginBottom: 10 }}>
                <Info rotulo="Situação" valor={rotuloSituacao(m.status)} />
                <Info rotulo="Aula" valor={`${DIAS_LONGOS[m.dia] || m.dia}, ${m.inicio}`} />
                <Info rotulo="Modalidade" valor={m.modalidade} />
                {m.dataInicio && <Info rotulo="Início" valor={formatarData(m.dataInicio)} />}
                <Info rotulo="Andamento" valor={`${progresso.concluidos} de ${progresso.total} módulos (${Math.round(progresso.pct * 100)}%)`} />
                {recursos.avaliacoes && progresso.media !== null && <Info rotulo="Média dos módulos" valor={formatarNota(progresso.media)} />}
              </div>
              {m.status === "Ativa" && progresso.atual && (
                <div style={{ fontSize: 14, marginBottom: 8 }}>
                  <b>Módulo atual:</b> {descricaoModulo(mods, progresso.atual.modulo)} · {progresso.atual.modulo.nome}
                </div>
              )}
              {doAno && itensVisiveis.length === 0 && <p style={{ color: cinza, fontSize: 13, margin: "4px 0" }}>Nenhum módulo concluído em {ano}.</p>}
              {itensVisiveis.length > 0 && (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#f2f2f2", textAlign: "left" }}>
                      <th style={{ padding: "6px 8px" }}>Módulo</th>
                      {progresso.itens.some((i) => faseDoModulo(i.modulo)) && <th style={{ padding: "6px 8px" }}>Fase</th>}
                      <th style={{ padding: "6px 8px" }}>Situação</th>
                      <th style={{ padding: "6px 8px" }}>Concluído em</th>
                      {recursos.avaliacoes && <th style={{ padding: "6px 8px", textAlign: "right" }}>Nota</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {itensVisiveis.map((i) => (
                      <tr key={i.modulo.id} style={{ borderBottom: "1px solid #e5e5e5" }}>
                        <td style={{ padding: "5px 8px" }}>
                          {i.modulo.ordem}. {i.modulo.nome}
                        </td>
                        {progresso.itens.some((x) => faseDoModulo(x.modulo)) && <td style={{ padding: "5px 8px" }}>{faseDoModulo(i.modulo) || "—"}</td>}
                        <td style={{ padding: "5px 8px" }}>{i.estado === "concluido" ? "Concluído" : i.estado === "atual" ? "Em andamento" : "A cursar"}</td>
                        <td style={{ padding: "5px 8px" }}>{i.data ? formatarData(i.data) : "—"}</td>
                        {recursos.avaliacoes && <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 700 }}>{formatarNota(i.nota)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {doAno && anteriores > 0 && <div style={{ fontSize: 12, color: cinza, marginTop: 4 }}>{anteriores} módulo(s) concluído(s) em anos anteriores não aparecem neste boletim (emita o relatório completo para ver todos).</div>}
              {recursos.avaliacoes && aval && (
                <div style={{ marginTop: 12, padding: "10px 14px", border: `1px solid ${cor}`, borderRadius: 8 }}>
                  <div style={{ fontSize: 11, color: cinza, textTransform: "uppercase" }}>Avaliação final · {formatarData(aval.data)}{aval.professorId && profs[aval.professorId] ? ` · ${profs[aval.professorId].nome}` : ""}</div>
                  <div style={{ fontSize: 17, fontWeight: 700 }}>
                    {aval.conceito}
                    {aval.nota !== "" && aval.nota !== null ? ` · nota ${String(aval.nota).replace(".", ",")}` : ""}
                  </div>
                  {aval.comentario && <div style={{ fontSize: 13, marginTop: 4 }}>{aval.comentario}</div>}
                </div>
              )}
            </div>
          );
        })}

        {observacoes.length > 0 && (
          <div className="bloco-boletim">
            <Titulo>Observações dos professores</Titulo>
            {observacoes.map((o) => (
              <div key={o.id} style={{ fontSize: 13, marginBottom: 6 }}>
                <b>{formatarData(o.data)}</b>
                {o.curso ? ` · ${o.curso}` : ""}: {o.obs}
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", gap: 40, marginTop: 56 }}>
          <div style={{ flex: 1, borderTop: "1px solid #111", paddingTop: 4, fontSize: 12, textAlign: "center" }}>Coordenação</div>
          <div style={{ flex: 1, borderTop: "1px solid #111", paddingTop: 4, fontSize: 12, textAlign: "center" }}>Responsável</div>
        </div>
      </div>
    </PageLayout>
  );
}

export default Boletim;
