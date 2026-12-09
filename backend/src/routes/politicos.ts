import { Router } from "express";
import { z } from "zod";
import { pool } from "../db";

export const politicosRouter = Router();

const listarPoliticosQuerySchema = z.object({
  poder: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.enum(["EXECUTIVO", "LEGISLATIVO", "TODOS", ""]))
    .optional(),
});

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DIGITOS_REGEX = /^\d+$/;

const politicoIdentificadorParamSchema = z.object({
  identificador: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .refine(
      (valor) => {
        if (DIGITOS_REGEX.test(valor)) {
          const numero = Number(valor);
          return Number.isSafeInteger(numero) && numero >= 1 && numero <= 2147483647;
        }
        return SLUG_REGEX.test(valor);
      },
      {
        message:
          "Identificador de político inválido. Informe um slug válido ou um ID numérico positivo.",
      }
    ),
});

// Lista os 25 políticos ativos com resumo de diárias e matérias
politicosRouter.get("/", async (req, res, next) => {
  const validacao = listarPoliticosQuerySchema.safeParse(req.query);
  if (!validacao.success) {
    return res.status(400).json({
      erro: "Parâmetro 'poder' inválido. Valores aceitos: EXECUTIVO, LEGISLATIVO ou TODOS.",
    });
  }

  try {
    const poder = validacao.data.poder || null;
    const filtros: string[] = ["p.ativo = TRUE"];
    const params: string[] = [];

    if (poder === "EXECUTIVO" || poder === "LEGISLATIVO") {
      params.push(poder);
      filtros.push(`p.poder = $${params.length}`);
    }

    const sql = `
      SELECT
        p.id,
        p.slug,
        p.nome_exibicao,
        p.nome_completo,
        p.poder,
        p.cargo_atual,
        p.partido_atual,
        p.foto_url,
        COALESCE(d.qtd_diarias, 0)::int AS qtd_diarias_2026,
        COALESCE(d.total_diarias, 0)::float AS total_diarias_2026,
        COALESCE(m.qtd_materias, 0)::int AS qtd_materias_2026
      FROM politicos p
      LEFT JOIN (
        SELECT politico_id, COUNT(*) AS qtd_diarias, SUM(valor) AS total_diarias
        FROM diarias
        GROUP BY politico_id
      ) d ON d.politico_id = p.id
      LEFT JOIN (
        SELECT politico_id, COUNT(*) AS qtd_materias
        FROM materias_autores
        GROUP BY politico_id
      ) m ON m.politico_id = p.id
      WHERE ${filtros.join(" AND ")}
      ORDER BY
        CASE p.cargo_atual
          WHEN 'PREFEITO' THEN 1
          WHEN 'VICE_PREFEITO' THEN 2
          ELSE 3
        END,
        p.nome_exibicao ASC;
    `;

    const resultado = await pool.query(sql, params);
    res.json({
      total: resultado.rowCount,
      politicos: resultado.rows,
    });
  } catch (erro) {
    next(erro);
  }
});

// Perfil completo de um político (aceita slug ou ID numérico positivo)
politicosRouter.get("/:identificador", async (req, res, next) => {
  const validacao = politicoIdentificadorParamSchema.safeParse(req.params);
  if (!validacao.success) {
    return res.status(400).json({
      erro: "Identificador de político inválido. Informe um slug válido ou um ID numérico positivo.",
    });
  }

  const { identificador } = validacao.data;
  const buscaPorId = DIGITOS_REGEX.test(identificador);

  try {
    const politicoRes = await pool.query(
      `
      SELECT
        id, slug, nome_completo, nome_exibicao, cpf_mascarado, poder, cargo_atual,
        partido_atual, ativo, foto_url, biografia_texto, email, telefone,
        gabinete, tse_sq_candidato, fonte_url, atualizado_em
      FROM politicos
      WHERE ${buscaPorId ? "id = $1" : "slug = $1"};
      `,
      [buscaPorId ? Number(identificador) : identificador]
    );

    if (politicoRes.rowCount === 0) {
      return res.status(404).json({ erro: "Político não encontrado." });
    }

    const politicoId: number = politicoRes.rows[0].id;

    const [
      historicoRes,
      diariasRes,
      resumoMateriasRes,
      materiasRecentesRes,
      resumoVotosRes,
      votosRecentesRes,
    ] = await Promise.all([
      pool.query(
        `
        SELECT ano_eleicao, cargo, partido_sigla, situacao,
               votos_recebidos,
               total_bens_declarados::float AS total_bens_declarados, fonte_url
        FROM historico_eleitoral
        WHERE politico_id = $1
        ORDER BY ano_eleicao DESC;
        `,
        [politicoId]
      ),
      pool.query(
        `
        SELECT id, unidade_nome, numero_empenho, data_empenho,
               valor::float AS valor, devolucao::float AS devolucao,
               historico, fonte_url
        FROM diarias
        WHERE politico_id = $1
        ORDER BY data_empenho DESC;
        `,
        [politicoId]
      ),
      pool.query(
        `
        SELECT t.categoria_app, COUNT(*)::int AS total
        FROM materias_autores ma
        JOIN materias_legislativas m ON m.id = ma.materia_id
        JOIN tipos_materia t ON t.sapl_tipo_id = m.tipo_id
        WHERE ma.politico_id = $1
        GROUP BY t.categoria_app
        ORDER BY total DESC;
        `,
        [politicoId]
      ),
      pool.query(
        `
        SELECT m.id, m.numero, m.ano, m.data_apresentacao, m.ementa,
               m.em_tramitacao, m.texto_original_url, m.fonte_url,
               t.sigla AS tipo_sigla, t.descricao AS tipo_descricao, t.categoria_app,
               vot.resumo AS votacao
        FROM materias_autores ma
        JOIN materias_legislativas m ON m.id = ma.materia_id
        JOIN tipos_materia t ON t.sapl_tipo_id = m.tipo_id
        LEFT JOIN LATERAL (
          SELECT
            json_build_object(
              'resultado', rv.resultado,
              'natureza', rv.natureza_resultado,
              'data', rv.data_hora,
              'votos_sim', rv.votos_sim,
              'votos_nao', rv.votos_nao,
              'votos_abstencoes', rv.votos_abstencoes,
              'possui_votos_nominais', EXISTS (
                SELECT 1
                FROM registros_votacao rv2
                WHERE rv2.materia_id = m.id AND rv2.possui_votos_nominais = TRUE
              )
            ) AS resumo
          FROM registros_votacao rv
          WHERE rv.materia_id = m.id
          ORDER BY rv.data_hora DESC NULLS LAST, rv.id DESC
          LIMIT 1
        ) vot ON TRUE
        WHERE ma.politico_id = $1
          AND t.categoria_app <> 'ADMINISTRATIVO'
        ORDER BY m.data_apresentacao DESC NULLS LAST, m.id DESC
        LIMIT 20;
        `,
        [politicoId]
      ),
      pool.query(
        `
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE vp.voto ILIKE 'Sim')::int AS sim,
          COUNT(*) FILTER (WHERE vp.voto ILIKE 'Não' OR vp.voto ILIKE 'Nao')::int AS nao,
          COUNT(*) FILTER (WHERE vp.voto ILIKE 'Absten%')::int AS abstencao,
          COUNT(*) FILTER (
            WHERE vp.voto NOT ILIKE 'Sim'
              AND vp.voto NOT ILIKE 'Não'
              AND vp.voto NOT ILIKE 'Nao'
              AND vp.voto NOT ILIKE 'Absten%'
          )::int AS outros
        FROM votos_parlamentares vp
        WHERE vp.politico_id = $1;
        `,
        [politicoId]
      ),
      pool.query(
        `
        SELECT
          vp.id,
          (t.sigla || ' ' || m.numero || '/' || m.ano) AS codigo,
          m.id AS materia_id,
          t.sigla AS tipo_sigla,
          m.numero,
          m.ano,
          m.ementa,
          vp.voto,
          rv.resultado,
          COALESCE(vp.data_hora, rv.data_hora) AS data,
          m.fonte_url
        FROM votos_parlamentares vp
        JOIN registros_votacao rv ON rv.id = vp.votacao_id
        JOIN materias_legislativas m ON m.id = rv.materia_id
        JOIN tipos_materia t ON t.sapl_tipo_id = m.tipo_id
        WHERE vp.politico_id = $1
        ORDER BY COALESCE(vp.data_hora, rv.data_hora) DESC NULLS LAST, vp.id DESC
        LIMIT 20;
        `,
        [politicoId]
      ),
    ]);

    const totalDiarias = diariasRes.rows.reduce((soma, d) => soma + d.valor, 0);

    res.json({
      politico: politicoRes.rows[0],
      historico_eleitoral: historicoRes.rows,
      diarias: {
        quantidade: diariasRes.rowCount,
        total_valor: Number(totalDiarias.toFixed(2)),
        itens: diariasRes.rows,
      },
      materias: {
        resumo_por_categoria: resumoMateriasRes.rows,
        recentes: materiasRecentesRes.rows,
      },
      votacoes: {
        resumo: resumoVotosRes.rows[0] ?? {
          total: 0,
          sim: 0,
          nao: 0,
          abstencao: 0,
          outros: 0,
        },
        recentes: votosRecentesRes.rows,
      },
    });
  } catch (erro) {
    next(erro);
  }
});
