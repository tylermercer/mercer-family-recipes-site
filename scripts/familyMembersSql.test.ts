import { describe, expect, it } from 'vitest';
import { addMemberSql, checkName, checkUsername, renameMemberSql, sqlString } from './familyMembersSql';

describe('checkUsername', () => {
  it('normalizes and accepts usernames', () => {
    expect(checkUsername(' @Jane_Doe ')).toEqual({ username: 'jane_doe' });
    expect(checkUsername('a.b-c9')).toEqual({ username: 'a.b-c9' });
  });

  it('refuses anything that could break out of SQL or a URL', () => {
    for (const bad of ['', "jane'; DROP TABLE user;--", 'jane doe', '-jane', 'jane&t=x', 'x'.repeat(40)]) {
      expect(checkUsername(bad)).toHaveProperty('error');
    }
  });
});

describe('checkName', () => {
  it('trims names and refuses empty or long ones', () => {
    expect(checkName('  Jane  ')).toEqual({ name: 'Jane' });
    expect(checkName('   ')).toHaveProperty('error');
    expect(checkName('x'.repeat(101))).toHaveProperty('error');
  });
});

describe('sqlString', () => {
  it('doubles single quotes', () => {
    expect(sqlString("O'Brien")).toBe("'O''Brien'");
  });
});

describe('addMemberSql', () => {
  it('inserts the account with a placeholder email', () => {
    expect(addMemberSql('jane', "Jane O'Brien")).toBe(
      'INSERT INTO `user` (`id`, `name`, `username`, `email`, `email_verified`, `created_at`, `updated_at`) '
      + "VALUES ('family-jane', 'Jane O''Brien', 'jane', 'jane@family.invalid', 0, unixepoch(), unixepoch());",
    );
  });
});

describe('renameMemberSql', () => {
  it('updates the display name by username', () => {
    expect(renameMemberSql('jane', 'Janie')).toBe(
      "UPDATE `user` SET `name` = 'Janie', `updated_at` = unixepoch() WHERE `username` = 'jane';",
    );
  });
});
