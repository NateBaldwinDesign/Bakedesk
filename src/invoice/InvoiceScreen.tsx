/**
 * The customer's private order page at `#/i/CODE` (plan Section 10.2, P5-T03, D-060). No sign-in: the long code
 * in the link is the key. Shows the order, what to pay and how, "I sent payment", and cancel while nothing is paid.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Anchor, Badge, Button, CopyButton, Divider, Group, NativeSelect, Stack, Text, Textarea, Title } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { ApiError, callShop } from '../api/client';
import { SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { PrintReceipt } from '../components/Receipt';
import { ShopBrand, brandOf } from '../components/ShopBrand';
import { StandalonePage } from '../components/StandalonePage';
import { clockTime, longDate } from '../components/dates/formatDate';
import { formatCents } from '../components/formatMoney';
import { paymentLink, type LinkMethod } from '../logic/invoice';
import { INVOICE_TOKEN, invoiceDataSchema, type InvoiceData } from '../logic/invoiceContracts';
import type { OrderStatus } from '../logic/model';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '../logic/orderContracts';
import { saveShopTheme, useDropTheme } from '../theme/ShopThemeProvider';
import { STATUS_COLOR } from '../theme/shopTheme';
import { BakeryLoader } from '../components/BakeryLoader';

const invoiceKey = (shopId: string, token: string) => ['invoice', shopId, token];
const CheckoutPaymentPrompt = lazy(async () => ({
  default: (await import('../components/CheckoutPaymentPrompt')).CheckoutPaymentPrompt,
}));

const STATUS_WORDS: Record<OrderStatus, { label: string; color: string }> = {
  Request: { label: 'Not confirmed', color: STATUS_COLOR.warning },
  'Pending Deposit': { label: 'Waiting for payment', color: STATUS_COLOR.warning },
  Confirmed: { label: 'Confirmed', color: STATUS_COLOR.success },
  Paid: { label: 'Paid', color: STATUS_COLOR.success },
  Complete: { label: 'Complete', color: STATUS_COLOR.success },
  Canceled: { label: 'Canceled', color: STATUS_COLOR.error },
};

/** The shop script's own words for order problems; the standard ones for connection trouble. */
function problemText(failure: unknown): string {
  if (!(failure instanceof ApiError)) return 'Something went wrong. Please try again.';
  return ['NETWORK', 'SERVER', 'BAD_RESPONSE'].includes(failure.code) ? failure.friendly : failure.message;
}

const notFound = (failure: unknown) =>
  failure instanceof ApiError && (failure.code === 'NOT_FOUND' || failure.code === 'BAD_REQUEST');

function useInvoice(shopId: string, token: string) {
  const query = useQuery({
    queryKey: invoiceKey(shopId, token),
    queryFn: async ({ signal }) =>
      (await callShop(shopId, 'invoice.get', { schema: invoiceDataSchema, payload: { token }, signal })).data,
    retry: (failures, error) => !notFound(error) && failures < 1,
  });
  const theme = query.data?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  useDropTheme(shopId, query.data ? query.data.dropTheme : undefined);
  return query;
}

/** "I sent payment" and "Cancel my order" both reply with the fresh order. */
function useOrderAction(shopId: string, token: string, action: 'invoice.markSent' | 'invoice.cancel') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (extra: Record<string, string>) =>
      (await callShop(shopId, action, { schema: invoiceDataSchema, payload: { token, ...extra } })).data,
    onSuccess: (fresh) => queryClient.setQueryData(invoiceKey(shopId, token), fresh),
  });
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <Group justify="space-between" wrap="nowrap" align="flex-start">
      <Text fw={strong ? 700 : undefined} style={{ overflowWrap: 'anywhere' }}>
        {label}
      </Text>
      <Text fw={strong ? 700 : undefined} style={{ whiteSpace: 'nowrap' }}>
        {value}
      </Text>
    </Group>
  );
}

const money = (cents: number | null) => (cents === null ? 'To be priced' : formatCents(cents));
const signedMoney = (cents: number) => (cents < 0 ? `−${formatCents(-cents)}` : formatCents(cents));

function Items({ invoice }: { invoice: InvoiceData }) {
  const { order } = invoice;
  return (
    <Stack gap="xs" component="section" aria-label="Your items">
      <Title order={2}>Your items</Title>
      {order.lines.map((line, index) => (
        <Stack key={`${line.goodName}-${index}`} gap={0}>
          <Row label={`${line.qty} × ${line.goodName}${line.variant ? ` (${line.variant})` : ''}`} value={money(line.lineTotal)} />
          {line.itemNote && (
            <Text size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
              {line.itemNote}
            </Text>
          )}
        </Stack>
      ))}
      <Divider />
      {order.subtotal !== null && order.adjustments.length > 0 && <Row label="Subtotal" value={formatCents(order.subtotal)} />}
      {order.adjustments.map((adjustment, index) => (
        <Row key={`${adjustment.name}-${index}`} label={adjustment.name} value={signedMoney(adjustment.amount)} />
      ))}
      <Row label={order.invoiceSent ? 'Total' : 'Estimated total'} value={money(order.total)} strong />
      {order.amountPaid > 0 && <Row label="Paid so far" value={formatCents(order.amountPaid)} />}
      {order.amountPaid > 0 && order.balanceDue !== null && <Row label="Balance" value={formatCents(order.balanceDue)} strong />}
    </Stack>
  );
}

function PayWith({ method, handle, amount, note }: { method: LinkMethod; handle: string; amount: number; note: string }) {
  const link = paymentLink(method, handle, amount, note);
  const label = PAYMENT_METHOD_LABELS[method];
  if (link) {
    return (
      <Button component="a" href={link} target="_blank" rel="noopener noreferrer" variant="light" fullWidth>
        Pay with {label}
      </Button>
    );
  }
  return (
    <Group justify="space-between" wrap="nowrap">
      <Text style={{ overflowWrap: 'anywhere' }}>
        {label}: <strong>{handle}</strong>
      </Text>
      <CopyButton value={handle}>
        {({ copied, copy }) => (
          <Button variant="subtle" onClick={copy} aria-label={`Copy the ${label} details`}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </CopyButton>
    </Group>
  );
}

function MarkSent({ shopId, token, invoice }: { shopId: string; token: string; invoice: InvoiceData }) {
  const methods: PaymentMethod[] = [...invoice.paymentMethods.map((entry) => entry.method), 'cash', 'other'];
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'other');
  const [note, setNote] = useState('');
  const send = useOrderAction(shopId, token, 'invoice.markSent');

  if (invoice.order.customerMarkedPaid) {
    return (
      <Alert color={STATUS_COLOR.info} title="Payment reported - awaiting verification" role="status">
        We’re waiting for {invoice.shop.name} to confirm your payment.
      </Alert>
    );
  }
  if (!open) {
    return (
      <Button variant="default" onClick={() => setOpen(true)} w="fit-content">
        I sent payment
      </Button>
    );
  }
  return (
    <Stack
      gap="sm"
      component="form"
      aria-label="I sent payment"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate({ method, note });
      }}
    >
      <NativeSelect
        label="How did you pay?"
        data={methods.map((value) => ({ value, label: PAYMENT_METHOD_LABELS[value] }))}
        value={method}
        onChange={(event) => setMethod(event.currentTarget.value as PaymentMethod)}
      />
      <Textarea
        label="Note (optional)"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
        maxLength={300}
        autosize
        minRows={2}
      />
      {send.error && (
        <Alert color={STATUS_COLOR.error} role="alert">
          {problemText(send.error)}
        </Alert>
      )}
      <Group>
        <Button type="submit" loading={send.isPending}>
          Let them know
        </Button>
        <Button variant="subtle" onClick={() => setOpen(false)}>
          Not yet
        </Button>
      </Group>
    </Stack>
  );
}

function PaymentOptions({ invoice, amount }: { invoice: InvoiceData; amount: number }) {
  const note = `${invoice.shop.name} order ${invoice.order.orderNumber}`;
  return (
    <>
      {invoice.paymentMethods.length > 0 || invoice.cashNote !== '' ? (
        <>
          {invoice.paymentMethods.length > 0 && (
            <Text size="sm" c="dimmed">
              Please add “{note}” to your payment.
            </Text>
          )}
          {invoice.paymentMethods.map(({ method, handle }) => (
            <PayWith key={method} method={method} handle={handle} amount={amount} note={note} />
          ))}
          {invoice.cashNote !== '' && (
            <Stack gap={0}>
              <Text fw={700}>Cash</Text>
              <Text style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{invoice.cashNote}</Text>
            </Stack>
          )}
        </>
      ) : (
        <Text>{invoice.shop.name} will let you know how to pay.</Text>
      )}
      {invoice.paymentNotes !== '' && (
        <Text size="sm" style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
          {invoice.paymentNotes}
        </Text>
      )}
    </>
  );
}

function Pay({ shopId, token, invoice }: { shopId: string; token: string; invoice: InvoiceData }) {
  const { amountDue, order } = invoice;
  const navigationState: unknown = useLocation().state;
  const promptRequested = navigationState !== null && typeof navigationState === 'object'
    && 'paymentPrompt' in navigationState && navigationState.paymentPrompt === true;
  const [promptOpen, setPromptOpen] = useState(promptRequested);
  const paymentHeading = useRef<HTMLHeadingElement>(null);
  const { online } = useNetwork();
  if (
    order.status === 'Canceled' || order.status === 'Complete' || !order.invoiceSent
    || order.total === null || order.total <= 0 || amountDue === null || amountDue <= 0
  ) return null;
  if (order.paymentOverdue) {
    return (
      <Stack gap="sm" component="section" aria-label="Pay">
        <Alert color={STATUS_COLOR.warning} title="Payment deadline passed">
          Please contact {invoice.shop.name} before sending a payment. If you already paid, let us know below so we can check it. Your order is not confirmed.
        </Alert>
        <MarkSent shopId={shopId} token={token} invoice={invoice} />
      </Stack>
    );
  }
  return (
    <Stack gap="sm" component="section" aria-label="Pay">
      <Title order={2} ref={paymentHeading} tabIndex={-1}>
        Amount due: {formatCents(amountDue)}
      </Title>
      <Text fw={600}>
        Your order will not be fulfilled until full payment is received and verified.
      </Text>
      <PaymentOptions invoice={invoice} amount={amountDue} />
      <MarkSent shopId={shopId} token={token} invoice={invoice} />
      {promptRequested && online && !order.customerMarkedPaid && (
        <Suspense fallback={<BakeryLoader label="Loading payment options…" />}>
          <CheckoutPaymentPrompt
            opened={promptOpen}
            onClose={() => setPromptOpen(false)}
            onExit={() => paymentHeading.current?.focus()}
            amount={amountDue}
            dueDate={order.paymentDueDate}
          >
            <PaymentOptions invoice={invoice} amount={amountDue} />
          </CheckoutPaymentPrompt>
        </Suspense>
      )}
    </Stack>
  );
}

function CancelOrder({ shopId, token }: { shopId: string; token: string }) {
  const [asking, setAsking] = useState(false);
  const cancel = useOrderAction(shopId, token, 'invoice.cancel');
  if (!asking) {
    return (
      <Button variant="subtle" color={STATUS_COLOR.error} onClick={() => setAsking(true)} w="fit-content">
        Cancel my order
      </Button>
    );
  }
  return (
    <Alert color={STATUS_COLOR.warning} title="Cancel this order?">
      <Stack gap="sm">
        <Text>You can’t undo this. To order again, place a new order.</Text>
        {cancel.error && (
          <Text c={STATUS_COLOR.error} role="alert">
            {problemText(cancel.error)}
          </Text>
        )}
        <Group>
          <Button color={STATUS_COLOR.error} loading={cancel.isPending} onClick={() => cancel.mutate({})}>
            Yes, cancel it
          </Button>
          <Button variant="subtle" onClick={() => setAsking(false)}>
            Keep my order
          </Button>
        </Group>
      </Stack>
    </Alert>
  );
}

function OrderPage({ shopId, token, invoice }: { shopId: string; token: string; invoice: InvoiceData }) {
  const { shop, order } = invoice;
  const { online } = useNetwork();
  const paymentRequired = order.status !== 'Canceled' && order.status !== 'Complete'
    && order.invoiceSent && order.total !== null && order.total > 0
    && invoice.amountDue !== null && invoice.amountDue > 0;
  const status = paymentRequired
    ? { label: order.customerMarkedPaid ? 'Payment reported' : 'Payment required', color: STATUS_COLOR.warning }
    : STATUS_WORDS[order.status];
  const when = order.dueDate
    ? `${longDate(order.dueDate)}${order.dueTime ? `, ${clockTime(order.dueTime)}` : ''}`
    : 'Day to be set';
  return (
    <Stack gap="section">
      <Stack gap="lg">
        {/* The storefront's header logo and name lead back to it (SF-09, INV-HEADER-01). */}
        <Anchor component={Link} to="/" c="inherit" underline="hover" style={{ alignSelf: 'flex-start' }}>
          <Group mih={44} wrap="nowrap">
            <ShopBrand name={shop.name} look={brandOf(shop)} />
          </Group>
        </Anchor>
        <Stack gap="xs">
          <Title order={1}>Order {order.orderNumber}</Title>
          <Group gap="xs">
            <Badge color={status.color}>{status.label}</Badge>
          </Group>
          <Text style={{ overflowWrap: 'anywhere' }}>For {order.customerName}</Text>
        </Stack>
        {!online && (
          <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
            This page may be out of date until you’re back online.
          </Alert>
        )}
        {order.status === 'Canceled' && (
          <Alert
            color={STATUS_COLOR.error}
            title={order.canceledByCustomer ? 'You canceled this order' : 'This order was canceled'}
            role="status"
          >
            Contact {shop.name} if you have questions.
          </Alert>
        )}
        {order.status === 'Request' && !order.invoiceSent && (
          <Alert title="We got your order" role="status">
            {shop.name} will check it and send your invoice. Prices here are an estimate until then.
          </Alert>
        )}
        {order.paymentDueDate && order.status !== 'Canceled' && order.status !== 'Complete' && order.status !== 'Paid' && (
          <Text size="sm">
            Payment must be received by {longDate(order.paymentDueDate)}. Unpaid orders will be canceled and cannot be fulfilled.
          </Text>
        )}
        {!order.paymentDueDate && order.status === 'Request' && <Text size="sm">Payment deadline not set. Please check with {shop.name}.</Text>}
      </Stack>
      <Pay shopId={shopId} token={token} invoice={invoice} />
      <Stack gap={4} component="section" aria-label="When and where">
        <Title order={2}>{order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}</Title>
        <Text>{when}</Text>
        {order.place && <Text style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{order.place}</Text>}
      </Stack>
      <Items invoice={invoice} />
      {invoice.payments.length > 0 && (
        <Stack gap="xs" component="section" aria-label="Payments">
          <Title order={2}>Payments</Title>
          {invoice.payments.map((payment, index) => (
            <Row key={index} label={payment.date ? longDate(payment.date) : 'Payment'} value={formatCents(payment.amount)} />
          ))}
          <PrintReceipt
            label="Print or save receipt"
            receipt={{ ...order, shopName: shop.name, payments: invoice.payments }}
          />
        </Stack>
      )}
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          Save this page’s link to check your order any time.
        </Text>
        {invoice.canCancel && <CancelOrder shopId={shopId} token={token} />}
      </Stack>
      {(shop.contactEmail || shop.contactPhone) && (
        <Stack gap={4} component="section" aria-label="Contact">
          <Title order={2}>Questions?</Title>
          {shop.contactEmail && <Anchor href={`mailto:${shop.contactEmail}`}>{shop.contactEmail}</Anchor>}
          {shop.contactPhone && <Anchor href={`tel:${shop.contactPhone.replace(/[^\d+]/g, '')}`}>{shop.contactPhone}</Anchor>}
        </Stack>
      )}
    </Stack>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="md">
      <Title order={1}>{title}</Title>
      {children}
      <Anchor component={Link} to="/" w="fit-content">
        Go to the menu
      </Anchor>
    </Stack>
  );
}

const NOT_FOUND_MESSAGE = (
  <Message title="We couldn’t find that order">
    <Text>Please check the link you were sent, or contact the shop.</Text>
  </Message>
);

export function InvoiceView({ shopId, token }: { shopId: string; token: string }) {
  const { data, error, isPending, refetch, isFetching } = useInvoice(shopId, token);
  if (isPending) {
    return <BakeryLoader fullScreen label="Finding your order…" />;
  }
  if (data) return <OrderPage shopId={shopId} token={token} invoice={data} />;
  if (notFound(error)) return NOT_FOUND_MESSAGE;
  return (
    <Message title="We couldn’t load your order">
      <Text>{problemText(error)}</Text>
      <Button onClick={() => void refetch()} loading={isFetching} w="fit-content">
        Try again
      </Button>
    </Message>
  );
}

/** Customer order page at `#/i/CODE`; the code stays after the `#` so it never reaches the web host (D-136). */
export function InvoiceScreen({ token }: { token: string }) {
  return (
    <StandalonePage>
      {!SHOP_ID ? (
        <NotSetUp audience="customer" />
      ) : INVOICE_TOKEN.test(token) ? (
        <InvoiceView shopId={SHOP_ID} token={token} />
      ) : (
        NOT_FOUND_MESSAGE
      )}
    </StandalonePage>
  );
}
