const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<unknown>>();

export interface PoliticoResumo {
  id: number;
  slug: string;
  nome_exibicao: string;
  nome_completo: string;
  poder: "EXECUTIVO" | "LEGISLATIVO";
  cargo_atual: "PREFEITO" | "VICE_PREFEITO" | "VEREADOR";
  partido_atual: string;
  foto_url: string | null;
  qtd_diarias_2026: number;
  total_diarias_2026: number;
  qtd_materias_2026: number;
}

export interface RespostaPoliticos {
  total: number;
  politicos: PoliticoResumo[];
}

export interface MateriaVotacaoResumo {
  resultado: string;
  natureza: string | null;
  data: string | null;
  observacao?: string | null;
  votos_sim: number;
  votos_nao: number;
  votos_abstencoes: number;
  possui_votos_nominais: boolean;
  total_votos_nominais?: number;
}

export interface MateriaItem {
  id: number;
  numero: number;
  ano: number;
  data_apresentacao: string | null;
  ementa: string;
  em_tramitacao: boolean;
  texto_original_url: string | null;
  fonte_url: string;
  tipo_sigla: string;
  tipo_descricao: string;
  categoria_app: string;
  autores: {
    id: number;
    slug?: string;
    nome_exibicao: string;
    partido_atual: string;
  }[];
  votacao?: MateriaVotacaoResumo | null;
}

export interface RespostaMaterias {
  total: number;
  pagina: number;
  limite: number;
  total_paginas: number;
  materias: MateriaItem[];
}

export interface ObraItem {
  id: number;
  slug: string;
  titulo: string;
  secretaria: string | null;
  exercicio: number;
  data_publicacao: string | null;
  arquivo_url: string | null;
  pagina_portal_url: string;
}

export interface RespostaObras {
  total: number;
  secretarias_disponiveis: string[];
  obras: ObraItem[];
}

function fetchJson<T>(caminho: string): Promise<T> {
  const cacheKey = `${API_BASE_URL}${caminho}`;
  const now = Date.now();
  for (const [key, entry] of responseCache) {
    if (entry.expiresAt <= now) responseCache.delete(key);
  }

  const cached = responseCache.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    return Promise.resolve(cached.data as T);
  }

  if (cached) responseCache.delete(cacheKey);

  const requestInFlight = inFlightRequests.get(cacheKey);
  if (requestInFlight) return requestInFlight as Promise<T>;

  const request = fetch(cacheKey)
    .then((resposta) => {
      if (!resposta.ok) {
        throw new Error(`Erro ao consultar ${caminho} (${resposta.status})`);
      }
      return resposta.json() as Promise<T>;
    })
    .then((data) => {
      responseCache.set(cacheKey, {
        data,
        expiresAt: Date.now() + CACHE_TTL_MS,
      });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, request);
  return request;
}

export function buscarPoliticos(poder?: string) {
  const query = poder && poder !== "TODOS" ? `?poder=${poder}` : "";
  return fetchJson<RespostaPoliticos>(`/politicos${query}`);
}

export function buscarMaterias(params?: {
  busca?: string;
  categoria?: string;
  politico_id?: string | number;
  limite?: number;
  pagina?: number;
}) {
  const search = new URLSearchParams();
  if (params?.busca) search.set("busca", params.busca);
  if (params?.categoria) search.set("categoria", params.categoria);
  if (params?.politico_id) search.set("politico_id", String(params.politico_id));
  if (params?.limite) search.set("limite", String(params.limite));
  if (params?.pagina) search.set("pagina", String(params.pagina));
  const query = search.toString() ? `?${search.toString()}` : "";
  return fetchJson<RespostaMaterias>(`/materias${query}`);
}

export function buscarObras(secretaria?: string) {
  const query = secretaria ? `?secretaria=${secretaria}` : "";
  return fetchJson<RespostaObras>(`/obras${query}`);
}

export function formatarMoeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarData(dataIso: string | null): string {
  if (!dataIso) return "Data não informada";
  const [ano, mes, dia] = dataIso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

export interface PoliticoDetalhe {
  id: number;
  slug: string;
  nome_completo: string;
  nome_exibicao: string;
  cpf_mascarado: string | null;
  poder: "EXECUTIVO" | "LEGISLATIVO";
  cargo_atual: "PREFEITO" | "VICE_PREFEITO" | "VEREADOR";
  partido_atual: string;
  ativo: boolean;
  foto_url: string | null;
  biografia_texto: string | null;
  email: string | null;
  telefone: string | null;
  gabinete: string | null;
  tse_sq_candidato: string | null;
  fonte_url: string | null;
  atualizado_em: string | null;
}

export interface HistoricoEleitoralItem {
  ano_eleicao: number;
  cargo: string;
  partido_sigla: string;
  situacao: string;
  votos_recebidos: number | null;
  total_bens_declarados: number | null;
  fonte_url: string | null;
}

export interface DiariaItem {
  id: number;
  unidade_nome: string;
  numero_empenho: string;
  data_empenho: string;
  valor: number;
  devolucao: number;
  historico: string;
  fonte_url: string | null;
}

export interface MateriaPerfilItem {
  id: number;
  numero: number;
  ano: number;
  data_apresentacao: string | null;
  ementa: string;
  em_tramitacao: boolean;
  texto_original_url: string | null;
  fonte_url: string;
  tipo_sigla: string;
  tipo_descricao: string;
  categoria_app: string;
  votacao?: MateriaVotacaoResumo | null;
}

export interface VotacaoPoliticoResumo {
  total: number;
  sim: number;
  nao: number;
  abstencao: number;
  outros: number;
}

export interface VotoParlamentarRecente {
  id: number;
  codigo: string;
  materia_id: number;
  tipo_sigla: string;
  numero: number;
  ano: number;
  ementa: string;
  voto: string;
  resultado: string;
  data: string | null;
  fonte_url: string;
}

export interface PoliticoPerfilResposta {
  politico: PoliticoDetalhe;
  historico_eleitoral: HistoricoEleitoralItem[];
  diarias: {
    quantidade: number;
    total_valor: number;
    itens: DiariaItem[];
  };
  materias: {
    resumo_por_categoria: { categoria_app: string; total: number }[];
    recentes: MateriaPerfilItem[];
  };
  votacoes?: {
    resumo: VotacaoPoliticoResumo;
    recentes: VotoParlamentarRecente[];
  };
}

export function buscarPoliticoPorId(identificador: string | number) {
  return fetchJson<PoliticoPerfilResposta>(
    `/politicos/${encodeURIComponent(String(identificador))}`,
  );
}

export function formatarCargo(cargo: PoliticoResumo["cargo_atual"]): string {
  const mapa = {
    PREFEITO: "Prefeito",
    VICE_PREFEITO: "Vice-Prefeito",
    VEREADOR: "Vereador(a)",
  };
  return mapa[cargo] || cargo;
}

export function formatarCategoriaMateria(categoria: string): string {
  const mapa: Record<string, string> = {
    PROJETOS_DE_LEI: "Projetos de Lei",
    LEIS_E_PROJETOS: "Projetos de Lei",
    DECRETOS_E_RESOLUCOES: "Decretos e Resoluções",
    REQUERIMENTOS_E_FISCALIZACAO: "Requerimentos e Fiscalização",
    MOCOES: "Moções",
    ADMINISTRATIVO: "Atos Administrativos",
  };
  return mapa[categoria] || categoria;
}

export function formatarResultadoVotacao(resultado: string): string {
  const limpo = resultado.trim();
  if (!limpo) return limpo;
  if (limpo === limpo.toLocaleUpperCase("pt-BR")) {
    const lower = limpo.toLocaleLowerCase("pt-BR");
    return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
  }
  return limpo;
}