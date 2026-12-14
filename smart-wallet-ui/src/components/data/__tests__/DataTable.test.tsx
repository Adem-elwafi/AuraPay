import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DataTable, { type DataColumnDef } from "../DataTable";

interface Row {
  id: string;
  name: string;
}

const columns: DataColumnDef<Row>[] = [
  { accessorKey: "name", header: "Name", cell: ({ row }) => row.original.name },
];

const rows: Row[] = [
  { id: "1", name: "Charlie" },
  { id: "2", name: "Alpha" },
  { id: "3", name: "Bravo" },
];

const renderTable = (data: Row[], onRowClick?: (row: Row) => void) =>
  render(
    <DataTable
      data={data}
      columns={columns}
      getRowId={(row) => row.id}
      onRowClick={onRowClick}
      renderMobileCard={(row) => <span>card {row.name}</span>}
      emptyState={<p>Nothing here</p>}
      ariaLabel="People"
    />
  );

const bodyRows = (container: HTMLElement) => Array.from(container.querySelectorAll("tbody tr[data-row]"));
const names = (container: HTMLElement) => bodyRows(container).map((tr) => tr.textContent);

describe("DataTable", () => {
  it("renders only the empty state when there is no data", () => {
    renderTable([]);
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("sorts on header click and reflects it in aria-sort", () => {
    const { container } = renderTable(rows);
    const header = screen.getByRole("columnheader", { name: /name/i });
    const button = within(header).getByRole("button");
    expect(header).toHaveAttribute("aria-sort", "none");
    expect(names(container)).toEqual(["Charlie", "Alpha", "Bravo"]);

    fireEvent.click(button);
    expect(header).toHaveAttribute("aria-sort", "ascending");
    expect(names(container)).toEqual(["Alpha", "Bravo", "Charlie"]);

    fireEvent.click(button);
    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(names(container)).toEqual(["Charlie", "Bravo", "Alpha"]);
  });

  it("reports row clicks from the table, the keyboard and the mobile card", () => {
    const onRowClick = vi.fn();
    const { container } = renderTable(rows, onRowClick);

    fireEvent.click(bodyRows(container)[0]);
    fireEvent.keyDown(bodyRows(container)[1], { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "card Bravo" }));

    expect(onRowClick.mock.calls.map(([row]) => row.id)).toEqual(["1", "2", "3"]);
  });

  it("does not put all 500 rows in the DOM", () => {
    const many = Array.from({ length: 500 }, (_, i) => ({ id: String(i), name: `Row ${i}` }));
    const { container } = renderTable(many);

    expect(bodyRows(container).length).toBeGreaterThan(0);
    expect(bodyRows(container).length).toBeLessThan(50);
    expect(container.querySelectorAll("li").length).toBeLessThan(50);
    expect(screen.getByRole("table")).toHaveAttribute("aria-rowcount", "501");
  });
});
