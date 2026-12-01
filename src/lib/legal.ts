/**
 * src/lib/legal.ts
 *
 * Fonte única dos documentos legais do Nexgen Tasks.
 * As versões aqui definidas são exibidas nas páginas públicas e gravadas
 * no aceite do usuário (`usuario.terms_version`).
 *
 * Ao alterar o conteúdo de um documento, incremente a versão correspondente
 * para que novos aceites fiquem rastreáveis.
 */

export const LEGAL_SERVICE_NAME = "Nexgen Tasks";

/** Canal de contato exibido nas páginas públicas (definido, sem valores provisórios). */
export const LEGAL_CONTACT_EMAIL = "contato@enzovalencuela.com";

/** Versão vigente dos Termos de Uso. */
export const TERMS_VERSION = "1.0";

/** Versão vigente da Política de Privacidade. */
export const PRIVACY_VERSION = "1.0";

/** Data da última atualização no formato ISO (dados estruturados). */
export const LEGAL_LAST_UPDATED = "2026-11-30";

/** Data da última atualização legível em pt-BR. */
export const LEGAL_LAST_UPDATED_LABEL = "30 de novembro de 2026";

export type LegalDocumentId = "termos" | "privacidade";

export type LegalDocumentLink = {
  id: LegalDocumentId;
  title: string;
  href: string;
  version: string;
};

export const LEGAL_DOCUMENTS: readonly LegalDocumentLink[] = [
  {
    id: "termos",
    title: "Termos de Uso",
    href: "/termos",
    version: TERMS_VERSION,
  },
  {
    id: "privacidade",
    title: "Política de Privacidade",
    href: "/privacidade",
    version: PRIVACY_VERSION,
  },
];

export function getLegalDocument(id: LegalDocumentId): LegalDocumentLink {
  const document = LEGAL_DOCUMENTS.find((item) => item.id === id);

  if (!document) {
    throw new Error(`Documento legal desconhecido: ${id}`);
  }

  return document;
}
