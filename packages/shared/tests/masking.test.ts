import { describe, expect, it } from 'vitest';
import { isSensitiveEnvKey, sanitizeEnvList, sanitizeEnvString } from '../src/utils/masking.js';

describe('secret masking utilities', () => {
  it('identifies sensitive keys', () => {
    expect(isSensitiveEnvKey('DB_PASSWORD')).toBe(true);
    expect(isSensitiveEnvKey('JWT_SECRET')).toBe(true);
    expect(isSensitiveEnvKey('GITHUB_TOKEN')).toBe(true);
    expect(isSensitiveEnvKey('STRIPE_API_KEY')).toBe(true);
    expect(isSensitiveEnvKey('NODE_ENV')).toBe(false);
    expect(isSensitiveEnvKey('PORT')).toBe(false);
  });

  it('masks sensitive values while keeping non-sensitive ones readable', () => {
    expect(sanitizeEnvString('DB_PASSWORD=supersecret123')).toEqual({
      key: 'DB_PASSWORD',
      value: 'su••••••23',
      masked: true,
    });

    expect(sanitizeEnvString('NODE_ENV=production')).toEqual({
      key: 'NODE_ENV',
      value: 'production',
      masked: false,
    });
  });

  it('masks credentials embedded in connection URLs even for generic keys', () => {
    expect(sanitizeEnvString('SERVICE_ENDPOINT=postgresql://appuser:s3cr3t@db:5432/prod')).toEqual({
      key: 'SERVICE_ENDPOINT',
      value: 'postgresql://appuser:••••••••@db:5432/prod',
      masked: true,
    });
  });

  it('sorts sanitized environment variables alphabetically', () => {
    const result = sanitizeEnvList(['Z_VAR=1', 'API_KEY=abcdef', 'APP_NAME=universe']);
    expect(result.map((item) => item.key)).toEqual(['API_KEY', 'APP_NAME', 'Z_VAR']);
    expect(result[0]?.masked).toBe(true);
    expect(result[1]?.masked).toBe(false);
  });
});
