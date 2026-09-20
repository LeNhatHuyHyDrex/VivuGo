import 'reflect-metadata';
import { validateEnvironment } from './environment.validation';

describe('validateEnvironment', () => {
  const valid = {
    NODE_ENV: 'test',
    APP_PORT: '3000',
    DATABASE_URL: 'postgresql://localhost/test',
    DIRECT_URL: 'postgresql://localhost/test',
    CORS_ORIGINS: 'http://localhost:3001',
  };

  it('normalizes a valid environment', () => {
    expect(validateEnvironment(valid)).toEqual(expect.objectContaining({ APP_PORT: 3000 }));
  });

  it('fails fast when a required variable is missing', () => {
    const { DATABASE_URL: _databaseUrl, ...missing } = valid;
    expect(() => validateEnvironment(missing)).toThrow('Invalid backend environment');
  });
});
