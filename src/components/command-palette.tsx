"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  CornerDownLeft,
  MessageCircle,
  Moon,
  Package,
  Search,
  ScanLine,
  ShoppingCart,
  UserPlus,
  UserRound,
} from "lucide-react";
import { toggleTheme } from "@/components/theme-toggle";
import type { SearchResult } from "@/services/global-search";

type Page = { label: string; href: string; icon: LucideIcon };
type Command = { id: string; group: string; label: string; detail?: string; icon: LucideIcon; run: () => void };

const subscribe = () => () => {};
const shortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Paleta de comandos (Ctrl+K / ⌘K): buscar socios y productos, ir a una pantalla y ejecutar acciones con el teclado. */
export function CommandPalette({ pages }: { pages: Page[] }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ term: string; results: SearchResult[]; failed: boolean }>({
    term: "",
    results: [],
    failed: false,
  });
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const shortcut = useSyncExternalStore(subscribe, shortcutLabel, () => "Ctrl K");
  const term = query.trim();

  const open = () => {
    if (!dialog.current?.open) {
      setQuery("");
      setIndex(0);
      dialog.current?.showModal();
      input.current?.focus();
    }
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (dialog.current?.open) dialog.current.close();
      else open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Espera 250 ms tras la última tecla y descarta respuestas de búsquedas anteriores.
  useEffect(() => {
    if (term.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(term)}`, {
          signal: abort.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("search");
        const body = (await response.json()) as { results: SearchResult[] };
        setFound({ term, results: body.results, failed: false });
      } catch {
        if (!abort.signal.aborted) setFound({ term, results: [], failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [term, attempt]);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => router.push(href);
    const actions: Command[] = [
      { id: "new", group: "Acciones", label: "Inscribir socio", icon: UserPlus, run: go("/clientes/nuevo") },
      { id: "access", group: "Acciones", label: "Registrar entrada", icon: ScanLine, run: go("/acceso") },
      { id: "sale", group: "Acciones", label: "Vender producto", icon: ShoppingCart, run: go("/ventas") },
      { id: "theme", group: "Acciones", label: "Cambiar tema claro u oscuro", icon: Moon, run: toggleTheme },
    ];
    const places: Command[] = pages.map((page) => ({
      id: page.href,
      group: "Ir a",
      label: page.label,
      icon: page.icon,
      run: go(page.href),
    }));
    const fixed = [...actions, ...places].filter(
      (command) => !term || normalize(command.label).includes(normalize(term)),
    );
    const results: Command[] =
      term.length < 2 || found.term !== term
        ? []
        : found.results.flatMap((result) => [
            {
              id: result.id,
              group: result.kind === "customer" ? "Socios" : "Productos",
              label: result.title,
              detail: result.detail,
              icon: result.kind === "customer" ? UserRound : Package,
              run: go(result.href),
            },
            ...(result.whatsappHref
              ? [
                  {
                    id: `wa-${result.id}`,
                    group: "Socios",
                    label: `Enviar WhatsApp a ${result.title}`,
                    detail: "Abre su ficha; tú confirmas el envío",
                    icon: MessageCircle,
                    run: go(result.whatsappHref),
                  },
                ]
              : []),
          ]);
    return [...results, ...fixed];
  }, [router, pages, term, found]);

  const current = Math.min(index, Math.max(0, commands.length - 1));
  const searching = term.length >= 2 && found.term !== term;
  const choose = (command: Command) => {
    close();
    command.run();
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = commands.length
        ? (current + (event.key === "ArrowDown" ? 1 : -1) + commands.length) % commands.length
        : 0;
      setIndex(next);
      document.getElementById(`command-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && commands[current]) {
      event.preventDefault();
      choose(commands[current]);
    }
  }

  return (
    <>
      <button
        type="button"
        className="command-trigger"
        onClick={open}
        aria-label={`Buscar o ejecutar… ${shortcut}`}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <Search size={16} aria-hidden="true" />
        <span>Buscar o ejecutar…</span>
        <kbd>{shortcut}</kbd>
      </button>
      <dialog
        ref={dialog}
        className="command-palette"
        aria-label="Paleta de comandos"
        onClick={(event) => {
          if (event.target === dialog.current) close();
        }}
      >
        <div className="command-box">
          <div className="command-input">
            <Search size={18} aria-hidden="true" />
            <input
              ref={input}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setIndex(0);
              }}
              onKeyDown={onKeyDown}
              maxLength={60}
              placeholder="Busca un socio, un producto o una acción"
              role="combobox"
              aria-expanded="true"
              aria-controls="command-list"
              aria-activedescendant={commands.length ? `command-${current}` : undefined}
              aria-label="Buscar o ejecutar"
              autoComplete="off"
            />
            <kbd>Esc</kbd>
          </div>
          <ul id="command-list" role="listbox" aria-label="Resultados">
            {commands.map((command, position) => {
              const Icon = command.icon;
              return (
                <li key={command.id} role="presentation">
                  {command.group !== commands[position - 1]?.group && (
                    <p className="command-group" role="presentation">
                      {command.group}
                    </p>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    id={`command-${position}`}
                    role="option"
                    aria-selected={position === current}
                    className="command-item"
                    onClick={() => choose(command)}
                    onMouseMove={() => setIndex(position)}
                  >
                    <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {command.label}
                      {command.detail && <small>{command.detail}</small>}
                    </span>
                    <CornerDownLeft size={14} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
          {searching && (
            <div className="command-status" role="status">
              <i className="skeleton skeleton-line" />
              <span className="sr-only">Buscando…</span>
            </div>
          )}
          {found.failed && found.term === term && (
            <p className="command-status" role="alert">
              No pudimos buscar.{" "}
              <button
                type="button"
                className="record-link"
                onClick={() => {
                  setFound({ term: "", results: [], failed: false });
                  setAttempt((value) => value + 1);
                }}
              >
                Reintentar
              </button>
            </p>
          )}
          {!searching && !commands.length && <p className="command-status">Sin resultados.</p>}
        </div>
      </dialog>
    </>
  );
}
