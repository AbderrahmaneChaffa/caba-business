import { Route, Routes } from 'react-router-dom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { NotFound } from '../../shared/components/NotFound';
import { Profile } from '../profile/Profile';
import { AdminAnnouncements } from './AdminAnnouncements';
import { AdminLogs } from './AdminLogs';
import { AdminOverview } from './AdminOverview';
import { AdminPayments } from './AdminPayments';
import { AdminPlan } from './AdminPlan';
import { AdminPlans } from './AdminPlans';
import { AdminSettings } from './AdminSettings';
import { AdminSubscriptions } from './AdminSubscriptions';
import { AdminSupport } from './AdminSupport';
import { AdminSystem } from './AdminSystem';
import { AdminUser } from './AdminUser';
import { AdminUsers } from './AdminUsers';
import { AdminWorkspace } from './AdminWorkspace';
import { AdminWorkspaces } from './AdminWorkspaces';
import { AdminCase } from './market/AdminCase';
import { AdminListing } from './market/AdminListing';
import { AdminMarket } from './market/AdminMarket';
import { AdminStore } from './market/AdminStore';

export default function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="users/:id" element={<AdminUser />} />
        <Route path="workspaces" element={<AdminWorkspaces />} />
        <Route path="workspaces/:id" element={<AdminWorkspace />} />
        <Route path="workspaces/:id/support" element={<AdminSupport />} />
        <Route path="subscriptions" element={<AdminSubscriptions />} />
        <Route path="payments" element={<AdminPayments />} />
        <Route path="plans" element={<AdminPlans />} />
        <Route path="plans/:id" element={<AdminPlan />} />
        <Route path="market" element={<AdminMarket />} />
        <Route path="market/stores/:id" element={<AdminStore />} />
        <Route path="market/listings/:id" element={<AdminListing />} />
        <Route path="market/cases/:id" element={<AdminCase />} />
        <Route path="announcements" element={<AdminAnnouncements />} />
        <Route path="logs" element={<AdminLogs />} />
        <Route path="system" element={<AdminSystem />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
