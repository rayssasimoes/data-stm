import type { NextFunction, Request, Response } from "express";

interface CacheEntry {
  body: string;
  expiresAt: number;
}

interface CacheOptions {
  ttlSeconds?: number;
  maxEntries?: number;
}

const DEFAULT_TTL_SECONDS = (() => {
  const envVal = Number(process.env.CACHE_TTL_SECONDS);
  return Number.isFinite(envVal) && envVal > 0 ? Math.floor(envVal) : 600;
})();

const DEFAULT_MAX_ENTRIES = (() => {
  const envVal = Number(process.env.CACHE_MAX_ENTRIES);
  return Number.isFinite(envVal) && envVal > 0 ? Math.floor(envVal) : 200;
})();

const CACHE_CONTROL_PUBLIC =
  "public, max-age=300, stale-while-revalidate=600";

const memoryCache = new Map<string, CacheEntry>();

function pruneOrEvict(maxEntries: number, now: number): void {
  if (memoryCache.size < maxEntries) return;

  // Primeiro remove entradas já expiradas
  for (const [key, entry] of memoryCache) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(key);
    }
  }

  // Se ainda estiver no limite, remove a entrada mais antiga (ordem de inserção do Map)
  while (memoryCache.size >= maxEntries) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryCache.delete(oldestKey);
  }
}

/**
 * Middleware de cache em memória para rotas GET de dados públicos.
 * Armazena apenas respostas HTTP 200 e define cabeçalhos X-Cache e Cache-Control.
 */
export function apiCache(options: CacheOptions = {}) {
  const ttlMs = (options.ttlSeconds ?? DEFAULT_TTL_SECONDS) * 1000;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;

  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.method !== "GET") {
      next();
      return;
    }

    const key = req.originalUrl;
    const now = Date.now();
    const cached = memoryCache.get(key);

    if (cached) {
      if (cached.expiresAt > now) {
        res.set("X-Cache", "HIT");
        res.set("Cache-Control", CACHE_CONTROL_PUBLIC);
        res.type("application/json; charset=utf-8");
        res.status(200).send(cached.body);
        return;
      }
      memoryCache.delete(key);
    }

    const originalJson = res.json.bind(res);

    res.json = ((data: unknown): Response => {
      if (res.statusCode === 200) {
        try {
          const serialized = JSON.stringify(data);
          const timestamp = Date.now();
          memoryCache.delete(key);
          pruneOrEvict(maxEntries, timestamp);
          memoryCache.set(key, {
            body: serialized,
            expiresAt: timestamp + ttlMs,
          });
        } catch {
          // Caso a serialização falhe, segue fluxo normal sem cachear
        }
        res.set("X-Cache", "MISS");
        res.set("Cache-Control", CACHE_CONTROL_PUBLIC);
      }
      return originalJson(data);
    }) as Response["json"];

    next();
  };
}
