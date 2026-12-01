import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import Documento from "layouts/relatorios/impressao/Documento";

// Monta o relatório em papel (A4, fundo branco, gráficos em SVG) dentro de um iframe invisível e abre a janela de impressão.
// Na janela, escolha "Salvar como PDF". O iframe isola o documento do tema escuro e do menu lateral do sistema.
export function montarHtmlRelatorio(props) {
  return `<!doctype html>${renderToStaticMarkup(<Documento {...props} />)}`;
}

export function imprimirRelatorio(props) {
  const html = montarHtmlRelatorio(props);
  const tituloAntes = document.title;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(iframe);

  let limpo = false;
  const limpar = () => {
    if (limpo) return;
    limpo = true;
    document.title = tituloAntes;
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  const janela = iframe.contentWindow;
  janela.document.open();
  janela.document.write(html);
  janela.document.close();
  // o nome sugerido do PDF vem do título da página
  document.title = `Relatorio Geral - ${props.escola} - ${props.periodoRotulo}`;
  janela.onafterprint = limpar;
  // dá tempo de o navegador montar o layout antes de abrir a impressão
  setTimeout(() => {
    try {
      janela.focus();
      janela.print();
    } catch (e) {
      limpar();
    }
  }, 300);
  setTimeout(limpar, 120000);
}
