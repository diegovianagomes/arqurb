import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variante = "primario" | "secundario" | "perigo" | "fantasma";
const VARIANTES: Record<Variante, string> = {
  primario: "bg-stone-900 text-white hover:bg-stone-700 disabled:bg-stone-400",
  secundario: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 disabled:text-stone-400",
  perigo: "border border-red-300 bg-white text-red-700 hover:bg-red-50 disabled:text-red-300",
  fantasma: "text-stone-600 hover:bg-stone-100 disabled:text-stone-300",
};

export function Botao({
  variante = "primario",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed",
        VARIANTES[variante],
        className,
      )}
      {...props}
    />
  );
}

export function Entrada({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cx(
        "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-200 disabled:bg-stone-100",
        className,
      )}
      {...props}
    />
  );
}

export function Selecao({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cx(
        "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-stone-500",
        className,
      )}
      {...props}
    />
  );
}

export function Rotulo({ titulo, children, className }: { titulo: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("flex flex-col gap-1 text-xs font-medium text-stone-600", className)}>
      {titulo}
      {children}
    </label>
  );
}

export function Cartao({ titulo, acoes, children, className }: { titulo?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-stone-200 bg-white", className)}>
      {(titulo || acoes) && (
        <header className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-stone-900">{titulo}</h2>
          <div className="flex items-center gap-2">{acoes}</div>
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

type Tom = "neutro" | "ok" | "alerta" | "erro" | "info";
const TONS: Record<Tom, string> = {
  neutro: "bg-stone-100 text-stone-700",
  ok: "bg-emerald-50 text-emerald-800",
  alerta: "bg-amber-50 text-amber-800",
  erro: "bg-red-50 text-red-700",
  info: "bg-sky-50 text-sky-800",
};

export function Selo({ tom = "neutro", children }: { tom?: Tom; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium", TONS[tom])}>{children}</span>;
}

export function Aviso({ tom = "info", children }: { tom?: Tom; children: ReactNode }) {
  return <div role={tom === "erro" ? "alert" : "status"} className={cx("rounded-md px-3 py-2 text-sm", TONS[tom])}>{children}</div>;
}

export { cx };
