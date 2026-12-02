import { useState, type FormEvent } from 'react';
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
  type OrderStatusData,
  type PaymentMethod,
} from '../../logic/orderContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { addPayment, deletePayment, emailNote, ordersKey, paymentNotReceived, sendInvoice, setOrderStatus, siteUrl } from './ordersApi';
import { SheetSave } from '../../components/SheetSave';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

type PaymentKind = 'Record deposit' | 'Mark as paid';

interface Change {
  run: () => Promise<OrderStatusData>;
  done: (status: OrderStatus) => string;
  /** What the customer email holds, for the notice. Defaults to the invoice. */
  emailed?: string;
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
  return { change, notice, report };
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
  onSaved: (status: OrderStatus, email: EmailResult | undefined) => void;
}) {
  const online = useOnline();
  const owed = amountOwed(order, kind);
  const [amount, setAmount] = useState<string | number>(owed > 0 ? owed / 100 : '');
  const [method, setMethod] = useState<PaymentMethod>('venmo');
  const [date, setDate] = useState(todayDate());
  const [note, setNote] = useState('');
  const canEmail = order.customerEmail !== '';
  const [email, setEmail] = useState(canEmail);
  const [amountError, setAmountError] = useState('');
  const cents = Math.round(Number(amount) * 100);
  const save = useMutation({
    mutationFn: (override: boolean) =>
      addPayment(shopId, {
        orderId: order.orderId,
        amount: cents,
        method,
        date,
        note: note.trim(),
        override,
        email: email && canEmail,
        siteUrl: siteUrl(),
      }),
    onSuccess: (result) => {
      if (result.saved) onSaved(result.status, result.email);
    },
  });
  const warnings = save.data && !save.data.saved ? save.data.warnings : [];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!Number.isFinite(cents) || cents < 1) {
      setAmountError('Enter an amount above $0.');
      return;
    }
    setAmountError('');
    save.mutate(false);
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
              <Button variant="light" loading={save.isPending} disabled={!online} onClick={() => save.mutate(true)}>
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
        <SheetSave label="Save payment" saving={save.isPending} disabled={!online} />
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
  const { change, notice, report } = useOrderChange(shopId);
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

  const setStatus = (status: OrderStatus) =>
    change.mutate({ run: () => setOrderStatus(shopId, order.orderId, status), done: nowStatus });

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
      onConfirm: () =>
        change.mutate({ run: () => deletePayment(shopId, order.orderId, paymentId), done: (status) => `Payment removed. ${nowStatus(status)}` }),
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
        return (
          <Button onClick={() => setPaying('Record deposit')} disabled={!online}>
            Record deposit
          </Button>
        );
      case 'Confirmed':
        return (
          <Button onClick={() => setPaying('Mark as paid')} disabled={!online}>
            Mark as paid
          </Button>
        );
      case 'Paid':
        return (
          <Button onClick={() => setStatus('Complete')} disabled={!online} loading={busy}>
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
          to={`/admin/orders/${encodeURIComponent(order.orderId)}/edit`}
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
          {order.status === 'Pending Deposit' && (
            <Button
              variant="default"
              disabled={!online}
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
            disabled={!online}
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
              disabled={!online}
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
      {!online && <Text size="sm">You’re offline. Connect to the internet to record payments or change the status.</Text>}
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
              report(`Payment recorded. ${nowStatus(status)}${emailNote(email, 'a receipt')}`);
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
      disabled={!online || busy}
      onClick={() => confirmRemovePayment(paymentId, amount)}
    >
      <IconTrash aria-hidden size={20} />
    </ActionIcon>
  );

  return { actionBar, removePaymentButton, notReceivedButton };
}
