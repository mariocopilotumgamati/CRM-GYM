"use client";
import { PRODUCT_NAME } from "@/lib/product";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { brandVariables, type GymBrand } from "@/lib/gym-brand";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  UsersRound,
  ScanLine,
  ShoppingBag,
  Banknote,
  UserRoundCog,
  Settings2,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  ChevronRight,
  PanelLeftClose,
  Package,
  Receipt,
  Bell,
  HandCoins,
  Wallet,
  BarChart3,
  Tags,
  IdCard,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette } from "@/components/command-palette";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/login/actions";

type ShellUser = { name: string; email: string; role: "ADMIN" | "STAFF" };
type NavItem = { label: string; icon: typeof LayoutDashboard; href: string };
const quickNav: Record<"ADMIN" | "STAFF", string[]> = {
  ADMIN: ["/dashboard", "/clientes", "/inventario", "/cobranza"],
  STAFF: ["/dashboard", "/acceso", "/ventas", "/clientes"],
};
const navigation: Record<"ADMIN" | "STAFF", { caption: string; items: NavItem[] }[]> = {
  ADMIN: [
    {
      caption: "OPERACIÓN",
      items: [
        { label: "Inicio", icon: LayoutDashboard, href: "/dashboard" },
        // En gimnasios pequeños el dueño también atiende recepción.
        { label: "Entrada", icon: ScanLine, href: "/acceso" },
        { label: "Vender", icon: ShoppingBag, href: "/ventas" },
        { label: "Socios", icon: UsersRound, href: "/clientes" },
        { label: "Cobranza", icon: HandCoins, href: "/cobranza" },
        { label: "Productos", icon: Package, href: "/inventario" },
        { label: "Planes", icon: Tags, href: "/planes" },
        { label: "Membresías", icon: IdCard, href: "/membresias" },
      ],
    },
    {
      caption: "DINERO",
      items: [
        { label: "Pagos", icon: Wallet, href: "/pagos" },
        { label: "Caja", icon: Banknote, href: "/caja" },
        { label: "Gastos", icon: Receipt, href: "/gastos" },
        { label: "Reportes", icon: BarChart3, href: "/reportes" },
      ],
    },
    {
      caption: "GESTIÓN",
      items: [
        { label: "Empleados", icon: UserRoundCog, href: "/empleados" },
        { label: "Ajustes", icon: Settings2, href: "/configuracion" },
      ],
    },
  ],
  STAFF: [
    {
      caption: "OPERACIÓN",
      items: [
        { label: "Inicio", icon: LayoutDashboard, href: "/dashboard" },
        { label: "Entrada", icon: ScanLine, href: "/acceso" },
        { label: "Vender", icon: ShoppingBag, href: "/ventas" },
        { label: "Socios", icon: UsersRound, href: "/clientes" },
      ],
    },
    {
      caption: "DINERO",
      items: [
        { label: "Cobranza", icon: HandCoins, href: "/cobranza" },
        { label: "Mi caja", icon: Banknote, href: "/caja" },
      ],
    },
  ],
};

const commandPages = {
  ADMIN: navigation.ADMIN.flatMap((group) => group.items),
  STAFF: navigation.STAFF.flatMap((group) => group.items),
};

export function WorkspaceShell({
  children,
  user,
  gymName,
  branding,
}: {
  children: React.ReactNode;
  user: ShellUser;
  gymName: string;
  branding?: GymBrand;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const mobileViewport = window.matchMedia("(max-width: 767px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobileOpen(false);
    };
    mobileViewport.addEventListener("change", closeOnDesktop);
    return () => mobileViewport.removeEventListener("change", closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Solo elementos visibles y calculados en cada Tab: los ocultos en teléfono no reciben foco y lo dejaban escapar.
    const focusableNow = () =>
      [
        ...(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]') ?? []),
      ].filter((element) => element.getClientRects().length > 0);
    focusableNow()[0]?.focus();
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
      }
      const focusable = focusableNow();
      if (event.key !== "Tab" || !focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const inside = sidebarRef.current?.contains(document.activeElement) ?? false;
      if (event.shiftKey && (document.activeElement === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyboard);
    return () => {
      document.removeEventListener("keydown", handleKeyboard);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [mobileOpen]);

  const gymInitials =
    gymName
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "GY";
  const roleLabel = user.role === "ADMIN" ? "Dueño" : "Recepción";
  const initials = user.name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  // Color de marca ajustado para que se lea en ambos temas (ver brandVariables).
  const brand = brandVariables(branding?.primaryColor);

  return (
    <div
      className="workspace"
      data-custom-brand={brand ? "true" : undefined}
      style={(brand ?? undefined) as CSSProperties | undefined}
    >
      <a className="skip-link" href="#main-content">
        Saltar al contenido
      </a>
      {mobileOpen && (
        <button className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú" />
      )}
      <aside
        ref={sidebarRef}
        className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}
        aria-label="Navegación principal"
        id="main-navigation"
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
      >
        <div className="sidebar-brand">
          <Brand branding={branding} />
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="gym-selector">
          <span className="gym-avatar" aria-hidden="true">
            {gymInitials}
          </span>
          <span>
            <strong>{gymName}</strong>
            <small>Espacio del gimnasio</small>
          </span>
          <ShieldCheck size={17} aria-hidden="true" />
        </div>
        <nav className="navigation" aria-label="Secciones">
          {navigation[user.role].map((group) => (
            <div key={group.caption} className="navigation-group">
              <div className="navigation-caption">{group.caption}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-item ${active ? "nav-item-active" : ""}`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                  >
                    <Icon size={19} aria-hidden="true" />
                    <span>{item.label}</span>
                    {active && <ChevronRight size={14} className="nav-indicator" aria-hidden="true" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-label">
            <PanelLeftClose size={16} aria-hidden="true" />
            <span>{PRODUCT_NAME} CRM</span>
            <span className="version-label">v0.1</span>
          </div>
          <div className="sidebar-profile">
            <span className="profile-avatar">{initials}</span>
            <Link href="/cuenta" className="profile-link" title="Mi cuenta" onClick={() => setMobileOpen(false)}>
              <strong>{user.name}</strong>
              <small>{user.role === "ADMIN" ? "Administrador" : "Recepción"}</small>
            </Link>
            <form action={logoutAction}>
              <Button variant="ghost" size="icon" aria-label="Cerrar sesión" title="Cerrar sesión">
                <LogOut size={18} aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <div className="topbar-left">
            <Button
              variant="ghost"
              size="icon"
              className="mobile-menu"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Abrir menú"
              aria-expanded={mobileOpen}
              aria-controls="main-navigation"
            >
              <Menu size={21} aria-hidden="true" />
            </Button>
            <span className="topbar-mobile-brand">
              <Brand branding={branding} />
              <span className="role-pill">{roleLabel}</span>
            </span>
            <span className="breadcrumb-root">{gymName}</span>
            <ChevronRight size={14} aria-hidden="true" />
            <span className="topbar-crumb">
              {pathname.startsWith("/clases")
                ? "Clases grupales"
                : pathname === "/rutinas"
                  ? "Rutinas"
                  : pathname === "/empleados"
                    ? "Empleados"
                    : pathname.startsWith("/mensajes")
                      ? "WhatsApp asistido"
                      : pathname === "/cuenta"
                        ? "Mi cuenta"
                        : pathname === "/cobranza"
                          ? "Cobranza"
                          : pathname === "/caja"
                            ? "Caja"
                            : pathname === "/gastos"
                              ? "Gastos"
                              : pathname === "/reportes"
                                ? "Reportes"
                                : pathname === "/promociones"
                                  ? "Promociones"
                                  : pathname.startsWith("/ventas")
                                    ? "Vender"
                                    : pathname === "/inventario"
                                      ? "Productos"
                                      : pathname.startsWith("/pagos")
                                        ? "Pagos"
                                        : pathname === "/notificaciones"
                                          ? "Notificaciones"
                                          : pathname === "/acceso"
                                            ? "Control de acceso"
                                            : pathname.startsWith("/clientes")
                                              ? "Socios"
                                              : pathname === "/planes"
                                                ? "Planes"
                                                : pathname === "/membresias"
                                                  ? "Membresías"
                                                  : pathname === "/configuracion"
                                                    ? "Ajustes"
                                                    : "Dashboard"}
            </span>
          </div>
          <CommandPalette pages={commandPages[user.role]} />
          <div className="topbar-right">
            <ThemeToggle />
            <span className="topbar-divider" />
            <span className="topbar-role">
              <ShieldCheck size={16} aria-hidden="true" />
              {user.role === "ADMIN" ? "Administrador" : "Recepción"}
            </span>
            {user.role === "ADMIN" && (
              <Link href="/notificaciones" className="topbar-icon" aria-label="Notificaciones" title="Notificaciones">
                <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            )}
            <Link href="/cuenta" className="topbar-avatar" aria-label="Mi cuenta" title="Mi cuenta">
              {initials}
            </Link>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {children}
        </main>
        <nav className="bottom-nav" aria-label="Navegación rápida">
          {navigation[user.role]
            .flatMap((group) => group.items)
            .filter((item) => quickNav[user.role].includes(item.href))
            .map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`bottom-nav-item ${active ? "is-active" : ""}`}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="tab-icon">
                    <Icon size={21} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          <button
            type="button"
            className="bottom-nav-item"
            onClick={() => setMobileOpen(true)}
            aria-label="Más"
            aria-expanded={mobileOpen}
            aria-controls="main-navigation"
          >
            <span className="tab-icon">
              <Menu size={21} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>Más</span>
          </button>
        </nav>
        <footer className="workspace-footer">
          <span>
            {PRODUCT_NAME} <span className="footer-dot">·</span> Tu equipo, conectado.
          </span>
          <span>
            GTQ <span className="footer-dot">·</span> America/Guatemala
          </span>
        </footer>
      </div>
    </div>
  );
}
