// Estilos do relatório em papel (A4, fundo branco). Fica isolado da tela: o documento é montado em um iframe invisível.
// rodape: texto curto que vai no canto inferior esquerdo de cada página (a numeração fica no direito)
const limpar = (t) => String(t || "").replace(/["\\\n\r<>]/g, " ").slice(0, 90);
const estilos = (rodape) => `
@page {
  size: A4 portrait; margin: 14mm 12mm 18mm;
  @bottom-left { content: "${limpar(rodape)}"; font: 8.5px "Segoe UI", Arial, sans-serif; color: #7a8294; }
  @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8.5px "Segoe UI", Arial, sans-serif; color: #7a8294; }
}
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #fff; color: #1d2433; font-family: "Segoe UI", Arial, Helvetica, sans-serif; font-size: 10.5px; line-height: 1.4; }
h1, h2, h3, p { margin: 0; }

.topo { border-radius: 10px; padding: 16px 18px; color: #fff; background: linear-gradient(120deg, #1b1b1f 0%, #3a0d10 55%, #b3171d 100%); margin-bottom: 14px; }
.topo .escola { font-size: 10px; letter-spacing: 1.2px; text-transform: uppercase; opacity: .85; }
.topo h1 { font-size: 22px; margin: 2px 0 4px; }
.topo .meta { display: flex; flex-wrap: wrap; gap: 4px 18px; font-size: 10px; opacity: .92; }

.secao { margin: 18px 0 10px; padding: 2px 0 2px 10px; border-left: 4px solid #e3242b; break-after: avoid; page-break-after: avoid; }
.secao h1 { font-size: 15px; color: #14181f; }
.secao p { font-size: 9.5px; color: #6b7487; }
.bloco { break-inside: avoid; page-break-inside: avoid; margin-bottom: 14px; }
.bloco.longo { break-inside: auto; page-break-inside: auto; }
.titulo { display: flex; align-items: baseline; gap: 8px; border-bottom: 2px solid #e3242b; padding-bottom: 3px; margin-bottom: 8px; break-after: avoid; page-break-after: avoid; }
.titulo h2 { font-size: 13.5px; color: #14181f; }
.titulo span { font-size: 9.5px; color: #6b7487; }
.sub { font-size: 9.5px; color: #6b7487; margin-top: 4px; }
.grade2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.grade3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
.grade5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
.caixa { border: 1px solid #dfe3ea; border-radius: 8px; padding: 9px 10px; break-inside: avoid; page-break-inside: avoid; background: #fff; }
.caixa h3 { font-size: 10.5px; margin-bottom: 6px; color: #14181f; }

.kpi { border: 1px solid #dfe3ea; border-left: 4px solid var(--c, #e3242b); border-radius: 8px; padding: 8px 9px; background: #fafbfc; }
.kpi .rot { font-size: 8px; text-transform: uppercase; letter-spacing: .5px; color: #6b7487; }
.kpi .val { font-size: 19px; font-weight: 700; color: #14181f; line-height: 1.15; }
.kpi .det { font-size: 8.5px; color: #6b7487; }
.kpi .cmp { font-size: 8.5px; font-weight: 700; margin-top: 3px; }
.bom { color: #12805a; } .ruim { color: #c62828; } .neutro { color: #7a8294; }

table { width: 100%; border-collapse: collapse; }
th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: .4px; color: #6b7487; border-bottom: 1px solid #cfd5df; padding: 4px 5px; }
td { padding: 4px 5px; border-bottom: 1px solid #edf0f4; font-size: 10px; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
.c { text-align: center; } .d { text-align: right; }
tr.grupo { break-after: avoid; page-break-after: avoid; }
.grupo td { background: #f1f3f7; font-weight: 700; color: #14181f; border-bottom: 1px solid #cfd5df; }
.ponto { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: middle; border: 1px solid rgba(0,0,0,.18); }

.linha-barra { margin-bottom: 6px; }
.linha-barra .topo-barra { display: flex; justify-content: space-between; font-size: 9.5px; margin-bottom: 2px; }
.linha-barra svg { display: block; width: 100%; height: 8px; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); gap: 6px; margin-bottom: 8px; }
.tile { border: 1px solid #dfe3ea; border-radius: 6px; padding: 5px 7px; background: #fafbfc; }
.tile .rot { font-size: 7.5px; text-transform: uppercase; color: #6b7487; letter-spacing: .4px; }
.tile .val { font-size: 14px; font-weight: 700; color: #14181f; }
.tile .det { font-size: 7.5px; color: #6b7487; }
.calor td.cel { text-align: center; padding: 4px 2px; border: 2px solid #fff; border-radius: 4px; font-size: 9.5px; }
.legenda { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 9px; color: #4b5468; margin: 4px 0; }
.legenda i { display: inline-block; width: 12px; height: 3px; margin-right: 4px; vertical-align: middle; }
.nota { font-size: 8.5px; color: #7a8294; margin-top: 4px; }
.vazio { color: #8a92a3; font-style: italic; font-size: 10px; padding: 6px 0; }
.chip { display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 8.5px; font-weight: 700; margin: 4px 0 2px; }
`;
export default estilos;
