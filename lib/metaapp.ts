import 'server-only';
import { z } from 'zod';
import type { AgendaEmpresa } from './disponibilidade';

/**
 * Lê a Agenda do Meta-App (quem está ocupado e quando). Só leitura e só no
 * servidor: a credencial e os horários de cada pessoa nunca vão ao navegador.
 *
 * Duas formas de entrar, pelas variáveis de ambiente:
 *  - METAAPP_SEGREDO: segredo entre sistemas, no cabeçalho x-metaapp-segredo.
 *    É a recomendada, e usa a rota /agenda/pape do Meta-App;
 *  - METAAPP_USUARIO e METAAPP_SENHA: login comum. Funciona sem mudar nada lá,
 *    mas com o login Microsoft ligado só conta admin entra por senha.
 *
 * Sem configuração a tela explica o que falta; com o Meta-App fora do ar o
 * resto do PAPE continua funcionando. Por isso nada aqui lança para a página.
 */

const BASE = (process.env.METAAPP_API_URL ?? '').trim().replace(/\/+$/, '');
const SEGREDO = (process.env.METAAPP_SEGREDO ?? '').trim();
const USUARIO = (process.env.METAAPP_USUARIO ?? '').trim();
const SENHA = process.env.METAAPP_SENHA ?? '';

const TEMPO_LIMITE_MS = 8_000;
/** O token do Meta-App vale 60 min; troca antes, para não vencer no meio. */
const TOKEN_VALE_MS = 50 * 60_000;
/** Depois de um login recusado, espera: insistir gastaria as 10 tentativas por
 *  minuto da conta e trancaria também a pessoa dona dela. */
const PAUSA_APOS_RECUSA_MS = 60_000;

export type RespostaMetaApp =
  | { estado: 'ok'; agenda: AgendaEmpresa }
  | { estado: 'nao-configurada' }
  /** acesso: o Meta-App respondeu e não aceitou a credencial. */
  | { estado: 'indisponivel'; motivo: 'acesso' | 'falha' };

export type EstadoMetaApp = Exclude<RespostaMetaApp, { estado: 'ok' }>;

/* Conferir o formato na entrada faz duas coisas: contrato mudado vira "fora do
   ar" em vez de tela quebrada, e campo que não está aqui é descartado. */
const PESSOAS = z.object({
  pessoas: z.array(z.object({ membro_id: z.number(), nome: z.string() })),
  grupos: z.array(
    z.object({ tipo: z.string(), id: z.number(), nome: z.string(), membro_ids: z.array(z.number()) }),
  ),
});
const OCUPACAO = z.array(
  z.object({
    membro_id: z.number(),
    atualizada_em: z.string(),
    ocupado: z.array(z.tuple([z.number(), z.number(), z.number()])),
  }),
);
const LOGIN = z.object({ access_token: z.string().min(1) });

class AcessoRecusado extends Error {}

export function metaAppConfigurado(): boolean {
  return Boolean(BASE && (SEGREDO || (USUARIO && SENHA)));
}

let sessao: { token: string; expiraEm: number } | null = null;
let entrando: Promise<string> | null = null;
let recusadoAte = 0;

async function entrar(): Promise<string> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    body: new URLSearchParams({ username: USUARIO, password: SENHA }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });
  if (res.status >= 400 && res.status < 500) {
    recusadoAte = Date.now() + PAUSA_APOS_RECUSA_MS;
    throw new AcessoRecusado(`login recusado (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error(`login respondeu HTTP ${res.status}`);
  const { access_token } = LOGIN.parse(await res.json());
  sessao = { token: access_token, expiraEm: Date.now() + TOKEN_VALE_MS };
  return access_token;
}

/** Token da memória ou um login novo; pedidos simultâneos dividem o mesmo login. */
async function obterToken(): Promise<string> {
  if (sessao && Date.now() < sessao.expiraEm) return sessao.token;
  if (Date.now() < recusadoAte) throw new AcessoRecusado('login recusado há menos de um minuto');
  entrando ??= entrar().finally(() => {
    entrando = null;
  });
  return entrando;
}

async function ler<T>(caminho: string, formato: z.ZodType<T>, tentarDeNovo = true): Promise<T> {
  const token = SEGREDO ? null : await obterToken();
  const res = await fetch(`${BASE}${caminho}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : { 'x-metaapp-segredo': SEGREDO },
    cache: 'no-store',
    // Um redirecionamento levaria o segredo para outro endereço.
    redirect: 'error',
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
  });
  if (res.status === 401 && token && tentarDeNovo) {
    // Token derrubado antes da hora (senha trocada, Meta-App reiniciado).
    if (sessao?.token === token) sessao = null;
    return ler(caminho, formato, false);
  }
  if (res.status === 401 || res.status === 403) {
    throw new AcessoRecusado(`${caminho} recusou a credencial (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error(`${caminho} respondeu HTTP ${res.status}`);
  return formato.parse(await res.json());
}

/** Com o segredo, a rota feita para o PAPE; com login, as duas da tela da Agenda. */
async function lerAgenda(): Promise<AgendaEmpresa> {
  if (SEGREDO) return ler('/agenda/pape', PESSOAS.extend({ ocupacao: OCUPACAO }));
  const [{ pessoas, grupos }, { pessoas: ocupacao }] = await Promise.all([
    ler('/agenda/pessoas', PESSOAS),
    ler('/agenda/ocupacao', z.object({ pessoas: OCUPACAO })),
  ]);
  return { pessoas, grupos, ocupacao };
}

export async function buscarAgenda(): Promise<RespostaMetaApp> {
  if (!metaAppConfigurado()) return { estado: 'nao-configurada' };
  try {
    return { estado: 'ok', agenda: await lerAgenda() };
  } catch (error) {
    console.error('Erro ao consultar a agenda do Meta-App:', error);
    return { estado: 'indisponivel', motivo: error instanceof AcessoRecusado ? 'acesso' : 'falha' };
  }
}
