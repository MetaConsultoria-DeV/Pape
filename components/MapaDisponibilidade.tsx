'use client';

import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { DIAS_CURTOS, DIAS_SEMANA, FAIXAS, paraHHMM, type FaixaId } from '@/lib/disponibilidade';

const NIVEIS = ['Ninguém', 'Até metade', 'Mais da metade', 'Todos'];
/** Um rótulo de hora a cada quatro meias horas. */
const SLOTS_POR_ROTULO = 4;

function nivel(livres: number, total: number) {
  if (livres === 0) return 0;
  if (livres === total) return 3;
  return livres * 2 > total ? 2 : 1;
}

/**
 * Semana da equipe, de meia em meia hora: quanto mais escuro, mais gente livre.
 * Mostra só a quantidade; quem está ocupado aparece apenas nos melhores horários.
 */
export default function MapaDisponibilidade({
  faixaId,
  mapa,
  total,
}: {
  faixaId: FaixaId;
  mapa: number[][];
  total: number;
}) {
  const faixa = FAIXAS[faixaId];
  const slots = mapa[0].length;
  const slotMin = (faixa.fimMin - faixa.inicioMin) / slots;
  const [ativo, setAtivo] = useState<{ linha: number; slot: number } | null>(null);

  const hora = (slot: number) => paraHHMM(faixa.inicioMin + slot * slotMin);

  const andar = (event: KeyboardEvent) => {
    const passo = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    if (!passo) return;
    event.preventDefault();
    setAtivo((atual) =>
      atual
        ? {
            linha: Math.min(Math.max(atual.linha + passo[0], 0), mapa.length - 1),
            slot: Math.min(Math.max(atual.slot + passo[1], 0), slots - 1),
          }
        : { linha: 0, slot: 0 },
    );
  };

  return (
    <div>
      <div className="disp-mapa-rolagem">
        <table
          className="disp-mapa"
          style={{ minWidth: 34 + slots * 12 }}
          aria-label="Quantas pessoas da equipe estão livres em cada meia hora"
          tabIndex={0}
          onKeyDown={andar}
          onBlur={() => setAtivo(null)}
          onPointerLeave={(event) => {
            // No toque o ponteiro "sai" quando o dedo levanta, e a leitura precisa ficar.
            if (event.pointerType === 'mouse') setAtivo(null);
          }}
        >
          <thead>
            <tr>
              <td />
              {Array.from({ length: Math.ceil(slots / SLOTS_POR_ROTULO) }, (_, i) => (
                <th
                  key={i}
                  scope="col"
                  colSpan={Math.min(SLOTS_POR_ROTULO, slots - i * SLOTS_POR_ROTULO)}
                >
                  {hora(i * SLOTS_POR_ROTULO).slice(0, 2)}h
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mapa.map((linha, i) => (
              <tr key={faixa.dias[i]}>
                <th scope="row">
                  <span aria-hidden="true">{DIAS_CURTOS[faixa.dias[i]]}</span>
                  <span className="sr-only">{DIAS_SEMANA[faixa.dias[i]]}</span>
                </th>
                {linha.map((livres, slot) => (
                  <td
                    key={slot}
                    className={`disp-nivel-${nivel(livres, total)}${
                      ativo?.linha === i && ativo.slot === slot ? ' disp-celula-ativa' : ''
                    }`}
                    onPointerEnter={() => setAtivo({ linha: i, slot })}
                  >
                    <span className="sr-only">
                      {hora(slot)}: {livres} de {total}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="disp-leitura" aria-live="polite">
        {ativo ? (
          <>
            <strong>
              {mapa[ativo.linha][ativo.slot]} de {total}
            </strong>{' '}
            livres · {DIAS_SEMANA[faixa.dias[ativo.linha]]}, {hora(ativo.slot)} às {hora(ativo.slot + 1)}
          </>
        ) : (
          'Escolha um horário no mapa para ver quantos estão livres.'
        )}
      </p>

      <ul className="disp-legenda" aria-label="Pessoas livres">
        {NIVEIS.map((texto, i) => (
          <li key={texto}>
            <span className={`disp-nivel-${i}`} aria-hidden="true" />
            {texto}
          </li>
        ))}
      </ul>
    </div>
  );
}
