'use client';

import Link, { useLinkStatus } from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { FAIXAS, FAIXA_PADRAO, type FaixaId } from '@/lib/disponibilidade';
import { useDestravarTroca } from '@/lib/useDestravarTroca';

/** O servidor refaz a conta a cada troca; até chegar, a tela atual fica de pé. */
function Rotulo({ texto }: { texto: string }) {
  const { pending } = useLinkStatus();
  useDestravarTroca(pending);
  return <span className={pending ? 'disp-pendente' : undefined}>{texto}</span>;
}

/** Escolhe em que horário o tempo livre conta (`?faixa=`), sem perder os outros filtros da URL. */
export default function FaixaPills({ ativa }: { ativa: FaixaId }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const href = (id: FaixaId) => {
    const params = new URLSearchParams(searchParams.toString());
    if (id === FAIXA_PADRAO) {
      params.delete('faixa');
    } else {
      params.set('faixa', id);
    }
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };

  return (
    <div className="disp-faixas" role="group" aria-label="Horário considerado">
      <span className="dashboard-filters-label" aria-hidden="true">Horário</span>
      {Object.values(FAIXAS).map((faixa) => (
        <Link
          key={faixa.id}
          href={href(faixa.id)}
          className="disp-pill"
          aria-current={faixa.id === ativa ? 'true' : undefined}
          title={`Conta o tempo livre ${faixa.descricao}`}
          prefetch={false}
          replace
          scroll={false}
        >
          <Rotulo texto={faixa.rotulo} />
        </Link>
      ))}
    </div>
  );
}
