// Usage: pnpm tsx tools/hash-password.ts '<비밀번호>'  -> prints a bcrypt hash for OWNER_PASSWORD_HASH
import bcrypt from 'bcryptjs';

const plain = process.argv[2];
if (!plain) {
  console.error("usage: pnpm tsx tools/hash-password.ts '<password>'");
  process.exit(1);
}
void bcrypt.hash(plain, 10).then((h) => console.log(h));
