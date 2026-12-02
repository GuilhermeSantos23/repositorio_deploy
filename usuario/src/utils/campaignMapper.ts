export interface CampanhaAtiva {
  id: number | null;
  titulo: string;
  publicoAlvo: string;
  unidade: string;
  descricao: string;
  dataInicio: string;
  dataFim: string;
}

function textoOpcional(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : '';
}

export function formatarDataSemDeslocamento(valor: unknown): string {
  if (typeof valor !== 'string' || !valor.trim()) return '';
  const iso = valor.trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  const dt = new Date(valor);
  return Number.isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('pt-BR');
}

export function mapCampanhasAtivas(payload: unknown): CampanhaAtiva[] {
  const rawList = Array.isArray(payload)
    ? payload
    : ((payload as Record<string, unknown>)?.campanhas as unknown[]) ??
      ((payload as Record<string, unknown>)?.items as unknown[]) ??
      [];

  return rawList
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => {
      const rawId = c.id ?? c.campanha_id;
      const numericId =
        typeof rawId === 'number'
          ? rawId
          : typeof rawId === 'string' && rawId.trim() !== '' && !Number.isNaN(Number(rawId))
            ? Number(rawId)
            : null;

      return {
        id: numericId,
        titulo: textoOpcional(c.titulo ?? c.nome),
        publicoAlvo: textoOpcional(c.publico_alvo ?? c.publicoAlvo),
        unidade: textoOpcional(c.unidade_nome ?? c.unidade_responsavel ?? c.unidade),
        descricao: textoOpcional(c.descricao ?? c.mensagem),
        dataInicio: formatarDataSemDeslocamento(c.data_inicio ?? c.dataInicio),
        dataFim: formatarDataSemDeslocamento(c.data_fim ?? c.dataFim),
      };
    });
}
