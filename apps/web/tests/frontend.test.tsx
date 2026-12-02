import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { visibleNav } from '@/lib/roles';
import { api } from '@/lib/api';
import LoginPage from '@/app/login/page';
import LaboratoryPage from '@/app/(workspace)/laboratory/page';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/lib/api', () => ({
  api: {
    login: jest.fn(),
    labOrders: jest.fn().mockResolvedValue({ data: [{ id: 'order-1', patient_id: 'patient-1', test_name: 'DEMO panel', priority: 'routine', status: 'completed', ordered_at: '2031-01-01', has_final_result: false, has_corrected_result: false }], pagination: { total: 1 } }),
    addLabResult: jest.fn(() => new Promise(() => undefined)),
    updateLabStatus: jest.fn(),
  },
  getSession: jest.fn(() => ({ accessToken: 'token', refreshToken: 'refresh', user: { id: 'lab-1', role: 'lab_technician', email: 'lab@example.test' } })),
  saveSession: jest.fn(),
}));

describe('role-aware frontend', () => {
  it('validates the login form before submitting', async () => {
    render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('renders navigation permissions by role', () => {
    expect(visibleNav('billing_staff').map((item) => item.label)).toEqual(['Overview', 'Billing']);
    expect(visibleNav('receptionist').map((item) => item.label)).toContain('Appointments');
    expect(visibleNav('receptionist').map((item) => item.label)).not.toContain('Clinical care');
    expect(visibleNav('lab_technician').map((item) => item.label)).toContain('Laboratory');
  });

  it('disables Save while a result is pending and prevents double submission', async () => {
    const client = new QueryClient();
    render(<QueryClientProvider client={client}><LaboratoryPage /></QueryClientProvider>);
    await screen.findByText('Enter result');
    fireEvent.click(screen.getByRole('button', { name: 'Enter result' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Lab result' }), { target: { value: 'DEMO result' } });
    const save = screen.getByRole('button', { name: 'Save' });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled());
    expect(api.addLabResult).toHaveBeenCalledTimes(1);
  });
});
