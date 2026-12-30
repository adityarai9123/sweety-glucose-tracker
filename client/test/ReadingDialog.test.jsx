import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { ReadingDialog } from '../src/components/ReadingDialog';
import { useAuth } from '../src/context/AuthContext';

vi.mock('../src/context/AuthContext', () => ({ useAuth: vi.fn() }));

const date = '2024-02-29';
const slot = { date, timeSlot: 'after_lunch' };

async function setup({ reading = slot, readings = [], submit = vi.fn() } = {}) {
  const user = userEvent.setup();
  const request = vi.fn(async (path, options) => {
    if (options.method) return submit(path, options);
    return { readings };
  });
  useAuth.mockReturnValue({ request });
  const onSaved = vi.fn();
  render(<ReadingDialog today={date} action={{ reading }} close={vi.fn()} onSaved={onSaved} />);
  const save = screen.getByRole('button', { name: reading.id ? 'Save changes' : 'Save reading' });
  await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
  return { user, input: screen.getByLabelText('Glucose value'), save, request, submit, onSaved };
}

test.each([
  ['', 'Please enter a glucose value.'],
  ['   ', 'Please enter a glucose value.'],
  ['abc', 'Please enter a valid glucose value.'],
  ['95mg', 'Please enter a valid glucose value.'],
  ['39', 'Value must be between 40 and 600 mg/dl.'],
  ['601', 'Value must be between 40 and 600 mg/dl.'],
  ['95.5', 'Value must be a whole number.'],
])('rejects "%s" with accessible feedback', async (value, message) => {
  const { user, input, submit, save } = await setup();
  if (value) await user.type(input, value);
  await user.click(save);
  expect(input).toHaveAccessibleDescription(message);
  expect(input).toHaveFocus();
  expect(submit).not.toHaveBeenCalled();
});

test.each([40, 600])('saves the boundary value %i as a JSON number', async glucoseValue => {
  const reading = { ...slot, glucoseValue };
  const submit = vi.fn().mockResolvedValue({ reading });
  const { user, input, save, onSaved } = await setup({ submit });
  await user.type(input, String(glucoseValue));
  await user.click(save);
  expect(submit).toHaveBeenCalledWith('/readings', { method: 'POST', body: reading });
  expect(onSaved).toHaveBeenCalledWith(reading, 'Reading added.');
});

test('a future date blocks submission', async () => {
  const { user, save, submit } = await setup();
  const field = screen.getByLabelText('Date');
  fireEvent.change(field, { target: { value: '2024-03-01' } });
  await user.click(save);
  expect(field).toHaveAccessibleDescription('Date cannot be in the future.');
  expect(submit).not.toHaveBeenCalled();
});

test('editing on a full day keeps the current slot available and patches only changes', async () => {
  const reading = { id: '7', ...slot, glucoseValue: 120 };
  const readings = [reading, ...['morning_fasting', 'after_breakfast', 'after_dinner']
    .map((timeSlot, index) => ({ id: String(index + 1), timeSlot, date, glucoseValue: 110 }))];
  const submit = vi.fn().mockResolvedValue({ reading: { ...reading, glucoseValue: 125 } });
  const { user, input, save } = await setup({ reading, readings, submit });
  expect(screen.getByRole('radio', { name: 'After lunch' })).toBeChecked();
  expect(screen.getByRole('radio', { name: /After dinner/ })).toBeDisabled();
  expect(input).toHaveValue('120');
  await user.clear(input);
  await user.type(input, '125');
  await user.click(save);
  expect(submit).toHaveBeenCalledWith('/readings/7', { method: 'PATCH', body: { glucoseValue: 125 } });
});

test('changing the date rechecks occupied slots and blocks a full day', async () => {
  const { user, input, save, submit, request } = await setup();
  request.mockResolvedValueOnce({ readings: ['morning_fasting', 'after_breakfast', 'after_lunch', 'after_dinner']
    .map((timeSlot, i) => ({ timeSlot, id: String(i + 1) })) });
  await user.type(input, '105');
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2024-02-28' } });
  expect(await screen.findByText('You can add only 4 readings per day.')).toBeInTheDocument();
  expect(save).toBeDisabled();
  expect(submit).not.toHaveBeenCalled();
});

test('a duplicate response keeps the form open with its entered value', async () => {
  const message = 'You already have an After lunch reading for this date.';
  const submit = vi.fn().mockRejectedValue(Object.assign(new Error(message), { status: 409 }));
  const { user, input, save, onSaved } = await setup({ submit });
  await user.type(input, '105');
  await user.click(save);
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(input).toHaveValue('105');
  expect(onSaved).not.toHaveBeenCalled();
});

test('a pending submission cannot be repeated', async () => {
  const pending = Promise.withResolvers();
  const submit = vi.fn(() => pending.promise);
  const { user, input, save, onSaved } = await setup({ submit });
  await user.type(input, '110');
  await user.dblClick(save);
  expect(save).toBeDisabled();
  expect(input).toBeDisabled();
  expect(submit).toHaveBeenCalledTimes(1);
  pending.resolve({ reading: { ...slot, glucoseValue: 110 } });
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
});
