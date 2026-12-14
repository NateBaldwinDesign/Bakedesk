/** The Bake List: the same component is the on-screen preview and the printout (plan Section 9.3). */
import { Table, Text, Title } from '@mantine/core';
import { bakeItemText, boxContentsText, type BakeListOptions } from '../../logic/printCenter';
import type { BakeList, BakeListRow, BoxToPack } from '../../logic/reports';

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

function ItemRow({ row, options }: { row: BakeListRow | BoxToPack; options: BakeListOptions }) {
  return (
    <Table.Tr className="bd-row">
      <Table.Td>
        <div className="bd-strong">{bakeItemText(row)}</div>
        {'contents' in row && row.contents.length > 0 && <div>Each box: {boxContentsText(row)}</div>}
        {options.notes &&
          row.notes.map((note) => (
            <div key={note}>
              <em>{note}</em>
            </div>
          ))}
      </Table.Td>
      <Table.Td className="bd-money">{row.qty}</Table.Td>
      {options.orderCount && <Table.Td className="bd-money">{row.orderCount}</Table.Td>}
    </Table.Tr>
  );
}

function Section({ heading, rows, options, columns }: { heading: string | null; rows: readonly (BakeListRow | BoxToPack)[]; options: BakeListOptions; columns: number }) {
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

function Head({ first, options }: { first: string; options: BakeListOptions }) {
  return (
    <Table.Thead>
      <Table.Tr>
        <Table.Th>{first}</Table.Th>
        <Table.Th className="bd-money">Qty</Table.Th>
        {options.orderCount && <Table.Th className="bd-money">Orders</Table.Th>}
      </Table.Tr>
    </Table.Thead>
  );
}

export function BakeListSheet({ list, options, shopName, summary, rangeText, printedAt, dayText }: Props) {
  const columns = 2 + (options.orderCount ? 1 : 0);
  const totalHeading = options.splitByDay ? `Total for ${rangeText}` : null;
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

      {list.total.length === 0 && list.boxes.length === 0 ? (
        <Text className="bd-empty">Nothing to bake in these dates.</Text>
      ) : (
        <>
          {list.total.length > 0 && (
            <div className="bd-report-scroll">
              <Table className="bd-report bd-report-narrow" aria-label="To bake">
                <Head first="Item" options={options} />
                {options.splitByDay &&
                  list.days
                    .filter((day) => day.rows.length > 0)
                    .map((day) => <Section key={day.date} heading={dayText(day.date)} rows={day.rows} options={options} columns={columns} />)}
                <Section heading={totalHeading} rows={list.total} options={options} columns={columns} />
              </Table>
            </div>
          )}
          {list.boxes.length > 0 && (
            <section className="bd-report-scroll">
              <Title order={4} size="h5" mt="md">
                Boxes to pack
              </Title>
              <Text size="sm">Fill these from the baked goods above. Their goods are already counted in the list.</Text>
              <Table className="bd-report bd-report-narrow" aria-label="Boxes to pack">
                <Head first="Box" options={options} />
                {options.splitByDay &&
                  list.days
                    .filter((day) => day.boxes.length > 0)
                    .map((day) => <Section key={day.date} heading={dayText(day.date)} rows={day.boxes} options={options} columns={columns} />)}
                <Section heading={totalHeading} rows={list.boxes} options={options} columns={columns} />
              </Table>
            </section>
          )}
        </>
      )}
    </article>
  );
}
