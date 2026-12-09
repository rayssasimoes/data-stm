# Fontes de Dados Oficiais (Validadas) | 07/12/2026

Todas as informações exibidas na plataforma devem conter link direto para a fonte original e data da última coleta.

## 1. Prefeitura de Santarém (API REST)
- **Base:** `https://transparencia.santarem.pa.gov.br/api/v1`
- **Acesso:** aberto (JSON), sem autenticação. Limite: 60 requisições por minuto.
- **Diárias (`/diarias` e `/diarias/{ano}/{MesEmIngles}`):**
  - Inclui Executivo e Câmara Municipal (`unit_number: 120100`).
  - Mistura políticos e servidores comuns (filtrar pelos 25 políticos cadastrados).
  - Pontos de tratamento: CPF mascarado (`050.XXX.XXX-63`), valor em texto (`R$ 2.320,00`) e data `DD/MM/YYYY`.
  - Chave única confiável: código final do campo `link` (ex.: `OR-2-1109001`).
- **Obras (`/portal/publicacoes/documentos/execucao-de-obras-e-servicos-de-engenharia/exercicio/{ano}`):**
  - Lista relatórios mensais por secretaria em `.xlsx`, `.xls`, `.pdf` ou endpoint `detailing`.
  - Atenção: `uuid` se repete entre documentos; usar `slug` ou `document.token` como chave única.

## 2. Câmara Municipal de Santarém — SAPL (API REST)
- **Base:** `https://sapl.santarem.pa.leg.br/api/` (forçar `https://` nos links retornados).
- **Parlamentares** 
  - `/parlamentares/parlamentar/`: filtrar `ativo: true`; biografia vem em HTML e deve ser sanitizada.
  - `/parlamentares/mandato`: a 20ª Legislatura (2025-2028) corresponde a legislatura = 22.
- **Matérias (`/materia/materialegislativa/?ano=2026`):** 58 tipos mapeados em `tipomaterialegislativa/`.
- **Vínculo de autoria:**
  - Vereadores (`tipo: 1` em `base/autor`): `materia.autores` → `base/autor.id` → `object_id` = `parlamentar.id`.
  - Executivo: `base/autor` com `id = 22` (*Prefeitura Municipal de Santarém*).
- **Observações:** a SAPL pagina até a página 170 em 2026 e devolve 404 na 171.

## 3. TSE — Dados Abertos
- **Base:** `https://dadosabertos.tse.jus.br/`
- **Uso:** CSV de candidatos (eleição 2024 e anteriores) para cadastro base, histórico de partidos, bens declarados e PDF do plano de governo.