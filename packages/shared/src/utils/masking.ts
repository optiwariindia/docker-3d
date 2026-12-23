import type { ContainerEnvVar } from '../types/docker.js';

const SENSITIVE_KEY_PATTERNS = [
  /pass(word|phrase)?/i,
  /secret/i,
  /token/i,
  /api[_-]?key/i,
  /private[_-]?key/i,
  /access[_-]?key/i,
  /auth/i,
  /credential/i,
  /signature/i,
  /signing/i,
  /encryption/i,
  /jwt/i,
  /dsn/i,
  /connection[_-]?string/i,
  /mongo(db)?[_-]?uri/i,
  /database[_-]?url/i,
  /redis[_-]?url/i,
  /webhook/i,
  /cert/i,
];

const URL_CREDENTIALS_REGEX = /^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^:@\s]+):([^@\s]+)@(.+)$/;

export function isSensitiveEnvKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

export function maskSecretValue(value: string): string {
  if (!value) return '••••••••';
  if (value.length <= 4) return '••••••••';
  return `${value.slice(0, 2)}••••••${value.slice(-2)}`;
}

export function sanitizeEnvString(rawEnvEntry: string): ContainerEnvVar {
  const eqIndex = rawEnvEntry.indexOf('=');
  if (eqIndex === -1) {
    return {
      key: rawEnvEntry,
      value: '',
      masked: false,
    };
  }

  const key = rawEnvEntry.slice(0, eqIndex);
  const rawValue = rawEnvEntry.slice(eqIndex + 1);

  if (isSensitiveEnvKey(key)) {
    return {
      key,
      value: maskSecretValue(rawValue),
      masked: true,
    };
  }

  const urlMatch = rawValue.match(URL_CREDENTIALS_REGEX);
  if (urlMatch) {
    const [, scheme, user, , rest] = urlMatch;
    return {
      key,
      value: `${scheme}${user}:••••••••@${rest}`,
      masked: true,
    };
  }

  return {
    key,
    value: rawValue,
    masked: false,
  };
}

export function sanitizeEnvList(rawEnvList: string[]): ContainerEnvVar[] {
  return rawEnvList
    .map(sanitizeEnvString)
    .sort((a, b) => a.key.localeCompare(b.key));
}
