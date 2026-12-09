import { Router } from "express";
import { z } from "zod";
import { pool } from "../db";

export const materiasRouter = Router();

const vazioParaUndefined = (val: unknown) =>
  val === "" || val === undefined ? undefined : val;

const listarMateriasQuerySchema = z.object({
  busca: z.string().trim().max(200).optional(),
  categoria: z
    .string()
    .trim()
    .toUpperCase()
    .max(50)
    .regex(/^[A-Z_]*$/)
    .optional(),
  politico_id: z.preprocess(
    vazioParaUndefined,
    z.coerce.number().int().positive().optional()
  ),
  ano: z.preprocess(
    vazioParaUndefined,
    z.coerce.number().int().min(2000).max(2100).optional()
  ),
  pagina: z.preprocess(
    vazioParaUndefined,
    z.coerce.number().int().min(1).max(10000).default(1)
  ),
  limite: z.preprocess(
    vazioParaUndefined,
    z.coerce.number().int().min(1).max(100).default(20)
  ),
});

materiasRouter.get("/", async (req, res, next) => {
  const validacao = listarMateriasQuerySchema.safeParse(req.query);
  if (!validacao.success) {
    return res.status(400).json({
      erro: "Parâmetros de consulta inválidos.",
    });
  }

  try {
    const {
      busca = "",
      categoria = "",
      politico_id: politicoId,
      ano,
      pagina,
      limite,
    } = validacao.data;

    const offset = (pagina - 1) * limite;
    const filtros: string[] = [];
    const params: (string | number)[] = [];

    if (busca) {
      params.push(busca);
      const idxTs = params.length;
      params.push(`%${busca}%`);
      const idxLike = params.length;
      filtros.push(
        `(to_tsvector('portuguese', m.ementa) @@ plainto_tsquery('portuguese', $${idxTs}) OR m.ementa ILIKE $${idxLike})`
      );
    }

    if (categoria) {
      params.push(categoria);
      filtros.push(`t.categoria_app = $${params.length}`);
    }

    if (politicoId) {
      params.push(politicoId);
      filtros.push(
        `EXISTS (SELECT 1 FROM materias_autores ma WHERE ma.materia_id = m.id AND ma.politico_id = $${params.length})`
      );
    }

    if (ano) {
      params.push(ano);
      filtros.push(`m.ano = $${params.length}`);
    }

    const whereSql = filtros.length > 0 ? `WHERE ${filtros.join(" AND ")}` : "";

    const countSql = `
      SELECT COUNT(*)::int AS total
      FROM materias_legislativas m
      JOIN tipos_materia t ON t.sapl_tipo_id = m.tipo_id
      ${whereSql};
    `;

    const dadosSql = `
      SELECT
        m.id,
        m.numero,
        m.ano,
        m.data_apresentacao,
        m.ementa,
        m.em_tramitacao,
        m.texto_original_url,
        m.fonte_url,
        t.sigla AS tipo_sigla,
        t.descricao AS tipo_descricao,
        t.categoria_app,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', p.id,
                'slug', p.slug,
                'nome_exibicao', p.nome_exibicao,
                'partido_atual', p.partido_atual
              )
            )
            FROM materias_autores ma
            JOIN politicos p ON p.id = ma.politico_id
            WHERE ma.materia_id = m.id
          ),
          '[]'::json
        ) AS autores,
        vot.resumo AS votacao
      FROM materias_legislativas m
      JOIN tipos_materia t ON t.sapl_tipo_id = m.tipo_id
      LEFT JOIN LATERAL (
        SELECT
          json_build_object(
            'resultado', rv.resultado,
            'natureza', rv.natureza_resultado,
            'data', rv.data_hora,
            'observacao', NULLIF(rv.observacao, ''),
            'votos_sim', rv.votos_sim,
            'votos_nao', rv.votos_nao,
            'votos_abstencoes', rv.votos_abstencoes,
            'possui_votos_nominais', EXISTS (
              SELECT 1
              FROM registros_votacao rv2
              WHERE rv2.materia_id = m.id AND rv2.possui_votos_nominais = TRUE
            ),
            'total_votos_nominais', (
              SELECT COUNT(*)::int
              FROM votos_parlamentares vp
              JOIN registros_votacao rv2 ON rv2.id = vp.votacao_id
              WHERE rv2.materia_id = m.id
            )
          ) AS resumo
        FROM registros_votacao rv
        WHERE rv.materia_id = m.id
        ORDER BY rv.data_hora DESC NULLS LAST, rv.id DESC
        LIMIT 1
      ) vot ON TRUE
      ${whereSql}
      ORDER BY m.data_apresentacao DESC NULLS LAST, m.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
    `;

    const [countRes, dadosRes] = await Promise.all([
      pool.query(countSql, params),
      pool.query(dadosSql, [...params, limite, offset]),
    ]);

    const total = countRes.rows[0].total;

    res.json({
      total,
      pagina,
      limite,
      total_paginas: Math.ceil(total / limite),
      materias: dadosRes.rows,
    });
  } catch (erro) {
    next(erro);
  }
});
