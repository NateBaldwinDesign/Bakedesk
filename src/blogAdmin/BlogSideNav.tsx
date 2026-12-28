/**
 * The blog admin's side navigation for tablets and wider screens (BLOG-16), like the shop admin's. Its own chunk,
 * loaded only on wide screens, so Mantine's NavLink stays out of the first load.
 */
import { NavLink } from '@mantine/core';
import { Link, useLocation } from 'react-router';
import classes from '../admin/shell/SideNav.module.css';
import { BLOG_ADMIN_TABS, isBlogTabActive } from './blogAdminTabs';

const navClassNames = { root: classes.navLink, label: classes.label, children: classes.children };

export function BlogSideNav() {
  const { pathname } = useLocation();
  return BLOG_ADMIN_TABS.map((tab) => (
    <NavLink
      key={tab.to}
      component={Link}
      to={tab.to}
      label={tab.label}
      leftSection={<tab.Icon aria-hidden size={22} stroke={1.75} />}
      aria-current={isBlogTabActive(tab.to, pathname) ? 'page' : undefined}
      classNames={navClassNames}
    />
  ));
}
