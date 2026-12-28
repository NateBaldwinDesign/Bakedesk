import { useOutletContext } from 'react-router';

/** What every admin screen gets from the shell. The blog admin gives the same, so it can show Brand and Appearance (BLOG-16). */
export interface AdminContext {
  shopId: string;
}

export const useAdminContext = () => useOutletContext<AdminContext>();
