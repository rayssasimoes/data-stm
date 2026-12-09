import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { EstadoErro } from "../components/EstadoErro";
import { LinhaTempoMandato } from "../components/LinhaTempoMandato";
import {
  buscarMaterias,
  buscarPoliticos,
  formatarCategoriaMateria,
  formatarData,
  formatarResultadoVotacao,
  type PoliticoResumo,
  type RespostaMaterias,
} from "../services/api";
import {
  destacarTermo,
  normalizarSemAcento,
} from "../utils/destacarTermo";
import { formatarNomeExibicao } from "../utils/formatarNomeExibicao";
import { suavizarCaixaAlta } from "../utils/suavizarCaixaAlta";
import { useDocumentTitle } from "../utils/useDocumentTitle";

const CATEGORIAS = [
  { id: "", label: "Todos" },
  { id: "PROJETOS_DE_LEI", label: "Projetos de Lei" },
  { id: "REQUERIMENTOS_E_FISCALIZACAO", label: "Requerimentos" },
  { id: "MOCOES", label: "Moções" },
  { id: "ADMINISTRATIVO", label: "Administrativo" },
];

function normalizarCategoriaUrl(valor: string | null): string {
  const limpo = (valor || "").trim().toUpperCase();
  if (!limpo) return "";
  const mapa: Record<string, string> = {
    PROJETOS: "PROJETOS_DE_LEI",
    LEIS_E_PROJETOS: "PROJETOS_DE_LEI",
    PROJETOS_DE_LEI: "PROJETOS_DE_LEI",
    REQUERIMENTOS: "REQUERIMENTOS_E_FISCALIZACAO",
    REQUERIMENTOS_E_FISCALIZACAO: "REQUERIMENTOS_E_FISCALIZACAO",
    MOCOES: "MOCOES",
    ADMINISTRATIVO: "ADMINISTRATIVO",
  };
  return mapa[limpo] || limpo;
}

function DropdownAutores({
  vereadores,
  valor,
  onChange,
}: {
  vereadores: PoliticoResumo[];
  valor: string;
  onChange: (id: string | null) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [buscaAutor, setBuscaAutor] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputBuscaRef = useRef<HTMLInputElement>(null);

  const selecionado = useMemo(
    () => vereadores.find((v) => String(v.id) === valor) ?? null,
    [vereadores, valor],
  );

  const vereadoresFiltrados = useMemo(() => {
    const termo = normalizarSemAcento(buscaAutor.trim());
    if (!termo) return vereadores;
    return vereadores.filter(
      (v) =>
        normalizarSemAcento(v.nome_exibicao).includes(termo) ||
        normalizarSemAcento(v.nome_completo).includes(termo) ||
        normalizarSemAcento(v.partido_atual).includes(termo),
    );
  }, [vereadores, buscaAutor]);

  useEffect(() => {
    if (!aberto) return;

    setBuscaAutor("");
    const focusTimer = window.setTimeout(() => {
      inputBuscaRef.current?.focus();
    }, 0);

    function fecharAoClicarFora(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        !containerRef.current?.contains(event.target)
      ) {
        setAberto(false);
      }
    }

    function fecharComEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setAberto(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", fecharAoClicarFora);
    document.addEventListener("keydown", fecharComEscape);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("mousedown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharComEscape);
    };
  }, [aberto]);

  function selecionar(id: string | null) {
    onChange(id);
    setAberto(false);
    triggerRef.current?.focus();
  }

  return (
    <div ref={containerRef} className="relative w-full sm:w-64">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Filtrar por vereador"
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls="projetos-lista-autores"
        onClick={() => setAberto((v) => !v)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 motion-reduce:transition-none"
      >
        <span className="min-w-0 flex-1 truncate">
          {selecionado ? (
            <>
              <span className="font-medium text-petroleum-900">
                {formatarNomeExibicao(selecionado.nome_exibicao)}
              </span>
              {selecionado.partido_atual && (
                <span className="ml-1 text-xs font-medium text-wine-700">
                  • {selecionado.partido_atual}
                </span>
              )}
            </>
          ) : (
            "Todos os autores"
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
            aberto ? "rotate-180" : ""
          } motion-reduce:transform-none motion-reduce:transition-none`}
        />
      </button>

      {aberto && (
        <div
          id="projetos-lista-autores"
          className="politicos-dropdown-enter absolute top-full left-0 z-30 mt-1.5 w-full overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg sm:w-72"
        >
          <div className="border-b border-slate-100 p-2">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={inputBuscaRef}
                type="text"
                value={buscaAutor}
                onChange={(e) => setBuscaAutor(e.target.value)}
                placeholder="Filtrar autor..."
                aria-label="Filtrar autor"
                className="w-full rounded border border-slate-200 bg-slate-50/70 py-1.5 pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:border-petroleum-700 focus:bg-white"
              />
            </div>
          </div>

          <div
            role="listbox"
            aria-label="Autores disponíveis"
            className="custom-scrollbar max-h-64 overflow-y-auto p-1"
          >
            {!buscaAutor.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={!valor}
                onClick={() => selecionar(null)}
                className={`flex min-h-9 w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-slate-50 motion-reduce:transition-none ${
                  !valor
                    ? "bg-slate-50 font-semibold text-petroleum-900"
                    : "text-slate-700"
                }`}
              >
                <span>Todos os autores</span>
                {!valor && (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-wine-700"
                  />
                )}
              </button>
            )}

            {vereadoresFiltrados.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-slate-500">
                Nenhum autor encontrado.
              </p>
            ) : (
              vereadoresFiltrados.map((v) => {
                const idStr = String(v.id);
                const ativo = valor === idStr;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="option"
                    aria-selected={ativo}
                    onClick={() => selecionar(idStr)}
                    className={`flex min-h-9 w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-slate-50 motion-reduce:transition-none ${
                      ativo
                        ? "bg-slate-50 font-semibold text-petroleum-900"
                        : "text-slate-700"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      {formatarNomeExibicao(v.nome_exibicao)}
                      {v.partido_atual && (
                        <span className="ml-1.5 text-xs font-medium text-wine-700">
                          {v.partido_atual}
                        </span>
                      )}
                    </span>
                    {ativo && (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-wine-700"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function Projetos() {
  useDocumentTitle("Projetos — DataSTM");
  const [searchParams, setSearchParams] = useSearchParams();

  // Lê os filtros ativos diretamente da URL (suporta q/busca e autor/politico_id)
  const buscaUrl = searchParams.get("q") || searchParams.get("busca") || "";
  const categoriaUrl = normalizarCategoriaUrl(searchParams.get("categoria"));
  const politicoUrl =
    searchParams.get("autor") || searchParams.get("politico_id") || "";
  const paginaUrl = Math.max(1, Number(searchParams.get("pagina")) || 1);

  const [campoBusca, setCampoBusca] = useState(buscaUrl);
  const [vereadores, setVereadores] = useState<PoliticoResumo[]>([]);
  const [resultado, setResultado] = useState<RespostaMaterias | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const debounceTimerRef = useRef<number | null>(null);
  const requestIdRef = useRef(0);

  // Mantém o input sincronizado caso a URL mude (ex.: botão voltar do navegador)
  useEffect(() => {
    setCampoBusca(buscaUrl);
  }, [buscaUrl]);

  // Busca automática com debounce (350ms) ao digitar, sem poluir o histórico
  useEffect(() => {
    const limpo = campoBusca.trim();
    if (limpo === buscaUrl) return;

    const timer = window.setTimeout(() => {
      atualizarFiltros({ q: limpo || null }, { replace: true });
    }, 350);
    debounceTimerRef.current = timer;

    return () => {
      window.clearTimeout(timer);
      if (debounceTimerRef.current === timer) {
        debounceTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campoBusca, buscaUrl]);

  // Carrega a lista de vereadores uma única vez para o filtro de autor
  useEffect(() => {
    buscarPoliticos("LEGISLATIVO")
      .then((res) => setVereadores(res.politicos))
      .catch(() => setVereadores([]));
  }, []);

  // Consulta a API sempre que qualquer filtro da URL mudar (mantendo apenas a resposta mais recente)
  const carregarMaterias = useCallback(() => {
    const reqId = ++requestIdRef.current;
    setCarregando(true);
    setErro(null);

    buscarMaterias({
      busca: buscaUrl || undefined,
      categoria: categoriaUrl || undefined,
      politico_id: politicoUrl || undefined,
      pagina: paginaUrl,
      limite: 20,
    })
      .then((res) => {
        if (reqId !== requestIdRef.current) return;
        setResultado(res);
      })
      .catch(() => {
        if (reqId !== requestIdRef.current) return;
        setErro(
          "Não foi possível carregar as matérias. Confira sua conexão e tente novamente.",
        );
      })
      .finally(() => {
        if (reqId !== requestIdRef.current) return;
        setCarregando(false);
      });
  }, [buscaUrl, categoriaUrl, politicoUrl, paginaUrl]);

  useEffect(() => {
    carregarMaterias();
  }, [carregarMaterias]);

  function cancelarDebounce() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }

  function atualizarFiltros(
    novos: Record<string, string | null>,
    opcoes?: { replace?: boolean },
  ) {
    const proximo = new URLSearchParams(searchParams);
    proximo.delete("busca");
    proximo.delete("politico_id");

    Object.entries(novos).forEach(([chave, valor]) => {
      if (valor) {
        proximo.set(chave, valor);
      } else {
        proximo.delete(chave);
      }
    });

    // Sempre volta para a página 1 quando muda algum filtro (exceto se estiver trocando de página)
    if (!("pagina" in novos)) {
      proximo.delete("pagina");
    }

    setSearchParams(proximo, { replace: opcoes?.replace ?? false });
  }

  function aoEnviarBusca(e: FormEvent) {
    e.preventDefault();
    cancelarDebounce();
    const limpo = campoBusca.trim();
    if (limpo !== buscaUrl) {
      atualizarFiltros({ q: limpo || null });
    }
  }

  function limparBusca() {
    cancelarDebounce();
    setCampoBusca("");
    if (buscaUrl) {
      atualizarFiltros({ q: null }, { replace: true });
    }
  }

  function limparTudo() {
    cancelarDebounce();
    setCampoBusca("");
    setSearchParams({});
  }

  function mudarPagina(novaPagina: number) {
    atualizarFiltros({ pagina: novaPagina > 1 ? String(novaPagina) : null });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selecionarAbaPeloTeclado(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    indiceAtual: number,
  ) {
    let proximoIndice: number | null = null;
    if (event.key === "ArrowRight") {
      proximoIndice = (indiceAtual + 1) % CATEGORIAS.length;
    } else if (event.key === "ArrowLeft") {
      proximoIndice = (indiceAtual - 1 + CATEGORIAS.length) % CATEGORIAS.length;
    } else if (event.key === "Home") {
      proximoIndice = 0;
    } else if (event.key === "End") {
      proximoIndice = CATEGORIAS.length - 1;
    }

    if (proximoIndice === null) return;
    event.preventDefault();
    atualizarFiltros({ categoria: CATEGORIAS[proximoIndice].id || null });
    tabRefs.current[proximoIndice]?.focus();
  }

  const temFiltroAtivo = Boolean(buscaUrl || categoriaUrl || politicoUrl);

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-6 lg:space-y-6">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-wine-700">
          Atuação legislativa • 2026
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-graphite-900 sm:text-3xl lg:text-4xl">
          Projetos e Pedidos na Câmara
        </h1>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Pesquise por bairro, tema ou assunto nas matérias legislativas de
          Santarém (2026).
        </p>
      </header>

      <section
        aria-label="Busca e filtros de matérias legislativas"
        className="space-y-3 sm:space-y-4"
      >
        {/* Barra de busca */}
        <form onSubmit={aoEnviarBusca}>
          <div className="relative w-full">
            {carregando && (campoBusca.trim() || buscaUrl) ? (
              <Loader2
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 animate-spin text-wine-700 motion-reduce:animate-none"
              />
            ) : (
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
            )}
            <input
              type="text"
              aria-label="Buscar matérias legislativas"
              value={campoBusca}
              onChange={(e) => setCampoBusca(e.target.value)}
              placeholder="Ex: asfalto, posto de saúde, iluminação..."
              className="h-10 w-full rounded-md border border-slate-200/90 bg-white pr-9 pl-9 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:border-petroleum-600 focus:ring-2 focus:ring-petroleum-600/15 sm:h-11 sm:pl-10"
            />
            {campoBusca && (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={limparBusca}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </form>

        {/* Categorias em abas editoriais */}
        <div
          role="tablist"
          aria-label="Filtrar por categoria"
          className="no-scrollbar flex gap-6 overflow-x-auto whitespace-nowrap border-b border-slate-200 sm:gap-8"
        >
          {CATEGORIAS.map((cat, indice) => {
            const ativo = categoriaUrl === cat.id;
            return (
              <button
                key={cat.id || "TODOS"}
                ref={(el) => {
                  tabRefs.current[indice] = el;
                }}
                type="button"
                role="tab"
                aria-selected={ativo}
                tabIndex={ativo ? 0 : -1}
                onClick={() => atualizarFiltros({ categoria: cat.id || null })}
                onKeyDown={(event) => selecionarAbaPeloTeclado(event, indice)}
                className={`-mb-px shrink-0 border-b-2 px-0.5 py-2.5 text-xs font-semibold transition-colors duration-200 motion-reduce:transition-none sm:py-3 sm:text-sm ${
                  ativo
                    ? "border-wine-700 text-wine-800"
                    : "border-transparent text-slate-500 hover:text-petroleum-900"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Linha de refinamento: autor + contador */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <DropdownAutores
            vereadores={vereadores}
            valor={politicoUrl}
            onChange={(id) => atualizarFiltros({ autor: id })}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 sm:justify-end">
            {carregando ? (
              <span
                aria-hidden="true"
                className="h-4 w-44 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none"
              />
            ) : !erro && resultado ? (
              <p className="font-medium tabular-nums">
                <span className="font-semibold text-petroleum-900">
                  {resultado.total.toLocaleString("pt-BR")}
                </span>{" "}
                {resultado.total === 1 ? "matéria" : "matérias"}
                {resultado.total_paginas > 1 &&
                  ` • Página ${resultado.pagina} de ${resultado.total_paginas}`}
              </p>
            ) : null}

            {temFiltroAtivo && (
              <button
                type="button"
                onClick={limparTudo}
                className="font-semibold text-wine-700 underline-offset-2 hover:text-wine-800 hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Estado de carregamento */}
      {carregando && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando matérias"
          className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-200"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="px-4 py-5 sm:px-6 sm:py-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                  <div className="h-3 w-36 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                </div>
                <div className="h-3 w-20 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
              <div className="mt-2.5 space-y-2">
                <div className="h-3.5 w-full animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                <div className="h-3.5 w-11/12 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <div className="h-3.5 w-36 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                <div className="h-3.5 w-20 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Estado de erro */}
      {erro && (
        <EstadoErro mensagem={erro} onTentarNovamente={carregarMaterias} />
      )}

      {/* Lista de resultados */}
      {!carregando && !erro && resultado && (
        <div
          key={`${categoriaUrl}-${paginaUrl}`}
          className="tab-fade-in space-y-5"
        >
          {resultado.materias.length === 0 ? (
            <div className="rounded-md border border-slate-200/90 bg-white p-8 text-center">
              {buscaUrl ? (
                <>
                  <p className="text-sm text-slate-700 sm:text-base">
                    Nenhuma matéria encontrada para{" "}
                    <strong className="font-semibold text-graphite-900">
                      “{buscaUrl}”
                    </strong>
                    .
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">
                    Revise a grafia ou remova os filtros de categoria e autor
                    ativos.
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-700 sm:text-base">
                  Nenhuma matéria encontrada com os filtros selecionados.
                </p>
              )}

              {temFiltroAtivo && (
                <button
                  type="button"
                  onClick={limparTudo}
                  className="mt-4 rounded-md bg-wine-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-wine-800 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
                >
                  Limpar busca e filtros
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-200">
              {resultado.materias.map((m) => (
                <article
                  key={m.id}
                  className="px-4 py-5 transition-colors hover:bg-slate-50/70 motion-reduce:transition-none sm:px-6 sm:py-6"
                >
                  {/* Linha 1: código | categoria | votação (se houver) + data */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span className="font-semibold tabular-nums text-petroleum-900">
                        {m.tipo_sigla} {m.numero}/{m.ano}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        |
                      </span>
                      <span className="text-slate-500">
                        {formatarCategoriaMateria(m.categoria_app)}
                      </span>
                      {m.votacao && (() => {
                        const v = m.votacao;
                        const totalPlacar =
                          v.votos_sim + v.votos_nao + v.votos_abstencoes;
                        const placar =
                          totalPlacar > 0
                            ? ` (${v.votos_sim}–${v.votos_nao}${
                                v.votos_abstencoes > 0
                                  ? `–${v.votos_abstencoes}`
                                  : ""
                              })`
                            : "";
                        const rejeitado = v.natureza === "R";
                        return (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              |
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium tabular-nums ${
                                rejeitado
                                  ? "text-wine-800"
                                  : "text-petroleum-900"
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${
                                  rejeitado
                                    ? "bg-wine-700"
                                    : "bg-petroleum-700"
                                }`}
                              />
                              {formatarResultadoVotacao(v.resultado)}
                              {placar}
                            </span>
                          </>
                        );
                      })()}
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {formatarData(m.data_apresentacao)}
                    </span>
                  </div>

                  {/* Linha 2: ementa */}
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                    {destacarTermo(suavizarCaixaAlta(m.ementa), buscaUrl)}
                  </p>

                  {/* Linha 3: autores + links oficiais */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      {m.autores.length > 0 ? (
                        m.autores.map((autor, idx) => (
                          <span
                            key={autor.id}
                            className="inline-flex items-baseline gap-x-1.5"
                          >
                            {idx > 0 && (
                              <span
                                aria-hidden="true"
                                className="mr-0.5 text-slate-300"
                              >
                                ,
                              </span>
                            )}
                            <Link
                              to={`/politicos/${autor.slug || autor.id}`}
                              className="text-xs font-semibold text-petroleum-900 underline-offset-2 transition-colors hover:text-wine-700 hover:underline motion-reduce:transition-none sm:text-sm"
                            >
                              {destacarTermo(
                                formatarNomeExibicao(autor.nome_exibicao),
                                buscaUrl,
                              )}
                            </Link>
                            {autor.partido_atual && (
                              <span className="text-xs font-medium text-wine-700">
                                <span
                                  aria-hidden="true"
                                  className="mr-1 text-slate-300"
                                >
                                  •
                                </span>
                                {autor.partido_atual}
                              </span>
                            )}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs font-medium text-slate-700">
                          Autoria institucional / Mesa Diretora
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-xs">
                      {m.texto_original_url && (
                        <a
                          href={m.texto_original_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-600 underline-offset-2 transition-colors hover:text-wine-700 hover:underline motion-reduce:transition-none"
                        >
                          Documento PDF{" "}
                          <ExternalLink
                            aria-hidden="true"
                            className="h-3 w-3"
                          />
                        </a>
                      )}
                      <a
                        href={m.fonte_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-wine-700 underline-offset-2 transition-colors hover:text-wine-800 hover:underline motion-reduce:transition-none"
                      >
                        Ver no SAPL{" "}
                        <ExternalLink aria-hidden="true" className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Paginação editorial */}
          {resultado.total_paginas > 1 && (
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={resultado.pagina <= 1}
                onClick={() => mudarPagina(resultado.pagina - 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                Anterior
              </button>

              <span className="text-xs font-medium tabular-nums text-slate-600">
                Página {resultado.pagina} de {resultado.total_paginas}
              </span>

              <button
                type="button"
                disabled={resultado.pagina >= resultado.total_paginas}
                onClick={() => mudarPagina(resultado.pagina + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
              >
                Próxima
                <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}

      <LinhaTempoMandato compacto />
    </div>
  );
}
