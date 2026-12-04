import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { IconLock } from '@tabler/icons-react';
import { StoreProvider } from './store/store';
import Layout from './components/Layout';
import { Login, SecurityCode, Locked, Invite } from './pages/Auth';
import Dashboard from './pages/Dashboard';
import { CompanyList, CompanyDetail } from './pages/Companies';
import { BookingList, BookingDetail } from './pages/Bookings';
import { DeliveryList, DeliveryDetail } from './pages/Deliveries';
import { SupportList, SupportDetail } from './pages/Support';
import Payments from './pages/Payments';
import Account from './pages/Account';
import { Empty } from './components/ui';
import { ME } from './data/seed';

/** Platform sections that belong to other RigSetGo roles, and who looks after them. */
export const NOT_MINE: Record<string, { name: string; who: string }> = {
  verification: { name: 'Supplier Verification', who: 'Rachel Kim (Compliance Officer)' },
  listings: { name: 'Listings Moderation', who: 'Rachel Kim (Compliance Officer)' },
  catalog: { name: 'Categories & Catalog', who: 'Rachel Kim (Compliance Officer)' },
  compliance: { name: 'Compliance Documents', who: 'Rachel Kim (Compliance Officer)' },
  reviews: { name: 'Reviews Moderation', who: 'Rachel Kim (Compliance Officer)' },
  payouts: { name: 'Payouts & Reconciliation', who: 'David Owens (Finance Officer)' },
  credit: { name: 'Credit & Collections', who: 'David Owens (Finance Officer)' },
  reports: { name: 'Reports & Exports', who: 'David Owens (Finance Officer)' },
  fees: { name: 'Fees & Policies', who: 'Nick (Super Admin)' },
  staff: { name: 'Staff & Roles', who: 'Nick (Super Admin)' },
  audit: { name: 'Audit History', who: 'Nick (Super Admin)' },
  settings: { name: 'Platform Settings', who: 'Nick (Super Admin)' },
};

function NoAccess() {
  const loc = useLocation();
  const s = NOT_MINE[loc.pathname.split('/')[1]];
  if (!s) return <Empty title="Page not found" text="This page does not exist." action={<Link className="btn btn-primary" to="/">Go to the dashboard</Link>} />;
  return (
    <section className="card">
      <Empty
        icon={<IconLock size={28} />}
        title={`${s.name} is not part of your role`}
        text={`As a ${ME.role}, you can see the Dashboard, Support & Disputes, Bookings, Deliveries & Tracking, Companies & Users and Payments & Refunds. ${s.name} is looked after by ${s.who}. If you need access, ask ${ME.admin}, the Super Admin.`}
        action={
          <Link className="btn btn-primary" to="/">
            Go to the dashboard
          </Link>
        }
      />
    </section>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <HashRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/login/code" element={<SecurityCode />} />
          <Route path="/login/locked" element={<Locked />} />
          <Route path="/invite" element={<Invite />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="support" element={<SupportList />} />
            <Route path="support/:id" element={<SupportDetail />} />
            <Route path="bookings" element={<BookingList />} />
            <Route path="bookings/:id" element={<BookingDetail />} />
            <Route path="deliveries" element={<DeliveryList />} />
            <Route path="deliveries/:id" element={<DeliveryDetail />} />
            <Route path="companies" element={<CompanyList />} />
            <Route path="companies/:id" element={<CompanyDetail />} />
            <Route path="payments" element={<Payments />} />
            <Route path="account" element={<Account />} />
            <Route path="*" element={<NoAccess />} />
          </Route>
        </Routes>
      </HashRouter>
    </StoreProvider>
  );
}
