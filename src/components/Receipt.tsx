/**
 * The printable receipt (plan Section 10.2, P5-T03 part 3), shared by the customer's order page and the baker's
 * order screen. It's added to the page only when asked for, shown only on paper (print.css), and always black on white.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Text, Title } from '@mantine/core';
import { groupOrderLines } from '../logic/addOns';
import { longDate } from './dates/formatDate';
import { formatCents } from './formatMoney';
import { PrintSheetHelp, usePrintSheet } from './PrintSheet';
import '../styles/print.css';

export interface ReceiptData {
  shopName: string;
  orderNumber: string;
  customerName: string;
  /** An add-on line (ADDON-01) carries the line number of its good in `addOnFor`. */
  lines: { goodName: string; variant: string; qty: number; lineTotal: number | null; itemNote: string; addOnFor?: number | null; lineNo?: number }[];
  subtotal: number | null;
  /** Discounts are negative. */
  adjustments: { name: string; amount: number }[];
  total: number | null;
  /** `method` is already in words, like "Venmo". */
  payments: { date: string | null; amount: number; method?: string }[];
  amountPaid: number;
  balanceDue: number | null;
}

const PRINTING_CLASS = 'bd-receipt-printing';
const money = (cents: number | null) => (cents === null ? 'Not priced' : formatCents(cents));
const signed = (cents: number) => (cents < 0 ? `−${formatCents(-cents)}` : formatCents(cents));

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr className={strong ? 'bd-strong' : undefined}>
      <td>{label}</td>
      <td className="bd-money">{value}</td>
    </tr>
  );
}

function ReceiptLine({ line, addOn = false }: { line: ReceiptData['lines'][number]; addOn?: boolean }) {
  return (
    <tr className={addOn ? 'bd-addon-line' : undefined}>
      <td>
        <div>
          {addOn ? '+ ' : ''}
          {line.qty} × {line.goodName}
          {line.variant ? ` (${line.variant})` : ''}
        </div>
        {line.itemNote && <em>{line.itemNote}</em>}
      </td>
      <td className="bd-money">{money(line.lineTotal)}</td>
    </tr>
  );
}

function Receipt({ receipt, printedOn }: { receipt: ReceiptData; printedOn: string }) {
  return (
    <article className="bd-paper bd-print-only" aria-label="Receipt">
      <header className="bd-report-header">
        <Title order={2} size="h3">
          {receipt.shopName}
        </Title>
        <Title order={3} size="h4">
          Receipt
        </Title>
        <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
          Order {receipt.orderNumber} · {receipt.customerName}
        </Text>
        <Text size="sm">Printed {printedOn}</Text>
      </header>
      <table className="bd-report bd-report-narrow">
        <thead>
          <tr>
            <th>Item</th>
            <th className="bd-money">Amount</th>
          </tr>
        </thead>
        <tbody>
          {groupOrderLines(receipt.lines).flatMap((group, index) => [
            <ReceiptLine key={index} line={group.line} />,
            ...group.addOns.map((addOn, addOnIndex) => <ReceiptLine key={`${index}-${addOnIndex}`} line={addOn} addOn />),
          ])}
          <Line label="Subtotal" value={money(receipt.subtotal)} />
          {receipt.adjustments.map((adjustment, index) => (
            <Line key={index} label={adjustment.name} value={signed(adjustment.amount)} />
          ))}
          <Line label="Total" value={money(receipt.total)} strong />
        </tbody>
      </table>
      <table className="bd-report bd-report-narrow bd-report-footer">
        <thead>
          <tr>
            <th>Payments</th>
            <th className="bd-money">Amount</th>
          </tr>
        </thead>
        <tbody>
          {receipt.payments.map((payment, index) => (
            <Line
              key={index}
              label={[payment.date ? longDate(payment.date) : 'Payment', payment.method].filter(Boolean).join(' · ')}
              value={formatCents(payment.amount)}
            />
          ))}
          <Line label="Paid so far" value={formatCents(receipt.amountPaid)} />
          {receipt.balanceDue === 0 ? (
            <Line label="Paid in full" value="" strong />
          ) : (
            <Line label="Balance due" value={money(receipt.balanceDue)} strong />
          )}
        </tbody>
      </table>
    </article>
  );
}

/** A button that adds the receipt to the page and opens the phone's print sheet (print or save as PDF). */
export function PrintReceipt({ label, receipt }: { label: string; receipt: ReceiptData }) {
  const [requests, setRequests] = useState(0);
  const asked = requests > 0;
  const { print, blocked, dismiss } = usePrintSheet();

  useEffect(() => {
    if (!asked) return undefined;
    document.body.classList.add(PRINTING_CLASS);
    return () => document.body.classList.remove(PRINTING_CLASS);
  }, [asked]);

  useEffect(() => {
    if (requests > 0) print();
  }, [requests, print]);

  const printedOn = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <>
      <Button variant="light" w="fit-content" onClick={() => setRequests((count) => count + 1)}>
        {label}
      </Button>
      {blocked && <PrintSheetHelp onClose={dismiss} />}
      {asked && createPortal(<Receipt receipt={receipt} printedOn={printedOn} />, document.body)}
    </>
  );
}
