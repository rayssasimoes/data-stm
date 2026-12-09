interface MarcoMandato {
  periodo: string;
  titulo: string;
  ativo?: boolean;
}

const MARCOS_MANDATO: MarcoMandato[] = [
  { periodo: "Out/2024", titulo: "Eleições" },
  { periodo: "2025", titulo: "Início do Mandato" },
  { periodo: "2026 • Em andamento", titulo: "Período monitorado", ativo: true },
  { periodo: "2028", titulo: "Fim da Legislatura" },
];

export function LinhaTempoMandato({ compacto = false }: { compacto?: boolean }) {
  if (compacto) {
    return (
      <aside
        aria-label="Linha do tempo do mandato municipal"
        className="border-t border-slate-200/90 pt-4"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Recorte do mandato
          </span>
          <ol className="no-scrollbar flex items-center gap-4 overflow-x-auto whitespace-nowrap text-xs">
            {MARCOS_MANDATO.map((marco, idx) => (
              <li
                key={marco.periodo}
                className="inline-flex shrink-0 items-center gap-2"
              >
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-px w-4 bg-slate-200"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    marco.ativo ? "bg-wine-700" : "bg-slate-300"
                  }`}
                />
                <span
                  className={
                    marco.ativo
                      ? "font-semibold text-petroleum-900"
                      : "text-slate-500"
                  }
                >
                  {marco.titulo}{" "}
                  <span
                    className={`tabular-nums ${
                      marco.ativo ? "text-wine-700" : "text-slate-400"
                    }`}
                  >
                    ({marco.periodo})
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Linha do tempo do mandato municipal"
      className="rounded-md border border-slate-200/90 bg-white px-4 py-4 sm:px-6"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[11px]">
            Linha do tempo do mandato • 20ª Legislatura
          </span>
          <span className="text-[11px] font-medium text-wine-700">
            Dados de 2026
          </span>
        </div>

        <ol className="relative grid grid-cols-1 gap-3.5 pl-4 before:absolute before:top-2 before:bottom-2 before:left-[5px] before:w-px before:bg-slate-200 sm:grid-cols-4 sm:gap-4 sm:pl-0 sm:before:top-[5px] sm:before:right-6 sm:before:bottom-auto sm:before:left-6 sm:before:h-px sm:before:w-auto">
          {MARCOS_MANDATO.map((marco) => (
            <li
              key={marco.periodo}
              className="relative flex flex-col sm:items-start sm:pt-4"
            >
              <span
                aria-hidden="true"
                className={`absolute top-1.5 -left-4 h-2.5 w-2.5 rounded-full ring-2 ring-white sm:top-0 sm:left-0 ${
                  marco.ativo ? "bg-wine-700" : "bg-slate-300"
                }`}
              />
              <span
                className={`text-xs font-semibold leading-snug ${
                  marco.ativo ? "text-petroleum-900" : "text-slate-600"
                }`}
              >
                {marco.titulo}
              </span>
              <span
                className={`mt-0.5 text-[11px] tabular-nums ${
                  marco.ativo
                    ? "font-medium text-wine-700"
                    : "text-slate-400"
                }`}
              >
                {marco.periodo}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
