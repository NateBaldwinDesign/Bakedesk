/**
 * Email a drop's customers by hand (DROP-PICKUP-01): choose the email, add a message, choose people, then check the
 * finished email and the emails left today before anything goes out. The message starts blank every time (K10).
 */
import { useState, type FormEvent } from 'react';
import { Alert, Button, Checkbox, Drawer, Group, List, Radio, Skeleton, Stack, Text, Textarea, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError } from '../../api/client';
import { shortDate } from '../../components/dates/formatDate';
import { EmailFrame } from '../../components/EmailFrame';
import { useOnline } from '../../components/OfflineBanner';
import { showSaved } from '../../components/savedToast';
import { SheetSave } from '../../components/SheetSave';
import type { Drop } from '../../logic/dropContracts';
import { DROP_EMAIL_LIMITS, type DropRecipient, type DropsEmailCustomersData } from '../../logic/dropEmailContracts';
import { dropOrderEmail, emailLookFrom, testOrderLook, type DropEmailKind } from '../../logic/email';
import { makeId } from '../../logic/newIds';
import { pickupInstructionsFor } from '../../logic/pickupPlace';
import { orderPickupTimes, pickupTimeText } from '../../logic/pickupTimes';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { ordersKey, siteUrl } from '../orders/ordersApi';
import { useEmailsLeft } from '../settings/EmailsLeft';
import { useShopSettings } from '../settings/settingsApi';
import { needsScriptUpdate } from './dropsApi';
import { emailDropCustomers, useDropRecipients } from './dropEmailsApi';

/** Automatic emails stop when this few are left (D-067), so the baker is warned before going below it. */
const LOW_AFTER_SEND = 10;

const wrap = { overflowWrap: 'anywhere' } as const;
const customers = (count: number) => (count === 1 ? '1 customer' : `${count} customers`);
const emails = (count: number) => (count === 1 ? '1 email' : `${count} emails`);

const KINDS: { value: DropEmailKind; label: string; description: string }[] = [
  { value: 'ready', label: 'Pickup is ready', description: 'Says the order is ready, with the pickup day and time.' },
  { value: 'reminder', label: 'Pickup reminder', description: 'Reminds them of the pickup day and time.' },
  { value: 'message', label: 'Your own message', description: 'Your words, with the pickup day and time.' },
];

const sentOn = (stamp: string) =>
  new Date(stamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function recipientNote(person: DropRecipient): string {
  return [
    `Order ${person.orderNumber}`,
    ...(person.hasEmail ? [] : ['No email on this order. Text or call instead.']),
    ...(person.reminderSentAt ? [`Reminder sent ${sentOn(person.reminderSentAt)}`] : []),
    ...(person.readySentAt ? [`Ready email sent ${sentOn(person.readySentAt)}`] : []),
  ].join(' · ');
}

function errorText(error: unknown): string {
  if (needsScriptUpdate(error)) return 'Update your shop script to the newest version to email a drop’s customers. The setup guide shows how.';
  // The script explains what changed, for example an order canceled a moment ago.
  if (error instanceof ApiError && (error.code === 'CONFLICT' || error.code === 'BAD_REQUEST')) return error.message;
  return friendlyError(error);
}

/** The email most likely wanted today. */
const firstKind = (pickupDate: string, today: string): DropEmailKind =>
  pickupDate === today ? 'ready' : pickupDate > today ? 'reminder' : 'message';

export function DropEmailSheet({ shopId, drop, onClose }: { shopId: string; drop: Drop; onClose: () => void }) {
  const recipients = useDropRecipients(shopId, drop.dropId);
  return (
    <Drawer opened onClose={onClose} position="bottom" title="Email customers">
      {recipients.data ? (
        <DropEmailForm shopId={shopId} drop={drop} listed={recipients.data.recipients} today={recipients.data.today} onClose={onClose} />
      ) : recipients.isError ? (
        <LoadFailed title="Couldn’t load this drop’s customers" text={errorText(recipients.error)} onRetry={() => void recipients.refetch()} />
      ) : (
        <Stack gap="md" role="status" aria-label="Loading this drop’s customers">
          <Skeleton height={120} />
          <Skeleton height={80} />
          <Skeleton height={160} />
        </Stack>
      )}
    </Drawer>
  );
}

function DropEmailForm({ shopId, drop, listed, today, onClose }: { shopId: string; drop: Drop; listed: DropRecipient[]; today: string; onClose: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const settings = useShopSettings(shopId);
  const emailsLeft = useEmailsLeft(shopId);
  // Kept as first loaded, so nobody joins the list between checking the email and sending it.
  const [people] = useState(listed);
  const [kind, setKind] = useState<DropEmailKind>(() => firstKind(drop.pickupDate, today));
  const [message, setMessage] = useState('');
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [checking, setChecking] = useState(false);
  /** One ID per finished email, so pressing Send again after a dropped connection never emails anyone twice. */
  const [request, setRequest] = useState({ content: '', id: '' });

  const reachable = people.filter((person) => person.hasEmail);
  const chosen = reachable.filter((person) => !skipped.has(person.orderId));
  const time = pickupTimeText(drop);

  const send = useMutation({
    mutationFn: () =>
      emailDropCustomers(shopId, {
        dropId: drop.dropId,
        orderIds: chosen.map((person) => person.orderId),
        kind,
        message: message.trim(),
        siteUrl: siteUrl(),
        requestId: request.id,
      }),
    onSuccess: ({ results }) => {
      void queryClient.invalidateQueries({ queryKey: ['shop', shopId, 'emails-today'] });
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      if (results.every((result) => result.email === 'sent')) {
        showSaved(`Emailed ${customers(results.length)}`);
        onClose();
      }
    },
  });

  // The sheet opens from inside the drop's form, so its own submits must not save the drop.
  const onSubmit = (work: () => void) => (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    work();
  };

  if (send.data) return <SomeFailed results={send.data.results} people={people} onClose={onClose} />;
  if (people.length === 0) return <Text>No fully paid orders are waiting for pickup in this drop, so there’s nobody to email yet.</Text>;

  const first = chosen[0];
  if (checking && first) {
    const look = settings.data ? emailLookFrom(settings.data.theme.roles, settings.data.settings) : null;
    const email =
      look &&
      dropOrderEmail(drop.test === true ? testOrderLook(look) : look, kind, {
        customerName: first.customerName,
        orderNumber: first.orderNumber,
        dueDate: first.dueDate,
        today,
        delivery: first.delivery,
        ...orderPickupTimes(first, drop),
        pickupPlace: first.delivery
          ? undefined
          : { address: (settings.data?.settings.default_pickup_address ?? '').trim(), instructions: pickupInstructionsFor(settings.data?.settings.pickup_instructions, drop) },
        message: message.trim(),
        link: siteUrl(),
      });
    const left = emailsLeft.isFetching || emailsLeft.isError ? undefined : emailsLeft.data;
    const tooFew = left !== undefined && left < chosen.length;
    return (
      <form onSubmit={onSubmit(() => send.mutate())}>
        <Stack gap="section">
          <Stack gap="sm">
            <Title order={2} size="h4">
              Check it before you send
            </Title>
            <Text style={wrap}>
              This goes to <strong>{customers(chosen.length)}</strong>: {chosen.map((person) => person.customerName).join(', ')}.
            </Text>
            <EmailsNote left={left} checking={emailsLeft.isFetching} needed={chosen.length} />
          </Stack>
          {email ? (
            <Stack gap="sm">
              <Text style={wrap}>
                <strong>Subject:</strong> {email.subject}
              </Text>
              <EmailFrame html={email.htmlBody} />
              <Text size="sm" c="dimmed" style={wrap}>
                This is the copy for {first.customerName}. Everyone gets their own name, order number and order page link.
                {chosen.some((person) => person.delivery !== first.delivery) && ' Delivery customers see the delivery time, and pickup customers see the pickup time and place.'}
              </Text>
            </Stack>
          ) : settings.isError ? (
            <LoadFailed title="Couldn’t show the email" text={friendlyError(settings.error)} onRetry={() => void settings.refetch()} />
          ) : (
            <Skeleton height={320} />
          )}
          {send.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t confirm the emails were sent">
              {errorText(send.error)} You can press Send again: nobody gets this same email twice.
            </Alert>
          )}
          {!online && <OfflineNote />}
          <Button variant="default" onClick={() => setChecking(false)} disabled={send.isPending}>
            Go back
          </Button>
        </Stack>
        <SheetSave label={`Send to ${customers(chosen.length)}`} saving={send.isPending} disabled={!online || !email || tooFew || emailsLeft.isFetching} />
      </form>
    );
  }

  const check = () => {
    const content = JSON.stringify([kind, message.trim(), chosen.map((person) => person.orderId)]);
    if (content !== request.content) setRequest({ content, id: makeId('email', [...crypto.getRandomValues(new Uint8Array(10))]) });
    send.reset();
    setChecking(true);
    void emailsLeft.refetch();
  };
  const allChosen = chosen.length === reachable.length;
  return (
    <form onSubmit={onSubmit(check)}>
      <Stack gap="section">
        <Stack gap="sm">
          <Radio.Group label="Which email?" value={kind} onChange={(next) => setKind(next as DropEmailKind)}>
            <Stack gap="sm" mt="xs">
              {KINDS.map((option) => (
                <Radio key={option.value} value={option.value} label={option.label} description={option.description} />
              ))}
            </Stack>
          </Radio.Group>
          <Text size="sm" c="dimmed">
            {time
              ? `Pickup is ${shortDate(drop.pickupDate)}, ${time}.`
              : `Pickup is ${shortDate(drop.pickupDate)}, with no time set. To include a time, close this, fill in “Pickup from” and save the drop first.`}
          </Text>
        </Stack>
        <Textarea
          label={kind === 'message' ? 'Your message' : 'Add a message (optional)'}
          description="For example, where to find the order, or whether to knock."
          required={kind === 'message'}
          autosize
          minRows={3}
          maxRows={10}
          maxLength={DROP_EMAIL_LIMITS.message}
          value={message}
          onChange={(event) => setMessage(event.currentTarget.value)}
        />
        <Stack gap="sm">
          <Group justify="space-between">
            <Title order={2} size="h4">
              Who gets it
            </Title>
            {reachable.length > 1 && (
              <Button variant="subtle" size="compact-sm" onClick={() => setSkipped(new Set(allChosen ? reachable.map((person) => person.orderId) : []))}>
                {allChosen ? 'Clear all' : 'Choose everyone'}
              </Button>
            )}
          </Group>
          <Text size="sm" c="dimmed">
            Only fully paid orders waiting for pickup are listed. {chosen.length} of {reachable.length} chosen.
          </Text>
          {people.map((person) => (
            <Checkbox
              key={person.orderId}
              label={person.customerName}
              description={recipientNote(person)}
              style={wrap}
              disabled={!person.hasEmail}
              checked={person.hasEmail && !skipped.has(person.orderId)}
              onChange={(event) => {
                const next = new Set(skipped);
                if (event.currentTarget.checked) next.delete(person.orderId);
                else next.add(person.orderId);
                setSkipped(next);
              }}
            />
          ))}
        </Stack>
        {!online && <OfflineNote />}
      </Stack>
      <SheetSave label="Send" saving={false} disabled={!online || chosen.length === 0 || (kind === 'message' && message.trim() === '')} />
    </form>
  );
}

const OfflineNote = () => <Text size="sm">You’re offline. Connect to the internet to send emails.</Text>;

function LoadFailed({ title, text, onRetry }: { title: string; text: string; onRetry: () => void }) {
  return (
    <Alert color={STATUS_COLOR.error} title={title}>
      <Stack gap="sm" align="flex-start">
        <Text size="sm">{text}</Text>
        <Button variant="light" onClick={onRetry}>
          Try again
        </Button>
      </Stack>
    </Alert>
  );
}

function EmailsNote({ left, checking, needed }: { left: number | undefined; checking: boolean; needed: number }) {
  if (checking) return <Text size="sm">Checking how many emails you have left today…</Text>;
  if (left === undefined) return <Text size="sm">We couldn’t check how many emails you have left today. If there aren’t enough, nothing is sent.</Text>;
  if (left < needed) {
    return (
      <Alert color={STATUS_COLOR.error} title="Not enough emails left today">
        This needs {emails(needed)}, and Gmail allows {left} more today. Go back and choose fewer people, or try again tomorrow.
      </Alert>
    );
  }
  const after = left - needed;
  const words = `You have ${emails(left)} left today. After this you’ll have ${after}.`;
  if (after >= LOW_AFTER_SEND) return <Text size="sm">{words}</Text>;
  return (
    <Alert color={STATUS_COLOR.warning} title="Few emails left after this">
      {words} Order confirmations, alerts and automatic reminders share the same daily limit.
    </Alert>
  );
}

function SomeFailed({ results, people, onClose }: { results: DropsEmailCustomersData['results']; people: DropRecipient[]; onClose: () => void }) {
  const failedIds = new Set(results.filter((result) => result.email !== 'sent').map((result) => result.orderId));
  return (
    <Stack gap="md">
      <Alert color={STATUS_COLOR.warning} title={`${customers(failedIds.size)} didn’t get the email`}>
        <Stack gap="sm">
          <Text size="sm">
            {results.length - failedIds.size} of {emails(results.length)} went out. Text or call these customers, or email just them again:
          </Text>
          <List size="sm" style={wrap}>
            {people
              .filter((person) => failedIds.has(person.orderId))
              .map((person) => (
                <List.Item key={person.orderId}>
                  {person.customerName}, order {person.orderNumber}
                </List.Item>
              ))}
          </List>
        </Stack>
      </Alert>
      <Button variant="default" onClick={onClose}>
        Done
      </Button>
    </Stack>
  );
}
