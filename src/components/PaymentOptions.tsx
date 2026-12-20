import { Button, CopyButton, Group, Stack, Text } from '@mantine/core';
import { paymentLink, type LinkMethod } from '../logic/invoice';
import type { InvoiceData } from '../logic/invoiceContracts';
import { PAYMENT_METHOD_LABELS } from '../logic/orderContracts';
import { track } from '../analytics';
import classes from './PaymentOptions.module.css';

function PayWith({ method, handle, amount, note }: { method: LinkMethod; handle: string; amount: number; note: string }) {
  const link = paymentLink(method, handle, amount, note);
  const label = PAYMENT_METHOD_LABELS[method];
  if (link) {
    return (
      <Button
        component="a"
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        variant="light"
        fullWidth
        onClick={() => track('payment_link_click', { payment_method: method })}
      >
        Pay with {label}
      </Button>
    );
  }
  return (
    <Group justify="space-between" wrap="nowrap" className={classes.manual}>
      <Stack gap={0}>
        <Text fw={600}>Pay with {label}</Text>
        <Text size="sm" className={classes.handle}>
          Send to <strong>{handle}</strong>
        </Text>
      </Stack>
      <CopyButton value={handle}>
        {({ copied, copy }) => (
          <Button variant="default" onClick={copy} aria-label={`Copy the ${label} details`}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        )}
      </CopyButton>
    </Group>
  );
}

export function PaymentOptions({ invoice, amount }: { invoice: InvoiceData; amount: number }) {
  const note = `${invoice.shop.name} order ${invoice.order.orderNumber}`;
  return (
    <>
      {invoice.paymentMethods.length > 0 || invoice.cashNote !== '' ? (
        <>
          {invoice.paymentMethods.length > 0 && (
            <Group gap="xs" wrap="nowrap" justify="space-between">
              <Text size="sm" c="dimmed">
                Please add “{note}” to your payment.
              </Text>
              <CopyButton value={note}>
                {({ copied, copy }) => (
                  <Button variant="subtle" size="compact-sm" onClick={copy} aria-label="Copy the payment note">
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                )}
              </CopyButton>
            </Group>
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
