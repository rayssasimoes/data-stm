import os
import sys
import time
import unicodedata
from pathlib import Path

import psycopg
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

from slug_utils import gerar_slug_unico

RAIZ_PROJETO = Path(__file__).resolve().parent.parent
load_dotenv(RAIZ_PROJETO / ".env")

SAPL_BASE_URL = "https://sapl.santarem.pa.leg.br"
LEGISLATURA_ATUAL_ID = 22  # 20ª Legislatura (2025-2028)
SAPL_TIPO_AUTOR_PREFEITURA = 11  # TipoAutor "Prefeitura Municipal" no SAPL

# Tipos de autor do Legislativo/órgãos internos que NUNCA devem ser vinculados ao Prefeito
TIPOS_AUTOR_NAO_EXECUTIVO = {
    1,   # Parlamentar
    2,   # Comissão de Estudos
    3,   # Bancada
    5,   # Mesa Diretora
    6,   # Iniciativa Popular
    7,   # Presidente da Câmara
    8,   # 1º Secretário
    9,   # Presidente em Exercício
    10,  # 1º Secretário em Exercício
    13,  # Frente Parlamentar
    14,  # Comissão
    15,  # Órgão interno
    17,  # Bloco Parlamentar
    18,  # 1º Vice-Presidente
    19,  # 2º Vice-Presidente
    22,  # Recursos Humanos - RH
    23,  # Ouvidoria Cms
    24,  # Escola do Legislativo Cms
    25,  # Escola do Legislativo Cms
    26,  # Câmara Municipal de Santarém
}

TERMOS_EXCLUSAO_EXECUTIVO = (
    "VICE-PREFEITO",
    "VICE PREFEITO",
    "VEREADOR",
    "MESA DIRETORA",
    "COMISSAO",
    "CAMARA MUNICIPAL",
    "BANCADA",
    "BLOCO PARLAMENTAR",
    "TRIBUNAL DE CONTAS",
)

NOMES_EXECUTIVO_EXATOS = {
    "PODER EXECUTIVO",
    "PODER EXECUTIVO MUNICIPAL",
    "EXECUTIVO MUNICIPAL",
    "PREFEITO",
    "PREFEITO MUNICIPAL",
    "PREFEITO MUNICIPAL DE SANTAREM",
    "PREFEITURA MUNICIPAL",
    "PREFEITURA MUNICIPAL DE SANTAREM",
    "PREFEITURA DE SANTAREM",
    "GABINETE DO PREFEITO",
    "CHEFE DO PODER EXECUTIVO",
}

PREFIXOS_EXECUTIVO = (
    "PREFEITURA MUNICIPAL",
    "PODER EXECUTIVO",
    "PREFEITO MUNICIPAL",
    "EXECUTIVO MUNICIPAL",
)


def forcar_https(url: str | None) -> str | None:
    """Troca http:// por https:// nos links retornados pelo SAPL."""
    if not url:
        return None
    return url.replace("http://", "https://", 1)


def normalizar_nome(texto: str) -> str:
    """Remove acentos e deixa MAIÚSCULO para cruzar depois com as diárias da Prefeitura."""
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ASCII", "ignore").decode("ASCII")
    return " ".join(sem_acento.upper().split())


def eh_autor_executivo(autor: dict) -> bool:
    """
    Identifica autores institucionais do Poder Executivo / Prefeito no SAPL,
    garantindo que Mesa Diretora, Comissões, Vereadores e Vice-Prefeito nunca sejam incluídos.
    """
    tipo = autor.get("tipo")
    if tipo in TIPOS_AUTOR_NAO_EXECUTIVO:
        return False

    nome_raw = (autor.get("nome") or "").strip()
    str_raw = (autor.get("__str__") or "").strip()
    texto_completo_norm = normalizar_nome(f"{nome_raw} {str_raw}")

    if any(termo in texto_completo_norm for termo in TERMOS_EXCLUSAO_EXECUTIVO):
        return False

    if tipo == SAPL_TIPO_AUTOR_PREFEITURA:
        return True

    candidatos_norm = {
        normalizar_nome(nome_raw),
        normalizar_nome(str_raw),
        normalizar_nome(str_raw.split(" - ")[0]) if " - " in str_raw else "",
    }
    candidatos_norm.discard("")

    for cand in candidatos_norm:
        if cand in NOMES_EXECUTIVO_EXATOS:
            return True
        if cand.startswith(PREFIXOS_EXECUTIVO):
            return True

    return False


def limpar_html(html: str | None) -> str | None:
    """Remove tags HTML da biografia do SAPL."""
    if not html:
        return None
    texto_limpo = BeautifulSoup(html, "html.parser").get_text(separator=" ", strip=True)
    return " ".join(texto_limpo.split()) or None


def requisitar_pagina(
    sessao: requests.Session, url: str, permitir_404: bool = False, tentativas: int = 3
) -> dict | None:
    """
    Faz o pedido HTTP com até 3 tentativas caso o servidor oscile.
    Se permitir_404=True e o servidor retornar 404, devolve None (fim da paginação).
    """
    for tentativa in range(1, tentativas + 1):
        try:
            resposta = sessao.get(url, timeout=30)
            if permitir_404 and resposta.status_code == 404:
                return None
            resposta.raise_for_status()
            return resposta.json()
        except requests.RequestException as erro:
            if tentativa == tentativas:
                raise
            print(f"  -> Oscilação na rede ({erro}). Tentando novamente ({tentativa}/{tentativas})...")
            time.sleep(2)
    return None


def buscar_todas_paginas(sessao: requests.Session, url_inicial: str) -> list[dict]:
    """Percorre todas as páginas de rotas menores (autores e mandatos)."""
    resultados = []
    url_atual = url_inicial
    pagina = 0

    while url_atual:
        pagina += 1
        dados = requisitar_pagina(sessao, url_atual, permitir_404=(pagina > 1))
        if dados is None:
            break

        resultados.extend(dados.get("results", []))
        proxima = dados.get("pagination", {}).get("links", {}).get("next")
        url_atual = forcar_https(proxima)

    return resultados


def conectar_banco():
    """Abre conexão com o PostgreSQL usando os dados do .env."""
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB"),
        user=os.getenv("POSTGRES_USER"),
        password=os.getenv("POSTGRES_PASSWORD"),
    )


def mapear_autores_parlamentares(sessao: requests.Session) -> dict[int, int]:
    """Cria dicionário {parlamentar_id: autor_id} a partir de base/autor/?tipo=1."""
    print("1/3 - Buscando mapa de autores no SAPL...")
    autores = buscar_todas_paginas(sessao, f"{SAPL_BASE_URL}/api/base/autor/?tipo=1")
    mapa = {
        autor["object_id"]: autor["id"]
        for autor in autores
        if autor.get("tipo") == 1 and autor.get("object_id")
    }
    print(f"  -> {len(mapa)} autores vinculados a parlamentares.")
    return mapa


def importar_vereadores(sessao: requests.Session):
    """Importa apenas os parlamentares com mandato na 20ª Legislatura (2025-2028)."""
    mapa_autores = mapear_autores_parlamentares(sessao)

    print(f"2/3 - Buscando mandatos da 20ª Legislatura (id={LEGISLATURA_ATUAL_ID})...")
    mandatos = buscar_todas_paginas(
        sessao, f"{SAPL_BASE_URL}/api/parlamentares/mandato/?legislatura={LEGISLATURA_ATUAL_ID}"
    )

    status_mandato: dict[int, bool] = {}
    for m in mandatos:
        p_id = m.get("parlamentar")
        if not p_id:
            continue
        em_exercicio = (m.get("tipo_afastamento") is None) and (m.get("tipo_causa_fim_mandato") is None)
        status_mandato[p_id] = status_mandato.get(p_id, False) or em_exercicio

    ids_legislatura = list(status_mandato.keys())
    print(f"  -> {len(ids_legislatura)} parlamentares encontrados na 20ª Legislatura.")

    sql_upsert = """
        INSERT INTO politicos (
            slug, nome_completo, nome_exibicao, nome_normalizado,
            poder, cargo_atual, partido_atual, ativo,
            foto_url, biografia_texto, email, telefone, gabinete,
            sapl_parlamentar_id, sapl_autor_id, fonte_url, atualizado_em
        ) VALUES (
            %(slug)s, %(nome_completo)s, %(nome_exibicao)s, %(nome_normalizado)s,
            'LEGISLATIVO', 'VEREADOR', 'A DEFINIR', %(ativo)s,
            %(foto_url)s, %(biografia_texto)s, %(email)s, %(telefone)s, %(gabinete)s,
            %(sapl_parlamentar_id)s, %(sapl_autor_id)s, %(fonte_url)s, NOW()
        )
        ON CONFLICT (sapl_parlamentar_id) DO UPDATE SET
            slug             = COALESCE(politicos.slug, EXCLUDED.slug),
            nome_completo    = EXCLUDED.nome_completo,
            nome_exibicao    = EXCLUDED.nome_exibicao,
            nome_normalizado = EXCLUDED.nome_normalizado,
            ativo            = EXCLUDED.ativo,
            foto_url         = COALESCE(EXCLUDED.foto_url, politicos.foto_url),
            biografia_texto  = EXCLUDED.biografia_texto,
            email            = EXCLUDED.email,
            telefone         = EXCLUDED.telefone,
            gabinete         = EXCLUDED.gabinete,
            sapl_autor_id    = EXCLUDED.sapl_autor_id,
            fonte_url        = EXCLUDED.fonte_url,
            atualizado_em    = NOW();
    """

    with conectar_banco() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE politicos
                SET ativo = FALSE
                WHERE poder = 'LEGISLATIVO'
                  AND NOT (sapl_parlamentar_id = ANY(%s));
                """,
                (ids_legislatura,),
            )

            for p_id in ids_legislatura:
                p = requisitar_pagina(sessao, f"{SAPL_BASE_URL}/api/parlamentares/parlamentar/{p_id}/")
                if not p:
                    continue

                nome_completo = (p.get("nome_completo") or p.get("nome_parlamentar") or "").strip()
                nome_exibicao = (p.get("nome_parlamentar") or nome_completo).strip()
                link_backend = p.get("link_detail_backend") or f"/parlamentar/{p_id}"

                cur.execute(
                    "SELECT id, slug FROM politicos WHERE sapl_parlamentar_id = %s;",
                    (p_id,),
                )
                existente = cur.fetchone()
                slug_politico = (
                    existente[1]
                    if existente and existente[1]
                    else gerar_slug_unico(
                        cur,
                        nome_exibicao,
                        ignorar_id=existente[0] if existente else None,
                    )
                )

                registro = {
                    "slug": slug_politico,
                    "nome_completo": nome_completo,
                    "nome_exibicao": nome_exibicao,
                    "nome_normalizado": normalizar_nome(nome_completo),
                    "ativo": status_mandato[p_id],
                    "foto_url": forcar_https(p.get("fotografia")),
                    "biografia_texto": limpar_html(p.get("biografia")),
                    "email": (p.get("email") or "").strip() or None,
                    "telefone": (p.get("telefone") or p.get("telefone_celular") or "").strip() or None,
                    "gabinete": (p.get("numero_gab_parlamentar") or "").strip() or None,
                    "sapl_parlamentar_id": p_id,
                    "sapl_autor_id": mapa_autores.get(p_id),
                    "fonte_url": f"{SAPL_BASE_URL}{link_backend}",
                }
                cur.execute(sql_upsert, registro)

        conn.commit()

    print("  -> Vereadores da 20ª Legislatura salvos no banco!")


def importar_materias(sessao: requests.Session, ano: int = 2026, max_paginas: int | None = None):
    """Baixa e salva matérias página por página no banco para não perder progresso."""
    print(f"3/3 - Buscando e salvando matérias legislativas de {ano}...")

    todos_autores_sapl = buscar_todas_paginas(
        sessao, f"{SAPL_BASE_URL}/api/base/autor/?page_size=100"
    )
    mapa_nomes_autores: dict[int, str] = {}
    autores_executivo_sapl: dict[int, str] = {}
    for autor in todos_autores_sapl:
        aid = autor.get("id")
        if not aid:
            continue
        rotulo = (autor.get("__str__") or autor.get("nome") or "").strip()
        if rotulo:
            mapa_nomes_autores[aid] = rotulo
        if eh_autor_executivo(autor):
            autores_executivo_sapl[aid] = rotulo or f"Autor SAPL {aid}"

    if autores_executivo_sapl:
        resumo_exec = ", ".join(f"{aid}: '{nome}'" for aid, nome in autores_executivo_sapl.items())
        print(f"  -> Autores institucionais do Executivo reconhecidos no SAPL: {resumo_exec}")

    sql_materia = """
        INSERT INTO materias_legislativas (
            sapl_materia_id, tipo_id, numero, ano, data_apresentacao,
            ementa, em_tramitacao, texto_original_url, autoria_sapl, fonte_url, atualizado_em
        ) VALUES (
            %(sapl_materia_id)s, %(tipo_id)s, %(numero)s, %(ano)s, %(data_apresentacao)s,
            %(ementa)s, %(em_tramitacao)s, %(texto_original_url)s, %(autoria_sapl)s, %(fonte_url)s, NOW()
        )
        ON CONFLICT (sapl_materia_id) DO UPDATE SET
            tipo_id            = EXCLUDED.tipo_id,
            numero             = EXCLUDED.numero,
            ano                = EXCLUDED.ano,
            data_apresentacao  = EXCLUDED.data_apresentacao,
            ementa             = EXCLUDED.ementa,
            em_tramitacao      = EXCLUDED.em_tramitacao,
            texto_original_url = EXCLUDED.texto_original_url,
            autoria_sapl       = COALESCE(EXCLUDED.autoria_sapl, materias_legislativas.autoria_sapl),
            fonte_url          = EXCLUDED.fonte_url,
            atualizado_em      = NOW()
        RETURNING id;
    """

    sql_autor = """
        INSERT INTO materias_autores (materia_id, politico_id)
        VALUES (%s, %s)
        ON CONFLICT (materia_id, politico_id) DO NOTHING;
    """

    salvas = 0
    vinculos_autores = 0
    vinculos_executivo = 0
    tipos_desconhecidos: set[int] = set()

    url_atual = f"{SAPL_BASE_URL}/api/materia/materialegislativa/?ano={ano}&page_size=100"
    pagina = 0

    with conectar_banco() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "ALTER TABLE materias_legislativas ADD COLUMN IF NOT EXISTS autoria_sapl TEXT;"
            )

            cur.execute("SELECT sapl_tipo_id FROM tipos_materia;")
            tipos_validos = {row[0] for row in cur.fetchall()}

            cur.execute("SELECT sapl_autor_id, id FROM politicos WHERE sapl_autor_id IS NOT NULL;")
            mapa_autor_politico = {row[0]: row[1] for row in cur.fetchall()}

            # Vincula autores institucionais do Executivo exclusivamente ao Prefeito ativo
            cur.execute(
                """
                SELECT id, sapl_autor_id
                FROM politicos
                WHERE poder = 'EXECUTIVO'
                  AND cargo_atual = 'PREFEITO'
                  AND ativo = TRUE
                ORDER BY id
                LIMIT 1;
                """
            )
            prefeito_row = cur.fetchone()
            prefeito_id = prefeito_row[0] if prefeito_row else None

            if prefeito_id and autores_executivo_sapl:
                for aid_exec in autores_executivo_sapl:
                    mapa_autor_politico[aid_exec] = prefeito_id
                if prefeito_row[1] is None:
                    primeiro_aid_exec = next(iter(autores_executivo_sapl))
                    cur.execute(
                        "UPDATE politicos SET sapl_autor_id = %s WHERE id = %s AND sapl_autor_id IS NULL;",
                        (primeiro_aid_exec, prefeito_id),
                    )

            while url_atual:
                pagina += 1
                dados = requisitar_pagina(sessao, url_atual, permitir_404=(pagina > 1))

                if dados is None:
                    print(f"  -> Fim das páginas disponíveis no SAPL (página {pagina} retornou 404).")
                    break

                materias_pagina = dados.get("results", [])

                for m in materias_pagina:
                    tipo_id = m.get("tipo")
                    if tipo_id not in tipos_validos:
                        if tipo_id is not None:
                            tipos_desconhecidos.add(tipo_id)
                        continue

                    materia_sapl_id = m["id"]
                    link_backend = m.get("link_detail_backend") or f"/materia/{materia_sapl_id}"
                    ementa = (m.get("ementa") or m.get("__str__") or "Sem ementa").strip()
                    autores_ids = m.get("autores", [])
                    autoria_sapl = (
                        "; ".join(
                            mapa_nomes_autores[aid]
                            for aid in autores_ids
                            if aid in mapa_nomes_autores
                        )
                        or None
                    )

                    registro = {
                        "sapl_materia_id": materia_sapl_id,
                        "tipo_id": tipo_id,
                        "numero": m.get("numero") or 0,
                        "ano": m.get("ano") or ano,
                        "data_apresentacao": m.get("data_apresentacao") or None,
                        "ementa": ementa,
                        "em_tramitacao": bool(m.get("em_tramitacao", False)),
                        "texto_original_url": forcar_https(m.get("texto_original")),
                        "autoria_sapl": autoria_sapl,
                        "fonte_url": f"{SAPL_BASE_URL}{link_backend}",
                    }

                    cur.execute(sql_materia, registro)
                    materia_db_id = cur.fetchone()[0]
                    salvas += 1

                    for autor_sapl_id in autores_ids:
                        politico_id = mapa_autor_politico.get(autor_sapl_id)
                        if politico_id:
                            cur.execute(sql_autor, (materia_db_id, politico_id))
                            vinculos_autores += 1
                            if prefeito_id and politico_id == prefeito_id:
                                vinculos_executivo += 1

                # Grava no banco ao final de cada página baixada
                conn.commit()

                if pagina == 1 or pagina % 10 == 0:
                    total_paginas = dados.get("pagination", {}).get("total_pages", "?")
                    print(f"  -> Página {pagina}/{total_paginas} | {salvas} matérias salvas no banco...")

                if max_paginas and pagina >= max_paginas:
                    break

                proxima = dados.get("pagination", {}).get("links", {}).get("next")
                url_atual = forcar_https(proxima)

    print(
        f"  -> Total final: {salvas} matérias salvas | {vinculos_autores} vínculos de autoria "
        f"({vinculos_executivo} vinculados ao Prefeito)."
    )
    if tipos_desconhecidos:
        print(f"  -> Aviso: tipos não cadastrados encontrados: {sorted(tipos_desconhecidos)}")


def garantir_schema_votacoes(cur):
    """Garante que as tabelas e índices de votação existam no PostgreSQL."""
    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS registros_votacao (
            id                    SERIAL PRIMARY KEY,
            sapl_votacao_id       INT NOT NULL UNIQUE,
            materia_id            INT NOT NULL REFERENCES materias_legislativas(id) ON DELETE CASCADE,
            sapl_ordem_id         INT,
            sapl_expediente_id    INT,
            data_hora             TIMESTAMPTZ,
            resultado             VARCHAR(120) NOT NULL,
            natureza_resultado    CHAR(1),
            observacao            TEXT,
            votos_sim             INT NOT NULL DEFAULT 0,
            votos_nao             INT NOT NULL DEFAULT 0,
            votos_abstencoes      INT NOT NULL DEFAULT 0,
            possui_votos_nominais BOOLEAN NOT NULL DEFAULT FALSE,
            atualizado_em         TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS votos_parlamentares (
            id              SERIAL PRIMARY KEY,
            sapl_voto_id    INT NOT NULL UNIQUE,
            votacao_id      INT NOT NULL REFERENCES registros_votacao(id) ON DELETE CASCADE,
            politico_id     INT NOT NULL REFERENCES politicos(id) ON DELETE CASCADE,
            voto            VARCHAR(30) NOT NULL,
            data_hora       TIMESTAMPTZ,
            UNIQUE (votacao_id, politico_id)
        );

        CREATE INDEX IF NOT EXISTS idx_registros_votacao_materia
            ON registros_votacao(materia_id, data_hora DESC);
        CREATE INDEX IF NOT EXISTS idx_votos_parlamentares_votacao
            ON votos_parlamentares(votacao_id);
        CREATE INDEX IF NOT EXISTS idx_votos_parlamentares_politico
            ON votos_parlamentares(politico_id);
        """
    )


def importar_votacoes(sessao: requests.Session, ano: int = 2026):
    """
    Importa registros de votação (simbólicas e nominais) e votos individuais por parlamentar
    do SAPL referentes às matérias de `ano` presentes em `materias_legislativas`.
    """
    print(f"4/4 - Buscando e salvando votações plenárias de {ano}...")

    tipos_resultado_raw = buscar_todas_paginas(
        sessao, f"{SAPL_BASE_URL}/api/sessao/tiporesultadovotacao/?page_size=100"
    )
    mapa_tipos_resultado: dict[int, tuple[str, str | None]] = {}
    for tr in tipos_resultado_raw:
        tr_id = tr.get("id")
        if tr_id is not None:
            nome_res = (tr.get("nome") or tr.get("__str__") or "Resultado registrado").strip()
            nat_raw = (tr.get("natureza") or "").strip()[:1] or None
            mapa_tipos_resultado[tr_id] = (nome_res, nat_raw)

    registros_raw = buscar_todas_paginas(
        sessao,
        f"{SAPL_BASE_URL}/api/sessao/registrovotacao/?data_hora__year={ano}&page_size=100",
    )
    print(f"  -> {len(registros_raw)} registros de votação encontrados no SAPL em {ano}.")

    # No SAPL de Santarém os filtros aninhados em votoparlamentar são ignorados pela API;
    # percorremos em ordem decrescente de ID até ultrapassar os registros de votação do ano.
    ids_votacoes_ano = {rv["id"] for rv in registros_raw if rv.get("id")}
    min_votacao_id = min(ids_votacoes_ano) if ids_votacoes_ano else 0
    votos_por_votacao_sapl: dict[int, list[dict]] = {}

    if ids_votacoes_ano:
        url_vp = f"{SAPL_BASE_URL}/api/sessao/votoparlamentar/?o=-id&page_size=100"
        pagina_vp = 0
        while url_vp:
            pagina_vp += 1
            dados_vp = requisitar_pagina(sessao, url_vp, permitir_404=(pagina_vp > 1))
            if dados_vp is None:
                break
            resultados_vp = dados_vp.get("results", [])
            if not resultados_vp:
                break

            algum_do_periodo = False
            for vp in resultados_vp:
                vot_id = vp.get("votacao")
                dh_vp = vp.get("data_hora") or ""
                if vot_id in ids_votacoes_ano:
                    votos_por_votacao_sapl.setdefault(vot_id, []).append(vp)
                    algum_do_periodo = True
                elif dh_vp.startswith(str(ano)) or (vot_id and vot_id >= min_votacao_id):
                    algum_do_periodo = True

            if not algum_do_periodo and all(
                (vp.get("votacao") or 0) < min_votacao_id for vp in resultados_vp
            ):
                break

            proxima_vp = dados_vp.get("pagination", {}).get("links", {}).get("next")
            url_vp = forcar_https(proxima_vp)

    sql_upsert_votacao = """
        INSERT INTO registros_votacao (
            sapl_votacao_id, materia_id, sapl_ordem_id, sapl_expediente_id,
            data_hora, resultado, natureza_resultado, observacao,
            votos_sim, votos_nao, votos_abstencoes, possui_votos_nominais, atualizado_em
        ) VALUES (
            %(sapl_votacao_id)s, %(materia_id)s, %(sapl_ordem_id)s, %(sapl_expediente_id)s,
            %(data_hora)s, %(resultado)s, %(natureza_resultado)s, %(observacao)s,
            %(votos_sim)s, %(votos_nao)s, %(votos_abstencoes)s, %(possui_votos_nominais)s, NOW()
        )
        ON CONFLICT (sapl_votacao_id) DO UPDATE SET
            materia_id            = EXCLUDED.materia_id,
            sapl_ordem_id         = EXCLUDED.sapl_ordem_id,
            sapl_expediente_id    = EXCLUDED.sapl_expediente_id,
            data_hora             = EXCLUDED.data_hora,
            resultado             = EXCLUDED.resultado,
            natureza_resultado    = EXCLUDED.natureza_resultado,
            observacao            = EXCLUDED.observacao,
            votos_sim             = EXCLUDED.votos_sim,
            votos_nao             = EXCLUDED.votos_nao,
            votos_abstencoes      = EXCLUDED.votos_abstencoes,
            possui_votos_nominais = EXCLUDED.possui_votos_nominais,
            atualizado_em         = NOW()
        RETURNING id;
    """

    sql_upsert_voto_parl = """
        INSERT INTO votos_parlamentares (
            sapl_voto_id, votacao_id, politico_id, voto, data_hora
        ) VALUES (
            %(sapl_voto_id)s, %(votacao_id)s, %(politico_id)s, %(voto)s, %(data_hora)s
        )
        ON CONFLICT (sapl_voto_id) DO UPDATE SET
            votacao_id  = EXCLUDED.votacao_id,
            politico_id = EXCLUDED.politico_id,
            voto        = EXCLUDED.voto,
            data_hora   = EXCLUDED.data_hora;
    """

    votacoes_salvas = 0
    votacoes_ignoradas_fora_2026 = 0
    votos_nominais_salvos = 0

    with conectar_banco() as conn:
        with conn.cursor() as cur:
            garantir_schema_votacoes(cur)

            cur.execute(
                "SELECT sapl_materia_id, id FROM materias_legislativas WHERE ano = %s;",
                (ano,),
            )
            mapa_materia_db = {row[0]: row[1] for row in cur.fetchall()}

            cur.execute(
                "SELECT sapl_parlamentar_id, id FROM politicos WHERE sapl_parlamentar_id IS NOT NULL;"
            )
            mapa_parlamentar_politico = {row[0]: row[1] for row in cur.fetchall()}

            for rv in registros_raw:
                sapl_votacao_id = rv.get("id")
                sapl_materia_id = rv.get("materia")
                if not sapl_votacao_id or sapl_materia_id not in mapa_materia_db:
                    votacoes_ignoradas_fora_2026 += 1
                    continue

                materia_db_id = mapa_materia_db[sapl_materia_id]
                tr_id = rv.get("tipo_resultado_votacao")
                resultado_txt, natureza = mapa_tipos_resultado.get(
                    tr_id, ("Resultado registrado", None)
                )
                observacao = (rv.get("observacao") or "").strip() or None

                votos_brutos = votos_por_votacao_sapl.get(sapl_votacao_id, [])
                votos_validos = [
                    vp
                    for vp in votos_brutos
                    if vp.get("id") and vp.get("parlamentar") in mapa_parlamentar_politico
                ]

                cur.execute(
                    sql_upsert_votacao,
                    {
                        "sapl_votacao_id": sapl_votacao_id,
                        "materia_id": materia_db_id,
                        "sapl_ordem_id": rv.get("ordem"),
                        "sapl_expediente_id": rv.get("expediente"),
                        "data_hora": rv.get("data_hora") or None,
                        "resultado": resultado_txt,
                        "natureza_resultado": natureza,
                        "observacao": observacao,
                        "votos_sim": int(rv.get("numero_votos_sim") or 0),
                        "votos_nao": int(rv.get("numero_votos_nao") or 0),
                        "votos_abstencoes": int(rv.get("numero_abstencoes") or 0),
                        "possui_votos_nominais": len(votos_validos) > 0,
                    },
                )
                votacao_db_id = cur.fetchone()[0]
                votacoes_salvas += 1

                for vp in votos_validos:
                    cur.execute(
                        sql_upsert_voto_parl,
                        {
                            "sapl_voto_id": vp["id"],
                            "votacao_id": votacao_db_id,
                            "politico_id": mapa_parlamentar_politico[vp["parlamentar"]],
                            "voto": (vp.get("voto") or "Registrado").strip(),
                            "data_hora": vp.get("data_hora") or rv.get("data_hora") or None,
                        },
                    )
                    votos_nominais_salvos += 1

        conn.commit()

    print(
        f"  -> Votações salvas (matérias de {ano}): {votacoes_salvas} "
        f"(ignoradas de outros anos: {votacoes_ignoradas_fora_2026}) | "
        f"Votos nominais salvos: {votos_nominais_salvos}."
    )


if __name__ == "__main__":
    modo_teste = "--teste" in sys.argv
    apenas_materias = "--apenas-materias" in sys.argv
    apenas_votacoes = "--apenas-votacoes" in sys.argv
    limite = 2 if modo_teste else None

    if modo_teste:
        print("=== MODO TESTE ATIVADO (baixando apenas 2 páginas de matérias) ===")

    with requests.Session() as sessao:
        if apenas_votacoes:
            importar_votacoes(sessao, ano=2026)
        elif apenas_materias:
            importar_materias(sessao, ano=2026, max_paginas=limite)
        else:
            importar_vereadores(sessao)
            importar_materias(sessao, ano=2026, max_paginas=limite)
            importar_votacoes(sessao, ano=2026)

    print("ETL do SAPL finalizado com sucesso!")