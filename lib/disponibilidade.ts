/**
 * Cruza a disponibilidade semanal (Agenda do Meta-App) com os projetos do PAPE.
 *
 * Só funções puras e nenhum import: o servidor monta os dados, o navegador reusa
 * os rótulos e `npm test` roda tudo sem subir nada. Quem busca os dados é
 * lib/disponibilidade-dados.ts. Regras explicadas em docs/disponibilidade-semanal.md.
 *
 * Na Agenda cada pessoa marca quando costuma estar OCUPADA, de segunda a
 * domingo, sem datas. Daí a regra que vale no arquivo inteiro: quem nunca
 * publicou "não informou", e isso nunca conta como livre.
 */

/* ── Réguas ──────────────────────────────────────────────────────────────────
   As duas primeiras são suposições do PAPE, a validar com a Diretoria de
   Projetos. Mudou aqui, muda em todas as telas e nos textos que as explicam. */

/** Menos que isto por pessoa, em cada projeto, por semana é pouco tempo. */
export const HORAS_MINIMAS_POR_PROJETO = 4;
/** Menor encontro que serve para reunir a equipe. */
export const DURACAO_REUNIAO_MIN = 60;
/** Até aqui a carga é a ideal; de 3 projetos em diante é sobrecarga. Mesma régua
 *  da tela Pessoas e Capacidade do Meta-App. */
export const PROJETOS_IDEAIS = 2;
/** Rotina parada há mais dias que isto pode estar velha (prazo do Meta-App). */
export const DIAS_ROTINA_ANTIGA = 120;

/** Cargos "Consultor de Projetos" no banco (services/projetos.py do Meta-App). */
const CARGOS_CONSULTOR = [10, 11];
/** Status do PAPE que, somados a uma equipe apertada, viram prioridade. */
const CRONOGRAMA_EM_ALERTA = ['Atrasado', 'Com risco de atraso'];
/** A equipe já terminou, mas o projeto segue ativo no cadastro e na carga dela. */
const CRONOGRAMA_CONCLUIDO = 'Concluido';
/** A busca de horário anda de meia em meia hora, como na Agenda. */
const SLOT_MIN = 30;

/* ── Faixa de horário considerada ────────────────────────────────────────── */

export type FaixaId = 'comercial' | 'estendida' | 'semana';

export interface Faixa {
  id: FaixaId;
  rotulo: string;
  descricao: string;
  /** 0 = segunda ... 6 = domingo */
  dias: readonly number[];
  inicioMin: number;
  fimMin: number;
}

/** Os limites são múltiplos de 30 min e cabem na grade da Agenda (07:00 às 22:00). */
export const FAIXAS: Record<FaixaId, Faixa> = {
  comercial: {
    id: 'comercial',
    rotulo: '8h às 18h',
    descricao: 'de segunda a sexta, das 8h às 18h',
    dias: [0, 1, 2, 3, 4],
    inicioMin: 8 * 60,
    fimMin: 18 * 60,
  },
  estendida: {
    id: 'estendida',
    rotulo: '8h às 22h',
    descricao: 'de segunda a sexta, das 8h às 22h',
    dias: [0, 1, 2, 3, 4],
    inicioMin: 8 * 60,
    fimMin: 22 * 60,
  },
  semana: {
    id: 'semana',
    rotulo: 'Semana toda',
    descricao: 'de segunda a domingo, das 7h às 22h',
    dias: [0, 1, 2, 3, 4, 5, 6],
    inicioMin: 7 * 60,
    fimMin: 22 * 60,
  },
};

export const FAIXA_PADRAO: FaixaId = 'comercial';

/** Lê `?faixa=` da URL. Valor ausente ou inventado cai na faixa padrão. */
export function interpretarFaixa(valor: string | string[] | undefined): Faixa {
  return typeof valor === 'string' && Object.hasOwn(FAIXAS, valor)
    ? FAIXAS[valor as FaixaId]
    : FAIXAS[FAIXA_PADRAO];
}

/* ── Entrada: o que os dois sistemas entregam ────────────────────────────── */

/** [dia, inicio_min, fim_min], em minutos desde a meia-noite. */
export type IntervaloOcupado = [number, number, number];

/** GET /agenda/pessoas e GET /agenda/ocupacao do Meta-App. */
export interface AgendaEmpresa {
  /** Só pessoas ativas. */
  pessoas: { membro_id: number; nome: string }[];
  /** tipo: coordenacao, celula, cargo ou projeto (este, só os ativos). */
  grupos: { tipo: string; id: number; nome: string; membro_ids: number[] }[];
  /** Só quem publicou a agenda. */
  ocupacao: { membro_id: number; atualizada_em: string; ocupado: IntervaloOcupado[] }[];
}

/** GET /projetos/all do Backend. O mesmo id se repete se houver dois gerentes. */
export interface ProjetoPape {
  id: number;
  nome: string;
  gerente: string | null;
  status: string;
}

/** Última resposta PAPE do projeto (`detalhe.projetos` de /dashboard/pape). */
export interface RespostaPape {
  projeto_id?: number | null;
  projeto: string;
  status_cronograma: string;
  pct_conclusao: string;
}

/* ── Saída: o que vai para a tela ────────────────────────────────────────────
   Só totais. Os horários de cada um e os e-mails não saem do servidor. */

export type Tom = 'danger' | 'warning' | 'success' | 'neutral';

export type SituacaoPessoa =
  | 'sobrecarga'
  | 'pouco-tempo'
  | 'com-espaco'
  | 'equilibrado'
  | 'sem-agenda';

export const SITUACOES: Record<SituacaoPessoa, { rotulo: string; tom: Tom }> = {
  sobrecarga: { rotulo: 'Sobrecarga', tom: 'danger' },
  'pouco-tempo': { rotulo: 'Pouco tempo', tom: 'warning' },
  'com-espaco': { rotulo: 'Com espaço', tom: 'success' },
  equilibrado: { rotulo: 'Equilibrado', tom: 'neutral' },
  'sem-agenda': { rotulo: 'Não informou', tom: 'neutral' },
};

export type SinalProjeto =
  | 'critico'
  | 'sem-equipe'
  | 'sobrecarga'
  | 'pouco-tempo'
  | 'sem-horario'
  | 'a-finalizar'
  | 'faltam-agendas'
  | 'com-tempo';

/** Na ordem de prioridade: é assim que a lista de projetos aparece. */
export const SINAIS: Record<SinalProjeto, { rotulo: string; tom: Tom; alerta: boolean }> = {
  critico: { rotulo: 'Prazo e equipe em risco', tom: 'danger', alerta: true },
  'sem-equipe': { rotulo: 'Sem equipe', tom: 'warning', alerta: true },
  sobrecarga: { rotulo: 'Equipe sobrecarregada', tom: 'warning', alerta: true },
  'pouco-tempo': { rotulo: 'Pouco tempo', tom: 'warning', alerta: true },
  'sem-horario': { rotulo: 'Sem horário comum', tom: 'warning', alerta: true },
  'a-finalizar': { rotulo: 'Falta finalizar', tom: 'neutral', alerta: false },
  'faltam-agendas': { rotulo: 'Faltam agendas', tom: 'neutral', alerta: false },
  'com-tempo': { rotulo: 'Com tempo', tom: 'success', alerta: false },
};

const ORDEM_SINAIS = Object.keys(SINAIS);

export interface PessoaDisponibilidade {
  id: number;
  nome: string;
  cargos: string[];
  coordenacoes: string[];
  projetos: { id: number; nome: string }[];
  /** null = não informou. */
  agenda: { horasLivres: number; horasPorProjeto: number; diasSemMudar: number } | null;
  situacao: SituacaoPessoa;
}

export interface JanelaDaEquipe {
  dia: number;
  inicioMin: number;
  fimMin: number;
  livres: number;
  /** Quem publicou a agenda e está ocupado em algum pedaço da janela. */
  ausentes: string[];
}

export interface AnaliseEquipe {
  equipe: number;
  semAgenda: string[];
  /** Quantos estão em 3 projetos ou mais. */
  sobrecarregados: number;
  /** Quantos publicaram a agenda e têm menos que o mínimo para cada projeto. */
  comPoucoTempo: number;
  /** Média de quem publicou: horas livres divididas pelos projetos da pessoa. */
  horasPorPessoa: number | null;
  /** Soma da mesma conta: teto de horas que a equipe teria para o projeto. */
  horasDaEquipe: number | null;
  /** Melhores horários em comum, do maior para o menor grupo. */
  janelas: JanelaDaEquipe[];
  sinal: SinalProjeto;
}

export interface ProjetoDisponibilidade extends AnaliseEquipe {
  id: number;
  nome: string;
  gerente: string | null;
  cronograma: string | null;
  conclusao: string | null;
}

export interface Carteira {
  projetos: ProjetoDisponibilidade[];
  pessoas: PessoaDisponibilidade[];
}

export interface EquipeDoProjeto extends AnaliseEquipe {
  pessoas: (PessoaDisponibilidade & { papel: string })[];
  /** Vinculados ao projeto que o RH já desativou: fora da conta. */
  foraDoCadastro: string[];
  /** mapa[i][slot] = quantos estão livres, com i seguindo `faixa.dias`.
   *  Vazio com menos de duas agendas: seria a rotina de uma pessoa só. */
  mapa: number[][];
}

/** O que o seletor de consultores mostra ao lado de cada nome. */
export interface DicaConsultor {
  id: number;
  projetos: number;
  horasLivres: number | null;
  situacao: SituacaoPessoa;
}

/* ── Tempo livre e horários em comum ─────────────────────────────────────── */

/** Uma casa decimal. As réguas comparam este mesmo número, para a tela nunca
 *  mostrar "4h" ao lado de um aviso de "menos de 4h". */
const arredondar = (horas: number) => Math.round(horas * 10) / 10;

/** Minutos livres por semana dentro da faixa. Aguenta blocos sobrepostos. */
export function minutosLivres(ocupado: IntervaloOcupado[], faixa: Faixa): number {
  let livres = 0;
  for (const dia of faixa.dias) {
    const blocos = ocupado.filter(([d]) => d === dia).sort((a, b) => a[1] - b[1]);
    let cursor = faixa.inicioMin;
    for (const [, inicio, fim] of blocos) {
      if (cursor >= faixa.fimMin) break;
      if (inicio > cursor) livres += Math.min(inicio, faixa.fimMin) - cursor;
      cursor = Math.max(cursor, fim);
    }
    livres += Math.max(0, faixa.fimMin - cursor);
  }
  return livres;
}

type Ocupacao = Pick<AgendaEmpresa['ocupacao'][number], 'membro_id' | 'ocupado'>;

/** grade[i][slot] = ids livres naquela meia hora, com i seguindo `faixa.dias`.
 *  Qualquer pedaço ocupado toma a meia hora inteira. */
export function livresPorSlot(pessoas: Ocupacao[], faixa: Faixa): Set<number>[][] {
  const slots = (faixa.fimMin - faixa.inicioMin) / SLOT_MIN;
  return faixa.dias.map((dia) =>
    Array.from({ length: slots }, (_, s) => {
      const de = faixa.inicioMin + s * SLOT_MIN;
      const ate = de + SLOT_MIN;
      return new Set(
        pessoas
          .filter((p) => !p.ocupado.some(([d, inicio, fim]) => d === dia && inicio < ate && fim > de))
          .map((p) => p.membro_id),
      );
    }),
  );
}

export interface JanelaLivre {
  dia: number;
  inicioMin: number;
  fimMin: number;
  /** ids livres na janela inteira, em ordem */
  livres: number[];
}

const contem = (maior: Set<number>, menor: Set<number>) => [...menor].every((id) => maior.has(id));

/**
 * Melhores horários para reunir o grupo: primeiro os que juntam mais gente,
 * depois os mais longos, depois os mais cedo na semana. Portado de
 * frontend/meta-app/src/lib/agenda/janelas.ts, para o PAPE e o Meta-App
 * apontarem os mesmos horários; mudou lá, mude aqui.
 */
export function melhoresJanelas(
  grade: Set<number>[][],
  faixa: Faixa,
  { duracaoMin = DURACAO_REUNIAO_MIN, minimoPessoas = 1, limite = 8 } = {},
): JanelaLivre[] {
  const tamanho = Math.max(1, Math.ceil(duracaoMin / SLOT_MIN));
  const resultado: JanelaLivre[] = [];

  grade.forEach((slots, i) => {
    for (let s = 0; s + tamanho <= slots.length; s++) {
      const livres = new Set(slots[s]);
      for (let k = 1; k < tamanho; k++) {
        for (const id of livres) if (!slots[s + k].has(id)) livres.delete(id);
      }
      if (livres.size === 0 || livres.size < minimoPessoas) continue;
      // Se o slot anterior já tinha esse grupo inteiro livre, esta janela é só
      // um pedaço de outra que começa antes.
      if (s > 0 && contem(slots[s - 1], livres)) continue;
      let fim = s + tamanho;
      while (fim < slots.length && contem(slots[fim], livres)) fim++;
      resultado.push({
        dia: faixa.dias[i],
        inicioMin: faixa.inicioMin + s * SLOT_MIN,
        fimMin: faixa.inicioMin + fim * SLOT_MIN,
        livres: [...livres].sort((a, b) => a - b),
      });
    }
  });

  return resultado
    .sort(
      (a, b) =>
        b.livres.length - a.livres.length ||
        b.fimMin - b.inicioMin - (a.fimMin - a.inicioMin) ||
        a.dia - b.dia ||
        a.inicioMin - b.inicioMin,
    )
    .slice(0, limite);
}

/* ── Julgamento ──────────────────────────────────────────────────────────── */

/** `horasLivres` null = não publicou a agenda. */
export function avaliarPessoa(projetos: number, horasLivres: number | null): SituacaoPessoa {
  if (projetos > PROJETOS_IDEAIS) return 'sobrecarga';
  if (horasLivres === null) return 'sem-agenda';
  if (arredondar(horasLivres / Math.max(projetos, 1)) < HORAS_MINIMAS_POR_PROJETO) return 'pouco-tempo';
  const cabeMaisUm =
    projetos < PROJETOS_IDEAIS && arredondar(horasLivres / (projetos + 1)) >= HORAS_MINIMAS_POR_PROJETO;
  return cabeMaisUm ? 'com-espaco' : 'equilibrado';
}

export function avaliarProjeto({
  equipe,
  comAgenda,
  sobrecarregados,
  comPoucoTempo,
  horasPorPessoa,
  temHorarioComum,
  cronograma,
}: {
  equipe: number;
  comAgenda: number;
  sobrecarregados: number;
  comPoucoTempo: number;
  horasPorPessoa: number | null;
  temHorarioComum: boolean;
  cronograma: string | null;
}): SinalProjeto {
  if (cronograma === CRONOGRAMA_CONCLUIDO) return 'a-finalizar';
  if (equipe === 0) return 'sem-equipe';

  // Com menos da metade da equipe publicada, tempo e horário comum não dizem
  // nada sobre o grupo. O número de projetos de cada um é sempre conhecido.
  const daParaAvaliar = comAgenda * 2 >= equipe && horasPorPessoa !== null;
  const sobrecarga = sobrecarregados * 2 > equipe;
  // A média sozinha engana: uma pessoa com a semana livre esconderia o aperto das outras.
  const poucoTempo =
    daParaAvaliar && (horasPorPessoa < HORAS_MINIMAS_POR_PROJETO || comPoucoTempo * 2 > comAgenda);
  const semHorario = daParaAvaliar && comAgenda >= 2 && !temHorarioComum;

  if ((sobrecarga || poucoTempo || semHorario) && CRONOGRAMA_EM_ALERTA.includes(cronograma ?? '')) {
    return 'critico';
  }
  if (sobrecarga) return 'sobrecarga';
  if (poucoTempo) return 'pouco-tempo';
  if (semHorario) return 'sem-horario';
  return daParaAvaliar ? 'com-tempo' : 'faltam-agendas';
}

/* ── Montagem ────────────────────────────────────────────────────────────── */

interface Indice {
  pessoas: Map<number, PessoaDisponibilidade>;
  ocupado: Map<number, IntervaloOcupado[]>;
}

const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

function indexar(agenda: AgendaEmpresa, faixa: Faixa, agora: Date): Indice {
  const publicadas = new Map(agenda.ocupacao.map((linha) => [linha.membro_id, linha]));
  const gruposDe = new Map<number, AgendaEmpresa['grupos']>();
  for (const grupo of agenda.grupos) {
    for (const id of grupo.membro_ids) gruposDe.set(id, [...(gruposDe.get(id) ?? []), grupo]);
  }

  const pessoas = agenda.pessoas.map(({ membro_id, nome }): [number, PessoaDisponibilidade] => {
    const grupos = gruposDe.get(membro_id) ?? [];
    const nomes = (tipo: string) => grupos.filter((g) => g.tipo === tipo).map((g) => g.nome);
    const projetos = grupos
      .filter((g) => g.tipo === 'projeto')
      .map((g) => ({ id: g.id, nome: g.nome }))
      .sort(porNome);
    const publicada = publicadas.get(membro_id);
    const horasLivres = publicada ? arredondar(minutosLivres(publicada.ocupado, faixa) / 60) : null;
    return [
      membro_id,
      {
        id: membro_id,
        nome,
        cargos: nomes('cargo'),
        coordenacoes: nomes('coordenacao'),
        projetos,
        agenda:
          publicada && horasLivres !== null
            ? {
                horasLivres,
                horasPorProjeto: arredondar(horasLivres / Math.max(projetos.length, 1)),
                diasSemMudar: Math.max(
                  0,
                  Math.floor((agora.getTime() - new Date(publicada.atualizada_em).getTime()) / 86_400_000),
                ),
              }
            : null,
        situacao: avaliarPessoa(projetos.length, horasLivres),
      },
    ];
  });

  return {
    pessoas: new Map(pessoas),
    ocupado: new Map(agenda.ocupacao.map((linha) => [linha.membro_id, linha.ocupado])),
  };
}

function analisarEquipe(
  equipe: PessoaDisponibilidade[],
  ocupado: Indice['ocupado'],
  cronograma: string | null,
  faixa: Faixa,
): AnaliseEquipe & { mapa: number[][] } {
  const comAgenda = equipe.filter((p) => p.agenda !== null);
  const grade = livresPorSlot(
    comAgenda.map((p) => ({ membro_id: p.id, ocupado: ocupado.get(p.id) ?? [] })),
    faixa,
  );
  // Reunião pede pelo menos duas pessoas e metade de quem publicou.
  const janelas = melhoresJanelas(grade, faixa, {
    minimoPessoas: Math.max(2, Math.ceil(comAgenda.length / 2)),
    limite: 5,
  }).map(({ livres, ...janela }) => ({
    ...janela,
    livres: livres.length,
    ausentes: comAgenda.filter((p) => !livres.includes(p.id)).map((p) => p.nome),
  }));

  const soma = comAgenda.reduce((total, p) => total + (p.agenda?.horasPorProjeto ?? 0), 0);
  const horasPorPessoa = comAgenda.length ? arredondar(soma / comAgenda.length) : null;
  const sobrecarregados = equipe.filter((p) => p.projetos.length > PROJETOS_IDEAIS).length;
  const comPoucoTempo = equipe.filter(
    (p) => p.agenda !== null && p.agenda.horasPorProjeto < HORAS_MINIMAS_POR_PROJETO,
  ).length;

  return {
    equipe: equipe.length,
    semAgenda: equipe.filter((p) => p.agenda === null).map((p) => p.nome),
    sobrecarregados,
    comPoucoTempo,
    horasPorPessoa,
    horasDaEquipe: comAgenda.length ? arredondar(soma) : null,
    janelas,
    sinal: avaliarProjeto({
      equipe: equipe.length,
      comAgenda: comAgenda.length,
      sobrecarregados,
      comPoucoTempo,
      horasPorPessoa,
      temHorarioComum: janelas[0]?.ausentes.length === 0,
      cronograma,
    }),
    mapa: comAgenda.length < 2 ? [] : grade.map((slots) => slots.map((livres) => livres.size)),
  };
}

/** Todos os projetos ativos e todo mundo que é consultor ou está em algum deles. */
export function montarCarteira(
  fontes: { agenda: AgendaEmpresa; projetos: ProjetoPape[]; respostas: RespostaPape[] },
  faixa: Faixa,
  agora: Date,
): Carteira {
  // O Meta-App guarda as equipes por até 1 minuto; o status do PAPE é o de agora.
  // Projeto recém-finalizado já sai da lista e da carga das pessoas.
  const parados = new Set(fontes.projetos.filter((p) => p.status !== 'ativo').map((p) => p.id));
  const agenda = {
    ...fontes.agenda,
    grupos: fontes.agenda.grupos.filter((g) => g.tipo !== 'projeto' || !parados.has(g.id)),
  };
  const indice = indexar(agenda, faixa, agora);
  const grupos = agenda.grupos.filter((g) => g.tipo === 'projeto');

  // O PAPE conhece os projetos que ainda não têm ninguém; o Meta-App, a equipe.
  const nomes = new Map(grupos.map((g) => [g.id, g.nome]));
  const gerentes = new Map<number, string[]>();
  for (const projeto of fontes.projetos) {
    if (projeto.status !== 'ativo') continue;
    nomes.set(projeto.id, projeto.nome);
    const atuais = gerentes.get(projeto.id) ?? [];
    if (projeto.gerente && !atuais.includes(projeto.gerente)) {
      gerentes.set(projeto.id, [...atuais, projeto.gerente]);
    }
  }

  const projetos = [...nomes].map(([id, nome]): ProjetoDisponibilidade => {
    const equipe = (grupos.find((g) => g.id === id)?.membro_ids ?? [])
      .map((membroId) => indice.pessoas.get(membroId))
      .filter((p) => p !== undefined);
    // Resposta antiga pode vir sem o id do projeto; só aí vale o nome.
    const resposta =
      fontes.respostas.find((r) => r.projeto_id === id) ??
      fontes.respostas.find((r) => r.projeto_id == null && r.projeto === nome);
    const cronograma = resposta?.status_cronograma ?? null;
    const { mapa: _mapa, ...analise } = analisarEquipe(equipe, indice.ocupado, cronograma, faixa);
    return {
      id,
      nome,
      gerente: gerentes.get(id)?.join(' e ') ?? null,
      cronograma,
      conclusao: resposta?.pct_conclusao ?? null,
      ...analise,
    };
  });
  projetos.sort(
    (a, b) => ORDEM_SINAIS.indexOf(a.sinal) - ORDEM_SINAIS.indexOf(b.sinal) || porNome(a, b),
  );

  const consultores = new Set(
    agenda.grupos
      .filter((g) => g.tipo === 'cargo' && CARGOS_CONSULTOR.includes(g.id))
      .flatMap((g) => g.membro_ids),
  );
  const pessoas = [...indice.pessoas.values()]
    .filter((p) => p.projetos.length > 0 || consultores.has(p.id))
    .sort((a, b) => b.projetos.length - a.projetos.length || porNome(a, b));

  return { projetos, pessoas };
}

/** A equipe de um projeto só, com o mapa da semana. */
export function montarEquipe(
  agenda: AgendaEmpresa,
  membros: { id: number; nome: string; cargo: string }[],
  cronograma: string | null,
  faixa: Faixa,
  agora: Date,
): EquipeDoProjeto {
  const indice = indexar(agenda, faixa, agora);
  // A mesma pessoa pode vir duas vezes, como gerente e como consultora.
  const papeis = new Map<number, string[]>();
  for (const m of membros) papeis.set(m.id, [...(papeis.get(m.id) ?? []), m.cargo]);

  const pessoas = [...papeis].flatMap(([id, cargos]) => {
    const pessoa = indice.pessoas.get(id);
    return pessoa ? [{ ...pessoa, papel: [...new Set(cargos)].join(' e ') }] : [];
  });
  const foraDoCadastro = [...papeis.keys()]
    .filter((id) => !indice.pessoas.has(id))
    .map((id) => membros.find((m) => m.id === id)?.nome ?? '');

  return { ...analisarEquipe(pessoas, indice.ocupado, cronograma, faixa), pessoas, foraDoCadastro };
}

/** Uma linha por pessoa ativa, para quem está montando a equipe de um projeto. */
export function montarDicas(agenda: AgendaEmpresa, faixa: Faixa, agora: Date): DicaConsultor[] {
  return [...indexar(agenda, faixa, agora).pessoas.values()].map((p) => ({
    id: p.id,
    projetos: p.projetos.length,
    horasLivres: p.agenda?.horasLivres ?? null,
    situacao: p.situacao,
  }));
}

/* ── Texto ───────────────────────────────────────────────────────────────── */

export const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** 510 vira "08:30". */
export function paraHHMM(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** 18.5 vira "18,5h". */
export function formatarHoras(horas: number): string {
  return `${horas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}h`;
}

export function formatarJanela({ dia, inicioMin, fimMin }: Pick<JanelaDaEquipe, 'dia' | 'inicioMin' | 'fimMin'>) {
  return `${DIAS_CURTOS[dia]}, ${paraHHMM(inicioMin)} às ${paraHHMM(fimMin)}`;
}

/** "1 projeto", "3 projetos". */
export function plural(quantidade: number, um: string, varios: string): string {
  return `${quantidade} ${quantidade === 1 ? um : varios}`;
}
