import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CloseCircleOutlined, MailOutlined } from '@ant-design/icons';
import AuthLayout from '../../layouts/AuthLayout/AuthLayout';
import FormField from '../../components/form/FormField/FormField';
import PasswordField from '../../components/form/PasswordField/PasswordField';
import { maskCPF, somenteDigitos } from '../../utils/masks';
import { cpfCompleto, validarSenha } from '../../utils/validators';
import {
  definirNovaSenhaRecuperacao,
  entrarSemTrocarSenhaRecuperacao,
  solicitarCodigoRecuperacao,
  validarCodigoRecuperacao,
} from '../../services/recuperacaoService';
import { useUser } from '../../hooks/useUser';

type Etapa = 'cpf' | 'codigo' | 'escolha' | 'nova_senha' | 'dois_fatores';

const MENSAGEM_CONEXAO =
  'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';

function RecuperarAcesso() {
  const [etapa, setEtapa] = useState<Etapa>('cpf');
  const [cpf, setCpf] = useState('');
  const [codigo, setCodigo] = useState('');
  const [recuperacaoToken, setRecuperacaoToken] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [codigo2FA, setCodigo2FA] = useState('');
  const [erroCampo, setErroCampo] = useState('');
  const [erroConfirmacao, setErroConfirmacao] = useState('');
  const [mensagemErro, setMensagemErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [codigoExpirado, setCodigoExpirado] = useState(false);

  const navigate = useNavigate();
  const { refreshSession, verifyTwoFactor, resendTwoFactor } = useUser();

  useEffect(() => {
    if (segundosRestantes <= 0) return;
    const timer = setTimeout(() => setSegundosRestantes(segundosRestantes - 1), 1000);
    return () => clearTimeout(timer);
  }, [segundosRestantes]);

  async function pedirCodigo(): Promise<void> {
    setEnviando(true);
    setMensagemErro('');

    try {
      const resultado = await solicitarCodigoRecuperacao(cpf);

      if (resultado.status === 'enviado') {
        setEtapa('codigo');
        setCodigo('');
        setCodigoExpirado(false);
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

  async function handleSubmitCpf(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;

    if (!cpf.trim()) {
      setErroCampo('CPF é obrigatório.');
      return;
    }
    if (!cpfCompleto(cpf)) {
      setErroCampo('Informe um CPF válido.');
      return;
    }

    setErroCampo('');
    await pedirCodigo();
  }

  async function handleSubmitCodigo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;

    if (codigo.length !== 6) {
      setErroCampo('Digite os 6 números do código.');
      return;
    }

    setErroCampo('');
    setMensagemErro('');
    setEnviando(true);

    try {
      const resultado = await validarCodigoRecuperacao(cpf, codigo);

      if (resultado.status === 'ok') {
        setRecuperacaoToken(resultado.recuperacaoToken);
        setEtapa('escolha');
      } else if (resultado.status === 'invalido') {
        setErroCampo(
          resultado.mensagem ?? 'Código inválido. Confira os números e tente de novo.',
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
    } catch {
      setMensagemErro(MENSAGEM_CONEXAO);
    } finally {
      setEnviando(false);
    }
  }

  async function handleEntrarSemTrocar() {
    if (enviando || !recuperacaoToken) return;
    setMensagemErro('');
    setEnviando(true);

    try {
      const res = await entrarSemTrocarSenhaRecuperacao(recuperacaoToken);
      if (res.requiresTwoFactor) {
        setCodigo2FA('');
        setEtapa('dois_fatores');
        return;
      }
      if (res.success) {
        await refreshSession();
        navigate(res.mustChangePassword ? '/alterar-senha' : '/home', { replace: true });
      }
    } catch (error) {
      setMensagemErro(
        error instanceof Error ? error.message : 'Não foi possível entrar na conta.',
      );
    } finally {
      setEnviando(false);
    }
  }

  async function handleSubmitNovaSenha(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando || !recuperacaoToken) return;

    const erroSenha = validarSenha(novaSenha);
    if (erroSenha) {
      setErroCampo(erroSenha);
      return;
    }
    setErroCampo('');

    if (novaSenha !== confirmacao) {
      setErroConfirmacao('A confirmação da nova senha não confere.');
      return;
    }
    setErroConfirmacao('');
    setMensagemErro('');
    setEnviando(true);

    try {
      await definirNovaSenhaRecuperacao(recuperacaoToken, novaSenha, confirmacao);
      navigate('/login', { replace: true, state: { recuperacaoSucesso: true } });
    } catch (error) {
      setMensagemErro(
        error instanceof Error ? error.message : 'Não foi possível redefinir a senha.',
      );
    } finally {
      setEnviando(false);
    }
  }

  async function handleSubmit2FA(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    if (codigo2FA.length !== 6) {
      setErroCampo('Digite os 6 números do código.');
      return;
    }
    setErroCampo('');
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

  function voltarParaCpf() {
    setEtapa('cpf');
    setCodigo('');
    setRecuperacaoToken('');
    setErroCampo('');
    setErroConfirmacao('');
    setMensagemErro('');
    setCodigoExpirado(false);
  }

  const botaoClasses =
    'mt-2 w-full rounded-lg bg-emerald-300 py-3 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <AuthLayout>
      <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
        Recuperar acesso
      </h2>

      {etapa === 'cpf' && (
        <p className="mt-1 text-sm text-gray-500">
          Informe seu CPF para receber um código de verificação.
        </p>
      )}
      {etapa === 'codigo' && (
        <p className="mt-1 flex items-start gap-2 text-sm text-gray-500">
          <MailOutlined className="mt-0.5" />
          Se houver uma conta com este CPF, enviamos um código de 6 números
          para o e-mail cadastrado.
        </p>
      )}
      {etapa === 'escolha' && (
        <p className="mt-1 text-sm text-gray-500">
          Código validado! Escolha como deseja prosseguir.
        </p>
      )}
      {etapa === 'nova_senha' && (
        <p className="mt-1 text-sm text-gray-500">
          Cadastre uma nova senha para sua conta.
        </p>
      )}
      {etapa === 'dois_fatores' && (
        <p className="mt-1 text-sm text-gray-500">
          Informe o código de verificação em duas etapas enviado para seu e-mail.
        </p>
      )}

      {mensagemErro && (
        <p
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          <CloseCircleOutlined />
          {mensagemErro}
        </p>
      )}

      {etapa === 'cpf' && (
        <form onSubmit={handleSubmitCpf} className="mt-6 flex flex-col gap-4" noValidate>
          <FormField
            label="CPF"
            type="text"
            inputMode="numeric"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(event) => setCpf(maskCPF(event.target.value))}
            error={erroCampo}
          />
          <button type="submit" disabled={enviando} className={botaoClasses}>
            {enviando ? 'Enviando...' : 'Enviar código'}
          </button>
        </form>
      )}

      {etapa === 'codigo' && (
        <form onSubmit={handleSubmitCodigo} className="mt-6 flex flex-col gap-4" noValidate>
          <FormField
            label="Código de verificação"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={codigo}
            onChange={(event) => setCodigo(somenteDigitos(event.target.value, 6))}
            error={erroCampo}
          />
          <button
            type="submit"
            disabled={enviando || codigoExpirado || codigo.length !== 6}
            className={botaoClasses}
          >
            {enviando ? 'Verificando...' : 'Confirmar código'}
          </button>
          <button
            type="button"
            onClick={pedirCodigo}
            disabled={enviando || segundosRestantes > 0}
            className="text-sm font-medium text-emerald-700 hover:underline disabled:cursor-not-allowed disabled:text-gray-400 disabled:no-underline"
          >
            {segundosRestantes > 0
              ? `Reenviar código em ${segundosRestantes}s`
              : 'Reenviar código'}
          </button>
          <button
            type="button"
            onClick={voltarParaCpf}
            className="text-sm text-gray-600 hover:underline"
          >
            Informar outro CPF
          </button>
        </form>
      )}

      {etapa === 'escolha' && (
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setErroCampo('');
              setErroConfirmacao('');
              setMensagemErro('');
              setEtapa('nova_senha');
            }}
            disabled={enviando}
            className={botaoClasses}
          >
            Cadastrar nova senha
          </button>
          <button
            type="button"
            onClick={handleEntrarSemTrocar}
            disabled={enviando}
            className="w-full rounded-lg border border-gray-300 bg-white py-3 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? 'Entrando...' : 'Entrar sem trocar a senha'}
          </button>
        </div>
      )}

      {etapa === 'nova_senha' && (
        <form onSubmit={handleSubmitNovaSenha} className="mt-6 flex flex-col gap-4" noValidate>
          <PasswordField
            label="Nova senha"
            autoComplete="new-password"
            value={novaSenha}
            onChange={(event) => setNovaSenha(event.target.value)}
            error={erroCampo}
          />
          <PasswordField
            label="Confirmar nova senha"
            autoComplete="new-password"
            value={confirmacao}
            onChange={(event) => setConfirmacao(event.target.value)}
            error={erroConfirmacao}
          />
          <button type="submit" disabled={enviando} className={botaoClasses}>
            {enviando ? 'Salvando...' : 'Salvar nova senha'}
          </button>
          <button
            type="button"
            onClick={() => setEtapa('escolha')}
            disabled={enviando}
            className="text-sm text-gray-600 hover:underline"
          >
            Voltar
          </button>
        </form>
      )}

      {etapa === 'dois_fatores' && (
        <form onSubmit={handleSubmit2FA} className="mt-6 flex flex-col gap-4" noValidate>
          <FormField
            label="Código de verificação"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            value={codigo2FA}
            onChange={(event) => setCodigo2FA(somenteDigitos(event.target.value, 6))}
            error={erroCampo}
          />
          <button type="submit" disabled={enviando} className={botaoClasses}>
            {enviando ? 'Confirmando...' : 'Confirmar código'}
          </button>
          <button
            type="button"
            onClick={async () => {
              setMensagemErro('');
              try {
                await resendTwoFactor();
              } catch (e) {
                setMensagemErro(e instanceof Error ? e.message : 'Erro ao reenviar.');
              }
            }}
            disabled={enviando}
            className="text-sm font-medium text-emerald-700 hover:underline disabled:opacity-50"
          >
            Reenviar código
          </button>
        </form>
      )}

      <p className="mt-6 text-sm text-gray-600">
        Lembrou a senha?{' '}
        <Link to="/login" className="font-medium text-emerald-700 hover:underline">
          Voltar ao login
        </Link>
      </p>
    </AuthLayout>
  );
}

export default RecuperarAcesso;
