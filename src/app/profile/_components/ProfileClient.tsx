"use client";

import { useState } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { ArrowRight, FileText, Lock, LogOut, ShieldCheck, Trash2, Users } from "lucide-react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import ConfirmModal from "@/components/ConfirmModal";
import ProfileShowcase, {
  type ProfileShowcaseUser,
} from "@/components/profile/ProfileShowcase";
import type {
  FeaturedAchievement,
  ProfileShowcaseStats,
} from "@/lib/profile-showcase";
import { resetCosmeticThemeToBaseMode } from "@/lib/theme-client";
import type { ThemeCatalogEntry } from "@/lib/themes";

type ProfileClientProps = {
  user: ProfileShowcaseUser;
  theme: ThemeCatalogEntry;
  stats: ProfileShowcaseStats;
  achievements: FeaturedAchievement[];
  timeZone: string;
  memberSince: string | null;
  friendsSummary: { friends: number; incoming: number };
};

export default function ProfileClient({
  user,
  theme,
  stats,
  achievements,
  timeZone,
  memberSince,
  friendsSummary,
}: ProfileClientProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { setTheme } = useTheme();

  const isCredentialsUser = Boolean(user.isCredentials);

  function handleSignOut() {
    resetCosmeticThemeToBaseMode(setTheme);
    void signOut({ callbackUrl: "/login" });
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não coincidem");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Nova senha deve ter no mínimo 6 caracteres");
      return;
    }

    setChangingPassword(true);
    const res = await fetch("/api/user/change-password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });

    const data = await res.json();
    setChangingPassword(false);

    if (!res.ok) {
      toast.error(data.error);
    } else {
      toast.success("Senha alterada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    const res = await fetch("/api/user/delete", { method: "DELETE" });

    if (res.ok) {
      handleSignOut();
    } else {
      toast.error("Erro ao deletar conta");
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />

      <main className="flex flex-col gap-6 mx-auto max-w-[1600px] px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
        <h1 className="text-3xl font-bold gradient-text mb-2">Meu Perfil</h1>

        <ProfileShowcase
          user={user}
          theme={theme}
          stats={stats}
          achievements={achievements}
          timeZone={timeZone}
          memberSince={memberSince}
          isOwner
        />

        <section className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
                <Users
                  className="w-5 h-5 shrink-0 text-[var(--primary)]"
                  aria-hidden
                />
                Amigos
              </h3>
              <p className="mt-1 text-sm text-[var(--subText)]">
                {friendsSummary.friends === 0
                  ? "Você ainda não tem amigos por aqui."
                  : `${friendsSummary.friends} ${
                      friendsSummary.friends === 1 ? "amigo" : "amigos"
                    } na sua rede.`}
                {friendsSummary.incoming > 0 &&
                  ` ${friendsSummary.incoming} ${
                    friendsSummary.incoming === 1
                      ? "solicitação pendente"
                      : "solicitações pendentes"
                  }.`}
              </p>
            </div>

            <Link
              href="/friends"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full bg-[var(--button)] px-4 py-2 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              {friendsSummary.incoming > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--background)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text)] tabular-nums">
                  {friendsSummary.incoming}
                </span>
              )}
              Gerenciar amigos
              <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
            </Link>
          </div>
        </section>

        <section className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--text)]">
            <ShieldCheck
              className="w-5 h-5 shrink-0 text-[var(--primary)]"
              aria-hidden
            />
            Privacidade e Termos
          </h3>
          <p className="mt-1 text-sm text-[var(--subText)]">
            Consulte os documentos que regem o uso do Nexgen Tasks e o tratamento
            dos seus dados pessoais.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              href="/termos"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--subbackground)] px-4 py-2 text-sm font-bold text-[var(--text)] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <FileText className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden />
              Termos de Uso
            </Link>
            <Link
              href="/privacidade"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--subbackground)] bg-[var(--subbackground)] px-4 py-2 text-sm font-bold text-[var(--text)] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/45"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden />
              Política de Privacidade
            </Link>
          </div>
          <p className="mt-3 text-xs text-[var(--subText)]">
            A exclusão da conta está disponível na Zona de Perigo, abaixo.
          </p>
        </section>

        {isCredentialsUser && (
          <div className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md">
            <h3 className="text-lg font-bold text-[var(--text)] flex items-center gap-2 mb-4">
              <Lock className="w-5 h-5 text-[var(--primary)]" aria-hidden />
              Alterar Senha
            </h3>

            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Senha atual"
                className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] transition"
              />
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nova senha (mín. 6 caracteres)"
                className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] transition"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirmar nova senha"
                className="w-full px-4 py-2.5 rounded-full bg-[var(--subbackground)] text-[var(--text)]
                placeholder:text-[var(--subText)] outline-none focus:ring-2 focus:ring-[var(--primary)] transition"
              />
              <button
                type="submit"
                disabled={changingPassword}
                className="w-full py-2.5 rounded-full font-bold text-[var(--background)]
                bg-[var(--text)] hover:opacity-90 disabled:opacity-50 transition-all"
              >
                {changingPassword ? "Alterando..." : "Alterar Senha"}
              </button>
            </form>
          </div>
        )}

        <div className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md border border-red-500/20">
          <h3 className="text-lg font-bold text-[var(--text)] flex items-center gap-2 mb-2">
            <Trash2 className="w-5 h-5 text-red-500" aria-hidden /> Zona de
            Perigo
          </h3>
          <p className="text-sm text-[var(--subText)] mb-4">
            Ao deletar sua conta, todos os seus dados e tarefas serão
            permanentemente removidos. Esta ação não pode ser desfeita.
          </p>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={deleting}
            className="px-6 py-2.5 rounded-full font-bold text-[var(--background)]
            bg-[var(--text)] border border-red-500/40
            hover:opacity-90 disabled:opacity-50 transition-all"
          >
            {deleting ? "Deletando..." : "Deletar Minha Conta"}
          </button>
        </div>

        <div className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md border border-red-500/20">
          <button
            onClick={handleSignOut}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[var(--text)] transition-all hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4 text-red-500" aria-hidden />
            <span>Sair</span>
          </button>
        </div>

        {showDeleteConfirm && (
          <ConfirmModal
            message="Tem certeza que deseja deletar sua conta? Todos os dados serão perdidos permanentemente."
            onConfirm={handleDeleteAccount}
            onCancel={() => setShowDeleteConfirm(false)}
          />
        )}
      </main>
    </div>
  );
}
