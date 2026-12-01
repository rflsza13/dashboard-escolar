import { useMemo, useState } from "react";
import { useHistory } from "react-router-dom";

import Grid from "@mui/material/Grid";
import { Card } from "@mui/material";

import VuiBox from "components/VuiBox";
import VuiTypography from "components/VuiTypography";
import VuiButton from "components/VuiButton";
import VuiInput from "components/VuiInput";

import { IoCheckmarkCircleOutline, IoTimeOutline, IoCalendarOutline, IoCreateOutline, IoOpenOutline } from "react-icons/io5";

import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import BarraStatus from "layouts/shared/BarraStatus";
import AvaliacaoAnualDialog from "layouts/alunos/components/AvaliacaoAnualDialog";
import { useEscola } from "context/escola";
import {
  DIAS_GRADE,
  DIAS_LONGOS,
  avaliacaoAnualDoAluno,
  formatarData,
  hojeIso,
  janelaAvaliacaoAnual,
  siglaDia,
} from "utils/escola";

function agruparPorHorario(itens, diaFiltro) {
  if (diaFiltro === "Todos") return [{ horario: null, itens }];
  const grupos = {};
  itens.forEach((item) => {
    const matsDia = item.matsAtivas.filter((m) => m.dia === diaFiltro).sort((a, b) => (a.inicio || "").localeCompare(b.inicio || ""));
    const hora = (matsDia[0] && matsDia[0].inicio) || "Sem horário";
    if (!grupos[hora]) grupos[hora] = [];
    grupos[hora].push(item);
  });
  return Object.keys(grupos)
    .sort((a, b) => a.localeCompare(b))
    .map((horario) => ({ horario, itens: grupos[horario] }));
}

function AvaliacaoAnual() {
  const { dados, pode } = useEscola();
  const history = useHistory();
  const hoje = hojeIso();
  const janela = janelaAvaliacaoAnual(hoje);
  const diaHoje = siglaDia(hoje);

  const [diaFiltro, setDiaFiltro] = useState(() => (DIAS_GRADE.includes(diaHoje) ? diaHoje : "Todos"));
  const [busca, setBusca] = useState("");
  const [dlg, setDlg] = useState({ open: false, aluno: null, ancora: null, existente: null });

  const cursosMap = useMemo(() => (dados.cursos || []).reduce((o, c) => ({ ...o, [c.id]: c }), {}), [dados.cursos]);

  // Todos os alunos elegíveis (com ao menos 1 matrícula Ativa) + suas matrículas ativas e avaliação do ano
  const elegiveis = useMemo(() => {
    const matsPorAluno = {};
    (dados.matriculas || []).forEach((m) => {
      if (m.status !== "Ativa") return;
      if (!matsPorAluno[m.alunoId]) matsPorAluno[m.alunoId] = [];
      matsPorAluno[m.alunoId].push(m);
    });

    return (dados.alunos || [])
      .filter((a) => matsPorAluno[a.id] && matsPorAluno[a.id].length > 0)
      .map((aluno) => {
        const matsAtivas = matsPorAluno[aluno.id];
        const aval = avaliacaoAnualDoAluno(dados, aluno.id, janela.ano);
        const cursosNomes = [...new Set(matsAtivas.map((m) => (cursosMap[m.cursoId] || {}).nome).filter(Boolean))];
        return { aluno, matsAtivas, aval, cursosNomes };
      })
      .sort((a, b) => a.aluno.nome.localeCompare(b.aluno.nome, "pt-BR"));
  }, [dados, cursosMap, janela.ano]);

  // Contagem de pendentes por dia da semana para mostrar nos botões da grade
  const pendentesPorDia = useMemo(() => {
    const counts = { Todos: 0 };
    DIAS_GRADE.forEach((d) => {
      counts[d] = 0;
    });
    elegiveis.forEach(({ matsAtivas, aval }) => {
      if (aval) return;
      counts.Todos += 1;
      const diasUnicos = new Set(matsAtivas.map((m) => m.dia).filter((d) => DIAS_GRADE.includes(d)));
      diasUnicos.forEach((d) => {
        counts[d] += 1;
      });
    });
    return counts;
  }, [elegiveis]);

  // Filtrados pelo dia selecionado e pela busca
  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return elegiveis.filter(({ aluno, matsAtivas, cursosNomes }) => {
      if (diaFiltro !== "Todos" && !matsAtivas.some((m) => m.dia === diaFiltro)) return false;
      if (q) {
        const texto = `${aluno.nome} ${cursosNomes.join(" ")}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [elegiveis, diaFiltro, busca]);

  const pendentes = useMemo(() => filtrados.filter((x) => !x.aval), [filtrados]);
  const feitos = useMemo(() => filtrados.filter((x) => !!x.aval), [filtrados]);

  const gruposPendentes = useMemo(() => agruparPorHorario(pendentes, diaFiltro), [pendentes, diaFiltro]);
  const gruposFeitos = useMemo(() => agruparPorHorario(feitos, diaFiltro), [feitos, diaFiltro]);

  const totalGeral = elegiveis.length;
  const totalFeitosGeral = elegiveis.filter((x) => !!x.aval).length;

  const abrirAvaliacao = (item) => {
    const matDia = diaFiltro !== "Todos" ? item.matsAtivas.find((m) => m.dia === diaFiltro) : null;
    const ancora = matDia || item.matsAtivas[0];
    setDlg({ open: true, aluno: item.aluno, ancora, existente: item.aval || null });
  };

  const renderHorarios = (matsAtivas) => {
    const lista = diaFiltro !== "Todos" ? matsAtivas.filter((m) => m.dia === diaFiltro) : matsAtivas;
    return lista
      .map((m) => {
        const cr = cursosMap[m.cursoId];
        const nomeCurso = cr ? cr.nome : "Curso";
        return `${nomeCurso} (${m.dia} ${m.inicio || "—"})`;
      })
      .join(" · ");
  };

  return (
    <DashboardLayout>
      <VuiBox py={3}>
        <BarraStatus />

        {/* Cabeçalho */}
        <VuiBox display="flex" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="16px" mb={3}>
          <VuiBox>
            <VuiTypography variant="h4" color="white" fontWeight="bold">
              Avaliação Anual {janela.ano}
            </VuiTypography>
            <VuiTypography variant="button" color="text" fontWeight="regular">
              Período aberto de {formatarData(janela.inicio)} a {formatarData(janela.fim)} · A avaliação entra no boletim do aluno.
            </VuiTypography>
          </VuiBox>

          <VuiBox display="flex" alignItems="center" gap="10px" flexWrap="wrap">
            <VuiTypography
              variant="caption"
              sx={{
                background: "rgba(255,181,71,0.16)",
                color: "#FFB547",
                px: 1.5,
                py: 0.6,
                borderRadius: "20px",
                fontWeight: "bold",
              }}
            >
              {totalGeral - totalFeitosGeral} pendente(s) no geral
            </VuiTypography>
            <VuiTypography
              variant="caption"
              sx={{
                background: "rgba(1,181,116,0.16)",
                color: "#01B574",
                px: 1.5,
                py: 0.6,
                borderRadius: "20px",
                fontWeight: "bold",
              }}
            >
              {totalFeitosGeral} de {totalGeral} feitas
            </VuiTypography>
          </VuiBox>
        </VuiBox>

        {/* Filtros por dia da semana (grade horária) e busca */}
        <Card sx={{ mb: 3 }}>
          <VuiBox display="flex" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap="14px">
            <VuiBox display="flex" flexWrap="wrap" alignItems="center" gap="8px">
              <VuiBox display="flex" alignItems="center" gap="6px" mr={0.5}>
                <IoCalendarOutline size="16px" color="#2CD9FF" />
                <VuiTypography variant="caption" color="text" fontWeight="bold" textTransform="uppercase">
                  Grade:
                </VuiTypography>
              </VuiBox>
              {DIAS_GRADE.map((d) => {
                const ativo = diaFiltro === d;
                const pend = pendentesPorDia[d] || 0;
                return (
                  <VuiButton
                    key={d}
                    size="small"
                    color="info"
                    variant={ativo ? "contained" : "outlined"}
                    onClick={() => setDiaFiltro(d)}
                    sx={{ borderRadius: "8px", px: 1.4, py: 0.6, fontSize: "12px", textTransform: "none", fontWeight: ativo ? 700 : 500 }}
                  >
                    {DIAS_LONGOS[d] || d}
                    {pend > 0 && (
                      <span
                        style={{
                          marginLeft: 6,
                          padding: "1px 6px",
                          borderRadius: "10px",
                          fontSize: "10px",
                          fontWeight: 700,
                          background: ativo ? "rgba(0,0,0,0.28)" : "rgba(255,181,71,0.2)",
                          color: ativo ? "#fff" : "#FFB547",
                        }}
                      >
                        {pend}
                      </span>
                    )}
                  </VuiButton>
                );
              })}
              <VuiButton
                size="small"
                color="info"
                variant={diaFiltro === "Todos" ? "contained" : "outlined"}
                onClick={() => setDiaFiltro("Todos")}
                sx={{ borderRadius: "8px", px: 1.5, py: 0.6, fontSize: "12px", textTransform: "none", fontWeight: diaFiltro === "Todos" ? 700 : 500 }}
              >
                Todos ({pendentesPorDia.Todos})
              </VuiButton>
            </VuiBox>

            <VuiBox sx={{ minWidth: { xs: "100%", sm: 240 } }}>
              <VuiInput placeholder="Buscar aluno ou curso…" value={busca} onChange={(e) => setBusca(e.target.value)} fullWidth />
            </VuiBox>
          </VuiBox>
        </Card>

        {/* Cards: Faltam avaliar vs Já avaliados */}
        <Grid container spacing={3}>
          {/* Card 1: Faltam avaliar */}
          <Grid item xs={12} lg={6}>
            <Card sx={{ height: "100%", borderLeft: "4px solid #FFB547", display: "flex", flexDirection: "column" }}>
              <VuiBox display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <VuiBox display="flex" alignItems="center" gap="10px">
                  <VuiBox sx={{ width: 34, height: 34, borderRadius: "8px", background: "rgba(255,181,71,0.16)", display: "flex", alignItems: "center", justifyContent: "center", color: "#FFB547" }}>
                    <IoTimeOutline size="18px" />
                  </VuiBox>
                  <VuiBox>
                    <VuiTypography variant="lg" color="white" fontWeight="bold">
                      Faltam avaliar
                    </VuiTypography>
                    <VuiTypography variant="caption" color="text" sx={{ display: "block" }}>
                      {diaFiltro === "Todos" ? "Todos os dias da semana" : `Alunos com aula na ${DIAS_LONGOS[diaFiltro] || diaFiltro}`}
                    </VuiTypography>
                  </VuiBox>
                </VuiBox>
                <VuiTypography variant="caption" sx={{ background: "rgba(255,181,71,0.16)", color: "#FFB547", px: 1.4, py: 0.4, borderRadius: "20px", fontWeight: "bold" }}>
                  {pendentes.length} pendente(s)
                </VuiTypography>
              </VuiBox>

              {pendentes.length === 0 ? (
                <VuiBox sx={{ textAlign: "center", py: 5 }}>
                  <IoCheckmarkCircleOutline color="#01B574" size="34px" />
                  <VuiTypography variant="button" color="white" fontWeight="medium" sx={{ display: "block", mt: 1 }}>
                    Nenhum aluno pendente neste filtro!
                  </VuiTypography>
                  <VuiTypography variant="caption" color="text">
                    Todos os alunos exibidos já possuem avaliação anual em {janela.ano}.
                  </VuiTypography>
                </VuiBox>
              ) : (
                <VuiBox sx={{ maxHeight: 560, overflowY: "auto", pr: 0.5 }}>
                  {gruposPendentes.map((g) => (
                    <VuiBox key={g.horario || "todos"} mb={2}>
                      {g.horario && (
                        <VuiTypography variant="caption" color="info" fontWeight="bold" sx={{ display: "block", mb: 1, fontSize: "12px", letterSpacing: "0.4px" }}>
                          Horário {g.horario} ({g.itens.length})
                        </VuiTypography>
                      )}
                      {g.itens.map((item) => (
                        <VuiBox
                          key={item.aluno.id}
                          display="flex"
                          justifyContent="space-between"
                          alignItems="center"
                          gap="10px"
                          sx={{
                            p: "10px 12px",
                            mb: "8px",
                            borderRadius: "10px",
                            background: "rgba(255,181,71,0.08)",
                            border: "1px solid rgba(255,181,71,0.18)",
                          }}
                        >
                          <VuiBox sx={{ minWidth: 0 }}>
                            <VuiTypography
                              variant="button"
                              color="white"
                              fontWeight="bold"
                              onClick={() => history.push(`/alunos/${item.aluno.id}`)}
                              sx={{ display: "block", cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                            >
                              {item.aluno.nome}
                            </VuiTypography>
                            <VuiTypography variant="caption" color="text" sx={{ display: "block" }}>
                              {renderHorarios(item.matsAtivas)}
                            </VuiTypography>
                          </VuiBox>
                          <VuiBox display="flex" alignItems="center" gap="6px" flexShrink={0}>
                            {pode.professor && (
                              <VuiButton
                                size="small"
                                color="warning"
                                variant="contained"
                                onClick={() => abrirAvaliacao(item)}
                                sx={{ textTransform: "none", fontSize: "11px", px: 1.5 }}
                              >
                                <IoCreateOutline size="14px" style={{ marginRight: 4 }} />
                                Avaliar
                              </VuiButton>
                            )}
                            <VuiButton
                              size="small"
                              color="info"
                              variant="text"
                              onClick={() => history.push(`/alunos/${item.aluno.id}`)}
                              sx={{ minWidth: "auto", p: "6px" }}
                              title="Abrir ficha do aluno"
                            >
                              <IoOpenOutline size="15px" />
                            </VuiButton>
                          </VuiBox>
                        </VuiBox>
                      ))}
                    </VuiBox>
                  ))}
                </VuiBox>
              )}
            </Card>
          </Grid>

          {/* Card 2: Já avaliados */}
          <Grid item xs={12} lg={6}>
            <Card sx={{ height: "100%", borderLeft: "4px solid #01B574", display: "flex", flexDirection: "column" }}>
              <VuiBox display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <VuiBox display="flex" alignItems="center" gap="10px">
                  <VuiBox sx={{ width: 34, height: 34, borderRadius: "8px", background: "rgba(1,181,116,0.16)", display: "flex", alignItems: "center", justifyContent: "center", color: "#01B574" }}>
                    <IoCheckmarkCircleOutline size="18px" />
                  </VuiBox>
                  <VuiBox>
                    <VuiTypography variant="lg" color="white" fontWeight="bold">
                      Já avaliados
                    </VuiTypography>
                    <VuiTypography variant="caption" color="text" sx={{ display: "block" }}>
                      {diaFiltro === "Todos" ? "Todos os dias da semana" : `Alunos com aula na ${DIAS_LONGOS[diaFiltro] || diaFiltro}`}
                    </VuiTypography>
                  </VuiBox>
                </VuiBox>
                <VuiTypography variant="caption" sx={{ background: "rgba(1,181,116,0.16)", color: "#01B574", px: 1.4, py: 0.4, borderRadius: "20px", fontWeight: "bold" }}>
                  {feitos.length} concluída(s)
                </VuiTypography>
              </VuiBox>

              {feitos.length === 0 ? (
                <VuiBox sx={{ textAlign: "center", py: 5 }}>
                  <VuiTypography variant="button" color="text">
                    Nenhuma avaliação anual registrada para este filtro ainda.
                  </VuiTypography>
                </VuiBox>
              ) : (
                <VuiBox sx={{ maxHeight: 560, overflowY: "auto", pr: 0.5 }}>
                  {gruposFeitos.map((g) => (
                    <VuiBox key={g.horario || "todos"} mb={2}>
                      {g.horario && (
                        <VuiTypography variant="caption" color="info" fontWeight="bold" sx={{ display: "block", mb: 1, fontSize: "12px", letterSpacing: "0.4px" }}>
                          Horário {g.horario} ({g.itens.length})
                        </VuiTypography>
                      )}
                      {g.itens.map((item) => (
                        <VuiBox
                          key={item.aluno.id}
                          display="flex"
                          justifyContent="space-between"
                          alignItems="center"
                          gap="10px"
                          sx={{
                            p: "10px 12px",
                            mb: "8px",
                            borderRadius: "10px",
                            background: "rgba(1,181,116,0.08)",
                            border: "1px solid rgba(1,181,116,0.18)",
                          }}
                        >
                          <VuiBox sx={{ minWidth: 0 }}>
                            <VuiTypography
                              variant="button"
                              color="white"
                              fontWeight="bold"
                              onClick={() => history.push(`/alunos/${item.aluno.id}`)}
                              sx={{ display: "block", cursor: "pointer", "&:hover": { textDecoration: "underline" } }}
                            >
                              {item.aluno.nome}
                            </VuiTypography>
                            <VuiTypography variant="caption" color="text" sx={{ display: "block" }}>
                              {item.aval.conceito}
                              {item.aval.nota !== "" && item.aval.nota !== null && item.aval.nota !== undefined ? ` · Nota ${String(item.aval.nota).replace(".", ",")}` : ""}
                              {item.aval.data ? ` · em ${formatarData(item.aval.data)}` : ""}
                            </VuiTypography>
                            <VuiTypography variant="caption" color="text" sx={{ display: "block", opacity: 0.75 }}>
                              {renderHorarios(item.matsAtivas)}
                            </VuiTypography>
                          </VuiBox>
                          <VuiBox display="flex" alignItems="center" gap="6px" flexShrink={0}>
                            {pode.professor && (
                              <VuiButton
                                size="small"
                                color="success"
                                variant="outlined"
                                onClick={() => abrirAvaliacao(item)}
                                sx={{ textTransform: "none", fontSize: "11px", px: 1.4 }}
                              >
                                Editar
                              </VuiButton>
                            )}
                            <VuiButton
                              size="small"
                              color="info"
                              variant="text"
                              onClick={() => window.open(history.createHref({ pathname: `/alunos/${item.aluno.id}/boletim` }), "_blank", "noopener,noreferrer")}
                              sx={{ textTransform: "none", fontSize: "11px", px: 1 }}
                            >
                              Boletim
                            </VuiButton>
                          </VuiBox>
                        </VuiBox>
                      ))}
                    </VuiBox>
                  ))}
                </VuiBox>
              )}
            </Card>
          </Grid>
        </Grid>
      </VuiBox>

      <AvaliacaoAnualDialog
        open={dlg.open}
        aluno={dlg.aluno}
        ancora={dlg.ancora}
        existente={dlg.existente}
        ano={janela.ano}
        onClose={() => setDlg({ open: false, aluno: null, ancora: null, existente: null })}
      />
    </DashboardLayout>
  );
}

export default AvaliacaoAnual;
