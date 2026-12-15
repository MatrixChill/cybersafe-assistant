import { useAppLanguage } from "../contexts/AppLanguageContext";
import { useRef, useState } from "react";
import { isValidEmailFormat, languageText, type AppLanguage } from "@cybersafe/shared-types";
import { useAuth, type CampoDeErro } from "../contexts/AuthContext";
import type { AccountType } from "../lib/featureControl";
import {
  Shield, Mail, Lock, Eye, EyeOff, Loader2, ArrowRight,
  User, Building2, Users, Check, Info, CircleAlert,
} from "lucide-react";

interface RegisterPageProps {
  onSwitchToLogin: () => void;
  onUseLocal?: () => void;
  onAuthenticated?: () => void;
}

export interface DadosDeRegisto {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  accountType: AccountType | null;
  companyName: string;
}

/** Ordem fixa: é a ordem em que os campos aparecem no formulário, e por isso a
    ordem em que o foco deve cair. Não é ordem de severidade inventada. */
const ORDEM_CAMPOS: CampoDeErro[] = ["name", "email", "password", "company", "type", "geral"];

/**
 * Validação do registo, pura e exportada para se poder testar sem DOM nem rede.
 * O sitio certo seria um módulo próprio, mas criar ficheiro novo está fora do
 * scope desta lane.
 *
 * Duas regras que não são gosto:
 *  - **todos** os campos inválidos de uma vez, não o primeiro: uma pessoa com o
 *    email e a palavra-passe ambos errados não pode ter de submeter duas vezes
 *    para descobrir a segunda;
 *  - as condições são as **da API** (campos obrigatórios, email com
 *    `isValidEmailFormat` — o helper partilhado da @cybersafe/shared-types,
 *    o mesmo que a API usa desde 16/10/2026 —, palavra-passe com 6, empresa
 *    com nome), para o ecrã não recusar o que o servidor aceitaria, nem
 *    aceitar o que ele havia de recusar.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function validarRegisto(dados: DadosDeRegisto, language: AppLanguage = "pt-PT"): Partial<Record<CampoDeErro, string>> {
  const erros: Partial<Record<CampoDeErro, string>> = {};
  const text = (pt: string, en: string) => languageText(language, pt, en);

  if (!dados.name.trim()) {
    erros.name = text("Indica o nome que queres ver na conta.", "Enter the name you want to use on the account.");
  }

  const email = dados.email.trim();
  if (!email) {
    erros.email = text("O email é obrigatório: é com ele que inicias sessão.", "Enter the email address you will use to sign in.");
  } else if (!isValidEmailFormat(email)) {
    erros.email = text("O formato do email não é válido.", "Enter a valid email address.");
  }

  if (!dados.password) {
    erros.password = text("A palavra-passe é obrigatória.", "Enter a password.");
  } else if (dados.password.length < 6) {
    erros.password = text("A palavra-passe tem de ter pelo menos 6 caracteres.", "The password must contain at least 6 characters.");
  }

  if (dados.confirmPassword !== dados.password) {
    const mismatch = text("As duas palavras-passe não coincidem.", "The passwords do not match.");
    erros.password = erros.password
      ? `${erros.password} ${mismatch}`
      : mismatch;
  }

  if (!dados.accountType) {
    erros.type = text("Escolhe o tipo de conta.", "Choose an account type.");
  } else if (dados.accountType === "business" && !dados.companyName.trim()) {
    erros.company = text("O nome da empresa é obrigatório numa conta de empresa.", "A company name is required for a business account.");
  }

  return erros;
}

/** O primeiro campo inválido, na ordem do formulário. É daqui que vem o foco. */
// eslint-disable-next-line react-refresh/only-export-components
export function primeiroCampoInvalido(erros: Partial<Record<CampoDeErro, string>>): CampoDeErro | null {
  return ORDEM_CAMPOS.find((campo) => Boolean(erros[campo])) ?? null;
}

/**
 * O id do campo e o id da mensagem de erro desse campo. Um `aria-describedby`
 * que aponta para um id que não existe no DOM não é acessibilidade: é um
 * atributo decorativo. Vive num par de funções para o markup do `<input>`, do
 * `<label for>` e do `<p id>` não poderem divergir.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function idDoCampo(campo: CampoDeErro): string | null {
  switch (campo) {
    case "name": return "register-name";
    case "email": return "register-email";
    case "password": return "register-password";
    case "company": return "register-company";
    default: return null;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export function idDoErro(campo: CampoDeErro): string | null {
  const base = idDoCampo(campo);
  return base ? `${base}-erro` : null;
}

/**
 * Os atributos de um campo com o erro atual. Sem erro, nada é afirmado — um
 * `aria-invalid="false"` permanente é ruído. A borda vermelha não é decoração:
 * é o par do texto, para quem não lê a cor poder chegar à mesma conclusão pelo
 * `aria-describedby`.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function atributosDeCampo(
  campo: CampoDeErro,
  erros: Partial<Record<CampoDeErro, string>>,
): { "aria-invalid"?: true; "aria-describedby"?: string; style?: { borderColor: string } } {
  if (!erros[campo]) return {};
  const alvo = idDoErro(campo);
  return {
    "aria-invalid": true,
    ...(alvo ? { "aria-describedby": alvo } : {}),
    // Token do sistema de design (aresta do estado crítico), não um hex solto.
    style: { borderColor: "var(--state-crit-edge)" },
  };
}

/**
 * Revalidação ao corrigir: depois do primeiro submit, cada tecla volta a
 * computar o formulário inteiro. Não é «esconder erros» nem «mostrar tudo
 * enquanto se escreve pela primeira vez» — é a mesma regra de sempre a ser
 * reavaliada, portanto um erro novo que apareça pelo meio também aparece no
 * ecrã, e um corrigido desaparece sem ter de voltar a carregar no submit.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function revalidarAoEditar(
  dados: DadosDeRegisto,
  jaSubmetido: boolean,
  language: AppLanguage = "pt-PT",
): Partial<Record<CampoDeErro, string>> {
  return jaSubmetido ? validarRegisto(dados, language) : {};
}

/** A linha de erro de um campo: ícone + texto + id, anunciada. Exportada para
 *  o teste a poder renderizar isolada (o estado do formulário não é acessível
 *  de fora). */
export function MensagemDeErro({ campo, erros }: { campo: CampoDeErro; erros: Partial<Record<CampoDeErro, string>> }) {
  const texto = erros[campo];
  const id = idDoErro(campo);
  if (!texto || !id) return null;
  return (
    <p id={id} role="alert" className="mt-1 flex items-start gap-1.5 text-sm font-medium" style={{ color: "var(--cyber-red-text)" }}>
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{texto}</span>
    </p>
  );
}

export default function RegisterPage({ onSwitchToLogin, onUseLocal, onAuthenticated }: RegisterPageProps) {
  const { language, text } = useAppLanguage();
  const { register } = useAuth();
  // Pessoal é o estado por defeito: uma conta de uso individual é o que este
  // produto é para quem o instala numa máquina. Antes começava em `null`, e o
  // primeiro ecrã era um formulário com o botão morto e nenhuma explicação.
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [accountType, setAccountType] = useState<AccountType>("personal");
  const [companyName, setCompanyName] = useState("");
  const [companySize, setCompanySize] = useState("");
  const [erros, setErros] = useState<Partial<Record<CampoDeErro, string>>>({});
  /**
   * Erro por campo vindo do servidor (email ocupado, palavra-passe recusada).
   * Vive separado dos erros de validação porque tem outra vida: uma tecla no
   * campo a que pertence apaga-o — a resposta antiga falava do valor antigo.
   */
  const [errosServico, setErrosServico] = useState<Partial<Record<CampoDeErro, string>>>({});
  /** Depois do primeiro submit, o formulário volta a computar-se a cada tecla. */
  const [jaSubmetido, setJaSubmetido] = useState(false);
  const [erroDeServico, setErroDeServico] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const camposRef = useRef<Partial<Record<CampoDeErro, HTMLElement | null>>>({});

  /** O que o ecrã mostra: validação em baixo, resposta do servidor por cima. */
  const errosVisiveis: Partial<Record<CampoDeErro, string>> = { ...erros, ...errosServico };

  /**
   * Escrever num campo faz duas coisas: guardar o valor e revalidar o
   * formulário *inteiro* — não só o campo tocado. Corrigir o email tira o erro
   * do email; partir a confirmação da palavra-passe mostra-o na confirmação sem
   * ter de carregar outra vez no submit. A revalidação só depois do primeiro
   * submit, porque «ainda não tentei nada» não é um formulário inválido.
   */
  function mudar(novos: Partial<DadosDeRegisto>) {
    const dados: DadosDeRegisto = {
      name, email, password, confirmPassword, accountType, companyName, ...novos,
    };
    if ("name" in novos) setName(dados.name);
    if ("email" in novos) setEmail(dados.email);
    if ("password" in novos) setPassword(dados.password);
    if ("confirmPassword" in novos) setConfirmPassword(dados.confirmPassword);
    if ("companyName" in novos) setCompanyName(dados.companyName);
    if (jaSubmetido) setErros(revalidarAoEditar(dados, true, language));
    // A resposta do servidor falava do valor anterior deste campo: ao escrever
    // nele, a resposta antiga deixa de ser verdade.
    const CORPO_para_CAMPO: Partial<Record<keyof DadosDeRegisto, CampoDeErro>> = {
      name: "name", email: "email", password: "password",
      confirmPassword: "password", companyName: "company",
    };
    const tocados = (Object.keys(novos) as (keyof DadosDeRegisto)[])
      .map((chave) => CORPO_para_CAMPO[chave])
      .filter((campo): campo is CampoDeErro => Boolean(campo));
    if (tocados.length > 0) {
      setErrosServico((atuais) => {
        const proximo = { ...atuais };
        for (const campo of tocados) delete proximo[campo];
        return Object.keys(proximo).length === Object.keys(atuais).length ? atuais : proximo;
      });
    }
  }

  function registarCampo(campo: CampoDeErro) {
    return (elemento: HTMLElement | null) => { camposRef.current[campo] = elemento; };
  }

  /** Escolher o tipo limpa apenas a queixa do tipo: as queixas dos outros campos
      são verdade independentemente do que se acabou de escolher. */
  function escolherTipo(tipo: AccountType) {
    setAccountType(tipo);
    setErros((atuais) => {
      if (!atuais.type) return atuais;
      const proximos = { ...atuais };
      delete proximos.type;
      return proximos;
    });
  }

  function focarPrimeiroInvalido(errosAtuais: Partial<Record<CampoDeErro, string>>) {
    const alvo = primeiroCampoInvalido(errosAtuais);
    if (!alvo) return;
    (camposRef.current[alvo] as HTMLElement | null)?.focus();
  }

  const passwordStrength = (() => {
    if (!password) return { level: 0, label: "", color: "" };
    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 10) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    if (score <= 1) return { level: 1, label: text("Fraca", "Weak"), color: "bg-cyber-red/70" };
    if (score <= 2) return { level: 2, label: text("Razoável", "Fair"), color: "bg-cyber-yellow/70" };
    if (score <= 3) return { level: 3, label: text("Boa", "Good"), color: "bg-cyber-cyan/70" };
    return { level: 4, label: text("Forte", "Strong"), color: "bg-cyber-green/70" };
  })();

  const numeroDeErros = Object.keys(errosVisiveis).length;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErroDeServico(null);
    setJaSubmetido(true);
    // Uma resposta nova apaga a anterior: o «já existe um conta com este email»
    // refere-se ao valor do pedido anterior, não ao que está a ser escrito.
    setErrosServico({});

    const novosErros = validarRegisto({
      name, email, password, confirmPassword, accountType, companyName,
    }, language);
    setErros(novosErros);
    if (primeiroCampoInvalido(novosErros)) {
      focarPrimeiroInvalido(novosErros);
      return;
    }

    setIsLoading(true);
    const result = await register({
      name: name.trim(),
      email: email.trim(),
      password,
      type: accountType ?? "personal",
      company: accountType === "business"
        ? { name: companyName.trim(), size: companySize || undefined }
        : undefined,
    }, language);
    setIsLoading(false);
    if (result.success) onAuthenticated?.();

    if (!result.success) {
      // A falha da API vai para o campo a que pertence (email ocupado → email),
      // e o que não tem campo fica na faixa de estado. Nunca se repete a
      // palavra-passe, nem se ecoa o `error` do servidor.
      const campo = result.campo && result.campo !== "geral" ? result.campo : null;
      if (campo && result.error) {
        const noCampo = { ...erros, [campo]: result.error };
        setErrosServico({ [campo]: result.error });
        focarPrimeiroInvalido(noCampo);
      } else {
        setErroDeServico(result.error ?? text("Não foi possível criar a conta.", "Could not create the account."));
      }
    }
  }

  return (
    <div className="auth-page" lang={language}>
      <div className="auth-bg-gradient" />
      <div className="auth-bg-orb auth-bg-orb-1" />
      <div className="auth-bg-orb auth-bg-orb-2" />
      <div className="auth-bg-orb auth-bg-orb-3" />
      <div className="auth-grid-overlay" />

      {/* Entrada em CSS, como no Painel e na Otimizar: `framer-motion` não cai
          com `prefers-reduced-motion`, e o contrato de movimento do produto é
          este (ver r6-l1-otimizar-visual). */}
      <div className="auth-card auth-card-register animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="auth-card-header">
          <div className="auth-logo">
            <div className="auth-logo-icon">
              <Shield className="w-8 h-8 text-primary" />
              <div className="auth-logo-pulse" />
            </div>
          </div>

          <div>
            <h1 className="auth-title">{text("Criar conta", "Create an account")}</h1>
            <p className="auth-subtitle">
              {text("Uma conta pessoal para esta máquina, ou uma conta de empresa. ", "Set up a personal account for this device or a business account. ")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="auth-form" noValidate aria-busy={isLoading}>
          {/* Estado do formulário em vez de um texto solto: diz quantos campos
              faltam e o que aconteceu ao pedido, e é anunciado. */}
          <div role="status" aria-live="polite">
          {(isLoading || Boolean(erroDeServico?.trim()) || numeroDeErros > 0) && (
          <div className="auth-error">
            {isLoading && <span>{text("A criar a conta…", "Creating your account…")}</span>}
            {!isLoading && erroDeServico && <span>{erroDeServico}</span>}
            {!isLoading && !erroDeServico && numeroDeErros > 0 && (
              <span>
                {numeroDeErros === 1
                  ? text("1 campo precisa de atenção — está assinalado em baixo.", "One field needs attention. It is marked below.")
                  : text(`${numeroDeErros} campos precisam de atenção — estão assinalados em baixo.`, `${numeroDeErros} fields need attention. They are marked below.`)}
              </span>
            )}
          </div>

          )}
          </div>

          {/* Tipo de conta */}
          <div className="auth-field">
            <span className="auth-label" id="register-type-label">{text("Tipo de conta", "Account type")}</span>
            <div
                className="auth-type-grid"
                role="group"
                aria-labelledby="register-type-label"
                aria-describedby={errosVisiveis.type ? "register-type-erro" : undefined}
              >
              <button
                ref={registarCampo("type")}
                type="button"
                onClick={() => escolherTipo("personal")}
                aria-pressed={accountType === "personal"}
                className={`auth-type-card ${accountType === "personal" ? "auth-type-card-active" : ""}`}
              >
                <div className="auth-type-card-icon">
                  <User className="w-6 h-6" />
                </div>
                <div className="auth-type-card-content">
                  <span className="auth-type-card-title">{text("Pessoal", "Personal")}</span>
                  <span className="auth-type-card-desc">{text("Uso individual", "Individual use")}</span>
                </div>
                {accountType === "personal" && (
                  <div className="auth-type-card-check">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </button>

              <button
                type="button"
                onClick={() => escolherTipo("business")}
                aria-pressed={accountType === "business"}
                className={`auth-type-card ${accountType === "business" ? "auth-type-card-active auth-type-card-business" : ""}`}
              >
                <div className="auth-type-card-icon">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="auth-type-card-content">
                  <span className="auth-type-card-title">{text("Empresa", "Business")}</span>
                  <span className="auth-type-card-desc">{text("Abre o Centro de Segurança de Empresa", "Opens the Business Security Center")}</span>
                </div>
                {accountType === "business" && (
                  <div className="auth-type-card-check">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </button>
            </div>
            {errosVisiveis.type && (
              <p id="register-type-erro" role="alert" className="mt-1 flex items-start gap-1.5 text-sm font-medium" style={{ color: "var(--cyber-red-text)" }}>
                <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <span>{errosVisiveis.type}</span>
              </p>
            )}
          </div>

          {/* O que o registo é, dito uma vez: não há aqui plano a escolher. */}
          <div className="auth-field">
            <div className="mt-1 flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-3">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <p className="row-note">
                {text("Contas novas nascem sempre no plano ", "New accounts start on the ")}<b className="font-semibold">Free</b>{text(" e o registo é gratuito: esta app não tem pagamentos, checkout nem subscrições. O plano de uma conta é atribuído por quem administra o produto — contas a que já foi atribuído ", " plan and registration is free. The app has no checkout, paid plans or subscriptions. The product administrator assigns plans. Accounts with ")}<b className="font-semibold">Pro</b>{text(" ou ", " or ")}<b className="font-semibold">Premium</b>{text(" continuam a ter o que têm, e entram normalmente. ", " keep their existing access and sign in as usual. ")}
              </p>
            </div>
          </div>

          {/* Nome */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-name">{text("Nome", "Name")}</label>
            <div className="auth-input-wrapper">
              <User className="auth-input-icon" />
              <input
                id="register-name"
                ref={registarCampo("name")}
                type="text"
                placeholder={text("O teu nome", "Your name")}
                value={name}
                onChange={(e) => mudar({ name: e.target.value })}
                className="auth-input"
                autoComplete="name"
                required
                {...atributosDeCampo("name", errosVisiveis)}
              />
            </div>
            <MensagemDeErro campo="name" erros={errosVisiveis} />
          </div>

          {/* Email */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-email">Email</label>
            <div className="auth-input-wrapper">
              <Mail className="auth-input-icon" />
              <input
                id="register-email"
                ref={registarCampo("email")}
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => mudar({ email: e.target.value })}
                className="auth-input"
                autoComplete="email"
                required
                {...atributosDeCampo("email", errosVisiveis)}
              />
            </div>
            <MensagemDeErro campo="email" erros={errosVisiveis} />
          </div>

          {/* Palavra-passe */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-password">{text("Palavra-passe", "Password")}</label>
            <div className="auth-input-wrapper">
              <Lock className="auth-input-icon" />
              <input
                id="register-password"
                ref={registarCampo("password")}
                type={showPassword ? "text" : "password"}
                placeholder={text("Mínimo 6 caracteres", "At least 6 characters")}
                value={password}
                onChange={(e) => mudar({ password: e.target.value })}
                className="auth-input"
                autoComplete="new-password"
                required
                {...atributosDeCampo("password", errosVisiveis)}
                aria-describedby={errosVisiveis.password ? "register-password-erro" : "register-password-dica"}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="auth-input-action"
                aria-label={showPassword ? text("Esconder a palavra-passe", "Hide password") : text("Mostrar a palavra-passe", "Show password")}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {password && !errosVisiveis.password && (
              <div className="auth-password-strength">
                <div className="auth-strength-bar">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className={`auth-strength-segment ${i <= passwordStrength.level ? passwordStrength.color : "bg-muted"}`} />
                  ))}
                </div>
                <span className="auth-strength-label">{passwordStrength.label}</span>
              </div>
            )}
            {errosVisiveis.password
              ? <MensagemDeErro campo="password" erros={errosVisiveis} />
              : <p id="register-password-dica" className="row-note mt-1">{text("Pelo menos 6 caracteres.", "At least 6 characters.")}</p>}
          </div>

          {/* Confirmar palavra-passe */}
          <div className="auth-field">
            <label className="auth-label" htmlFor="register-confirm-password">{text("Confirmar palavra-passe", "Confirm password")}</label>
            <div className="auth-input-wrapper">
              <Lock className="auth-input-icon" />
              <input
                id="register-confirm-password"
                type={showPassword ? "text" : "password"}
                placeholder={text("Repete a palavra-passe", "Repeat the password")}
                value={confirmPassword}
                onChange={(e) => mudar({ confirmPassword: e.target.value })}
                className="auth-input"
                autoComplete="new-password"
                required
                {...atributosDeCampo("password", errosVisiveis)}
              />
              {confirmPassword && password === confirmPassword && <Check className="w-4 h-4 text-cyber-green mr-3" aria-hidden />}
            </div>
          </div>

          {/* Campos de empresa */}
          {accountType === "business" && (
            <div className="auth-business-fields">
              <div className="auth-business-divider">
                <Building2 className="w-4 h-4 text-primary" aria-hidden />
                <span>{text("Dados da empresa", "Company details")}</span>
              </div>
              <div className="auth-field">
                <label className="auth-label" htmlFor="register-company">{text("Nome da empresa", "Company name")}</label>
                <div className="auth-input-wrapper">
                  <Building2 className="auth-input-icon" />
                  <input
                    id="register-company"
                    ref={registarCampo("company")}
                    type="text"
                    placeholder={text("Nome real da empresa", "Company name")}
                    value={companyName}
                    onChange={(e) => mudar({ companyName: e.target.value })}
                    className="auth-input"
                    required
                    {...atributosDeCampo("company", errosVisiveis)}
                  />
                </div>
                <MensagemDeErro campo="company" erros={errosVisiveis} />
              </div>
              <div className="auth-field">
                <label className="auth-label" htmlFor="register-company-size">{text("Nº de colaboradores (opcional)", "Number of employees (optional)")}</label>
                <div className="auth-input-wrapper">
                  <Users className="auth-input-icon" />
                  <select id="register-company-size" value={companySize} onChange={(e) => setCompanySize(e.target.value)} className="auth-input auth-select">
                    <option value="">{text("Selecionar…", "Select…")}</option>
                    <option value="1-10">1-10</option>
                    <option value="11-50">11-50</option>
                    <option value="51-200">51-200</option>
                    <option value="201-500">201-500</option>
                    <option value="500+">500+</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Nunca desativado em silêncio: ou está a trabalhar e di-lo, ou está
              pronto e submete (a validação trata do resto). */}
          <button type="submit" disabled={isLoading} className="auth-submit">
            {isLoading
              ? <><Loader2 className="w-5 h-5 animate-spin" />{text(" A criar a conta…", " Creating your account…")}</>
              : <>{text("Criar conta ", "Create an account ")}<ArrowRight className="w-4 h-4" /></>}
          </button>
        </form>

        <div className="auth-footer">
          <span>{text("Já tens uma conta?", "Already have an account?")}</span>
          <button onClick={onSwitchToLogin} className="auth-link">{text("Iniciar sessão", "Sign in")}</button>
        </div>
        {onUseLocal && <button type="button" disabled={isLoading} onClick={onUseLocal} className="auth-link">{text("Continuar sem conta", "Continue without an account")}</button>}
        <div className="auth-card-line" />
      </div>

      <div className="auth-branding">
        <Shield className="w-3.5 h-3.5 text-primary/50" aria-hidden />
        <span>{text("Proteção local — o estado real aparece no Painel", "Local protection — see the current status on the Dashboard")}</span>
      </div>
    </div>
  );
}
