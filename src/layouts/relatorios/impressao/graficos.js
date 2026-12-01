import React from "react";

// Gráficos em SVG puro: tamanho fixo e sem animação, então saem iguais no papel e na tela.
const EIXO = "#8a92a3";
const GRADE = "#e6e9ef";

export function BarraH({ rotulo, valor, total, cor = "#e3242b", mostrarPct = true }) {
  const pct = total > 0 ? Math.round((valor / total) * 100) : 0;
  return (
    <div className="linha-barra">
      <div className="topo-barra">
        <span>{rotulo}</span>
        <span>
          <b>{valor}</b>
          {mostrarPct ? ` (${pct}%)` : ""}
        </span>
      </div>
      <svg viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label={`${rotulo}: ${valor}`}>
        <rect x="0" y="0" width="100" height="8" rx="4" fill="#e9ecf2" />
        <rect x="0" y="0" width={Math.max(pct, valor > 0 ? 2.5 : 0)} height="8" rx="4" fill={cor} />
      </svg>
    </div>
  );
}

// Linhas (novos, saídas, saldo) com eixo Y que aceita valores negativos
export function GraficoLinhas({ pontos, series, largura = 680, altura = 190 }) {
  const mt = 10;
  const mb = 24;
  const ml = 26;
  const mr = 16;
  const w = largura - ml - mr;
  const h = altura - mt - mb;
  const todos = series.flatMap((s) => pontos.map((p) => p[s.chave]));
  const max = Math.max(1, ...todos);
  const min = Math.min(0, ...todos);
  const passo = Math.max(1, Math.ceil((max - min) / 4));
  const topo = Math.ceil(max / passo) * passo;
  const base = Math.floor(min / passo) * passo;
  const y = (v) => mt + h - ((v - base) / (topo - base || 1)) * h;
  const x = (i) => ml + (pontos.length === 1 ? w / 2 : (i / (pontos.length - 1)) * w);
  const ticks = [];
  for (let v = base; v <= topo; v += passo) ticks.push(v);
  const cada = Math.ceil(pontos.length / 12);
  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Evolução de alunos">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={ml} x2={largura - mr} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#b9c0cd" : GRADE} strokeWidth={v === 0 ? 1 : 0.7} />
          <text x={ml - 4} y={y(v) + 3} textAnchor="end" fontSize="8" fill={EIXO}>
            {v}
          </text>
        </g>
      ))}
      {pontos.map((p, i) =>
        i % cada === 0 ? (
          <text key={p.chave} x={x(i)} y={altura - 8} textAnchor="middle" fontSize="8" fill={EIXO}>
            {p.rotulo}
          </text>
        ) : null
      )}
      {series.map((s) => (
        <g key={s.chave}>
          <polyline fill="none" stroke={s.cor} strokeWidth="2" strokeDasharray={s.tracejado ? "5 3" : undefined} strokeLinejoin="round" points={pontos.map((p, i) => `${x(i)},${y(p[s.chave])}`).join(" ")} />
          {pontos.map((p, i) => (
            <circle key={p.chave} cx={x(i)} cy={y(p[s.chave])} r="2.4" fill={s.cor} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function GraficoColunas({ pontos, chave, cor = "#12805a", largura = 330, altura = 130 }) {
  const mt = 12;
  const mb = 22;
  const ml = 22;
  const mr = 14;
  const w = largura - ml - mr;
  const h = altura - mt - mb;
  const max = Math.max(1, ...pontos.map((p) => p[chave]));
  const topo = max <= 4 ? max : Math.ceil(max / 2) * 2;
  const larg = w / pontos.length;
  const cada = Math.ceil(pontos.length / 12);
  return (
    <svg viewBox={`0 0 ${largura} ${altura}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Cursos concluídos">
      <line x1={ml} x2={largura - mr} y1={mt + h} y2={mt + h} stroke="#b9c0cd" strokeWidth="1" />
      <text x={ml - 4} y={mt + 3} textAnchor="end" fontSize="8" fill={EIXO}>
        {topo}
      </text>
      <text x={ml - 4} y={mt + h + 3} textAnchor="end" fontSize="8" fill={EIXO}>
        0
      </text>
      {pontos.map((p, i) => {
        const alt = (p[chave] / topo) * h;
        const bx = ml + i * larg + larg * 0.2;
        return (
          <g key={p.chave}>
            <rect x={bx} y={mt + h - alt} width={larg * 0.6} height={alt} rx="2" fill={cor} />
            {p[chave] > 0 && (
              <text x={bx + larg * 0.3} y={mt + h - alt - 3} textAnchor="middle" fontSize="8" fill="#3b4254">
                {p[chave]}
              </text>
            )}
            {i % cada === 0 && (
              <text x={bx + larg * 0.3} y={altura - 7} textAnchor="middle" fontSize="8" fill={EIXO}>
                {p.rotulo}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
