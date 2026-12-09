import re
import unicodedata


def gerar_slug(texto: str) -> str:
    """
    Gera um slug determinístico e limpo para URLs de políticos:
    - remove indicadores ordinais (ª, º, °) antes do NFKD para não virarem 'a'/'o'
    - remove acentos/diacríticos via NFKD
    - converte para minúsculas e substitui caracteres não alfanuméricos por hífen
    - remove hífens duplicados e nas extremidades
    """
    limpo = re.sub(r"[ªº°]", "", (texto or "").strip())
    sem_acento = (
        unicodedata.normalize("NFKD", limpo)
        .encode("ASCII", "ignore")
        .decode("ASCII")
    )
    slug = re.sub(r"[^a-z0-9]+", "-", sem_acento.lower()).strip("-")
    return slug[:160] or "politico"


def gerar_slug_unico(
    cur, nome_exibicao: str, ignorar_id: int | None = None
) -> str:
    """Garante unicidade na tabela politicos, adicionando sufixo -2, -3... em caso de colisão."""
    base = gerar_slug(nome_exibicao)
    candidato = base
    sufixo = 2

    while True:
        if ignorar_id is not None:
            cur.execute(
                "SELECT 1 FROM politicos WHERE slug = %s AND id <> %s LIMIT 1;",
                (candidato, ignorar_id),
            )
        else:
            cur.execute(
                "SELECT 1 FROM politicos WHERE slug = %s LIMIT 1;",
                (candidato,),
            )

        if cur.fetchone() is None:
            return candidato

        sufixo_txt = f"-{sufixo}"
        candidato = f"{base[: 160 - len(sufixo_txt)]}{sufixo_txt}"
        sufixo += 1
