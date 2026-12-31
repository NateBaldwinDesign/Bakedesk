import { APP_NAME } from '../../config';
import type { ReactNode } from 'react';
import { Alert, Anchor, Badge, Button, Card, CopyButton, Group, Stack, Text, Title } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ApiError, friendlyError, ping } from '../../api/client';
import { clockTime, longDate, todayDate } from '../../components/dates/formatDate';
import { formatCents } from '../../components/formatMoney';
import { PrintReceipt } from '../../components/Receipt';
import { groupOrderLines, isAddOnLine } from '../../logic/addOns';
import { addDays } from '../../logic/availability';
import { HAND_OVER_REMINDER } from '../../logic/delivery';
import { balanceOwed } from '../../logic/autoComplete';
import { textReminderReasons, type TextReminderReason } from '../../logic/reminders';
import { paymentMethodLabel, type OrderDetail } from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { useDrops } from '../drops/dropsApi';
import { InspirationPhotos } from './InspirationPhotos';
import { useOrderActions, useSaveOrder } from './OrderActions';
import { OrderStatusBadge } from './OrderStatusBadge';
import { siteUrl, useOrder } from './ordersApi';
import { orderLink } from '../../logic/email';
import classes from './OrderDetailScreen.module.css';
import { BakeryLoader } from '../../components/BakeryLoader';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' } as const;
const money = (cents: number | null) => (cents === null ? 'Not priced yet' : formatCents(cents));

/** Back goes to the Orders page (ADMIN-ORDERS-02). */
function BackToOrders() {
  return (
    <Button
      component={Link}
      to="/admin/orders"
      variant="subtle"
      leftSection={<IconChevronLeft aria-hidden size={20} />}
      mih={44}
      px="xs"
      style={{ alignSelf: 'flex-start' }}
    >
      Back to Orders
    </Button>
  );
}

/** A headed group, set apart by space rather than a box (D-082). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="xs" component="section" aria-label={title}>
      <Title order={2} size="h4">
        {title}
      </Title>
      {children}
    </Stack>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <Group justify="space-between" wrap="nowrap" gap="sm">
      <Text size="sm" fw={strong ? 600 : undefined}>
        {label}
      </Text>
      {/* Totals are set in the heading font, like the price board at a farm stand. */}
      <Text size={strong ? 'lg' : 'sm'} fw={strong ? 650 : undefined} ff={strong ? 'heading' : undefined} style={{ flexShrink: 0 }}>
        {value}
      </Text>
    </Group>
  );
}

const phoneDigits = (phone: string) => phone.replace(/[^\d+]/g, '');

function ContactSection({ order }: { order: OrderDetail }) {
  const digits = phoneDigits(order.customerPhone);
  return (
    <Section title="Contact">
      {digits && (
        <Group gap="md">
          <Anchor href={`tel:${digits}`} mih={44} display="inline-flex" style={{ alignItems: 'center' }}>
            Call {order.customerPhone}
          </Anchor>
          <Anchor href={`sms:${digits}`} mih={44} display="inline-flex" style={{ alignItems: 'center' }}>
            Text
          </Anchor>
        </Group>
      )}
      {order.customerEmail && (
        <Anchor href={`mailto:${order.customerEmail}`} mih={44} display="inline-flex" style={{ alignItems: 'center', ...wrap }}>
          {order.customerEmail}
        </Anchor>
      )}
      {!digits && !order.customerEmail && (
        <Text size="sm" c="dimmed">
          No phone or email on file.
        </Text>
      )}
      {order.invoiceToken && (
        <Group gap="sm" mt="xs">
          <CopyCustomerLink token={order.invoiceToken} />
          {digits && (
            <Button component="a" variant="light" href={textLink(order.customerPhone, order.customerName, order.orderNumber, order.invoiceToken)}>
              Text the link
            </Button>
          )}
        </Group>
      )}
    </Section>
  );
}

function dueLine(order: OrderDetail): string {
  if (!order.dueDate) return 'No due date';
  return order.dueTime ? `${longDate(order.dueDate)} at ${clockTime(order.dueTime)}` : longDate(order.dueDate);
}

function TotalsSection({ order }: { order: OrderDetail }) {
  // The one boxed group on the page: the money is what the baker checks most.
  return (
    <Card component="section" aria-label="Totals" padding="lg" bg="var(--bd-card)">
      <Stack gap="xs">
      <Row label="Subtotal" value={money(order.subtotal)} />
      {order.adjustments.map((adjustment, index) => (
        <Row
          key={`${adjustment.name}-${index}`}
          label={adjustment.name}
          value={adjustment.kind === 'discount' ? `−${formatCents(Math.abs(adjustment.amount))}` : formatCents(adjustment.amount)}
        />
      ))}
      <Row label="Total" value={money(order.total)} strong />
      <Row label="Paid so far" value={formatCents(order.amountPaid)} />
      <Row label="Balance due" value={money(order.balanceDue)} strong />
      </Stack>
    </Card>
  );
}

/** The customer's private order page, on this same site (D-060). */
export const customerLink = (token: string, site = siteUrl()) => orderLink(site, token);

function CopyCustomerLink({ token }: { token: string }) {
  return (
    <CopyButton value={customerLink(token)}>
      {({ copied, copy }) => (
        <Button variant="light" onClick={copy}>
          {copied ? 'Link copied' : 'Copy customer link'}
        </Button>
      )}
    </CopyButton>
  );
}

/** An iPhone Messages link with the order link ready to send (plan Section 10.4). */
export function textLink(phone: string, name: string, orderNumber: string, token: string): string {
  return smsLink(phone, `Hi ${name}, here’s your order ${orderNumber}: ${customerLink(token)}`);
}

function smsLink(phone: string, message: string): string {
  const number = phone.trim().startsWith('+') ? `+${phone.replace(/\D/g, '')}` : phone.replace(/\D/g, '');
  return `sms:${number}&body=${encodeURIComponent(message)}`;
}

/** The reminder the script would have emailed, as a text (P6-T02). */
export function reminderText(order: OrderDetail): string {
  const day = order.dueDate ? longDate(order.dueDate) : 'soon';
  const when = order.needsReminder.includes('pickup') ? `tomorrow, ${day}` : `on ${day}`;
  const balance = order.needsReminder.includes('balance') && order.balanceDue ? ` Payment of ${formatCents(order.balanceDue)} must be received${order.paymentDueDate ? ` by ${longDate(order.paymentDueDate)}` : ''}. Unpaid orders will be canceled and cannot be fulfilled.` : '';
  const link = order.invoiceToken ? ` Your order: ${customerLink(order.invoiceToken)}` : '';
  return `Hi ${order.customerName}, a reminder that your order ${order.orderNumber} is ${when}.${balance}${link}`;
}

function ReminderNeeded({ shopId, order }: { shopId: string; order: OrderDetail }) {
  const saveOrder = useSaveOrder(shopId);
  const done = () =>
    void saveOrder({
      action: 'orders.markReminded',
      payload: { orderId: order.orderId },
      label: `Mark order ${order.orderNumber} as reminded`,
      order,
      next: { ...order, needsReminder: [] },
    });
  const canText = /\d/.test(order.customerPhone);
  return (
    <Alert color={STATUS_COLOR.warning} title="Needs reminder">
      <Stack gap="sm">
        <Text size="sm">
          This order has no email, so {APP_NAME} can’t send the reminder. {canText ? 'Text the customer instead.' : 'Call the customer, then mark it done.'}
        </Text>
        {canText ? (
          <Button component="a" variant="light" w="fit-content" href={smsLink(order.customerPhone, reminderText(order))} onClick={done}>
            Text reminder
          </Button>
        ) : (
          <Button variant="light" w="fit-content" onClick={done}>
            Mark as reminded
          </Button>
        )}
      </Stack>
    </Alert>
  );
}

const REASON_TEXT: Record<TextReminderReason, string> = {
  unpaid: 'Payment not verified',
  owes: 'Money still owed',
  soon: 'Due soon',
  past: 'Date has passed',
};

/** A friendly text for a reminder the baker sends by hand (OR-02). */
export function manualReminderText(order: OrderDetail, today: string): string {
  const due = order.dueDate;
  const kind = order.fulfillment === 'delivery' ? 'delivery' : 'pickup';
  let when = '';
  if (due !== null) {
    if (due < today) when = ` Your ${kind} date was ${longDate(due)}. Let me know when works for you.`;
    else if (due === today) when = ` Your ${kind} is today.`;
    else if (due === addDays(today, 1)) when = ` Your ${kind} is tomorrow, ${longDate(due)}.`;
    else when = ` Your ${kind} is on ${longDate(due)}.`;
  }
  const owed = (order.balanceDue ?? 0) > 0
    ? ` Balance due: ${formatCents(order.balanceDue ?? 0)}.${order.paymentDueDate ? ` Payment must be received by ${longDate(order.paymentDueDate)}. Unpaid orders will be canceled and cannot be fulfilled.` : ''}`
    : '';
  if (order.status === 'Request' || order.status === 'Pending Deposit' || order.status === 'Confirmed') {
    when = due ? ` Requested ${kind} date: ${longDate(due)}.` : '';
  }
  const link = order.invoiceToken ? ` Your order: ${customerLink(order.invoiceToken)}` : '';
  return `Hi ${order.customerName}, a reminder about your order ${order.orderNumber}.${when}${owed}${link}`;
}

/** Opens the baker's own Messages app with a reminder ready to send. Nothing is saved or sent by BakeDesk. */
function TextAReminder({ order }: { order: OrderDetail }) {
  const today = todayDate();
  const reasons = textReminderReasons(order, today);
  if (reasons.length === 0 || !/\d/.test(order.customerPhone)) return null;
  return (
    <Group gap="sm">
      <Button component="a" variant="light" href={smsLink(order.customerPhone, manualReminderText(order, today))}>
        Text a reminder
      </Button>
      <Text size="sm" c="dimmed">
        {reasons.map((reason) => REASON_TEXT[reason]).join(' · ')}
      </Text>
    </Group>
  );
}

function OrderReceipt({ shopId, order }: { shopId: string; order: OrderDetail }) {
  const shop = useQuery({ queryKey: ['ping', shopId], queryFn: ({ signal }) => ping(shopId, { signal }), staleTime: 5 * 60_000 });
  return (
    <PrintReceipt
      label="Print receipt"
      receipt={{
        ...order,
        shopName: shop.data?.data.shopName || 'Your shop',
        adjustments: order.adjustments.map(({ name, kind, amount }) => ({ name, amount: kind === 'discount' ? -Math.abs(amount) : amount })),
        payments: order.payments.map(({ date, amount, method }) => ({ date, amount, method: paymentMethodLabel(method) })),
      }}
    />
  );
}

/** The order number, due date and fulfillment in one plain sentence under the name. */
function summaryLine(order: OrderDetail): string {
  const due = order.dueDate ? `due ${dueLine(order)}` : 'no due date yet';
  // A new order gets its number from the shop script once it saves (D-215).
  const which = order.orderNumber ? `Order ${order.orderNumber}` : 'New order (number coming)';
  return `${which}, ${due}, ${order.fulfillment === 'delivery' ? 'delivery' : 'pickup'}`;
}

/**
 * Who, what state, and the next step lead the page; the details follow, grouped by space (D-082).
 * Wide screens put the details in two columns: contact and due on the right, items and money on the left.
 */
function OrderBody({ shopId, order }: { shopId: string; order: OrderDetail }) {
  const { actionBar, removePaymentButton, notReceivedButton } = useOrderActions(shopId, order);
  const dropName = useDrops(shopId).data?.drops.find((drop) => drop.dropId === order.dropId)?.name;
  return (
    <Stack gap="section">
      <Stack gap="md" component="header">
        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="md">
          <Stack gap={4} style={{ minWidth: 0 }}>
            <Title order={1} style={wrap}>
              {order.customerName || 'No name'}
            </Title>
            <Text c="dimmed" style={wrap}>
              {summaryLine(order)}
            </Text>
            {dropName && (
              <Text c="dimmed" style={wrap}>
                Drop: {dropName}
              </Text>
            )}
          </Stack>
          <OrderStatusBadge status={order.status} size="lg" />
        </Group>
        {order.isTest === true && (
          <Alert color={STATUS_COLOR.warning} title="Test order">
            Made with your test link. It stays out of your reports, prints and stock. Emails to the customer say Test order.
          </Alert>
        )}
        {((order.status === 'Canceled' && order.canceledByCustomerAt) || balanceOwed(order)) && (
          <Group gap="xs">
            {order.status === 'Canceled' && order.canceledByCustomerAt && (
              <Badge color={STATUS_COLOR.error} variant="outline">
                Canceled by customer
              </Badge>
            )}
            {balanceOwed(order) && (
              <Badge color={STATUS_COLOR.warning} variant="outline">
                Balance owed
              </Badge>
            )}
          </Group>
        )}
        {order.customerMarkedPaidAt && (
          <Alert color={STATUS_COLOR.warning} title="The customer says they sent payment">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">Check that it arrived, then record the payment. If it didn’t, let the customer know.</Text>
              {notReceivedButton}
            </Stack>
          </Alert>
        )}
        {order.paymentOverdue && (
          <Alert color={STATUS_COLOR.error} title="Payment overdue - check before canceling" role="alert">
            {money(order.balanceDue)} remains unverified. Check your payment account, then record what arrived or cancel this order from More actions. Do not fulfill it.
          </Alert>
        )}
        {order.needsReminder.length > 0 ? <ReminderNeeded shopId={shopId} order={order} /> : <TextAReminder order={order} />}
        {actionBar}
      </Stack>

      <div className={classes.columns}>
        <Stack gap="section" className={classes.side}>
            <ContactSection order={order} />
            <Section title="Due">
              <Text size="sm">{order.paymentDueDate ? `Payment due ${longDate(order.paymentDueDate)}` : 'Payment deadline not set'}</Text>
              <Text size="sm">{dueLine(order)}</Text>
              <Text size="sm">{order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}</Text>
              {order.fulfillment === 'delivery' && order.address && (
                <Text size="sm" style={wrap}>
                  {order.address}
                </Text>
              )}
              {order.handOver && (
                <Text size="sm" fw={600}>
                  {HAND_OVER_REMINDER}
                </Text>
              )}
            </Section>
            {(order.customerNotes || order.internalNotes || order.payments.some((payment) => payment.note.trim())) && (
              <Section title="Notes">
                {order.customerNotes && (
                  <Text size="sm" style={wrap}>
                    <Text span fw={500}>
                      From the customer:{' '}
                    </Text>
                    {order.customerNotes}
                  </Text>
                )}
                {order.internalNotes && (
                  <Text size="sm" style={wrap}>
                    <Text span fw={500}>
                      Your notes:{' '}
                    </Text>
                    {order.internalNotes}
                  </Text>
                )}
                {order.payments.filter((payment) => payment.note.trim()).map((payment) => (
                  <Text key={payment.paymentId} size="sm" style={wrap}>
                    <Text span fw={500}>
                      Your payment note{payment.date ? ` (${longDate(payment.date)})` : ''}:{' '}
                    </Text>
                    {payment.note}
                  </Text>
                ))}
              </Section>
            )}
          </Stack>
        <Stack gap="section" className={classes.main}>
            <Stack gap="lg">
              <Section title="Items">
                {order.lines.length === 0 ? (
                  <Text size="sm" c="dimmed">
                    No items yet.
                  </Text>
                ) : (
                  <Stack gap="sm">
                    {groupOrderLines(order.lines)
                      .flatMap((group) => [group.line, ...group.addOns])
                      .map((line) => (
                      <Stack key={line.lineNo} gap={2} pl={isAddOnLine(line) ? 'lg' : undefined}>
                        <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
                          <Text style={wrap}>
                            {isAddOnLine(line) ? '+ ' : ''}
                            {line.qty} × {line.goodName}
                            {line.variant ? ` (${line.variant})` : ''}
                          </Text>
                          <Text style={{ flexShrink: 0 }}>{money(line.lineTotal)}</Text>
                        </Group>
                        {line.itemNote && (
                          <Text size="sm" c="dimmed" style={wrap}>
                            {line.itemNote}
                          </Text>
                        )}
                      </Stack>
                    ))}
                  </Stack>
                )}
              </Section>
              <TotalsSection order={order} />
            </Stack>
            <Section title="Payments">
              {order.payments.length === 0 ? (
                <Text size="sm" c="dimmed">
                  No payments recorded yet.
                </Text>
              ) : (
                order.payments.map((payment) => (
                  <Stack key={payment.paymentId} gap={0}>
                    <Group wrap="nowrap" gap="xs">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Row
                          label={[payment.date ? longDate(payment.date) : 'No date', paymentMethodLabel(payment.method)].filter(Boolean).join(' · ')}
                          value={formatCents(payment.amount)}
                        />
                      </div>
                      {removePaymentButton(payment.paymentId, payment.amount)}
                    </Group>
                    {payment.note && (
                      <Text size="sm" c="dimmed" style={wrap}>
                        {payment.note}
                      </Text>
                    )}
                  </Stack>
                ))
              )}
              {order.payments.length > 0 && <OrderReceipt shopId={shopId} order={order} />}
            </Section>
            {order.answers.length > 0 && (
              <Section title="Order form answers">
                {order.answers.map((answer, index) => (
                  <Stack key={`${answer.label}-${index}`} gap={0}>
                    <Text size="sm" fw={500} style={wrap}>
                      {answer.label}
                    </Text>
                    <Text size="sm" style={wrap}>
                      {answer.value || '—'}
                    </Text>
                  </Stack>
                ))}
              </Section>
            )}
            {order.photoUrls.length > 0 && (
              <Section title="Inspiration photos">
                <InspirationPhotos urls={order.photoUrls} />
              </Section>
            )}
          </Stack>
      </div>
    </Stack>
  );
}

/** One order, with its next step, payments and status changes (plan Sections 4 and 8). */
export function OrderDetailScreen() {
  const { shopId } = useAdminContext();
  const orderId = useSearchParams()[0].get('id') ?? '';
  const order = useOrder(shopId, orderId);
  const notFound = order.error instanceof ApiError && order.error.code === 'NOT_FOUND';

  return (
    <Stack gap="md">
      <BackToOrders />
      {order.isPending ? (
        <BakeryLoader name="Loading the order" />
      ) : notFound ? (
        <Alert color={STATUS_COLOR.warning} title="Order not found">
          This order may have been removed from your Sheet.
        </Alert>
      ) : order.isError ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load this order">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(order.error)}</Text>
            <Button variant="light" onClick={() => void order.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      ) : (
        <OrderBody shopId={shopId} order={order.data} />
      )}
    </Stack>
  );
}
