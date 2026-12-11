import fs from "fs";
import path from "path";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { pool } from "./db";
import { apiCache } from "./middlewares/cache";
import { politicosRouter } from "./routes/politicos";
import { materiasRouter } from "./routes/materias";
import { obrasRouter } from "./routes/obras";

const app = express();
const PORT = Number(process.env.PORT || process.env.API_PORT || 3001);
const EM_PRODUCAO = process.env.NODE_ENV === "production";

// Necessário atrás de proxy reverso (Render, Railway, Cloudflare) para rate-limit por IP real
app.set("trust proxy", 1);

// Headers de segurança HTTP mantendo carregamento cross-origin das fotos em /fotos/*
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

// Configuração de CORS (aceita múltiplas origens separadas por vírgula em CORS_ORIGIN)
const origensConfiguradas = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((origem) => origem.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const origensPadraoDev = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

const origensPermitidas =
  origensConfiguradas.length > 0 ? origensConfiguradas : origensPadraoDev;

app.use(
  cors({
    origin(origin, callback) {
      // Permite requisições sem header Origin (healthchecks, curl, SSR/ETL)
      if (!origin) {
        callback(null, true);
        return;
      }
      if (origensPermitidas.includes("*")) {
        callback(null, true);
        return;
      }
      const normalizada = origin.replace(/\/+$/, "");
      if (origensPermitidas.includes(normalizada)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  })
);

app.use(express.json({ limit: "100kb" }));

// Serve fotos oficiais locais (funciona tanto em src/ quanto após build em dist/)
const pastaFotosDist = path.resolve(__dirname, "assets/fotos");
const pastaFotosSrc = path.resolve(__dirname, "../src/assets/fotos");
const pastaFotos = fs.existsSync(pastaFotosDist)
  ? pastaFotosDist
  : pastaFotosSrc;

app.use(
  "/fotos",
  express.static(pastaFotos, {
    maxAge: "7d",
  })
);

app.get("/", (_req, res) => {
  res.json({
    projeto: "API DataSTM",
    rotas_disponiveis: [
      "/ping",
      "/health",
      "/api/politicos",
      "/api/politicos/:identificador",
      "/api/materias",
      "/api/obras",
    ],
  });
});

// Endpoint leve de keep-alive (fora do rate-limit e sem consultar o PostgreSQL/Neon)
app.get("/ping", (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.status(200).json({
    ok: true,
    timestamp: new Date().toISOString(),
  });
});

// Endpoint de saúde (fora do rate-limit de /api/*)
async function healthCheckHandler(_req: Request, res: Response) {
  const timestamp = new Date().toISOString();
  try {
    await pool.query("SELECT 1;");
    res.status(200).json({
      status: "ok",
      database: "connected",
      timestamp,
    });
  } catch (erro) {
    if (!EM_PRODUCAO) {
      console.error("Erro ao conectar no banco durante healthcheck:", erro);
    }
    res.status(503).json({
      status: "error",
      database: "disconnected",
      timestamp,
    });
  }
}

app.get("/health", healthCheckHandler);
app.get("/api/health", healthCheckHandler);

// Rate limiting para proteger as rotas de dados (/api/*)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === "/health",
  message: {
    erro: "Muitas requisições deste endereço IP. Aguarde um minuto e tente novamente.",
  },
});

app.use("/api", apiLimiter);

const cacheLeituraApi = apiCache();

app.use("/api/politicos", cacheLeituraApi, politicosRouter);
app.use("/api/materias", cacheLeituraApi, materiasRouter);
app.use("/api/obras", cacheLeituraApi, obrasRouter);

app.use("/api", (_req, res) => {
  res.status(404).json({ erro: "Rota da API não encontrada." });
});

// Middleware global de erro (nunca vaza stack trace em produção)
app.use(
  (erro: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (EM_PRODUCAO) {
      const mensagem =
        erro instanceof Error ? erro.message : "Erro interno desconhecido";
      console.error("[ERRO API]", mensagem);
    } else {
      console.error("[ERRO API]", erro);
    }

    if (res.headersSent) return;
    res.status(500).json({
      erro: "Ocorreu um erro interno ao processar a solicitação.",
    });
  }
);

async function startServer() {
  try {
    await pool.query("SELECT 1;");
  } catch (error) {
    console.error(
      "Não foi possível iniciar o backend porque a conexão com o banco falhou. Verifique DATABASE_URL ou as variáveis POSTGRES_*.",
      EM_PRODUCAO ? "" : error
    );
    await pool.end();
    process.exitCode = 1;
    return;
  }

  app.listen(PORT, () => {
    console.log("Backend e banco de dados iniciados com sucesso.");
    console.log(`API DataSTM rodando na porta ${PORT}`);
  });
}

void startServer();
