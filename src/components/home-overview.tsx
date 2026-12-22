"use client";

import { plural, formatMoney } from "@/lib/format";
import Link from "next/link";
import { useState } from "react";
import { AlarmClock, Receipt, TrendingUp, UserPlus, UsersRound, Wallet } from "lucide-react";
import { MetricCard, type MetricTone } from "@/components/metric-card";
import { delta } from "@/lib/trend";
import {
  monthDays,
  PEOPLE_PREVIEW,
  shiftMonth,
  type HomeOverview as Overview,
  type PeopleList,
} from "@/lib/home-month";

type CardKey = "active" | "expiring" | "new" | "income" | "expenses" | "profit";

const icons = {
  active: UsersRound,
  expiring: AlarmClock,
  new: UserPlus,
  income: Wallet,
  expenses: Receipt,
  profit: TrendingUp,
};
const monthName = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString("es-GT", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("es-GT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

function People({ list, empty }: { list: PeopleList; empty: string }) {
  if (!list.total) return <p className="home-empty">{empty}</p>;
  // El servidor envía el total y solo las primeras personas: el resto se consulta en Socios.
  const hidden = list.total - list.people.length;
  return (
    <ul className="home-people">
      {list.people.map((p, index) => (
        <li key={`${p.id}-${index}`}>
          <Link className="inline-link" href={`/clientes/${p.id}`}>
            {p.name}
          </Link>
          <span>{p.note}</span>
        </li>
      ))}
      {hidden > 0 && (
        <li>
          <span>Y {hidden} más en Socios.</span>
        </li>
      )}
    </ul>
  );
}

export function HomeOverview({ data }: { data: Overview }) {
  const [card, setCard] = useState<CardKey>("expiring");
  const [selected, setSelected] = useState(data.today.startsWith(data.month) ? data.today : data.days[0].date);
  const day = data.days.find((d) => d.date === selected) ?? data.days[0];
  const peak = Math.max(1, ...data.days.flatMap((d) => [Number(d.income), Number(d.expenses)]));
  const topCategory = Math.max(1, ...data.categories.map((c) => Number(c.amount)));
  const offset = (new Date(`${data.month}-01T12:00:00Z`).getUTCDay() + 6) % 7;
  // Proporciones calculadas con los mismos totales del mes; sin ingresos no se muestra porcentaje.
  const share = (amount: string) =>
    Number(data.income) > 0 ? Math.round((Number(amount) / Number(data.income)) * 100) : null;
  const spentShare = share(data.expenses),
    margin = share(data.profit);
  // Solo cifras reales: se compara con el mismo tramo del mes anterior y la serie llega hasta hoy.
  const versus = `vs ${data.previous.to.slice(8) === String(monthDays(data.previous.from.slice(0, 7)).length) ? "" : "mismos días de "}${monthName(data.previous.from.slice(0, 7)).split(" ")[0]}`;
  const change = (now: number, before: number, upIsGood: boolean) => {
    const d = delta(now, before);
    return d ? { ...d, versus, good: d.direction === "flat" ? null : (d.direction === "up") === upIsGood } : undefined;
  };
  const elapsed = data.days.filter((d) => d.date <= data.today);
  // Tono semántico solo en el icono: esmeralda (socios, ingresos, utilidad), ámbar (vencimientos), azul (altas) y rosa (gastos).
  const cards: {
    key: CardKey;
    label: string;
    value: string | number;
    tone: MetricTone;
    badge?: string;
    caption?: string;
    change?: ReturnType<typeof change>;
    spark?: number[];
  }[] = [
    { key: "active", label: "Socios activos", value: data.active.total, tone: "ok" },
    {
      key: "expiring",
      label: "Vencen en 7 días",
      value: data.expiring.total,
      tone: "warn",
      caption: data.expiring.total ? "Requieren renovación" : "Al día",
    },
    {
      key: "new",
      label: "Socios nuevos del mes",
      value: data.newCustomers.total,
      tone: "info",
      change: change(data.newCustomers.total, data.previous.newCustomers, true),
    },
    {
      key: "income",
      label: "Ingresos netos del mes",
      value: `Q ${data.income}`,
      tone: "ok",
      change: change(Number(data.income), Number(data.previous.income), true),
      spark: elapsed.map((d) => Number(d.income)),
    },
    {
      key: "expenses",
      label: "Gastos del mes",
      value: `Q ${data.expenses}`,
      tone: "bad",
      badge: spentShare === null ? undefined : `${spentShare}% de los ingresos`,
      change: change(Number(data.expenses), Number(data.previous.expenses), false),
    },
    {
      key: "profit",
      label: "Utilidad del mes",
      value: `Q ${data.profit}`,
      tone: "ok",
      badge: margin === null ? undefined : `Margen ${margin}%`,
      change: change(Number(data.profit), Number(data.previous.profit), true),
      spark: elapsed.map((d) => Number(d.income) - Number(d.expenses)),
    },
  ];
  const isCurrent = data.month === data.today.slice(0, 7);

  return (
    <div className="home">
      <div className="home-month">
        <h2>{monthName(data.month)}</h2>
        <Link href={`/dashboard?month=${shiftMonth(data.month, -1)}`} className="home-nav">
          ← Mes anterior
        </Link>
        {!isCurrent && (
          <Link href={`/dashboard?month=${shiftMonth(data.month, 1)}`} className="home-nav">
            Mes siguiente →
          </Link>
        )}
      </div>

      <div className="home-cards">
        {cards.map((c) => (
          <MetricCard
            key={c.key}
            icon={icons[c.key]}
            tone={c.tone}
            label={c.label}
            value={c.value}
            badge={c.badge}
            caption={c.caption}
            change={c.change}
            spark={c.spark}
            pressed={card === c.key}
            onSelect={() => setCard(c.key)}
          />
        ))}
      </div>

      <section className="card home-panel" aria-label="Detalle de la tarjeta" aria-live="polite">
        <h3>{cards.find((c) => c.key === card)!.label}</h3>
        {card === "active" && <People list={data.active} empty="Aún no hay socios con membresía vigente." />}
        {card === "expiring" && <People list={data.expiring} empty="Nadie vence en los próximos 7 días." />}
        {card === "new" && <People list={data.newCustomers} empty="Sin clientes nuevos este mes." />}
        {card === "income" && (
          <p>
            Cobros confirmados de membresías y ventas, menos reintegros.{" "}
            <Link className="record-link" href="/reportes">
              Ver reportes
            </Link>
          </p>
        )}
        {card === "expenses" &&
          (data.categories.length ? (
            <ul className="home-categories">
              {data.categories.map((c) => (
                <li key={c.category}>
                  <span>{c.category}</span>
                  <i style={{ width: `${(Number(c.amount) / topCategory) * 100}%` }} />
                  <strong>{formatMoney(c.amount)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="home-empty">Sin gastos registrados este mes.</p>
          ))}
        {card === "profit" && (
          <p>
            Ingresos netos {formatMoney(data.income)} menos gastos {formatMoney(data.expenses)}. No incluye costo de
            inventario no registrado como gasto.
          </p>
        )}
      </section>

      <section className="card home-panel home-chart-panel">
        <h3>Ingresos y gastos por día</h3>
        <div className="home-legend">
          <span className="dot dot-income" />
          Ingresos <span className="dot dot-expense" />
          Gastos · {plural(data.visits, "visita")} en el mes
        </div>
        <div className="home-chart">
          {data.days.map((d) => (
            <button
              type="button"
              key={d.date}
              className="home-column"
              aria-pressed={d.date === day.date}
              aria-label={`${dayName(d.date)}: ingresos Q ${d.income}, gastos Q ${d.expenses}`}
              title={`${dayName(d.date)}\nIngresos Q ${d.income}\nGastos Q ${d.expenses}`}
              onClick={() => setSelected(d.date)}
            >
              <span className="home-bars">
                <i className="bar-income" style={{ height: `${(Math.max(0, Number(d.income)) / peak) * 100}%` }} />
                <i className="bar-expense" style={{ height: `${(Number(d.expenses) / peak) * 100}%` }} />
              </span>
              <small>{Number(d.date.slice(8))}</small>
            </button>
          ))}
        </div>
      </section>

      <div className="home-calendar-grid">
        <section className="card home-panel">
          <h3>Calendario</h3>
          <div className="home-legend">
            <span className="dot dot-due" />
            Vencimientos <span className="dot dot-new" />
            Nuevos <span className="dot dot-income" />
            Cobros <span className="dot dot-expense" />
            Gastos
          </div>
          <div className="home-calendar">
            {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((name) => (
              <b key={name}>{name}</b>
            ))}
            {Array.from({ length: offset }, (_, index) => (
              <span key={`blank-${index}`} />
            ))}
            {data.days.map((d) => (
              <button
                type="button"
                key={d.date}
                aria-pressed={d.date === day.date}
                aria-label={dayName(d.date)}
                className={d.date === data.today ? "is-today" : undefined}
                onClick={() => setSelected(d.date)}
              >
                {Number(d.date.slice(8))}
                <span>
                  {d.expirations.total > 0 && <i className="dot dot-due" />}
                  {d.newCustomers.total > 0 && <i className="dot dot-new" />}
                  {Number(d.income) !== 0 && <i className="dot dot-income" />}
                  {Number(d.expenses) > 0 && <i className="dot dot-expense" />}
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="card home-panel" aria-label="Detalle del día" aria-live="polite">
          <h3>{dayName(day.date)}</h3>
          <p>
            Ingresos <strong>{formatMoney(day.income)}</strong> · Gastos <strong>{formatMoney(day.expenses)}</strong> ·{" "}
            {plural(day.visits, "visita")}
          </p>
          <People
            list={{
              total: day.expirations.total + day.newCustomers.total,
              people: [...day.expirations.people, ...day.newCustomers.people].slice(0, PEOPLE_PREVIEW),
            }}
            empty="Sin vencimientos ni altas este día."
          />
        </section>
      </div>
    </div>
  );
}
