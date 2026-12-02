/**
 * Règles de contenu des annonces, partagées par le site (avertissement pendant la saisie)
 * et l'API (contrôle à la soumission).
 */

export type ContactDetailKind = "phone" | "email" | "messaging" | "link";

const AMOUNT_OR_SURFACE_AFTER = /^\s*(f\s?cfa|cfa|francs?|xof|fr\b|f\b|m2|m²|mètres?|metres?|ha\b|hectares?|km)/i;
/** Montant écrit avec séparateurs de milliers : « 25 000 000 », « 1.500.000 ». */
// En JavaScript, \s couvre aussi les espaces insécables produites par Intl (U+00A0, U+202F).
const THOUSANDS = /^\d{1,3}(?:[.\s]\d{3})+$/;
const PHONE_CANDIDATE = /(?:\+|00)?\d[\d\s.\-/()]{6,}\d/g;
const EMAIL = /[a-z0-9._%+-]+\s*(?:@|\[at\]|\(at\)|\sarobase\s)\s*[a-z0-9.-]+\s*(?:\.|\[dot\]|\sdot\s|\spoint\s)\s*[a-z]{2,}/i;
const MESSAGING =
  /\b(whats\s?app|wa\.me|watsap|telegram|t\.me\/|signal\b|messenger|m\.me\/|facebook\.com|fb\.com|instagram\.com|tiktok\.com|imo\b|viber)/i;
const LINK = /\b(https?:\/\/|www\.)\S+/i;

/**
 * RG-ANN-05 : coordonnées interdites dans le titre et la description (numéros, e-mails,
 * liens de messagerie). Renvoie les types trouvés ; une liste vide signifie « texte accepté ».
 */
export function detectContactDetails(text: string): ContactDetailKind[] {
  const found = new Set<ContactDetailKind>();
  for (const match of text.matchAll(PHONE_CANDIDATE)) {
    const raw = match[0].trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) continue;
    if (THOUSANDS.test(raw)) continue;
    const after = text.slice((match.index ?? 0) + match[0].length, (match.index ?? 0) + match[0].length + 12);
    if (AMOUNT_OR_SURFACE_AFTER.test(after)) continue;
    found.add("phone");
  }
  if (EMAIL.test(text)) found.add("email");
  if (MESSAGING.test(text)) found.add("messaging");
  if (LINK.test(text)) found.add("link");
  return [...found];
}

/** Signaux de fraude (M13) : ils alertent la modération sans rien bloquer. */
const FRAUD_PATTERNS = [
  /western\s*union/i,
  /money\s*gram/i,
  /ria\s+money/i,
  /frais\s+de\s+(dossier|visite|réservation|reservation)/i,
  /(paiement|payer|verser|envoyer|avance)\s+(\S+\s+){0,3}avant\s+(la\s+|de\s+)?visite/i,
  /avant\s+(la\s+|de\s+)?visite\s+(\S+\s+){0,3}(paiement|payer|verser|frais)/i,
  /(mobile\s*money|momo|moov\s*money|flooz)\s+(\S+\s+){0,4}avant/i,
];

export function detectFraudSignals(text: string): boolean {
  return FRAUD_PATTERNS.some((pattern) => pattern.test(text));
}

/** Adresse lisible : « appartement-3-chambres-fidjrosse-4f2a9c ». Le suffixe garantit l'unicité. */
export function listingSlug(title: string, suffix: string): string {
  const base = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return base ? `${base}-${suffix}` : suffix;
}
