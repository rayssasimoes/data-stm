-- ============================================================================
-- PLANTA DO BANCO DE DADOS - DATASTM (SANTARÉM-PA)
-- Banco: PostgreSQL 16
-- ============================================================================

-- 1. Cadastro central dos políticos municipais (Prefeito, Vice e 23 Vereadores)
CREATE TABLE IF NOT EXISTS politicos (
    id                  SERIAL PRIMARY KEY,
    slug                VARCHAR(160) NOT NULL UNIQUE,   -- URL amigável determinística (ex.: 'ze-maria-tapajos')
    nome_completo       VARCHAR(180) NOT NULL,
    nome_exibicao       VARCHAR(120) NOT NULL,          -- Nome parlamentar ou nome de urna
    nome_normalizado    VARCHAR(180) NOT NULL,          -- MAIÚSCULO sem acentos (para cruzar com diárias)
    cpf_mascarado       VARCHAR(14),                    -- Ex.: '050.XXX.XXX-63'
    poder               VARCHAR(20) NOT NULL,           -- 'EXECUTIVO' ou 'LEGISLATIVO'
    cargo_atual         VARCHAR(30) NOT NULL,           -- 'PREFEITO', 'VICE_PREFEITO', 'VEREADOR'
    partido_atual       VARCHAR(20) NOT NULL,
    ativo               BOOLEAN NOT NULL DEFAULT TRUE,
    foto_url            VARCHAR(500),                   -- Sempre salvo com https://
    biografia_texto     TEXT,                           -- Texto limpo (sem tags HTML)
    email               VARCHAR(150),
    telefone            VARCHAR(40),
    gabinete            VARCHAR(40),
    tse_sq_candidato    VARCHAR(30) UNIQUE,
    sapl_parlamentar_id INT UNIQUE,
    sapl_autor_id       INT UNIQUE,                     -- ID na rota base/autor do SAPL
    fonte_url           VARCHAR(500) NOT NULL,
    atualizado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Histórico de eleições, partidos e bens declarados (Fonte: TSE)
CREATE TABLE IF NOT EXISTS historico_eleitoral (
    id                    SERIAL PRIMARY KEY,
    politico_id           INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
    ano_eleicao           SMALLINT NOT NULL,
    cargo                 VARCHAR(40) NOT NULL,
    partido_sigla         VARCHAR(20) NOT NULL,
    situacao              VARCHAR(60),                  -- Ex.: 'ELEITO POR QP', 'SUPLENTE'
    votos_recebidos       INT,                          -- Total de votos nominais válidos recebidos (TSE)
    total_bens_declarados NUMERIC(15, 2),
    fonte_url             VARCHAR(500) NOT NULL,
    UNIQUE (politico_id, ano_eleicao)
);

-- 3. Tipos de documentos da Câmara + classificação amigável para o cidadão
CREATE TABLE IF NOT EXISTS tipos_materia (
    sapl_tipo_id  INT PRIMARY KEY,
    sigla         VARCHAR(20) NOT NULL,
    descricao     VARCHAR(120) NOT NULL,
    categoria_app VARCHAR(35) NOT NULL  -- 'PROJETOS_DE_LEI', 'DECRETOS_E_RESOLUCOES', 'REQUERIMENTOS_E_FISCALIZACAO', 'MOCOES', 'ADMINISTRATIVO'
);

-- 4. Projetos de lei, requerimentos, moções e atas da Câmara (Fonte: SAPL)
CREATE TABLE IF NOT EXISTS materias_legislativas (
    id                 SERIAL PRIMARY KEY,
    sapl_materia_id    INT NOT NULL UNIQUE,
    tipo_id            INT NOT NULL REFERENCES tipos_materia(sapl_tipo_id),
    numero             INT NOT NULL,
    ano                SMALLINT NOT NULL,
    data_apresentacao  DATE,
    ementa             TEXT NOT NULL,
    em_tramitacao      BOOLEAN NOT NULL DEFAULT FALSE,
    texto_original_url VARCHAR(500),                    -- Link do PDF oficial
    autoria_sapl       TEXT,                            -- Texto original do(s) autor(es) no SAPL para transparência
    fonte_url          VARCHAR(500) NOT NULL,            -- Link da matéria no SAPL
    atualizado_em      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tabela intermediária (N:N): liga matérias aos seus autores (um projeto pode ter vários autores)
CREATE TABLE IF NOT EXISTS materias_autores (
    materia_id  INT NOT NULL REFERENCES materias_legislativas(id) ON DELETE CASCADE,
    politico_id INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
    PRIMARY KEY (materia_id, politico_id)
);

-- 6. Diárias pagas pelo Executivo e pela Câmara Municipal (Fonte: Portal da Transparência)
CREATE TABLE IF NOT EXISTS diarias (
    id                   SERIAL PRIMARY KEY,
    codigo_empenho_unico VARCHAR(60) NOT NULL UNIQUE,   -- Ex.: 'OR-2-1109001'
    politico_id          INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
    unidade_numero       VARCHAR(20) NOT NULL,          -- Ex.: '120100' (Câmara)
    unidade_nome         VARCHAR(150) NOT NULL,
    numero_empenho       VARCHAR(30) NOT NULL,
    data_empenho         DATE NOT NULL,
    valor                NUMERIC(12, 2) NOT NULL,
    devolucao            NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    historico            TEXT NOT NULL,
    fonte_url            VARCHAR(500) NOT NULL,
    coletado_em          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Relatórios mensais de obras por secretaria (Fonte: Portal da Transparência)
CREATE TABLE IF NOT EXISTS relatorios_obras (
    id                SERIAL PRIMARY KEY,
    slug              VARCHAR(200) NOT NULL UNIQUE,
    token_documento   VARCHAR(60) UNIQUE,
    titulo            VARCHAR(255) NOT NULL,
    secretaria        VARCHAR(40),                      -- Ex.: 'SEMED', 'SEMAP', 'SEMINFRA'
    exercicio         SMALLINT NOT NULL,
    data_publicacao   DATE,
    arquivo_url       VARCHAR(500),
    pagina_portal_url VARCHAR(500) NOT NULL,
    coletado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Promessas do plano de governo do Executivo (Curadoria do PDF do TSE)
CREATE TABLE IF NOT EXISTS promessas (
    id               SERIAL PRIMARY KEY,
    politico_id      INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
    tema             VARCHAR(60) NOT NULL,
    descricao        TEXT NOT NULL,
    status           VARCHAR(30) NOT NULL,              -- 'SEM_REGISTRO', 'COM_LICITACAO', 'EM_ANDAMENTO', 'CONCLUIDA'
    pagina_plano_tse SMALLINT,
    evidencia_url    VARCHAR(500),
    evidencia_nota   TEXT,
    atualizado_em    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Canal de transparência para cidadãos reportarem dados desatualizados
CREATE TABLE IF NOT EXISTS reportes_correcao (
    id                    SERIAL PRIMARY KEY,
    entidade_tipo         VARCHAR(40) NOT NULL,         -- 'POLITICO', 'DIARIA', 'MATERIA', 'PROMESSA'
    entidade_id           INT NOT NULL,
    descricao             TEXT NOT NULL,
    documento_oficial_url VARCHAR(500) NOT NULL,
    status                VARCHAR(20) NOT NULL DEFAULT 'PENDENTE',
    criado_em             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Registros de votação em plenário da Câmara (Fonte: SAPL)
CREATE TABLE IF NOT EXISTS registros_votacao (
    id                    SERIAL PRIMARY KEY,
    sapl_votacao_id       INT NOT NULL UNIQUE,
    materia_id            INT NOT NULL REFERENCES materias_legislativas(id) ON DELETE CASCADE,
    sapl_ordem_id         INT,
    sapl_expediente_id    INT,
    data_hora             TIMESTAMPTZ,
    resultado             VARCHAR(120) NOT NULL,        -- Ex.: 'APROVADO', 'REJEITADO', 'Aprovado por unânimidade'
    natureza_resultado    CHAR(1),                      -- 'A' (Aprovado) ou 'R' (Rejeitado)
    observacao            TEXT,
    votos_sim             INT NOT NULL DEFAULT 0,
    votos_nao             INT NOT NULL DEFAULT 0,
    votos_abstencoes      INT NOT NULL DEFAULT 0,
    possui_votos_nominais BOOLEAN NOT NULL DEFAULT FALSE,
    atualizado_em         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Votos nominais individuais por parlamentar (Fonte: SAPL)
CREATE TABLE IF NOT EXISTS votos_parlamentares (
    id              SERIAL PRIMARY KEY,
    sapl_voto_id    INT NOT NULL UNIQUE,
    votacao_id      INT NOT NULL REFERENCES registros_votacao(id) ON DELETE CASCADE,
    politico_id     INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
    voto            VARCHAR(30) NOT NULL,               -- Ex.: 'Sim', 'Não', 'Abstenção', 'Não Votou'
    data_hora       TIMESTAMPTZ,
    UNIQUE (votacao_id, politico_id)
);

-- ============================================================================
-- ÍNDICES PARA DEIXAR AS BUSCAS NO CELULAR RÁPIDAS
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_politicos_nome_norm ON politicos(nome_normalizado);
CREATE INDEX IF NOT EXISTS idx_materias_ano_tipo ON materias_legislativas(ano, tipo_id);
CREATE INDEX IF NOT EXISTS idx_materias_ementa_pt ON materias_legislativas USING GIN (to_tsvector('portuguese', ementa));
CREATE INDEX IF NOT EXISTS idx_diarias_politico_data ON diarias(politico_id, data_empenho DESC);
CREATE INDEX IF NOT EXISTS idx_registros_votacao_materia ON registros_votacao(materia_id, data_hora DESC);
CREATE INDEX IF NOT EXISTS idx_votos_parlamentares_votacao ON votos_parlamentares(votacao_id);
CREATE INDEX IF NOT EXISTS idx_votos_parlamentares_politico ON votos_parlamentares(politico_id);

-- ============================================================================
-- CARGA INICIAL DOS 58 TIPOS DE MATÉRIA DO SAPL DE SANTARÉM
-- ============================================================================
INSERT INTO tipos_materia (sapl_tipo_id, sigla, descricao, categoria_app) VALUES
    -- Projetos de Lei e proposições principais
    (1,  'PLO',   'Projeto de Lei Ordinária',                      'PROJETOS_DE_LEI'),
    (4,  'MSG',   'Mensagem do Prefeito - Inc IX - Art. 53 - LOA', 'PROJETOS_DE_LEI'),
    (5,  'PLC',   'Projeto de Lei Complementar',                   'PROJETOS_DE_LEI'),
    (13, 'PELO',  'Projeto de Emenda a Lei Orgânica',              'PROJETOS_DE_LEI'),
    (14, 'APLEI', 'Ante-Projeto de Lei',                           'PROJETOS_DE_LEI'),
    (16, 'PLTER', 'Projeto de Lei de Terras',                      'PROJETOS_DE_LEI'),
    (38, 'SUBST', 'Substitutivo de Projeto de Lei',                'PROJETOS_DE_LEI'),
    (47, 'SUBPT', 'Substitutivo de Projeto de Lei de Terras',      'PROJETOS_DE_LEI'),
    (73, 'EMEND', 'EMENDA MODIFICATIVA',                           'PROJETOS_DE_LEI'),
    (74, 'PROP',  'Proposição',                                    'PROJETOS_DE_LEI'),

    -- Decretos Legislativos e Resoluções
    (2,  'PRE',   'Projeto de Resolução',                          'DECRETOS_E_RESOLUCOES'),
    (6,  'PDL',   'Projeto de Decreto Legislativo',                'DECRETOS_E_RESOLUCOES'),
    (11, 'RESOL', 'Resolução',                                     'DECRETOS_E_RESOLUCOES'),
    (12, 'DLEG',  'Decreto Legislativo',                           'DECRETOS_E_RESOLUCOES'),
    (22, 'PDECF', 'Projeto de Decreto Legislativo Financeiro',     'DECRETOS_E_RESOLUCOES'),
    (29, 'RESCO', 'Resolução Compilada',                           'DECRETOS_E_RESOLUCOES'),

    -- Requerimentos, Indicações e Fiscalização
    (3,  'REQ',   'Requerimento',                                  'REQUERIMENTOS_E_FISCALIZACAO'),
    (8,  'IND',   'Indicação',                                     'REQUERIMENTOS_E_FISCALIZACAO'),
    (9,  'PED',   'Pedido de Informações',                         'REQUERIMENTOS_E_FISCALIZACAO'),
    (17, 'PEDCA', 'Pedido de Cassação',                            'REQUERIMENTOS_E_FISCALIZACAO'),
    (35, 'Julga', 'Julgamento de Contas de Prefeitos',             'REQUERIMENTOS_E_FISCALIZACAO'),
    (55, 'PCONS', 'Prestação de Contas das Secretarias Municipais','REQUERIMENTOS_E_FISCALIZACAO'),
    (72, 'REQEX', 'Requerimento Externo',                          'REQUERIMENTOS_E_FISCALIZACAO'),

    -- Moções
    (7,  'MOC',   'Moção',                                         'MOCOES'),

    -- Administrativo e interno da Câmara (oculto por padrão na tela do político)
    (15, 'ANEXO', 'Anexos',                                        'ADMINISTRATIVO'),
    (19, 'HOMOL', 'Termo de Homologação',                          'ADMINISTRATIVO'),
    (20, 'CANCE', 'CANCELADO',                                     'ADMINISTRATIVO'),
    (23, 'RGF',   'Relatório de Gestão Fiscal',                    'ADMINISTRATIVO'),
    (24, 'RELAT', 'Relatórios',                                    'ADMINISTRATIVO'),
    (25, 'RELCI', 'Relatório do Controle Interno',                 'ADMINISTRATIVO'),
    (26, 'RETCM', 'Resoluções TCM PA',                             'ADMINISTRATIVO'),
    (28, 'PAUTA', 'Pauta de Sessões',                              'ADMINISTRATIVO'),
    (30, 'ATA',   'Ata de Sessão',                                 'ADMINISTRATIVO'),
    (31, 'PORTR', 'Portarias RH',                                  'ADMINISTRATIVO'),
    (32, 'TBanc', 'Tempo das Bancadas',                            'ADMINISTRATIVO'),
    (33, 'EDITA', 'Edital',                                        'ADMINISTRATIVO'),
    (34, 'ATART', 'Ata de Reunião de Trabalho',                    'ADMINISTRATIVO'),
    (36, 'RelOu', 'Relatórios da Ouvidoria',                       'ADMINISTRATIVO'),
    (39, 'ATASL', 'Ata de Sessão Solene',                          'ADMINISTRATIVO'),
    (41, 'PORTM', 'Portarias da Mesa Diretora',                    'ADMINISTRATIVO'),
    (44, 'ATASE', 'Ata de Sessão Extraordinária',                  'ADMINISTRATIVO'),
    (49, 'ATAES', 'Ata de Sessão Especial',                        'ADMINISTRATIVO'),
    (50, 'AVULS', 'Avulso da sessão',                              'ADMINISTRATIVO'),
    (51, 'ATAAU', 'Ata de Audiência Pública',                      'ADMINISTRATIVO'),
    (52, 'CONV',  'Convite',                                       'ADMINISTRATIVO'),
    (54, 'ATARC', 'Ata de Reunião de Comissão Permanente',         'ADMINISTRATIVO'),
    (56, 'ELEIÇ', 'Eleição da Mesa Diretora',                      'ADMINISTRATIVO'),
    (58, 'POME',  'Posse da Mesa Diretora',                        'ADMINISTRATIVO'),
    (59, 'PAREC', 'PARECER DE COMISSÃO PERMANENTE',                'ADMINISTRATIVO'),
    (60, 'TERPO', 'Termo de Posse de Vereador e Mesa Diretora',    'ADMINISTRATIVO'),
    (65, 'TERCO', 'Termo de Conduta/Compromisso',                  'ADMINISTRATIVO'),
    (66, 'ATASH', 'Ata de Sessões - Arquivo Histórico',            'ADMINISTRATIVO'),
    (67, 'PCOMI', 'Pauta de Reunião de Comissão Permanente',       'ADMINISTRATIVO'),
    (68, 'ATRCT', 'Ata de Reunião de Comissões Temporárias',       'ADMINISTRATIVO'),
    (69, 'RETCM', 'Resolução/Parecer Julgamento de Contas TCM/Pa', 'ADMINISTRATIVO'),
    (70, 'ABERT', 'SESSÃO SOLENE',                                 'ADMINISTRATIVO'),
    (71, 'SO',    'SESSÃO ORDINÁRIA',                              'ADMINISTRATIVO'),
    (75, 'PAREC', 'Parecer da Comissão Processante',               'ADMINISTRATIVO')
ON CONFLICT (sapl_tipo_id) DO NOTHING;