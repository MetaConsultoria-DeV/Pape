import 'server-only';
import { getDashboardData } from '@/components/dashboard/data';
import { SERVER_API_URL } from '@/lib/api';
import {
  FAIXAS,
  FAIXA_PADRAO,
  montarCarteira,
  montarDicas,
  montarEquipe,
  type Carteira,
  type DicaConsultor,
  type EquipeDoProjeto,
  type Faixa,
  type ProjetoPape,
} from '@/lib/disponibilidade';
import { buscarAgenda, metaAppConfigurado, type EstadoMetaApp } from '@/lib/metaapp';

/**
 * Busca as fontes do cruzamento e devolve só o resultado: a página recebe
 * totais, nunca os horários de cada pessoa. As contas estão em lib/disponibilidade.ts.
 */

async function buscarProjetos(): Promise<ProjetoPape[] | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/projetos/all`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as ProjetoPape[];
  } catch (error) {
    console.error('Erro ao buscar projetos para a disponibilidade:', error);
    return null;
  }
}

/** `avisos`: o que faltou do PAPE e muda a leitura da tela. */
export type RespostaCarteira = EstadoMetaApp | { estado: 'ok'; carteira: Carteira; avisos: string[] };

export async function carregarCarteira(faixa: Faixa): Promise<RespostaCarteira> {
  if (!metaAppConfigurado()) return { estado: 'nao-configurada' };

  const [resposta, projetos, dashboard] = await Promise.all([
    buscarAgenda(),
    buscarProjetos(),
    getDashboardData(),
  ]);
  if (resposta.estado !== 'ok') return resposta;

  const avisos: string[] = [];
  if (!projetos) {
    avisos.push('A lista de projetos do PAPE não respondeu: faltam os gerentes e os projetos sem ninguém na equipe.');
  }
  if (!dashboard) {
    avisos.push('As respostas do PAPE não carregaram: os sinais abaixo não consideram atraso.');
  }

  return {
    estado: 'ok',
    avisos,
    carteira: montarCarteira(
      {
        agenda: resposta.agenda,
        projetos: projetos ?? [],
        // detalhe.projetos traz o id do projeto. Em projetos_atuais o `id` é o
        // do acompanhamento: cruzar por ele ligaria a equipe ao projeto errado.
        respostas: dashboard?.detalhe?.projetos ?? [],
      },
      faixa,
      new Date(),
    ),
  };
}

export type RespostaEquipe = EstadoMetaApp | { estado: 'ok'; equipe: EquipeDoProjeto };

export async function carregarEquipe(
  membros: { id: number; nome: string; cargo: string }[],
  cronograma: string | null,
  faixa: Faixa,
): Promise<RespostaEquipe> {
  const resposta = await buscarAgenda();
  if (resposta.estado !== 'ok') return resposta;
  return { estado: 'ok', equipe: montarEquipe(resposta.agenda, membros, cronograma, faixa, new Date()) };
}

export type RespostaDicas = EstadoMetaApp | { estado: 'ok'; pessoas: DicaConsultor[] };

export async function carregarDicas(): Promise<RespostaDicas> {
  const resposta = await buscarAgenda();
  if (resposta.estado !== 'ok') return resposta;
  return { estado: 'ok', pessoas: montarDicas(resposta.agenda, FAIXAS[FAIXA_PADRAO], new Date()) };
}
