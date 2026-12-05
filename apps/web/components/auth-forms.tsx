"use client";

import {
  DISPLAY_NAME_MAX_LENGTH,
  LOCALES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  forgotPasswordSchema,
  isLocale,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type Locale,
  type SessionUser,
} from "@immobile/shared";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import {
  apiPost,
  forgetResend,
  parseRegisterDraft,
  readLastResend,
  readPendingEmail,
  readRegisterDraftRaw,
  rememberPendingEmail,
  rememberRegisterDraft,
  rememberResend,
  type RegisterDraft,
} from "@/lib/api";
import { sessionEnded, signedIn } from "@/lib/session";
import { CheckIcon, EyeIcon, EyeOffIcon, LockIcon, MailIcon, UserIcon } from "./icons";

function Field({
  label,
  icon,
  help,
  children,
}: {
  label: string;
  icon: ReactNode;
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">
        {label}
      </span>
      <span className="field-input">
        {icon}
        {children}
      </span>
      {help && <span className="field-help">{help}</span>}
    </label>
  );
}

function PasswordInput({
  value,
  onChange,
  autoComplete,
  invalid = false,
  enforceMinLength = true,
  name = "password",
  placeholder,
}: {
  name?: string;
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  autoComplete: string;
  invalid?: boolean;
  /** À la connexion, la longueur n'est pas imposée : seule l'API juge le mot de passe. */
  enforceMinLength?: boolean;
}) {
  const t = useTranslations("Auth");
  const [visible, setVisible] = useState(false);
  return (
    <>
      <input
        name={name}
        placeholder={placeholder}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={enforceMinLength ? PASSWORD_MIN_LENGTH : undefined}
        maxLength={PASSWORD_MAX_LENGTH}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t("hidePassword") : t("showPassword")}
        aria-pressed={visible}
        title={visible ? t("hidePassword") : t("showPassword")}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </button>
    </>
  );
}

/** Second champ du mot de passe : signale tout de suite une différence avec le premier. */
function ConfirmPasswordField({ password, value, onChange }: { password: string; value: string; onChange: (value: string) => void }) {
  const t = useTranslations("Register");
  const mismatch = value.length > 0 && value !== password;
  const match = value.length > 0 && value === password;
  return (
    <Field
      label={t("confirmPassword")}
      icon={<LockIcon />}
      help={mismatch ? <span className="field-help-error">{t("errors.mismatch")}</span> : match ? <span className="field-help-ok">{t("match")}</span> : undefined}
    >
      <PasswordInput name="passwordConfirm" autoComplete="new-password" placeholder={t("confirmPlaceholder")} value={value} invalid={mismatch} onChange={onChange} />
    </Field>
  );
}

function strengthOf(password: string): "empty" | "weak" | "ok" | "strong" {
  if (!password) return "empty";
  if (password.length < PASSWORD_MIN_LENGTH) return "weak";
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  return password.length >= 14 || variety >= 3 ? "strong" : "ok";
}

const noSubscription = () => () => {};

type RequestState = { kind: "idle" | "sending" } | { kind: "error"; message: string };

/** Message d'erreur commun aux formulaires de compte (réseau, limitation de débit, inconnu). */
function useApiErrorMessage() {
  const t = useTranslations("Auth.errors");
  return (result: { status: number }) => {
    if (result.status === 0) return t("network");
    if (result.status === 429) return t("rateLimit");
    return t("generic");
  };
}

function ErrorStatus({ message }: { message?: string }) {
  return message ? (
    <p className="form-status form-status-error" role="alert">
      {message}
    </p>
  ) : null;
}

export function LoginForm() {
  const t = useTranslations("Login");
  const tAuth = useTranslations("Auth");
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const [state, setState] = useState<RequestState | { kind: "unverified" }>({ kind: "idle" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const form = new FormData(event.currentTarget);
    const parsed = loginSchema.safeParse({
      email: form.get("email"),
      password: form.get("password"),
      remember: form.get("remember") === "on",
    });
    if (!parsed.success) {
      setState({ kind: "error", message: t("errors.invalidCredentials") });
      return;
    }

    setState({ kind: "sending" });
    const result = await apiPost<{ user: SessionUser }>("/auth/login", parsed.data);
    if (result.ok) {
      signedIn(result.data.user);
      // Un vendeur arrive dans son espace (demandes de visite en tête) ; les autres, sur la recherche.
      const next = safeNextPath();
      router.push(next === "/" && result.data.user.roles.includes("seller") ? "/vendeur" : next);
      return;
    }
    switch (result.code) {
      case "invalid_credentials":
        setState({ kind: "error", message: t("errors.invalidCredentials") });
        break;
      case "account_locked": {
        const seconds = Number(result.body?.retryAfterSeconds) || 15 * 60;
        setState({ kind: "error", message: t("errors.locked", { minutes: Math.ceil(seconds / 60) }) });
        break;
      }
      case "email_not_verified":
        rememberPendingEmail(parsed.data.email);
        setState({ kind: "unverified" });
        break;
      case "account_suspended":
        setState({ kind: "error", message: t("errors.suspended") });
        break;
      default:
        setState({ kind: "error", message: errorMessage(result) });
    }
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label={tAuth("email")} icon={<MailIcon />}>
          <input name="email" type="email" autoComplete="email" required placeholder={tAuth("emailPlaceholder")} />
        </Field>
        <Field label={tAuth("password")} icon={<LockIcon />}>
          <PasswordInput autoComplete="current-password" enforceMinLength={false} />
        </Field>
        <label className="checkbox">
          <input type="checkbox" name="remember" defaultChecked />
          {t("remember")}
        </label>
        <ErrorStatus message={state.kind === "error" ? state.message : undefined} />
        {state.kind === "unverified" && (
          <p className="form-status form-status-error" role="alert">
            {t.rich("errors.unverified", {
              link: (chunks) => <Link href="/inscription/confirmation">{chunks}</Link>,
            })}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t("submitting") : t("submit")}
        </button>
      </form>
      <p className="auth-forgot">
        <Link href="/mot-de-passe-oublie">{t("forgot")}</Link>
      </p>
      <p className="auth-switch">
        {t("noAccount")} <Link href="/inscription">{t("create")}</Link>
      </p>
    </>
  );
}

/**
 * Page à rouvrir après la connexion (?next=/recherche), limitée aux chemins internes
 * pour qu'un lien piégé ne puisse pas renvoyer vers un autre site.
 */
function safeNextPath(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  // Le routeur ajoute lui-même la langue : on retire un éventuel préfixe /fr ou /en.
  const withoutLocale = next.replace(/^\/(fr|en)(?=\/|$)/, "");
  return withoutLocale || "/";
}

export function RegisterForm() {
  // Saisie précédente (retour depuis « Modifier mon adresse ») : lue dans le navigateur seulement.
  const draftRaw = useSyncExternalStore(noSubscription, readRegisterDraftRaw, () => null);
  return <RegisterFormFields key={draftRaw ?? "empty"} draft={parseRegisterDraft(draftRaw)} />;
}

function RegisterFormFields({ draft }: { draft: RegisterDraft | null }) {
  const t = useTranslations("Register");
  const tAuth = useTranslations("Auth");
  const errorMessage = useApiErrorMessage();
  const router = useRouter();
  const locale = useLocale();
  const [language, setLanguage] = useState<Locale>(draft && isLocale(draft.locale) ? draft.locale : isLocale(locale) ? locale : "fr");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [state, setState] = useState<RequestState>({ kind: "idle" });
  const [passwordRejected, setPasswordRejected] = useState(false);
  const strength = strengthOf(password);
  const languageId = useId();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const form = new FormData(event.currentTarget);
    const parsed = registerSchema.safeParse({
      displayName: form.get("displayName"),
      email: form.get("email"),
      password,
      locale: language,
      acceptTerms: form.get("terms") === "on",
    });
    if (!parsed.success) {
      setState({ kind: "error", message: t("errors.invalid") });
      return;
    }
    if (password !== passwordConfirm) {
      setState({ kind: "error", message: t("errors.mismatch") });
      return;
    }

    setState({ kind: "sending" });
    setPasswordRejected(false);
    const result = await apiPost("/auth/register", parsed.data);
    if (result.ok) {
      rememberPendingEmail(parsed.data.email);
      rememberRegisterDraft({ displayName: parsed.data.displayName, email: parsed.data.email, locale: parsed.data.locale });
      forgetResend();
      router.push("/inscription/confirmation", { locale: language });
      return;
    }
    if (result.code === "password_too_common") {
      setPasswordRejected(true);
      setState({ kind: "error", message: t("errors.commonPassword") });
    } else if (result.status === 400) {
      setState({ kind: "error", message: t("errors.invalid") });
    } else {
      setState({ kind: "error", message: errorMessage(result) });
    }
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </div>
      {draft && (
        <p className="form-status" role="status">
          {t("prefilled")}
        </p>
      )}
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label={t("name")} icon={<UserIcon />} help={t("nameHelp")}>
          <input
            name="displayName"
            autoComplete="nickname"
            required
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            placeholder={t("namePlaceholder")}
            defaultValue={draft?.displayName}
          />
        </Field>
        <Field label={tAuth("email")} icon={<MailIcon />} help={t("emailHelp")}>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder={tAuth("emailPlaceholder")}
            defaultValue={draft?.email}
            // Retour pour corriger l'adresse : le curseur va directement dans ce champ.
            autoFocus={Boolean(draft)}
          />
        </Field>
        <Field
          label={tAuth("password")}
          icon={<LockIcon />}
          help={
            <span className="strength" data-strength={strength}>
              <span className="strength-bar" aria-hidden="true" />
              {t(`strength.${strength}`)}
            </span>
          }
        >
          <PasswordInput
            autoComplete="new-password"
            value={password}
            invalid={passwordRejected}
            onChange={(value) => {
              setPassword(value);
              setPasswordRejected(false);
            }}
          />
        </Field>
        <ConfirmPasswordField password={password} value={passwordConfirm} onChange={setPasswordConfirm} />
        <div className="field">
          <span className="field-label" id={languageId}>
            {t("language")}
          </span>
          <div className="segmented-control" role="group" aria-labelledby={languageId}>
            {LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={language === code}
                onClick={() => setLanguage(code)}
              >
                {code === "fr" ? t("french") : t("english")}
              </button>
            ))}
          </div>
        </div>
        <label className="checkbox checkbox-small">
          <input type="checkbox" name="terms" required defaultChecked={Boolean(draft)} />
          <span>
            {t.rich("terms", {
              terms: (chunks) => (
                <Link className="inline-link" href="/cgu" target="_blank">
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link className="inline-link" href="/confidentialite" target="_blank">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>
        <ErrorStatus message={state.kind === "error" ? state.message : undefined} />
        <button type="submit" className="btn btn-primary btn-block" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t("submitting") : t("submit")}
        </button>
      </form>
      <p className="seller-note">{t("sellerNote")}</p>
      <p className="auth-switch">
        {t("already")} <Link href="/connexion">{t("login")}</Link>
      </p>
    </>
  );
}

/**
 * Renvoi du lien de confirmation. Si l'adresse saisie à l'inscription est connue
 * (même onglet), un simple bouton suffit ; sinon l'adresse est demandée.
 */

function ResendLinkForm({ variant }: { variant: "outline" | "primary" }) {
  const t = useTranslations("ConfirmEmail");
  const tAuth = useTranslations("Auth");
  const errorMessage = useApiErrorMessage();
  // Le stockage de session n'existe que dans le navigateur : null pendant le rendu serveur.
  const knownEmail = useSyncExternalStore(noSubscription, readPendingEmail, () => null);
  // Renvoi déjà fait dans cet onglet : on l'indique après un rechargement, sans rien renvoyer.
  const storedResend = useSyncExternalStore(noSubscription, readLastResend, () => null);
  const locale = useLocale();
  const [state, setState] = useState<RequestState | { kind: "sent"; at: string }>({ kind: "idle" });
  const lastResend = state.kind === "sent" ? state.at : storedResend;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const email = knownEmail ?? String(new FormData(event.currentTarget).get("email") ?? "");
    setState({ kind: "sending" });
    const result = await apiPost("/auth/resend-verification", { email });
    if (result.ok) {
      rememberPendingEmail(email.trim().toLowerCase());
      rememberResend();
      setState({ kind: "sent", at: new Date().toISOString() });
    } else {
      setState({ kind: "error", message: errorMessage(result) });
    }
  }

  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  if (state.kind === "sent") {
    return (
      <p className="form-status" role="status">
        {t("resentAt", { time: time(state.at) })}
      </p>
    );
  }
  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {lastResend && (
        <p className="form-status" role="status">
          {t("resentAt", { time: time(lastResend) })}
        </p>
      )}
      {!knownEmail && (
        <Field label={tAuth("email")} icon={<MailIcon />}>
          <input name="email" type="email" autoComplete="email" required placeholder={tAuth("emailPlaceholder")} />
        </Field>
      )}
      <ErrorStatus message={state.kind === "error" ? state.message : undefined} />
      <button type="submit" className={`btn btn-${variant} btn-block`} disabled={state.kind === "sending"}>
        {state.kind === "sending" ? t("resending") : lastResend ? t("resendAgain") : t("resend")}
      </button>
    </form>
  );
}

/** Adresse à laquelle le lien est parti, pour repérer une faute de frappe ; corrigeable en un clic. */
function SentToAddress() {
  const t = useTranslations("ConfirmEmail");
  const email = useSyncExternalStore(noSubscription, readPendingEmail, () => null);
  if (!email) return null;
  return (
    <div className="sent-to">
      <span className="sent-to-label">{t("sentTo")}</span>
      <strong className="sent-to-email">{email}</strong>
      <span className="sent-to-edit">
        {t("wrongAddress")}{" "}
        <Link href="/inscription" className="inline-link">
          {t("editAddress")}
        </Link>
      </span>
    </div>
  );
}

export function ConfirmEmailPanel() {
  const t = useTranslations("ConfirmEmail");
  const tAuth = useTranslations("Auth");
  return (
    <>
      <span className="auth-icon" aria-hidden="true">
        <MailIcon size={28} />
      </span>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("text")}</p>
      </div>
      <SentToAddress />
      <ResendLinkForm variant="outline" />
      <p className="auth-help">{t.rich("help", { fix: (chunks) => <Link href="/inscription">{chunks}</Link> })}</p>
      <p className="auth-switch">
        <Link href="/connexion">{tAuth("backToLogin")}</Link>
      </p>
    </>
  );
}

type VerifyState = "verifying" | "verified" | "invalid" | "error";

/**
 * Un jeton ne sert qu'une fois : la requête est partagée entre les montages successifs
 * du composant (mode strict de React en développement) pour n'être envoyée qu'une fois.
 */
const verifications = new Map<string, Promise<VerifyState>>();

function verifyOnce(token: string): Promise<VerifyState> {
  let pending = verifications.get(token);
  if (!pending) {
    pending = apiPost("/auth/verify-email", { token }).then((result): VerifyState => {
      if (result.ok) return "verified";
      return result.status === 400 ? "invalid" : "error";
    });
    verifications.set(token, pending);
  }
  return pending;
}

/** Page ouverte depuis le lien de l'e-mail : confirme l'adresse automatiquement. */
export function VerifyEmailPanel({ token }: { token: string | null }) {
  const t = useTranslations("VerifyEmail");
  const tAuth = useTranslations("Auth");
  const [state, setState] = useState<VerifyState>(token ? "verifying" : "invalid");

  useEffect(() => {
    if (!token) return;
    // Retire le jeton de la barre d'adresse (historique, partage d'écran, en-tête Referer).
    window.history.replaceState(window.history.state, "", window.location.pathname);
    let active = true;
    void verifyOnce(token).then((result) => {
      if (active) setState(result);
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <>
      <span className="auth-icon" aria-hidden="true">
        {state === "verified" ? <CheckIcon size={28} /> : <MailIcon size={28} />}
      </span>
      <div className="auth-heading" role="status" aria-live="polite">
        <h1 className="serif">{t(`${state}.title`)}</h1>
        <p>{t(`${state}.text`)}</p>
      </div>
      {state === "verified" && (
        <Link href="/connexion" className="btn btn-primary btn-block">
          {t("verified.cta")}
        </Link>
      )}
      {state === "invalid" && <ResendLinkForm variant="primary" />}
      {state === "error" && (
        <button type="button" className="btn btn-primary btn-block" onClick={() => window.location.reload()}>
          {t("error.cta")}
        </button>
      )}
      {state !== "verified" && (
        <p className="auth-switch">
          <Link href="/connexion">{tAuth("backToLogin")}</Link>
        </p>
      )}
    </>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("ForgotPassword");
  const tAuth = useTranslations("Auth");
  const errorMessage = useApiErrorMessage();
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<RequestState>({ kind: "idle" });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const parsed = forgotPasswordSchema.safeParse({ email: new FormData(event.currentTarget).get("email") });
    if (!parsed.success) {
      setState({ kind: "error", message: t("errors.invalidEmail") });
      return;
    }
    setState({ kind: "sending" });
    const result = await apiPost("/auth/forgot-password", parsed.data);
    if (result.ok) {
      setState({ kind: "idle" });
      setEmail(parsed.data.email);
    } else {
      setState({ kind: "error", message: errorMessage(result) });
    }
  }

  return (
    <>
      {email === null ? (
        <>
          <div className="auth-heading">
            <h1 className="serif">{t("title")}</h1>
            <p>{t("text")}</p>
          </div>
          <form className="auth-form" onSubmit={handleSubmit}>
            <Field label={tAuth("email")} icon={<MailIcon />}>
              <input name="email" type="email" autoComplete="email" required placeholder={tAuth("emailPlaceholder")} />
            </Field>
            <ErrorStatus message={state.kind === "error" ? state.message : undefined} />
            <button type="submit" className="btn btn-primary btn-block" disabled={state.kind === "sending"}>
              {state.kind === "sending" ? t("submitting") : t("submit")}
            </button>
          </form>
        </>
      ) : (
        <>
          <span className="auth-icon" aria-hidden="true">
            <MailIcon size={28} />
          </span>
          <div className="auth-heading" role="status">
            <h1 className="serif">{t("sentTitle")}</h1>
            <p>{t.rich("sentText", { email, strong: (chunks) => <strong>{chunks}</strong> })}</p>
          </div>
          <p className="auth-help">{t("sentHelp")}</p>
          <button type="button" className="btn btn-outline btn-block" onClick={() => setEmail(null)}>
            {t("other")}
          </button>
        </>
      )}
      <p className="auth-switch">
        <Link href="/connexion">{tAuth("backToLogin")}</Link>
      </p>
    </>
  );
}

type ResetState = "checking" | "form" | "invalid" | "done";

/** Vérification du lien partagée entre les montages successifs (mode strict de React). */
const resetChecks = new Map<string, Promise<boolean | null>>();

function checkResetOnce(token: string): Promise<boolean | null> {
  let pending = resetChecks.get(token);
  if (!pending) {
    pending = apiPost<{ valid: boolean }>("/auth/reset-password/check", { token }).then((result) =>
      result.ok ? result.data.valid : result.status === 400 ? false : null,
    );
    resetChecks.set(token, pending);
  }
  return pending;
}

/** Page ouverte depuis le lien de l'e-mail : choix du nouveau mot de passe. */
export function ResetPasswordPanel({ token }: { token: string | null }) {
  const t = useTranslations("ResetPassword");
  const tAuth = useTranslations("Auth");
  const tRegister = useTranslations("Register");
  const errorMessage = useApiErrorMessage();
  const [view, setView] = useState<ResetState>(token ? "checking" : "invalid");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [rejected, setRejected] = useState(false);
  const [state, setState] = useState<RequestState>({ kind: "idle" });
  const strength = strengthOf(password);

  useEffect(() => {
    if (!token) return;
    // Retire le jeton de la barre d'adresse (historique, partage d'écran, en-tête Referer).
    window.history.replaceState(window.history.state, "", window.location.pathname);
    let active = true;
    void checkResetOnce(token).then((valid) => {
      if (!active) return;
      // Serveur injoignable : on montre quand même le formulaire, l'envoi signalera l'erreur.
      setView(valid === false ? "invalid" : "form");
    });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || state.kind === "sending") return;
    const parsed = resetPasswordSchema.safeParse({ token, password });
    if (!parsed.success) {
      setState({ kind: "error", message: t("errors.tooShort") });
      return;
    }
    if (password !== passwordConfirm) {
      setState({ kind: "error", message: tRegister("errors.mismatch") });
      return;
    }
    setState({ kind: "sending" });
    setRejected(false);
    const result = await apiPost("/auth/reset-password", parsed.data);
    if (result.ok) {
      sessionEnded();
      setView("done");
      return;
    }
    if (result.code === "invalid_or_expired_token") {
      setView("invalid");
    } else if (result.code === "password_too_common") {
      setRejected(true);
      setState({ kind: "error", message: tRegister("errors.commonPassword") });
    } else {
      setState({ kind: "error", message: errorMessage(result) });
    }
  }

  if (view === "checking") {
    return (
      <div className="auth-heading" role="status" aria-live="polite">
        <h1 className="serif">{t("checkingTitle")}</h1>
      </div>
    );
  }

  if (view === "invalid") {
    return (
      <>
        <span className="auth-icon" aria-hidden="true">
          <LockIcon size={28} />
        </span>
        <div className="auth-heading" role="status">
          <h1 className="serif">{t("invalidTitle")}</h1>
          <p>{t("invalidText")}</p>
        </div>
        <Link href="/mot-de-passe-oublie" className="btn btn-primary btn-block">
          {t("requestNew")}
        </Link>
        <p className="auth-switch">
          <Link href="/connexion">{tAuth("backToLogin")}</Link>
        </p>
      </>
    );
  }

  if (view === "done") {
    return (
      <>
        <span className="auth-icon" aria-hidden="true">
          <CheckIcon size={28} />
        </span>
        <div className="auth-heading" role="status">
          <h1 className="serif">{t("doneTitle")}</h1>
          <p>{t("doneText")}</p>
        </div>
        <Link href="/connexion" className="btn btn-primary btn-block">
          {t("doneCta")}
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("text")}</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field
          label={t("newPassword")}
          icon={<LockIcon />}
          help={
            <span className="strength" data-strength={strength}>
              <span className="strength-bar" aria-hidden="true" />
              {tRegister(`strength.${strength}`)}
            </span>
          }
        >
          <PasswordInput
            autoComplete="new-password"
            value={password}
            invalid={rejected}
            onChange={(value) => {
              setPassword(value);
              setRejected(false);
            }}
          />
        </Field>
        <ConfirmPasswordField password={password} value={passwordConfirm} onChange={setPasswordConfirm} />
        <ErrorStatus message={state.kind === "error" ? state.message : undefined} />
        <button type="submit" className="btn btn-primary btn-block" disabled={state.kind === "sending"}>
          {state.kind === "sending" ? t("submitting") : t("submit")}
        </button>
      </form>
      <p className="auth-help">{t("signOutNotice")}</p>
    </>
  );
}
