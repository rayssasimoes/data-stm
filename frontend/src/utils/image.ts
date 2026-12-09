interface OptimizedImageOptions {
  width?: number;
  height?: number;
  quality?: number;
}

const WSRV_BASE_URL = "https://wsrv.nl/";
const RAW_API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:3001/api";
const API_ORIGIN = RAW_API_URL.replace(/\/api\/?$/, "").replace(/\/+$/, "");

/**
 * Resolve caminhos relativos de fotos servidas pelo backend (ex.: `/fotos/tse-...jpg`)
 * para a origem configurada em `VITE_API_URL` (ou `http://localhost:3001` em dev).
 */
export function resolveFotoUrl(fotoUrl: string | null): string | null {
  if (!fotoUrl) return null;
  if (fotoUrl.startsWith("/fotos/")) {
    return `${API_ORIGIN}${fotoUrl}`;
  }
  return fotoUrl;
}

/**
 * Retorna a URL da imagem otimizada via wsrv.nl (redimensionada, WebP,
 * recorte "cover" quando largura e altura são informadas).
 */
export function getOptimizedImageUrl(
  originalUrl: string,
  { width, height, quality = 85 }: OptimizedImageOptions = {},
): string {
  if (!originalUrl || originalUrl.startsWith("data:")) return originalUrl;
  if (
    originalUrl.startsWith("/fotos/") ||
    (API_ORIGIN && originalUrl.startsWith(`${API_ORIGIN}/fotos/`))
  ) {
    return resolveFotoUrl(originalUrl) ?? originalUrl;
  }
  if (originalUrl.startsWith(WSRV_BASE_URL)) return originalUrl;
  if (
    originalUrl.startsWith("/") ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(originalUrl)
  ) {
    return originalUrl;
  }

  const params = new URLSearchParams({ url: originalUrl });
  if (width) params.set("w", String(width));
  if (height) params.set("h", String(height));
  if (width && height) {
    params.set("fit", "cover");
    params.set("a", "top");
  }
  params.set("output", "webp");
  params.set("q", String(quality));

  return `${WSRV_BASE_URL}?${params.toString()}`;
}
