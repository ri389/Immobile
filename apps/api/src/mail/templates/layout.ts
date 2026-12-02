import type { Locale } from "@immobile/shared";

/** Couleurs de la charte « Terre de barre » (voir apps/web/app/globals.css). */
const COLORS = {
  clay: "#c9471d",
  ink: "#3a1d12",
  muted: "#7a5a4c",
  cream: "#fff8f1",
  line: "#f0dccb",
  white: "#ffffff",
};

const FOOTER: Record<Locale, string> = {
  fr: "Vous recevez cet e-mail car une action a été effectuée sur votre compte ImmoBile.",
  en: "You are receiving this email because of an action on your ImmoBile account.",
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface LayoutContent {
  locale: Locale;
  /** Texte d'aperçu affiché par les messageries à côté de l'objet. */
  preheader: string;
  heading: string;
  paragraphs: string[];
  button: { label: string; url: string };
  /** Textes discrets sous le bouton (validité, avertissements…). */
  notes: string[];
  /** Phrase qui introduit le lien de secours en clair, sous les notes (HTML seulement). */
  linkHint: string;
}

/**
 * Gabarit HTML commun : tableaux et styles en ligne pour rester lisible
 * dans les messageries (Gmail, Outlook) qui ignorent les feuilles de style.
 * Tous les textes reçus sont échappés ici.
 */
export function renderLayout(content: LayoutContent): string {
  const p = (text: string, color = COLORS.ink, size = 16) =>
    `<p style="margin:0 0 16px;font-size:${size}px;line-height:1.55;color:${color};">${escapeHtml(text)}</p>`;
  const url = escapeHtml(content.button.url);

  return `<!doctype html>
<html lang="${content.locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(content.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.cream};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.cream};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
<tr><td style="padding:0 8px 20px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;letter-spacing:1px;color:${COLORS.ink};">IMMOBILE</td></tr>
<tr><td style="background:${COLORS.white};border:1px solid ${COLORS.line};border-radius:16px;padding:32px;">
<h1 style="margin:0 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:${COLORS.ink};">${escapeHtml(content.heading)}</h1>
${content.paragraphs.map((text) => p(text)).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="border-radius:12px;background:${COLORS.clay};">
<a href="${url}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:${COLORS.white};text-decoration:none;border-radius:12px;">${escapeHtml(content.button.label)}</a>
</td></tr></table>
${content.notes.map((text) => p(text, COLORS.muted, 13)).join("\n")}
<p style="margin:0;font-size:13px;line-height:1.5;word-break:break-all;"><a href="${url}" style="color:${COLORS.clay};">${url}</a></p>
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:12px;line-height:1.5;color:${COLORS.muted};">${escapeHtml(FOOTER[content.locale])}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** Version texte brut, pour les messageries sans HTML et contre le filtrage anti-spam. */
export function renderText(content: LayoutContent): string {
  return [
    content.heading,
    "",
    ...content.paragraphs.flatMap((text) => [text, ""]),
    `${content.button.label} : ${content.button.url}`,
    "",
    ...content.notes.flatMap((text) => [text, ""]),
    "—",
    FOOTER[content.locale],
  ].join("\n");
}
