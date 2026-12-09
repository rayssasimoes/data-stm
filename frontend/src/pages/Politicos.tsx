import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Search,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { EstadoErro } from "../components/EstadoErro";
import { LinhaTempoMandato } from "../components/LinhaTempoMandato";
import { PoliticoAvatar } from "../components/PoliticoAvatar";
import {
  buscarPoliticos,
  formatarCargo,
  formatarMoeda,
  type PoliticoResumo,
} from "../services/api";
import { formatarNomeExibicao } from "../utils/formatarNomeExibicao";
import { useDocumentTitle } from "../utils/useDocumentTitle";

type FiltroPoder = "TODOS" | "EXECUTIVO" | "LEGISLATIVO";
type Ordenacao = "PADRAO" | "DIARIAS" | "MATERIAS";

const OPCOES_ORDENACAO: {
  value: Ordenacao;
  label: string;
  labelCurto: string;
}[] = [
  {
    value: "PADRAO",
    label: "Ordem padrão (Cargo / A-Z)",
    labelCurto: "Padrão",
  },
  {
    value: "DIARIAS",
    label: "Maior gasto em diárias",
    labelCurto: "Diárias",
  },
  {
    value: "MATERIAS",
    label: "Mais projetos em 2026",
    labelCurto: "Projetos",
  },
];

function DropdownOrdenacao({
  ordenacao,
  onChange,
}: {
  ordenacao: Ordenacao;
  onChange: (valor: Ordenacao) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const opcaoAtual = OPCOES_ORDENACAO.find(
    (opcao) => opcao.value === ordenacao,
  );

  useEffect(() => {
    if (!aberto) return;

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
      document.removeEventListener("mousedown", fecharAoClicarFora);
      document.removeEventListener("keydown", fecharComEscape);
    };
  }, [aberto]);

  return (
    <div ref={containerRef} className="relative shrink-0 sm:w-[270px]">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Ordenar: ${opcaoAtual?.label ?? "Ordem padrão"}`}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls="politicos-lista-ordenacao"
        onClick={() => setAberto((valor) => !valor)}
        className="flex h-10 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white px-3 text-left text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 motion-reduce:transition-none sm:h-11 sm:w-full sm:gap-2 sm:px-3.5 sm:text-sm"
      >
        <ArrowUpDown
          aria-hidden="true"
          className="h-3.5 w-3.5 shrink-0 text-wine-700 sm:h-4 sm:w-4"
        />
        <span className="sm:hidden">
          {opcaoAtual?.labelCurto ?? "Ordenar"}
        </span>
        <span className="hidden min-w-0 flex-1 truncate sm:inline">
          {opcaoAtual?.label ?? "Ordem padrão"}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 sm:h-4 sm:w-4 ${
            aberto ? "rotate-180" : ""
          } motion-reduce:transform-none motion-reduce:transition-none`}
        />
      </button>

      {aberto && (
        <div
          id="politicos-lista-ordenacao"
          role="listbox"
          aria-label="Opções de ordenação"
          className="politicos-dropdown-enter absolute top-full right-0 z-30 mt-1.5 w-64 rounded-md border border-slate-200 bg-white p-1 shadow-md sm:w-full"
        >
          {OPCOES_ORDENACAO.map((opcao) => {
            const selecionada = ordenacao === opcao.value;
            return (
              <button
                key={opcao.value}
                type="button"
                role="option"
                aria-selected={selecionada}
                onClick={() => {
                  onChange(opcao.value);
                  setAberto(false);
                  triggerRef.current?.focus();
                }}
                className={`flex min-h-9 w-full items-center justify-between gap-3 rounded px-3 py-2 text-left text-sm transition-colors hover:bg-slate-50 motion-reduce:transition-none ${
                  selecionada
                    ? "font-semibold text-petroleum-900"
                    : "text-slate-600"
                }`}
              >
                {opcao.label}
                {selecionada && (
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-wine-700"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function normalizarFiltroPoderUrl(valor: string | null): FiltroPoder {
  const limpo = (valor || "").trim().toUpperCase();
  if (limpo === "EXECUTIVO" || limpo === "PREFEITO" || limpo === "VICE_PREFEITO") {
    return "EXECUTIVO";
  }
  if (limpo === "LEGISLATIVO" || limpo === "CAMARA" || limpo === "VEREADOR") {
    return "LEGISLATIVO";
  }
  return "TODOS";
}

function normalizarOrdenacaoUrl(valor: string | null): Ordenacao {
  const limpo = (valor || "").trim().toUpperCase();
  if (limpo === "DIARIAS" || limpo === "MATERIAS") return limpo;
  return "PADRAO";
}

export function Politicos() {
  useDocumentTitle("Políticos — DataSTM");
  const [searchParams, setSearchParams] = useSearchParams();
  const buscaUrl = searchParams.get("q") || "";
  const filtroPoder = normalizarFiltroPoderUrl(
    searchParams.get("aba") || searchParams.get("cargo"),
  );
  const ordenacao = normalizarOrdenacaoUrl(searchParams.get("ordem"));

  const [politicos, setPoliticos] = useState<PoliticoResumo[]>([]);
  const [busca, setBusca] = useState(buscaUrl);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setBusca(buscaUrl);
  }, [buscaUrl]);

  const atualizarUrl = useCallback(
    (
      mudancas: { q?: string | null; aba?: FiltroPoder | null; ordem?: Ordenacao | null },
      replace = false,
    ) => {
      const proximo = new URLSearchParams(searchParams);
      proximo.delete("cargo");

      if ("q" in mudancas) {
        const qLimpo = (mudancas.q || "").trim();
        if (qLimpo) proximo.set("q", qLimpo);
        else proximo.delete("q");
      }
      if ("aba" in mudancas) {
        if (mudancas.aba && mudancas.aba !== "TODOS") {
          proximo.set("aba", mudancas.aba);
        } else {
          proximo.delete("aba");
        }
      }
      if ("ordem" in mudancas) {
        if (mudancas.ordem && mudancas.ordem !== "PADRAO") {
          proximo.set("ordem", mudancas.ordem);
        } else {
          proximo.delete("ordem");
        }
      }
      setSearchParams(proximo, { replace });
    },
    [searchParams, setSearchParams],
  );

  function setFiltroPoder(novo: FiltroPoder) {
    atualizarUrl({ aba: novo });
  }

  function setOrdenacao(nova: Ordenacao) {
    atualizarUrl({ ordem: nova });
  }

  function aoAlterarBusca(valor: string) {
    setBusca(valor);
    atualizarUrl({ q: valor }, true);
  }

  const carregarPoliticos = useCallback(() => {
    setCarregando(true);
    setErro(null);

    buscarPoliticos("TODOS")
      .then((res) => setPoliticos(res.politicos))
      .catch(() =>
        setErro(
          "Não foi possível carregar os políticos. Confira sua conexão e tente novamente.",
        ),
      )
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    carregarPoliticos();
  }, [carregarPoliticos]);

  const filtradosPorBusca = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    if (!termo) return politicos;
    return politicos.filter(
      (p) =>
        p.nome_exibicao.toLocaleLowerCase("pt-BR").includes(termo) ||
        p.nome_completo.toLocaleLowerCase("pt-BR").includes(termo) ||
        p.partido_atual.toLocaleLowerCase("pt-BR").includes(termo),
    );
  }, [politicos, busca]);

  const contagens = useMemo(() => {
    let executivo = 0;
    let legislativo = 0;
    for (const p of filtradosPorBusca) {
      if (p.poder === "EXECUTIVO") executivo += 1;
      else legislativo += 1;
    }
    return {
      TODOS: filtradosPorBusca.length,
      EXECUTIVO: executivo,
      LEGISLATIVO: legislativo,
    };
  }, [filtradosPorBusca]);

  const listaExibida = useMemo(() => {
    const filtrados =
      filtroPoder === "TODOS"
        ? [...filtradosPorBusca]
        : filtradosPorBusca.filter((p) => p.poder === filtroPoder);

    if (ordenacao === "DIARIAS") {
      filtrados.sort((a, b) => b.total_diarias_2026 - a.total_diarias_2026);
    } else if (ordenacao === "MATERIAS") {
      filtrados.sort((a, b) => b.qtd_materias_2026 - a.qtd_materias_2026);
    }

    return filtrados;
  }, [filtradosPorBusca, filtroPoder, ordenacao]);

  const politicosExecutivo = listaExibida.filter(
    (politico) => politico.poder === "EXECUTIVO",
  );
  const politicosLegislativo = listaExibida.filter(
    (politico) => politico.poder === "LEGISLATIVO",
  );
  const separarPorPoder =
    filtroPoder === "TODOS" && !busca.trim() && ordenacao === "PADRAO";

  const abas: { id: FiltroPoder; label: string; contagem: number }[] = [
    { id: "TODOS", label: "Todos", contagem: contagens.TODOS },
    { id: "EXECUTIVO", label: "Executivo", contagem: contagens.EXECUTIVO },
    { id: "LEGISLATIVO", label: "Câmara", contagem: contagens.LEGISLATIVO },
  ];

  function selecionarAbaPeloTeclado(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    indiceAtual: number,
  ) {
    let proximoIndice: number | null = null;
    if (event.key === "ArrowRight") {
      proximoIndice = (indiceAtual + 1) % abas.length;
    } else if (event.key === "ArrowLeft") {
      proximoIndice = (indiceAtual - 1 + abas.length) % abas.length;
    } else if (event.key === "Home") {
      proximoIndice = 0;
    } else if (event.key === "End") {
      proximoIndice = abas.length - 1;
    }

    if (proximoIndice === null) return;
    event.preventDefault();
    setFiltroPoder(abas[proximoIndice].id);
    tabRefs.current[proximoIndice]?.focus();
  }

  function limparFiltros() {
    setBusca("");
    setSearchParams({});
  }

  function renderizarCards(lista: PoliticoResumo[], comTituloSecao: boolean) {
    const CardHeading = comTituloSecao ? "h3" : "h2";

    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 sm:gap-4">
        {lista.map((politico) => {
          const nome = formatarNomeExibicao(politico.nome_exibicao);
          return (
            <Link
              key={politico.id}
              to={`/politicos/${politico.slug || politico.id}`}
              className="group flex items-center gap-3.5 rounded-md border border-slate-200/90 bg-white p-3.5 transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 motion-reduce:transition-none sm:p-4"
            >
              <PoliticoAvatar
                nome={nome}
                fotoUrl={politico.foto_url}
                loading="lazy"
              />

              <div className="min-w-0 flex-1">
                <CardHeading className="truncate text-sm font-semibold text-petroleum-900 transition-colors group-hover:text-wine-800 motion-reduce:transition-none sm:text-[15px]">
                  {nome}
                </CardHeading>

                <p className="mt-0.5 truncate text-xs text-slate-600">
                  {formatarCargo(politico.cargo_atual)}
                  {politico.partido_atual && (
                    <>
                      {" • "}
                      <span className="font-semibold text-wine-700">
                        {politico.partido_atual}
                      </span>
                    </>
                  )}
                </p>

                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-600">
                  {(politico.poder === "LEGISLATIVO" ||
                    (politico.cargo_atual === "PREFEITO" &&
                      politico.qtd_materias_2026 > 0)) && (
                    <>
                      <span>
                        <span className="font-semibold text-petroleum-900">
                          {politico.qtd_materias_2026.toLocaleString("pt-BR")}
                        </span>{" "}
                        {politico.qtd_materias_2026 === 1
                          ? "matéria"
                          : "matérias"}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        |
                      </span>
                    </>
                  )}
                  <span>
                    <span className="font-semibold text-petroleum-900">
                      {formatarMoeda(politico.total_diarias_2026)}
                    </span>{" "}
                    em diárias
                  </span>
                </p>
              </div>

              <ChevronRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-petroleum-900 motion-reduce:transition-none"
              />
            </Link>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-6 lg:space-y-6">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-wine-700">
          Representantes • Mandato atual
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-graphite-900 sm:text-3xl lg:text-4xl">
          Políticos de Santarém
        </h1>
        <p className="mt-1 text-xs text-slate-500 sm:text-sm">
          Selecione um representante para ver patrimônio (TSE), projetos e
          diárias.
        </p>
      </header>

      <section
        aria-label="Busca, ordenação e filtros de políticos"
        className="space-y-3 sm:space-y-4"
      >
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              aria-label="Buscar por nome ou partido"
              value={busca}
              onChange={(e) => aoAlterarBusca(e.target.value)}
              placeholder="Buscar por nome ou partido..."
              className="h-10 w-full rounded-md border border-slate-200/90 bg-white pr-9 pl-9 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:border-petroleum-600 focus:ring-2 focus:ring-petroleum-600/15 sm:h-11 sm:pl-10"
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

          <DropdownOrdenacao ordenacao={ordenacao} onChange={setOrdenacao} />
        </div>

        <div
          role="tablist"
          aria-label="Filtrar por poder"
          className="grid grid-cols-3 border-b border-slate-200 sm:flex sm:gap-8"
        >
          {abas.map(({ id: idAba, label, contagem }, indice) => {
            const ativo = filtroPoder === idAba;
            return (
              <button
                key={idAba}
                ref={(el) => {
                  tabRefs.current[indice] = el;
                }}
                type="button"
                role="tab"
                aria-selected={ativo}
                tabIndex={ativo ? 0 : -1}
                onClick={() => setFiltroPoder(idAba)}
                onKeyDown={(event) => selecionarAbaPeloTeclado(event, indice)}
                className={`-mb-px border-b-2 px-1 py-2.5 text-center text-xs font-semibold transition-colors duration-200 motion-reduce:transition-none sm:px-2 sm:py-3 sm:text-sm ${
                  ativo
                    ? "border-wine-700 text-wine-800"
                    : "border-transparent text-slate-500 hover:text-petroleum-900"
                }`}
              >
                {label}
                {!carregando && !erro && (
                  <span
                    className={`ml-1 tabular-nums ${
                      ativo ? "text-wine-700" : "text-slate-400"
                    }`}
                  >
                    ({contagem})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {carregando && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando lista de políticos"
          className="space-y-7"
        >
          {[
            { id: "executivo", qtd: 2 },
            { id: "camara", qtd: 6 },
          ].map((secao) => (
            <div key={secao.id}>
              <div className="mb-3 space-y-2">
                <div className="h-5 w-40 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                <div className="h-3.5 w-64 max-w-full animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 sm:gap-4">
                {Array.from({ length: secao.qtd }, (_, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3.5 rounded-md border border-slate-200/90 bg-white p-3.5 sm:p-4"
                  >
                    <div className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-slate-200/70 motion-reduce:animate-none sm:h-16 sm:w-16" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200/70 motion-reduce:animate-none" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                      <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {erro && (
        <EstadoErro mensagem={erro} onTentarNovamente={carregarPoliticos} />
      )}

      {!carregando && !erro && (
        <div key={filtroPoder} className="tab-fade-in">
          {listaExibida.length === 0 ? (
            <div className="rounded-md border border-slate-200/90 bg-white p-8 text-center">
              <p className="text-sm text-slate-600">
                Nenhum político encontrado com esses filtros.
              </p>
              <button
                type="button"
                onClick={limparFiltros}
                className="mt-4 rounded-md bg-wine-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-wine-800 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none"
              >
                Limpar filtros
              </button>
            </div>
          ) : separarPorPoder ? (
            <div className="space-y-7">
              {politicosExecutivo.length > 0 && (
                <section aria-labelledby="politicos-executivo-titulo">
                  <div className="mb-3">
                    <h2
                      id="politicos-executivo-titulo"
                      className="text-base font-semibold tracking-tight text-petroleum-900 sm:text-lg"
                    >
                      Poder Executivo
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                      Prefeito e Vice — administram a cidade, executam obras e
                      gerenciam o orçamento.
                    </p>
                  </div>
                  {renderizarCards(politicosExecutivo, true)}
                </section>
              )}
              {politicosLegislativo.length > 0 && (
                <section aria-labelledby="politicos-camara-titulo">
                  <div className="mb-3">
                    <h2
                      id="politicos-camara-titulo"
                      className="text-base font-semibold tracking-tight text-petroleum-900 sm:text-lg"
                    >
                      Câmara Municipal
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                      Vereadores — criam leis, fiscalizam a prefeitura e propõem
                      melhorias para os bairros.
                    </p>
                  </div>
                  {renderizarCards(politicosLegislativo, true)}
                </section>
              )}
            </div>
          ) : filtroPoder === "EXECUTIVO" ? (
            <section aria-labelledby="politicos-executivo-titulo">
              <div className="mb-3">
                <h2
                  id="politicos-executivo-titulo"
                  className="text-base font-semibold tracking-tight text-petroleum-900 sm:text-lg"
                >
                  Poder Executivo
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Prefeito e Vice — administram a cidade, executam obras e
                  gerenciam o orçamento.
                </p>
              </div>
              {renderizarCards(listaExibida, true)}
            </section>
          ) : filtroPoder === "LEGISLATIVO" ? (
            <section aria-labelledby="politicos-camara-titulo">
              <div className="mb-3">
                <h2
                  id="politicos-camara-titulo"
                  className="text-base font-semibold tracking-tight text-petroleum-900 sm:text-lg"
                >
                  Câmara Municipal
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
                  Vereadores — criam leis, fiscalizam a prefeitura e propõem
                  melhorias para os bairros.
                </p>
              </div>
              {renderizarCards(listaExibida, true)}
            </section>
          ) : (
            renderizarCards(listaExibida, false)
          )}
        </div>
      )}

      <LinhaTempoMandato compacto />
    </div>
  );
}
