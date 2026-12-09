import { Router } from "express";
import { z } from "zod";
import { pool } from "../db";

export const obrasRouter = Router();

const listarObrasQuerySchema = z.object({
  secretaria: z
    .string()
    .trim()
    .toUpperCase()
    .max(40)
    .regex(/^[A-Z0-9_-]*$/)
    .optional(),
  exercicio: z.preprocess(
    (val) => (val === "" || val === undefined ? undefined : val),
    z.coerce.number().int().min(2000).max(2100).optional()
  ),
});

obrasRouter.get("/", async (req, res, next) => {
  const validacao = listarObrasQuerySchema.safeParse(req.query);
  if (!validacao.success) {
    return res.status(400).json({
      erro: "Parâmetros de consulta inválidos para relatórios de obras.",
    });
  }

  try {
    const { secretaria = "", exercicio } = validacao.data;

    const filtros: string[] = [];
    const params: (string | number)[] = [];

    if (secretaria) {
      params.push(secretaria);
      filtros.push(`UPPER(secretaria) = $${params.length}`);
    }

    if (exercicio) {
      params.push(exercicio);
      filtros.push(`exercicio = $${params.length}`);
    }

    const whereSql = filtros.length > 0 ? `WHERE ${filtros.join(" AND ")}` : "";

    const [obrasRes, secretariasRes] = await Promise.all([
      pool.query(
        `
        SELECT id, slug, titulo, secretaria, exercicio,
               data_publicacao, arquivo_url, pagina_portal_url
        FROM relatorios_obras
        ${whereSql}
        ORDER BY data_publicacao DESC NULLS LAST, id DESC;
        `,
        params
      ),
      pool.query(
        `
        SELECT DISTINCT secretaria
        FROM relatorios_obras
        WHERE secretaria IS NOT NULL
        ORDER BY secretaria ASC;
        `
      ),
    ]);

    res.json({
      total: obrasRes.rowCount,
      secretarias_disponiveis: secretariasRes.rows.map((r) => r.secretaria),
      obras: obrasRes.rows,
    });
  } catch (erro) {
    next(erro);
  }
});
