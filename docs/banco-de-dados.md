# Estrutura do Banco de Dados

O banco roda em **PostgreSQL 16** (`database/schema.sql`) e possui 9 tabelas principais:

- **`politicos`**: cadastro central dos 25 políticos municipais ativos (Prefeito, Vice e 23 Vereadores), guardando os IDs de cruzamento do TSE (`tse_sq_candidato`) e da Câmara (`sapl_parlamentar_id` e `sapl_autor_id`).
- **`historico_eleitoral`**: mandatos, partidos e patrimônio declarado por eleição (fonte: TSE).
- **`tipos_materia`**: os 58 tipos de documentos do SAPL agrupados em 5 categorias para facilitar a leitura no app (`PROJETOS_DE_LEI`, `DECRETOS_E_RESOLUCOES`, `REQUERIMENTOS_E_FISCALIZACAO`, `MOCOES` e `ADMINISTRATIVO`).
- **`materias_legislativas`**: projetos de lei, requerimentos, moções e atas coletados do SAPL.
- **`materias_autores`**: tabela de ligação N:N entre matérias e políticos (permite coautoria).
- **`diarias`**: despesas com diárias do Executivo e da Câmara, identificadas pelo código único do empenho (`codigo_empenho_unico`).
- **`relatorios_obras`**: lista de relatórios mensais de obras por secretaria publicados no Portal da Transparência.
- **`promessas`**: compromissos extraídos do plano de governo registrado no TSE.
- **`reportes_correcao`**: solicitações de revisão enviadas por cidadãos mediante link de documento oficial.