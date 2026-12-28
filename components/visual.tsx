"use client";
import { TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
export const COLORS = [
  "#343b52",
  "#aa3e29",
  "#6d7f9d",
  "#9b6b52",
  "#685079",
  "#47717c",
];
export const compact = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("en", {
        notation: Math.abs(n) >= 10000 ? "compact" : "standard",
        maximumFractionDigits: 2,
      }).format(n)
    : "—";
export const exact = (n: unknown) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(n)
    : "—";
export function EvidenceDialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="evidence-dialog"
    >
      <div className="dialog-heading">
        <h2>{title}</h2>
        <button
          type="button"
          aria-label="Close evidence"
          onClick={() => ref.current?.close()}
        >
          <X size={20} />
        </button>
      </div>
      <div className="dialog-content">{children}</div>
    </dialog>
  );
}
export function Caution({
  messages,
  title,
}: {
  messages: string[];
  title: string;
}) {
  const [open, setOpen] = useState(false);
  if (!messages.length) return null;
  return (
    <div className="caution">
      <button
        type="button"
        className="caution-button"
        aria-label={`Caution: ${title}`}
        onClick={() => setOpen(true)}
      >
        <TriangleAlert size={15} />
        <span>Caution</span>
      </button>
      <EvidenceDialog
        open={open}
        title={`Caution: ${title}`}
        onClose={() => setOpen(false)}
      >
        <p className="dialog-lead">Interpret with care</p>
        {messages.map((m, i) => (
          <p className="dialog-message" key={i}>
            {m}
          </p>
        ))}
        <a
          className="text-link"
          href="#handling"
          onClick={() => {
            setOpen(false);
            requestAnimationFrame(() => {
              const target = document.getElementById("handling");
              target?.focus({ preventScroll: true });
              target?.scrollIntoView();
            });
          }}
        >
          Inspect the handling log
        </a>
      </EvidenceDialog>
    </div>
  );
}
export function ChartCard({
  title,
  insight,
  cautions = [],
  children,
  className = "",
  tools,
}: {
  title: string;
  kicker?: string;
  insight: string;
  cautions?: string[];
  children: ReactNode;
  className?: string;
  tools?: ReactNode;
}) {
  return (
    <article className={`chart-card ${className}`} data-testid="chart-card">
      <div className="chart-head">
        <h3>{title}</h3>
        <Caution title={title} messages={cautions} />
      </div>
      {tools && <div className="chart-tools">{tools}</div>}
      <div className="chart-stage">{children}</div>
      <p className="chart-insight">{insight}</p>
    </article>
  );
}
export const axis = {
  tick: { fontSize: 12, fill: "#5d5c65" },
  axisLine: false,
  tickLine: false,
};
export function EmptyChart({
  text = "No compatible observations in this selection.",
}: {
  text?: string;
}) {
  return (
    <div className="empty-chart">
      <span aria-hidden="true">∅</span>
      <p>{text}</p>
    </div>
  );
}
