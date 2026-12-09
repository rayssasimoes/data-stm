const SIGLAS_PRESERVADAS = new Set([
  "SEMED",
  "SEMAP",
  "SEMINFRA",
  "SEMURB",
  "SEMSA",
  "SEMTRAS",
  "SEMMA",
  "SEMTUR",
  "SEMC",
  "SEMAG",
  "SEFIN",
  "SEPLAN",
  "SMT",
  "SEMDEC",
  "SUS",
  "UBS",
  "UPA",
  "PA",
  "BR",
  "CMS",
  "TSE",
  "SAPL",
  "PDF",
  "KM",
  "S/N",
]);

/**
 * Converte textos predominantemente em CAIXA ALTA para capitalização de frase,
 * preservando siglas comuns da administração pública de Santarém.
 */
export function suavizarCaixaAlta(texto: string): string {
  const limpo = texto.trim();
  if (!limpo) return limpo;
  const letras = limpo.match(/[A-Za-zÀ-ÖØ-öø-ÿ]/g) ?? [];
  if (letras.length === 0) return limpo;
  const maiusculas = letras.filter(
    (c) =>
      c === c.toLocaleUpperCase("pt-BR") &&
      c !== c.toLocaleLowerCase("pt-BR"),
  ).length;
  if (maiusculas / letras.length < 0.7) return limpo;

  const emMinuscula = limpo.toLocaleLowerCase("pt-BR");
  const frases = emMinuscula.replace(
    /(^|[.!?]\s+)([a-zà-öø-ÿ])/g,
    (_, prefixo: string, letra: string) =>
      `${prefixo}${letra.toLocaleUpperCase("pt-BR")}`,
  );
  return frases.replace(/\b[a-zà-öø-ÿ/]{2,}\b/gi, (palavra) => {
    const upper = palavra.toLocaleUpperCase("pt-BR");
    return SIGLAS_PRESERVADAS.has(upper) ? upper : palavra;
  });
}
