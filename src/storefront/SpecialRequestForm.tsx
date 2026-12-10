import { useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Drawer, Group, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useNetwork } from '@mantine/hooks';
import { useMutation } from '@tanstack/react-query';
import { ApiError, callShop } from '../api/client';
import { BakeryLoader } from '../components/BakeryLoader';
import { MESSAGE_MAX, messageSendDataSchema, messageSendPayload, type MessageSendInput } from '../logic/messageContracts';
import { SUBMIT_LIMITS } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { track } from '../analytics';
import classes from './Storefront.module.css';

type RequestValues = Pick<MessageSendInput, 'name' | 'email' | 'phone' | 'message' | 'website'>;

function customerMessage(failure: unknown): string {
  if (!(failure instanceof ApiError)) return 'Something went wrong. Please try again.';
  return ['NETWORK', 'SERVER', 'BAD_RESPONSE'].includes(failure.code) ? failure.friendly : failure.message;
}

export function SpecialRequestForm({ shopId, opened, onClose }: { shopId: string; opened: boolean; onClose: () => void }) {
  const { online } = useNetwork();
  const [startedAt] = useState(() => Date.now());
  const submitting = useRef(false);
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<RequestValues>({
    initialValues: { name: '', email: '', phone: '', message: '', website: '' },
    validate: (values) => {
      const errors: Record<string, string> = {};
      const parsed = messageSendPayload.safeParse({ ...values, goodId: '', elapsedMs: Date.now() - startedAt });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const field = issue.path[0];
          if (typeof field === 'string' && !errors[field]) errors[field] = issue.message;
        }
      }
      if (values.email.trim() === '') errors.email = 'Please add your email.';
      return errors;
    },
  });
  const send = useMutation({
    retry: false,
    mutationFn: async (payload: MessageSendInput) => {
      const { data } = await callShop(shopId, 'message.send', { schema: messageSendDataSchema, payload });
      if (!data.sent) throw new ApiError('BAD_RESPONSE');
      return data;
    },
    onSuccess: () => track('generate_lead', { lead_source: 'special_request' }),
    onError: (failure) => setProblem(customerMessage(failure)),
    onSettled: () => { submitting.current = false; },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    form.onSubmit((values) => {
      if (!online || submitting.current || send.isSuccess) return;
      const parsed = messageSendPayload.safeParse({ ...values, goodId: '', elapsedMs: Date.now() - startedAt });
      if (!parsed.success) {
        setProblem(parsed.error.issues[0]?.message ?? 'Please check the form.');
        return;
      }
      submitting.current = true;
      setProblem(null);
      send.mutate(parsed.data);
    })(event);
  };

  return (
    <Drawer opened={opened} onClose={onClose} position="bottom" size="auto" title="Special request" closeButtonProps={{ 'aria-label': 'Close special request' }}>
      <Stack gap="md" pb="env(safe-area-inset-bottom)">
        {send.isPending ? (
          <Stack gap="md">
            <BakeryLoader compact label="Sending your request…" name="Sending your request" />
            <Text size="sm" c="dimmed">You can close this dialog and keep browsing. Keep this page open until your request is sent.</Text>
          </Stack>
        ) : send.isSuccess ? (
          <Stack gap="lg">
            <Alert color={STATUS_COLOR.success} title="Request sent" role="status">
              Your request has been sent. The baker will get back to you shortly.
            </Alert>
            <Button onClick={onClose}>Done</Button>
          </Stack>
        ) : (
          <form onSubmit={submit} noValidate>
            <Stack gap="md">
              <Text>Tell us what you have in mind, and the baker will be in touch.</Text>
              <TextInput label="Your name" required autoComplete="name" maxLength={SUBMIT_LIMITS.name} {...form.getInputProps('name')} />
              <TextInput label="Email" required type="email" autoComplete="email" maxLength={SUBMIT_LIMITS.email} {...form.getInputProps('email')} />
              <TextInput label="Phone (optional)" type="tel" autoComplete="tel" maxLength={SUBMIT_LIMITS.phone} {...form.getInputProps('phone')} />
              <Textarea label="What are you looking for?" required autosize minRows={3} maxLength={MESSAGE_MAX} {...form.getInputProps('message')} />
              <div className={classes.honeypot} aria-hidden="true">
                <TextInput label="Website" tabIndex={-1} autoComplete="off" {...form.getInputProps('website')} />
              </div>
              {problem && <Alert color={STATUS_COLOR.error} title="Couldn’t send your request" role="alert">{problem}</Alert>}
              {!online && (
                <Alert color={STATUS_COLOR.warning} title="You’re offline" role="status">
                  Connect to the internet to send your request. Everything you typed is kept.
                </Alert>
              )}
              <Group justify="flex-end">
                <Button variant="default" onClick={onClose}>Cancel</Button>
                <Button type="submit" disabled={!online}>{send.isError ? 'Try again' : 'Send request'}</Button>
              </Group>
              <Text size="xs" c="dimmed">The baker uses your contact details only to reply to your request. It’s kept in the baker’s own Google account. Google Analytics counts page visits, never your name or contact details.</Text>
            </Stack>
          </form>
        )}
      </Stack>
    </Drawer>
  );
}
