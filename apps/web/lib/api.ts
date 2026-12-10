/**
 * Adresse de l'API Immobile (ex. http://localhost:4000/api/v1). Dans le navigateur, elle peut être
 * relative (« /api/v1 ») quand le site relaie l'API ; le serveur du site l'appelle alors directement
 * (API_INTERNAL_URL), car une adresse relative n'a pas de sens côté serveur.
 */
export const API_URL =
  (typeof window === "undefined" ? process.env.API_INTERNAL_URL : undefined) ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:4000/api/v1";

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  /** status 0 : l'API est injoignable (réseau, serveur arrêté). */
  | {
      ok: false;
      status: number;
      code?: string;
      issues?: { path: string; message: string }[];
      /** Corps complet de l'erreur, pour les champs propres à une route (ex. retryAfterSeconds). */
      body?: Record<string, unknown>;
    };

/** Envoie un corps JSON à l'API et renvoie un résultat typé, sans jamais lever d'exception. */
export function apiPost<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  return apiRequest<T>("POST", path, body);
}

/** Appel à l'API avec n'importe quelle méthode ; les cookies de session sont toujours envoyés. */
export type ApiMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export async function apiRequest<T>(method: ApiMethod, path: string, body?: unknown): Promise<ApiResult<T>> {
  // Un FormData (envoi de fichier) part tel quel : le navigateur fixe lui-même l'en-tête multipart.
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        accept: "application/json",
        ...(body === undefined || isForm ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      credentials: "include",
    });
  } catch {
    return { ok: false, status: 0 };
  }
  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok) return { ok: true, status: response.status, data: data as T };
  return {
    ok: false,
    status: response.status,
    code: typeof data.code === "string" ? data.code : undefined,
    issues: Array.isArray(data.issues) ? (data.issues as { path: string; message: string }[]) : undefined,
    body: data,
  };
}

/** Adresse saisie à l'inscription, gardée le temps de l'onglet pour proposer le renvoi du lien. */
const PENDING_EMAIL_KEY = "immobile.pendingEmail";

export function rememberPendingEmail(email: string) {
  try {
    sessionStorage.setItem(PENDING_EMAIL_KEY, email);
  } catch {
    // Stockage indisponible (navigation privée stricte) : l'adresse sera redemandée.
  }
}

export function readPendingEmail(): string | null {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY);
  } catch {
    return null;
  }
}

/**
 * Saisie du formulaire d'inscription (sans le mot de passe, jamais stocké), gardée le temps de
 * l'onglet : « Modifier mon adresse » rouvre le formulaire pré-rempli.
 */
const REGISTER_DRAFT_KEY = "immobile.registerDraft";

export interface RegisterDraft {
  displayName: string;
  email: string;
  locale: string;
}

export function rememberRegisterDraft(draft: RegisterDraft) {
  try {
    sessionStorage.setItem(REGISTER_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Stockage indisponible : le formulaire repartira vide.
  }
}

/** Texte brut (et non objet) : valeur stable pour useSyncExternalStore. */
export function readRegisterDraftRaw(): string | null {
  try {
    return sessionStorage.getItem(REGISTER_DRAFT_KEY);
  } catch {
    return null;
  }
}

export function parseRegisterDraft(raw: string | null): RegisterDraft | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<RegisterDraft>;
    return typeof value.email === "string" && typeof value.displayName === "string"
      ? { displayName: value.displayName, email: value.email, locale: typeof value.locale === "string" ? value.locale : "fr" }
      : null;
  } catch {
    return null;
  }
}

/** Heure du dernier renvoi du lien (même onglet) : affichée après un rechargement, sans rien renvoyer. */
const LAST_RESEND_KEY = "immobile.lastResendAt";

export function rememberResend() {
  try {
    sessionStorage.setItem(LAST_RESEND_KEY, new Date().toISOString());
  } catch {
    // Stockage indisponible : rien à afficher après rechargement.
  }
}

export function readLastResend(): string | null {
  try {
    return sessionStorage.getItem(LAST_RESEND_KEY);
  } catch {
    return null;
  }
}

/** Nouvelle inscription : l'éventuel renvoi précédent concernait une autre adresse. */
export function forgetResend() {
  try {
    sessionStorage.removeItem(LAST_RESEND_KEY);
  } catch {
    // Rien à effacer.
  }
}
