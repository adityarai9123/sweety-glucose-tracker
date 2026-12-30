import { cloneElement } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { useAuth } from '../src/context/AuthContext';
import Reports from '../src/pages/Reports';

vi.mock('../src/context/AuthContext', () => ({ useAuth: vi.fn() }));

// jsdom has no layout. Give the real Recharts plot a fixed viewport.
vi.mock('recharts', async importOriginal => ({
  ...await importOriginal(),
  ResponsiveContainer: ({ children }) => cloneElement(children, { width: 640, height: 300 }),
}));

const monthly = {
  type: 'monthly', startDate: '2024-02-01', endDate: '2024-02-29',
  highest: 130, lowest: 100, average: 115, count: 4,
  trend: [1, 2, 4, 5].map((day, i) => ({
    date: '2024-02-0' + day, average: 100 + i * 10, count: 1,
    highest: 100 + i * 10, lowest: 100 + i * 10,
  })),
};

async function openMonthly(report) {
  const user = userEvent.setup();
  const today = '2024-03-01';
  const daily = { type: 'daily', startDate: today, endDate: today, count: 0 };
  useAuth.mockReturnValue({
    request: async path => ({ report: path === '/reports/monthly?date=' + today ? report : daily }),
  });
  render(<MemoryRouter><Routes>
    <Route element={<Outlet context={{ today }} />}>
      <Route index element={<Reports />} />
    </Route>
  </Routes></MemoryRouter>, { onCaughtError: () => {} });
  await user.click(screen.getByRole('button', { name: 'Monthly' }));
  await screen.findByText('Monthly summary');
  return user;
}

test('monthly chart draws two separate line segments across a missing day', async () => {
  await openMonthly(monthly);
  const chart = await screen.findByRole('region', { name: 'Daily average glucose' }, { timeout: 4000 });
  // Each SVG move command begins a separate segment.
  await waitFor(() => {
    const path = chart.querySelector('.recharts-line-curve')?.getAttribute('d');
    expect(path?.match(/M/g)).toHaveLength(2);
  });
});

test('empty monthly report shows guidance without a chart', async () => {
  await openMonthly({ ...monthly, count: 0, average: null, highest: null, lowest: null, trend: [] });
  expect(screen.getByText(/No readings in this period/)).toBeVisible();
  expect(screen.queryByText('Daily average glucose')).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('a chart render failure leaves statistics and report navigation usable', async () => {
  const user = await openMonthly({ ...monthly, trend: null });
  expect(await screen.findByRole('alert')).toHaveTextContent(/chart could not be loaded.*statistics are still available/i);
  const stats = screen.getByRole('region', { name: 'Statistics' });
  expect(within(stats).getByText('115.0')).toBeVisible();
  expect(screen.queryByText('Try again')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Daily' }));
  expect(await screen.findByText('Daily summary')).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
