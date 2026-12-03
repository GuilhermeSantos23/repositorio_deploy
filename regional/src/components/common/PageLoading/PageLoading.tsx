interface PageLoadingProps {
  label?: string;
}

// Mesmo padrão visual do carregamento do login (ValidationOverlay):
// spinner circular com borda verde e texto abaixo.
function PageLoading({ label = 'Carregando dados...' }: PageLoadingProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 bg-white">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
      <p className="text-sm font-medium text-gray-700">{label}</p>
    </div>
  );
}

export default PageLoading;
