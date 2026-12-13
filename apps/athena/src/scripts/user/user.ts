/*
 * Creates the RBAC groups and an admin user who belongs to every group.
 *
 *   yarn script:user --email you@example.com      (the password is prompted)
 *
 * Safe to run again: groups are upserted, and the admin's password is reset to the one entered.
 * Credentials are never read from the repo or the environment.
 */
import { hash } from 'argon2';
import { SEED_GROUPS } from '../../constants/groups';
import { groups, userGroups } from '../../group/group.entity';
import { users } from '../../user/user.entity';
import { connectDatabase, readAdminCredentials, type AdminCredentials } from './utility';

export async function createAdminUser({ email, password }: AdminCredentials) {
  const { pool, db } = connectDatabase();

  try {
    for (const group of SEED_GROUPS) {
      await db
        .insert(groups)
        .values(group)
        .onConflictDoUpdate({ target: groups.name, set: { description: group.description } });
    }
    console.log(`Groups ready: ${SEED_GROUPS.map((group) => group.name).join(', ')}`);

    const passwordHash = await hash(password);
    const normalizedEmail = email.toLowerCase();
    const [admin] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        passwordHash,
        role: 'ADMIN',
        kind: 'MEMBER',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          passwordHash,
          role: 'ADMIN',
          status: 'ACTIVE',
          isDeleted: false,
          emailVerifiedAt: new Date(),
        },
      })
      .returning({ id: users.id });

    if (!admin) {
      throw new Error('Failed to create the admin user');
    }

    const allGroups = await db.select({ id: groups.id }).from(groups);
    await db
      .insert(userGroups)
      .values(allGroups.map((group) => ({ userId: admin.id, groupId: group.id })))
      .onConflictDoNothing();

    console.log(`Admin ready: ${normalizedEmail} (member of ${allGroups.length} groups)`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  readAdminCredentials()
    .then(createAdminUser)
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
