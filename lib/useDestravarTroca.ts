import { useEffect, useState } from 'react';

/**
 * Em produção (Next 16.2.5), às vezes a resposta do servidor chega e o React não
 * retoma a troca de tela: ficariam os dados antigos. Qualquer atualização o faz
 * tentar de novo, então este relógio atualiza o componente enquanto a troca está
 * pendente.
 */
export function useDestravarTroca(pendente: boolean) {
  const [, acordar] = useState(0);

  useEffect(() => {
    if (!pendente) return;
    const relogio = setInterval(() => acordar((n) => n + 1), 250);
    return () => clearInterval(relogio);
  }, [pendente]);
}
