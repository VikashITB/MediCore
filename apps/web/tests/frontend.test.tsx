import { fireEvent, render, screen } from '@testing-library/react';
import { visibleNav } from '@/lib/roles';
import LoginPage from '@/app/login/page';

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock('@/lib/api', () => ({ api: { login: jest.fn() }, saveSession: jest.fn() }));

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
});
