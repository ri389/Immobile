import { LEGAL_DOCUMENTS_VERSION, type Locale } from "@immobile/shared";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { LegalBlock, LegalDocumentContent } from "@/lib/legal/types";
import { PageBanner } from "./page-banner";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Met en évidence les informations encore à fournir : « [À compléter : …] ». */
function withPlaceholders(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, index) =>
    part.startsWith("[") && part.endsWith("]") ? (
      <mark key={index} className="legal-todo">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function Block({ block }: { block: LegalBlock }) {
  return (
    <>
      {block.paragraphs?.map((text) => <p key={text}>{withPlaceholders(text)}</p>)}
      {block.list && (
        <ul>
          {block.list.map((text) => (
            <li key={text}>{withPlaceholders(text)}</li>
          ))}
        </ul>
      )}
      {block.table && (
        <div className="legal-table">
          <table>
            <thead>
              <tr>
                {block.table.head.map((cell) => (
                  <th key={cell} scope="col">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.table.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, index) => (
                    <td key={index}>{withPlaceholders(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Mise en page commune des conditions d'utilisation et de la politique de confidentialité. */
export function LegalDocument({ content, locale, image }: { content: LegalDocumentContent; locale: Locale; image: string }) {
  const t = useTranslations("Legal");
  const [year, month] = LEGAL_DOCUMENTS_VERSION.split("-").map(Number);
  const updated = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year!, month! - 1, 1)));

  return (
    <div className="listing-page">
      <SiteHeader />
      <main className="wrap legal">
        <PageBanner image={image} kicker={t("kicker")} title={content.title}>
          <p>{t("version", { version: LEGAL_DOCUMENTS_VERSION, date: updated })}</p>
        </PageBanner>
        <p className="notice legal-draft">{t("draft")}</p>
        <p className="legal-intro">{content.intro}</p>
        <div className="legal-layout">
          <nav className="legal-toc" aria-label={t("toc")}>
            <strong>{t("toc")}</strong>
            <ol>
              {content.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>{section.title}</a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="legal-body">
            {content.sections.map((section) => (
              <section key={section.id} id={section.id}>
                <h2 className="serif">{section.title}</h2>
                <Block block={section} />
                {section.parts?.map((part) => (
                  <div key={part.title}>
                    <h3>{part.title}</h3>
                    <Block block={part} />
                  </div>
                ))}
              </section>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
