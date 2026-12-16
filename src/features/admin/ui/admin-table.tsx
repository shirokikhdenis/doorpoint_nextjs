import { cn } from "@/lib/utils";

const MIN_WIDTH_CLASS: Record<string, string> = {
  "64rem": "min-w-[64rem]",
  "72rem": "min-w-[72rem]",
  "80rem": "min-w-[80rem]",
};

export function AdminTable({
  children,
  className,
  tableClassName,
  minWidth,
  bleedOnMobile = false,
}: {
  children: React.ReactNode;
  className?: string;
  tableClassName?: string;
  /** Minimum table width for horizontal scroll (e.g. `72rem`). */
  minWidth?: keyof typeof MIN_WIDTH_CLASS;
  /** Edge-to-edge scroll on narrow viewports (matches AdminPage horizontal padding). */
  bleedOnMobile?: boolean;
}) {
  const minWidthClass = minWidth ? MIN_WIDTH_CLASS[minWidth] : "min-w-full";
  return (
    <div
      className={cn(
        "overflow-x-auto border border-admin-border",
        bleedOnMobile && "-mx-4 px-4 sm:mx-0 sm:px-0",
        className,
      )}
    >
      <table
        className={cn(
          "w-full table-auto divide-y divide-admin-border text-sm",
          minWidthClass,
          tableClassName,
        )}
      >
        {children}
      </table>
    </div>
  );
}

export function AdminTableHead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="bg-admin-surface-muted text-left text-xs font-semibold uppercase tracking-wide text-admin-text-muted">
      {children}
    </thead>
  );
}

export function AdminTableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-admin-border-subtle bg-admin-surface">{children}</tbody>;
}

export function AdminTableRow({
  children,
  className,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLTableRowElement>;
}) {
  return (
    <tr
      className={cn("hover:bg-[var(--admin-row-hover)]", className)}
      onClick={onClick}
    >
      {children}
    </tr>
  );
}

export function AdminTableCell({
  children,
  className,
  header,
  colSpan,
  style,
}: {
  children?: React.ReactNode;
  className?: string;
  header?: boolean;
  colSpan?: number;
  style?: React.CSSProperties;
}) {
  const Tag = header ? "th" : "td";
  return (
    <Tag
      colSpan={colSpan}
      style={style}
      className={cn(
        header ? "px-4 py-3" : "px-4 py-3 align-middle text-admin-text-secondary",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
