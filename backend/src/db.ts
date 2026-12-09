import path from "path";
import dotenv from "dotenv";
import { Pool } from "pg";

// Carrega variáveis locais (sem sobrescrever variáveis já injetadas no ambiente de produção)
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function deveUsarSsl(databaseUrl?: string): boolean {
  const sslMode = (process.env.PGSSLMODE || "").toLowerCase();
  if (sslMode === "disable" || process.env.DB_SSL === "false") {
    return false;
  }
  if (
    sslMode === "require" ||
    process.env.DB_SSL === "true" ||
    process.env.NODE_ENV === "production"
  ) {
    return true;
  }
  if (!databaseUrl) {
    return false;
  }
  try {
    const parsed = new URL(databaseUrl);
    if (parsed.searchParams.get("sslmode") === "require") return true;
    return !["localhost", "127.0.0.1", "postgres"].includes(parsed.hostname);
  } catch {
    return false;
  }
}

function normalizarConnectionString(rawUrl: string, usarSsl: boolean): string {
  if (!usarSsl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    // Evita que pg-connection-string sobrescreva ssl.rejectUnauthorized=false em poolers (Supabase/Neon)
    parsed.searchParams.delete("sslmode");
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const rawDatabaseUrl = process.env.DATABASE_URL?.trim();
const usarSsl = deveUsarSsl(rawDatabaseUrl);
const sslConfig = usarSsl ? { rejectUnauthorized: false } : false;

export const pool = rawDatabaseUrl
  ? new Pool({
      connectionString: normalizarConnectionString(rawDatabaseUrl, usarSsl),
      ssl: sslConfig,
    })
  : new Pool({
      host: process.env.POSTGRES_HOST || "localhost",
      port: Number(process.env.POSTGRES_PORT || 5432),
      database: process.env.POSTGRES_DB,
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      ssl: sslConfig,
    });
