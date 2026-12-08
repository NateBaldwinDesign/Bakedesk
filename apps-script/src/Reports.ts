/** `reports.orders`: full orders for the Print Center's Open Orders sheet and Bake List (plan Section 9). */
import { z } from 'zod';
import type { Order } from '../../src/logic/model';
import { reportsDropPayload, reportsOrdersPayload, type PrintOrder, type ReportsOrdersData } from '../../src/logic/reportContracts';
import { textCell } from '../../src/logic/sheetCells';
import { fullyPaid } from '../../src/logic/payments';
import type { ShopEnv } from './Env';
import { answersJson, itemsByOrder, lenientJson, verifiedOrders, type OrderRow } from './Orders';
import { parsePayload, readTable } from './Table';

const questionLabels = z.object({ label: textCell, print_label: textCell });

const FULFILLMENTS: readonly Order['fulfillment'][] = ['pickup', 'delivery', 'shipping'];
const fulfillmentOf = (text: string): Order['fulfillment'] =>
  FULFILLMENTS.find((kind) => kind === text.trim().toLowerCase()) ?? 'pickup';

/** Each question's print label, keyed by the label the answer was saved under. */
function printLabels(env: ShopEnv): Map<string, string> {
  const labels = new Map<string, string>();
  for (const question of readTable(env, 'FormQuestions', questionLabels).rows) {
    if (question.print_label) labels.set(question.label, question.print_label);
  }
  return labels;
}

/** One drop's orders whatever their dates, or every order due in a range (NAV-DROPS-01). */
function reportFilter(payload: unknown): (row: OrderRow) => boolean {
  if (typeof payload === 'object' && payload !== null && 'dropId' in payload) {
    const { dropId } = parsePayload(reportsDropPayload, payload);
    return (row) => row.drop_id === dropId;
  }
  const { from, to } = parsePayload(reportsOrdersPayload, payload);
  return (row) => row.due_date !== null && row.due_date >= from && row.due_date <= to;
}

export function reportOrders(payload: unknown, env: ShopEnv): ReportsOrdersData {
  const wanted = reportFilter(payload);
  const read = verifiedOrders(env);
  const items = itemsByOrder(env);
  const labels = printLabels(env);
  const orders = read.rows.flatMap((row): PrintOrder[] => {
    const dueDate = row.due_date;
    if (dueDate === null || !wanted(row) || row.status === 'Canceled' || row.is_test || !fullyPaid(row.total, row.amount_paid ?? 0)) return [];
    return [
      {
        orderId: row.order_id,
        orderNumber: row.order_number,
        status: row.status,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        dueDate,
        dueTime: row.due_time,
        fulfillment: fulfillmentOf(row.fulfillment),
        address: row.address,
        customerNotes: row.customer_notes,
        internalNotes: row.internal_notes,
        total: row.total,
        amountPaid: row.amount_paid ?? 0,
        answers: lenientJson(row.answers_json, answersJson, []).map(({ label, value }) => ({
          label: labels.get(label) ?? label,
          value: String(value),
        })),
        lines: (items.get(row.order_id) ?? []).map((line) => ({
          goodId: line.good_id || null,
          goodName: line.good_name,
          variant: line.variant,
          qty: line.qty ?? 0,
          unitPrice: line.unit_price,
          itemNote: line.item_note,
          ...(line.addon_for === null ? {} : { addOnFor: line.addon_for }),
        })),
      },
    ];
  });
  return { orders, problems: read.skipped };
}
