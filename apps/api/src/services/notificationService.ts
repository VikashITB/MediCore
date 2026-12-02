import { logger } from '../logger.js';

export type NotificationChannel = 'email' | 'sms';
export interface NotificationMessage { channel: NotificationChannel; recipient: string; event: 'appointment.booked' | 'appointment.cancelled'; appointmentId: string; }
export interface NotificationResult { channel: NotificationChannel; status: 'sent' | 'duplicate' | 'failed'; sandbox: true; }
export type NotificationSender = (message: NotificationMessage) => Promise<void>;

export const sandboxEmailSender: NotificationSender = async (message) => {
  if (!message.recipient.includes('@')) throw new Error('Sandbox email recipient is invalid');
};
export const sandboxSmsSender: NotificationSender = async (message) => {
  if (!/^\+?[0-9()\- ]{7,}$/.test(message.recipient)) throw new Error('Sandbox SMS recipient is invalid');
};

export class SandboxNotificationService {
  private readonly delivered = new Set<string>();
  constructor(private readonly senders: Record<NotificationChannel, NotificationSender> = { email: sandboxEmailSender, sms: sandboxSmsSender }) {}

  async send(message: NotificationMessage): Promise<NotificationResult> {
    const key = `${message.event}:${message.appointmentId}:${message.channel}:${message.recipient}`;
    if (this.delivered.has(key)) return { channel: message.channel, status: 'duplicate', sandbox: true };
    try {
      await this.senders[message.channel](message);
      this.delivered.add(key);
      logger.info({ channel: message.channel, event: message.event, sandbox: true, status: 'sent' }, 'sandbox notification delivered');
      return { channel: message.channel, status: 'sent', sandbox: true };
    } catch {
      logger.warn({ channel: message.channel, event: message.event, sandbox: true, status: 'failed' }, 'sandbox notification failed');
      return { channel: message.channel, status: 'failed', sandbox: true };
    }
  }
}

export const sandboxNotifications = new SandboxNotificationService();

export async function notifyAppointmentEvent(appointment: any, event: NotificationMessage['event']): Promise<NotificationResult[]> {
  const patient = appointment.patient_email || appointment.email;
  const phone = appointment.patient_phone || appointment.phone;
  const messages: NotificationMessage[] = [];
  if (patient) messages.push({ channel: 'email', recipient: patient, event, appointmentId: String(appointment.id) });
  if (phone) messages.push({ channel: 'sms', recipient: phone, event, appointmentId: String(appointment.id) });
  return Promise.all(messages.map((message) => sandboxNotifications.send(message)));
}
