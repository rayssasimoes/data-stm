import { AlertCircle } from "lucide-react";

interface EstadoErroProps {
  titulo?: string;
  mensagem?: string;
  onTentarNovamente: () => void;
}

export function EstadoErro({
  titulo = "Não foi possível carregar os dados agora.",
  mensagem = "Verifique sua conexão ou tente novamente em instantes.",
  onTentarNovamente,
}: EstadoErroProps) {
  return (
    <div
      role="alert"
      className="rounded-md border border-slate-200/90 bg-white p-8 text-center"
    >
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-wine-50 text-wine-700">
        <AlertCircle aria-hidden="true" className="h-5 w-5" />
      </div>
      <p className="mt-3 text-sm font-semibold text-graphite-900 sm:text-base">
        {titulo}
      </p>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
        {mensagem}
      </p>
      <button
        type="button"
        onClick={onTentarNovamente}
        className="mt-4 inline-flex items-center justify-center rounded-md bg-wine-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-wine-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petroleum-600/60 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
      >
        Tentar novamente
      </button>
    </div>
  );
}
