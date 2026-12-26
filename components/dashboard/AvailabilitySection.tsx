'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  ClipboardList,
  Search,
  Unplug,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import Selo from '@/components/Selo';
import {
  DIAS_ROTINA_ANTIGA,
  DURACAO_REUNIAO_MIN,
  FAIXAS,
  HORAS_MINIMAS_POR_PROJETO,
  PROJETOS_IDEAIS,
  SINAIS,
  SITUACOES,
  formatarHoras,
  formatarJanela,
  plural,
  type Carteira,
  type FaixaId,
  type PessoaDisponibilidade,
  type ProjetoDisponibilidade,
  type SinalProjeto,
  type SituacaoPessoa,
} from '@/lib/disponibilidade';
import { EmptyChart, SectionHeader, StatCard } from './Chrome';
import { getStatusVariant } from './utils';

const HORAS_MINIMAS = formatarHoras(HORAS_MINIMAS_POR_PROJETO);
const REUNIAO = formatarHoras(DURACAO_REUNIAO_MIN / 60);

type Filtro = 'todas' | SituacaoPessoa;
const FILTROS: Filtro[] = ['todas', 'com-espaco', 'equilibrado', 'pouco-tempo', 'sobrecarga', 'sem-agenda'];

/** Quem não informou a agenda pode também estar em sobrecarga: aparece nos dois. */
const passaNoFiltro = (p: PessoaDisponibilidade, filtro: Filtro) =>
  filtro === 'todas' || (filtro === 'sem-agenda' ? p.agenda === null : p.situacao === filtro);

export function AvailabilitySection({
  carteira: { projetos, pessoas },
  avisos,
  faixaId,
}: {
  carteira: Carteira;
  avisos: string[];
  faixaId: FaixaId;
}) {
  const quantos = (filtro: Filtro) => pessoas.filter((p) => passaNoFiltro(p, filtro)).length;
  const comAgenda = pessoas.length - quantos('sem-agenda');
  const emAlerta = projetos.filter((p) => SINAIS[p.sinal].alerta).length;
  const semDados = projetos.filter((p) => p.sinal === 'faltam-agendas').length;

  return (
    <>
      <section className="dashboard-hero-panel" aria-label="Resumo da disponibilidade">
        <div>
          <span className="eyebrow text-meta-blue">Disponibilidade</span>
          <h2>Quem tem tempo para os projetos</h2>
          <p>
            Cruza a rotina semanal que cada pessoa publica na Agenda do Meta-App com os projetos ativos. Conta o tempo
            livre {FAIXAS[faixaId].descricao}. Quem não publicou aparece como “não informou”, nunca como livre.
          </p>
        </div>

        <div className="dashboard-satisfaction" aria-label="Agendas publicadas">
          <div>
            <span>Agendas publicadas</span>
            <strong>{comAgenda}</strong>
          </div>
          <div className="dashboard-score-track" aria-hidden="true">
            <span style={{ width: `${pessoas.length ? (comAgenda / pessoas.length) * 100 : 0}%` }} />
          </div>
          <small>de {plural(pessoas.length, 'pessoa', 'pessoas')} entre consultores e equipes</small>
        </div>
      </section>

      {avisos.map((aviso) => (
        <p className="disp-aviso disp-aviso-alerta" key={aviso} role="status">
          <AlertTriangle size={18} aria-hidden="true" />
          {aviso}
        </p>
      ))}

      <section className="dashboard-stats-grid" aria-label="Indicadores de disponibilidade">
        <StatCard
          icon={ClipboardList}
          label="Projetos ativos"
          value={String(projetos.length)}
          detail={
            emAlerta
              ? `${emAlerta} com alerta de equipe na lista abaixo.`
              : semDados
                ? `${semDados} sem agendas suficientes para avaliar.`
                : 'Nenhum com alerta de equipe.'
          }
          featured
        />
        <StatCard
          icon={UserCheck}
          label="Com espaço"
          value={String(quantos('com-espaco'))}
          detail={`Pessoas que aguentam mais um projeto com ${HORAS_MINIMAS} por semana em cada.`}
          tone="success"
        />
        <StatCard
          icon={AlertTriangle}
          label="Sobrecarga"
          value={String(quantos('sobrecarga'))}
          detail={`Pessoas em ${PROJETOS_IDEAIS + 1} projetos ativos ou mais.`}
          tone="danger"
        />
        <StatCard
          icon={UserX}
          label="Não informaram"
          value={String(quantos('sem-agenda'))}
          detail="Sem agenda publicada, não dá para saber quanto tempo têm."
          tone="warning"
        />
      </section>

      <section className="dashboard-card dashboard-project-card">
        <SectionHeader
          icon={CalendarClock}
          eyebrow="Projetos"
          title="O tempo da equipe em cada projeto"
          description="Primeiro o que pede atenção. O tempo livre de cada pessoa é dividido por igual entre os projetos dela."
        />
        <ProjetosTable projetos={projetos} faixaId={faixaId} />
        <ComoCalculamos />
      </section>

      <section className="dashboard-card dashboard-project-card">
        <SectionHeader
          icon={Users}
          eyebrow="Pessoas"
          title="Carga e tempo livre de cada pessoa"
          description="Consultores e quem está em algum projeto ativo. Use os filtros para achar quem pode entrar em um projeto novo."
        />
        <PessoasTable pessoas={pessoas} />
      </section>
    </>
  );
}

function ProjetosTable({ projetos, faixaId }: { projetos: ProjetoDisponibilidade[]; faixaId: FaixaId }) {
  if (!projetos.length) {
    return <EmptyChart message="Nenhum projeto ativo no momento." />;
  }

  return (
    <div className="dashboard-table-wrap">
      <table className="dashboard-table disp-tabela-projetos">
        <thead>
          <tr>
            <th>Projeto</th>
            <th>Sinal</th>
            <th>Equipe</th>
            <th>Tempo por pessoa</th>
            <th>Melhor horário para reunir</th>
            <th>Cronograma</th>
          </tr>
        </thead>
        <tbody>
          {projetos.map((projeto) => {
            const naoInformaram = projeto.semAgenda.length;
            const sinal = SINAIS[projeto.sinal];
            return (
              <tr key={projeto.id}>
                <td>
                  <strong>
                    <Link href={`/projetos/${projeto.id}?faixa=${faixaId}`} className="disp-link">
                      {projeto.nome}
                    </Link>
                  </strong>
                  <span>{projeto.gerente ?? 'Sem gerente'}</span>
                </td>
                <td>
                  <Selo tom={sinal.tom}>{sinal.rotulo}</Selo>
                </td>
                <td title={naoInformaram ? `Não informaram: ${projeto.semAgenda.join(', ')}` : undefined}>
                  {plural(projeto.equipe, 'pessoa', 'pessoas')}
                  {naoInformaram > 0 && <span>{plural(naoInformaram, 'não informou', 'não informaram')}</span>}
                  {projeto.sobrecarregados > 0 && <span>{projeto.sobrecarregados} em sobrecarga</span>}
                </td>
                <td>
                  {projeto.horasPorPessoa === null || projeto.horasDaEquipe === null ? (
                    '—'
                  ) : (
                    <>
                      {formatarHoras(projeto.horasPorPessoa)}
                      <span>{formatarHoras(projeto.horasDaEquipe)} na equipe</span>
                      {projeto.comPoucoTempo > 0 && (
                        <span>
                          {projeto.comPoucoTempo} com menos de {HORAS_MINIMAS}
                        </span>
                      )}
                    </>
                  )}
                </td>
                <td>
                  <MelhorHorario projeto={projeto} />
                </td>
                <td>
                  {projeto.cronograma ? (
                    <>
                      <Selo tom={getStatusVariant(projeto.cronograma)}>
                        {projeto.cronograma === 'Concluido' ? 'Concluído' : projeto.cronograma}
                      </Selo>
                      <span>{projeto.conclusao} concluído</span>
                    </>
                  ) : (
                    <span>Sem resposta PAPE</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function MelhorHorario({ projeto }: { projeto: ProjetoDisponibilidade }) {
  const comAgenda = projeto.equipe - projeto.semAgenda.length;
  const [janela] = projeto.janelas;
  if (projeto.equipe < 2) return '—';
  if (comAgenda < 2) return <span>Precisa de duas agendas</span>;
  if (!janela) return <span>Nenhum em comum</span>;
  return (
    <>
      {formatarJanela(janela)}
      <span>
        {janela.ausentes.length === 0
          ? 'todos que informaram'
          : `${janela.livres} de ${comAgenda}, sem ${janela.ausentes.join(', ')}`}
      </span>
    </>
  );
}

const REGRAS: Record<SinalProjeto, string> = {
  critico:
    'o cronograma está atrasado ou com risco de atraso, e a equipe está sobrecarregada, com pouco tempo ou sem horário comum.',
  'sem-equipe': 'projeto ativo sem ninguém vinculado.',
  sobrecarga: `mais da metade da equipe está em ${PROJETOS_IDEAIS + 1} projetos ativos ou mais.`,
  'pouco-tempo': `em média, sobram menos de ${HORAS_MINIMAS} por semana de cada pessoa para este projeto, ou mais da metade de quem publicou tem menos que isso.`,
  'sem-horario': `não há ${REUNIAO} seguida em que todos os que publicaram a agenda estejam livres.`,
  'a-finalizar':
    'a última resposta PAPE diz que o projeto foi concluído, mas ele segue ativo no cadastro e pesa na carga da equipe.',
  'faltam-agendas': 'menos da metade da equipe publicou a agenda, então não dá para julgar o tempo.',
  'com-tempo': 'nada disso acontece.',
};

function ComoCalculamos() {
  return (
    <details className="disp-regras">
      <summary>Como cada sinal é calculado</summary>
      <p>Cada projeto recebe um sinal só, o mais grave. A exceção é o que já foi concluído: só falta finalizar.</p>
      <ol>
        {(Object.keys(SINAIS) as SinalProjeto[]).map((sinal) => (
          <li key={sinal}>
            <strong>{SINAIS[sinal].rotulo}:</strong> {REGRAS[sinal]}
          </li>
        ))}
      </ol>
      <p>O tempo livre é um teto: mostra quanto cabe na rotina, não quanto a pessoa de fato dedica ao projeto.</p>
      <p>Mudança na equipe pode demorar a aparecer aqui: até 1 minuto para quem entra e até o dia seguinte para quem sai.</p>
    </details>
  );
}

/** "Érica" e "erica" se encontram. */
const simplificar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function PessoasTable({ pessoas }: { pessoas: PessoaDisponibilidade[] }) {
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busca, setBusca] = useState('');

  const visiveis = useMemo(() => {
    const termo = simplificar(busca.trim());
    const lista = pessoas.filter(
      (p) =>
        passaNoFiltro(p, filtro) &&
        simplificar([p.nome, ...p.cargos, ...p.coordenacoes, ...p.projetos.map((x) => x.nome)].join(' ')).includes(
          termo,
        ),
    );
    // Procurando quem pode entrar num projeto, interessa primeiro quem tem mais tempo.
    return filtro === 'com-espaco'
      ? lista.sort((a, b) => (b.agenda?.horasLivres ?? 0) - (a.agenda?.horasLivres ?? 0))
      : lista;
  }, [pessoas, filtro, busca]);

  if (!pessoas.length) {
    return <EmptyChart message="Nenhum consultor ou equipe de projeto no cadastro do Meta-App." />;
  }

  return (
    <>
      <div className="disp-controles">
        <label className="disp-busca">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pessoa, coordenação ou projeto"
            aria-label="Buscar pessoa, coordenação ou projeto"
          />
        </label>
        <div className="disp-filtros" role="group" aria-label="Filtrar por situação">
          {FILTROS.map((id) => (
            <button
              key={id}
              type="button"
              className="disp-pill"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
            >
              {id === 'todas' ? 'Todas' : SITUACOES[id].rotulo} {pessoas.filter((p) => passaNoFiltro(p, id)).length}
            </button>
          ))}
        </div>
      </div>

      {visiveis.length === 0 ? (
        <EmptyChart message="Ninguém com esse filtro." />
      ) : (
        <div className="dashboard-table-wrap disp-rolagem">
          <table className="dashboard-table disp-tabela-pessoas">
            <thead>
              <tr>
                <th>Pessoa</th>
                <th>Situação</th>
                <th>Projetos ativos</th>
                <th>Livre na semana</th>
                <th>Para cada projeto</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.nome}</strong>
                    <span>{[...p.cargos, ...p.coordenacoes].join(' · ') || 'Sem cargo no cadastro'}</span>
                  </td>
                  <td>
                    <Selo tom={SITUACOES[p.situacao].tom}>{SITUACOES[p.situacao].rotulo}</Selo>
                  </td>
                  <td>
                    {p.projetos.length}
                    <span>{p.projetos.map((x) => x.nome).join(', ')}</span>
                  </td>
                  <td>
                    {p.agenda ? formatarHoras(p.agenda.horasLivres) : '—'}
                    {p.agenda && p.agenda.diasSemMudar > DIAS_ROTINA_ANTIGA && (
                      <span>sem mudar há {plural(p.agenda.diasSemMudar, 'dia', 'dias')}</span>
                    )}
                  </td>
                  <td>{p.agenda ? formatarHoras(p.agenda.horasPorProjeto) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const INDISPONIVEL = {
  'nao-configurada': {
    titulo: 'A Agenda do Meta-App ainda não está ligada ao PAPE.',
    texto: 'Esta aba cruza a disponibilidade que cada pessoa publica lá com os projetos daqui.',
    acao: 'Para ligar, a TI define METAAPP_API_URL e a credencial no ambiente do PAPE. O passo a passo está em docs/disponibilidade-semanal.md.',
  },
  acesso: {
    titulo: 'O Meta-App recusou o acesso do PAPE.',
    texto: 'A credencial configurada está errada, venceu ou não tem permissão para ler a agenda.',
    acao: 'Peça para a TI conferir as variáveis METAAPP_* do PAPE.',
  },
  falha: {
    titulo: 'O Meta-App não respondeu.',
    texto: 'As outras abas do dashboard continuam funcionando.',
    acao: 'Atualize a página em alguns minutos. Se continuar, avise a TI.',
  },
};

export function AvailabilityUnavailable({ motivo }: { motivo: keyof typeof INDISPONIVEL }) {
  const { titulo, texto, acao } = INDISPONIVEL[motivo];
  return (
    <section className="dashboard-card" aria-label="Disponibilidade indisponível">
      <SectionHeader icon={Unplug} eyebrow="Disponibilidade" title={titulo} description={texto} />
      <div className="dashboard-empty">
        <Unplug size={24} aria-hidden="true" />
        <span style={{ maxWidth: 560, padding: '0 16px' }}>{acao}</span>
      </div>
    </section>
  );
}
