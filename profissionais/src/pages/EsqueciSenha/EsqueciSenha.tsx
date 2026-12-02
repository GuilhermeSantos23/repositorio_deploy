import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloseCircleOutlined, MailOutlined } from '@ant-design/icons';
import AuthLayout from '../../layouts/AuthLayout/AuthLayout';
import FormField from '../../components/form/FormField/FormField';
import ValidationOverlay from '../../components/common/ValidationOverlay/ValidationOverlay';
import {
  solicitarRecuperacaoSenha,
  validarCodigoRecuperacaoSenha,
} from '../../services/authService';
import { useUser } from '../../hooks/useUser';
import { maskCPF, maskNumeric } from '../../utils/masks';

type ViewState = 'cpf' | 'codigo' | 'dois_fatores';

const MENSAGEM_CONEXAO =
  'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';

function EsqueciSenha() {
  const [view, setView] = useState<ViewState>('cpf');
  const [cpf, setCpf] = useState('');
  const [codigoUnidade, setCodigoUnidade] = useState('');
  const [codigo, setCodigo] = useState('');
  const [codigo2FA, setCodigo2FA] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [erroCpf, setErroCpf] = useState('');
  const [erroUnidade, setErroUnidade] = useState('');
  const [erroCodigo, setErroCodigo] = useState('');
  const [mensagemInfo, setMensagemInfo] = useState('');
  const [mensagemErro, setMensagemErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [codigoExpirado, setCodigoExpirado] = useState(false);

  const navigate = useNavigate();
  const { refreshSession, verifyTwoFactor, resendTwoFactor } = useUser();

  useEffect(() => {
    if (segundosRestantes <= 0) return;
    const timer = window.setTimeout(() => setSegundosRestantes(segundosRestantes - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [segundosRestantes]);

  async function pedirCodigo(): Promise<void> {
    setEnviando(true);
    setMensagemErro('');

    try {
      const resultado = await solicitarRecuperacaoSenha(cpf, codigoUnidade);

      if (resultado.status === 'enviado') {
        setView('codigo');
        setCodigo('');
        setCodigoExpirado(false);
        setMaskedEmail(resultado.emailMascarado ?? '');
        setMensagemInfo(resultado.mensagem);
      } else if (resultado.status === 'aguardar') {
        setSegundosRestantes(resultado.segundos);
        setMensagemErro('Aguarde o intervalo indicado para solicitar um novo código.');
      } else if (resultado.status === 'erro_conexao') {
        setMensagemErro(MENSAGEM_CONEXAO);
      } else {
        setMensagemErro(resultado.mensagem);
      }
    } catch {
      setMensagemErro(MENSAGEM_CONEXAO);
    } finally {
      setEnviando(false);
    }
  }

  async function handleSubmitIdentificacao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;

    const cpfValido = cpf.replace(/\D/g, '').length === 11;
    const unidadeValida = codigoUnidade.replace(/\D/g, '').length === 6;
    setErroCpf(cpfValido ? '' : 'Informe um CPF válido.');
    setErroUnidade(unidadeValida ? '' : 'O código da unidade deve ter 6 dígitos.');
    if (!cpfValido || !unidadeValida) return;

    await pedirCodigo();
  }

  async function handleSubmitCodigo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;

    if (codigo.replace(/\D/g, '').length !== 6) {
      setErroCodigo('Informe o código de 6 dígitos.');
      return;
    }

    setErroCodigo('');
    setMensagemErro('');
    setEnviando(true);

    try {
      const resultado = await validarCodigoRecuperacaoSenha(cpf, codigoUnidade, codigo);

      if (resultado.status === 'ok') {
        if (resultado.auth.requiresTwoFactor) {
          setCodigo2FA('');
          setMensagemInfo(resultado.auth.message);
          setView('dois_fatores');
          return;
        }
        if (resultado.auth.success) {
          await refreshSession();
          navigate(resultado.auth.mustChangePassword ? '/alterar-senha' : '/home', {
            replace: true,
          });
        }
      } else if (resultado.status === 'invalido') {
        setErroCodigo(
          resultado.mensagem ?? 'Código inválido. Confira os números e tente novamente.',
        );
      } else if (resultado.status === 'expirado') {
        setCodigoExpirado(true);
        setMensagemErro('O código expirou. Solicite um novo código.');
      } else if (resultado.status === 'tentativas_excedidas') {
        setMensagemErro('Muitas tentativas incorretas. Solicite um novo código.');
      } else if (resultado.status === 'erro_conexao') {
        setMensagemErro(MENSAGEM_CONEXAO);
      } else {
        setMensagemErro(resultado.mensagem);
      }
    } catch (error) {
      setMensagemErro(error instanceof Error ? error.message : MENSAGEM_CONEXAO);
    } finally {
      setEnviando(false);
    }
  }

  async function handleSubmit2FA(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;

    if (codigo2FA.replace(/\D/g, '').length !== 6) {
      setErroCodigo('Informe o código de 6 dígitos.');
      return;
    }

    setErroCodigo('');
    setMensagemErro('');
    setEnviando(true);

    try {
      const res = await verifyTwoFactor(codigo2FA);
      if (res.success && !res.requiresTwoFactor) {
        navigate(res.mustChangePassword ? '/alterar-senha' : '/home', { replace: true });
      }
    } catch (error) {
      setMensagemErro(
        error instanceof Error ? error.message : 'Não foi possível verificar o código.',
      );
    } finally {
      setEnviando(false);
    }
  }

  async function handleReenviar2FA() {
    if (enviando) return;
    setEnviando(true);
    setMensagemErro('');
    try {
      setMensagemInfo(await resendTwoFactor());
    } catch (error) {
      setMensagemErro(
        error instanceof Error ? error.message : 'Não foi possível reenviar o código.',
      );
    } finally {
      setEnviando(false);
    }
  }

  function voltarParaDados() {
    setView('cpf');
    setCodigo('');
    setCodigo2FA('');
    setMaskedEmail('');
    setErroCpf('');
    setErroUnidade('');
    setErroCodigo('');
    setMensagemInfo('');
    setMensagemErro('');
    setCodigoExpirado(false);
  }

  const validatingText =
    view === 'cpf' ? 'Enviando código...' : 'Validando código...';

  return (
    <AuthLayout>
      <div className="relative">
        <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
          Recuperar acesso
        </h2>

        {view === 'cpf' && (
          <p className="mt-1 text-sm text-gray-500">
            Informe seu CPF e o código da unidade para receber um código de verificação.
          </p>
        )}

        {view === 'codigo' && (
          <div className="mt-1 text-sm text-gray-500">
            <p className="flex items-start gap-2">
              <MailOutlined className="mt-0.5 shrink-0" />
              <span>
                {mensagemInfo ||
                  'Se houver uma conta com estes dados, enviamos um código de 6 números para o e-mail cadastrado.'}
              </span>
            </p>
            {maskedEmail && (
              <p className="mt-1 font-medium text-emerald-700">
                E-mail: {maskedEmail}
              </p>
            )}
          </div>
        )}

        {view === 'dois_fatores' && (
          <p className="mt-1 text-sm text-gray-500">
            {mensagemInfo || 'Informe o código de verificação em duas etapas enviado para seu e-mail.'}
          </p>
        )}

        {mensagemErro && (
          <p
            role="alert"
            className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            <CloseCircleOutlined />
            <span>{mensagemErro}</span>
          </p>
        )}

        {view === 'cpf' && (
          <form onSubmit={handleSubmitIdentificacao} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField
              label="CPF"
              type="text"
              inputMode="numeric"
              autoComplete="username"
              placeholder="123.456.789-00"
              value={cpf}
              onChange={(event) => setCpf(maskCPF(event.target.value))}
              error={erroCpf}
            />
            <FormField
              label="Código da unidade"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={codigoUnidade}
              onChange={(event) => setCodigoUnidade(maskNumeric(event.target.value, 6))}
              error={erroUnidade}
            />
            <button
              type="submit"
              disabled={enviando || segundosRestantes > 0}
              className="mt-2 w-full rounded-lg bg-emerald-300 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enviando
                ? 'Enviando...'
                : segundosRestantes > 0
                  ? `Aguarde ${segundosRestantes}s`
                  : 'Enviar código'}
            </button>
            <Link to="/login" className="text-center text-sm text-gray-500 hover:underline">
              Voltar para o login
            </Link>
          </form>
        )}

        {view === 'codigo' && (
          <form onSubmit={handleSubmitCodigo} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField
              label="Código de verificação"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={codigo}
              onChange={(event) => setCodigo(maskNumeric(event.target.value, 6))}
              error={erroCodigo}
            />
            {!codigoExpirado && (
              <button
                type="submit"
                disabled={enviando}
                className="mt-2 w-full rounded-lg bg-emerald-300 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {enviando ? 'Validando...' : 'Confirmar código'}
              </button>
            )}
            <button
              type="button"
              onClick={pedirCodigo}
              disabled={enviando || segundosRestantes > 0}
              className="self-start text-sm font-medium text-emerald-700 hover:underline disabled:opacity-50"
            >
              {segundosRestantes > 0
                ? `Reenviar código em ${segundosRestantes}s`
                : 'Reenviar código'}
            </button>
            <button
              type="button"
              onClick={voltarParaDados}
              disabled={enviando}
              className="self-start text-sm text-gray-500 hover:underline"
            >
              Alterar CPF ou unidade
            </button>
            <Link to="/login" className="text-center text-sm text-gray-500 hover:underline">
              Voltar para o login
            </Link>
          </form>
        )}

        {view === 'dois_fatores' && (
          <form onSubmit={handleSubmit2FA} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField
              label="Código de verificação em duas etapas"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={codigo2FA}
              onChange={(event) => setCodigo2FA(maskNumeric(event.target.value, 6))}
              error={erroCodigo}
            />
            <button
              type="submit"
              disabled={enviando}
              className="mt-2 w-full rounded-lg bg-emerald-300 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enviando ? 'Validando...' : 'Entrar'}
            </button>
            <button
              type="button"
              onClick={handleReenviar2FA}
              disabled={enviando}
              className="self-start text-sm font-medium text-emerald-700 hover:underline disabled:opacity-50"
            >
              Reenviar código
            </button>
            <Link to="/login" className="text-center text-sm text-gray-500 hover:underline">
              Voltar para o login
            </Link>
          </form>
        )}

        {enviando && (
          <ValidationOverlay status="validating" validatingText={validatingText} successText="" />
        )}
      </div>
    </AuthLayout>
  );
}

export default EsqueciSenha;
