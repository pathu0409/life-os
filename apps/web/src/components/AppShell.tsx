import { useState } from 'react';
import { useAuthStore } from '../lib/stores';
import { AppHeader } from './layout/AppHeader';
import { CalendarView } from './calendar/CalendarView';
import { FinancePage } from './finance/FinancePage';
import { ChecklistPage } from './checklist/ChecklistPage';
import { ClassHubPage } from './class/ClassHubPage';
import { TaskListPage, type TaskTarget } from './tasks/TaskListPage';
import { ProfilePage } from './profile/ProfilePage';
import { AnalyticsPage } from './analytics/AnalyticsPage';
import { TimesheetPage } from './timesheet/TimesheetPage';
import { WelcomeModal } from './onboarding/WelcomeModal';
import { BusyShield } from './ui/BusyShield';

export type AppView = 'calendar' | 'tasks' | 'checklist' | 'class' | 'finance' | 'timesheet' | 'profile' | 'analytics';

export function AppShell() {
  const user = useAuthStore((s) => s.user);
  const [activeView, setActiveView] = useState<AppView>('calendar');
  // A task picked in the task list: the calendar opens its form on mount, then clears this.
  const [pendingTask, setPendingTask] = useState<TaskTarget | null>(null);

  return (
    <>
      <AppHeader
        activeView={activeView}
        onNavigate={setActiveView}
        onOpenProfile={() => setActiveView('profile')}
        user={user}
      />
      {activeView === 'calendar' && (
        <CalendarView
          onOpenFinance={() => setActiveView('finance')}
          onOpenChecklist={() => setActiveView('checklist')}
          onOpenAnalytics={() => setActiveView('analytics')}
          pendingTask={pendingTask}
          onPendingTaskConsumed={() => setPendingTask(null)}
        />
      )}
      {activeView === 'tasks' && (
        <TaskListPage
          onOpenTask={(target) => {
            setPendingTask(target);
            setActiveView('calendar');
          }}
        />
      )}
      {activeView === 'checklist' && <ChecklistPage />}
      {activeView === 'class' && <ClassHubPage />}
      {activeView === 'finance' && <FinancePage />}
      {activeView === 'timesheet' && <TimesheetPage />}
      {activeView === 'profile' && <ProfilePage />}
      {activeView === 'analytics' && <AnalyticsPage />}
      <WelcomeModal />
      <BusyShield />
    </>
  );
}
