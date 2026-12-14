import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
  createSortedRowModel,
  flexRender,
  metaHelper,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";

// TanStack Table v9: sorting is opt-in; the core row model is built in.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
  columnMeta: metaHelper<{ className?: string }>(),
});

export type DataColumnDef<T extends RowData> = ColumnDef<typeof features, T, unknown>;

export interface DataTableProps<T extends RowData> {
  data: T[];
  columns: DataColumnDef<T>[];
  getRowId?: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyState: ReactNode;
  renderMobileCard?: (row: T) => ReactNode;
  ariaLabel: string;
  estimateRowHeight?: number;
  maxHeightClass?: string;
}

/** Rows rendered while the scroller has no measurable height (first paint, hidden layout, jsdom). */
const FALLBACK_ROWS = 30;

function useWindowedRows(count: number, estimate: number) {
  // Callback ref kept in state: the virtualizer re-measures when the scroller mounts
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scroller,
    estimateSize: () => estimate,
    overscan: 6,
  });
  const items = virtualizer.getVirtualItems();
  const virtual = items.length > 0;

  return {
    setScroller,
    indexes: virtual
      ? items.map((item) => item.index)
      : Array.from({ length: Math.min(count, FALLBACK_ROWS) }, (_, i) => i),
    before: virtual ? items[0].start : 0,
    after: virtual ? virtualizer.getTotalSize() - items[items.length - 1].end : 0,
    measure: virtual ? virtualizer.measureElement : undefined,
  };
}

const SCROLLER =
  "custom-scrollbar overflow-auto rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";

export default function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  onRowClick,
  emptyState,
  renderMobileCard,
  ariaLabel,
  estimateRowHeight = 56,
  maxHeightClass = "max-h-[600px]",
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const table = useTable({
    features,
    data,
    columns,
    getRowId,
    state: { sorting },
    onSortingChange: setSorting,
  });
  const rows = table.getRowModel().rows;
  // Ref-bound members are destructured so the plain values aren't treated as refs by react-hooks/refs
  const { setScroller: setTableScroller, measure: measureRow, ...desktop } = useWindowedRows(rows.length, estimateRowHeight);
  const { setScroller: setListScroller, measure: measureCard, ...mobile } = useWindowedRows(rows.length, estimateRowHeight + 16);

  if (data.length === 0) return <>{emptyState}</>;

  const handleKeyDown = (e: KeyboardEvent, row: T) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    onRowClick?.(row);
  };

  const spacer = (height: number) =>
    height > 0 && (
      <tr aria-hidden="true">
        <td colSpan={columns.length} style={{ height, padding: 0 }} />
      </tr>
    );

  return (
    <>
      <div
        ref={setTableScroller}
        tabIndex={0}
        role="region"
        aria-label={ariaLabel}
        className={`${SCROLLER} ${maxHeightClass} border border-[var(--line)] bg-[var(--surface)] ${renderMobileCard ? "hidden md:block" : ""}`}
      >
        <table className="w-full border-collapse text-sm" aria-label={ariaLabel} aria-rowcount={rows.length + 1}>
          <thead className="sticky top-0 z-10 bg-[var(--surface-2)]">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sortable = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={!sortable ? undefined : sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : "none"}
                      className={`border-b border-[var(--line)] px-4 py-3 text-start text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] ${header.column.columnDef.meta?.className ?? ""}`}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider hover:text-[var(--text)]"
                        >
                          {content}
                          <Icon className="h-3 w-3" aria-hidden />
                        </button>
                      ) : (
                        content
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {spacer(desktop.before)}
            {desktop.indexes.map((index) => {
              const row = rows[index];
              if (!row) return null;
              return (
                <tr
                  key={row.id}
                  ref={measureRow}
                  data-index={index}
                  data-row
                  aria-rowindex={index + 2}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={onRowClick ? (e) => handleKeyDown(e, row.original) : undefined}
                  className={`border-b border-[var(--line)] ${onRowClick ? "cursor-pointer hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]" : ""}`}
                >
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id} className={`px-4 py-3 text-start text-[var(--text)] ${cell.column.columnDef.meta?.className ?? ""}`}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })}
            {spacer(desktop.after)}
          </tbody>
        </table>
      </div>

      {renderMobileCard && (
        <div
          ref={setListScroller}
          tabIndex={0}
          role="region"
          aria-label={ariaLabel}
          className={`${SCROLLER} ${maxHeightClass} md:hidden`}
        >
          <ul style={{ paddingTop: mobile.before, paddingBottom: mobile.after }}>
            {mobile.indexes.map((index) => {
              const row = rows[index];
              if (!row) return null;
              return (
                <li key={row.id} ref={measureCard} data-index={index} className="pb-2">
                  {onRowClick ? (
                    <button
                      type="button"
                      onClick={() => onRowClick(row.original)}
                      className="block w-full cursor-pointer rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 text-start transition hover:border-[var(--line-strong)] hover:bg-[var(--surface-3)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      {renderMobileCard(row.original)}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5">
                      {renderMobileCard(row.original)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
