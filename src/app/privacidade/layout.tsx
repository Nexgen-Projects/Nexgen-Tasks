import type { Metadata } from "next";
import { LEGAL_LAST_UPDATED, LEGAL_SERVICE_NAME } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description:
    "Política de Privacidade do Nexgen Tasks: dados coletados, finalidade, armazenamento, provedores como Google OAuth e direitos do titular conforme a LGPD.",
  alternates: {
    canonical: "/privacidade",
  },
  openGraph: {
    title: "Política de Privacidade | Nexgen Tasks",
    description:
      "Como o Nexgen Tasks coleta, usa, armazena e protege seus dados, com os direitos do titular previstos na LGPD.",
    type: "article",
    modifiedTime: LEGAL_LAST_UPDATED,
  },
  other: {
    "article:section": "Política de Privacidade",
    "article:published_time": LEGAL_LAST_UPDATED,
    "article:modified_time": LEGAL_LAST_UPDATED,
    "application-name": LEGAL_SERVICE_NAME,
  },
};

export default function PrivacidadeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
