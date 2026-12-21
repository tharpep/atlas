import { useMemo, useState, type ReactNode } from "react"
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { filterRows, sortRows, type SortDir } from "@/lib/data-table"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

interface DataTableColumn<T> {
  key: keyof T
  header: string
  cell?: (row: T) => ReactNode
  sortable?: boolean
  align?: "start" | "end"
}

interface DataTableProps<T> {
  rows: T[]
  columns: DataTableColumn<T>[]
  rowKey: (row: T) => string
  filterKeys?: (keyof T)[]
  empty?: ReactNode
  className?: string
}

interface Sort<T> {
  key: keyof T
  dir: SortDir
}

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const

function DataTable<T>({ rows, columns, rowKey, filterKeys, empty, className }: DataTableProps<T>) {
  const [sort, setSort] = useState<Sort<T> | null>(null)
  const [query, setQuery] = useState("")

  const shown = useMemo(() => {
    const filtered = filterKeys ? filterRows(rows, query, filterKeys) : rows
    return sort ? sortRows(filtered, sort.key, sort.dir) : filtered
  }, [rows, query, filterKeys, sort])

  function cycle(key: keyof T) {
    setSort((current) => {
      if (current?.key !== key) return { key, dir: "asc" }
      return current.dir === "asc" ? { key, dir: "desc" } : null
    })
  }

  return (
    <div data-slot="data-table" className={cn("flex min-w-0 max-w-full flex-col gap-3", className)}>
      {filterKeys && (
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter"
          aria-label="Filter rows"
          className="phone:h-[var(--tap-min)] desk:max-w-xs"
        />
      )}
      <div className="rounded-lg border border-line">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => {
                const active = sort?.key === column.key ? sort.dir : null
                const end = column.align === "end"
                return (
                  <TableHead
                    key={String(column.key)}
                    aria-sort={column.sortable ? (active ? ARIA_SORT[active] : "none") : undefined}
                    className={cn(end && "text-right")}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => cycle(column.key)}
                        className={cn(
                          "-mx-1 inline-flex items-center gap-1 rounded-md px-1 outline-none transition-colors hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 phone:min-h-[var(--tap-min)]",
                          end && "flex-row-reverse",
                          active && "text-ink"
                        )}
                      >
                        {column.header}
                        {active === "asc" ? (
                          <ArrowUpIcon className="size-3.5" />
                        ) : active === "desc" ? (
                          <ArrowDownIcon className="size-3.5" />
                        ) : (
                          <ChevronsUpDownIcon className="size-3.5 opacity-60" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={columns.length} className="py-8 text-center whitespace-normal text-muted-foreground">
                  {empty ?? "Nothing to show."}
                </TableCell>
              </TableRow>
            ) : (
              shown.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((column) => (
                    <TableCell key={String(column.key)} className={cn(column.align === "end" && "text-right")}>
                      {column.cell ? column.cell(row) : String(row[column.key] ?? "")}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

export { DataTable }
export type { DataTableColumn, DataTableProps }
