import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import { getNotificationSettings } from "@/app/settings/actions";
import { isAdminModeEnabledForUser } from "@/lib/admin-auth";
import { getUsuarioId } from "@/lib/usuario";
import { prisma } from "@/lib/prisma";
import AdminModeToggle from "@/components/AdminModeToggle";
import AdminTestTools from "@/components/AdminTestTools";
import MobileNavigation from "@/components/MobileNavigation";
import PushNotificationSettings from "@/components/PushNotificationSettings";
import ThemeSwitch from "@/components/ThemeSwitch";

export default async function SettingsPage() {
  const notificationSettings = await getNotificationSettings();
  const userId = await getUsuarioId();
  let isAdminRole = false;
  let isAdminMode = false;
  if (userId) {
    const usuario = await prisma.usuario.findUnique({
      where: { id_usuario: userId },
      select: { role: true },
    });
    isAdminRole = usuario?.role === "USER_ADMIN";
    isAdminMode = isAdminRole
      ? await isAdminModeEnabledForUser(userId)
      : false;
  }

  return (
    <>
      <MobileNavigation />
      <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
        <ToastContainer position="bottom-left" autoClose={3000} theme="colored" />
        <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 lg:ml-[290px] lg:px-8 lg:py-8">
          <h1 className="text-3xl font-bold gradient-text">Configurações</h1>

          <div className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md space-y-6">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-bold text-[var(--text)]">Tema</h3>
                <p className="text-sm text-[var(--subText)]">
                  Alternar entre claro e escuro
                </p>
              </div>
              <ThemeSwitch />
            </div>
            <PushNotificationSettings
              initialSettings={notificationSettings}
              isAdminMode={isAdminMode}
            />
          </div>
          {isAdminRole && (
            <div className="bg-[var(--bgcard)] rounded-2xl p-6 shadow-md space-y-4">
              <h3 className="text-lg font-bold text-[var(--text)]">
                Configurações de Administrador
              </h3>
              <AdminModeToggle />
              <AdminTestTools isAdminMode={isAdminMode} />
            </div>
          )}
        </main>
      </div>
    </>
  );
}
