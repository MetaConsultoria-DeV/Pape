import type { ReactNode } from 'react';
import { CalendarClock } from 'lucide-react';
import FaixaPills from '@/components/FaixaPills';
import MapaDisponibilidade from '@/components/MapaDisponibilidade';
import Selo from '@/components/Selo';
import { carregarEquipe } from '@/lib/disponibilidade-dados';
import {
  DIAS_ROTINA_ANTIGA,
  DURACAO_REUNIAO_MIN,
  SINAIS,
  SITUACOES,
  formatarHoras,
  formatarJanela,
  plural,
  type EquipeDoProjeto,
  type Faixa,
} from '@/lib/disponibilidade';
import { metaAppConfigurado } from '@/lib/metaapp';

type Props = {
  membros: { id: number; nome: string; cargo: string }[];
  /** Status do cronograma na última resposta PAPE. */
  cronograma: string | null;
  faixa: Faixa;
};

function Cartao({ faixa, selo, children }: { faixa?: Faixa; selo?: ReactNode; children: ReactNode }) {
  return (
    <section className="meta-card" style={{ padding: '28px', marginBottom: '32px' }} aria-label="Disponibilidade da equipe">
      <div className="disp-topo">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <CalendarClock size={24} strokeWidth={2.5} color="var(--meta-blue)" aria-hidden="true" />
          <h3 className="h4" style={{ margin: 0, fontWeight: '700', color: 'var(--meta-navy)' }}>
            Disponibilidade da Equipe
          </h3>
          {selo}
        </div>
        {faixa && <FaixaPills ativa={faixa.id} />}
      </div>
      {children}
    </section>
  );
}

export function DisponibilidadeCarregando({ faixa }: { faixa: Faixa }) {
  if (!metaAppConfigurado()) return null;
  return (
    <Cartao faixa={faixa}>
      <p className="disp-aviso">Consultando as agendas no Meta-App…</p>
    </Cartao>
  );
}

/**
 * Agenda da equipe de um projeto: horários em comum e quanto tempo cada pessoa
 * tem. Vem depois da página (Suspense), então um Meta-App lento não segura o
 * resto. Sem a integração configurada, o cartão simplesmente não existe.
 */
export default async function DisponibilidadeEquipe({ membros, cronograma, faixa }: Props) {
  const resposta = await carregarEquipe(membros, cronograma, faixa);
  if (resposta.estado === 'nao-configurada') return null;
  if (resposta.estado === 'indisponivel') {
    return (
      <Cartao>
        <p className="disp-aviso">
          {resposta.motivo === 'acesso'
            ? 'O Meta-App recusou o acesso do PAPE. A TI precisa conferir a credencial configurada.'
            : 'O Meta-App não respondeu agora. Atualize a página em alguns minutos.'}
        </p>
      </Cartao>
    );
  }

  const { equipe } = resposta;
  const sinal = SINAIS[equipe.sinal];
  const comAgenda = equipe.equipe - equipe.semAgenda.length;

  return (
    <Cartao faixa={faixa} selo={<Selo tom={sinal.tom}>{sinal.rotulo}</Selo>}>
      {comAgenda > 0 && equipe.semAgenda.length > 0 && (
        <p className="disp-nota" style={{ margin: '0 0 20px' }}>
          Os horários contam só quem publicou a agenda: {comAgenda} de {equipe.equipe}. Falta publicar:{' '}
          {equipe.semAgenda.join(', ')}.
        </p>
      )}

      {comAgenda >= 2 ? (
        <div className="disp-colunas">
          <div>
            <h4 className="disp-subtitulo">Quando a equipe está livre</h4>
            {/* A chave zera a célula escolhida, que pode não existir na faixa nova. */}
            <MapaDisponibilidade key={faixa.id} faixaId={faixa.id} mapa={equipe.mapa} total={comAgenda} />
          </div>
          <div>
            <h4 className="disp-subtitulo">Melhores horários para reunir</h4>
            <Janelas equipe={equipe} comAgenda={comAgenda} faixa={faixa} />
          </div>
        </div>
      ) : (
        equipe.equipe > 0 && <p className="disp-aviso">{avisoSemMapa(equipe.equipe, comAgenda)}</p>
      )}

      {equipe.pessoas.length > 0 && <Pessoas equipe={equipe} />}

      {equipe.foraDoCadastro.length > 0 && (
        <p className="disp-nota">
          Fora da conta, por desativação no Meta-App: {equipe.foraDoCadastro.join(', ')}. Vale atualizar a equipe do
          projeto.
        </p>
      )}
    </Cartao>
  );
}

/** Horário em comum pede duas agendas; com uma só, o mapa seria a rotina daquela pessoa. */
function avisoSemMapa(equipe: number, comAgenda: number): string {
  if (comAgenda === 0) {
    return 'Ninguém da equipe publicou a agenda no Meta-App. Cada pessoa publica a sua no próprio perfil de lá, e o tempo livre aparece aqui.';
  }
  return equipe === 1
    ? 'A equipe tem uma pessoa só: não há horário em comum a procurar.'
    : 'Só uma pessoa publicou a agenda. Com duas já dá para procurar horário em comum.';
}

function Janelas({ equipe, comAgenda, faixa }: { equipe: EquipeDoProjeto; comAgenda: number; faixa: Faixa }) {
  if (equipe.janelas.length === 0) {
    return (
      <p className="disp-aviso">
        Nenhum horário de {formatarHoras(DURACAO_REUNIAO_MIN / 60)} junta{' '}
        {comAgenda === 2 ? 'as duas pessoas que publicaram' : 'metade de quem publicou'} a agenda.
        {faixa.id !== 'semana' && ' Tente uma faixa de horário maior.'}
      </p>
    );
  }
  return (
    <ol className="disp-janelas">
      {equipe.janelas.map((janela) => (
        <li key={`${janela.dia}-${janela.inicioMin}-${janela.fimMin}`}>
          <div>
            <strong>{formatarJanela(janela)}</strong>
            <span>{janela.ausentes.length ? `Sem ${janela.ausentes.join(', ')}` : 'Todos que publicaram a agenda'}</span>
          </div>
          <Selo tom={janela.ausentes.length ? 'neutral' : 'success'}>
            {janela.livres} de {comAgenda}
          </Selo>
        </li>
      ))}
    </ol>
  );
}

function Pessoas({ equipe }: { equipe: EquipeDoProjeto }) {
  return (
    <div className="dashboard-table-wrap" style={{ marginTop: '24px' }}>
      <table className="dashboard-table disp-tabela-equipe">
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
          {equipe.pessoas.map((p) => (
            <tr key={p.id}>
              <td>
                <strong>{p.nome}</strong>
                <span>{p.papel}</span>
              </td>
              <td>
                <Selo tom={SITUACOES[p.situacao].tom}>{SITUACOES[p.situacao].rotulo}</Selo>
              </td>
              <td>{p.projetos.length}</td>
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
  );
}
