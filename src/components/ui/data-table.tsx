import React, { useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../lib/utils';

interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  emptyMessage?: string;
  maxHeightClassName?: string;
  onRowClick?: (row: TData) => void;
  getRowClassName?: (row: TData) => string;
  getRowKey?: (row: TData, index: number) => string;
  initialSorting?: SortingState;
}

export function DataTable<TData>({
  data,
  columns,
  emptyMessage = 'No records match the active filter.',
  maxHeightClassName,
  onRowClick,
  getRowClassName,
  getRowKey,
  initialSorting = []
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  return (
    <div className={cn('rg-surface-flat rounded-xl overflow-x-auto', maxHeightClassName)}>
      <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
        <thead className="sticky top-0 z-10 bg-[#121319] border-b border-white/[0.11] text-[#f5f3ef]/62">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    scope="col"
                    className={cn(
                      'py-2.5 px-3.5 font-medium whitespace-nowrap',
                      (header.column.columnDef.meta as { align?: 'right' | 'left' } | undefined)?.align === 'right' &&
                        'text-right'
                    )}
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 hover:text-[#e3c28d] transition-colors cursor-pointer"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-[#e3c28d]" />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="w-3 h-3 text-[#e3c28d]" />
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-45" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-xs text-[#f5f3ef]/55">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row, idx) => {
              const rowData = row.original;
              const customCls = getRowClassName ? getRowClassName(rowData) : '';
              return (
                <tr
                  key={getRowKey ? getRowKey(rowData, idx) : row.id}
                  onClick={onRowClick ? () => onRowClick(rowData) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(rowData);
                          }
                        }
                      : undefined
                  }
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'transition-colors align-top',
                    onRowClick && 'cursor-pointer hover:bg-white/[0.04]',
                    !onRowClick && 'hover:bg-white/[0.025]',
                    customCls
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        'py-2.5 px-3.5',
                        (cell.column.columnDef.meta as { align?: 'right' | 'left' } | undefined)?.align === 'right' &&
                          'text-right'
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
