import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  Home,
  LogIn,
  Scale,
  ShieldCheck,
} from "lucide-react";
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_DOCUMENTS,
  LEGAL_LAST_UPDATED_LABEL,
  LEGAL_SERVICE_NAME,
  type LegalDocumentId,
} from "@/lib/legal";

type LegalPageShellProps = {
  documentId: LegalDocumentId;
  title: string;
  subtitle: string;
  version: string;
  children: React.ReactNode;
};

const DOCUMENT_ICONS = {
  termos: Scale,
  privacidade: ShieldCheck,
} as const;

export default function LegalPageShell({
  documentId,
  title,
  subtitle,
  version,
  children,
}: LegalPageShellProps) {
  const DocumentIcon = DOCUMENT_ICONS[documentId];
  const otherDocument = LEGAL_DOCUMENTS.find((doc) => doc.id !== documentId);

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="border-b border-[var(--subbackground)] bg-[var(--bgcard)]">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-sm font-bold text-[var(--primary)] transition hover:bg-[var(--subbackground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            Voltar ao login
          </Link>

          <nav
            aria-label="Documentos legais"
            className="flex flex-wrap items-center gap-2 text-sm font-semibold"
          >
            {LEGAL_DOCUMENTS.map((doc) => {
              const isCurrent = doc.id === documentId;

              return (
                <Link
                  key={doc.id}
                  href={doc.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={
                    isCurrent
                      ? "rounded-full bg-[var(--subbackground)] px-3 py-1.5 text-[var(--text)]"
                      : "rounded-full px-3 py-1.5 text-[var(--subText)] transition hover:bg-[var(--subbackground)] hover:text-[var(--text)]"
                  }
                >
                  {doc.title}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-10">
        <div className="mb-6 flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--subbackground)] text-[var(--primary)]">
            <DocumentIcon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--primary)]">
              {LEGAL_SERVICE_NAME}
            </p>
            <h1 className="text-2xl font-bold text-[var(--text)] sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1 text-sm text-[var(--subText)]">{subtitle}</p>
            <p className="mt-1 text-xs text-[var(--subText)]">
              Versão {version} · Atualizado em {LEGAL_LAST_UPDATED_LABEL}
            </p>
          </div>
        </div>

        <article className="space-y-6 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5 text-sm leading-relaxed text-[var(--text)] sm:p-7">
          {children}
        </article>

        {otherDocument && (
          <aside className="mt-6 rounded-2xl border border-[var(--subbackground)] bg-[var(--bgcard)] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text)]">
              <FileText className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden />
              Leia também
            </h2>
            <p className="mt-1 text-sm text-[var(--subText)]">
              Este documento complementa a{" "}
              <Link
                href={otherDocument.href}
                className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
              >
                {otherDocument.title}
              </Link>
              .
            </p>
          </aside>
        )}

        <footer className="mt-6 flex flex-col gap-4 border-t border-[var(--subbackground)] pt-5 text-sm text-[var(--subText)] sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words">
            Dúvidas sobre este documento?{" "}
            <a
              href={`mailto:${LEGAL_CONTACT_EMAIL}`}
              className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              {LEGAL_CONTACT_EMAIL}
            </a>
          </p>

          <nav aria-label="Navegação rápida" className="flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden />
              Entrar
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
            >
              <Home className="h-4 w-4 shrink-0" aria-hidden />
              Início
            </Link>
          </nav>
        </footer>
      </main>
    </div>
  );
}
