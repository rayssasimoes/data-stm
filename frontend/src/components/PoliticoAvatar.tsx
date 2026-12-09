import { useState } from "react";
import { getOptimizedImageUrl, resolveFotoUrl } from "../utils/image";

interface PoliticoAvatarProps {
  nome: string;
  fotoUrl: string | null;
  tamanho?: "md" | "lg" | "xl";
  loading?: "eager" | "lazy";
  onImageLoad?: () => void;
  onImageError?: () => void;
}

interface FallbackFoto {
  fotoUrl: string;
  usarOriginal: boolean;
  falhou: boolean;
}

function obterIniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

export function PoliticoAvatar({
  nome,
  fotoUrl,
  tamanho = "md",
  loading = "lazy",
  onImageLoad,
  onImageError,
}: PoliticoAvatarProps) {
  const [fallbackFoto, setFallbackFoto] = useState<FallbackFoto | null>(null);

  const classesTamanho =
    tamanho === "xl"
      ? "h-40 w-40 text-4xl lg:h-44 lg:w-44"
      : tamanho === "lg"
        ? "h-20 w-20 text-xl"
        : "h-14 w-14 text-sm sm:h-16 sm:w-16 sm:text-base";

  const fotoResolvida = resolveFotoUrl(fotoUrl);
  const fallbackAtual =
    fallbackFoto?.fotoUrl === fotoResolvida ? fallbackFoto : null;
  const tamanhoOtimizado = tamanho === "xl" ? 360 : 160;
  const fotoOtimizada = fotoResolvida
    ? getOptimizedImageUrl(fotoResolvida, {
        width: tamanhoOtimizado,
        height: tamanhoOtimizado,
      })
    : null;

  if (!fotoResolvida || fallbackAtual?.falhou) {
    return (
      <div
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full border border-petroleum-100 bg-petroleum-50 font-semibold text-petroleum-900 ${classesTamanho}`}
      >
        {obterIniciais(nome)}
      </div>
    );
  }

  return (
    <img
      src={
        fallbackAtual?.usarOriginal
          ? fotoResolvida
          : fotoOtimizada ?? fotoResolvida
      }
      alt={`Foto de ${nome}`}
      loading={loading}
      decoding="async"
      onLoad={onImageLoad}
      onError={() => {
        if (!fallbackAtual?.usarOriginal && fotoOtimizada !== fotoResolvida) {
          setFallbackFoto({
            fotoUrl: fotoResolvida,
            usarOriginal: true,
            falhou: false,
          });
          return;
        }

        setFallbackFoto({
          fotoUrl: fotoResolvida,
          usarOriginal: true,
          falhou: true,
        });
        onImageError?.();
      }}
      className={`shrink-0 rounded-full border border-slate-200 object-cover object-top ${classesTamanho}`}
    />
  );
}