import { useEffect, useEffectEvent, useRef, useState, type Ref } from 'react';
import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  NativeSelect,
  Progress,
  SegmentedControl,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError, callShop } from '../api/client';
import { APP_NAME, SHOP_ID } from '../config';
import { NotSetUp } from '../components/NotSetUp';
import { StandalonePage } from '../components/StandalonePage';
import { formatCents } from '../components/formatMoney';
import { DEFAULT_PAYMENT_DAYS, paymentDeadline, paymentOverdue } from '../logic/paymentDeadline';
import { MonthCalendar } from '../components/dates/MonthCalendar';
import { longDate } from '../components/dates/formatDate';
import { ADDRESS_AFTER_PAYMENT } from '../logic/pickupPlace';
import { addressLine, DELIVERY_FEE_NAME } from '../logic/delivery';
import { pickupTimePhrase } from '../logic/pickupTimes';
import { orderSubmitDataSchema, SUBMIT_LIMITS, type FormQuestion, type OrderSubmitData, type PublicDrop, type PublicGood, type StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { cartEstimate, cartLines, withOfferedAddOns, type CartItem } from './cart';
import { cartAnalytics } from './cartAnalytics';
import { track, trackEcommerce } from '../analytics';
import {
  askedQuestions,
  calendarFile,
  checkoutDelivery,
  checkoutNotes,
  dayProblem,
  dropStartValues,
  EMPTY_VALUES,
  customizationAllowed,
  requestPayload,
  stepProblem,
  stepsFor,
  type RequestStep,
  type RequestValues,
} from './requestForm';
import { DeliveryAddress, DeliveryReview, feeText } from './DeliveryCheckout';
import { RequestPhotos } from './RequestPhotos';
import { BACK_TO_MENU, StorefrontFooter } from './Storefront';
import { storefrontKey, useStorefront } from './storefrontApi';
import { readTestCode } from './testMode';
import { TestModeNotice } from './TestModeNotice';
import { useCart } from './useCart';
import classes from './Storefront.module.css';
import { BakeryLoader } from '../components/BakeryLoader';
import { CheckoutPaymentPrompt } from '../components/CheckoutPaymentPrompt';
import { PaymentOptions } from '../components/PaymentOptions';
import { invoiceQueryOptions, loadInvoice } from '../invoice/invoiceApi';

const STEP_TITLES: Record<RequestStep, string> = {
  day: 'Choose a day',
  handoff: 'Pickup or delivery',
  details: 'A few details',
  contact: 'How to reach you',
  review: 'Check and send',
};

/** The shop script's own words for request problems; the standard ones for connection trouble. */
function customerMessage(failure: unknown): string {
  if (!(failure instanceof ApiError)) return 'Something went wrong. Please try again.';
  return ['NETWORK', 'SERVER', 'BAD_RESPONSE'].includes(failure.code) ? failure.friendly : failure.message;
}

function BackToMenu() {
  return (
    <Anchor component={Link} to="/" state={BACK_TO_MENU} w="fit-content">
      ← Back to the menu
    </Anchor>
  );
}

/** The customer's request form, on its own page (plan Section 10.1, D-054). */
export function RequestScreen() {
  return (
    <StandalonePage>
      {SHOP_ID ? (
        <RequestPage shopId={SHOP_ID} />
      ) : (
        <>
          <NotSetUp audience="customer" />
          <StorefrontFooter name={APP_NAME} />
        </>
      )}
    </StandalonePage>
  );
}

export function RequestPage({ shopId }: { shopId: string }) {
  const { data, error, isPending, refetch, isFetching, liveChecked } = useStorefront(shopId);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const dropId = params.get('drop');
  const [requestCart, setRequestCart] = useCart(shopId);
  const [dropCart, setDropCart] = useCart(shopId, 'drop');
  const [cart, setCart] = dropId === null ? [requestCart, setRequestCart] : [dropCart, setDropCart];
  const [sent, setSent] = useState<{ result: OrderSubmitData; values: RequestValues } | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [paymentPreview, setPaymentPreview] = useState<number | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  const { online } = useNetwork();
  const token = sent?.result.orderToken ?? '';
  const invoice = useQuery({
    ...invoiceQueryOptions(shopId, token),
    enabled: token !== '',
    retry: false,
    // Newer scripts send the payment details with the order; this call is only for older ones.
    initialData: sent?.result.invoice,
    queryFn: ({ signal }) => loadInvoice(shopId, token, signal, true),
  });
  const prepared = invoice.data;
  const amountDue = prepared?.amountDue;
  const payable = prepared && prepared.order.invoiceSent && prepared.order.total !== null && prepared.order.total > 0
    && typeof amountDue === 'number' && amountDue > 0
    && prepared.order.status !== 'Canceled' && prepared.order.status !== 'Complete'
    && !prepared.order.paymentOverdue && !prepared.order.customerMarkedPaid;
  const showPrompt = promptOpen && online && (!prepared || Boolean(payable));
  const viewInvoice = () => {
    if (prepared) void navigate(`/#/i/${token}`, { replace: true });
  };
  const preparingLabel = sent === null ? 'Saving your order and writing up your invoice…' : 'Your order is in! Getting your payment options ready…';
  const paymentDetails = invoice.error ? (
    <Alert color={STATUS_COLOR.error} title="We couldn’t prepare your payment options" role="alert">
      <Stack gap="sm">
        <Text>{customerMessage(invoice.error)} Your order is saved; you do not need to place it again.</Text>
        <Button variant="default" onClick={() => void invoice.refetch()} loading={invoice.isFetching}>
          Try again
        </Button>
      </Stack>
    </Alert>
  ) : prepared ? (
    payable && online ? <PaymentOptions invoice={prepared} amount={amountDue} /> : null
  ) : (
    <BakeryLoader compact label={preparingLabel} />
  );
  const drop = (dropId !== null && data?.drops?.find((candidate) => candidate.dropId === dropId && candidate.state === 'open')) || null;

  let body;
  if (isPending) {
    body = <BakeryLoader fullScreen label="Getting the order form ready…" />;
  } else if (!data) {
    body = (
      <Stack gap="md">
        <Title order={1}>We couldn’t load the order form</Title>
        <Text>{error instanceof ApiError ? error.friendly : 'Something went wrong.'}</Text>
        <Button onClick={() => void refetch()} loading={isFetching} w="fit-content">
          Try again
        </Button>
      </Stack>
    );
  } else if (sent) {
    body = token ? (
      <Stack gap="md">
        <Title order={1}>Your invoice</Title>
        <Text>Order {sent.result.orderNumber}</Text>
        <Text>Your order will not be fulfilled until full payment is received and verified.</Text>
        {!online && (
          <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
            Your order is saved. Connect to the internet to prepare your payment options.
          </Alert>
        )}
        {!showPrompt && paymentDetails}
        {payable && online && (
          <Button variant="light" onClick={() => {
            setPaymentPreview(amountDue);
            setPromptOpen(true);
          }} w="fit-content">
            Payment options
          </Button>
        )}
        <Button ref={action} onClick={viewInvoice} disabled={!prepared} variant="subtle" w="fit-content">
          View invoice
        </Button>
      </Stack>
    ) : <Sent data={data} sent={sent.result} values={sent.values} drop={drop} />;
  } else if (data.shop.paused) {
    body = (
      <Stack gap="md">
        <Title order={1}>Not taking orders right now</Title>
        <Text>Please check back soon.</Text>
      </Stack>
    );
  } else if (dropId !== null && drop === null) {
    body = (
      <Stack gap="md">
        <Title order={1}>This drop isn’t taking orders</Title>
        <Text>It may have closed or sold out. The menu shows what you can order now.</Text>
      </Stack>
    );
  } else if (drop && paymentOverdue(paymentDeadline(drop.pickupDate, data.ordering.paymentPolicyDays ?? DEFAULT_PAYMENT_DAYS), data.ordering.today)) {
    body = (
      <Stack gap="md">
        <Title order={1}>Ordering is closed for this pickup date</Title>
        <Text>The payment deadline has passed. Please contact the shop.</Text>
      </Stack>
    );
  } else if (cart.length === 0) {
    body = (
      <Stack gap="md">
        <Title order={1}>Your cart is empty</Title>
        <Text>Add something from the menu first.</Text>
      </Stack>
    );
  } else {
    body = (
      <RequestForm
        shopId={shopId}
        data={data}
        drop={drop}
        cart={cart}
        liveChecked={liveChecked}
        submitRef={action}
        onPlacing={(amount) => {
          setPaymentPreview(amount);
          setPromptOpen(true);
        }}
        onFailure={() => setPromptOpen(false)}
        onSent={(result, values) => {
          setCart([]);
          setSent({ result, values });
          if (result.orderToken) void import('../invoice/InvoiceScreen').catch(() => undefined);
          if (!result.orderToken || result.total === null || result.total <= 0) setPromptOpen(false);
        }}
      />
    );
  }

  return (
    <>
      <Stack gap="lg">
        <BackToMenu />
        <TestModeNotice testMode={data?.testMode === true} />
        {body}
      </Stack>
      <StorefrontFooter name={data?.shop.name ?? APP_NAME} />
      {paymentPreview !== null && (
        <CheckoutPaymentPrompt
          opened={showPrompt}
          onClose={() => setPromptOpen(false)}
          onExit={() => action.current?.focus()}
          onViewInvoice={viewInvoice}
          canViewInvoice={Boolean(prepared)}
          preparing={prepared || invoice.error ? undefined : preparingLabel}
          amount={prepared?.amountDue ?? sent?.result.total ?? paymentPreview}
          dueDate={prepared ? prepared.order.paymentDueDate : undefined}
        >
          {paymentDetails}
        </CheckoutPaymentPrompt>
      )}
    </>
  );
}

function QuestionInput({ question, value, onChange }: { question: FormQuestion; value: string; onChange: (value: string) => void }) {
  const common = { label: question.label, required: question.required, value };
  switch (question.type) {
    case 'choice':
      return (
        <NativeSelect
          {...common}
          data={[{ value: '', label: 'Choose…' }, ...question.options]}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
    case 'longtext':
      return (
        <Textarea {...common} autosize minRows={2} maxLength={SUBMIT_LIMITS.answer} onChange={(event) => onChange(event.currentTarget.value)} />
      );
    case 'number':
    case 'date':
    case 'text':
      return (
        <TextInput
          {...common}
          type={question.type === 'date' ? 'date' : 'text'}
          inputMode={question.type === 'number' ? 'decimal' : undefined}
          maxLength={SUBMIT_LIMITS.answer}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      );
  }
}

/** Tells Google Analytics a checkout started and which step the customer reached, to see where people stop (D-206). */
function useCheckoutTracking(step: RequestStep, stepIndex: number, orderKind: 'drop' | 'menu', cart: CartItem[], goods: PublicGood[]) {
  const beginCheckout = useEffectEvent((kind: 'drop' | 'menu') => trackEcommerce('begin_checkout', cartAnalytics(cart, goods), { order_kind: kind }));
  useEffect(() => beginCheckout(orderKind), [orderKind]);
  useEffect(() => {
    track('checkout_step', { step_name: step, step_number: stepIndex + 1, order_kind: orderKind });
  }, [step, stepIndex, orderKind]);
}

function RequestForm({
  shopId,
  data,
  drop,
  cart,
  liveChecked,
  onSent,
  onPlacing,
  onFailure,
  submitRef,
}: {
  shopId: string;
  data: StorefrontData;
  /** Set for a drop order: the drop's day and pickup are used (BK-02). */
  drop: PublicDrop | null;
  cart: CartItem[];
  /** False while only a saved copy of the menu is showing; sending waits for the live one. */
  liveChecked: boolean;
  onSent: (result: OrderSubmitData, values: RequestValues) => void;
  onPlacing: (amount: number) => void;
  onFailure: () => void;
  submitRef: Ref<HTMLButtonElement>;
}) {
  const { ordering } = data;
  const queryClient = useQueryClient();
  const { online } = useNetwork();
  const [startedAt] = useState(() => Date.now());
  const [values, setValues] = useState<RequestValues>(() => (drop ? dropStartValues(drop) : EMPTY_VALUES));
  const goods = drop ? drop.goods : data.goods;
  const customizable = customizationAllowed(goods, cart);
  const delivery = checkoutDelivery(ordering, drop);
  const steps = stepsFor(drop, customizable, delivery !== null);
  // By name, not number: a refresh that turns delivery on or off changes how many steps there are.
  const [stepName, setStepName] = useState<RequestStep | null>(null);
  const stepIndex = stepName === null ? 0 : Math.max(0, steps.indexOf(stepName));
  const [month, setMonth] = useState(ordering.today.slice(0, 7));
  const [problem, setProblem] = useState<string | null>(null);
  const step = steps[stepIndex] ?? 'review';
  const goTo = (index: number) => setStepName(steps[index] ?? 'review');
  const orderKind = drop ? 'drop' : 'menu';
  useCheckoutTracking(step, stepIndex, orderKind, cart, goods);
  const set = (changes: Partial<RequestValues>) => setValues((current) => ({ ...current, ...changes }));

  const deliveryFee = values.fulfillment === 'delivery' ? (delivery?.fee ?? 0) : 0;

  const submit = useMutation({
    mutationFn: async (elapsedMs: number) =>
      (
        await callShop(shopId, 'order.submit', {
          schema: orderSubmitDataSchema,
          payload: { ...requestPayload(values, withOfferedAddOns(cart, goods), elapsedMs, customizable, drop?.dropId, deliveryFee), testCode: readTestCode() ?? undefined },
        })
      ).data,
    onSuccess: (result) => {
      // Test orders and quietly dropped spam (no order number) aren't real sales.
      if (result.orderNumber && !readTestCode()) {
        const sold = cartAnalytics(cart, goods);
        trackEcommerce('purchase', { ...sold, valueCents: result.total ?? sold.valueCents, transactionId: result.orderNumber }, { order_kind: orderKind });
      }
      onSent(result, values);
    },
    onError: (failure) => {
      onFailure();
      if (failure instanceof ApiError && (failure.code === 'CONFLICT' || failure.code === 'UNAVAILABLE_DATE')) {
        void queryClient.invalidateQueries({ queryKey: storefrontKey(shopId) });
        if (failure.code === 'UNAVAILABLE_DATE') setStepName(steps.includes('day') ? 'day' : null);
        setProblem(failure.message);
        return;
      }
      setProblem(customerMessage(failure));
    },
  });

  const next = () => {
    const found = stepProblem(step, values, ordering, goods, cart, delivery);
    setProblem(found);
    if (!found) goTo(stepIndex + 1);
  };
  const back = () => {
    setProblem(null);
    goTo(Math.max(0, stepIndex - 1));
  };

  const lines = cartLines(cart, goods);
  const goodsEstimate = cartEstimate(lines);
  const estimate = { ...goodsEstimate, total: goodsEstimate.total + deliveryFee };
  // Only the address that didn't pass turns delivery off; editing it turns delivery back on.
  const outside = values.outsideAddress !== '' && values.outsideAddress === addressLine(values.addressParts);
  const changeDelivery = (changes: Partial<RequestValues>) => {
    setProblem(null);
    set(changes);
  };

  return (
    <Stack gap="section">
      <Stack gap={4}>
        <Title order={1}>{STEP_TITLES[step]}</Title>
        <Text size="sm" c="dimmed">
          Step {stepIndex + 1} of {steps.length}
        </Text>
        <Progress value={((stepIndex + 1) / steps.length) * 100} aria-hidden="true" />
      </Stack>

      {step === 'day' && (
        <Stack gap="sm">
          <Text>Which day would you like your order?</Text>
          <MonthCalendar
            month={month}
            onMonthChange={setMonth}
            selected={values.dueDate}
            onSelect={(date) => {
              set({ dueDate: date });
              setProblem(dayProblem(date, ordering, data.goods, cart, values.fulfillment));
            }}
            describeDay={(date) => {
              const reason = dayProblem(date, ordering, data.goods, cart, values.fulfillment);
              return { note: null, description: reason ?? 'available', dimmed: reason !== null };
            }}
          />
          {values.dueDate && <Text fw={600}>{longDate(values.dueDate)}</Text>}
        </Stack>
      )}

      {step === 'handoff' && (
        <Stack gap="md">
          {delivery && (
            <SegmentedControl
              aria-label="Pickup or delivery"
              fullWidth
              value={values.fulfillment}
              onChange={(value) => changeDelivery({ fulfillment: value === 'delivery' ? 'delivery' : 'pickup' })}
              data={[
                { value: 'pickup', label: 'Pickup' },
                { value: 'delivery', label: 'Delivery', disabled: delivery.full || outside },
              ]}
            />
          )}
          {delivery && values.fulfillment === 'pickup' && !outside && (
            <Text size="sm" c="dimmed">
              {delivery.full ? 'Delivery is full. Pickup is still available.' : `Delivery is available in certain areas. ${feeText(delivery.fee)}`}
            </Text>
          )}
          {values.fulfillment === 'pickup' && (
            <Stack gap={4}>
              <Text fw={600}>Pickup from</Text>
              <Text className={classes.prose}>{ADDRESS_AFTER_PAYMENT}</Text>
            </Stack>
          )}
          {delivery && !delivery.full && (values.fulfillment === 'delivery' || outside) && (
            <DeliveryAddress
              shopId={shopId}
              dropId={drop?.dropId ?? ''}
              shop={data.shop}
              offer={delivery}
              values={values}
              onChange={(changes) =>
                changeDelivery({
                  ...changes,
                  // An address outside the area leaves pickup chosen; typing a new one means they still want delivery.
                  ...(changes.outsideAddress ? { fulfillment: 'pickup' } : changes.addressParts ? { fulfillment: 'delivery' } : {}),
                })
              }
            />
          )}
        </Stack>
      )}

      {step === 'details' && (
        <Stack gap="md">
          {askedQuestions(ordering, goods, cart).map((question) => (
            <QuestionInput
              key={question.questionId}
              question={question}
              value={values.answers[question.questionId] ?? ''}
              onChange={(value) => set({ answers: { ...values.answers, [question.questionId]: value } })}
            />
          ))}
          <Textarea
            label="Anything else the baker should know?"
            autosize
            minRows={3}
            maxLength={SUBMIT_LIMITS.notes}
            value={values.notes}
            onChange={(event) => set({ notes: event.currentTarget.value })}
          />
          <RequestPhotos photos={values.photos} onChange={(photos) => set({ photos })} />
        </Stack>
      )}

      {step === 'contact' && (
        <Stack gap="md">
          <TextInput
            label="Your name"
            required
            autoComplete="name"
            maxLength={SUBMIT_LIMITS.name}
            value={values.name}
            onChange={(event) => set({ name: event.currentTarget.value })}
          />
          <TextInput
            label="Email"
            type="email"
            autoComplete="email"
            maxLength={SUBMIT_LIMITS.email}
            value={values.email}
            onChange={(event) => set({ email: event.currentTarget.value })}
          />
          <TextInput
            label="Phone"
            type="tel"
            autoComplete="tel"
            maxLength={SUBMIT_LIMITS.phone}
            value={values.phone}
            onChange={(event) => set({ phone: event.currentTarget.value })}
          />
          <Text size="sm" c="dimmed">
            Add an email or a phone number. The baker uses them only to reply about this request.
          </Text>
          <div className={classes.honeypot} aria-hidden="true">
            <TextInput
              label="Website"
              tabIndex={-1}
              autoComplete="off"
              value={values.website}
              onChange={(event) => set({ website: event.currentTarget.value })}
            />
          </div>
          <Stack gap="xs">
            <Title order={2} size="h4">Payment terms</Title>
            <Text size="sm">
              Your order will not be fulfilled until full payment is received and verified.
              {values.dueDate &&
                ` Payment must be received by ${longDate(paymentDeadline(values.dueDate, ordering.paymentPolicyDays ?? DEFAULT_PAYMENT_DAYS))}. Unpaid orders will be canceled and cannot be fulfilled.`}
            </Text>
            {ordering.termsRequired && ordering.termsText && <Text className={classes.prose}>{ordering.termsText}</Text>}
            {ordering.termsRequired && (
              <Checkbox
                label="I agree to the terms"
                checked={values.termsAccepted}
                onChange={(event) => set({ termsAccepted: event.currentTarget.checked })}
              />
            )}
          </Stack>
        </Stack>
      )}

      {step === 'review' && (
        <Stack gap="md">
          <Stack gap={2}>
            <Text fw={600}>{values.dueDate ? longDate(values.dueDate) : ''}</Text>
            {values.fulfillment === 'pickup' && <Text className={classes.wrap}>{`Pickup${drop ? pickupTimePhrase(drop) : ''}`}</Text>}
          </Stack>
          {values.fulfillment === 'delivery' && (
            <DeliveryReview
              shopId={shopId}
              dropId={drop?.dropId ?? ''}
              shop={data.shop}
              offer={delivery ?? { fee: 0, full: true, from: '', until: '' }}
              values={values}
              onChange={changeDelivery}
              notes={checkoutNotes(ordering, goods, cart)}
              onPickup={() => changeDelivery({ fulfillment: 'pickup' })}
            />
          )}
          <Stack gap="xs" component="ul" className={classes.plainList}>
            {lines.flatMap((line) => [
              <Group key={line.index} component="li" justify="space-between" wrap="nowrap" align="flex-start">
                <Text className={`${classes.wrap} ${classes.goodTitle}`}>
                  {line.qty} × {line.name}
                </Text>
                <Text>{line.lineTotal === null ? 'Price set by the baker' : formatCents(line.lineTotal)}</Text>
              </Group>,
              ...line.addOns.map((addOn) => (
                <Group key={`${line.index}-${addOn.addOnId}`} component="li" justify="space-between" wrap="nowrap" align="flex-start" pl="lg">
                  <Text className={`${classes.wrap} ${classes.goodTitle}`}>
                    + {line.qty} × {addOn.name}
                  </Text>
                  <Text>{addOn.included ? 'Free gift' : addOn.lineTotal === 0 ? 'Free' : formatCents(addOn.lineTotal)}</Text>
                </Group>
              )),
            ])}
          </Stack>
          {customizable && values.photos.length > 0 && (
            <Text size="sm">{values.photos.length === 1 ? '1 photo' : `${values.photos.length} photos`}</Text>
          )}
          {values.fulfillment === 'delivery' && (
            <Group justify="space-between">
              <Text>{DELIVERY_FEE_NAME}</Text>
              <Text>{deliveryFee > 0 ? formatCents(deliveryFee) : 'Free'}</Text>
            </Group>
          )}
          <Group justify="space-between">
            <Text fw={700}>Estimated total</Text>
            <Text fw={700}>{formatCents(estimate.total)}</Text>
          </Group>
          <Text fw={600}>
            {estimate.needsBaker || estimate.total <= 0
              ? 'The baker will confirm the price before asking you to pay.'
              : 'Your order will not be fulfilled until full payment is received and verified. Choose a payment method after placing your order.'}
          </Text>
          {values.dueDate && (
            <Text size="sm">
              Payment must be received by {longDate(paymentDeadline(values.dueDate, ordering.paymentPolicyDays ?? DEFAULT_PAYMENT_DAYS))}. Unpaid orders will be canceled and cannot be fulfilled.
            </Text>
          )}
          <Text size="sm" c="dimmed" className={classes.wrap}>
            {values.name.trim()} · {[values.email.trim(), values.phone.trim()].filter(Boolean).join(' · ')}
          </Text>
        </Stack>
      )}

      <Stack gap="md">
        {problem && (
          <Alert color={STATUS_COLOR.error} title="Please check this" role="alert">
            {problem}
          </Alert>
        )}
        {!online && step === 'review' && (
          <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
            Connect to the internet to send your request. Everything you typed is kept.
          </Alert>
        )}

        <Group justify="space-between">
          {stepIndex > 0 ? (
            <Button variant="default" onClick={back} disabled={submit.isPending}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step === 'review' ? (
            <Button
              ref={submitRef}
              onClick={() => {
                if (submit.isPending) return;
                const found = stepProblem('review', values, ordering, goods, cart, delivery);
                setProblem(found);
                if (found) return;
                if (!estimate.needsBaker && estimate.total > 0) onPlacing(estimate.total);
                submit.mutate(Date.now() - startedAt);
              }}
              loading={submit.isPending}
              disabled={!online || !liveChecked}
            >
              {liveChecked
                ? (!estimate.needsBaker && estimate.total > 0 ? 'Place order and pay' : drop ? 'Place order' : 'Submit order')
                : 'Checking today’s menu…'}
            </Button>
          ) : (
            <Button onClick={next}>Next</Button>
          )}
        </Group>
        <Text size="xs" c="dimmed">
          We collect only what’s on this form, to make and hand over your order. It’s kept in the baker’s own Google account. Google Analytics counts page visits, never your name or contact details.
        </Text>
      </Stack>
    </Stack>
  );
}

function downloadCalendar(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'order.ics';
  link.click();
  URL.revokeObjectURL(url);
}

function Sent({ data, sent, values, drop }: { data: StorefrontData; sent: OrderSubmitData; values: RequestValues; drop: PublicDrop | null }) {
  const place = values.fulfillment === 'delivery' ? values.address.trim() : ADDRESS_AFTER_PAYMENT;
  const payable = sent.total !== null && sent.total > 0;
  const next = payable
    ? 'Please pay the full amount now. Your order is confirmed only after the baker verifies payment.'
    : 'The baker will confirm the price before asking you to pay.';
  if (drop) {
    return (
      <Stack gap="md">
        <Title order={1}>Order sent</Title>
        <Text>
          Thank you! Your order number is <strong>{sent.orderNumber}</strong>. {values.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'} is {longDate(drop.pickupDate)}
          {values.fulfillment === 'pickup' ? pickupTimePhrase(drop) : pickupTimePhrase({ pickupFrom: drop.delivery?.from, pickupUntil: drop.delivery?.until })}.
        </Text>
        <Text>
          {next}
        </Text>
        {sent.orderToken && (
          <Stack gap={4}>
            <Button component={Link} to={`/#/i/${sent.orderToken}`} size="lg" w="fit-content">
              {payable ? 'Pay now' : 'View your order'}
            </Button>
            <Text size="sm" c="dimmed">
              Bookmark that page or save its link to return to your order.
            </Text>
          </Stack>
        )}
      </Stack>
    );
  }
  return (
    <Stack gap="md">
      <Title order={1}>Order sent</Title>
      <Text>
        Thank you! {next}
      </Text>
      {sent.orderNumber && (
        <Text>
          Your order number is <strong>{sent.orderNumber}</strong>.
        </Text>
      )}
      {sent.orderToken && (
        <Stack gap={4}>
          <Button component={Link} to={`/#/i/${sent.orderToken}`} w="fit-content">
            {payable ? 'Pay now' : 'View your order'}
          </Button>
          <Text size="sm" c="dimmed">
            Bookmark that page or save its link: it shows your order and lets you pay or cancel.
          </Text>
        </Stack>
      )}
      {values.dueDate && (
        <Button
          variant="light"
          w="fit-content"
          onClick={() =>
            downloadCalendar(
              calendarFile({ shopName: data.shop.name, orderNumber: sent.orderNumber, date: values.dueDate ?? '', place, now: new Date() }),
            )
          }
        >
          Add to calendar
        </Button>
      )}
    </Stack>
  );
}
