"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Mail, Lock } from "lucide-react";
import NexgenLogo from "@/components/NexgenLogo";
import { resetCosmeticThemeToBaseMode } from "@/lib/theme-client";

export default function LoginPage() {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    resetCosmeticThemeToBaseMode(setTheme);
  }, [setTheme]);

  async function prepareLegalConsent() {
    if (!acceptedTerms) {
      setError("É necessário aceitar os Termos de Uso e a Política de Privacidade");
      return false;
    }

    const response = await fetch("/api/legal/intent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acceptedTerms: true }),
    });

    if (!response.ok) {
      setError("Não foi possível preparar o aceite. Tente novamente.");
      return false;
    }

    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!(await prepareLegalConsent())) {
      setLoading(false);
      return;
    }

    const res = await signIn("credentials", {
      email,
      password,
      acceptedTerms: "true",
      callbackUrl: "/dashboard",
      redirect: false,
    });

    if (res?.error) {
      setError("Email ou senha inválidos");
      setLoading(false);
    } else {
      router.push("/dashboard");
    }
  }

  async function handleGoogleSignIn() {
    setLoading(true);
    setError("");

    if (!(await prepareLegalConsent())) {
      setLoading(false);
      return;
    }

    await signIn("google", { callbackUrl: "/dashboard" });
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <NexgenLogo className="w-16 h-16 mx-auto mb-3 drop-shadow-lg" />
          <h1 className="text-4xl font-bold gradient-text">Nexgen Tasks</h1>
          <p className="mt-2 text-[var(--subText)] font-medium">Entre na sua conta</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-full bg-red-100 px-4 py-2.5 text-sm text-red-600 text-center font-semibold">
              {error}
            </div>
          )}

          <div className="relative">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--subText)]" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full pl-12 pr-4 py-3 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] transition"
            />
          </div>

          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--subText)]" />
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha"
              className="w-full pl-12 pr-12 py-3 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--subText)]"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--subbackground)]/40 p-3">
            <input
              id="accept-terms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
              required
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
            />
            <div className="min-w-0 text-sm leading-relaxed text-[var(--subText)]">
              <label htmlFor="accept-terms" className="cursor-pointer font-medium text-[var(--text)]">
                Li e aceito os Termos de Uso e a Política de Privacidade.
              </label>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold">
                <Link href="/termos" className="text-[var(--primary)] underline-offset-2 hover:underline">
                  Ler Termos de Uso
                </Link>
                <Link href="/privacidade" className="text-[var(--primary)] underline-offset-2 hover:underline">
                  Ler Política de Privacidade
                </Link>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !acceptedTerms}
            className="w-full py-3 rounded-full font-bold text-white
              bg-gradient-to-r from-[var(--primary)] to-[var(--secondary)]
              hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50 transition-all"
          >
            {loading ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--subbackground)]" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-[var(--background)] px-3 text-[var(--subText)] font-medium">ou</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading || !acceptedTerms}
          className="flex w-full items-center justify-center gap-3 py-3 rounded-full
            bg-[var(--subbackground)] font-semibold text-[var(--text)]
            hover:-translate-y-0.5 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50 transition-all"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          Entrar com Google
        </button>

        <p className="text-center text-sm text-[var(--subText)]">
          Não tem conta?{" "}
          <Link href="/register" className="gradient-text font-bold hover:underline">
            Criar conta
          </Link>
        </p>

        <p className="text-center text-xs leading-relaxed text-[var(--subText)]">
          Ao continuar, você declara ter lido e concorda com os{" "}
          <Link
            href="/termos"
            className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            Termos de Uso
          </Link>{" "}
          e a{" "}
          <Link
            href="/privacidade"
            className="font-semibold text-[var(--primary)] underline-offset-2 hover:underline"
          >
            Política de Privacidade
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
