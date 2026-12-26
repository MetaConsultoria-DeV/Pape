import type { ReactNode } from 'react';
import type { Tom } from '@/lib/disponibilidade';

/** Etiqueta de situação: a cor reforça, o texto é que informa. */
export default function Selo({ tom, children }: { tom: Tom; children: ReactNode }) {
  return <span className={`disp-selo disp-selo-${tom}`}>{children}</span>;
}
