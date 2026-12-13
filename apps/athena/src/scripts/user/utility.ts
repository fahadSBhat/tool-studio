import { parseArgs } from 'node:util';
import { z } from 'zod';
import { getDatabaseEnvs } from '../../config/config';
import { createDatabase } from '../../database/database';

/** Opens a database connection from the same env the API uses (.env.local, .env). */
export const connectDatabase = () => createDatabase(getDatabaseEnvs());

const credentialsSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(10, 'Password must be at least 10 characters'),
});

export type AdminCredentials = z.output<typeof credentialsSchema>;

/**
 * Reads a line without echoing it. On a TTY the characters are hidden; when stdin is piped
 * (for example `echo "$PW" | yarn script:user --email ...`) the first line is used.
 */
export function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  return new Promise((resolve, reject) => {
    stdout.write(question);

    if (!stdin.isTTY) {
      let data = '';
      stdin.setEncoding('utf8');
      stdin.on('data', (chunk) => {
        data += chunk;
      });
      stdin.on('end', () => resolve(data.split(/\r?\n/)[0] ?? ''));
      stdin.on('error', reject);
      return;
    }

    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    const onData = (char: string) => {
      for (const key of char) {
        if (key === '\r' || key === '\n' || key === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (key === '\u0003') {
          stdin.setRawMode(false);
          stdout.write('\n');
          process.exit(130);
        }
        if (key === '\u007f' || key === '\b') {
          value = value.slice(0, -1);
        } else {
          value += key;
        }
      }
    };
    stdin.on('data', onData);
  });
}

/** `--email you@example.com`; the password is prompted so it never lands in shell history. */
export async function readAdminCredentials(argv: string[] = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    options: { email: { type: 'string', short: 'e' } },
    allowPositionals: false,
  });

  if (!values.email) {
    throw new Error('Missing --email. Usage: yarn script:user --email you@example.com');
  }

  const password = await promptHidden('Admin password (min 10 characters): ');
  return credentialsSchema.parse({ email: values.email, password });
}
