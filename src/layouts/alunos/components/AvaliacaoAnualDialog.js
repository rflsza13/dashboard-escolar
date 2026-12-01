import { useEffect, useState } from "react";

import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";

import VuiBox from "components/VuiBox";
import VuiTypography from "components/VuiTypography";
import VuiInput from "components/VuiInput";
import VuiButton from "components/VuiButton";

import { useEscola } from "context/escola";
import { CONCEITOS, formatarData, hojeIso } from "utils/escola";
import { FieldLabel, NativeSelect, dialogPaper } from "layouts/shared/fields";

// Avaliação de desempenho anual do aluno (aparece só de 24/11 a 14/12). Vai para o boletim.
// aluno: o aluno; ancora: matrícula à qual a avaliação fica ligada; existente: avaliação do ano já salva (ou null)
function AvaliacaoAnualDialog({ open, aluno, ancora, existente, ano, onClose }) {
  const { dados, recursos, salvarAvaliacaoAnual } = useEscola();
  const [f, setF] = useState({ conceito: "", nota: "", professorId: "", pontosFortes: "", aDesenvolver: "", comentario: "" });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErro("");
    setF({
      conceito: existente ? existente.conceito : "",
      nota: existente && existente.nota !== "" && existente.nota !== null && existente.nota !== undefined ? String(existente.nota).replace(".", ",") : "",
      professorId: existente ? existente.professorId || "" : "",
      pontosFortes: existente ? existente.pontosFortes || "" : "",
      aDesenvolver: existente ? existente.aDesenvolver || "" : "",
      comentario: existente ? existente.comentario || "" : "",
    });
    // eslint-disable-next-line
  }, [open, existente]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const professores = recursos.professores ? dados.professores.filter((p) => p.ativo !== "Não" || p.id === f.professorId) : [];

  const salvar = async () => {
    if (!f.conceito) return setErro("Escolha o conceito geral.");
    let nota = "";
    if (f.nota.trim()) {
      nota = Number(f.nota.replace(",", "."));
      if (!Number.isFinite(nota) || nota < 0 || nota > 10) return setErro("A nota deve estar entre 0 e 10.");
    }
    setErro("");
    setOcupado(true);
    const r = await salvarAvaliacaoAnual({
      alunoId: aluno.id,
      matriculaId: ancora.id,
      data: existente && existente.data ? existente.data : hojeIso(),
      conceito: f.conceito,
      nota,
      professorId: f.professorId,
      pontosFortes: f.pontosFortes,
      aDesenvolver: f.aDesenvolver,
      comentario: f.comentario,
    });
    setOcupado(false);
    if (r.ok) onClose();
    else setErro(r.erro || "Não foi possível salvar.");
    return null;
  };

  if (!aluno || !ancora) return null;
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" PaperProps={dialogPaper}>
      <DialogTitle>
        <VuiTypography variant="lg" color="white" fontWeight="bold" sx={{ display: "block" }}>
          Avaliação de desempenho anual {ano}
        </VuiTypography>
        <VuiTypography variant="caption" color="text" sx={{ display: "block" }}>
          {aluno.nome}
          {existente && existente.data ? ` · avaliado em ${formatarData(existente.data)}` : ""}. Entra no boletim do aluno.
        </VuiTypography>
      </DialogTitle>
      <DialogContent>
        <VuiBox sx={{ display: "grid", gap: "14px", mt: 1 }}>
          <VuiBox sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "14px" }}>
            <VuiBox>
              <FieldLabel>Conceito geral do ano</FieldLabel>
              <NativeSelect value={f.conceito} onChange={set("conceito")}>
                <option value="">Escolha…</option>
                {CONCEITOS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </NativeSelect>
            </VuiBox>
            <VuiBox>
              <FieldLabel>Nota de 0 a 10 (opcional)</FieldLabel>
              <VuiInput fullWidth value={f.nota} onChange={set("nota")} inputProps={{ inputMode: "decimal" }} />
            </VuiBox>
            {professores.length > 0 && (
              <VuiBox>
                <FieldLabel>Professor</FieldLabel>
                <NativeSelect value={f.professorId} onChange={set("professorId")}>
                  <option value="">—</option>
                  {professores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </NativeSelect>
              </VuiBox>
            )}
          </VuiBox>
          <VuiBox>
            <FieldLabel>Pontos fortes</FieldLabel>
            <VuiInput fullWidth multiline rows={2} value={f.pontosFortes} onChange={set("pontosFortes")} inputProps={{ maxLength: 400 }} />
          </VuiBox>
          <VuiBox>
            <FieldLabel>A desenvolver</FieldLabel>
            <VuiInput fullWidth multiline rows={2} value={f.aDesenvolver} onChange={set("aDesenvolver")} inputProps={{ maxLength: 400 }} />
          </VuiBox>
          <VuiBox>
            <FieldLabel>Parecer sobre o desempenho no ano</FieldLabel>
            <VuiInput fullWidth multiline rows={4} value={f.comentario} onChange={set("comentario")} inputProps={{ maxLength: 1000 }} />
          </VuiBox>
        </VuiBox>
        {erro && (
          <VuiTypography variant="caption" color="error" sx={{ display: "block", mt: 2 }}>
            {erro}
          </VuiTypography>
        )}
      </DialogContent>
      <DialogActions sx={{ p: "16px 24px", gap: "8px" }}>
        <VuiButton color="text" variant="text" onClick={onClose}>
          Cancelar
        </VuiButton>
        <VuiButton color="info" variant="contained" disabled={ocupado} onClick={salvar}>
          {ocupado ? "Salvando…" : "Salvar avaliação"}
        </VuiButton>
      </DialogActions>
    </Dialog>
  );
}

export default AvaliacaoAnualDialog;
