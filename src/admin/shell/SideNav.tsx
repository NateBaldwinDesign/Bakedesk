/**
 * The side navigation for tablets and wider screens (D-038, D-043). Its own chunk, loaded only on wide screens,
 * so Mantine's NavLink stays out of the admin's first load. A list page's view tabs become NavLinks nested under its
 * section; focused flows such as editing one good keep their own tabs.
 */
import { useState, type ReactNode } from 'react';
import { Badge, NavLink } from '@mantine/core';
import { Link, NavLink as RouterNavLink, useLocation } from 'react-router';
import { ORDER_VIEWS } from '../../logic/orderContracts';
import { GOODS_STATUS_LABELS, GOODS_STATUS_VIEWS, goodsStatusPath, readGoodsStatus, readGoodsType } from '../goods/goodsViewParam';
import { useLatestRequestCount } from '../orders/ordersApi';
import { ORDER_VIEW_LABELS, orderViewPath, readOrderView } from '../orders/orderViewParam';
import { SCHEDULE_PAGES } from '../schedule/ScheduleHeader';
import { ADMIN_TABS } from './AdminShell';
import classes from './SideNav.module.css';

const navClassNames = { root: classes.navLink, label: classes.label, children: classes.children };

interface SubLink {
  key: string;
  label: string;
  to: string;
  active: boolean;
  rightSection?: ReactNode;
}

function SubLinks({ links }: { links: SubLink[] }) {
  return links.map((link) => (
    <NavLink
      key={link.key}
      component={Link}
      to={link.to}
      label={link.label}
      aria-current={link.active ? 'page' : undefined}
      rightSection={link.rightSection}
      classNames={navClassNames}
    />
  ));
}

function useSectionLinks(shopId: string): Partial<Record<(typeof ADMIN_TABS)[number]['to'], SubLink[]>> {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const requestCount = useLatestRequestCount(shopId) ?? 0;

  const orderView = pathname === '/admin/orders' ? readOrderView(params) : undefined;
  const orders: SubLink[] = ORDER_VIEWS.map((view) => ({
    key: view,
    label: ORDER_VIEW_LABELS[view],
    to: orderViewPath(view),
    active: orderView === view,
    rightSection:
      view === 'requests' && requestCount > 0 ? (
        <Badge size="sm" circle aria-label={`${requestCount} new`}>
          {requestCount}
        </Badge>
      ) : undefined,
  }));

  const goodsStatus = pathname === '/admin/goods' ? readGoodsStatus(params) : undefined;
  // Picking a status keeps the Goods or Boxes tab (BOX-01).
  const goodsType = pathname === '/admin/goods' ? readGoodsType(params) : 'goods';
  const goods: SubLink[] = GOODS_STATUS_VIEWS.map((status) => ({
    key: status,
    label: GOODS_STATUS_LABELS[status],
    to: goodsStatusPath(status, goodsType),
    active: goodsStatus === status,
  }));

  const onDrops = pathname.startsWith('/admin/schedule/drops');
  const schedule: SubLink[] = SCHEDULE_PAGES.map((page) => ({
    key: page.value,
    label: page.label,
    to: page.to,
    active: page.value === 'drops' ? onDrops : pathname === '/admin/schedule',
  }));
  return { '/admin/orders': orders, '/admin/schedule': schedule, '/admin/goods': goods };
}

export function SideNav({ shopId }: { shopId: string }) {
  const { pathname } = useLocation();
  const sectionLinks = useSectionLinks(shopId);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  return ADMIN_TABS.map((tab) => {
    const icon = <tab.Icon aria-hidden size={22} stroke={1.75} />;
    const links = sectionLinks[tab.to];
    if (!links) {
      return <NavLink key={tab.to} component={RouterNavLink} to={tab.to} label={tab.label} leftSection={icon} classNames={navClassNames} />;
    }
    const opened = !closed.has(tab.to);
    const toggle = (open: boolean) =>
      setClosed((current) => {
        const next = new Set(current);
        if (open) next.delete(tab.to);
        else next.add(tab.to);
        return next;
      });
    return (
      <NavLink
        key={tab.to}
        component="button"
        type="button"
        aria-expanded={opened}
        label={tab.label}
        leftSection={icon}
        opened={opened}
        onChange={toggle}
        classNames={navClassNames}
        data-section-active={pathname.startsWith(tab.to) || undefined}
      >
        <SubLinks links={links} />
      </NavLink>
    );
  });
}
