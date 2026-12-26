/**
 * Regras do cruzamento agenda × projetos. Roda com `npm test` (Node 22.18 ou
 * mais novo, que lê TypeScript direto; não precisa instalar nada).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FAIXAS,
  SINAIS,
  avaliarPessoa,
  avaliarProjeto,
  formatarHoras,
  formatarJanela,
  interpretarFaixa,
  livresPorSlot,
  melhoresJanelas,
  minutosLivres,
  montarCarteira,
  montarDicas,
  montarEquipe,
} from './disponibilidade.ts';

const { comercial, estendida, semana } = FAIXAS;
const AGORA = new Date('2026-12-23T12:00:00Z');
const hm = (texto) => Number(texto.slice(0, 2)) * 60 + Number(texto.slice(3, 5));
const oc = (dia, de, ate) => [dia, hm(de), hm(ate)];
const pessoa = (membro_id, ocupado = []) => ({ membro_id, ocupado });
/** Ocupada de segunda a sexta, menos nos intervalos livres informados. */
const soLivreEm = (...livres) =>
  [0, 1, 2, 3, 4].flatMap((dia) => {
    const doDia = livres.filter(([d]) => d === dia).sort((a, b) => a[1] - b[1]);
    const blocos = [];
    let cursor = hm('07:00');
    for (const [, de, ate] of doDia) {
      if (de > cursor) blocos.push([dia, cursor, de]);
      cursor = ate;
    }
    if (cursor < hm('22:00')) blocos.push([dia, cursor, hm('22:00')]);
    return blocos;
  });

/* ── Faixa ── */

test('faixa: aceita só as conhecidas e cai na comercial', () => {
  assert.equal(interpretarFaixa('semana').id, 'semana');
  assert.equal(interpretarFaixa(undefined).id, 'comercial');
  assert.equal(interpretarFaixa('constructor').id, 'comercial');
  assert.equal(interpretarFaixa(['semana', 'estendida']).id, 'comercial');
});

/* ── Tempo livre ── */

test('minutos livres: agenda publicada e vazia é a faixa inteira', () => {
  assert.equal(minutosLivres([], comercial), 5 * 600);
  assert.equal(minutosLivres([], estendida), 5 * 840);
  assert.equal(minutosLivres([], semana), 7 * 900);
});

test('minutos livres: só desconta o que cai dentro da faixa', () => {
  const noite = oc(0, '18:00', '22:00');
  const sabado = oc(5, '07:00', '22:00');
  const cedo = oc(1, '07:00', '09:00');
  assert.equal(minutosLivres([noite, sabado, cedo], comercial), 3000 - 60);
  assert.equal(minutosLivres([oc(0, '17:00', '19:00')], comercial), 3000 - 60);
});

test('minutos livres: blocos sobrepostos ou fora de ordem não contam duas vezes', () => {
  const blocos = [oc(0, '10:00', '12:00'), oc(0, '09:00', '11:00'), oc(0, '09:30', '10:00')];
  assert.equal(minutosLivres(blocos, comercial), 3000 - 180);
});

test('minutos livres: bloco depois da faixa não conta, bloco dentro de outro não soma', () => {
  assert.equal(minutosLivres([oc(0, '19:00', '22:00')], comercial), 3000);
  assert.equal(minutosLivres([oc(0, '08:00', '12:00'), oc(0, '09:00', '10:00')], comercial), 3000 - 240);
});

test('minutos livres: semana toda ocupada é zero', () => {
  const cheia = [0, 1, 2, 3, 4, 5, 6].map((d) => oc(d, '07:00', '22:00'));
  assert.equal(minutosLivres(cheia, semana), 0);
  assert.equal(minutosLivres(cheia, comercial), 0);
});

/* ── Horários em comum: os mesmos casos de janelas.test.ts do Meta-App ── */

test('janelas: sem ninguém conhecido não há janela', () => {
  assert.deepEqual(melhoresJanelas(livresPorSlot([], semana), semana), []);
});

test('janelas: a melhor é a que junta mais gente', () => {
  const grade = livresPorSlot(
    [
      pessoa(1, [oc(0, '07:00', '14:00')]),
      pessoa(2, [oc(0, '07:00', '14:00')]),
      pessoa(3, [oc(0, '14:00', '22:00')]),
    ],
    semana,
  );
  assert.equal(melhoresJanelas(grade, semana)[0].livres.length, 3);
});

test('janelas: respeita a duração pedida', () => {
  const agenda = [
    oc(0, '07:00', '12:00'),
    oc(0, '13:00', '22:00'),
    ...[1, 2, 3, 4, 5, 6].map((d) => oc(d, '07:00', '22:00')),
  ];
  const grade = livresPorSlot([pessoa(1, agenda), pessoa(2, agenda)], semana);
  assert.deepEqual(melhoresJanelas(grade, semana, { duracaoMin: 60 }), [
    { dia: 0, inicioMin: hm('12:00'), fimMin: hm('13:00'), livres: [1, 2] },
  ]);
  assert.deepEqual(melhoresJanelas(grade, semana, { duracaoMin: 120 }), []);
});

test('janelas: estende ao máximo sem repetir pedaços da mesma janela', () => {
  const agenda = [oc(0, '07:00', '09:00'), oc(0, '12:00', '22:00')];
  const grade = livresPorSlot([pessoa(1, agenda), pessoa(2, agenda)], semana);
  const segunda = melhoresJanelas(grade, semana, { duracaoMin: 30, limite: 50 }).filter((j) => j.dia === 0);
  assert.deepEqual(segunda, [{ dia: 0, inicioMin: hm('09:00'), fimMin: hm('12:00'), livres: [1, 2] }]);
});

test('janelas: 15 minutos ocupados tomam a meia hora inteira', () => {
  const grade = livresPorSlot([pessoa(1, [oc(0, '08:00', '08:15')])], semana);
  assert.equal(grade[0][2].has(1), false); // 08:00-08:30
  assert.equal(grade[0][3].has(1), true); // 08:30-09:00
});

test('janelas: não saem da faixa escolhida', () => {
  const grade = livresPorSlot([pessoa(1), pessoa(2)], comercial);
  assert.equal(grade.length, 5);
  assert.equal(grade[0].length, 20);
  const janelas = melhoresJanelas(grade, comercial, { limite: 50 });
  assert.deepEqual(janelas.map((j) => j.dia), [0, 1, 2, 3, 4]);
  assert.ok(janelas.every((j) => j.inicioMin === hm('08:00') && j.fimMin === hm('18:00')));
});

test('janelas: descarta as que juntam gente de menos', () => {
  const grade = livresPorSlot(
    [pessoa(1, soLivreEm(oc(0, '08:00', '10:00'))), pessoa(2, soLivreEm(oc(1, '08:00', '10:00')))],
    comercial,
  );
  assert.equal(melhoresJanelas(grade, comercial).length, 2);
  assert.deepEqual(melhoresJanelas(grade, comercial, { minimoPessoas: 2 }), []);
});

test('janelas: mais gente vale mais que janela maior', () => {
  const grade = livresPorSlot(
    [
      pessoa(1, soLivreEm(oc(0, '08:00', '18:00'), oc(1, '08:00', '09:00'))),
      pessoa(2, soLivreEm(oc(1, '08:00', '09:00'))),
    ],
    comercial,
  );
  assert.deepEqual(
    melhoresJanelas(grade, comercial).map((j) => [j.dia, j.livres.length]),
    [[1, 2], [0, 1]],
  );
});

/* ── Julgamento da pessoa ── */

test('pessoa: carga por número de projetos vale mesmo sem agenda', () => {
  assert.equal(avaliarPessoa(4, null), 'sobrecarga');
  assert.equal(avaliarPessoa(3, 50), 'sobrecarga');
  assert.equal(avaliarPessoa(2, null), 'sem-agenda');
  assert.equal(avaliarPessoa(0, null), 'sem-agenda');
});

test('pessoa: tempo por projeto decide entre pouco, equilibrado e com espaço', () => {
  assert.equal(avaliarPessoa(2, 7.9), 'equilibrado'); // 3,95 vira 4,0: igual ao que a tela mostra
  assert.equal(avaliarPessoa(2, 7.8), 'pouco-tempo'); // 3,9
  assert.equal(avaliarPessoa(1, 7), 'equilibrado'); // com mais um seriam 3,5h
  assert.equal(avaliarPessoa(1, 8), 'com-espaco');
  assert.equal(avaliarPessoa(2, 40), 'equilibrado'); // já está no ideal de projetos
  assert.equal(avaliarPessoa(0, 3), 'pouco-tempo');
  assert.equal(avaliarPessoa(0, 4), 'com-espaco');
});

/* ── Julgamento do projeto ── */

const equipeBoa = {
  equipe: 4,
  comAgenda: 4,
  sobrecarregados: 0,
  comPoucoTempo: 0,
  horasPorPessoa: 8,
  temHorarioComum: true,
  cronograma: null,
};

test('projeto: um sinal só, na ordem de prioridade', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, ...mudanca });
  assert.equal(sinal({}), 'com-tempo');
  assert.equal(sinal({ equipe: 0, comAgenda: 0, horasPorPessoa: null }), 'sem-equipe');
  assert.equal(sinal({ horasPorPessoa: 3.9 }), 'pouco-tempo');
  assert.equal(sinal({ temHorarioComum: false }), 'sem-horario');
  assert.equal(sinal({ sobrecarregados: 3, horasPorPessoa: 1 }), 'sobrecarga');
  assert.equal(sinal({ sobrecarregados: 2 }), 'com-tempo'); // metade não é a maioria
});

test('projeto: limites exatos e pouco tempo antes de horário comum', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, ...mudanca });
  assert.equal(sinal({ horasPorPessoa: 4 }), 'com-tempo');
  assert.equal(sinal({ horasPorPessoa: 3.9, temHorarioComum: false }), 'pouco-tempo');
  assert.equal(sinal({ comAgenda: 2, temHorarioComum: false }), 'sem-horario'); // metade publicou
  assert.equal(sinal({ equipe: 5, comAgenda: 2, temHorarioComum: false }), 'faltam-agendas');
});

test('projeto: pouco tempo vale pela média ou pela maioria', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, ...mudanca });
  assert.equal(sinal({ comPoucoTempo: 3, horasPorPessoa: 14 }), 'pouco-tempo');
  assert.equal(sinal({ comPoucoTempo: 3, horasPorPessoa: 14, cronograma: 'Atrasado' }), 'critico');
  assert.equal(sinal({ comPoucoTempo: 2, horasPorPessoa: 14 }), 'com-tempo'); // metade não é a maioria
  assert.equal(sinal({ comPoucoTempo: 1, horasPorPessoa: 3.5 }), 'pouco-tempo');
});

test('sinais: os alertas vêm primeiro, e o crítico abre a lista', () => {
  const alertas = Object.values(SINAIS).map((s) => s.alerta);
  assert.equal(Object.keys(SINAIS)[0], 'critico');
  assert.deepEqual(alertas, [...alertas].sort((a, b) => Number(b) - Number(a)));
  assert.equal(SINAIS['com-tempo'].alerta, false);
});

test('projeto: atraso só vira crítico junto com equipe apertada', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, ...mudanca });
  assert.equal(sinal({ cronograma: 'Atrasado' }), 'com-tempo');
  assert.equal(sinal({ cronograma: 'Atrasado', horasPorPessoa: 2 }), 'critico');
  assert.equal(sinal({ cronograma: 'Com risco de atraso', temHorarioComum: false }), 'critico');
  assert.equal(sinal({ cronograma: 'Dentro do prazo', horasPorPessoa: 2 }), 'pouco-tempo');
});

test('projeto: concluído no PAPE pede só para finalizar, por pior que esteja a equipe', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, cronograma: 'Concluido', ...mudanca });
  assert.equal(sinal({}), 'a-finalizar');
  assert.equal(sinal({ sobrecarregados: 4, horasPorPessoa: 1 }), 'a-finalizar');
  assert.equal(sinal({ equipe: 0, comAgenda: 0, horasPorPessoa: null }), 'a-finalizar');
});

test('projeto: poucas agendas não viram elogio nem alarme', () => {
  const sinal = (mudanca) => avaliarProjeto({ ...equipeBoa, ...mudanca });
  assert.equal(sinal({ comAgenda: 0, horasPorPessoa: null, temHorarioComum: false }), 'faltam-agendas');
  assert.equal(sinal({ comAgenda: 1, horasPorPessoa: 1, cronograma: 'Atrasado' }), 'faltam-agendas');
  assert.equal(sinal({ comAgenda: 2, horasPorPessoa: 1 }), 'pouco-tempo'); // metade já basta
  // O número de projetos é conhecido sem agenda nenhuma.
  assert.equal(
    sinal({ comAgenda: 0, horasPorPessoa: null, sobrecarregados: 3, cronograma: 'Atrasado' }),
    'critico',
  );
  // Com uma agenda só não existe "horário em comum" para faltar.
  assert.equal(sinal({ equipe: 1, comAgenda: 1, temHorarioComum: false }), 'com-tempo');
});

/* ── Montagem ── */

const grupo = (tipo, id, nome, ...membro_ids) => ({ tipo, id, nome, membro_ids });

/** Equipe de um projeto só: uma rotina por pessoa; null = não publicou. */
const equipeCom = (rotinas, cronograma = null) => {
  const ids = rotinas.map((_, i) => i + 1);
  return montarEquipe(
    {
      pessoas: ids.map((membro_id) => ({ membro_id, nome: `P${membro_id}` })),
      grupos: [],
      ocupacao: rotinas.flatMap((ocupado, i) =>
        ocupado ? [{ membro_id: i + 1, atualizada_em: '2026-12-20T00:00:00+00:00', ocupado }] : [],
      ),
    },
    ids.map((id) => ({ id, nome: `P${id}`, cargo: 'Consultor de Projetos' })),
    cronograma,
    comercial,
    AGORA,
  );
};

function cenario() {
  return {
    pessoas: [
      { membro_id: 1, nome: 'Ana' },
      { membro_id: 2, nome: 'Bruno' },
      { membro_id: 3, nome: 'Carla' },
      { membro_id: 4, nome: 'Davi' },
      { membro_id: 5, nome: 'Érica' },
    ],
    grupos: [
      grupo('coordenacao', 1, 'Gestão de Negócios', 1, 2),
      grupo('cargo', 10, 'Consultor de Projetos', 2, 3, 4),
      grupo('cargo', 31, 'Gerente de Projetos', 1),
      grupo('projeto', 100, 'Alfa', 1, 2, 3),
      grupo('projeto', 200, 'Beta', 1),
    ],
    ocupacao: [
      // 12h livres: segunda e terça de manhã, quarta à tarde
      {
        membro_id: 1,
        atualizada_em: '2026-12-13T12:00:00+00:00',
        ocupado: soLivreEm(oc(0, '08:00', '12:00'), oc(1, '08:00', '12:00'), oc(2, '14:00', '18:00')),
      },
      // 5h livres: segunda e quarta
      {
        membro_id: 2,
        atualizada_em: '2026-06-01T12:00:00+00:00',
        ocupado: soLivreEm(oc(0, '09:00', '12:00'), oc(2, '14:00', '16:00')),
      },
    ],
  };
}

const projetosPape = [
  { id: 100, nome: 'Alfa', gerente: 'Ana', status: 'ativo' },
  { id: 100, nome: 'Alfa', gerente: 'Érica', status: 'ativo' },
  { id: 300, nome: 'Gama', gerente: null, status: 'ativo' },
  { id: 400, nome: 'Encerrado', gerente: 'Ana', status: 'finalizado' },
];

test('carteira: junta equipe do Meta-App com projeto e cronograma do PAPE', () => {
  const { projetos } = montarCarteira(
    {
      agenda: cenario(),
      projetos: projetosPape,
      respostas: [
        { projeto_id: 200, projeto: 'Alfa', status_cronograma: 'Atrasado', pct_conclusao: '0-20%' },
        { projeto_id: null, projeto: 'Alfa', status_cronograma: 'Dentro do prazo', pct_conclusao: '41-60%' },
      ],
    },
    comercial,
    AGORA,
  );
  const por = Object.fromEntries(projetos.map((p) => [p.nome, p]));

  assert.deepEqual(Object.keys(por).sort(), ['Alfa', 'Beta', 'Gama']);
  // O id manda: a resposta do 200 tem "Alfa" no nome, mas é do Beta.
  assert.equal(por.Beta.cronograma, 'Atrasado');
  assert.equal(por.Alfa.cronograma, 'Dentro do prazo');
  assert.equal(por.Alfa.gerente, 'Ana e Érica');
  // Beta só existe no Meta-App; Gama só no PAPE, sem ninguém.
  assert.equal(por.Beta.gerente, null);
  assert.equal(por.Gama.sinal, 'sem-equipe');
  assert.equal(projetos[0].nome, 'Gama');
});

test('carteira: horas divididas pelos projetos e quem não publicou fica à parte', () => {
  const { projetos } = montarCarteira(
    { agenda: cenario(), projetos: projetosPape, respostas: [] },
    comercial,
    AGORA,
  );
  const alfa = projetos.find((p) => p.id === 100);
  assert.equal(alfa.equipe, 3);
  assert.deepEqual(alfa.semAgenda, ['Carla']);
  assert.equal(alfa.horasDaEquipe, 11); // Ana 12h em 2 projetos + Bruno 5h em 1
  assert.equal(alfa.horasPorPessoa, 5.5);
  assert.equal(alfa.sinal, 'com-tempo');
  assert.deepEqual(alfa.janelas[0], {
    dia: 0,
    inicioMin: hm('09:00'),
    fimMin: hm('12:00'),
    livres: 2,
    ausentes: [],
  });
  assert.equal('mapa' in alfa, false);
});

test('carteira: projeto que o PAPE já finalizou sai da lista e da carga das pessoas', () => {
  const agenda = {
    pessoas: [{ membro_id: 1, nome: 'Ana' }],
    grupos: [1, 2, 9].map((id) => grupo('projeto', id, `P${id}`, 1)),
    ocupacao: [],
  };
  const montar = (projetos) => montarCarteira({ agenda, projetos, respostas: [] }, comercial, AGORA);

  const depois = montar([{ id: 9, nome: 'P9', gerente: 'Ana', status: 'finalizado' }]);
  assert.deepEqual(depois.projetos.map((p) => p.nome), ['P1', 'P2']);
  assert.deepEqual(depois.pessoas[0].projetos.map((p) => p.id), [1, 2]);
  // Sem a lista do PAPE não dá para saber quem saiu: nada é descartado.
  assert.equal(montar([]).pessoas[0].situacao, 'sobrecarga');
});

test('carteira: sobrecarga conta quem não publicou, e pausado fica de fora', () => {
  const agenda = {
    pessoas: [
      { membro_id: 1, nome: 'Ana' },
      { membro_id: 2, nome: 'Bruno' },
      { membro_id: 3, nome: 'Zoe' },
    ],
    grupos: [grupo('cargo', 11, 'Consultora', 3), ...[1, 2, 3].map((id) => grupo('projeto', id, `P${id}`, 1, 2))],
    ocupacao: [],
  };
  const projetos = [
    { id: 1, nome: 'P1', gerente: 'Ana', status: 'ativo' },
    { id: 1, nome: 'P1', gerente: 'Ana', status: 'ativo' },
    { id: 7, nome: 'Parado', gerente: 'Ana', status: 'pausado' },
  ];
  const carteira = montarCarteira({ agenda, projetos, respostas: [] }, comercial, AGORA);
  assert.deepEqual(
    carteira.projetos.map((p) => [p.nome, p.sinal]),
    [['P1', 'sobrecarga'], ['P2', 'sobrecarga'], ['P3', 'sobrecarga']],
  );
  assert.equal(carteira.projetos[0].gerente, 'Ana'); // linha repetida não repete o nome
  assert.deepEqual(carteira.pessoas.map((p) => p.nome), ['Ana', 'Bruno', 'Zoe']);
});

test('carteira: entram consultores e quem está em projeto, e mais ninguém', () => {
  const { pessoas } = montarCarteira(
    { agenda: cenario(), projetos: [], respostas: [] },
    comercial,
    AGORA,
  );
  assert.deepEqual(pessoas.map((p) => p.nome), ['Ana', 'Bruno', 'Carla', 'Davi']); // Érica não
  const [ana, bruno, carla] = pessoas;
  assert.deepEqual(ana.agenda, { horasLivres: 12, horasPorProjeto: 6, diasSemMudar: 10 });
  assert.deepEqual(ana.coordenacoes, ['Gestão de Negócios']);
  assert.equal(bruno.agenda.diasSemMudar, 205);
  assert.equal(carla.agenda, null);
  assert.equal(carla.situacao, 'sem-agenda');
});

test('equipe: usa os membros da tela, sem repetir e sem quem saiu da Meta', () => {
  const equipe = montarEquipe(
    cenario(),
    [
      { id: 1, nome: 'Ana', cargo: 'Gerente de Projetos' },
      { id: 1, nome: 'Ana', cargo: 'Consultor de Projetos' },
      { id: 2, nome: 'Bruno', cargo: 'Consultor de Projetos' },
      { id: 99, nome: 'Zeca', cargo: 'Consultor de Projetos' },
    ],
    null,
    comercial,
    AGORA,
  );
  assert.deepEqual(equipe.pessoas.map((p) => [p.nome, p.papel]), [
    ['Ana', 'Gerente de Projetos e Consultor de Projetos'],
    ['Bruno', 'Consultor de Projetos'],
  ]);
  assert.deepEqual(equipe.foraDoCadastro, ['Zeca']);
  assert.equal(equipe.equipe, 2);
  assert.equal(equipe.mapa.length, 5);
  assert.deepEqual(equipe.mapa[0].slice(0, 4), [1, 1, 2, 2]); // 08:00 só Ana; 09:00 as duas
});

test('equipe: a janela diz quem falta', () => {
  const agenda = cenario();
  agenda.ocupacao.push({
    membro_id: 3,
    atualizada_em: '2026-12-20T00:00:00+00:00',
    ocupado: soLivreEm(oc(4, '08:00', '10:00')),
  });
  const membros = [1, 2, 3].map((id) => ({ id, nome: 'x', cargo: 'Consultor de Projetos' }));
  const equipe = montarEquipe(agenda, membros, 'Atrasado', comercial, AGORA);
  assert.equal(equipe.janelas[0].livres, 2);
  assert.deepEqual(equipe.janelas[0].ausentes, ['Carla']);
  assert.equal(equipe.sinal, 'critico');
});

test('equipe: horário comum pede 1h seguida', () => {
  const ate = (fim) =>
    equipeCom([
      soLivreEm(oc(0, '08:00', fim), oc(1, '08:00', '12:00')),
      soLivreEm(oc(0, '08:00', fim), oc(2, '08:00', '12:00')),
    ]).sinal;
  assert.equal(ate('08:30'), 'sem-horario');
  assert.equal(ate('09:00'), 'com-tempo');
});

test('equipe: a janela junta pelo menos duas pessoas e metade de quem publicou', () => {
  const manha = soLivreEm(oc(0, '08:00', '12:00'));
  const tarde = soLivreEm(oc(0, '14:00', '18:00'));
  const cheia = soLivreEm();
  assert.equal(equipeCom([manha, tarde]).janelas.length, 0);
  assert.equal(equipeCom([manha, manha, cheia, cheia, cheia]).janelas.length, 0);
  assert.equal(equipeCom([manha, manha, manha, cheia, cheia]).janelas.length, 1);
});

test('equipe: uma pessoa com a semana livre não esconde o aperto das outras', () => {
  const curta = soLivreEm(oc(0, '17:00', '18:00'), oc(2, '17:00', '18:00'));
  const equipe = equipeCom([[], curta, curta, curta], 'Atrasado');
  assert.deepEqual([equipe.horasPorPessoa, equipe.comPoucoTempo, equipe.sinal], [14, 3, 'critico']);
});

test('dicas: a faixa muda as horas livres', () => {
  const horas = (faixa) => montarDicas(cenario(), faixa, AGORA)[0].horasLivres;
  assert.equal(horas(comercial), 12);
  assert.equal(horas(semana), 42); // mais o sábado e o domingo, livres o dia todo
});

test('dicas: uma linha por pessoa ativa, sem nome nem horário', () => {
  const dicas = montarDicas(cenario(), comercial, AGORA);
  assert.equal(dicas.length, 5);
  assert.deepEqual(dicas[0], { id: 1, projetos: 2, horasLivres: 12, situacao: 'equilibrado' });
  assert.deepEqual(dicas[4], { id: 5, projetos: 0, horasLivres: null, situacao: 'sem-agenda' });
});

test('privacidade: horários de cada um não saem na carteira nem na equipe', () => {
  const agenda = cenario();
  const carteira = montarCarteira({ agenda, projetos: projetosPape, respostas: [] }, comercial, AGORA);
  const equipe = montarEquipe(agenda, [{ id: 1, nome: 'Ana', cargo: 'x' }], null, comercial, AGORA);
  assert.equal(JSON.stringify([carteira, equipe]).includes('ocupado'), false);
});

test('privacidade: com uma agenda só não há mapa, que seria a rotina daquela pessoa', () => {
  const rotina = soLivreEm(oc(0, '08:00', '12:00'));
  assert.deepEqual(equipeCom([rotina]).mapa, []);
  assert.deepEqual(equipeCom([rotina, null, null]).mapa, []);
  assert.equal(equipeCom([rotina, rotina]).mapa.length, 5);
});

/* ── Texto ── */

test('texto: horas e janelas em português', () => {
  assert.equal(formatarHoras(18.5), '18,5h');
  assert.equal(formatarHoras(4), '4h');
  assert.equal(formatarJanela({ dia: 5, inicioMin: 510, fimMin: 600 }), 'Sáb, 08:30 às 10:00');
});
