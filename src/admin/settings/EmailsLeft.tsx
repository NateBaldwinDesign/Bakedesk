import { Alert, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { emailsTodayDataSchema } from '../../logic/setupContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { adminCall } from '../auth/authApi';

/** Show the Orders warning when this many customer emails or fewer are left today. */
export const LOW_EMAILS_LEFT = 20;

/**
 * How many customer emails Gmail still allows today. Only the shop script can ask Gmail,
 * so this always goes to the script. An older script without this action hides it quietly.
 */
export function useEmailsLeft(shopId: string) {
  return useQuery({
    queryKey: ['shop', shopId, 'emails-today'],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'emails.today', { schema: emailsTodayDataSchema, payload: {}, signal })).data.left,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

const emailsWord = (left: number) => (left === 1 ? '1 customer email' : `${left} customer emails`);

/** A plain line for the Emails screen. */
export function EmailsLeftLine({ shopId }: { shopId: string }) {
  const left = useEmailsLeft(shopId).data;
  if (left === undefined) return null;
  return (
    <Text size="sm" c="dimmed">
      {emailsWord(left)} left today. Gmail allows about 100 a day.
    </Text>
  );
}

/** A warning on Orders, only when few emails are left today. */
export function LowEmailsAlert({ shopId }: { shopId: string }) {
  const left = useEmailsLeft(shopId).data;
  if (left === undefined || left > LOW_EMAILS_LEFT) return null;
  return (
    <Alert color={STATUS_COLOR.warning} title={left === 0 ? 'No customer emails left today' : `Only ${emailsWord(left)} left today`}>
      Gmail allows about 100 emails a day. After that, emails won’t go out until tomorrow. The app tells you when one
      doesn’t send, so you can text the link instead.
    </Alert>
  );
}
