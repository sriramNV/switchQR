export interface DemoIdentity {
  subject: string;
  email: string;
  displayName: string;
}

export const demoIdentities = {
  personal: {
    subject: 'demo:personal',
    email: 'personal@demo.invalid',
    displayName: 'Personal workspace',
  },
  sample: {
    subject: 'demo:sample',
    email: 'sample@demo.invalid',
    displayName: 'Sample workspace',
  },
} as const satisfies Record<'personal' | 'sample', DemoIdentity>;
