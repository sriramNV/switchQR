import { randomBytes, randomUUID } from 'node:crypto';
import type { SampleFixtures } from '../application/workspace.service.js';
import { demoIdentities } from '../domain/identities.js';
import { utcDay } from '../../db/domain/rules.js';
import type { Database } from '../../db/infrastructure/database.js';

const DAY = 86_400_000;
const fixtures = [
  {
    name: 'Table menu',
    destination: 'https://example.com/table-menu',
    paused: false,
    scans: [5, 8, 12, 9, 8],
  },
  {
    name: 'Packaging guide',
    destination: 'https://example.com/packaging-guide',
    paused: false,
    scans: [2, 3, 5, 4, 4],
  },
  {
    name: 'Conference schedule',
    destination: 'https://example.com/conference-schedule',
    paused: true,
    scans: [2, 3, 1, 3],
  },
];

export class SqliteDemoFixtures implements SampleFixtures {
  constructor(
    private readonly database: Database,
    private readonly now: () => number = Date.now,
  ) {}

  async initializeSample(): Promise<void> {
    const now = this.now();
    await this.database.transaction(true, async db => {
      const [existing] = await db.query(
        'SELECT id FROM accounts WHERE auth_user_id=?',
        demoIdentities.sample.subject,
      );
      if (existing) return;
      const accountId = randomUUID();
      await db.query(
        'INSERT INTO accounts(id,auth_user_id,email,display_name,created_at) VALUES (?,?,?,?,?)',
        accountId,
        demoIdentities.sample.subject,
        demoIdentities.sample.email,
        demoIdentities.sample.displayName,
        new Date(now),
      );
      await db.query('INSERT INTO subscriptions(account_id) VALUES (?)', accountId);
      for (const [index, fixture] of fixtures.entries()) {
        const id = randomUUID();
        const createdAt = new Date(now - 30 * DAY);
        const updatedAt = new Date(now - index * 1000);
        await db.query(
          `INSERT INTO editable_codes(
            id,owner_id,slug,create_key,create_fingerprint,name,content_type,destination,
            foreground,paused,created_at,updated_at
          ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          id,
          accountId,
          randomBytes(16).toString('hex'),
          randomUUID(),
          randomBytes(32).toString('hex'),
          fixture.name,
          'website',
          fixture.destination,
          '#14231F',
          fixture.paused,
          createdAt,
          updatedAt,
        );
        await db.query(
          `INSERT INTO destination_changes(
            code_id,code_version,actor_id,changed_at,change_type
          ) VALUES (?,?,?,?,?)`,
          id,
          1,
          accountId,
          createdAt,
          'created',
        );
        for (const [offset, count] of fixture.scans.entries()) {
          const day = utcDay(now - (offset + 1) * DAY);
          await db.query(
            'INSERT INTO daily_scans(code_id,utc_day,request_count,last_request_at) VALUES (?,?,?,?)',
            id,
            day,
            count,
            new Date(Date.parse(`${day}T12:00:00.000Z`)),
          );
        }
      }
    });
  }
}
