"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  X,
  User,
  Settings,
  HelpCircle,
  Info,
  LayoutDashboard,
  ListTodo,
  CalendarDays,
  BookOpenCheck,
  StickyNote,
  Trophy,
  ShoppingBag,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import NexgenLogo from "./NexgenLogo";
import GamificationProgress from "./GamificationProgress";
import { FRIENDS_UPDATED_EVENT } from "@/lib/friends";
import { useEffect, useState } from "react";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  mobileOnly?: boolean;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: number;
}

const workspaceNavItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Tarefas", href: "/tasks", icon: ListTodo },
  { label: "Agenda", href: "/agenda", icon: CalendarDays },
  { label: "Backlog", href: "/backlog", icon: BookOpenCheck },
  { label: "Anotações", href: "/notes", icon: StickyNote },
];

const gamificationNavItems: NavItem[] = [
  { label: "Conquistas", href: "/conquistas", icon: Trophy },
  { label: "Loja", href: "/loja", icon: ShoppingBag },
];

const accountNavItems: NavItem[] = [
  { label: "Perfil", href: "/profile", icon: User },
  { label: "Configurações", href: "/settings", icon: Settings },
];

const supportNavItems: NavItem[] = [
  { label: "Sobre", href: "/about", icon: Info },
  { label: "Ajuda", href: "/help", icon: HelpCircle },
];

function SidebarSection({
  label,
  items,
  pathname,
  mobile,
  onClose,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  mobile: boolean;
  onClose: () => void;
}) {
  return (
    <div>
      <p className="px-4 pb-1 text-[10px] font-bold uppercase tracking-[0.24em] text-slate-500">
        {label}
      </p>
      <div className="space-y-1">
        {items.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={mobile ? onClose : undefined}
              className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
                active
                  ? "bg-[var(--subbackground)] text-[var(--primary)] shadow-sm"
                  : "text-[var(--text)] hover:bg-[var(--subbackground)]"
              }`}
            >
              <item.icon
                className={`h-4 w-4 ${
                  active
                    ? "text-[var(--primary)]"
                    : "text-[var(--subText)] group-hover:text-[var(--text)]"
                }`}
              />
              <span>{item.label}</span>
              {!!item.badge && item.badge > 0 && (
                <span className="ml-auto flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                  {item.badge > 9 ? "9+" : item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function SidebarContent({
  mobile,
  onClose,
  pathname,
  user,
}: {
  mobile: boolean;
  onClose: () => void;
  pathname: string;
  user:
    | { name?: string | null; email?: string | null; image?: string | null }
    | undefined;
}) {
  const [isAdminRole, setIsAdminRole] = useState(false);
  const [unseenAchievements, setUnseenAchievements] = useState(0);
  const [pendingFriendRequests, setPendingFriendRequests] = useState(0);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const res = await fetch("/api/gamification");
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setIsAdminRole(Boolean(data.isAdminRole));
      } catch {
        // ignore
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    async function loadUnseenCount() {
      try {
        const res = await fetch("/api/achievements");
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setUnseenAchievements(Number(data.unseenCount ?? 0));
      } catch {
        // ignore
      }
    }

    void loadUnseenCount();

    function onAchievementsUnlocked() {
      void loadUnseenCount();
    }
    function onAchievementsSeen() {
      if (mounted) setUnseenAchievements(0);
    }

    window.addEventListener("achievements:unlocked", onAchievementsUnlocked);
    window.addEventListener("achievements:seen", onAchievementsSeen);
    return () => {
      mounted = false;
      window.removeEventListener("achievements:unlocked", onAchievementsUnlocked);
      window.removeEventListener("achievements:seen", onAchievementsSeen);
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadFriendRequests() {
      try {
        const res = await fetch("/api/friends/summary");
        if (!res.ok) return;
        const data = await res.json();
        if (mounted) setPendingFriendRequests(Number(data.incoming ?? 0));
      } catch {
        // ignore
      }
    }

    void loadFriendRequests();

    function onFriendsUpdated() {
      void loadFriendRequests();
    }

    window.addEventListener(FRIENDS_UPDATED_EVENT, onFriendsUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(FRIENDS_UPDATED_EVENT, onFriendsUpdated);
    };
  }, []);

  const gamificationNavItemsWithBadge: NavItem[] = gamificationNavItems.map(
    (item) =>
      item.href === "/conquistas"
        ? { ...item, badge: unseenAchievements }
        : item,
  );
  const accountNavItemsWithBadge: NavItem[] = accountNavItems.map((item) =>
    item.href === "/profile"
      ? { ...item, badge: pendingFriendRequests }
      : item,
  );
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3">
          <NexgenLogo className="h-8 w-8" />
          <div>
            <p className="text-sm font-bold text-[var(--text)]">Nexgen Tasks</p>
            <p className="text-[11px] text-[var(--subText)]">
              Organize melhor seu dia
            </p>
          </div>
        </div>
        {mobile && (
          <button
            onClick={onClose}
            className="rounded-full p-1 text-[var(--text)] transition hover:bg-[var(--subbackground)]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="mx-3 rounded-2xl border border-[var(--subbackground)] bg-[var(--background)] px-3 py-2.5 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-[var(--subbackground)] text-[var(--text)]">
            {user?.image ? (
              <img
                src={user.image}
                alt="avatar"
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text)]">
              {user?.name || "Usuário"}
            </p>
            <div className="flex items-center gap-2">
              <p className="truncate text-[11px] text-[var(--subText)]">
                {user?.email}
              </p>
              {isAdminRole && (
                <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-[var(--subbackground)] px-2 py-0.5 text-[10px] font-bold text-[var(--text)]">
                  <ShieldCheck className="h-3 w-3 text-red-500" aria-hidden />
                  ADMIN
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-2.5">
          <GamificationProgress />
        </div>
      </div>

      <nav className="sidebar-scroll flex-1 space-y-3 overflow-y-auto px-3 py-2">
        <SidebarSection
          label="Workspace"
          items={workspaceNavItems}
          pathname={pathname}
          mobile={mobile}
          onClose={onClose}
        />
        <SidebarSection
          label="Gamificação"
          items={gamificationNavItemsWithBadge}
          pathname={pathname}
          mobile={mobile}
          onClose={onClose}
        />
        <SidebarSection
          label="Conta"
          items={accountNavItemsWithBadge}
          pathname={pathname}
          mobile={mobile}
          onClose={onClose}
        />
      </nav>

      <div className="border-t border-[var(--subbackground)] px-3 py-2">
        <div className="flex items-center justify-between rounded-xl bg-[var(--background)] px-3 py-1.5 text-[11px] text-[var(--subText)]">
          {supportNavItems.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={mobile ? onClose : undefined}
                className={`flex items-center gap-1.5 transition ${active ? "font-semibold text-[var(--primary)]" : "hover:text-[var(--text)]"}`}
              >
                <item.icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function Sidebar({
  isOpen,
  onClose,
  mobileOnly = false,
}: SidebarProps) {
  const { data: session } = useSession();
  const pathname = usePathname();

  return (
    <>
      {!mobileOnly && (
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[290px] lg:border-r lg:border-[var(--subbackground)] lg:bg-[var(--bgcard)] lg:shadow-xl">
          <SidebarContent
            mobile={false}
            onClose={onClose}
            pathname={pathname}
            user={session?.user}
          />
        </aside>
      )}

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.45 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black lg:hidden"
              onClick={onClose}
            />
            <motion.aside
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ type: "spring", stiffness: 260, damping: 22 }}
              className="fixed right-0 top-0 z-50 h-full w-[290px] bg-[var(--bgcard)] shadow-2xl lg:hidden"
            >
              <SidebarContent
                mobile
                onClose={onClose}
                pathname={pathname}
                user={session?.user}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
