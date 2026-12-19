/**
 * Set a new password for a staff/admin account, from the server's terminal.
 * For when the password is lost and reset emails are not set up yet.
 *
 *   npm run set-password                     (asks for the email)
 *   npm run set-password -- someone@email.com
 *
 * The password is typed hidden and never printed or saved anywhere except as a bcrypt hash.
 * All of the account's existing sessions are logged out.
 */
const readline = require('node:readline');
const bcrypt = require('bcrypt');
const env = require('../src/config/env');
const prisma = require('../src/config/prisma');

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        // Show the question, then a * per typed character instead of the character itself.
        if (s.startsWith(question)) rl.output.write(question);
        else if (s === '\r\n' || s === '\n' || s === '\r') rl.output.write(s);
        else rl.output.write('*'.repeat(s.length));
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });
  });
}

function problem(pw) {
  if (pw.length < 8 || pw.length > 72) return 'Use 8 to 72 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Include at least one letter and one number.';
  return null;
}

(async () => {
  if (!process.stdin.isTTY) throw new Error('Run this in a terminal (it needs to ask for the password).');
  const email = (process.argv[2] || (await ask('Account email: '))).trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
  if (!user || !['ADMIN', 'STAFF'].includes(user.role.name)) throw new Error(`No staff or admin account uses ${email}.`);
  console.log(`Setting a new password for ${user.firstName} ${user.lastName} (${user.role.name}).`);
  if (user.status !== 'ACTIVE') console.log('Note: this account is INACTIVE, so it still cannot log in until an admin reactivates it.');

  for (let tries = 0; tries < 3; tries++) {
    const pw = await ask('New password: ', { hidden: true });
    const issue = problem(pw);
    if (issue) {
      console.log(issue);
      continue;
    }
    if ((await ask('Type it again: ', { hidden: true })) !== pw) {
      console.log('The two passwords do not match.');
      continue;
    }
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await bcrypt.hash(pw, env.BCRYPT_SALT_ROUNDS),
        tokenVersion: { increment: 1 }, // log out everywhere
      },
    });
    await prisma.activityLog.create({ data: { userId: user.id, action: 'PASSWORD_SET_FROM_SERVER', entityType: 'User', entityId: user.id } });
    console.log('Done. You can now log in at /admin/login with the new password.');
    return;
  }
  throw new Error('No password was set.');
})()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
