import { randomUUID } from 'node:crypto';
export const origin = 'https://qr.example.test';
export const A = 'https://menu.example.test/a';
export const B = 'https://menu.example.test/b';
export const midnight = Date.UTC(2026, 11, 20);
export const day = 86400000;
export const identity = () => ({
  subject: randomUUID(),
  email: 'owner@example.test',
  displayName: 'Anita',
});
export const draft = (fields = {}) => ({
  name: ' Table menu ',
  createKey: randomUUID(),
  contentType: 'website',
  destination: A,
  ...fields,
});
export const pro = paidThrough => ({
  plan: 'pro',
  status: 'active',
  paidThrough,
  cancelAtEnd: true,
});
export const active = ({ id }, destination = A) => ({ active: true, id, destination });
export const tables = [
  'accounts',
  'subscriptions',
  'folders',
  'editable_codes',
  'destination_changes',
  'daily_scans',
  'abuse_reports',
  'access_changes',
];
