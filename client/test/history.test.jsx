import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from '../src/context/AuthContext';
import Readings from '../src/pages/Readings';
import { calendarPoints } from '../src/components/TrendChart';

vi.mock('../src/context/AuthContext', () => ({ useAuth: vi.fn() }));

test('trend includes leading, interior and trailing gaps without interpolating values', () => {
  const trend = [
    { date: '2024-02-26', average: 110.5 },
    { date: '2024-02-28', average: 120 },
  ];
  const points = calendarPoints({ startDate: '2024-02-25', endDate: '2024-02-29', trend });
  expect(points.map(point => point.average)).toEqual([null, 110.5, null, 120, null]);
  expect(points.at(-1).date).toBe('2024-02-29');
});

test('history resets filters to page one and returns from an emptied final page', async () => {
  const user = userEvent.setup();
  let rows = Array.from({ length: 21 }, (_, index) => ({
    id: String(index + 1), date: '2024-02-' + String(28 - index).padStart(2, '0'),
    timeSlot: 'after_lunch', glucoseValue: 105,
  }));
  const request = vi.fn(async (path, options) => {
    if (options.method === 'DELETE') {
      rows = rows.filter(row => path !== '/readings/' + row.id);
      return;
    }
    const params = new URL(path, 'https://test.invalid').searchParams;
    const page = Number(params.get('page'));
    const limit = Number(params.get('limit'));
    const filtered = rows.filter(row => !params.has('date') || row.date === params.get('date'));
    return {
      readings: filtered.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total: filtered.length, totalPages: Math.ceil(filtered.length / limit) },
    };
  });
  useAuth.mockReturnValue({ request });
  render(<MemoryRouter><Routes>
    <Route element={<Outlet context={{ today: '2024-02-29' }} />}>
      <Route index element={<Readings />} />
    </Route>
  </Routes></MemoryRouter>);
  const button = name => screen.getByRole('button', { name });
  await screen.findByText('Showing 1–20 of 21 readings');
  expect(button('Previous')).toBeDisabled();
  await user.click(button('Next'));
  await screen.findByText('Showing 21–21 of 21 readings');
  expect(button('Next')).toBeDisabled();
  request.mockClear();
  fireEvent.change(screen.getByLabelText('Filter by date'), { target: { value: '2024-02-28' } });
  const firstQuery = new URL(request.mock.calls[0][0], 'https://test.invalid').searchParams;
  expect(firstQuery.get('date')).toBe('2024-02-28');
  expect(firstQuery.get('page')).toBe('1');
  await screen.findByText('Showing 1–1 of 1 readings');
  await user.click(button('Clear filter'));
  await screen.findByText('Page 1 of 2');
  await user.click(button('Next'));
  await screen.findByText('Page 2 of 2');
  await user.click(button(/Delete After lunch/));
  await user.click(button('Delete reading'));
  await screen.findByText('Showing 1–20 of 20 readings');
  expect(button('Next')).toBeDisabled();
});
