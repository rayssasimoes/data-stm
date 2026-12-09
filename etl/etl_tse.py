import csv
import os
import unicodedata
import zipfile
from decimal import Decimal
from pathlib import Path

import psycopg
import requests
from dotenv import load_dotenv

from slug_utils import gerar_slug_unico

RAIZ_PROJETO = Path(__file__).resolve().parent.parent
load_dotenv(RAIZ_PROJETO / ".env")

PASTA_TSE = Path(__file__).resolve().parent / "dados_tse"
ARQUIVO_CANDIDATOS = PASTA_TSE / "consulta_cand_2024_PA.csv"
ARQUIVO_BENS = PASTA_TSE / "bem_candidato_2024_PA.csv"
ARQUIVO_VOTACAO = PASTA_TSE / "votacao_candidato_munzona_2024_PA.csv"
PASTA_FOTOS_BACKEND = RAIZ_PROJETO / "backend" / "src" / "assets" / "fotos"

FONTE_TSE_URL = "https://dadosabertos.tse.jus.br/dataset/candidatos-2024"
URL_ZIP_CANDIDATOS = "https://cdn.tse.jus.br/estatistica/sead/odsele/consulta_cand/consulta_cand_2024.zip"
URL_ZIP_BENS = "https://cdn.tse.jus.br/estatistica/sead/odsele/bem_candidato/bem_candidato_2024.zip"
URL_ZIP_VOTACAO = "https://cdn.tse.jus.br/estatistica/sead/odsele/votacao_candidato_munzona/votacao_candidato_munzona_2024.zip"

DIVULGACAND_BUSCA_URL = (
    "https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura/buscar/"
    "2024/05355/2045202024/candidato/{sq_candidato}"
)


def normalizar_nome(texto: str) -> str:
    """Remove acentos e deixa MAIÚSCULO para cruzar nomes entre TSE, SAPL e Prefeitura."""
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ASCII", "ignore").decode("ASCII")
    return " ".join(sem_acento.upper().split())


def conectar_banco():
    """Abre conexão com o PostgreSQL usando os dados do .env."""
    return psycopg.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB"),
        user=os.getenv("POSTGRES_USER"),
        password=os.getenv("POSTGRES_PASSWORD"),
    )


def garantir_foto_executivo_tse(sq_candidato: str) -> str | None:
    """
    Busca a foto oficial do candidato no DivulgaCandContas (TSE 2024 - Santarém/PA 05355)
    e salva localmente em backend/public/fotos/ (evitando bloqueio 403 de hotlink/CORS do TSE).
    """
    if not sq_candidato:
        return None

    PASTA_FOTOS_BACKEND.mkdir(parents=True, exist_ok=True)
    nome_arquivo = f"tse-{sq_candidato}.jpg"
    destino = PASTA_FOTOS_BACKEND / nome_arquivo
    caminho_relativo = f"/fotos/{nome_arquivo}"

    if destino.exists() and destino.stat().st_size > 1024:
        return caminho_relativo

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DataSTMETL/1.0",
        "Accept": "application/json",
    }
    try:
        url_cand = DIVULGACAND_BUSCA_URL.format(sq_candidato=sq_candidato)
        resp = requests.get(url_cand, headers=headers, timeout=20)
        resp.raise_for_status()
        foto_tse_url = (resp.json().get("fotoUrl") or "").strip()
        if not foto_tse_url:
            return None

        resp_img = requests.get(
            foto_tse_url,
            headers={"User-Agent": headers["User-Agent"]},
            timeout=20,
        )
        resp_img.raise_for_status()
        content_type = (resp_img.headers.get("Content-Type") or "").lower()
        if not content_type.startswith("image/") or len(resp_img.content) <= 1024:
            return None

        destino.write_bytes(resp_img.content)
        print(f"  -> Foto oficial do TSE salva: {nome_arquivo} ({len(resp_img.content)} bytes)")
        return caminho_relativo
    except Exception as erro:
        print(f"  -> Aviso: não foi possível baixar foto do TSE para SQ={sq_candidato}: {erro}")
        return None


def garantir_arquivo_tse(url_zip: str, destino_csv: Path):
    """
    Baixa o .zip oficial do TSE se o CSV do Pará ainda não existir localmente,
    extrai apenas o arquivo do Pará e apaga o .zip temporário.
    """
    if destino_csv.exists():
        print(f"  -> Arquivo já existe localmente: {destino_csv.name} (pulando download).")
        return

    PASTA_TSE.mkdir(parents=True, exist_ok=True)
    zip_temporario = PASTA_TSE / f"{destino_csv.stem}.zip"

    print(f"  -> Baixando {url_zip.split('/')[-1]} do TSE (pode levar alguns segundos)...")
    headers = {"User-Agent": "DataSTMETL/1.0"}

    try:
        with requests.get(url_zip, headers=headers, stream=True, timeout=120) as resp:
            resp.raise_for_status()
            baixado_mb = 0
            with open(zip_temporario, "wb") as arquivo_zip:
                for pedaco in resp.iter_content(chunk_size=1024 * 1024):
                    if pedaco:
                        arquivo_zip.write(pedaco)
                        baixado_mb += len(pedaco) / (1024 * 1024)
                        print(f"\r     Baixado: {baixado_mb:.1f} MB", end="", flush=True)
        print()

        print(f"  -> Extraindo apenas {destino_csv.name}...")
        with zipfile.ZipFile(zip_temporario, "r") as zf:
            membro = next(
                (nome for nome in zf.namelist() if nome.upper().endswith(destino_csv.name.upper())),
                None,
            )
            if not membro:
                raise FileNotFoundError(f"Arquivo {destino_csv.name} não encontrado dentro do ZIP do TSE.")

            with zf.open(membro) as origem, open(destino_csv, "wb") as destino:
                destino.write(origem.read())

        print(f"  -> {destino_csv.name} pronto!")
    finally:
        zip_temporario.unlink(missing_ok=True)


def carregar_bens_por_candidato() -> dict[str, Decimal]:
    """Soma o patrimônio declarado de cada candidato do Pará pelo código SQ_CANDIDATO."""
    print("2/4 - Somando bens declarados no arquivo do TSE...")
    totais: dict[str, Decimal] = {}

    with open(ARQUIVO_BENS, mode="r", encoding="latin1", newline="") as arquivo:
        leitor = csv.DictReader(arquivo, delimiter=";")
        for linha in leitor:
            sq = (linha.get("SQ_CANDIDATO") or "").strip()
            valor_txt = (linha.get("VR_BEM_CANDIDATO") or "0").strip().replace(",", ".")
            if not sq:
                continue
            try:
                valor = Decimal(valor_txt)
            except Exception:
                valor = Decimal("0.00")
            totais[sq] = totais.get(sq, Decimal("0.00")) + valor

    print(f"  -> Patrimônio calculado para {len(totais)} candidatos do Pará.")
    return totais


def carregar_votos_santarem() -> dict[tuple[str, int], int]:
    """
    Soma os votos nominais válidos em Santarém-PA por (SQ_CANDIDATO, NR_TURNO),
    agregando todas as zonas eleitorais do município sem misturar 1º e 2º turno.
    """
    print("2.5/4 - Somando votos nominais válidos por zona eleitoral em Santarém-PA...")
    votos_por_sq_turno: dict[tuple[str, int], int] = {}

    with open(ARQUIVO_VOTACAO, mode="r", encoding="latin1", newline="") as arquivo:
        leitor = csv.DictReader(arquivo, delimiter=";")
        for linha in leitor:
            municipio = normalizar_nome(linha.get("NM_MUNICIPIO") or "")
            if municipio != "SANTAREM":
                continue

            sq = (linha.get("SQ_CANDIDATO") or "").strip()
            if not sq:
                continue

            turno = int(linha.get("NR_TURNO") or 1)
            votos_txt = (
                linha.get("QT_VOTOS_NOMINAIS_VALIDOS")
                or linha.get("QT_VOTOS_NOMINAIS")
                or "0"
            ).strip()
            try:
                qtd_votos = int(votos_txt)
            except ValueError:
                qtd_votos = 0

            chave = (sq, turno)
            votos_por_sq_turno[chave] = votos_por_sq_turno.get(chave, 0) + qtd_votos

    print(f"  -> Votação nominal totalizada para {len(votos_por_sq_turno)} registros (candidato/turno) em Santarém.")
    return votos_por_sq_turno


def carregar_eleitos_santarem() -> list[dict]:
    """Filtra apenas os eleitos em Santarém-PA (Prefeito, Vice e Vereadores)."""
    print("3/4 - Lendo candidatos de Santarém-PA no CSV do TSE...")
    candidatos_por_sq: dict[str, dict] = {}

    with open(ARQUIVO_CANDIDATOS, mode="r", encoding="latin1", newline="") as arquivo:
        leitor = csv.DictReader(arquivo, delimiter=";")
        for linha in leitor:
            municipio = normalizar_nome(linha.get("NM_UE") or "")
            if municipio != "SANTAREM":
                continue

            cargo = (linha.get("DS_CARGO") or "").strip().upper()
            if cargo not in {"PREFEITO", "VICE-PREFEITO", "VEREADOR"}:
                continue

            sq = (linha.get("SQ_CANDIDATO") or "").strip()
            turno = int(linha.get("NR_TURNO") or 1)

            anterior = candidatos_por_sq.get(sq)
            if anterior is None or turno > anterior["turno"]:
                candidatos_por_sq[sq] = {
                    "sq_candidato": sq,
                    "turno": turno,
                    "cargo": cargo,
                    "nome_completo": (linha.get("NM_CANDIDATO") or "").strip(),
                    "nome_urna": (linha.get("NM_URNA_CANDIDATO") or "").strip(),
                    "partido": (linha.get("SG_PARTIDO") or "").strip(),
                    "situacao": (linha.get("DS_SIT_TOT_TURNO") or "").strip().upper(),
                }

    eleitos = [
        c for c in candidatos_por_sq.values()
        if c["situacao"].startswith("ELEITO")
        or (c["cargo"] == "VEREADOR" and c["situacao"] == "SUPLENTE")
    ]
    print(f"  -> {len(eleitos)} eleitos encontrados para Santarém.")
    return eleitos


def importar_tse():
    print("1/4 - Verificando arquivos do TSE...")
    garantir_arquivo_tse(URL_ZIP_CANDIDATOS, ARQUIVO_CANDIDATOS)
    garantir_arquivo_tse(URL_ZIP_BENS, ARQUIVO_BENS)
    garantir_arquivo_tse(URL_ZIP_VOTACAO, ARQUIVO_VOTACAO)

    bens_por_sq = carregar_bens_por_candidato()
    votos_por_sq_turno = carregar_votos_santarem()
    eleitos = carregar_eleitos_santarem()

    print("4/4 - Atualizando políticos e salvando histórico eleitoral de 2024...")

    sql_historico = """
        INSERT INTO historico_eleitoral (
            politico_id, ano_eleicao, cargo, partido_sigla,
            situacao, votos_recebidos, total_bens_declarados, fonte_url
        ) VALUES (
            %(politico_id)s, 2024, %(cargo)s, %(partido_sigla)s,
            %(situacao)s, %(votos_recebidos)s, %(total_bens_declarados)s, %(fonte_url)s
        )
        ON CONFLICT (politico_id, ano_eleicao) DO UPDATE SET
            cargo                 = EXCLUDED.cargo,
            partido_sigla         = EXCLUDED.partido_sigla,
            situacao              = EXCLUDED.situacao,
            votos_recebidos       = COALESCE(EXCLUDED.votos_recebidos, historico_eleitoral.votos_recebidos),
            total_bens_declarados = COALESCE(EXCLUDED.total_bens_declarados, historico_eleitoral.total_bens_declarados),
            fonte_url             = EXCLUDED.fonte_url;
    """

    atualizados_vereadores = 0
    votos_preenchidos = 0
    nao_encontrados = []

    with conectar_banco() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "ALTER TABLE historico_eleitoral ADD COLUMN IF NOT EXISTS votos_recebidos INT;"
            )

            cur.execute(
                "SELECT id, nome_normalizado, nome_exibicao FROM politicos WHERE poder = 'LEGISLATIVO';"
            )
            vereadores_banco = cur.fetchall()
            por_nome_completo = {row[1]: row[0] for row in vereadores_banco}
            por_nome_urna = {normalizar_nome(row[2]): row[0] for row in vereadores_banco}

            for c in eleitos:
                sq = c["sq_candidato"]
                nome_comp_norm = normalizar_nome(c["nome_completo"])
                nome_urna_norm = normalizar_nome(c["nome_urna"])
                politico_id = None

                if c["cargo"] in {"PREFEITO", "VICE-PREFEITO"}:
                    cargo_db = "PREFEITO" if c["cargo"] == "PREFEITO" else "VICE_PREFEITO"
                    autor_sapl = 22 if cargo_db == "PREFEITO" else None
                    foto_executivo_url = garantir_foto_executivo_tse(sq)
                    nome_exibicao_exec = c["nome_urna"] or c["nome_completo"]

                    cur.execute(
                        "SELECT id, slug FROM politicos WHERE tse_sq_candidato = %s;",
                        (sq,),
                    )
                    existente_exec = cur.fetchone()
                    slug_exec = (
                        existente_exec[1]
                        if existente_exec and existente_exec[1]
                        else gerar_slug_unico(
                            cur,
                            nome_exibicao_exec,
                            ignorar_id=existente_exec[0] if existente_exec else None,
                        )
                    )

                    cur.execute(
                        """
                        INSERT INTO politicos (
                            slug, nome_completo, nome_exibicao, nome_normalizado,
                            poder, cargo_atual, partido_atual, ativo, foto_url,
                            tse_sq_candidato, sapl_autor_id, fonte_url, atualizado_em
                        ) VALUES (
                            %(slug)s, %(nome_completo)s, %(nome_exibicao)s, %(nome_normalizado)s,
                            'EXECUTIVO', %(cargo_atual)s, %(partido_atual)s, TRUE, %(foto_url)s,
                            %(tse_sq_candidato)s, %(sapl_autor_id)s, %(fonte_url)s, NOW()
                        )
                        ON CONFLICT (tse_sq_candidato) DO UPDATE SET
                            slug             = COALESCE(politicos.slug, EXCLUDED.slug),
                            nome_completo    = EXCLUDED.nome_completo,
                            nome_exibicao    = EXCLUDED.nome_exibicao,
                            nome_normalizado = EXCLUDED.nome_normalizado,
                            partido_atual    = EXCLUDED.partido_atual,
                            foto_url         = COALESCE(EXCLUDED.foto_url, politicos.foto_url),
                            sapl_autor_id    = COALESCE(EXCLUDED.sapl_autor_id, politicos.sapl_autor_id),
                            atualizado_em    = NOW()
                        RETURNING id;
                        """,
                        {
                            "slug": slug_exec,
                            "nome_completo": c["nome_completo"],
                            "nome_exibicao": nome_exibicao_exec,
                            "nome_normalizado": nome_comp_norm,
                            "cargo_atual": cargo_db,
                            "partido_atual": c["partido"],
                            "foto_url": foto_executivo_url,
                            "tse_sq_candidato": sq,
                            "sapl_autor_id": autor_sapl,
                            "fonte_url": FONTE_TSE_URL,
                        },
                    )
                    politico_id = cur.fetchone()[0]
                    print(f"  -> Executivo salvo: {c['nome_urna']} ({cargo_db} - {c['partido']}) | foto={foto_executivo_url}")

                else:
                    politico_id = por_nome_completo.get(nome_comp_norm) or por_nome_urna.get(nome_urna_norm)

                    if politico_id:
                        cur.execute(
                            """
                            UPDATE politicos
                            SET partido_atual    = %s,
                                tse_sq_candidato = %s,
                                atualizado_em    = NOW()
                            WHERE id = %s;
                            """,
                            (c["partido"], sq, politico_id),
                        )
                        atualizados_vereadores += 1
                    elif c["situacao"].startswith("ELEITO"):
                        nao_encontrados.append(f"{c['nome_urna']} ({c['nome_completo']})")

                if politico_id:
                    votos_cand = votos_por_sq_turno.get((sq, c["turno"]))
                    if votos_cand is not None:
                        votos_preenchidos += 1

                    cur.execute(
                        sql_historico,
                        {
                            "politico_id": politico_id,
                            "cargo": c["cargo"],
                            "partido_sigla": c["partido"],
                            "situacao": c["situacao"],
                            "votos_recebidos": votos_cand,
                            "total_bens_declarados": bens_por_sq.get(sq),
                            "fonte_url": FONTE_TSE_URL,
                        },
                    )

        conn.commit()

    print(
        f"  -> {atualizados_vereadores} vereadores atualizados com partido e código TSE | "
        f"{votos_preenchidos} registros com votos_recebidos preenchidos."
    )
    if nao_encontrados:
        print("  -> Atenção: vereadores do TSE não cruzados automaticamente (diferença na grafia do nome):")
        for nome in nao_encontrados:
            print(f"     * {nome}")


if __name__ == "__main__":
    importar_tse()
    print("ETL do TSE finalizado com sucesso!")