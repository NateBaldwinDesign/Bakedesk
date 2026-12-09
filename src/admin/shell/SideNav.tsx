/**
 * The side navigation for tablets and wider screens (D-038, D-043). Its own chunk, loaded only on wide screens,
 * so Mantine's NavLink stays out of the admin's first load. A list page's view tabs become NavLinks nested under its
 * section; focused flows such as editing one good keep their own tabs. A section with sublinks shows its count on the
 * sublink it belongs to, so the open and close arrow stays.
 */
import { useState, type ReactNode } from 'react';
import { NavLink } from '@mantine/core';
import { NavigationBadge } from '../../components/NavigationBadge';
import { Link, useLocation } from 'react-router';
import { GOODS_STATUS_LABELS, GOODS_STATUS_VIEWS, goodsStatusPath, readGoodsStatus, readGoodsType } from '../goods/goodsViewParam';
import { ADMIN_TABS } from './AdminShell';
import { isTabActive, useTabBadges } from './tabBadges';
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

function useSectionLinks(counts: Partial<Record<string, ReactNode>>): Partial<Record<(typeof ADMIN_TABS)[number]['to'], SubLink[]>> {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);

  const goodsStatus = pathname === '/admin/goods' ? readGoodsStatus(params) : undefined;
  // Picking a status keeps the Goods or Boxes tab (BOX-01).
  const goodsType = pathname === '/admin/goods' ? readGoodsType(params) : 'goods';
  const goods: SubLink[] = GOODS_STATUS_VIEWS.map((status) => ({
    key: status,
    label: GOODS_STATUS_LABELS[status],
    to: goodsStatusPath(status, goodsType),
    active: goodsStatus === status,
  }));

  const inbox: SubLink[] = [
    { key: 'messages', label: 'Messages', to: '/admin/inbox', active: pathname === '/admin/inbox', rightSection: counts['/admin/inbox'] },
    { key: 'reviews', label: 'Reviews', to: '/admin/inbox/reviews', active: pathname === '/admin/inbox/reviews' },
    { key: 'archived', label: 'Archived', to: '/admin/inbox/archived', active: pathname === '/admin/inbox/archived' },
  ];
  return { '/admin/goods': goods, '/admin/inbox': inbox };
}

export function SideNav({ shopId }: { shopId: string }) {
  const { pathname } = useLocation();
  const badges = useTabBadges(shopId);
  const counts = Object.fromEntries(
    Object.entries(badges).map(([to, badge]) => [
      to,
      badge && (
        <NavigationBadge size="sm" count={badge.count} label={badge.label} />
      ),
    ]),
  );
  const sectionLinks = useSectionLinks(counts);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  return ADMIN_TABS.map((tab) => {
    const icon = <tab.Icon aria-hidden size={22} stroke={1.75} />;
    const links = sectionLinks[tab.to];
    const count = counts[tab.to];
    if (!links) {
      return (
        <NavLink
          key={tab.to}
          component={Link}
          to={tab.to}
          label={tab.label}
          leftSection={icon}
          rightSection={count}
          aria-current={isTabActive(tab.to, pathname) ? 'page' : undefined}
          classNames={navClassNames}
        />
      );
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
        data-section-active={isTabActive(tab.to, pathname) || undefined}
      >
        <SubLinks links={links} />
      </NavLink>
    );
  });
}
