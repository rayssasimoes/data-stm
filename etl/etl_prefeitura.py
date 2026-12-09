import os
import re
import sys
import time
import unicodedata
from datetime import datetime
from decimal import Decimal
from pathlib import Path

import psycopg
import requests
from dotenv import load_dotenv

RAIZ_PROJETO = Path(__file__).resolve().parent.parent
load_dotenv(RAIZ_PROJETO / ".env")

PREFEITURA_API_URL = "https://transparencia.santarem.pa.gov.br/api/v1"
PREFEITURA_SITE_URL = "https://transparencia.santarem.pa.gov.br"

MESES_INGLES = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


def normalizar_nome(texto: str) -> str:
    """Remove acentos e deixa MAIÚSCULO para cruzar nomes com segurança."""
    sem_acento = unicodedata.normalize("NFKD", texto).encode("ASCII", "ignore").decode("ASCII")
    return " ".join(sem_acento.upper().split())


def converter_moeda(valor_texto: str | None) -> Decimal:
    """Converte 'R$ 2.360,00' (inclusive com espaços invisíveis) em Decimal('2360.00')."""
    if not valor_texto:
        return Decimal("0.00")
    limpo = re.sub(r"[^\d,.-]", "", valor_texto)  # Mantém só números, ponto, vírgula e sinal
    limpo = limpo.replace(".", "").replace(",", ".")
    return Decimal(limpo) if limpo else Decimal("0.00")


def converter_data_br(data_texto: str | None):
    """Converte '16/10/2026' para objeto date do Python (2026-10-16)."""
    if not data_texto:
        return None
    try:
        return datetime.strptime(data_texto.strip(), "%d/%m/%Y").date()
    except ValueError:
        return None


def extrair_secretaria(titulo: str) -> str | None:
    """
    Extrai a sigla da secretaria de títulos como:
    'EXECUÇÃO DAS OBRAS DE ENGENHARIA - SEMED - AGOSTO DE 2026' -> 'SEMED'
    """
    partes = [p.strip() for p in titulo.split("-")]
    if len(partes) >= 2 and 2 <= len(partes[1]) <= 15:
        return partes[1].upper()
    return None


def conectar_banco():
    """Abre conexão com o PostgreSQL usando os dados do .env."""
    return psycopg.connect(
        host="localhost",
        port=os.getenv("POSTGRES_PORT", "5432"),
        dbname=os.getenv("POSTGRES_DB"),
        user=os.getenv("POSTGRES_USER"),
        password=os.getenv("POSTGRES_PASSWORD"),
    )


def importar_obras(sessao: requests.Session, ano: int = 2026):
    """Coleta a lista de relatórios mensais de obras por secretaria."""
    print(f"1/2 - Buscando relatórios de obras de {ano}...")
    url = f"{PREFEITURA_API_URL}/portal/publicacoes/documentos/execucao-de-obras-e-servicos-de-engenharia/exercicio/{ano}"

    resposta = sessao.get(url, timeout=30)
    resposta.raise_for_status()
    itens = resposta.json().get("data", [])

    sql_upsert = """
        INSERT INTO relatorios_obras (
            slug, token_documento, titulo, secretaria, exercicio,
            data_publicacao, arquivo_url, pagina_portal_url, coletado_em
        ) VALUES (
            %(slug)s, %(token_documento)s, %(titulo)s, %(secretaria)s, %(exercicio)s,
            %(data_publicacao)s, %(arquivo_url)s, %(pagina_portal_url)s, NOW()
        )
        ON CONFLICT (slug) DO UPDATE SET
            token_documento   = EXCLUDED.token_documento,
            titulo            = EXCLUDED.titulo,
            secretaria        = EXCLUDED.secretaria,
            data_publicacao   = EXCLUDED.data_publicacao,
            arquivo_url       = EXCLUDED.arquivo_url,
            pagina_portal_url = EXCLUDED.pagina_portal_url,
            coletado_em       = NOW();
    """

    salvos = 0
    with conectar_banco() as conn:
        with conn.cursor() as cur:
            for item in itens:
                slug = item.get("slug")
                if not slug:
                    continue

                doc = item.get("document") or {}
                url_obj = item.get("url") or {}
                titulo = (doc.get("title") or slug).strip()

                registro = {
                    "slug": slug,
                    "token_documento": doc.get("token"),
                    "titulo": titulo,
                    "secretaria": extrair_secretaria(titulo),
                    "exercicio": ano,
                    "data_publicacao": converter_data_br(doc.get("publication_at")),
                    "arquivo_url": doc.get("url"),
                    "pagina_portal_url": url_obj.get("url")
                    or f"{PREFEITURA_SITE_URL}/obras/execucao-de-obras-e-servicos-de-engenharia/{slug}",
                }
                cur.execute(sql_upsert, registro)
                salvos += 1

        conn.commit()

    print(f"  -> {salvos} relatórios de obras salvos no banco.")


def importar_diarias(sessao: requests.Session, ano: int = 2026, meses: list[str] | None = None):
    """Coleta diárias de 2026 e vincula apenas aos políticos cadastrados no banco."""
    lista_meses = meses or MESES_INGLES
    print(f"2/2 - Buscando diárias de {ano} ({len(lista_meses)} mês(es))...")

    sql_upsert = """
        INSERT INTO diarias (
            codigo_empenho_unico, politico_id, unidade_numero, unidade_nome,
            numero_empenho, data_empenho, valor, devolucao, historico, fonte_url, coletado_em
        ) VALUES (
            %(codigo_empenho_unico)s, %(politico_id)s, %(unidade_numero)s, %(unidade_nome)s,
            %(numero_empenho)s, %(data_empenho)s, %(valor)s, %(devolucao)s, %(historico)s, %(fonte_url)s, NOW()
        )
        ON CONFLICT (codigo_empenho_unico) DO UPDATE SET
            politico_id    = EXCLUDED.politico_id,
            unidade_numero = EXCLUDED.unidade_numero,
            unidade_nome   = EXCLUDED.unidade_nome,
            data_empenho   = EXCLUDED.data_empenho,
            valor          = EXCLUDED.valor,
            devolucao      = EXCLUDED.devolucao,
            historico      = EXCLUDED.historico,
            fonte_url      = EXCLUDED.fonte_url,
            coletado_em    = NOW();
    """

    salvas = 0
    ignoradas_nao_politico = 0

    with conectar_banco() as conn:
        with conn.cursor() as cur:
            # Carrega do banco os políticos cadastrados: {NOME_NORMALIZADO: id}
            cur.execute("SELECT nome_normalizado, id FROM politicos;")
            mapa_politicos = {row[0]: row[1] for row in cur.fetchall()}

            for indice, mes in enumerate(lista_meses):
                if indice > 0:
                    time.sleep(1.1)  # Respeita o limite de 60 requisições/minuto da Prefeitura

                url = f"{PREFEITURA_API_URL}/diarias/{ano}/{mes}"
                resposta = sessao.get(url, timeout=30)

                if resposta.status_code == 404:
                    print(f"  -> {mes}/{ano}: sem registros publicados.")
                    continue

                resposta.raise_for_status()
                unidades = resposta.json().get("data", [])
                salvas_mes = 0

                for unidade in unidades:
                    unidade_num = str(unidade.get("unit_number") or "")
                    unidade_nome = (unidade.get("unit_name") or "").strip()

                    for d in unidade.get("diaries", []):
                        favorecido = (d.get("favorecido") or "").strip()
                        politico_id = mapa_politicos.get(normalizar_nome(favorecido))

                        if not politico_id:
                            ignoradas_nao_politico += 1
                            continue

                        link = (d.get("link") or "").strip()
                        codigo_final = link.rstrip("/").split("/")[-1] if link else d.get("numero_empenho")
                        codigo_unico = f"{ano}-{codigo_final}"

                        data_emp = converter_data_br(d.get("data_empenho"))
                        if not data_emp:
                            continue

                        registro = {
                            "codigo_empenho_unico": codigo_unico,
                            "politico_id": politico_id,
                            "unidade_numero": unidade_num,
                            "unidade_nome": unidade_nome,
                            "numero_empenho": str(d.get("numero_empenho") or ""),
                            "data_empenho": data_emp,
                            "valor": converter_moeda(d.get("valor")),
                            "devolucao": converter_moeda(d.get("devolucao")),
                            "historico": (d.get("historico") or "").strip(),
                            "fonte_url": link or url,
                        }
                        cur.execute(sql_upsert, registro)
                        salvas += 1
                        salvas_mes += 1

                        # Aproveita o CPF mascarado da diária se o político ainda não tiver
                        cpf_masc = (d.get("cpf_cnpj") or "").strip()
                        if cpf_masc:
                            cur.execute(
                                "UPDATE politicos SET cpf_mascarado = %s WHERE id = %s AND cpf_mascarado IS NULL;",
                                (cpf_masc, politico_id),
                            )

                conn.commit()
                print(f"  -> {mes}/{ano}: {salvas_mes} diárias de políticos salvas.")

    print(f"  -> Total salvo: {salvas} diárias | {ignoradas_nao_politico} registros de servidores/não cadastrados ignorados.")


if __name__ == "__main__":
    modo_teste = "--teste" in sys.argv
    meses_alvo = ["October"] if modo_teste else None

    if modo_teste:
        print("=== MODO TESTE ATIVADO (buscando obras de 2026 e diárias apenas de October) ===")

    with requests.Session() as sessao:
        importar_obras(sessao, ano=2026)
        importar_diarias(sessao, ano=2026, meses=meses_alvo)

    print("ETL da Prefeitura finalizado com sucesso!")