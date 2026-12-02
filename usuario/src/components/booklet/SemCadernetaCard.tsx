import mascote from '../../assets/mascote.png';

function SemCadernetaCard() {
  return (
    <div className="mt-6 flex flex-col items-center justify-between gap-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:flex-row sm:p-8">
      <div className="flex-1 text-left">
        <h2 className="text-lg font-bold text-gray-900 sm:text-xl">
          Você ainda não possui caderneta cadastrada.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          Sua caderneta de vacinação ainda não está cadastrada no VacMais. Para
          começar a acompanhar suas vacinas, procure uma unidade de saúde
          próxima à sua residência e solicite a um profissional autorizado que
          realize o cadastro da sua caderneta no sistema.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-gray-600">
          Após o cadastro, suas informações vacinais e o acompanhamento das
          próximas doses poderão ser consultados por aqui.
        </p>
      </div>

      <div className="flex shrink-0 justify-center">
        <img
          src={mascote}
          alt="Mascote Vac+"
          className="h-36 w-auto object-contain sm:h-44"
        />
      </div>
    </div>
  );
}

export default SemCadernetaCard;
