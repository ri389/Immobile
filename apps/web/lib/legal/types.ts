/**
 * Document juridique affiché par <LegalDocument>.
 * Le texte entre crochets « [À compléter : …] » est mis en évidence à l'écran :
 * ces informations doivent être fournies par l'entreprise avant la mise en ligne.
 */
export interface LegalBlock {
  paragraphs?: string[];
  list?: string[];
  table?: { head: string[]; rows: string[][] };
}

export interface LegalSection extends LegalBlock {
  id: string;
  title: string;
  /** Sous-parties facultatives, chacune avec son propre titre. */
  parts?: (LegalBlock & { title: string })[];
}

export interface LegalDocumentContent {
  title: string;
  intro: string;
  sections: LegalSection[];
}
