import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { useDocumentTitle } from "../utils/useDocumentTitle";

export function NotFound() {
  useDocumentTitle("Página não encontrada — DataSTM");

  return (
    <div className="mx-auto max-w-2xl py-12 sm:py-16">
      <section className="rounded-md border border-slate-200/90 bg-white p-8 text-center sm:p-12">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-wine-700">
          Erro 404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-graphite-900 sm:text-3xl">
          Página não encontrada
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
          O endereço acessado não existe ou foi movido. Volte à página inicial
          para explorar os dados públicos de Santarém.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-md bg-wine-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-wine-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petroleum-600/60 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Voltar para o início
          </Link>
        </div>
      </section>
    </div>
  );
}
