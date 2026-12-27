import type { Permission } from '@mostakhlas/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AccountPage } from '../features/auth/AccountPage.tsx';
import { LoginPage } from '../features/auth/LoginPage.tsx';
import { NewPasswordPage } from '../features/auth/NewPasswordPage.tsx';
import { ActivityPage } from '../features/activity/ActivityPage.tsx';
import { HomePage } from '../features/home/HomePage.tsx';
import { CategoriesPage, ClientsPage, PartiesPage, WorkItemsPage } from '../features/records/pages.tsx';
import { MyCustodyPage } from '../features/transactions/MyCustody.tsx';
import { CustodyPage } from '../features/custody/CustodyPage.tsx';
import { OpeningsPage } from '../features/openings/OpeningsPage.tsx';
import { AccountsPage } from '../features/accounting/AccountsPage.tsx';
import { JournalPage } from '../features/accounting/JournalPage.tsx';
import { PeriodsPage } from '../features/accounting/PeriodsPage.tsx';
import { FinancialStatementPage } from '../features/accounting/StatementPage.tsx';
import { AlertsPage } from '../features/alerts/AlertsPage.tsx';
import { ContractPage } from '../features/contracts/ContractPage.tsx';
import { ContractsPage } from '../features/contracts/ContractsPage.tsx';
import { StatementPage } from '../features/contracts/StatementPage.tsx';
import { MyProjectsPage } from '../features/projects/MyProjects.tsx';
import { ProjectPage } from '../features/projects/ProjectPage.tsx';
import { ProjectsPage } from '../features/projects/ProjectsPage.tsx';
import { ClientPage, PartyPage } from '../features/records/cards.tsx';
import { TransactionsPage } from '../features/transactions/TransactionsPage.tsx';
import { TransactionDialogs } from '../features/transactions/TransactionDialogs.tsx';
import { BlankReportPage, ReadyReportPage, SavedReportPage } from '../features/reports/ReportPage.tsx';
import { NewReportPage, ReportsPage } from '../features/reports/ReportsPage.tsx';
import { RolePage } from '../features/roles/RolePage.tsx';
import { RolesPage } from '../features/roles/RolesPage.tsx';
import { UsersPage } from '../features/users/UsersPage.tsx';
import { ApiError, onRefused } from '../shared/api.ts';
import { I18nProvider, useI18n } from '../shared/i18n/index.tsx';
import { SESSION_KEY, SessionProvider, useSession } from '../shared/session.tsx';
import { Empty, LoadError, Skeleton, ToastProvider } from '../shared/ui/feedback.tsx';
import { ErrorScreen } from './errors.tsx';
import { Layout } from './Layout.tsx';

const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: (times, error) => times < 2 && error instanceof ApiError && error.code === 'network' } },
});
onRefused((code, reading) => {
  if (code === 'unauthenticated') client.setQueryData(SESSION_KEY, null);
  // Access changed: ask again who is signed in and what they may do.
  if (code === 'forbidden' || code === 'password_change_required') void client.invalidateQueries({ queryKey: SESSION_KEY });
  // The screen shows old data: load it again, so opening the record a second time works.
  if (!reading && (code === 'stale' || code === 'not_found')) void client.invalidateQueries();
});

function NotFound() {
  const { t } = useI18n();
  return <Empty text={t.common.notFound}><Link className="button" to="/">{t.common.goHome}</Link></Empty>;
}
function Allowed({ permission, children }: { permission: Permission[]; children: ReactNode }) {
  const { can } = useSession(), { t } = useI18n();
  return permission.some(can) ? children : <Empty text={t.errors.forbidden}><Link className="button" to="/">{t.common.goHome}</Link></Empty>;
}
function Pages() {
  const { session } = useSession();
  if (!session) return <LoginPage />;
  if (session.user.mustChangePassword) return <NewPasswordPage />;
  const guard = (permission: Permission | Permission[], page: ReactNode) => <Allowed permission={[permission].flat()}>{page}</Allowed>;
  return (
    <TransactionDialogs><Layout>
      <Routes>
        <Route index element={<HomePage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="transactions" element={guard('transactions.view', <TransactionsPage />)} />
        <Route path="custody" element={guard('cashAccounts.view', <CustodyPage />)} />
        <Route path="my-custody" element={guard('ownCustody.view', <MyCustodyPage />)} />
        <Route path="projects" element={guard('projects.view', <ProjectsPage />)} />
        <Route path="projects/:id" element={guard(['projects.view', 'ownProjects.view'], <ProjectPage />)} />
        <Route path="my-projects" element={guard('ownProjects.view', <MyProjectsPage />)} />
        <Route path="contracts" element={guard('contracts.view', <ContractsPage />)} />
        <Route path="contracts/:id" element={guard('contracts.view', <ContractPage />)} />
        <Route path="contracts/:id/statements/:statementId" element={guard('contracts.view', <StatementPage />)} />
        <Route path="alerts" element={guard('alerts.view', <AlertsPage />)} />
        <Route path="reports" element={guard('reports.view', <ReportsPage />)} />
        <Route path="reports/new" element={guard('reports.view', <NewReportPage />)} />
        <Route path="reports/new/:dataset" element={guard('reports.view', <BlankReportPage />)} />
        <Route path="reports/ready/:key" element={guard('reports.view', <ReadyReportPage />)} />
        <Route path="reports/saved/:id" element={guard('reports.view', <SavedReportPage />)} />
        <Route path="reports/statements/:key" element={guard('statements.view', <FinancialStatementPage />)} />
        <Route path="journal" element={guard('journal.view', <JournalPage />)} />
        <Route path="journal/accounts" element={guard('journal.view', <AccountsPage />)} />
        <Route path="periods" element={guard('periods.view', <PeriodsPage />)} />
        <Route path="openings" element={guard('openings.view', <OpeningsPage />)} />
        <Route path="clients" element={guard('clients.view', <ClientsPage />)} />
        <Route path="clients/:id" element={guard('projects.view', <ClientPage />)} />
        <Route path="parties/:id" element={guard('parties.view', <PartyPage />)} />
        <Route path="parties" element={guard('parties.view', <PartiesPage />)} />
        <Route path="work-items" element={guard('workItems.view', <WorkItemsPage />)} />
        <Route path="categories" element={guard('categories.view', <CategoriesPage />)} />
        <Route path="users" element={guard('users.view', <UsersPage />)} />
        <Route path="roles" element={guard('roles.view', <RolesPage />)} />
        <Route path="roles/new" element={guard('roles.create', <RolePage key="new" />)} />
        <Route path="roles/:id" element={guard('roles.view', <RolePage key="edit" />)} />
        <Route path="activity" element={guard('audit.view', <ActivityPage />)} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout></TransactionDialogs>
  );
}
export function App() {
  return (
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ErrorScreen><SessionProvider loading={<Skeleton rows={3} />} failed={(error, retry) => <LoadError error={error} retry={retry} />}>
          <ToastProvider><BrowserRouter><Pages /></BrowserRouter></ToastProvider>
        </SessionProvider></ErrorScreen>
      </I18nProvider>
    </QueryClientProvider>
  );
}
