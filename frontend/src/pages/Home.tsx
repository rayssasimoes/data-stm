import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  ExternalLink,
  FileText,
  Search,
  Wallet,
  X,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  buscarMaterias,
  buscarObras,
  buscarPoliticos,
  formatarData,
  formatarMoeda,
} from "../services/api";
import heroImageMobile from "../assets/palacio-tapajos-hero-mobile.webp";
import heroImageDesktop from "../assets/palacio-tapajos-hero-desktop.webp";
import { EstadoErro } from "../components/EstadoErro";
import { LinhaTempoMandato } from "../components/LinhaTempoMandato";
import { Reveal } from "../components/Reveal";
import { formatarNomeExibicao } from "../utils/formatarNomeExibicao";
import { suavizarCaixaAlta } from "../utils/suavizarCaixaAlta";
import { useDocumentTitle } from "../utils/useDocumentTitle";

const SUGESTOES_BUSCA = ["Asfalto", "Saúde", "Educação", "Alter do Chão"];
const DESTAQUES_PLATAFORMA = [
  "Informações organizadas por tema",
  "Links para fontes originais quando disponíveis",
  "Dados da Câmara e da Prefeitura",
];
const REVEAL_DELAYS = [0, 75, 150] as const;
const HOME_SECTION_DIVIDER_CLASS =
  "relative left-1/2 my-0 h-[2px] w-[calc(100vw-2rem)] max-w-[1056px] -translate-x-1/2 bg-[#D1D5DB]";

const HERO_OVERLAY_STYLE = {
  backgroundImage: `linear-gradient(
    0deg,
    color-mix(in srgb, var(--color-petroleum-950) 90%, transparent) 0%,
    color-mix(in srgb, var(--color-petroleum-950) 76%, transparent) 38%,
    color-mix(in srgb, var(--color-petroleum-950) 40%, transparent) 66%,
    transparent 86%
  ), linear-gradient(
    180deg,
    color-mix(in srgb, var(--color-petroleum-950) 86%, transparent) 0%,
    color-mix(in srgb, var(--color-petroleum-950) 60%, transparent) 12%,
    transparent 28%
  )`,
};

type PoliticosResponse = Awaited<ReturnType<typeof buscarPoliticos>>;
type MateriasResponse = Awaited<ReturnType<typeof buscarMaterias>>;
type ObrasResponse = Awaited<ReturnType<typeof buscarObras>>;

function SkeletonBlock({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-slate-200 motion-reduce:animate-none ${className}`}
    />
  );
}

function RaioXSkeleton() {
  const accentClasses = [
    "border-t-wine-700",
    "border-t-petroleum-700",
    "border-t-wine-700",
  ];

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando indicadores"
      className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      {accentClasses.map((accentClass, index) => (
        <Reveal key={index} delay={REVEAL_DELAYS[index]} className="h-full">
          <div
            className={`h-full rounded-2xl border border-t-2 border-slate-200 ${accentClass} bg-white p-6 shadow-xs`}
          >
            <div className="flex items-start justify-between gap-4">
              <SkeletonBlock className="h-4 w-36" />
              <SkeletonBlock className="h-5 w-5 rounded-full" />
            </div>
            <SkeletonBlock className="mt-5 h-9 w-36" />
            <div className="mt-2 space-y-2">
              <SkeletonBlock className="h-3 w-full" />
              <SkeletonBlock className="h-3 w-3/4" />
            </div>
            <div className="mt-6 flex items-center justify-between">
              <SkeletonBlock className="h-3 w-32" />
              <SkeletonBlock className="h-4 w-4 rounded-full" />
            </div>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

function PedidosSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando pedidos recentes"
      className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-100"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="p-4">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3.5 w-24 bg-slate-200/70" />
            <SkeletonBlock className="h-3 w-20 bg-slate-100" />
          </div>
          <div className="mt-2 space-y-2">
            <SkeletonBlock className="h-3.5 w-full bg-slate-200/70" />
            <SkeletonBlock className="h-3.5 w-5/6 bg-slate-100" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3 w-32 bg-slate-100" />
            <SkeletonBlock className="h-3 w-12 bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ObrasSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Carregando relatórios de obras"
      className="mt-5 overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-100"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="p-4 sm:px-5 md:flex md:items-center md:justify-between md:gap-6"
        >
          <div className="flex items-center gap-2 md:w-44 md:shrink-0">
            <SkeletonBlock className="h-3.5 w-14 bg-slate-200/70" />
            <SkeletonBlock className="h-3.5 w-20 bg-slate-100" />
          </div>
          <div className="mt-2 min-w-0 flex-1 space-y-1.5 md:mt-0">
            <SkeletonBlock className="h-4 w-5/6 bg-slate-200/70" />
          </div>
          <div className="mt-2.5 md:mt-0 md:shrink-0">
            <SkeletonBlock className="h-3.5 w-28 bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Home() {
  useDocumentTitle("DataSTM — Transparência e Dados Públicos de Santarém");
  const navigate = useNavigate();
  const [termoBusca, setTermoBusca] = useState("");
  const [politicosData, setPoliticosData] = useState<PoliticosResponse | null>(null);
  const [materiasData, setMateriasData] = useState<MateriasResponse | null>(null);
  const [obrasData, setObrasData] = useState<ObrasResponse | null>(null);
  const [carregandoPoliticos, setCarregandoPoliticos] = useState(true);
  const [carregandoMaterias, setCarregandoMaterias] = useState(true);
  const [carregandoObras, setCarregandoObras] = useState(true);
  const [erroPoliticos, setErroPoliticos] = useState<string | null>(null);
  const [erroMaterias, setErroMaterias] = useState<string | null>(null);
  const [erroObras, setErroObras] = useState<string | null>(null);

  const carregarPoliticos = useCallback(async () => {
    setCarregandoPoliticos(true);
    setErroPoliticos(null);
    try {
      setPoliticosData(await buscarPoliticos());
    } catch {
      setErroPoliticos("Não foi possível carregar os dados de políticos.");
    } finally {
      setCarregandoPoliticos(false);
    }
  }, []);

  const carregarMaterias = useCallback(async () => {
    setCarregandoMaterias(true);
    setErroMaterias(null);
    try {
      setMateriasData(await buscarMaterias({ limite: 3 }));
    } catch {
      setErroMaterias("Não foi possível carregar os pedidos recentes.");
    } finally {
      setCarregandoMaterias(false);
    }
  }, []);

  const carregarObras = useCallback(async () => {
    setCarregandoObras(true);
    setErroObras(null);
    try {
      setObrasData(await buscarObras());
    } catch {
      setErroObras("Não foi possível carregar os relatórios de obras.");
    } finally {
      setCarregandoObras(false);
    }
  }, []);

  useEffect(() => {
    void carregarPoliticos();
    void carregarMaterias();
    void carregarObras();
  }, [carregarPoliticos, carregarMaterias, carregarObras]);

  const totalDiarias2026 =
    politicosData?.politicos.reduce(
      (acc, politico) => acc + politico.total_diarias_2026,
      0,
    ) ?? 0;
  const totalMaterias = materiasData?.total ?? 0;
  const totalSecretarias = obrasData?.secretarias_disponiveis.length ?? 0;
  const erroRaioX = erroPoliticos || erroMaterias || erroObras;
  const carregandoRaioX =
    carregandoPoliticos || carregandoMaterias || carregandoObras;

  function tentarCarregarRaioX() {
    if (erroPoliticos) void carregarPoliticos();
    if (erroMaterias) void carregarMaterias();
    if (erroObras) void carregarObras();
  }

  function executarBusca(termo: string) {
    const limpo = termo.trim();
    if (!limpo) return;
    navigate(`/projetos?q=${encodeURIComponent(limpo)}`);
  }

  function aoEnviarBusca(e: FormEvent) {
    e.preventDefault();
    executarBusca(termoBusca);
  }

  return (
    <div>
      {/* Seções principais da página inicial */}
      <div>
        <section>
          <div className="relative left-1/2 flex min-h-[400px] w-screen -translate-x-1/2 flex-col justify-end overflow-hidden pt-[96px] pb-10 sm:min-h-[440px] sm:pb-12 md:min-h-[500px] lg:min-h-[560px] lg:pb-14">
            <picture className="absolute inset-0">
              <source media="(min-width: 640px)" srcSet={heroImageDesktop} />
              <img
                src={heroImageMobile}
                alt="Fachada do Palácio Tapajós, sede do Poder Legislativo em Santarém"
                width={1600}
                height={900}
                fetchPriority="high"
                decoding="async"
                className="h-full w-full object-cover object-[center_30%] md:object-[center_35%]"
              />
            </picture>
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={HERO_OVERLAY_STYLE}
            />
            <div className="relative z-10 w-full text-white">
              <div className="mx-auto max-w-5xl px-4">
                <div className="max-w-3xl">
                  <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                    Acompanhe o que a prefeitura e vereadores fazem por{" "}
                    <span className="whitespace-nowrap">
                      <span className="relative isolate inline-block text-white">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-[-0.04em] bottom-[0.05em] -z-10 h-[0.32em] rounded-[1px] bg-[#FACC15]/95"
                        />
                        Santarém
                      </span>
                      .
                    </span>
                  </h1>
                  <p className="mt-3 max-w-2xl border-l-2 border-white/60 pl-3.5 text-sm leading-relaxed text-white/90 sm:mt-4 sm:text-base">
                    Projetos na Câmara, gastos com viagens e relatórios de obras
                    reunidos em um só lugar, direto das fontes oficiais.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="dados-publicos-intro-titulo"
          className="mx-auto max-w-6xl py-10 lg:py-12"
        >
          <Reveal>
            <div className="grid gap-8 border-b border-slate-200/80 pb-10 md:grid-cols-[1.2fr_0.8fr] md:items-center md:gap-12 lg:gap-20 lg:pb-12">
              <div>
                <div
                  aria-hidden="true"
                  className="mb-5 h-1 w-12 rounded-full bg-wine-700"
                />
                <h2
                  id="dados-publicos-intro-titulo"
                  className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-graphite-900 md:text-5xl"
                >
                  Dados públicos de Santarém,{" "}
                  <span className="text-wine-700">
                    mais fáceis de acessar e entender.
                  </span>
                </h2>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-graphite-600 md:mt-6 md:text-lg">
                  A DataSTM reúne informações de fontes públicas oficiais em um
                  só lugar, para facilitar a consulta e ajudar a população a
                  acompanhar o que é publicado.
                </p>
              </div>

              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {DESTAQUES_PLATAFORMA.map((item, index) => (
                  <li
                    key={item}
                    className="flex items-center gap-4 py-5 md:gap-5 md:py-6"
                  >
                    <span
                      aria-hidden="true"
                      className="w-14 shrink-0 text-3xl font-extrabold leading-none tracking-tight text-wine-700 md:text-4xl"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <p className="text-base font-semibold leading-snug text-graphite-800 md:text-lg">
                      {item}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </section>

        <section
          aria-labelledby="titulo-raiox"
          className="mx-auto max-w-5xl pt-2 pb-8 lg:pt-4 lg:pb-10"
        >
          <Reveal>
            <header>
              <h2
                id="titulo-raiox"
                className="text-3xl font-bold tracking-tight text-graphite-900 md:text-4xl"
              >
                Raio-X de Santarém em 2026
              </h2>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-graphite-600">
                Resumo atualizado dos principais indicadores públicos do município.
              </p>
            </header>

            <div className="mt-6">
              <LinhaTempoMandato />
            </div>

            {erroRaioX ? (
              <div className="mt-8">
                <EstadoErro
                  mensagem="Não foi possível carregar os indicadores públicos."
                  onTentarNovamente={tentarCarregarRaioX}
                />
              </div>
            ) : carregandoRaioX ? (
              <RaioXSkeleton />
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
                <Reveal delay={0} className="h-full">
                  <Link
                    to="/politicos"
                    className="group flex h-full flex-col justify-between rounded-2xl border border-t-2 border-slate-200 border-t-wine-700 bg-white p-6 shadow-xs transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 motion-reduce:transform-none motion-reduce:transition-none"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm font-medium leading-5 text-graphite-600">
                          Gasto com viagens (Diárias)
                        </p>
                        <Wallet aria-hidden="true" className="h-5 w-5 shrink-0 text-wine-700" />
                      </div>
                      <p className="mt-5 text-3xl font-bold tracking-tight tabular-nums text-petroleum-900">
                        {formatarMoeda(totalDiarias2026)}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-graphite-600">
                        Soma das diárias pagas aos 25 agentes políticos ativos em viagens oficiais.
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between">
                      <span className="text-xs font-semibold text-wine-700">
                        Ver gastos por político
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 text-wine-700 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none"
                      />
                    </div>
                  </Link>
                </Reveal>

                <Reveal delay={75} className="h-full">
                  <Link
                    to="/projetos"
                    className="group flex h-full flex-col justify-between rounded-2xl border border-t-2 border-slate-200 border-t-petroleum-700 bg-white p-6 shadow-xs transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-petroleum-700 motion-reduce:transform-none motion-reduce:transition-none"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm font-medium leading-5 text-graphite-600">
                          Matérias na Câmara
                        </p>
                        <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-petroleum-700" />
                      </div>
                      <p className="mt-5 text-3xl font-bold tracking-tight tabular-nums text-petroleum-900">
                        {totalMaterias.toLocaleString("pt-BR")}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-graphite-600">
                        Projetos de lei, requerimentos, moções e outros atos registrados em 2026.
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between">
                      <span className="text-xs font-semibold text-wine-700">
                        Explorar matérias
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 text-wine-700 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none"
                      />
                    </div>
                  </Link>
                </Reveal>

                <Reveal delay={150} className="h-full">
                  <Link
                    to="/obras"
                    className="group flex h-full flex-col justify-between rounded-2xl border border-t-2 border-slate-200 border-t-wine-700 bg-white p-6 shadow-xs transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 motion-reduce:transform-none motion-reduce:transition-none"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm font-medium leading-5 text-graphite-600">
                          Secretarias com obras
                        </p>
                        <Building2 aria-hidden="true" className="h-5 w-5 shrink-0 text-wine-700" />
                      </div>
                      <p className="mt-5 text-3xl font-bold tracking-tight tabular-nums text-petroleum-900">
                        {totalSecretarias}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-graphite-600">
                        Relatórios mensais de obras publicados pelas secretarias no portal.
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between">
                      <span className="text-xs font-semibold text-wine-700">
                        Consultar obras
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="h-4 w-4 text-wine-700 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transform-none motion-reduce:transition-none"
                      />
                    </div>
                  </Link>
                </Reveal>
              </div>
            )}
          </Reveal>
        </section>

        <div
          aria-hidden="true"
          className={HOME_SECTION_DIVIDER_CLASS}
        />

        <section
          aria-label="Acompanhamento Legislativo"
          className="mx-auto max-w-7xl py-8 md:py-10"
        >
          <Reveal>
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-wine-700">
                  Busca legislativa
                </p>
                <h2
                  id="busca-home-titulo"
                  className="mt-2 text-2xl font-semibold tracking-tight text-graphite-900 md:text-3xl"
                >
                  Encontre matérias da Câmara
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Pesquise projetos, indicações e requerimentos de 2026 por
                  bairro, tema ou assunto.
                </p>

                <form onSubmit={aoEnviarBusca} className="mt-5">
                  <div className="flex min-w-0 items-center gap-2">
                    <label htmlFor="busca-home" className="sr-only">
                      Buscar matérias da Câmara
                    </label>
                    <div className="relative min-w-0 flex-1">
                      <Search
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        id="busca-home"
                        type="text"
                        value={termoBusca}
                        onChange={(e) => setTermoBusca(e.target.value)}
                        placeholder="Digite bairro, tema ou assunto"
                        className="h-11 w-full rounded-md border border-slate-200/90 bg-white pr-9 pl-9 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-colors focus:border-petroleum-600 focus:ring-2 focus:ring-petroleum-600/15"
                      />
                      {termoBusca && (
                        <button
                          type="button"
                          aria-label="Limpar busca"
                          onClick={() => setTermoBusca("")}
                          className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <button
                      type="submit"
                      className="h-11 shrink-0 rounded-md bg-wine-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-wine-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-900 motion-reduce:transform-none motion-reduce:transition-none"
                    >
                      Buscar
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500">
                    <span>Sugestões:</span>
                    {SUGESTOES_BUSCA.map((item, idx) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-x-1.5"
                      >
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => executarBusca(item)}
                          className="font-medium text-slate-600 underline-offset-2 transition-colors hover:text-wine-700 hover:underline motion-reduce:transition-none"
                        >
                          {item}
                        </button>
                      </span>
                    ))}
                  </div>
                </form>
              </div>

              <div className="lg:col-span-7">
                <div className="mb-4 flex items-baseline justify-between gap-4">
                  <h2
                    id="ultimos-pedidos-titulo"
                    className="text-lg font-semibold tracking-tight text-petroleum-900"
                  >
                    Últimos pedidos na Câmara
                  </h2>
                  <Link
                    to="/projetos"
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-wine-700 transition-colors hover:text-wine-800 motion-reduce:transition-none sm:text-sm"
                  >
                    Ver todos{" "}
                    <ArrowRight
                      aria-hidden="true"
                      className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                    />
                  </Link>
                </div>

                {erroMaterias ? (
                  <EstadoErro
                    mensagem={erroMaterias}
                    onTentarNovamente={() => void carregarMaterias()}
                  />
                ) : carregandoMaterias ? (
                  <PedidosSkeleton />
                ) : (
                  <div className="overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-100">
                    {materiasData?.materias.map((m) => (
                      <article
                        key={m.id}
                        className="p-4 transition-colors hover:bg-slate-50/70 motion-reduce:transition-none"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold tabular-nums text-petroleum-900">
                            {m.tipo_sigla} {m.numero}/{m.ano}
                          </span>
                          <span className="shrink-0 text-xs tabular-nums text-slate-500">
                            {formatarData(m.data_apresentacao)}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-700">
                          {suavizarCaixaAlta(m.ementa)}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-slate-500">
                            {m.autores.length > 0
                              ? m.autores
                                  .map((a) =>
                                    formatarNomeExibicao(a.nome_exibicao),
                                  )
                                  .join(", ")
                              : "Autoria institucional"}
                          </span>
                          <a
                            href={m.fonte_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-wine-700 underline-offset-2 hover:text-wine-800 hover:underline"
                          >
                            SAPL{" "}
                            <ExternalLink
                              aria-hidden="true"
                              className="h-3 w-3"
                            />
                          </a>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Reveal>
        </section>
      </div>

      <div aria-hidden="true" className={HOME_SECTION_DIVIDER_CLASS} />

      <section
        aria-labelledby="obras-recentes-titulo"
        className="mx-auto max-w-7xl py-8 md:py-10"
      >
        <Reveal>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-wine-700">
              Obras públicas
            </p>
            <div className="mt-1.5 flex items-baseline justify-between gap-3">
              <h2
                id="obras-recentes-titulo"
                className="text-xl font-semibold tracking-tight text-graphite-900 sm:text-2xl md:text-3xl"
              >
                Relatórios de obras recentes
              </h2>
              <Link
                to="/obras"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-wine-700 transition-colors hover:text-wine-800 motion-reduce:transition-none sm:text-sm"
              >
                Ver todos{" "}
                <ArrowRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                />
              </Link>
            </div>
          </div>

          {erroObras ? (
            <div className="mt-5">
              <EstadoErro
                mensagem={erroObras}
                onTentarNovamente={() => void carregarObras()}
              />
            </div>
          ) : carregandoObras ? (
            <ObrasSkeleton />
          ) : (
            <div className="mt-5 overflow-hidden rounded-md border border-slate-200/90 bg-white divide-y divide-slate-100">
              {obrasData?.obras.slice(0, 3).map((obra) => (
                <article
                  key={obra.id}
                  className="p-4 transition-colors hover:bg-slate-50/70 motion-reduce:transition-none sm:px-5 md:flex md:items-center md:justify-between md:gap-6"
                >
                  <div className="flex items-center gap-2 text-xs tabular-nums md:w-44 md:shrink-0">
                    <span className="font-semibold text-petroleum-900">
                      {obra.secretaria || "Prefeitura"}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      |
                    </span>
                    <span className="text-slate-500">
                      {formatarData(obra.data_publicacao)}
                    </span>
                  </div>

                  <p className="mt-1.5 min-w-0 flex-1 line-clamp-2 text-sm font-medium leading-relaxed text-slate-800 md:mt-0 md:line-clamp-1">
                    {suavizarCaixaAlta(obra.titulo)}
                  </p>

                  <div className="mt-2.5 md:mt-0 md:shrink-0">
                    <a
                      href={obra.arquivo_url || obra.pagina_portal_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-wine-700 underline-offset-2 transition-colors hover:text-wine-800 hover:underline motion-reduce:transition-none sm:text-sm"
                    >
                      Abrir documento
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
        </Reveal>
      </section>

    </div>
  );
}