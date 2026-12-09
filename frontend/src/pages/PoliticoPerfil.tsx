import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Info,
  Minus,
  Plus,
  Share2,
  X,
  ZoomIn,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { EstadoErro } from "../components/EstadoErro";
import { LinhaTempoMandato } from "../components/LinhaTempoMandato";
import { PoliticoAvatar } from "../components/PoliticoAvatar";
import {
  buscarPoliticoPorId,
  formatarCargo,
  formatarCategoriaMateria,
  formatarData,
  formatarMoeda,
  formatarResultadoVotacao,
  type PoliticoPerfilResposta,
} from "../services/api";
import { formatarNomeExibicao } from "../utils/formatarNomeExibicao";
import { getOptimizedImageUrl, resolveFotoUrl } from "../utils/image";
import { suavizarCaixaAlta } from "../utils/suavizarCaixaAlta";
import { useDocumentTitle } from "../utils/useDocumentTitle";

type AbaPerfil = "sobre" | "atuacao" | "votacoes";
type EstadoCopia = "ocioso" | "sucesso" | "erro";

function Skeleton({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-slate-200 motion-reduce:animate-none ${className}`}
    />
  );
}

/** Remove atribuições como "(Fonte: App da CMS)." do texto exibido. */
function limparTelefone(telefone: string): { texto: string; atribuicao: boolean } {
  const atribuicao = /fonte\s*:/i.test(telefone);
  const texto = telefone
    .replace(/\(?\s*fonte\s*:[^)]*\)?\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return { texto, atribuicao };
}

function Rotulo({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`text-[10px] font-medium uppercase tracking-wider text-slate-400 ${className}`}
    >
      {children}
    </span>
  );
}

function BiografiaRolavel({ paragrafos }: { paragrafos: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [temMais, setTemMais] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const atualizar = () =>
      setTemMais(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
    atualizar();
    el.addEventListener("scroll", atualizar, { passive: true });
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(atualizar)
        : null;
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", atualizar);
      observer?.disconnect();
    };
  }, [paragrafos]);

  return (
    <div className="relative mt-4">
      <div
        ref={ref}
        lang="pt-BR"
        tabIndex={0}
        aria-label="Texto da biografia"
        className="custom-scrollbar max-h-[260px] space-y-4 overflow-y-auto overscroll-contain pr-2 outline-none focus-visible:ring-2 focus-visible:ring-wine-600/40 md:max-h-[320px] lg:max-h-[500px] lg:pr-3"
      >
        {paragrafos.map((paragrafo, indice) => (
          <p
            key={`${indice}-${paragrafo.slice(0, 24)}`}
            className="text-justify hyphens-auto text-sm leading-relaxed text-slate-700 sm:text-base lg:leading-[1.75]"
          >
            {paragrafo}
          </p>
        ))}
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white to-transparent transition-opacity duration-200 motion-reduce:transition-none ${
          temMais ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}

function CaixaExpansivel({
  titulo,
  contagem,
  defaultOpen = false,
  children,
}: {
  titulo: string;
  contagem: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [aberta, setAberta] = useState(defaultOpen);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 1024px)").matches
      : false,
  );
  const idConteudo = useId();
  const Icone = aberta ? Minus : Plus;
  const expandida = isDesktop || aberta;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const atualizar = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", atualizar);
    return () => mq.removeEventListener("change", atualizar);
  }, []);

  return (
    <section className="overflow-hidden rounded-md border border-slate-200/90 bg-white">
      <h2>
        <button
          type="button"
          onClick={() => setAberta((v) => !v)}
          aria-expanded={aberta}
          aria-controls={idConteudo}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine-600 lg:hidden"
        >
          <span className="flex items-baseline gap-2">
            <span className="text-sm font-semibold uppercase tracking-wide text-petroleum-900">
              {titulo}
            </span>
            <span className="text-xs font-semibold tabular-nums text-wine-700">
              {contagem}
            </span>
          </span>
          <Icone
            className="h-4 w-4 shrink-0 text-petroleum-900"
            aria-hidden="true"
          />
        </button>

        <div className="hidden items-baseline justify-between gap-3 border-b border-slate-100 px-7 py-5 lg:flex">
          <span className="text-xl font-semibold tracking-tight text-petroleum-900">
            {titulo}
          </span>
          <span className="text-xs font-semibold tabular-nums text-wine-700">
            {contagem} {contagem === 1 ? "registro" : "registros"}
          </span>
        </div>
      </h2>
      <div
        id={idConteudo}
        role="region"
        aria-hidden={!expandida}
        className={`grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none lg:visible lg:grid-rows-[1fr] ${
          aberta ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="custom-scrollbar mx-5 mb-4 max-h-[380px] overflow-y-auto overscroll-contain pr-2 lg:mx-7 lg:my-5 lg:max-h-[540px] lg:pr-3">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

const classeLink =
  "inline-flex items-center gap-1 text-xs font-medium text-wine-700 underline-offset-2 hover:text-wine-900 hover:underline";

export function PoliticoPerfil() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const [dados, setDados] = useState<PoliticoPerfilResposta | null>(null);
  const [abaAtiva, setAbaAtiva] = useState<AbaPerfil>("sobre");
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [feedbackCompartilhar, setFeedbackCompartilhar] =
    useState<EstadoCopia>("ocioso");
  const [filtroCategoria, setFiltroCategoria] = useState<string | null>(null);
  const [fotoCarregada, setFotoCarregada] = useState(false);
  const [fotoAmpliada, setFotoAmpliada] = useState(false);
  const [isLightboxImageLoaded, setIsLightboxImageLoaded] = useState(false);
  const [lightboxFallbackLevel, setLightboxFallbackLevel] = useState<0 | 1 | 2>(
    0,
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const fecharFotoRef = useRef<HTMLButtonElement>(null);
  const dialogFotoRef = useRef<HTMLDivElement>(null);
  const lightboxImgRef = useRef<HTMLImageElement>(null);
  const preloadedLightboxUrlRef = useRef<string | null>(null);
  const slugCarregadoRef = useRef<string | null>(null);

  const carregarPerfil = useCallback(
    (forcarRecarga = false) => {
      if (!slug) return;
      if (!forcarRecarga && slugCarregadoRef.current === slug) return;

      setCarregando(true);
      setErro(null);
      setAbaAtiva("sobre");
      setFiltroCategoria(null);
      setFotoCarregada(false);
      setFotoAmpliada(false);
      setIsLightboxImageLoaded(false);
      setLightboxFallbackLevel(0);

      buscarPoliticoPorId(slug)
        .then((res) => {
          slugCarregadoRef.current = res.politico.slug || slug;
          setDados(res);
          if (res.politico.slug && slug !== res.politico.slug) {
            navigate(`/politicos/${res.politico.slug}`, { replace: true });
          }
        })
        .catch(() => {
          slugCarregadoRef.current = null;
          setErro(
            "Não foi possível carregar este perfil. Confira sua conexão e tente novamente.",
          );
        })
        .finally(() => setCarregando(false));
    },
    [slug, navigate],
  );

  useEffect(() => {
    carregarPerfil();
  }, [carregarPerfil]);

  useDocumentTitle(
    dados
      ? `${formatarNomeExibicao(dados.politico.nome_exibicao)} — DataSTM`
      : "Perfil do Político — DataSTM",
  );

  useEffect(() => {
    if (feedbackCompartilhar === "ocioso") return;
    const timer = window.setTimeout(
      () => setFeedbackCompartilhar("ocioso"),
      2500,
    );
    return () => window.clearTimeout(timer);
  }, [feedbackCompartilhar]);

  useEffect(() => {
    if (!fotoAmpliada) return;

    const overflowAnterior = document.body.style.overflow;
    const focoAnterior =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const fecharComEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFotoAmpliada(false);
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", fecharComEscape);
    fecharFotoRef.current?.focus();

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", fecharComEscape);
      if (focoAnterior?.isConnected) focoAnterior.focus();
    };
  }, [fotoAmpliada]);

  useEffect(() => {
    if (!fotoAmpliada) return;
    const img = lightboxImgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setIsLightboxImageLoaded(true);
    }
  }, [fotoAmpliada, lightboxFallbackLevel]);

  async function copiarLinkPerfil() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setFeedbackCompartilhar("sucesso");
    } catch {
      setFeedbackCompartilhar("erro");
    }
  }

  const barraSuperior = (
    <div className="flex items-center justify-between">
      <Link
        to="/politicos"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-wine-700 motion-reduce:transition-none"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Políticos
      </Link>
      {dados && (
        <button
          type="button"
          onClick={copiarLinkPerfil}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-wine-700 motion-reduce:transition-none"
        >
          {feedbackCompartilhar === "sucesso" ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span aria-live="polite">
            {feedbackCompartilhar === "sucesso"
              ? "Copiado!"
              : feedbackCompartilhar === "erro"
                ? "Falha ao copiar"
                : "Compartilhar"}
          </span>
        </button>
      )}
    </div>
  );

  if (carregando) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 lg:space-y-8">
        {barraSuperior}
        <div
          role="status"
          aria-busy="true"
          aria-label="Carregando perfil do político"
          className="space-y-6"
        >
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 lg:grid lg:max-w-none lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-10">
            <Skeleton className="h-40 w-40 rounded-full lg:h-44 lg:w-44" />
            <div className="flex w-full flex-col items-center gap-3 lg:items-start">
              <Skeleton className="h-8 w-56 max-w-full" />
              <Skeleton className="h-4 w-44 max-w-full" />
              <div className="mt-3 grid w-full max-w-lg grid-cols-2 gap-4">
                <Skeleton className="h-10" />
                <Skeleton className="h-10" />
              </div>
            </div>
            <div className="grid w-full grid-cols-2 gap-4 lg:w-64">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-3 md:flex md:justify-center md:gap-10">
            <Skeleton className="h-6 w-20 bg-slate-300" />
            <Skeleton className="h-6 w-20" />
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.7fr_1fr] lg:gap-7">
            <Skeleton className="h-64 rounded-md" />
            <Skeleton className="h-64 rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  if (erro || !dados) {
    return (
      <div className="mx-auto max-w-6xl space-y-6">
        {barraSuperior}
        <EstadoErro
          mensagem={erro || "Político não encontrado."}
          onTentarNovamente={() => carregarPerfil(true)}
        />
      </div>
    );
  }

  const { politico, historico_eleitoral, diarias, materias } = dados;
  const votacoes = dados.votacoes ?? {
    resumo: { total: 0, sim: 0, nao: 0, abstencao: 0, outros: 0 },
    recentes: [],
  };
  const nome = formatarNomeExibicao(politico.nome_exibicao);
  const nomeCompleto = formatarNomeExibicao(politico.nome_completo);
  const ehExecutivo = politico.poder === "EXECUTIVO";
  const ehPrefeito = politico.cargo_atual === "PREFEITO";
  const ehVicePrefeito = politico.cargo_atual === "VICE_PREFEITO";
  const ehVereador = politico.cargo_atual === "VEREADOR";
  const mostrarIndicadorMaterias = !ehVicePrefeito;
  const totalMaterias = materias.resumo_por_categoria.reduce(
    (soma, item) => soma + item.total,
    0,
  );
  const eleicoesOrdenadas = [...historico_eleitoral].sort(
    (a, b) => b.ano_eleicao - a.ano_eleicao,
  );
  const telefone = politico.telefone ? limparTelefone(politico.telefone) : null;
  const paragrafosBiografia =
    politico.biografia_texto
      ?.split(/\r?\n+/)
      .map((paragrafo) => paragrafo.trim())
      .filter(Boolean) ?? [];
  const fotoOriginalResolvida = resolveFotoUrl(politico.foto_url);
  const podeAmpliarFoto = Boolean(fotoOriginalResolvida && fotoCarregada);
  const fotoAvatarCache = fotoOriginalResolvida
    ? getOptimizedImageUrl(fotoOriginalResolvida, { width: 360, height: 360 })
    : null;
  const fotoOtimizadaLightbox = fotoOriginalResolvida
    ? getOptimizedImageUrl(fotoOriginalResolvida, { width: 900 })
    : null;
  const lightboxSrc =
    lightboxFallbackLevel === 0
      ? (fotoOtimizadaLightbox ?? fotoOriginalResolvida)
      : lightboxFallbackLevel === 1
        ? fotoOriginalResolvida
        : (fotoAvatarCache ?? fotoOriginalResolvida);

  function preCarregarFotoLightbox() {
    const url = fotoOtimizadaLightbox ?? fotoOriginalResolvida;
    if (!url || preloadedLightboxUrlRef.current === url) return;
    preloadedLightboxUrlRef.current = url;
    const img = new Image();
    img.src = url;
  }

  const fontes: string[] = [];
  if (!ehExecutivo || materias.recentes.length > 0)
    fontes.push("SAPL (Câmara Municipal)");
  if (historico_eleitoral.length > 0) fontes.push("Dados Abertos do TSE");
  if (diarias.quantidade > 0) fontes.push("Portal da Transparência");
  if (telefone?.atribuicao) fontes.push("App da CMS");

  const abas: { id: AbaPerfil; label: string }[] = ehVereador
    ? [
        { id: "sobre", label: "Sobre" },
        { id: "atuacao", label: "Atuação" },
        { id: "votacoes", label: "Votações" },
      ]
    : [
        { id: "sobre", label: "Sobre" },
        { id: "atuacao", label: "Atuação" },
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
    setAbaAtiva(abas[proximoIndice].id);
    tabRefs.current[proximoIndice]?.focus();
  }

  function prenderFocoNoLightbox(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab") return;
    const elementosFocaveis =
      dialogFotoRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
    if (!elementosFocaveis?.length) return;

    const primeiro = elementosFocaveis[0];
    const ultimo = elementosFocaveis[elementosFocaveis.length - 1];
    if (event.shiftKey && document.activeElement === primeiro) {
      event.preventDefault();
      ultimo.focus();
    } else if (!event.shiftKey && document.activeElement === ultimo) {
      event.preventDefault();
      primeiro.focus();
    }
  }

  const avatar = (
    <PoliticoAvatar
      nome={nome}
      fotoUrl={politico.foto_url}
      tamanho="xl"
      loading="eager"
      onImageLoad={() => setFotoCarregada(true)}
      onImageError={() => setFotoCarregada(false)}
    />
  );

  const valorFicha =
    "mt-0.5 text-[13px] font-medium text-slate-800 sm:text-sm lg:text-[15px]";
  const classeFiltro =
    "rounded px-2.5 py-1 text-xs font-medium transition-colors motion-reduce:transition-none";
  const filtroAtivo = "bg-wine-700 text-white";
  const filtroInativo = "bg-slate-100 text-slate-700 hover:bg-slate-200/80";
  const materiasFiltradas = filtroCategoria
    ? materias.recentes.filter((m) => m.categoria_app === filtroCategoria)
    : materias.recentes;

  return (
    <div className="mx-auto max-w-6xl space-y-6 lg:space-y-8">
      {barraSuperior}

      <header className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center lg:grid lg:max-w-none lg:grid-cols-[auto_1fr_auto] lg:items-center lg:gap-10 lg:text-left">
        {podeAmpliarFoto ? (
          <button
            type="button"
            onClick={() => {
              setLightboxFallbackLevel(0);
              setIsLightboxImageLoaded(false);
              setFotoAmpliada(true);
            }}
            onMouseEnter={preCarregarFotoLightbox}
            onFocus={preCarregarFotoLightbox}
            onTouchStart={preCarregarFotoLightbox}
            aria-label={`Ampliar foto de ${nome}`}
            className="group relative shrink-0 cursor-zoom-in rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-wine-600 focus-visible:ring-offset-2 motion-reduce:transform-none"
          >
            {avatar}
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/0 text-white opacity-0 transition-all duration-200 group-hover:bg-slate-950/30 group-hover:opacity-100 motion-reduce:transition-none">
              <ZoomIn className="h-6 w-6" aria-hidden="true" />
            </span>
          </button>
        ) : (
          avatar
        )}

        <div className="w-full min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-petroleum-900 lg:text-4xl">
            {nome}
          </h1>
          <p className="mt-1 flex flex-wrap items-center justify-center gap-x-1.5 text-sm text-slate-600 lg:mt-1.5 lg:justify-start lg:text-[15px]">
            <span>{formatarCargo(politico.cargo_atual)}</span>
            {politico.partido_atual && (
              <>
                <span aria-hidden="true">•</span>
                <span className="font-semibold text-wine-700">
                  {politico.partido_atual}
                </span>
              </>
            )}
            {politico.gabinete && (
              <span className="inline-flex items-center gap-x-1.5 lg:hidden">
                <span aria-hidden="true">•</span>
                <span>Gabinete {politico.gabinete}</span>
              </span>
            )}
          </p>

          <dl className="mx-auto mt-6 grid max-w-lg grid-cols-2 gap-x-4 gap-y-3 text-left lg:mx-0 lg:mt-5 lg:max-w-xl lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:gap-x-8 lg:gap-y-3">
            <div className="min-w-0">
              <dt>
                <Rotulo className="lg:text-[11px]">Nome civil</Rotulo>
              </dt>
              <dd className={valorFicha}>{nomeCompleto}</dd>
            </div>
            <div className="min-w-0">
              <dt>
                <Rotulo className="lg:text-[11px]">Telefone</Rotulo>
              </dt>
              <dd className={valorFicha}>
                {telefone?.texto ? (
                  <a
                    href={`tel:${telefone.texto.replace(/[^\d+]/g, "")}`}
                    className="tabular-nums hover:text-wine-700 hover:underline"
                  >
                    {telefone.texto}
                  </a>
                ) : (
                  <span className="text-slate-400">Não informado</span>
                )}
              </dd>
            </div>
            <div
              className={`col-span-2 min-w-0 ${
                politico.gabinete ? "lg:col-span-1" : ""
              }`}
            >
              <dt>
                <Rotulo className="lg:text-[11px]">E-mail</Rotulo>
              </dt>
              <dd className={valorFicha}>
                {politico.email ? (
                  <a
                    href={`mailto:${politico.email}`}
                    className="block whitespace-nowrap text-[12px] hover:text-wine-700 hover:underline min-[380px]:text-[13px] sm:text-sm lg:whitespace-normal lg:break-words lg:text-[15px]"
                  >
                    {politico.email}
                  </a>
                ) : (
                  <span className="text-slate-400">Não informado</span>
                )}
              </dd>
            </div>
            {politico.gabinete && (
              <div className="hidden min-w-0 lg:block">
                <dt>
                  <Rotulo className="lg:text-[11px]">Gabinete</Rotulo>
                </dt>
                <dd className={valorFicha}>{politico.gabinete}</dd>
              </div>
            )}
          </dl>
        </div>

        <dl
          className={`mt-2 grid w-full divide-x divide-slate-200/90 lg:mt-0 lg:flex lg:w-auto lg:shrink-0 lg:items-center ${
            mostrarIndicadorMaterias ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          {mostrarIndicadorMaterias && (
            <div className="px-2 text-center lg:px-7 lg:first:pl-0 lg:last:pr-0">
              <dd className="text-xl font-semibold tabular-nums text-petroleum-900 sm:text-2xl lg:text-3xl">
                {totalMaterias.toLocaleString("pt-BR")}
              </dd>
              <dt className="mt-0.5 lg:mt-1">
                <Rotulo className="lg:text-xs">Matérias em 2026</Rotulo>
              </dt>
            </div>
          )}
          <div className="px-2 text-center lg:px-7 lg:first:pl-0 lg:last:pr-0">
            <dd className="whitespace-nowrap text-xl font-semibold tabular-nums text-petroleum-900 sm:text-2xl lg:text-3xl">
              {formatarMoeda(diarias.total_valor)}
            </dd>
            <dt className="mt-0.5 lg:mt-1">
              <Rotulo className="lg:text-xs">Diárias em 2026</Rotulo>
            </dt>
          </div>
        </dl>
      </header>

      <div
        role="tablist"
        aria-label="Seções do perfil"
        className={`grid border-b border-slate-200 md:flex md:justify-center md:gap-10 ${
          abas.length === 3 ? "grid-cols-3" : "grid-cols-2"
        }`}
      >
        {abas.map(({ id: idAba, label }, indice) => (
          <button
            key={idAba}
            ref={(elemento) => {
              tabRefs.current[indice] = elemento;
            }}
            id={`aba-${idAba}`}
            type="button"
            role="tab"
            aria-selected={abaAtiva === idAba}
            aria-controls={`painel-${idAba}`}
            tabIndex={abaAtiva === idAba ? 0 : -1}
            onClick={() => setAbaAtiva(idAba)}
            onKeyDown={(event) => selecionarAbaPeloTeclado(event, indice)}
            className={`-mb-px border-b-2 px-1 py-3 text-center text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none md:px-3 lg:text-[15px] ${
              abaAtiva === idAba
                ? "border-wine-700 text-wine-800"
                : "border-transparent text-slate-500 hover:text-petroleum-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {abaAtiva === "sobre" && (
        <div
          key={abaAtiva}
          id="painel-sobre"
          role="tabpanel"
          aria-labelledby="aba-sobre"
          tabIndex={0}
          className="tab-fade-in mx-auto max-w-3xl space-y-4 outline-none lg:max-w-none lg:space-y-5"
        >
          <div className="space-y-4 lg:grid lg:grid-cols-[1.7fr_1fr] lg:items-start lg:gap-7 lg:space-y-0">
          {paragrafosBiografia.length > 0 && (
            <section className="rounded-md border border-slate-200/90 bg-white p-5 sm:p-6 lg:p-7">
              <h2 className="text-lg font-semibold tracking-tight text-petroleum-900 lg:text-xl">
                Biografia
              </h2>
              <BiografiaRolavel paragrafos={paragrafosBiografia} />
            </section>
          )}

          <section className={`rounded-md border border-slate-200/90 bg-white p-5 sm:p-6 lg:p-7 ${paragrafosBiografia.length === 0 ? "lg:col-span-2" : ""}`}>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <h2 className="text-base font-semibold tracking-tight text-petroleum-900 sm:text-lg lg:text-xl">
                Eleições e Patrimônio (TSE)
              </h2>
              <a
                href={
                  eleicoesOrdenadas.find((e) => e.fonte_url)?.fonte_url ??
                  "https://dadosabertos.tse.jus.br/"
                }
                target="_blank"
                rel="noreferrer"
                className={`shrink-0 whitespace-nowrap ${classeLink}`}
              >
                Dados Abertos ↗
              </a>
            </div>

            {eleicoesOrdenadas.length === 0 ? (
              <p className="pt-3.5 text-sm text-slate-500">
                Nenhum registro eleitoral vinculado.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {eleicoesOrdenadas.map((historico) => {
                  const temQuocientePartidario = historico.situacao
                    .toLocaleUpperCase("pt-BR")
                    .split(/\s+/)
                    .includes("QP");

                  return (
                    <article
                      key={historico.ano_eleicao}
                      className="space-y-2 py-3.5 first:pt-3.5 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 text-sm text-slate-600 lg:text-[15px]">
                          <span className="font-semibold tabular-nums text-petroleum-900">
                            {historico.ano_eleicao}
                          </span>{" "}
                          • {historico.cargo} ({historico.partido_sigla})
                        </p>
                        <span
                          title={
                            temQuocientePartidario
                              ? "QP — Quociente Partidário"
                              : historico.situacao
                          }
                          className="shrink-0 whitespace-nowrap rounded bg-wine-50 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-wine-800"
                        >
                          {historico.situacao}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-500 lg:text-sm">
                          Patrimônio declarado
                        </span>
                        <span className="whitespace-nowrap text-base font-semibold tabular-nums text-petroleum-900 sm:text-lg lg:text-xl">
                          {historico.total_bens_declarados !== null
                            ? formatarMoeda(historico.total_bens_declarados)
                            : "Não informado"}
                        </span>
                      </div>

                      {historico.votos_recebidos !== null ? (
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-slate-500 lg:text-sm">
                            Votos recebidos
                          </span>
                          <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-petroleum-900 sm:text-base">
                            {historico.votos_recebidos.toLocaleString("pt-BR")}{" "}
                            votos
                          </span>
                        </div>
                      ) : ehVicePrefeito ||
                        historico.cargo.toUpperCase().includes("VICE") ? (
                        <p className="text-xs text-slate-500">
                          Votação contabilizada na chapa do titular (TSE).
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
          </div>

          {fontes.length > 0 && (
            <p className="pt-4 text-xs text-slate-500">
              Fontes dos dados: {fontes.join(" • ")}
              {politico.fonte_url && (
                <>
                  {" • "}
                  <a
                    href={politico.fonte_url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-wine-700 hover:underline"
                  >
                    ficha oficial
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      )}

      {abaAtiva === "atuacao" && (
        <div
          key={abaAtiva}
          id="painel-atuacao"
          role="tabpanel"
          aria-labelledby="aba-atuacao"
          tabIndex={0}
          className="tab-fade-in mx-auto max-w-3xl space-y-3 outline-none lg:grid lg:max-w-none lg:grid-cols-2 lg:items-start lg:gap-7 lg:space-y-0"
        >
          {ehVicePrefeito ? (
            <section className="rounded-md border border-slate-200/90 border-l-2 border-l-petroleum-700 bg-white p-5 sm:p-6 lg:p-7">
              <div className="flex items-start gap-2.5">
                <Info
                  aria-hidden="true"
                  className="mt-0.5 h-4 w-4 shrink-0 text-petroleum-700"
                />
                <div className="space-y-1.5">
                  <h2 className="text-sm font-semibold text-petroleum-900 sm:text-base">
                    Atuação no Poder Executivo
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                    O Vice-Prefeito não possui iniciativa legislativa própria na
                    Câmara Municipal, atuando na gestão do Poder Executivo e na
                    condução de projetos quando em exercício do cargo de
                    Prefeito.
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <CaixaExpansivel
              titulo="Projetos e Matérias"
              contagem={totalMaterias}
              defaultOpen={false}
            >
              {ehPrefeito && (
                <p className="mb-3 rounded border border-slate-200/80 border-l-2 border-l-petroleum-700 bg-slate-50/70 px-3 py-2 text-xs leading-relaxed text-slate-600">
                  Projetos de autoria institucional do Poder Executivo
                  (Prefeitura Municipal de Santarém).
                </p>
              )}

              {materias.resumo_por_categoria.length > 0 && (
              <div
                role="group"
                aria-label="Filtrar por categoria"
                className="flex flex-wrap gap-1.5 pb-3"
              >
                <button
                  type="button"
                  aria-pressed={filtroCategoria === null}
                  onClick={() => setFiltroCategoria(null)}
                  className={`${classeFiltro} ${
                    filtroCategoria === null ? filtroAtivo : filtroInativo
                  }`}
                >
                  Todos
                </button>
                {materias.resumo_por_categoria.map((categoria) => {
                  const ativo = filtroCategoria === categoria.categoria_app;
                  return (
                    <button
                      key={categoria.categoria_app}
                      type="button"
                      aria-pressed={ativo}
                      onClick={() =>
                        setFiltroCategoria(ativo ? null : categoria.categoria_app)
                      }
                      className={`${classeFiltro} tabular-nums ${
                        ativo ? filtroAtivo : filtroInativo
                      }`}
                    >
                      {formatarCategoriaMateria(categoria.categoria_app)}{" "}
                      <span className="font-semibold">{categoria.total}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {materias.recentes.length === 0 ? (
              <p className="py-3 text-sm text-slate-500">
                {ehExecutivo
                  ? "O Poder Executivo não possui matérias legislativas na Câmara."
                  : "Nenhuma matéria legislativa vinculada a este político em 2026."}
              </p>
            ) : materiasFiltradas.length === 0 ? (
              <p className="py-3 text-sm text-slate-500">
                Não há itens de “{formatarCategoriaMateria(filtroCategoria ?? "")}”
                entre as matérias mais recentes exibidas.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {materiasFiltradas.map((materia) => (
                  <li key={materia.id} className="space-y-2 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="rounded bg-petroleum-50 px-2 py-0.5 font-semibold tabular-nums text-petroleum-900">
                        {materia.tipo_sigla} {materia.numero}/{materia.ano}
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {formatarData(materia.data_apresentacao)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-800 lg:text-[15px]">
                      {suavizarCaixaAlta(materia.ementa)}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        {formatarCategoriaMateria(materia.categoria_app)}
                      </span>
                      <div className="flex items-center gap-3">
                        {materia.texto_original_url && (
                          <a
                            href={materia.texto_original_url}
                            target="_blank"
                            rel="noreferrer"
                            className={classeLink}
                          >
                            Documento PDF
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <a
                          href={materia.fonte_url}
                          target="_blank"
                          rel="noreferrer"
                          className={classeLink}
                        >
                          Ver no SAPL
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CaixaExpansivel>
          )}

          <CaixaExpansivel
            titulo="Diárias e Viagens"
            contagem={diarias.quantidade}
            defaultOpen={false}
          >
            <p className="pb-3 text-xs leading-relaxed text-slate-500">
              Diárias são valores previstos em lei para custear hospedagem,
              alimentação e deslocamento em viagens a serviço do município.
            </p>

            {diarias.itens.length === 0 ? (
              <p className="py-3 text-sm text-slate-500">
                Nenhuma diária registrada para este político em 2026.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {diarias.itens.map((diaria) => (
                  <li key={diaria.id} className="space-y-2 py-4">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-xs tabular-nums text-slate-500">
                        {formatarData(diaria.data_empenho)}
                      </span>
                      <span className="whitespace-nowrap text-base font-semibold tabular-nums text-wine-800 lg:text-lg">
                        {formatarMoeda(diaria.valor)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-slate-700 lg:text-[15px]">
                      {diaria.historico}
                    </p>
                    <p className="text-xs text-slate-500">
                      {diaria.unidade_nome} •{" "}
                      <span className="tabular-nums">
                        Empenho {diaria.numero_empenho}
                      </span>
                    </p>
                    {diaria.devolucao > 0 && (
                      <p className="text-xs font-medium tabular-nums text-wine-700">
                        Valor devolvido: {formatarMoeda(diaria.devolucao)}
                      </p>
                    )}
                    {diaria.fonte_url && (
                      <a
                        href={diaria.fonte_url}
                        target="_blank"
                        rel="noreferrer"
                        className={classeLink}
                      >
                        Empenho no Portal da Transparência
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CaixaExpansivel>
        </div>
      )}

      {ehVereador && abaAtiva === "votacoes" && (
        <div
          key={abaAtiva}
          id="painel-votacoes"
          role="tabpanel"
          aria-labelledby="aba-votacoes"
          tabIndex={0}
          className="tab-fade-in mx-auto max-w-3xl space-y-4 outline-none lg:max-w-none lg:space-y-5"
        >
          <section className="rounded-md border border-slate-200/90 bg-white p-5 sm:p-6 lg:p-7">
            <h2 className="text-lg font-semibold tracking-tight text-petroleum-900 lg:text-xl">
              Votações Nominais na Câmara
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              A Câmara Municipal registra a maioria das deliberações de forma
              simbólica (apenas placar geral). Esta seção exibe apenas votações
              com registro nominal individual no SAPL.
            </p>

            <dl className="mt-5 grid grid-cols-3 divide-x divide-slate-200/90 border-y border-slate-100 py-4 text-center">
              <div className="px-2">
                <dd className="text-xl font-semibold tabular-nums text-petroleum-900 sm:text-2xl">
                  {votacoes.resumo.sim.toLocaleString("pt-BR")}
                </dd>
                <dt className="mt-0.5">
                  <Rotulo className="lg:text-xs">Sim</Rotulo>
                </dt>
              </div>
              <div className="px-2">
                <dd className="text-xl font-semibold tabular-nums text-wine-800 sm:text-2xl">
                  {votacoes.resumo.nao.toLocaleString("pt-BR")}
                </dd>
                <dt className="mt-0.5">
                  <Rotulo className="lg:text-xs">Não</Rotulo>
                </dt>
              </div>
              <div className="px-2">
                <dd className="text-xl font-semibold tabular-nums text-slate-700 sm:text-2xl">
                  {votacoes.resumo.abstencao.toLocaleString("pt-BR")}
                </dd>
                <dt className="mt-0.5">
                  <Rotulo className="lg:text-xs">Abstenção</Rotulo>
                </dt>
              </div>
            </dl>

            {votacoes.recentes.length === 0 ? (
              <p className="pt-5 text-sm text-slate-500">
                Nenhuma votação nominal registrada para este parlamentar em
                2026.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-slate-200">
                {votacoes.recentes.map((item) => {
                  const votoLower = item.voto.toLocaleLowerCase("pt-BR");
                  const corVoto = votoLower.startsWith("sim")
                    ? "text-petroleum-900"
                    : votoLower.startsWith("não") || votoLower.startsWith("nao")
                      ? "text-wine-800"
                      : "text-slate-700";

                  return (
                    <article
                      key={item.id}
                      className="py-4 first:pt-4 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold tabular-nums text-petroleum-900">
                            {item.codigo}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            |
                          </span>
                          <span className="text-slate-500">
                            Voto:{" "}
                            <strong className={`font-semibold ${corVoto}`}>
                              {item.voto}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            |
                          </span>
                          <span className="text-slate-500">
                            {formatarResultadoVotacao(item.resultado)}
                          </span>
                        </div>
                        <span className="shrink-0 tabular-nums text-slate-500">
                          {formatarData(item.data)}
                        </span>
                      </div>

                      <p className="mt-2 text-sm leading-relaxed text-slate-700 lg:text-[15px]">
                        {suavizarCaixaAlta(item.ementa)}
                      </p>

                      <div className="mt-2.5">
                        <a
                          href={item.fonte_url}
                          target="_blank"
                          rel="noreferrer"
                          className={classeLink}
                        >
                          Ver no SAPL
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <LinhaTempoMandato compacto />

      {fotoAmpliada &&
        podeAmpliarFoto &&
        fotoOriginalResolvida &&
        createPortal(
          <div
            ref={dialogFotoRef}
            role="dialog"
            aria-modal="true"
            aria-label={`Foto ampliada de ${nome}`}
            tabIndex={-1}
            onKeyDown={prenderFocoNoLightbox}
            onClick={(event) => {
              if (event.target === event.currentTarget) setFotoAmpliada(false);
            }}
            className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-sm outline-none"
          >
            <button
              ref={fecharFotoRef}
              type="button"
              onClick={() => setFotoAmpliada(false)}
              aria-label="Fechar visualização da foto"
              className="fixed right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 active:scale-[0.98] motion-reduce:transform-none motion-reduce:transition-none sm:right-6 sm:top-6"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div
              onClick={(event) => {
                if (event.target === event.currentTarget) {
                  setFotoAmpliada(false);
                }
              }}
              className="politico-lightbox-enter flex h-full w-full flex-col items-center justify-center gap-4 px-4 py-16"
            >
              <div className="relative flex min-h-[260px] min-w-[260px] max-h-[75vh] max-w-[90vw] items-center justify-center sm:min-h-[360px] sm:min-w-[360px]">
                {!isLightboxImageLoaded && (
                  <>
                    <img
                      src={fotoAvatarCache ?? fotoOriginalResolvida}
                      alt=""
                      aria-hidden="true"
                      className="h-64 w-64 rounded-md object-cover object-top opacity-75 blur-sm sm:h-80 sm:w-80"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />
                    </div>
                  </>
                )}

                <img
                  ref={lightboxImgRef}
                  src={lightboxSrc ?? fotoOriginalResolvida}
                  alt={`Foto ampliada de ${nome}`}
                  loading="eager"
                  decoding="async"
                  onLoad={() => setIsLightboxImageLoaded(true)}
                  onError={() => {
                    if (
                      lightboxFallbackLevel === 0 &&
                      fotoOtimizadaLightbox !== fotoOriginalResolvida
                    ) {
                      setLightboxFallbackLevel(1);
                    } else if (
                      lightboxFallbackLevel < 2 &&
                      fotoAvatarCache &&
                      fotoAvatarCache !== lightboxSrc
                    ) {
                      setLightboxFallbackLevel(2);
                    } else {
                      setIsLightboxImageLoaded(true);
                    }
                  }}
                  className={`h-auto w-auto max-h-[75vh] max-w-[90vw] rounded-md object-contain shadow-2xl transition-opacity duration-200 motion-reduce:transition-none ${
                    isLightboxImageLoaded
                      ? "opacity-100"
                      : "pointer-events-none absolute inset-0 m-auto opacity-0"
                  }`}
                />
              </div>

              <p className="max-w-[90vw] text-center text-sm text-white/90">
                {nome} • {formatarCargo(politico.cargo_atual)}
                {politico.partido_atual ? ` (${politico.partido_atual})` : ""}
              </p>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
