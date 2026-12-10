/**
 * "Message to order" (BK-03, D-083): a short note to the baker about a good that isn't open for ordering.
 * Part of the lazy good-sheet chunk, so it costs the storefront's first load nothing.
 */
import { useState } from 'react';
import { Alert, Button, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useNetwork } from '@mantine/hooks';
import { useMutation } from '@tanstack/react-query';
import { ApiError, callShop } from '../api/client';
import { MESSAGE_MAX, messageSendDataSchema, messageSendPayload } from '../logic/messageContracts';
import { SUBMIT_LIMITS } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { track } from '../analytics';
import classes from './Storefront.module.css';

function customerMessage(failure: unknown): string {
  if (!(failure instanceof ApiError)) return 'Something went wrong. Please try again.';
  return ['NETWORK', 'SERVER', 'BAD_RESPONSE'].includes(failure.code) ? failure.friendly : failure.message;
}

export function MessageForm({ shopId, goodId, goodName }: { shopId: string; goodId: string; goodName: string }) {
  const { online } = useNetwork();
  const [startedAt] = useState(() => Date.now());
  const [values, setValues] = useState({ name: '', email: '', phone: '', message: '', website: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const set = (changes: Partial<typeof values>) => setValues((current) => ({ ...current, ...changes }));

  const send = useMutation({
    mutationFn: async (payload: unknown) => (await callShop(shopId, 'message.send', { schema: messageSendDataSchema, payload })).data,
    onSuccess: () => track('generate_lead', { lead_source: 'message_to_order', item_id: goodId, item_name: goodName }),
    onError: (failure) => setProblem(customerMessage(failure)),
  });

  if (send.isSuccess) {
    return (
      <Alert color={STATUS_COLOR.success} title="Message sent" role="status">
        Thanks! The baker will get back to you about {goodName}.
      </Alert>
    );
  }

  const submit = () => {
    setProblem(null);
    const parsed = messageSendPayload.safeParse({ goodId, ...values, elapsedMs: Date.now() - startedAt });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Please check the form.');
      return;
    }
    send.mutate(parsed.data);
  };

  return (
    <Stack gap="md">
      <TextInput label="Your name" required autoComplete="name" maxLength={SUBMIT_LIMITS.name} value={values.name} onChange={(event) => set({ name: event.currentTarget.value })} />
      <TextInput label="Email" type="email" autoComplete="email" maxLength={SUBMIT_LIMITS.email} value={values.email} onChange={(event) => set({ email: event.currentTarget.value })} />
      <TextInput label="Phone" type="tel" autoComplete="tel" maxLength={SUBMIT_LIMITS.phone} value={values.phone} onChange={(event) => set({ phone: event.currentTarget.value })} />
      <Textarea
        label="Message"
        required
        autosize
        minRows={3}
        maxLength={MESSAGE_MAX}
        placeholder="For example: could I get a dozen on Saturday?"
        value={values.message}
        onChange={(event) => set({ message: event.currentTarget.value })}
      />
      <div className={classes.honeypot} aria-hidden="true">
        <TextInput label="Website" tabIndex={-1} autoComplete="off" value={values.website} onChange={(event) => set({ website: event.currentTarget.value })} />
      </div>
      {problem && (
        <Alert color={STATUS_COLOR.error} title="Please check this" role="alert">
          {problem}
        </Alert>
      )}
      {!online && (
        <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
          Connect to the internet to send your message. Everything you typed is kept.
        </Alert>
      )}
      <Button onClick={submit} loading={send.isPending} disabled={!online} fullWidth>
        Send message
      </Button>
      <Text size="xs" c="dimmed">
        Add an email or a phone number. The baker uses them only to reply to this message. It’s kept in the baker’s own Google account. Google Analytics counts page visits, never your name or contact details.
      </Text>
    </Stack>
  );
}
