import type { CampaignRecord } from '../types/campaign';

// Dados fictícios apenas para reproduzir a interface visual e permitir
// testar busca, filtro e os três estados de status (ativa/agendada/encerrada).
// Datas escolhidas em torno da data atual para que os três estados apareçam.
export const campaignsMock: CampaignRecord[] = [
  {
    id: 1,
    title: 'Campanha de vacinação contra a Gripe',
    description: 'Vacine-se e proteja você e sua família.',
    publishedAt: '2026-08-10',
    endDate: '2026-12-09',
    disease: 'Influenza trivalente',
    targetAudience: 'Pessoas a partir de 6 meses e grupos prioritários.',
  },
  {
    id: 2,
    title: 'Multivacinação infantil',
    description: 'Atualize a caderneta de vacinação das crianças da região.',
    publishedAt: '2026-10-01',
    endDate: '2026-10-31',
    disease: 'Penta (DTP + Hib + HB)',
    targetAudience: 'Crianças com a caderneta de vacinação desatualizada.',
  },
  {
    id: 3,
    title: 'Campanha contra a Dengue',
    description: 'Ação de conscientização e vacinação contra a dengue.',
    publishedAt: '2026-01-15',
    endDate: '2026-03-15',
    // Dengue ainda não está no catálogo de vacinas do estoque.
    disease: '',
    targetAudience: 'Pessoas da região alcançadas pela ação de vacinação.',
  },
  {
    id: 4,
    title: 'Campanha de vacinação contra o Sarampo',
    description: 'Proteja as crianças e mantenha a caderneta em dia.',
    publishedAt: '2026-11-20',
    endDate: '2027-01-31',
    disease: 'Tríplice viral',
    targetAudience: 'Crianças de 1 a 5 anos e profissionais de saúde.',
  },
  {
    id: 5,
    title: 'Campanha de vacinação contra a Febre amarela',
    description: 'Vacine-se antes de viajar para áreas de risco.',
    publishedAt: '2026-12-18',
    endDate: '2027-02-28',
    disease: 'Febre amarela',
    targetAudience: 'Pessoas que vão viajar para áreas de risco.',
  },
];
