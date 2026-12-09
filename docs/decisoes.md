# Decisões do Projeto (ADRs) | 07/12/2026

## 1. Escopo exclusivamente municipal na Versão 1
Focar nos 25 políticos ativos de Santarém-PA (Prefeito, Vice e 23 Vereadores) para tornar a coleta e a manutenção viáveis por uma única pessoa. Esferas estadual e federal ficam para fases futuras.

## 2. Web Mobile-First (PWA) em vez de Play Store
Evita taxas e burocracia de lojas de aplicativos, permite acesso imediato pelo navegador do celular e possibilita instalação na tela inicial.

## 3. PostgreSQL local no Docker durante o desenvolvimento
Escolhido pela busca textual nativa em português (útil para pesquisar ementas de projetos) e pela facilidade de migrar depois para serviços gratuitos na nuvem alterando apenas o `.env`.

## 4. Relatórios de obras listados por documento na Versão 1
O endpoint `detailing` de obras retorna planilhas mescladas em formato de formulário, com tipos misturados. Na V1, o app exibirá os relatórios organizados por secretaria/mês com link oficial, sem parser linha a linha.

## 5. Votações nominais, presenças e processos fora da Versão 1
Presenças e votações nominais no SAPL precisam de validação adicional quanto à atualização em 2025/2026; processos judiciais exigem validação jurídica prévia.