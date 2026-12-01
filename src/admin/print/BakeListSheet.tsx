/** The Bake List: the same component is the on-screen preview and the printout (plan Section 9.3). */
import { Table, Text, Title } from '@mantine/core';
import { bakeItemText, type BakeListOptions } from '../../logic/printCenter';
import type { BakeList, BakeListRow } from '../../logic/reports';

interface Props {
  list: BakeList;
  options: BakeListOptions;
  shopName: string;
  /** Dates and statuses, in words. */
  summary: string;
  /** The dates, in words, for the total's heading. */
  rangeText: string;
  printedAt: string;
  /** Day headings in words. */
  dayText: (date: string) => string;
}

function ItemRow({ row, options }: { row: BakeListRow; options: BakeListOptions }) {
  return (
    <Table.Tr className="bd-row">
      <Table.Td>
        <div className="bd-strong">{bakeItemText(row)}</div>
        {options.notes &&
          row.notes.map((note) => (
            <div key={note}>
              <em>{note}</em>
            </div>
          ))}
      </Table.Td>
      <Table.Td className="bd-money">{row.qty}</Table.Td>
      <Table.Td>{row.unitLabel}</Table.Td>
      {options.pieces && <Table.Td className="bd-money">{row.pieces ?? ''}</Table.Td>}
      {options.orderCount && <Table.Td className="bd-money">{row.orderCount}</Table.Td>}
    </Table.Tr>
  );
}

function Section({ heading, rows, options, columns }: { heading: string | null; rows: BakeListRow[]; options: BakeListOptions; columns: number }) {
  return (
    <Table.Tbody className="bd-day-group">
      {heading && (
        <Table.Tr className="bd-day">
          <Table.Th colSpan={columns} scope="colgroup">
            {heading}
          </Table.Th>
        </Table.Tr>
      )}
      {rows.map((row) => (
        <ItemRow key={`${row.name}|${row.variant}`} row={row} options={options} />
      ))}
    </Table.Tbody>
  );
}

export function BakeListSheet({ list, options, shopName, summary, rangeText, printedAt, dayText }: Props) {
  const columns = 3 + (options.pieces ? 1 : 0) + (options.orderCount ? 1 : 0);
  return (
    <article className="bd-paper" aria-label="Bake List">
      <header className="bd-report-header">
        <Title order={2} size="h3">
          {shopName}
        </Title>
        <Title order={3} size="h4">
          Bake List
        </Title>
        <Text size="sm">{summary}</Text>
        <Text size="sm">Printed {printedAt}</Text>
      </header>

      {list.total.length === 0 ? (
        <Text className="bd-empty">Nothing to bake in these dates.</Text>
      ) : (
        <div className="bd-report-scroll">
          <Table className="bd-report bd-report-narrow">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Item</Table.Th>
                <Table.Th className="bd-money">Qty</Table.Th>
                <Table.Th>Unit</Table.Th>
                {options.pieces && <Table.Th className="bd-money">Pieces</Table.Th>}
                {options.orderCount && <Table.Th className="bd-money">Orders</Table.Th>}
              </Table.Tr>
            </Table.Thead>
            {options.splitByDay &&
              list.days.map((day) => (
                <Section key={day.date} heading={dayText(day.date)} rows={day.rows} options={options} columns={columns} />
              ))}
            <Section heading={options.splitByDay ? `Total for ${rangeText}` : null} rows={list.total} options={options} columns={columns} />
          </Table>
        </div>
      )}
    </article>
  );
}
