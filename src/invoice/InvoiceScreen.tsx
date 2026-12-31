/**
 * The customer's private order page at `#/i/CODE` (plan Section 10.2, P5-T03, D-060). No sign-in: the long code
 * in the link is the key. Shows the order, what to pay and how, "I sent payment", and cancel while nothing is paid.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Anchor, Badge, Box, Button, Divider, Group, NativeSelect, Stack, Text, Textarea, Title } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { ApiError, callShop } from '../api/client';
import { FIREBASE_PROJECT_ID, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { PrintReceipt } from '../components/Receipt';
import { groupOrderLines, isAddOnLine } from '../logic/addOns';
import { ShopBrand, brandOf } from '../components/ShopBrand';
import { StandalonePage } from '../components/StandalonePage';
import { longDate } from '../components/dates/formatDate';
import { ADDRESS_AFTER_PAYMENT, mapsLink } from '../logic/pickupPlace';
import { pickupTimeText } from '../logic/pickupTimes';
import { formatCents } from '../components/formatMoney';
import { PaymentOptions, TipOptions } from '../components/PaymentOptions';
import { INVOICE_TOKEN, invoiceDataSchema, type InvoiceData } from '../logic/invoiceContracts';
import type { OrderStatus } from '../logic/model';
import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '../logic/orderContracts';
import { saveShopTheme, useDropTheme } from '../theme/ShopThemeProvider';
import { STATUS_COLOR } from '../theme/shopTheme';
import { BakeryLoader } from '../components/BakeryLoader';
import { invoiceCopyQueryOptions, invoiceKey, invoiceQueryOptions } from './invoiceApi';
import classes from '../storefront/Storefront.module.css';
import { track } from '../analytics';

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

/**
 * The shop script's answer, and the saved copy (FB-07) shown at once while that answer is on its way. The script
 * still answers every visit, so the page is always checked and the shop still hears when the customer opens it.
 */
function useInvoice(shopId: string, token: string, projectId: string | null) {
  const query = useQuery({
    ...invoiceQueryOptions(shopId, token),
    retry: (failures, error) => !notFound(error) && failures < 1,
  });
  const copy = useQuery({ ...invoiceCopyQueryOptions(shopId, token, projectId), enabled: projectId !== null && !query.data });
  const shown = query.data ?? (query.isPending && copy.data ? copy.data : undefined);
  const theme = shown?.theme;
  useEffect(() => {
    if (theme) saveShopTheme(shopId, theme);
  }, [shopId, theme]);
  useDropTheme(shopId, shown ? shown.dropTheme : undefined);
  return { ...query, shown, checking: !query.data && shown !== undefined };
}

/**
 * "I sent payment" shows as sent at once (D-188). The browser finishes sending it even if the customer closes the page,
 * and the page goes back to the form with the shop's message if it didn't save. The shop's "we already got your note"
 * means an earlier tap did save.
 */
function useMarkSent(shopId: string, token: string) {
  const queryClient = useQueryClient();
  const key = invoiceKey(shopId, token);
  return useMutation({
    mutationFn: async (extra: { method: PaymentMethod; note: string }) =>
      (await callShop(shopId, 'invoice.markSent', { schema: invoiceDataSchema, payload: { token, ...extra }, keepalive: true })).data,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<InvoiceData>(key);
      if (before) queryClient.setQueryData<InvoiceData>(key, { ...before, order: { ...before.order, customerMarkedPaid: true } });
      return { before };
    },
    onSuccess: (fresh, extra) => {
      track('payment_reported', { payment_method: extra.method });
      queryClient.setQueryData(key, fresh);
    },
    onError: (error, _extra, context) => {
      if (error instanceof ApiError && error.code === 'RATE_LIMITED') return;
      if (context?.before) queryClient.setQueryData(key, context.before);
    },
  });
}

/** "Cancel my order" replies with the fresh order. */
function useOrderAction(shopId: string, token: string, action: 'invoice.cancel') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (extra: Record<string, string>) =>
      (await callShop(shopId, action, { schema: invoiceDataSchema, payload: { token, ...extra } })).data,
    onSuccess: (fresh) => queryClient.setQueryData(invoiceKey(shopId, token), fresh),
  });
}

function Row({ label, value, strong = false, labelClassName }: { label: ReactNode; value: string; strong?: boolean; labelClassName?: string }) {
  return (
    <Group justify="space-between" wrap="nowrap" align="flex-start">
      <Text fw={strong ? 700 : undefined} className={labelClassName} style={{ overflowWrap: 'anywhere' }}>
        {label}
      </Text>
      <Text fw={strong ? 700 : undefined} style={{ whiteSpace: 'nowrap' }}>
        {value}
      </Text>
    </Group>
  );
}

/** Not paid in full yet, so the pickup address isn't shown. */
const awaitingPayment = (status: OrderStatus) => status === 'Request' || status === 'Pending Deposit' || status === 'Confirmed';

const money = (cents: number | null) => (cents === null ? 'To be priced' : formatCents(cents));
const signedMoney = (cents: number) => (cents < 0 ? `−${formatCents(-cents)}` : formatCents(cents));

function Items({ invoice }: { invoice: InvoiceData }) {
  const { order } = invoice;
  return (
    <Stack gap="xs" component="section" aria-label="Your items">
      <Title order={2}>Your items</Title>
      {groupOrderLines(order.lines)
        .flatMap((group) => [group.line, ...group.addOns])
        .map((line, index) => (
        <Stack key={`${line.goodName}-${index}`} gap={0} pl={isAddOnLine(line) ? 'lg' : undefined}>
          <Row label={`${isAddOnLine(line) ? '+ ' : ''}${line.qty} × ${line.goodName}${line.variant ? ` (${line.variant})` : ''}`} value={money(line.lineTotal)} labelClassName={classes.goodTitle} />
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

function MarkSent({ shopId, token, invoice }: { shopId: string; token: string; invoice: InvoiceData }) {
  const methods: PaymentMethod[] = [...invoice.paymentMethods.map((entry) => entry.method), 'cash', 'other'];
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'other');
  const [note, setNote] = useState('');
  const send = useMarkSent(shopId, token);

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
        <Button type="submit">
          Let them know
        </Button>
        <Button variant="subtle" onClick={() => setOpen(false)}>
          Not yet
        </Button>
      </Group>
    </Stack>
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

/** While the saved copy is showing, paying and canceling wait for the shop's up-to-date answer. */
function OrderPage({ shopId, token, invoice, checking = false }: { shopId: string; token: string; invoice: InvoiceData; checking?: boolean }) {
  const { shop, order } = invoice;
  const { online } = useNetwork();
  const paymentRequired = order.status !== 'Canceled' && order.status !== 'Complete'
    && order.invoiceSent && order.total !== null && order.total > 0
    && invoice.amountDue !== null && invoice.amountDue > 0;
  const status = paymentRequired
    ? { label: order.customerMarkedPaid ? 'Payment reported' : 'Payment required', color: STATUS_COLOR.warning }
    : STATUS_WORDS[order.status];
  // The shop script picks the order's own time or its drop's (DROP-PICKUP-01); older scripts send only `dueTime`.
  const time = pickupTimeText(order.pickupFrom ? order : { pickupFrom: order.dueTime ?? '' });
  const when = order.dueDate
    ? `${longDate(order.dueDate)}${time && `, ${time}`}`
    : 'Day to be set';
  return (
    <Stack gap="section">
      <Stack gap="3rem">
        {/* The storefront's header logo and name lead back to it (SF-09, INV-HEADER-01). */}
        <Box
          display="flex"
          w="100%"
          style={{ flexDirection: 'column', alignItems: shop.headerLogoAlign === 'center' ? 'center' : 'flex-start' }}
        >
          <Anchor component={Link} to="/" c="inherit" underline="hover">
            <Group mih={44} wrap="nowrap">
              <ShopBrand name={shop.name} look={brandOf(shop)} />
            </Group>
          </Anchor>
        </Box>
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
      {checking ? (
        <BakeryLoader label="Checking your order is up to date…" />
      ) : (
        <Pay shopId={shopId} token={token} invoice={invoice} />
      )}
      <Stack gap={4} component="section" aria-label="When and where">
        <Title order={2}>{order.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}</Title>
        <Text>{when}</Text>
        {order.place && <Text style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{order.place}</Text>}
        {order.fulfillment === 'pickup' && order.place && (
          <Anchor href={mapsLink(order.place)} target="_blank" rel="noopener noreferrer" w="fit-content">
            Open in Maps
          </Anchor>
        )}
        {order.pickupInstructions && (
          <Text mt="xs" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
            {order.pickupInstructions}
          </Text>
        )}
        {order.fulfillment === 'pickup' && awaitingPayment(order.status) && (
          <Text size="sm" c="dimmed">
            {ADDRESS_AFTER_PAYMENT}
          </Text>
        )}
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
      {order.status === 'Complete' && <TipOptions invoice={invoice} />}
      <Stack gap="md">
        <Text size="sm" c="dimmed">
          Save this page’s link to check your order any time.
        </Text>
        {invoice.canCancel && !checking && <CancelOrder shopId={shopId} token={token} />}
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

export function InvoiceView({ shopId, token, projectId = FIREBASE_PROJECT_ID }: { shopId: string; token: string; projectId?: string | null }) {
  const { shown, checking, error, isPending, refetch, isFetching } = useInvoice(shopId, token, projectId);
  if (shown) return <OrderPage shopId={shopId} token={token} invoice={shown} checking={checking} />;
  if (isPending) {
    return <BakeryLoader fullScreen label="Finding your order…" />;
  }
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
