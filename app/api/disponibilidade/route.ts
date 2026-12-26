import { NextResponse } from 'next/server';
import { carregarDicas } from '@/lib/disponibilidade-dados';

export const dynamic = 'force-dynamic';

/**
 * Carga e tempo livre por membro, para o seletor de consultores. Só números,
 * com o id: nem nome, nem e-mail, nem horário. Exige sessão (proxy.ts).
 *
 * Integração desligada não é erro: responde 200 com a lista vazia e o seletor
 * funciona como antes.
 */
export async function GET() {
  const resposta = await carregarDicas();
  if (resposta.estado === 'indisponivel') {
    return NextResponse.json({ detail: 'Agenda do Meta-App indisponível.' }, { status: 502 });
  }
  return NextResponse.json({ pessoas: resposta.estado === 'ok' ? resposta.pessoas : [] });
}
