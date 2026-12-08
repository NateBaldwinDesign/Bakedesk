/** `/admin` opens the open drop, else the next one, else the Drops list (NAV-DROPS-01). */
import { Navigate } from 'react-router';
import { BakeryLoader } from '../../components/BakeryLoader';
import { useAdminContext } from '../shell/AdminShell';
import { landingPath } from './dropPage';
import { useDrops } from './dropsApi';

export function AdminLanding() {
  const { shopId } = useAdminContext();
  const drops = useDrops(shopId);
  if (drops.isPending) return <BakeryLoader name="Loading your drops" />;
  return <Navigate to={landingPath(drops.data)} replace />;
}
