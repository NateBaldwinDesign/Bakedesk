/** The Open Orders sheet: the same component is the on-screen preview and the printout (plan Section 9.2). */
import { Fragment } from 'react';
import { Table, Text, Title } from '@mantine/core';
import { groupOrderLines, isAddOnLine } from '../../logic/addOns';
import { clockTime, shortDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import { FULFILLMENT_LABELS, itemText, orderDetails, type OpenOrdersOptions } from '../../logic/printCenter';
import type { PrintOrder } from '../../logic/reportContracts';
import type { OpenOrdersReport, ReportOrder } from '../../logic/reports';

export interface SheetOptions extends OpenOrdersOptions {
  groupByDay: boolean;
}

interface Props {
  report: OpenOrdersReport<PrintOrder>;
  options: SheetOptions;
  shopName: string;
  /** Dates and statuses, in words. */
  summary: string;
  printedAt: string;
}

const ordersText = (count: number) => (count === 1 ? '1 order' : `${count} orders`);

function OrderRow({ order, options }: { order: ReportOrder<PrintOrder>; options: SheetOptions }) {
  const details = orderDetails(order, options.internalNotes);
  return (
    <Table.Tr className="bd-row">
      <Table.Td>
        <span className="bd-checkbox" aria-label="Not done" role="img" />
      </Table.Td>
      <Table.Td>
        <div>{shortDate(order.dueDate)}</div>
        {order.dueTime && <div>{clockTime(order.dueTime)}</div>}
      </Table.Td>
      <Table.Td>
        <div className="bd-strong">{order.customerName}</div>
        {options.contact && order.customerPhone && <div>{order.customerPhone}</div>}
        {(order.status === 'Request' || order.status === 'Complete') && <div>{order.status}</div>}
      </Table.Td>
      <Table.Td>
        {groupOrderLines(order.lines)
          .flatMap((group) => [group.line, ...group.addOns])
          .map((line, index) => (
            <div key={index} className={isAddOnLine(line) ? 'bd-addon-item' : undefined}>
              {itemText(line)}
              {line.itemNote.trim() && <em> ({line.itemNote.trim()})</em>}
            </div>
          ))}
      </Table.Td>
      <Table.Td>
        {details.map((line, index) => (
          <div key={index}>{line}</div>
        ))}
      </Table.Td>
      <Table.Td>{FULFILLMENT_LABELS[order.fulfillment]}</Table.Td>
      {options.balance && (
        <Table.Td className="bd-money">{order.balanceDue === null ? 'Not priced' : formatCents(order.balanceDue)}</Table.Td>
      )}
    </Table.Tr>
  );
}

export function OpenOrdersSheet({ report, options, shopName, summary, printedAt }: Props) {
  const columns = options.balance ? 7 : 6;
  return (
    <article className="bd-paper bd-paper-landscape" aria-label="Open Orders sheet">
      <header className="bd-report-header">
        <Title order={2} size="h3">
          {shopName}
        </Title>
        <Title order={3} size="h4">
          Open Orders
        </Title>
        <Text size="sm">{summary}</Text>
        <Text size="sm">Printed {printedAt}</Text>
      </header>

      {report.orderCount === 0 ? (
        <Text className="bd-empty">No orders are due in these dates.</Text>
      ) : (
        <div className="bd-report-scroll">
          <Table className="bd-report">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Done</Table.Th>
                <Table.Th>Due</Table.Th>
                <Table.Th>Customer</Table.Th>
                <Table.Th>Items</Table.Th>
                <Table.Th>Details</Table.Th>
                <Table.Th>Fulfillment</Table.Th>
                {options.balance && <Table.Th className="bd-money">Balance due</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            {options.groupByDay ? (
              report.days.map((day) => (
                <Table.Tbody key={day.date} className="bd-day-group">
                  <Table.Tr className="bd-day">
                    <Table.Th colSpan={columns} scope="colgroup">
                      {shortDate(day.date)} · {ordersText(day.orders.length)}
                    </Table.Th>
                  </Table.Tr>
                  {day.orders.map((order) => (
                    <OrderRow key={order.orderId} order={order} options={options} />
                  ))}
                </Table.Tbody>
              ))
            ) : (
              <Table.Tbody>
                {report.days.map((day) => (
                  <Fragment key={day.date}>
                    {day.orders.map((order) => (
                      <OrderRow key={order.orderId} order={order} options={options} />
                    ))}
                  </Fragment>
                ))}
              </Table.Tbody>
            )}
          </Table>
        </div>
      )}

      <footer className="bd-report-footer">
        <Text fw={700}>
          {ordersText(report.orderCount)}
          {options.balance && ` · ${formatCents(report.balanceDue)} balance due`}
        </Text>
      </footer>
    </article>
  );
}
