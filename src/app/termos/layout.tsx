import type { Metadata } from "next";
import { LEGAL_LAST_UPDATED, LEGAL_SERVICE_NAME } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Termos de Uso",
  description:
    "Termos de Uso do Nexgen Tasks: regras de conta, uso aceitável, natureza virtual das moedas internas e disponibilidade do serviço.",
  alternates: {
    canonical: "/termos",
  },
  openGraph: {
    title: "Termos de Uso | Nexgen Tasks",
    description:
      "Regras de conta, uso aceitável e natureza exclusivamente virtual das moedas internas do Nexgen Tasks.",
    type: "article",
    modifiedTime: LEGAL_LAST_UPDATED,
  },
  other: {
    "article:section": "Termos de Uso",
    "article:published_time": LEGAL_LAST_UPDATED,
    "article:modified_time": LEGAL_LAST_UPDATED,
    "application-name": LEGAL_SERVICE_NAME,
  },
};

export default function TermosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
