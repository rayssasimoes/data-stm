import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { ArrowDown, ExternalLink, Info, Search, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { EstadoErro } from "../components/EstadoErro";
import { LinhaTempoMandato } from "../components/LinhaTempoMandato";
import { buscarObras, formatarData, type ObraItem } from "../services/api";
import {
  destacarTermo,
  normalizarSemAcento,
} from "../utils/destacarTermo";
import { suavizarCaixaAlta } from "../utils/suavizarCaixaAlta";
import { useDocumentTitle } from "../utils/useDocumentTitle";

export function Obras() {
  useDocumentTitle("Obras — DataSTM");
  const [searchParams, setSearchParams] = useSearchParams();
  const secretariaUrl = searchParams.get("secretaria") || "";
  const buscaUrl = searchParams.get("q") || "";

  const [obras, setObras] = useState<ObraItem[]>([]);
  const [secretarias, setSecretarias] = useState<string[]>([]);
  const [busca, setBusca] = useState(buscaUrl);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setBusca(buscaUrl);
  }, [buscaUrl]);

  // Consulta a API sempre que a secretaria selecionada na URL mudar
  const carregarObras = useCallback(() => {
    setCarregando(true);
    setErro(null);

    buscarObras(secretariaUrl || undefined)
      .then((res) => {
        setObras(res.obras);
        setSecretarias(res.secretarias_disponiveis);
      })
      .catch(() =>
        setErro(
          "Não foi possível carregar os relatórios de obras. Confira sua conexão e tente novamente.",
        ),
      )
      .finally(() => setCarregando(false));
  }, [secretariaUrl]);

  useEffect(() => {
    carregarObras();
  }, [carregarObras]);

  // Filtra localmente por título ou secretaria para resposta imediata ao digitar
  const obrasFiltradas = useMemo(() => {
    const termo = normalizarSemAcento(busca.trim());
    if (!termo) return obras;
    return obras.filter(
      (obra) =>
        normalizarSemAcento(obra.titulo).includes(termo) ||
        (obra.secretaria &&
          normalizarSemAcento(obra.secretaria).includes(termo)),
    );
  }, [obras, busca]);

  const abasSecretarias = useMemo(
    () => [
      { id: "", label: "Todas" },
      ...secretarias.map((sec) => ({ id: sec, label: sec })),
    ],
    [secretarias],
  );

  function selecionarSecretaria(secretaria: string) {
    const proximo = new URLSearchParams(searchParams);
    if (secretaria) {
      proximo.set("secretaria", secretaria);
    } else {
      proximo.delete("secretaria");
    }
    setSearchParams(proximo);
  }

  function aoAlterarBusca(valor: string) {
    setBusca(valor);
    const proximo = new URLSearchParams(searchParams);
    if (valor.trim()) {
      proximo.set("q", valor.trim());
    } else {
      proximo.delete("q");
    }
    setSearchParams(proximo, { replace: true });
  }

  function limparFiltros() {
    setBusca("");
    setSearchParams({});
  }

  function selecionarAbaPeloTeclado(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    indiceAtual: number,
  ) {
    let proximoIndice: number | null = null;
    if (event.key === "ArrowRight") {
      proximoIndice = (indiceAtual + 1) % abasSecretarias.length;
    } else if (event.key === "ArrowLeft") {
      proximoIndice =
        (indiceAtual - 1 + abasSecretarias.length) % abasSecretarias.length;
    } else if (event.key === "Home") {
      proximoIndice = 0;
    } else if (event.key === "End") {
      proximoIndice = abasSecretarias.length - 1;
    }

    if (proximoIndice === null) return;
    event.preventDefault();
    selecionarSecretaria(abasSecretarias[proximoIndice].id);
    tabRefs.current[proximoIndice]?.focus();
  }

  const temFiltroAtivo = Boolean(secretariaUrl || busca.trim());

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-6 lg:space-y-6">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-wine-700">
          Obras públicas • 2026
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-graphite-900 sm:text-3xl lg:text-4xl">
          Obras Públicas em Santarém
        </h1>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Relatórios mensais de acompanhamento de obras publicados pelas
          secretarias municipais.
        </p>
      </header>

      {/* Nota informativa editorial */}
      <div className="flex items-start gap-2.5 rounded-md border border-slate-200/90 border-l-2 border-l-petroleum-700 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
        <Info
          aria-hidden="true"
          className="mt-0.5 h-4 w-4 shrink-0 text-petroleum-700"
        />
        <p>
          Os dados oficiais de obras são divulgados pela Prefeitura em
          relatórios mensais por secretaria. Você pode baixar o documento
          diretamente ou conferir a publicação original no Portal da
          Transparência.
        </p>
      </div>

      <section
        aria-label="Busca e filtro de relatórios de obras"
        className="space-y-3 sm:space-y-4"
      >
        {/* Campo de busca instantânea */}
        <div className="relative rounded-md border border-slate-200 bg-white transition-colors focus-within:border-petroleum-600 focus-within:ring-2 focus-within:ring-petroleum-600/15">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            aria-label="Filtrar relatórios de obras"
            value={busca}
            onChange={(e) => aoAlterarBusca(e.target.value)}
            placeholder="Filtrar por mês, título ou secretaria..."
            className="h-10 w-full rounded-md bg-transparent pr-9 pl-9 text-sm text-slate-800 placeholder:text-slate-400 outline-none sm:h-11 sm:pl-10"
          />
          {busca && (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => aoAlterarBusca("")}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-petroleum-600/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Secretarias em abas editoriais */}
        <div
          role="tablist"
          aria-label="Filtrar por secretaria"
          className="no-scrollbar flex gap-6 overflow-x-auto whitespace-nowrap border-b border-slate-200 sm:gap-8"
        >
          {abasSecretarias.map((aba, indice) => {
            const ativo =
              secretariaUrl.toUpperCase() === aba.id.toUpperCase();
            return (
              <button
                key={aba.id || "TODAS"}
                ref={(el) => {
                  tabRefs.current[indice] = el;
                }}
                type="button"
                role="tab"
                aria-selected={ativo}
                tabIndex={ativo ? 0 : -1}
                onClick={() => selecionarSecretaria(aba.id)}
                onKeyDown={(event) => selecionarAbaPeloTeclado(event, indice)}
                className={`-mb-px shrink-0 border-b-2 px-0.5 py-2.5 text-xs font-semibold transition-colors duration-200 motion-reduce:transition-none sm:py-3 sm:text-sm ${
                  ativo
                    ? "border-wine-700 text-wine-800"
                    : "border-transparent text-slate-500 hover:text-petroleum-900"
                }`}
              >
                {aba.label}
              </button>
            );
          })}

          {carregando &&
            secretarias.length === 0 &&
            [1, 2, 3].map((i) => (
              <span
                key={i}
                aria-hidden="true"
                className="my-2.5 h-4 w-14 shrink-0 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none"
              />
            ))}
        </div>

        {/* Linha de contagem */}
        <div className="flex items-center justify-between text-xs text-slate-500">
          {carregando ? (
            <span
              aria-hidden="true"
              className="h-4 w-28 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none"
            />
          ) : !erro ? (
            <p className="font-medium tabular-nums">
              <span className="font-semibold text-petroleum-900">
                {obrasFiltradas.length.toLocaleString("pt-BR")}
              </span>{" "}
              {obrasFiltradas.length === 1 ? "relatório" : "relatórios"}
            </p>
          ) : (
            <span />
          )}

          {temFiltroAtivo && (
            <button
              type="button"
              onClick={limparFiltros}
              className="font-semibold text-wine-700 underline-offset-2 hover:text-wine-800 hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </section>

      {/* Estado de carregamento */}
      {carregando && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando relatórios de obras"
          className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-200"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-3.5 w-16 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                  <div className="h-3 w-12 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                </div>
                <div className="h-3 w-20 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
              <div className="mt-2.5 space-y-2">
                <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
              <div className="mt-3.5 flex items-center gap-4">
                <div className="h-3.5 w-28 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                <div className="h-3.5 w-36 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Estado de erro */}
      {erro && (
        <EstadoErro mensagem={erro} onTentarNovamente={carregarObras} />
      )}

      {/* Lista editorial contínua */}
      {!carregando && !erro && (
        <div key={secretariaUrl || "TODAS"} className="tab-fade-in">
          {obrasFiltradas.length === 0 ? (
            <div className="rounded-md border border-slate-200/90 bg-white p-8 text-center">
              {busca.trim() ? (
                <>
                  <p className="text-sm text-slate-700 sm:text-base">
                    Nenhum relatório encontrado para{" "}
                    <strong className="font-semibold text-graphite-900">
                      “{busca.trim()}”
                    </strong>
                    .
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
                    Revise a grafia ou remova o filtro de secretaria ativo.
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-700 sm:text-base">
                  Nenhum relatório encontrado para esta secretaria.
                </p>
              )}

              {temFiltroAtivo && (
                <button
                  type="button"
                  onClick={limparFiltros}
                  className="mt-4 rounded-md bg-wine-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-wine-800 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-200">
              {obrasFiltradas.map((obra) => (
                <article
                  key={obra.id}
                  className="px-4 py-5 transition-colors hover:bg-slate-50/70 motion-reduce:transition-none sm:px-6 sm:py-6"
                >
                  {/* Linha 1: secretaria | ano + data */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-petroleum-900 sm:text-sm">
                        {destacarTermo(obra.secretaria || "Prefeitura", busca)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        |
                      </span>
                      <span className="text-xs tabular-nums text-slate-500">
                        {obra.exercicio}
                      </span>
                    </div>

                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {formatarData(obra.data_publicacao)}
                    </span>
                  </div>

                  {/* Linha 2: título suavizado */}
                  <h2 className="mt-2 text-sm font-medium leading-snug text-graphite-900 sm:text-base">
                    {destacarTermo(suavizarCaixaAlta(obra.titulo), busca)}
                  </h2>

                  {/* Linha 3: ações editoriais */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-4">
                    {obra.arquivo_url && (
                      <a
                        href={obra.arquivo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-wine-700 underline-offset-2 transition-colors hover:text-wine-800 hover:underline motion-reduce:transition-none sm:text-sm"
                      >
                        Baixar relatório
                        <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" />
                      </a>
                    )}

                    <a
                      href={obra.pagina_portal_url}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1 text-xs font-medium underline-offset-2 transition-colors hover:underline motion-reduce:transition-none sm:text-sm ${
                        obra.arquivo_url
                          ? "text-petroleum-800 hover:text-petroleum-900"
                          : "text-wine-700 hover:text-wine-800"
                      }`}
                    >
                      Portal da Transparência
                      <ExternalLink
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      <LinhaTempoMandato compacto />
    </div>
  );
}
