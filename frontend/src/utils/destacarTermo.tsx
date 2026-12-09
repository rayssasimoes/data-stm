import type { ReactNode } from "react";

export function normalizarSemAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Destaca ocorrências do termo pesquisado retornando nós React seguros
 * (sem dangerouslySetInnerHTML), ignorando maiúsculas/minúsculas e acentos.
 */
export function destacarTermo(texto: string, termo: string): ReactNode {
  const termoLimpo = termo.trim();
  if (!termoLimpo) return texto;

  const termoNorm = normalizarSemAcento(termoLimpo);
  if (!termoNorm) return texto;

  let textoNorm = "";
  const mapaIndices: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const chNorm = normalizarSemAcento(texto[i]);
    for (let j = 0; j < chNorm.length; j++) {
      textoNorm += chNorm[j];
      mapaIndices.push(i);
    }
  }

  const escapado = termoNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escapado, "g");
  const partes: ReactNode[] = [];
  let ultimoIndiceOrig = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(textoNorm)) !== null) {
    const inicioOrig = mapaIndices[match.index];
    const fimOrig = mapaIndices[match.index + match[0].length - 1] + 1;

    if (inicioOrig > ultimoIndiceOrig) {
      partes.push(texto.slice(ultimoIndiceOrig, inicioOrig));
    }
    partes.push(
      <mark
        key={`${inicioOrig}-${fimOrig}`}
        className="rounded-[2px] bg-amber-200/70 px-0.5 font-medium text-slate-900"
      >
        {texto.slice(inicioOrig, fimOrig)}
      </mark>,
    );
    ultimoIndiceOrig = fimOrig;
  }

  if (partes.length === 0) return texto;
  if (ultimoIndiceOrig < texto.length) {
    partes.push(texto.slice(ultimoIndiceOrig));
  }
  return partes;
}
