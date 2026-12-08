import type { ReactNode } from 'react';
import { Button, Drawer, Stack, Text, Title } from '@mantine/core';
import { longDate } from './dates/formatDate';
import { formatCents } from './formatMoney';

export function CheckoutPaymentPrompt({
  opened,
  onClose,
  onExit,
  amount,
  dueDate,
  children,
  estimated = false,
  canViewInvoice = true,
  onViewInvoice = onClose,
}: {
  opened: boolean;
  onClose: () => void;
  onExit: () => void;
  amount: number;
  dueDate: string | null | undefined;
  children: ReactNode;
  estimated?: boolean;
  canViewInvoice?: boolean;
  onViewInvoice?: () => void;
}) {
  return (
    <Drawer
      opened={opened}
      onClose={onClose}
      onExitTransitionEnd={onExit}
      returnFocus={false}
      position="bottom"
      size="auto"
      title="Payment required"
      closeButtonProps={{ 'aria-label': 'Close payment prompt' }}
    >
      <Stack gap="md" pb="env(safe-area-inset-bottom)">
        <Title order={2}>
          {estimated ? `Estimated amount: ${formatCents(amount)}` : `Pay ${formatCents(amount)} to confirm your order`}
        </Title>
        <Text>Your order will not be fulfilled until full payment is received and verified.</Text>
        {dueDate && <Text fw={600}>Payment must be received by {longDate(dueDate)}.</Text>}
        {children}
        <Text size="sm">After sending payment, return to your invoice and choose “I sent payment” so the baker can check it.</Text>
        <Button variant="subtle" onClick={onViewInvoice} disabled={!canViewInvoice}>
          View invoice
        </Button>
      </Stack>
    </Drawer>
  );
}
