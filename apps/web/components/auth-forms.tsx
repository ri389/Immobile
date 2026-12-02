"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { EyeIcon, EyeOffIcon, LockIcon, MailIcon, UserIcon } from "./icons";

/** Longueur minimale du mot de passe (RG-AUT-01). */
export const PASSWORD_MIN_LENGTH = 10;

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
}: {
  value?: string;
  onChange?: (value: string) => void;
  autoComplete: string;
}) {
  const t = useTranslations("Auth");
  const [visible, setVisible] = useState(false);
  return (
    <>
      <input
        name="password"
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={PASSWORD_MIN_LENGTH}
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

function DemoStatus({ show }: { show: boolean }) {
  const t = useTranslations("Auth");
  return show ? (
    <p className="form-status" role="status">
      {t("demoNotice")}
    </p>
  ) : null;
}

export function LoginForm() {
  const t = useTranslations("Login");
  const tAuth = useTranslations("Auth");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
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
          <PasswordInput autoComplete="current-password" />
        </Field>
        <label className="checkbox">
          <input type="checkbox" name="remember" defaultChecked />
          {t("remember")}
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          {t("submit")}
        </button>
        <DemoStatus show={submitted} />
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

function strengthOf(password: string): "empty" | "weak" | "ok" | "strong" {
  if (!password) return "empty";
  if (password.length < PASSWORD_MIN_LENGTH) return "weak";
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  return password.length >= 14 || variety >= 3 ? "strong" : "ok";
}

export function RegisterForm() {
  const t = useTranslations("Register");
  const tAuth = useTranslations("Auth");
  const router = useRouter();
  const locale = useLocale();
  const [language, setLanguage] = useState(locale);
  const [password, setPassword] = useState("");
  const strength = strengthOf(password);
  const languageId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Démonstration : pas encore d'appel à l'API d'inscription (M1).
    router.push("/inscription/confirmation", { locale: language === "en" ? "en" : "fr" });
  }

  return (
    <>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("subtitle")}</p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label={t("name")} icon={<UserIcon />} help={t("nameHelp")}>
          <input name="displayName" autoComplete="nickname" required maxLength={60} placeholder={t("namePlaceholder")} />
        </Field>
        <Field label={tAuth("email")} icon={<MailIcon />} help={t("emailHelp")}>
          <input name="email" type="email" autoComplete="email" required placeholder={tAuth("emailPlaceholder")} />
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
          <PasswordInput autoComplete="new-password" value={password} onChange={setPassword} />
        </Field>
        <div className="field">
          <span className="field-label" id={languageId}>
            {t("language")}
          </span>
          <div className="segmented-control" role="group" aria-labelledby={languageId}>
            {(["fr", "en"] as const).map((code) => (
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
          <input type="checkbox" name="terms" required />
          <span>
            {t.rich("terms", {
              terms: (chunks) => <span className="inline-link">{chunks}</span>,
              privacy: (chunks) => <span className="inline-link">{chunks}</span>,
            })}
          </span>
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          {t("submit")}
        </button>
      </form>
      <p className="seller-note">{t("sellerNote")}</p>
      <p className="auth-switch">
        {t("already")} <Link href="/connexion">{t("login")}</Link>
      </p>
    </>
  );
}

export function ConfirmEmailPanel() {
  const t = useTranslations("ConfirmEmail");
  const tAuth = useTranslations("Auth");
  const [resent, setResent] = useState(false);
  return (
    <>
      <span className="auth-icon" aria-hidden="true">
        <MailIcon size={28} />
      </span>
      <div className="auth-heading">
        <h1 className="serif">{t("title")}</h1>
        <p>{t("text")}</p>
      </div>
      {resent ? (
        <p className="form-status" role="status">
          {t("resent")}
        </p>
      ) : (
        <button type="button" className="btn btn-outline btn-block" onClick={() => setResent(true)}>
          {t("resend")}
        </button>
      )}
      <p className="auth-help">{t.rich("help", { fix: (chunks) => <Link href="/inscription">{chunks}</Link> })}</p>
      <p className="auth-switch">
        <Link href="/connexion">{tAuth("backToLogin")}</Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("ForgotPassword");
  const tAuth = useTranslations("Auth");
  const [email, setEmail] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmail(String(new FormData(event.currentTarget).get("email") ?? ""));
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
            <button type="submit" className="btn btn-primary btn-block">
              {t("submit")}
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
