"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";

export interface AdminRecord {
  id: string;
  title: string;
  cells: ReactNode[];
  searchable?: string;
  status?: string;
  detail?: ReactNode;
}

const PAGE_SIZE = 12;

export default function AdminRecordTable({
  label,
  columns,
  records,
  searchLabel,
  filters,
  filterLabel = "Status",
  empty,
  workspace = false,
  workspaceLabels,
  selectedRecord,
}: {
  label: string;
  columns: string[];
  records: AdminRecord[];
  searchLabel?: string;
  filters?: { value: string; label: string }[];
  filterLabel?: string;
  empty: string;
  workspace?: boolean;
  workspaceLabels?: { open: string; back: string };
  selectedRecord?: string;
}) {
  const tableId = useId();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(selectedRecord ?? null);
  const activeRecord = workspace ? records.find((record) => record.id === expanded && record.detail != null) : undefined;
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const lastTrigger = useRef<string | null>(null);

  useEffect(() => {
    if (activeRecord) reviewTitle.current?.focus();
    else if (lastTrigger.current) {
      document.getElementById(lastTrigger.current)?.focus();
      lastTrigger.current = null;
    }
  }, [activeRecord]);
  const matching = records.filter((row) =>
    (!status || row.status === status) &&
    (row.searchable ?? row.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  const paginate = Boolean(searchLabel);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(matching.length / PAGE_SIZE) - 1));
  const start = paginate ? currentPage * PAGE_SIZE : 0;
  const visible = paginate ? matching.slice(start, start + PAGE_SIZE) : matching;
  const hasDetails = records.some((row) => row.detail != null);
  const colCount = columns.length + (hasDetails ? 1 : 0);

  function resetPosition() {
    setPage(0);
    setExpanded(null);
  }

  if (activeRecord) {
    return (
      <section className="admin-review-workspace">
        <header className="admin-review-workspace-header">
          <button type="button" className="admin-row-action" onClick={() => setExpanded(null)}>
            <span aria-hidden="true">&larr;</span> {workspaceLabels?.back ?? "Back to queue"}
          </button>
          <h2 ref={reviewTitle} tabIndex={-1}>{activeRecord.title}</h2>
        </header>
        <div className="admin-review-workspace-body">{activeRecord.detail}</div>
      </section>
    );
  }

  return (
    <div className="admin-card admin-records">
      {searchLabel || filters?.length ? (
        <div className="admin-record-filters">
          {searchLabel ? (
            <label>
              <span>{searchLabel}</span>
              <input type="search" value={query} onChange={(event) => {
                setQuery(event.target.value);
                resetPosition();
              }} />
            </label>
          ) : null}
          {filters?.length ? (
            <label>
              <span>{filterLabel}</span>
              <select value={status} onChange={(event) => {
                setStatus(event.target.value);
                resetPosition();
              }}>
                <option value="">All statuses</option>
                {filters.map((filter) => <option key={filter.value} value={filter.value}>{filter.label}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}
      {visible.length ? (
        <div className="admin-record-scroll" role="region" aria-label={label} tabIndex={0}>
          <table aria-label={label} className="admin-record-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                {columns.map((column) => <th key={column} scope="col" role="columnheader">{column}</th>)}
                {hasDetails ? <th scope="col"><span className="sr-only">Details</span></th> : null}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {visible.map((row) => {
                const detailId = tableId + "-" + row.id;
                const open = expanded === row.id;

                return (
                  <Fragment key={row.id}>
                    <tr role="row" data-expanded={open}>
                      {row.cells.map((cell, index) => index === 0 ? (
                        <th key={columns[index]} scope="row" role="rowheader">{cell}</th>
                      ) : (
                        <td key={columns[index]} role="cell"><span className="admin-mobile-cell-label" aria-hidden="true">{columns[index]}</span>{cell}</td>
                      ))}
                      {hasDetails ? (
                        <td role="cell" className="admin-row-controls">
                          {row.detail != null ? (
                            <button type="button" id={detailId + "-inspect"} className="admin-row-action" aria-label={(workspaceLabels ? `${workspaceLabels.open} ` : open ? "Close " : "Inspect ") + row.title}
                              aria-expanded={workspace ? undefined : open} aria-controls={workspace ? undefined : detailId} onClick={() => {
                                if (workspace) lastTrigger.current = detailId + "-inspect";
                                setExpanded(open ? null : row.id);
                              }}>
                              {workspace ? workspaceLabels?.open ?? "Open review" : open ? "Close" : "Inspect"}
                            </button>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                    {!workspace && row.detail != null ? (
                      <tr role="row" id={detailId} hidden={!open} className="admin-evidence-row">
                        <td role="cell" colSpan={colCount}><div className="admin-evidence">{row.detail}</div></td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="admin-record-empty" role="status">{records.length ? "No records match these filters." : empty}</p>
      )}
      {paginate && matching.length ? (
        <div className="admin-record-paging">
          <p aria-live="polite">Showing {start + 1}–{start + visible.length} of {matching.length}</p>
          {matching.length > PAGE_SIZE ? (
            <div className="flex gap-2">
              <button type="button" className="admin-row-action" disabled={currentPage === 0} onClick={() => {
                setExpanded(null);
                setPage(currentPage - 1);
              }}>Previous</button>
              <button type="button" className="admin-row-action" disabled={start + visible.length >= matching.length} onClick={() => {
                setExpanded(null);
                setPage(currentPage + 1);
              }}>Next</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
