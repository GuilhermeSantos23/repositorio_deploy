
 // Indicadores fictícios do Dashboard regional.
// Quando a API existir, estes valores devem ser substituídos
// pela resposta do serviço.

export type PeriodoVacinacao =
  | 'mensal'
  | 'quinzena1'
  | 'quinzena2';

export interface PontoVacinacaoMensal {
  id: string;
  mes: string;
  ano: number;
  mensal: number;
  quinzena1: number;
  quinzena2: number | null;
}

// Série histórica dos últimos 12 meses:
// dezembro/2025 até novembro/2026.
// Dezembro/2026 não entra no gráfico, pois ainda está em andamento.

export const SERIE_VACINACAO: PontoVacinacaoMensal[] = [
  { id: '2025-12', mes: 'Dez', ano: 2025, mensal: 5980, quinzena1: 2860, quinzena2: 3120 },
  { id: '2026-01', mes: 'Jan', ano: 2026, mensal: 6240, quinzena1: 2980, quinzena2: 3260 },
  { id: '2026-02', mes: 'Fev', ano: 2026, mensal: 6580, quinzena1: 3140, quinzena2: 3440 },
  { id: '2026-03', mes: 'Mar', ano: 2026, mensal: 6920, quinzena1: 3280, quinzena2: 3640 },
  { id: '2026-04', mes: 'Abr', ano: 2026, mensal: 7340, quinzena1: 3480, quinzena2: 3860 },
  { id: '2026-05', mes: 'Mai', ano: 2026, mensal: 7960, quinzena1: 3920, quinzena2: 4040 },
  { id: '2026-06', mes: 'Jun', ano: 2026, mensal: 5200, quinzena1: 2480, quinzena2: 2720 },
  { id: '2026-07', mes: 'Jul', ano: 2026, mensal: 4900, quinzena1: 2360, quinzena2: 2540 },
  { id: '2026-08', mes: 'Ago', ano: 2026, mensal: 5050, quinzena1: 2420, quinzena2: 2630 },
  { id: '2026-09', mes: 'Set', ano: 2026, mensal: 5280, quinzena1: 2540, quinzena2: 2740 },
  { id: '2026-10', mes: 'Out', ano: 2026, mensal: 5460, quinzena1: 2610, quinzena2: 2850 },
  { id: '2026-11', mes: 'Nov', ano: 2026, mensal: 5720, quinzena1: 2740, quinzena2: 2980 },
];

// Dados exclusivos do indicador "Período".
// Dezembro/2026 não deve ser adicionado à série histórica do gráfico.

export const DADOS_PERIODO_VACINACAO_ATUAL: PontoVacinacaoMensal = {
  id: '2026-12',
  mes: 'Dez',
  ano: 2026,
  mensal: 1800,
  quinzena1: 1800,
  quinzena2: null,
};

// Referência exibida nos indicadores.

export const PERIODO_REFERENCIA = 'Dez/26';
export const PERIODO_VACINACAO_ATUAL = 'Dez/11';

export const ESCALA_VACINACAO = {
  maximo: 8500,
  marcas: [0, 2500, 5000, 7500],
};

// GRÁFICO DE PIZZA
// Mantido com os valores e cores originais.

export interface FatiaUnidadesAtivas {
  id: string;
  label: string;
  valor: number;
  cor: string;
}

export const UNIDADES_ATIVAS: FatiaUnidadesAtivas[] = [
  {
    id: 'ubs',
    label: 'UBSs ativas',
    valor: 4,
    cor: '#123c2e',
  },
  {
    id: 'clinicas',
    label: 'Clínicas aprovadas',
    valor: 4,
    cor: '#3dce7c',
  },
];

// DOSES POR UNIDADE DE SAÚDE

export interface DosesZona {
  zona: string;
  doses: number;
  cor: string;
}

export const DOSES_POR_ZONA: DosesZona[] = [
  {
    zona: 'Policlínica Cecap',
    doses: 450,
    cor: '#123c2e',
  },
  {
    zona: 'Ambulatório da Criança',
    doses: 380,
    cor: '#1b7a46',
  },
  {
    zona: 'Saúde Livre Guarulhos Centro',
    doses: 320,
    cor: '#2eaf62',
  },
  {
    zona: 'Vacinarte',
    doses: 260,
    cor: '#5ed48a',
  },
  {
    zona: 'Dr. Vacina Guarulhos',
    doses: 220,
    cor: '#9ae6b8',
  },
  {
    zona: 'UBS Vila Barros',
    doses: 170,
    cor: '#d3f5e4',
  },
];

// Total de doses das unidades.
// Mantido como campo independente, conforme o mock original.

export const TOTAL_DOSES_REGIAO = 1800;

// ESTOQUE DAS UNIDADES
// Verde: Normal
// Amarelo: Em atenção
// Vermelho: Crítico

export interface SituacaoGrupo {
  titulo: string;
  segmentos: {
    id: string;
    label: string;
    valor: number;
    cor: string;
  }[];
}

export const SITUACAO_UNIDADES: SituacaoGrupo[] = [
  {
    titulo: 'UBSs',
    segmentos: [
      {
        id: 'normal',
        label: 'Normal',
        valor: 4,
        cor: '#22c55e',
      },
      {
        id: 'atencao',
        label: 'Em atenção',
        valor: 2,
        cor: '#f5b942',
      },
      {
        id: 'critico',
        label: 'Crítico',
        valor: 1,
        cor: '#ef5350',
      },
    ],
  },
  {
    titulo: 'Clínicas privadas',
    segmentos: [
      {
        id: 'normal',
        label: 'Normal',
        valor: 4,
        cor: '#22c55e',
      },
      {
        id: 'atencao',
        label: 'Em atenção',
        valor: 2,
        cor: '#f5b942',
      },
      {
        id: 'critico',
        label: 'Crítico',
        valor: 1,
        cor: '#ef5350',
      },
    ],
  },
];

// Quantidade de unidades que precisam ser analisadas.

// Retorna o valor correspondente ao filtro selecionado.

export function valorDoPeriodo(
  ponto: PontoVacinacaoMensal,
  periodo: PeriodoVacinacao,
): number | null {
  return ponto[periodo];
}
