"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, UsersRound, CreditCard, ScanLine, ShoppingBag, Package, WalletCards, Banknote, ChartNoAxesCombined, UserRoundCog, Bell, Settings2, LogOut, Menu, X, ShieldCheck, ChevronRight, PanelLeftClose } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { logoutAction } from "@/app/login/actions";

type ShellUser = { name: string; email: string; role: "ADMIN" | "STAFF" };
const navigation = [
  { label:"WhatsApp asistido", icon:Bell, href:"/mensajes", adminOnly:false },
  { label: "Dashboard", icon: LayoutDashboard, href: "/dashboard", adminOnly: false },
  { label: "Clientes", icon: UsersRound, href: "/clientes", adminOnly: false },
  { label: "Membresías", icon: CreditCard, href: "/membresias", adminOnly: false },
  { label: "Control de acceso", icon: ScanLine, href: "/acceso", adminOnly: false },
  { label: "Ventas", icon: ShoppingBag, href: "/ventas", adminOnly: false },
  { label: "Inventario", icon: Package, href: "/inventario", adminOnly: true },
  { label: "Pagos", icon: WalletCards, href: "/pagos", adminOnly: false },
  { label: "Caja", icon: Banknote, href:"/caja", adminOnly: false },
  { label: "Reportes", icon: ChartNoAxesCombined, href:"/reportes", adminOnly: true },
  { label: "Empleados", icon: UserRoundCog, href:"/empleados", adminOnly: true },
  { label: "Notificaciones", icon: Bell, href: "/notificaciones", adminOnly: true },
  { label: "Configuración", icon: Settings2, href: "/configuracion", adminOnly: true },
];

export function WorkspaceShell({ children, user, gymName }: { children: React.ReactNode; user: ShellUser; gymName: string }) {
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
    const focusable = sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]');
    focusable?.[0]?.focus();
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
      }
      if (event.key !== "Tab" || !focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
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

  const initials = user.name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Saltar al contenido</a>
    {mobileOpen && <button className="sidebar-overlay" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú" />}
    <aside ref={sidebarRef} className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`} aria-label="Navegación principal" id="main-navigation" role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen ? true : undefined}>
      <div className="sidebar-brand"><Brand /><button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Cerrar menú"><X size={20} /></button></div>
      <div className="gym-selector"><span className="gym-avatar">MG</span><span><strong>{gymName}</strong><small>Espacio del gimnasio</small></span><ShieldCheck size={17} aria-hidden="true" /></div>
      <div className="navigation-caption">PRINCIPAL</div>
      <nav className="navigation">
        {navigation.filter((item) => !item.adminOnly || user.role === "ADMIN").map((item) => {
          const Icon = item.icon;
          return item.href ? <Link key={item.label} href={item.href} className={`nav-item ${pathname === item.href ? "nav-item-active" : ""}`} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setMobileOpen(false)}>
            <Icon size={19} aria-hidden="true" /><span>{item.label}</span>{pathname === item.href && <ChevronRight size={14} className="nav-indicator" aria-hidden="true" />}
          </Link> : <div key={item.label} className="nav-item nav-item-upcoming" aria-label={`${item.label}: próximamente`} title="Disponible en una próxima actualización"><Icon size={19} aria-hidden="true" /><span>{item.label}</span><span className="upcoming-mark" aria-hidden="true">Pronto</span></div>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="workspace-label"><PanelLeftClose size={16} aria-hidden="true" /><span>MASTER GYM CRM</span><span className="version-label">v0.1</span></div>
        <div className="sidebar-profile"><span className="profile-avatar">{initials}</span><div><strong>{user.name}</strong><small>{user.role === "ADMIN" ? "Administrador" : "Recepción"}</small></div><form action={logoutAction}><Button variant="ghost" size="icon" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={18} /></Button></form></div>
      </div>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <div className="topbar-left"><Button variant="ghost" size="icon" className="mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Abrir menú" aria-expanded={mobileOpen} aria-controls="main-navigation"><Menu size={21} /></Button><span className="breadcrumb-root">Mi gimnasio</span><ChevronRight size={14} aria-hidden="true" /><span>{pathname === "/empleados" ? "Empleados" : pathname.startsWith("/mensajes") ? "WhatsApp asistido" : pathname === "/caja" ? "Caja" : pathname === "/reportes" ? "Reportes" : pathname.startsWith("/ventas") ? "Ventas" : pathname === "/inventario" ? "Inventario" : pathname.startsWith("/pagos") ? "Pagos" : pathname === "/notificaciones" ? "Notificaciones" : pathname === "/acceso" ? "Control de acceso" : pathname.startsWith("/clientes") ? "Clientes" : pathname === "/planes" ? "Planes" : pathname === "/membresias" ? "Membresías" : pathname === "/configuracion" ? "Configuración" : "Dashboard"}</span></div>
        <div className="topbar-right"><span className="environment-label">Entorno local</span><span className="topbar-divider" /><span className="topbar-role"><ShieldCheck size={16} aria-hidden="true" />{user.role === "ADMIN" ? "Administrador" : "Recepción"}</span></div>
      </header>
      <main id="main-content" className="main-content">{children}</main>
      <footer className="workspace-footer"><span>MASTER GYM <span className="footer-dot">·</span> Tu equipo, conectado.</span><span>GTQ <span className="footer-dot">·</span> America/Guatemala</span></footer>
    </div>
  </div>;
}
