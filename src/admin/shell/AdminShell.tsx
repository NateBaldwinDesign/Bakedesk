import { AppShell, Title, UnstyledButton } from '@mantine/core';
import { Navigate, NavLink, Outlet } from 'react-router';
import { useShops } from '../../api/shops';
import classes from './AdminShell.module.css';

export const ADMIN_TABS = [
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/schedule', label: 'Schedule' },
  { to: '/admin/goods', label: 'Goods' },
  { to: '/admin/print', label: 'Print' },
  { to: '/admin/more', label: 'More' },
] as const;

/** The admin frame: shop name on top, five tabs at the bottom (plan Section 8), clear of the iPhone notch and home bar. */
export function AdminShell() {
  const { active } = useShops();
  if (!active) return <Navigate to="/admin/connect" replace />;

  return (
    <AppShell
      header={{ height: 'calc(3.5rem + env(safe-area-inset-top))' }}
      footer={{ height: 'calc(4rem + env(safe-area-inset-bottom))' }}
      padding="md"
    >
      <AppShell.Header className={classes.header}>
        <Title order={1} size="h4" className={classes.title}>
          {active.name}
        </Title>
      </AppShell.Header>

      <AppShell.Main className={classes.main}>
        <Outlet />
      </AppShell.Main>

      <AppShell.Footer className={classes.footer}>
        <nav aria-label="Main" className={classes.tabs}>
          {ADMIN_TABS.map((tab) => (
            <UnstyledButton key={tab.to} component={NavLink} to={tab.to} className={classes.tab}>
              {tab.label}
            </UnstyledButton>
          ))}
        </nav>
      </AppShell.Footer>
    </AppShell>
  );
}
