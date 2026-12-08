import { useState, type FormEvent } from 'react';
import { adminPaths } from '../../logic/siteLinks';
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  Drawer,
  Group,
  Modal,
  NativeSelect,
  NumberInput,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { useQueryClient } from '@tanstack/react-query';
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router';
import { todayDate } from '../../components/dates/formatDate';
import { useOnline } from '../../components/OfflineBanner';
import { formatCents } from '../../components/formatMoney';
import { ORDER_STATUSES, type OrderStatus } from '../../logic/model';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type OrderDetail,
  type OrdersListData,
  type OrderSummary,
  type PaymentMethod,
} from '../../logic/orderContracts';
import { fullyPaid, paymentStatus, statusAfterInvoice, statusAfterPayments } from '../../logic/payments';
import { balanceDue } from '../../logic/totals';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ordersKey, siteUrl } from './ordersApi';
import { SheetSave } from '../../components/SheetSave';
import { patch, useInstantSave, type CachePatch } from '../sync/useInstantSave';
import { editedSummary } from './orderForm';

type PaymentKind = 'Confirm payment received';

export const orderDetailKey = (shopId: string, orderId: string) => [...ordersKey(shopId), 'detail', orderId];

/** A payment shown before the Sheet gives it an ID; it can't be removed until the order reloads. */
const UNSAVED_PAYMENT = 'unsaved-';

interface OrderSave {
  action: string;
  payload: unknown;
  label: string;
  order: OrderDetail;
  /** The order as the Sheet will hold it. */
  next: OrderDetail;
  /** Other items the script changes, such as goods whose stock moves. */
  alsoChanges?: string[];
  /** Set when the change emails the customer, so a failed email can say so (D-188). */
  emailed?: string;
}

/**
 * Saves a change to one order at once (D-134): the order page and every loaded Orders list show `next` now,
 * and the save list sends it to the Sheet. Moving between list segments waits for the reload after it saves.
 */
export function useSaveOrder(shopId: string) {
  const client = useQueryClient();
  const save = useInstantSave(shopId);
  return ({ action, payload, label, order, next, alsoChanges = [], emailed }: OrderSave) => {
    const requests = (next.status === 'Request' ? 1 : 0) - (order.status === 'Request' ? 1 : 0);
    const summary = (old: OrderSummary): OrderSummary => ({
      ...editedSummary(old, next),
      status: next.status,
      customerMarkedPaid: next.customerMarkedPaidAt !== '',
      canceledByCustomer: next.canceledByCustomerAt !== '',
      needsReminder: next.needsReminder,
    });
    const lists: CachePatch[] = client
      .getQueryCache()
      .findAll({ queryKey: [...ordersKey(shopId), 'list'] })
      .map(({ queryKey }) =>
        patch<OrdersListData>(queryKey, (old) => ({
          ...old,
          requestCount: Math.max(0, old.requestCount + requests),
          ...(old.overdueCount === undefined ? {} : { overdueCount: Math.max(0, old.overdueCount + Number(Boolean(next.paymentOverdue)) - Number(Boolean(order.paymentOverdue))) }),
          orders: old.orders.map((row) => (row.orderId === order.orderId ? summary(row) : row)),
        })),
      );
    return save({
      action,
      payload,
      label,
      items: [`orders:${order.orderId}`, ...alsoChanges.map((goodId) => `goods:${goodId}`)],
      patches: [patch<OrderDetail>(orderDetailKey(shopId, order.orderId), () => next), ...lists],
      ...(emailed ? { emailed } : {}),
    });
  };
}

/** The order after its payments change, with the status the shop script will work out. */
function withPayments(order: OrderDetail, payments: OrderDetail['payments']): OrderDetail {
  const sum = (list: OrderDetail['payments']) => list.reduce((total, payment) => total + payment.amount, 0);
  // Like the script, count the Payments rows rather than the order's saved amount paid.
  const before = sum(order.payments);
  const after = sum(payments);
  const status = statusAfterPayments(order.status, { total: order.total, deposit: order.depositRequired, before, after });
  return { ...order, payments, amountPaid: after, balanceDue: balanceDue(order.total, after), status, paymentOverdue: status === 'Request' && order.paymentOverdue };
}

/** The script's warning about paying more than is owed; checked here so a payment can save at once. */
function overpayWarnings(order: OrderDetail, cents: number): string[] {
  if (order.total === null) return [];
  const left = order.total - order.payments.reduce((sum, payment) => sum + payment.amount, 0);
  return cents > left ? [`${formatCents(cents)} is more than the ${formatCents(Math.max(left, 0))} balance.`] : [];
}

/** The amount the script counts as paid: the Payments rows, not the order's saved amount paid. */
const paymentsTotal = (order: OrderDetail) => order.payments.reduce((sum, payment) => sum + payment.amount, 0);

/** Said after a change that emails the customer: the email goes out in the background, and only a problem pops up (D-188). */
const emailingNote = (emailing: boolean) => (emailing ? ' The email to the customer is on its way.' : '');

function PaymentForm({
  shopId,
  order,
  onSaved,
}: {
  shopId: string;
  order: OrderDetail;
  onSaved: (status: OrderStatus, emailing: boolean) => void;
}) {
  const saveOrder = useSaveOrder(shopId);
  const owed = Math.max(0, order.balanceDue ?? 0);
  const [amount, setAmount] = useState<string | number>(owed > 0 ? owed / 100 : '');
  const [method, setMethod] = useState<PaymentMethod>('venmo');
  const [date, setDate] = useState(todayDate());
  const [note, setNote] = useState('');
  const canEmail = order.customerEmail !== '';
  const [email, setEmail] = useState(canEmail);
  const [amountError, setAmountError] = useState('');
  const [localWarnings, setLocalWarnings] = useState<string[]>([]);
  const cents = Math.round(Number(amount) * 100);
  // The payment saves at once either way; the save list sends the receipt email in the background (D-134, D-188).
  const emailing = email && canEmail;
  const payload = (override: boolean) => ({
    orderId: order.orderId,
    amount: cents,
    method,
    date,
    note: note.trim(),
    override,
    email: emailing,
    siteUrl: siteUrl(),
  });
  const record = (override: boolean) => {
    const found = override ? [] : overpayWarnings(order, cents);
    setLocalWarnings(found);
    if (found.length > 0) return;
    const payment = { paymentId: `${UNSAVED_PAYMENT}${Date.now()}`, date: date || todayDate(), amount: cents, method, note: note.trim() };
    const next = { ...withPayments(order, [...order.payments, payment]), customerMarkedPaidAt: '' };
    void saveOrder({
      action: 'orders.addPayment',
      payload: payload(override),
      label: `Record a ${formatCents(cents)} payment on order ${order.orderNumber}`,
      order,
      next,
      ...(emailing ? { emailed: `a receipt for order ${order.orderNumber}` } : {}),
    });
    onSaved(next.status, emailing);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!Number.isFinite(cents) || cents < 1) {
      setAmountError('Enter an amount above $0.');
      return;
    }
    setAmountError('');
    record(false);
  };

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="sm">
        <NumberInput
          label="Amount"
          prefix="$"
          decimalScale={2}
          fixedDecimalScale
          min={0}
          allowNegative={false}
          inputMode="decimal"
          value={amount}
          onChange={(value) => {
            setAmount(value);
            setLocalWarnings([]);
          }}
          error={amountError || undefined}
        />
        <NativeSelect
          label="Paid by"
          value={method}
          onChange={(event) => setMethod(event.currentTarget.value as PaymentMethod)}
          data={PAYMENT_METHODS.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }))}
        />
        <TextInput label="Date" type="date" value={date} onChange={(event) => setDate(event.currentTarget.value)} />
        <Textarea label="Note (optional)" autosize minRows={2} maxLength={500} value={note} onChange={(event) => setNote(event.currentTarget.value)} />
        {canEmail && (
          <Checkbox
            label={`Email a receipt to ${order.customerEmail}`}
            checked={email}
            onChange={(event) => setEmail(event.currentTarget.checked)}
          />
        )}
        {localWarnings.length > 0 && (
          <Alert color={STATUS_COLOR.warning} title="Check the amount">
            <Stack gap="sm" align="flex-start">
              {localWarnings.map((warning) => (
                <Text key={warning} size="sm">
                  {warning}
                </Text>
              ))}
              <Button variant="light" onClick={() => record(true)}>
                Save anyway
              </Button>
            </Stack>
          </Alert>
        )}
        <SheetSave label="Save payment" saving={false} />
      </Stack>
    </form>
  );
}

function StatusForm({ current, paid, onSave }: { current: OrderStatus; paid: boolean; onSave: (status: OrderStatus) => void }) {
  const [status, setStatus] = useState<OrderStatus>(current);
  return (
    <Stack gap="sm">
      <Text size="sm">Payments stay as they are. Paid and Complete require the full payment to be recorded.</Text>
      <NativeSelect
        label="Status"
        value={status}
        onChange={(event) => setStatus(event.currentTarget.value as OrderStatus)}
        data={ORDER_STATUSES.filter((value) => value !== 'Confirmed' && value !== 'Pending Deposit').map((value) => ({
          value, label: value, disabled: (value === 'Request' && paid) || (!paid && (value === 'Paid' || value === 'Complete')),
        }))}
      />
      <Button onClick={() => onSave(status)} disabled={status === current}>
        Save status
      </Button>
    </Stack>
  );
}

const nowStatus = (status: OrderStatus) => `The order is now ${status}.`;

/**
 * One row of order actions (D-082): the next step as the main button, Edit as a quiet one, and ⋯ for the rest
 * (paying in full before the deposit, changing the status by hand, canceling). Also payment removal.
 */
export function useOrderActions(shopId: string, order: OrderDetail) {
  const online = useOnline();
  const [notice, say] = useState('');
  const saveOrder = useSaveOrder(shopId);
  const [paying, setPaying] = useState<PaymentKind>();
  const [changingStatus, setChangingStatus] = useState(false);
  // A bottom sheet rather than a dropdown Menu: Menu's positioning code would add 12 KB to the admin's first load.
  const [moreOpen, setMoreOpen] = useState(false);
  const unpriced = order.total === null || order.total <= 0;

  const confirmInvoice = () => {
    const canEmail = order.customerEmail !== '';
    // The confirm box's content is fixed once open, so the checkbox keeps its own state and reports here.
    let email = canEmail;
    modals.openConfirmModal({
      title: 'Send the invoice?',
      children: (
        <Stack gap="sm">
          <Text size="sm">
            Check the total {formatCents(order.total ?? 0)} first. The full balance is due. This stays in Requests until payment is verified.
          </Text>
          {canEmail ? (
            <Checkbox
              label={`Email it to ${order.customerEmail}`}
              defaultChecked
              onChange={(event) => {
                email = event.currentTarget.checked;
              }}
            />
          ) : (
            <Text size="sm">No email on file. After sending, use Text the link or Copy customer link.</Text>
          )}
        </Stack>
      ),
      labels: { confirm: 'Send invoice', cancel: 'Not yet' },
      onConfirm: () => {
        const next = {
          ...order,
          invoiceSentAt: new Date().toISOString(),
          status: statusAfterInvoice(order.status, { total: order.total, deposit: order.depositRequired, paid: paymentsTotal(order) }),
        };
        void saveOrder({
          action: 'orders.sendInvoice',
          payload: { orderId: order.orderId, email, siteUrl: siteUrl() },
          label: `Send the invoice for order ${order.orderNumber}`,
          order,
          next,
          ...(email ? { emailed: `the invoice for order ${order.orderNumber}` } : {}),
        });
        say(`Invoice sent. ${nowStatus(next.status)}${emailingNote(email)}`);
      },
    });
  };

  const confirmNotReceived = () => {
    const canEmail = order.customerEmail !== '';
    let email = canEmail;
    modals.openConfirmModal({
      title: 'Payment hasn’t arrived?',
      children: (
        <Stack gap="sm">
          <Text size="sm">The customer’s invoice will ask for payment again.</Text>
          {canEmail ? (
            <Checkbox
              label={`Email ${order.customerEmail} that it hasn’t arrived`}
              defaultChecked
              onChange={(event) => {
                email = event.currentTarget.checked;
              }}
            />
          ) : (
            <Text size="sm">No email on file. Let the customer know another way.</Text>
          )}
        </Stack>
      ),
      labels: { confirm: 'Mark as not received', cancel: 'Not yet' },
      onConfirm: () => {
        void saveOrder({
          action: 'orders.paymentNotReceived',
          payload: { orderId: order.orderId, email, siteUrl: siteUrl() },
          label: `Mark the payment for order ${order.orderNumber} as not received`,
          order,
          next: { ...order, customerMarkedPaidAt: '', status: paymentStatus(order.status, order.total, paymentsTotal(order)) },
          ...(email ? { emailed: `the payment-not-received note for order ${order.orderNumber}` } : {}),
        });
        say(`Marked the payment as not received.${emailingNote(email)}`);
      },
    });
  };

  const notReceivedButton = (
    <Button size="compact-sm" variant="default" onClick={confirmNotReceived}>
      Payment hasn’t arrived
    </Button>
  );

  const setStatus = (status: OrderStatus) => {
    const restoring = status !== 'Canceled' && order.status === 'Canceled';
    const canceling = status === 'Canceled' && order.status !== 'Canceled';
    void saveOrder({
      action: 'orders.setStatus',
      payload: { orderId: order.orderId, status },
      label: `Change order ${order.orderNumber} to ${status}`,
      order,
      next: { ...order, status: paymentStatus(status, order.total, order.amountPaid), paymentOverdue: status === 'Request' && order.paymentOverdue, ...(restoring ? { canceledByCustomerAt: '' } : {}) },
      // Canceling gives the order's goods back to stock, and restoring takes them again.
      alsoChanges: canceling || restoring ? order.lines.flatMap((line) => line.goodId ?? []) : [],
    });
    say(nowStatus(status));
  };

  const confirmCancel = () =>
    modals.openConfirmModal({
      title: 'Cancel this order?',
      children: <Text size="sm">It leaves your open orders and bake list. Payments stay recorded. You can change the status back later.</Text>,
      labels: { confirm: 'Cancel order', cancel: 'Keep order' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => setStatus('Canceled'),
    });

  const confirmRemovePayment = (paymentId: string, amount: number) =>
    modals.openConfirmModal({
      title: 'Remove this payment?',
      children: <Text size="sm">{`The ${formatCents(amount)} payment comes off the order. An unfinished order returns to Requests if full payment is no longer covered.`}</Text>,
      labels: { confirm: 'Remove payment', cancel: 'Keep it' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => {
        const next = withPayments(
          order,
          order.payments.filter((payment) => payment.paymentId !== paymentId),
        );
        void saveOrder({
          action: 'orders.deletePayment',
          payload: { orderId: order.orderId, paymentId },
          label: `Remove the ${formatCents(amount)} payment from order ${order.orderNumber}`,
          order,
          next,
        });
        say(`Payment removed. ${nowStatus(next.status)}`);
      },
    });

  const primary = (() => {
    switch (order.status) {
      case 'Request':
        if (order.invoiceSentAt !== '' && !unpriced) {
          return <Button onClick={() => setPaying('Confirm payment received')}>Confirm payment received</Button>;
        }
        return (
          <Stack gap={4}>
            <Button onClick={confirmInvoice} disabled={unpriced}>
              Send invoice
            </Button>
            {unpriced && <Text size="sm">Set a total above $0 before requesting payment.</Text>}
          </Stack>
        );
      case 'Pending Deposit':
      case 'Confirmed':
        return (
          <Button onClick={() => setPaying('Confirm payment received')}>
            Confirm payment received
          </Button>
        );
      case 'Paid':
        return (
          <Button disabled={!fullyPaid(order.total, order.amountPaid)} onClick={() => setStatus('Complete')}>
            Mark complete
          </Button>
        );
      case 'Complete':
      case 'Canceled':
        return null;
    }
  })();

  const actionBar = (
    <Stack gap="sm">
      <Group gap="sm" align="flex-start">
        {primary}
        <Button
          component={Link}
          to={adminPaths.orderEdit(order.orderId)}
          variant="default"
          leftSection={<IconPencil aria-hidden size={18} />}
        >
          Edit order
        </Button>
        <ActionIcon variant="default" size={44} aria-label="More order actions" onClick={() => setMoreOpen(true)}>
          <IconDots aria-hidden size={20} />
        </ActionIcon>
      </Group>
      <Drawer opened={moreOpen} onClose={() => setMoreOpen(false)} position="bottom" title="More actions">
        <Stack gap="sm">
          {order.status === 'Request' && !unpriced && order.invoiceSentAt === '' && (
            <Button
              variant="default"
              onClick={() => {
                setMoreOpen(false);
                setPaying('Confirm payment received');
              }}
            >
              Confirm payment received
            </Button>
          )}
          <Button
            variant="default"
            onClick={() => {
              setMoreOpen(false);
              setChangingStatus(true);
            }}
          >
            Change status
          </Button>
          {order.status !== 'Canceled' && (
            <Button
              variant="light"
              color={STATUS_COLOR.error}
              onClick={() => {
                setMoreOpen(false);
                confirmCancel();
              }}
            >
              Cancel order
            </Button>
          )}
        </Stack>
      </Drawer>
      {!online && (order.status === 'Request' || order.customerMarkedPaidAt) && (
        <Text size="sm">You’re offline. Changes and customer emails are sent when you’re back online.</Text>
      )}
      {notice && (
        <Alert color={STATUS_COLOR.success} role="status">
          {notice}
        </Alert>
      )}
      <Drawer opened={paying !== undefined} onClose={() => setPaying(undefined)} position="bottom" title={paying}>
        {paying && (
          <PaymentForm
            shopId={shopId}
            order={order}
            onSaved={(status, emailing) => {
              setPaying(undefined);
              say(`Payment recorded. ${nowStatus(status)}${emailingNote(emailing)}`);
            }}
          />
        )}
      </Drawer>
      <Modal opened={changingStatus} onClose={() => setChangingStatus(false)} title="Change status">
        <StatusForm
          paid={fullyPaid(order.total, order.amountPaid)}
          current={order.status}
          onSave={(status) => {
            setChangingStatus(false);
            setStatus(status);
          }}
        />
      </Modal>
    </Stack>
  );

  const removePaymentButton = (paymentId: string, amount: number) => (
    <ActionIcon
      variant="subtle"
      size={44}
      aria-label={`Remove the ${formatCents(amount)} payment`}
      disabled={paymentId.startsWith(UNSAVED_PAYMENT)}
      onClick={() => confirmRemovePayment(paymentId, amount)}
    >
      <IconTrash aria-hidden size={20} />
    </ActionIcon>
  );

  return { actionBar, removePaymentButton, notReceivedButton };
}
