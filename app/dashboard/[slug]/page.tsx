import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import FaixaPills from '@/components/FaixaPills';
import { AvailabilitySection, AvailabilityUnavailable } from '@/components/dashboard/AvailabilitySection';
import { DashboardDataError, DashboardShell } from '@/components/dashboard/Chrome';
import { getDashboardSection, isEnabledDashboardSlug } from '@/components/dashboard/config';
import { getDashboardData } from '@/components/dashboard/data';
import { DashboardSectionContent } from '@/components/dashboard/Sections';
import { interpretarFaixa } from '@/lib/disponibilidade';
import { carregarCarteira } from '@/lib/disponibilidade-dados';

export const dynamic = 'force-dynamic';

type DashboardRouteProps = {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    projeto_id?: string;
    data_inicio?: string;
    data_fim?: string;
    faixa?: string | string[];
  }>;
};

export async function generateMetadata({ params }: DashboardRouteProps): Promise<Metadata> {
  const { slug } = await params;

  if (!isEnabledDashboardSlug(slug)) {
    return {
      title: 'Dashboard PAPE',
    };
  }

  const section = getDashboardSection(slug);

  return {
    title: `${section?.label ?? 'Dashboard'} | PAPE`,
  };
}

export default async function DashboardSlugPage({ params, searchParams }: DashboardRouteProps) {
  const { slug } = await params;
  const { projeto_id, data_inicio, data_fim, faixa } = await searchParams;

  if (!isEnabledDashboardSlug(slug)) {
    notFound();
  }

  // Disponibilidade é o retrato de agora: não segue o filtro de datas das respostas.
  if (slug === 'disponibilidade') {
    return <DisponibilidadePage faixa={faixa} />;
  }

  const data = await getDashboardData(projeto_id, data_inicio, data_fim);

  if (!data) {
    return (
      <DashboardShell activeSlug={slug} datasDisponiveis={[]}>
        <DashboardDataError />
      </DashboardShell>
    );
  }

  return (
    <DashboardShell activeSlug={slug} datasDisponiveis={data.datas_disponiveis}>
      <DashboardSectionContent slug={slug} data={data} />
    </DashboardShell>
  );
}

async function DisponibilidadePage({ faixa: valor }: { faixa?: string | string[] }) {
  const faixa = interpretarFaixa(valor);
  const resposta = await carregarCarteira(faixa);

  return (
    <DashboardShell
      activeSlug="disponibilidade"
      filtros={resposta.estado === 'ok' ? <FaixaPills ativa={faixa.id} /> : null}
    >
      {resposta.estado === 'ok' ? (
        <AvailabilitySection carteira={resposta.carteira} avisos={resposta.avisos} faixaId={faixa.id} />
      ) : (
        <AvailabilityUnavailable
          motivo={resposta.estado === 'indisponivel' ? resposta.motivo : 'nao-configurada'}
        />
      )}
    </DashboardShell>
  );
}
