import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Building2,
  ChevronDown,
  ExternalLink,
  FileText,
  Home,
  ShieldCheck,
  Users,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

const ITENS_MENU = [
  { to: "/", label: "Início", icon: Home, end: true },
  { to: "/politicos", label: "Políticos", icon: Users, end: false },
  { to: "/projetos", label: "Projetos", icon: FileText, end: false },
  { to: "/obras", label: "Obras", icon: Building2, end: false },
];

const FONTES_OFICIAIS = [
  {
    label: "SAPL — Câmara Municipal de Santarém",
    url: "https://sapl.santarem.pa.leg.br",
  },
  {
    label: "Portal da Transparência — Prefeitura de Santarém",
    url: "https://transparencia.santarem.pa.gov.br",
  },
  {
    label: "TSE — Dados Abertos (2024)",
    url: "https://dadosabertos.tse.jus.br/dataset/candidatos-2024",
  },
];

type FooterSectionKey =
  | "navigation"
  | "sources"
  | "about"
  | "participation";

function FooterAccordionSection({
  id,
  title,
  isOpen,
  onToggle,
  children,
}: {
  id: FooterSectionKey;
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const headingId = `rodape-mobile-${id}-titulo`;
  const panelId = `rodape-mobile-${id}-conteudo`;

  return (
    <section
      aria-labelledby={headingId}
      className="border-b border-white/15 last:border-b-0"
    >
      <h2 id={headingId}>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={onToggle}
          className={`flex min-h-12 w-full cursor-pointer list-none items-center justify-between gap-4 py-3 text-left text-sm font-semibold transition-colors duration-200 active:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 motion-reduce:transition-none ${
            isOpen ? "text-white" : "text-white/90"
          }`}
        >
          {title}
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 transition-transform duration-300 ease-out motion-reduce:transform-none motion-reduce:transition-none ${
              isOpen
                ? "rotate-180 text-mustard-300"
                : "text-teal-100"
            }`}
          />
        </button>
      </h2>
      <div
        id={panelId}
        aria-labelledby={headingId}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className={`grid grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none md:grid-rows-[1fr] md:opacity-100 ${
          isOpen ? "grid-rows-[1fr] opacity-100" : ""
        }`}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </section>
  );
}

export function Layout() {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isPoliticos =
    pathname === "/politicos" || pathname.startsWith("/politicos/");
  const isEditorialWide =
    isPoliticos || pathname === "/projetos" || pathname === "/obras";
  const isDarkHeader = true;
  const [isScrolled, setIsScrolled] = useState(false);
  const [expandedFooterSections, setExpandedFooterSections] = useState<
    Record<FooterSectionKey, boolean>
  >({
    navigation: false,
    sources: false,
    about: false,
    participation: false,
  });
  const mainRef = useRef<HTMLElement>(null);
  const progressTrackRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  function toggleFooterSection(section: FooterSectionKey) {
    setExpandedFooterSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }

  useEffect(() => {
    let progressFrame = 0;

    function updateProgress() {
      progressFrame = 0;

      const scrollableHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const progress =
        scrollableHeight > 0
          ? Math.min(Math.max(window.scrollY / scrollableHeight, 0), 1)
          : 0;

      progressFillRef.current?.style.setProperty(
        "transform",
        `scaleX(${progress})`,
      );
      progressTrackRef.current?.setAttribute(
        "aria-valuenow",
        String(Math.round(progress * 100)),
      );
    }

    function scheduleProgressUpdate() {
      if (progressFrame === 0) {
        progressFrame = window.requestAnimationFrame(updateProgress);
      }
    }

    function updateScrollState() {
      setIsScrolled(window.scrollY > 10);
      scheduleProgressUpdate();
    }

    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(scheduleProgressUpdate);
    if (resizeObserver && mainRef.current) {
      resizeObserver.observe(mainRef.current);
    }

    return () => {
      window.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
      resizeObserver?.disconnect();
      if (progressFrame !== 0) {
        window.cancelAnimationFrame(progressFrame);
      }
    };
  }, []);

  const isTransparent = isHome && !isScrolled;

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-900">
      {/* Cabeçalho superior (celular + desktop) */}
      <header
        className={`sticky top-0 z-40 h-[61px] border-b transition-[background-color,box-shadow,border-color] duration-300 motion-reduce:transition-none ${
          isTransparent
            ? "border-transparent bg-transparent shadow-none backdrop-blur-none"
            : isDarkHeader
              ? "border-white/10 bg-petroleum-900/90 shadow-sm backdrop-blur-md"
              : "border-slate-200/70 bg-warm-neutral/90 shadow-sm backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-wine-700 text-sm font-bold text-white">
              D
            </span>
            <div>
              <p
                className={`text-sm font-bold leading-tight transition-colors duration-300 motion-reduce:transition-none ${
                  isDarkHeader ? "text-white" : "text-slate-900"
                }`}
              >
                DataSTM
              </p>
              <p
                className={`text-[11px] transition-colors duration-300 motion-reduce:transition-none ${
                  isDarkHeader ? "text-white/80" : "text-slate-500"
                }`}
              >
                Santarém • PA
              </p>
            </div>
          </NavLink>

          {/* Menu horizontal visível apenas no desktop */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navegação principal">
            {ITENS_MENU.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-300 motion-reduce:transition-none ${
                    isDarkHeader
                      ? isActive
                        ? "bg-wine-700 text-white"
                        : "text-white/90 hover:bg-white/15 hover:text-white"
                      : isActive
                        ? "bg-wine-700 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div
          ref={progressTrackRef}
          role="progressbar"
          aria-label="Progresso de leitura"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          className={`absolute inset-x-0 bottom-0 h-0.5 transition-opacity duration-200 motion-reduce:transition-none ${
            isScrolled
              ? isDarkHeader
                ? "bg-white/25 opacity-100"
                : "bg-slate-200 opacity-100"
              : "pointer-events-none opacity-0"
          }`}
        >
          <div
            ref={progressFillRef}
            className="h-full origin-left bg-mustard-500"
            style={{ transform: "scaleX(0)" }}
          />
        </div>
      </header>

      {/* Conteúdo da página atual */}
      <main
        ref={mainRef}
        className={`mx-auto ${
          isEditorialWide
            ? "max-w-6xl px-4 sm:px-6 lg:px-8"
            : "max-w-5xl px-4"
        } ${isHome ? "-mt-[61px] pt-0" : "pt-5"}`}
      >
        <div key={pathname} className="page-enter">
          <Outlet />
        </div>
      </main>

      <footer className="relative mt-14 overflow-hidden bg-petroleum-950 text-white">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-mustard-500/60 to-transparent"
        />
        <div className="mx-auto max-w-5xl px-4 pt-10 pb-24 md:pt-12 md:pb-12">
          <div className="hidden gap-9 md:grid md:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_1.3fr_1fr]">
            <section aria-labelledby="rodape-identidade">
              <NavLink
                to="/"
                className="inline-flex items-center gap-2.5 transition-transform active:scale-[0.97] motion-reduce:transform-none motion-reduce:transition-none"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-wine-700 text-sm font-bold text-white">
                  D
                </span>
                <span
                  id="rodape-identidade"
                  className="text-lg font-bold tracking-tight"
                >
                  DataSTM
                </span>
              </NavLink>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-teal-50/75">
                Dados públicos organizados para acompanhar Santarém com mais
                clareza.
              </p>
              <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-teal-50/85">
                <ShieldCheck aria-hidden="true" className="h-4 w-4 text-mustard-400" />
                Projeto independente e apartidário
              </p>
            </section>

            <nav aria-label="Links do rodapé">
              <h2 className="text-sm font-semibold text-white">Navegação</h2>
              <ul className="mt-4 space-y-3">
                {ITENS_MENU.map(({ to, label }) => (
                  <li key={to}>
                    <NavLink
                      to={to}
                      className="inline-block text-sm text-teal-50/70 transition-all duration-200 hover:translate-x-1 hover:text-white active:scale-[0.98] active:opacity-80 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300 motion-reduce:transform-none motion-reduce:transition-none"
                    >
                      {label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>

            <section aria-labelledby="rodape-fontes-titulo">
              <h2 id="rodape-fontes-titulo" className="text-sm font-semibold text-white">
                Fontes oficiais
              </h2>
              <ul className="mt-4 space-y-3">
                {FONTES_OFICIAIS.map(({ label, url }) => (
                  <li key={url}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="group inline-flex items-center gap-2 text-sm text-teal-50/70 transition-all duration-200 hover:translate-x-1 hover:text-white active:scale-[0.98] active:opacity-80 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300 motion-reduce:transform-none motion-reduce:transition-none"
                    >
                      {label}
                      <ExternalLink
                        aria-hidden="true"
                        className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="rodape-transparencia-titulo">
              <h2
                id="rodape-transparencia-titulo"
                className="text-sm font-semibold text-white"
              >
                Sobre os dados
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-teal-50/70">
                Reunimos informações de fontes públicas para facilitar a
                consulta. Confira a publicação original nos links de cada
                registro, quando disponíveis.
              </p>
              <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3">
                <p className="text-sm font-medium text-white">
                  Reportar um problema
                </p>
                <span className="mt-1 inline-block rounded-full bg-teal-300/15 px-2 py-0.5 text-xs font-medium text-teal-200">
                  Em breve
                </span>
              </div>
            </section>
          </div>

          <div className="md:hidden">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-wine-700 text-sm font-bold text-white">
                D
              </span>
              <span className="text-base font-bold tracking-tight">DataSTM</span>
              <span className="ml-auto rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-teal-50/80">
                Independente e apartidário
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-teal-50/70">
              Dados públicos organizados para acompanhar Santarém com mais
              clareza.
            </p>

            <div className="mt-5 border-y border-white/15">
              <FooterAccordionSection
                id="navigation"
                title="Navegação"
                isOpen={expandedFooterSections.navigation}
                onToggle={() => toggleFooterSection("navigation")}
              >
                <ul className="space-y-2 pb-4">
                  {ITENS_MENU.map(({ to, label }) => (
                    <li key={to}>
                      <NavLink
                        to={to}
                        className="block py-1 text-sm text-teal-50/70 transition-all duration-200 hover:translate-x-1 hover:text-white active:scale-[0.98] active:opacity-80 motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        {label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </FooterAccordionSection>

              <FooterAccordionSection
                id="sources"
                title="Fontes oficiais"
                isOpen={expandedFooterSections.sources}
                onToggle={() => toggleFooterSection("sources")}
              >
                <ul className="space-y-2 pb-4">
                  {FONTES_OFICIAIS.map(({ label, url }) => (
                    <li key={url}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center gap-2 py-1 text-sm text-teal-50/70 transition-all duration-200 hover:translate-x-1 hover:text-white active:scale-[0.98] active:opacity-80 motion-reduce:transform-none motion-reduce:transition-none"
                      >
                        {label}
                        <ExternalLink
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none"
                        />
                      </a>
                    </li>
                  ))}
                </ul>
              </FooterAccordionSection>

              <FooterAccordionSection
                id="about"
                title="Sobre os dados"
                isOpen={expandedFooterSections.about}
                onToggle={() => toggleFooterSection("about")}
              >
                <p className="pb-4 text-sm leading-relaxed text-teal-50/70">
                  Reunimos informações de fontes públicas para facilitar a
                  consulta. Confira a publicação original nos links de cada
                  registro, quando disponíveis.
                </p>
              </FooterAccordionSection>

              <FooterAccordionSection
                id="participation"
                title="Participação"
                isOpen={expandedFooterSections.participation}
                onToggle={() => toggleFooterSection("participation")}
              >
                <div className="pb-4">
                  <p className="text-sm font-medium text-white">
                    Reportar um problema
                  </p>
                  <span className="mt-1 inline-block rounded-full bg-teal-300/15 px-2 py-0.5 text-xs font-medium text-teal-200">
                    Em breve
                  </span>
                </div>
              </FooterAccordionSection>
            </div>
          </div>

          <div className="mt-9 flex flex-col gap-2 pt-5 text-center text-xs leading-relaxed text-teal-50/55 sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <p>
              Consulte as fontes oficiais para verificar os dados e seus
              contextos.
            </p>
            <p className="sm:text-right">© {new Date().getFullYear()} DataSTM</p>
          </div>
        </div>
      </footer>

      {/* Barra de navegação inferior visível apenas no celular */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-20 border-t border-slate-200 bg-white md:hidden"
        aria-label="Navegação móvel"
      >
        <div className="mx-auto flex max-w-md justify-around py-2">
          {ITENS_MENU.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-w-[64px] flex-col items-center gap-0.5 py-1 text-[11px] transition motion-reduce:transition-none ${
                  isActive ? "font-semibold text-teal-700" : "text-slate-500"
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}