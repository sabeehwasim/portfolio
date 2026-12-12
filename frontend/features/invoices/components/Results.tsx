"use client";

import { Fragment, useId, useState } from "react";
import { formatDate, formatMoney } from "../format";
import type { InvoiceResult } from "../types";
import { StatusLabel } from "./StatusLabel";

/**
 * What was read, one row per invoice: a table from md up, cards below it. Both are rendered and CSS shows one, so
 * an opened row stays open across the switch.
 */
export function Results({ invoices }: { invoices: InvoiceResult[] }) {
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());
  const id = useId();

  function toggle(index: number) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(index)) next.add(index);
      return next;
    });
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-[14px] border border-dw-line bg-dw-surface md:block">
        <table className="w-full text-left">
          <caption className="sr-only">Invoices</caption>
          <thead className="border-b border-dw-line text-[13px] text-dw-muted">
            <tr>
              <th scope="col" className="py-3 pr-4 pl-5 font-semibold">Status</th>
              <th scope="col" className="py-3 pr-4 font-semibold">Supplier / file</th>
              <th scope="col" className="py-3 pr-4 font-semibold">Invoice no.</th>
              <th scope="col" className="py-3 pr-4 font-semibold">Date</th>
              <th scope="col" className="py-3 pr-4 text-right font-semibold">Total</th>
              <th scope="col" className="py-3 pr-5">
                <span className="sr-only">Lines and notes</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice, index) => {
              const detailsId = `${id}-table-${index}`;
              const isOpen = open.has(index);
              return (
                <Fragment key={index}>
                  <tr className={`border-dw-line align-top ${index > 0 ? "border-t" : ""}`}>
                    <td className="py-3.5 pr-4 pl-5">
                      <StatusLabel status={invoice.status} />
                    </td>
                    <td className="max-w-80 py-3.5 pr-4">
                      <Source invoice={invoice} />
                    </td>
                    <td className="py-3.5 pr-4 whitespace-nowrap">{invoice.number ?? "—"}</td>
                    <td className="py-3.5 pr-4 whitespace-nowrap">{formatDate(invoice.invoiceDate)}</td>
                    <td className="py-3.5 pr-4 text-right font-semibold whitespace-nowrap">
                      {formatMoney(invoice.total, invoice.currency)}
                    </td>
                    <td className="py-2.5 pr-5 text-right">
                      <Toggle invoice={invoice} open={isOpen} controls={detailsId} onToggle={() => toggle(index)} />
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={detailsId}>
                      <td colSpan={6} className="px-5 pb-5">
                        <Details invoice={invoice} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul aria-label="Invoices" className="space-y-3 md:hidden">
        {invoices.map((invoice, index) => {
          const detailsId = `${id}-card-${index}`;
          const isOpen = open.has(index);
          return (
            <li key={index} className="rounded-[14px] border border-dw-line bg-dw-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <StatusLabel status={invoice.status} />
                <span className="font-semibold whitespace-nowrap">{formatMoney(invoice.total, invoice.currency)}</span>
              </div>
              <div className="mt-2">
                <Source invoice={invoice} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 text-[13px]">
                <dt className="text-dw-muted">Invoice no.</dt>
                <dt className="text-dw-muted">Date</dt>
                <dd className="break-words">{invoice.number ?? "—"}</dd>
                <dd>{formatDate(invoice.invoiceDate)}</dd>
              </dl>
              <div className="mt-3">
                <Toggle
                  invoice={invoice}
                  open={isOpen}
                  controls={detailsId}
                  onToggle={() => toggle(index)}
                  className="w-full"
                />
              </div>
              {isOpen && (
                <div id={detailsId} className="mt-3">
                  <Details invoice={invoice} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The supplier, with the file it came from; the file alone when no supplier was read. */
function Source({ invoice }: { invoice: InvoiceResult }) {
  if (!invoice.supplier) return <span className="font-semibold break-words">{invoice.file}</span>;
  return (
    <>
      <span className="block font-semibold">{invoice.supplier}</span>
      <span className="block text-[13px] break-words text-dw-muted">{invoice.file}</span>
    </>
  );
}

type ToggleProps = {
  invoice: InvoiceResult;
  open: boolean;
  controls: string;
  onToggle: () => void;
  className?: string;
};

/** "Show lines", or "Show notes" when no lines were read. Its name says which file, and follows the words shown. */
function Toggle({ invoice, open, controls, onToggle, className = "" }: ToggleProps) {
  if (invoice.lines.length === 0 && invoice.notes.length === 0) return null;
  const words = `${open ? "Hide" : "Show"} ${invoice.lines.length > 0 ? "lines" : "notes"}`;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${words} for ${invoice.file}`}
      onClick={onToggle}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-dw-line px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap hover:border-dw-ink ${className}`}
    >
      {words}
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className={`size-3.5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m4 6 4 4 4-4" />
      </svg>
    </button>
  );
}

/** An opened invoice: its notes, then its lines in a box that scrolls sideways on its own. */
function Details({ invoice }: { invoice: InvoiceResult }) {
  const captionId = useId();
  const lines = invoice.lines;
  const has = {
    date: lines.some((line) => line.date),
    itemCode: lines.some((line) => line.itemCode),
    quantity: lines.some((line) => line.quantity),
    unitPrice: lines.some((line) => line.unitPrice),
  };
  const cell = "py-2 pr-4 align-top";
  return (
    <div className="rounded-xl bg-dw-page/70 p-4">
      {invoice.notes.length > 0 && (
        <ul className="space-y-1">
          {invoice.notes.map((note, index) => (
            // Two notes can read the same (two unreadable dates with the same text), so the index keeps them apart.
            <li key={`${index}-${note}`} className={invoice.status === "check" ? "font-semibold text-dw-danger" : ""}>
              {note}
            </li>
          ))}
        </ul>
      )}
      {lines.length > 0 && (
        <div
          role="region"
          aria-labelledby={captionId}
          tabIndex={0}
          className={`overflow-x-auto ${invoice.notes.length > 0 ? "mt-3" : ""}`}
        >
          <table className="w-full min-w-[560px] text-left text-[13px]">
            <caption id={captionId} className="sr-only">
              Lines of {invoice.file}
            </caption>
            <thead className="text-dw-muted">
              <tr className="border-b border-dw-line">
                <th scope="col" className={`${cell} font-semibold`}>Line</th>
                {has.date && <th scope="col" className={`${cell} font-semibold`}>Date</th>}
                {has.itemCode && <th scope="col" className={`${cell} font-semibold`}>Item code</th>}
                <th scope="col" className={`${cell} font-semibold`}>Description</th>
                {has.quantity && <th scope="col" className={`${cell} text-right font-semibold`}>Quantity</th>}
                {has.unitPrice && <th scope="col" className={`${cell} text-right font-semibold`}>Unit price</th>}
                <th scope="col" className="py-2 text-right align-top font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.number} className="border-b border-dw-line/70 last:border-0">
                  <td className={cell}>{line.number}</td>
                  {has.date && <td className={`${cell} whitespace-nowrap`}>{formatDate(line.date)}</td>}
                  {has.itemCode && <td className={`${cell} whitespace-nowrap`}>{line.itemCode ?? "—"}</td>}
                  <td className={cell}>{line.description}</td>
                  {has.quantity && (
                    <td className={`${cell} text-right whitespace-nowrap`}>
                      {line.quantity === null ? "—" : [line.quantity, line.unit].filter(Boolean).join(" ")}
                    </td>
                  )}
                  {has.unitPrice && (
                    <td className={`${cell} text-right whitespace-nowrap`}>
                      {formatMoney(line.unitPrice, invoice.currency)}
                    </td>
                  )}
                  <td className="py-2 text-right align-top whitespace-nowrap">
                    {formatMoney(line.amount, invoice.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
