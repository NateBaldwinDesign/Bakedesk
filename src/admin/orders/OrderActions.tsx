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
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconDots, IconPencil, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { todayDate } from '../../components/dates/formatDate';
import { useOnline } from '../../components/OfflineBanner';
import { formatCents } from '../../components/formatMoney';
import { ORDER_STATUSES, type OrderStatus } from '../../logic/model';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type EmailResult,
  type OrderDetail,
  type OrdersListData,
  type OrderStatusData,
  type OrderSummary,
  type PaymentMethod,
} from '../../logic/orderContracts';
import { statusAfterPayments } from '../../logic/payments';
import { balanceDue } from '../../logic/totals';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { addPayment, emailNote, ordersKey, paymentNotReceived, sendInvoice, siteUrl } from './ordersApi';
import { SheetSave } from '../../components/SheetSave';
import { patch, useInstantSave, type CachePatch } from '../sync/useInstantSave';
import { editedSummary } from './orderForm';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

type PaymentKind = 'Record deposit' | 'Mark as paid' | 'Confirm payment received';

/** The deposit is the whole total, as for drops or a 100% deposit, so the first payment is the full payment. */
const paysInFull = (order: OrderDetail) => order.total !== null && order.total > 0 && (order.depositRequired ?? 0) >= order.total;

interface Change {
  run: () => Promise<OrderStatusData>;
  done: (status: OrderStatus) => string;
  /** What the customer email holds, for the notice. Defaults to the invoice. */
  emailed?: string;
}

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
}

/**
 * Saves a change to one order at once (D-134): the order page and every loaded Orders list show `next` now,
 * and the save list sends it to the Sheet. Moving between list segments waits for the reload after it saves.
 */
export function useSaveOrder(shopId: string) {
  const client = useQueryClient();
  const save = useInstantSave(shopId);
  return ({ action, payload, label, order, next, alsoChanges = [] }: OrderSave) => {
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
          orders: old.orders.map((row) => (row.orderId === order.orderId ? summary(row) : row)),
        })),
      );
    return save({
      action,
      payload,
      label,
      items: [`orders:${order.orderId}`, ...alsoChanges.map((goodId) => `goods:${goodId}`)],
      patches: [patch<OrderDetail>(orderDetailKey(shopId, order.orderId), () => next), ...lists],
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
  return { ...order, payments, amountPaid: after, balanceDue: balanceDue(order.total, after), status };
}

/** The script's warning about paying more than is owed; checked here so a payment can save at once. */
function overpayWarnings(order: OrderDetail, cents: number): string[] {
  if (order.total === null) return [];
  const left = order.total - order.payments.reduce((sum, payment) => sum + payment.amount, 0);
  return cents > left ? [`${formatCents(cents)} is more than the ${formatCents(Math.max(left, 0))} balance.`] : [];
}

/** Runs one change to the order, then reloads it and says what happened. */
function useOrderChange(shopId: string) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState('');
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
  const change = useMutation({
    mutationFn: ({ run }: Change) => run(),
    onMutate: () => setNotice(''),
    onSuccess: ({ status, email }, { done, emailed = 'the invoice' }) => {
      setNotice(done(status) + emailNote(email, emailed));
      refresh();
    },
  });
  const report = (message: string) => {
    setNotice(message);
    refresh();
  };
  // Instant saves already show the change, and the reload follows once the save list is empty.
  const say = (message: string) => {
    change.reset();
    setNotice(message);
  };
  return { change, notice, report, say };
}

/** What's still owed toward the deposit or the total, for the amount field. */
function amountOwed(order: OrderDetail, kind: PaymentKind): number {
  const owed = kind === 'Record deposit' ? (order.depositRequired ?? 0) - order.amountPaid : (order.balanceDue ?? 0);
  return Math.max(0, owed);
}

function PaymentForm({
  shopId,
  order,
  kind,
  onSaved,
}: {
  shopId: string;
  order: OrderDetail;
  kind: PaymentKind;
  /** `email` is undefined for a payment saved at once, which needs no reload. */
  onSaved: (status: OrderStatus, email: EmailResult | undefined) => void;
}) {
  const online = useOnline();
  const saveOrder = useSaveOrder(shopId);
  const owed = amountOwed(order, kind);
  const [amount, setAmount] = useState<string | number>(owed > 0 ? owed / 100 : '');
  const [method, setMethod] = useState<PaymentMethod>('venmo');
  const [date, setDate] = useState(todayDate());
  const [note, setNote] = useState('');
  const canEmail = order.customerEmail !== '';
  const [email, setEmail] = useState(canEmail);
  const [amountError, setAmountError] = useState('');
  const [localWarnings, setLocalWarnings] = useState<string[]>([]);
  const cents = Math.round(Number(amount) * 100);
  // A receipt email waits for the Sheet; without one, the payment saves at once (D-134).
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
  const save = useMutation({
    mutationFn: (override: boolean) => addPayment(shopId, payload(override)),
    onSuccess: (result) => {
      if (result.saved) onSaved(result.status, result.email ?? 'off');
    },
  });
  const warnings = emailing ? (save.data && !save.data.saved ? save.data.warnings : []) : localWarnings;

  const record = (override: boolean) => {
    if (emailing) {
      save.mutate(override);
      return;
    }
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
    });
    onSaved(next.status, undefined);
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
            save.reset();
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
        {warnings.length > 0 && (
          <Alert color={STATUS_COLOR.warning} title="Check the amount">
            <Stack gap="sm" align="flex-start">
              {warnings.map((warning) => (
                <Text key={warning} size="sm">
                  {warning}
                </Text>
              ))}
              <Button variant="light" loading={save.isPending} disabled={emailing && !online} onClick={() => record(true)}>
                Save anyway
              </Button>
            </Stack>
          </Alert>
        )}
        {save.error && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the payment" role="alert">
            {errorText(save.error)}
          </Alert>
        )}
        {emailing && !online && (
          <Text size="sm">You’re offline. Turn off the receipt email to save the payment now, or save it when you’re back online.</Text>
        )}
        <SheetSave label="Save payment" saving={save.isPending} disabled={emailing && !online} />
      </Stack>
    </form>
  );
}

function StatusForm({ current, onSave }: { current: OrderStatus; onSave: (status: OrderStatus) => void }) {
  const [status, setStatus] = useState<OrderStatus>(current);
  return (
    <Stack gap="sm">
      <Text size="sm">Use this to fix the status by hand. Payments stay as they are.</Text>
      <NativeSelect
        label="Status"
        value={status}
        onChange={(event) => setStatus(event.currentTarget.value as OrderStatus)}
        data={[...ORDER_STATUSES]}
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
  const { change, notice, report, say } = useOrderChange(shopId);
  const saveOrder = useSaveOrder(shopId);
  const [paying, setPaying] = useState<PaymentKind>();
  const [changingStatus, setChangingStatus] = useState(false);
  // A bottom sheet rather than a dropdown Menu: Menu's positioning code would add 12 KB to the admin's first load.
  const [moreOpen, setMoreOpen] = useState(false);
  const busy = change.isPending;
  const unpriced = order.total === null;

  const confirmInvoice = () => {
    const canEmail = order.customerEmail !== '';
    // The confirm box's content is fixed once open, so the checkbox keeps its own state and reports here.
    let email = canEmail;
    modals.openConfirmModal({
      title: 'Send the invoice?',
      children: (
        <Stack gap="sm">
          <Text size="sm">
            {order.depositRequired
              ? `Check the total ${formatCents(order.total ?? 0)} and the deposit ${formatCents(order.depositRequired)} first.`
              : `Check the total ${formatCents(order.total ?? 0)} first. No deposit is needed, so the order will be Confirmed.`}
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
      onConfirm: () =>
        change.mutate({
          run: () => sendInvoice(shopId, { orderId: order.orderId, email, siteUrl: siteUrl() }),
          done: (status) => `Invoice sent. ${nowStatus(status)}`,
        }),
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
      onConfirm: () =>
        change.mutate({
          run: () => paymentNotReceived(shopId, { orderId: order.orderId, email, siteUrl: siteUrl() }),
          done: () => 'Marked the payment as not received.',
          emailed: 'a note',
        }),
    });
  };

  const notReceivedButton = (
    <Button size="compact-sm" variant="default" onClick={confirmNotReceived} disabled={!online || busy}>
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
      next: { ...order, status, ...(restoring ? { canceledByCustomerAt: '' } : {}) },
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
      children: <Text size="sm">{`The ${formatCents(amount)} payment comes off the order, and the status moves back if it no longer covers the deposit or total.`}</Text>,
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
        return (
          <Stack gap={4}>
            <Button onClick={confirmInvoice} disabled={!online || unpriced} loading={busy}>
              Send invoice
            </Button>
            {unpriced && <Text size="sm">Price every item before sending the invoice.</Text>}
          </Stack>
        );
      case 'Pending Deposit':
        return paysInFull(order) ? (
          <Button onClick={() => setPaying('Confirm payment received')}>
            Confirm payment received
          </Button>
        ) : (
          <Button onClick={() => setPaying('Record deposit')}>
            Record deposit
          </Button>
        );
      case 'Confirmed':
        return (
          <Button onClick={() => setPaying('Mark as paid')}>
            Mark as paid
          </Button>
        );
      case 'Paid':
        return (
          <Button onClick={() => setStatus('Complete')}>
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
          {order.status === 'Pending Deposit' && !paysInFull(order) && (
            <Button
              variant="default"
              onClick={() => {
                setMoreOpen(false);
                setPaying('Mark as paid');
              }}
            >
              Mark as paid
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
        <Text size="sm">You’re offline. Sending the invoice and customer emails waits until you’re back online.</Text>
      )}
      {notice && (
        <Alert color={STATUS_COLOR.success} role="status">
          {notice}
        </Alert>
      )}
      {change.error && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t change the order" role="alert">
          {errorText(change.error)}
        </Alert>
      )}
      <Drawer opened={paying !== undefined} onClose={() => setPaying(undefined)} position="bottom" title={paying}>
        {paying && (
          <PaymentForm
            shopId={shopId}
            order={order}
            kind={paying}
            onSaved={(status, email) => {
              setPaying(undefined);
              const message = `Payment recorded. ${nowStatus(status)}${emailNote(email, 'a receipt')}`;
              if (email === undefined) say(message);
              else report(message);
            }}
          />
        )}
      </Drawer>
      <Modal opened={changingStatus} onClose={() => setChangingStatus(false)} title="Change status">
        <StatusForm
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
