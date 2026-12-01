import type { Role } from './types';

export interface NavItem { label: string; href: string; icon: string; roles: Role[]; }
export const navItems: NavItem[] = [
  { label: 'Overview', href: '/dashboard', icon: 'LayoutDashboard', roles: ['admin', 'doctor', 'nurse', 'receptionist', 'lab_technician', 'billing_staff', 'patient'] },
  { label: 'Appointments', href: '/appointments', icon: 'CalendarDays', roles: ['admin', 'doctor', 'nurse', 'receptionist', 'patient'] },
  { label: 'Patients', href: '/patients', icon: 'Users', roles: ['admin', 'doctor', 'nurse', 'receptionist', 'patient'] },
  { label: 'Clinical care', href: '/clinical', icon: 'Stethoscope', roles: ['doctor', 'nurse', 'patient'] },
  { label: 'Laboratory', href: '/laboratory', icon: 'FlaskConical', roles: ['doctor', 'nurse', 'lab_technician'] },
  { label: 'Billing', href: '/billing', icon: 'ReceiptText', roles: ['billing_staff'] },
];
export function visibleNav(role: Role | undefined): NavItem[] { return navItems.filter((item) => role && item.roles.includes(role)); }
export const roleLabels: Record<Role, string> = { admin: 'Administrator', doctor: 'Doctor', nurse: 'Nurse', receptionist: 'Receptionist', lab_technician: 'Lab Technician', billing_staff: 'Billing Staff', patient: 'Patient' };
