export function formatarNomeExibicao(nome: string): string {
  return nome
    .trim()
    .toLocaleLowerCase("pt-BR")
    .replace(/(^|[\s'-])\p{L}/gu, (letra) =>
      letra.toLocaleUpperCase("pt-BR"),
    );
}
