import * as dotenv from 'dotenv';

dotenv.config();

const env = process.env;
const isProduction = env.NODE_ENV === 'production';

function parseNumber(value: string | undefined, defaultValue: number): number {
  if (value === undefined || value === '') return defaultValue;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

function parseBoolean(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value === '') return defaultValue;
  return value === 'true' || value === '1';
}

export const config = {
  database: {
    host: env.DB_HOST || 'localhost',
    port: parseNumber(env.DB_PORT, 5432),
    username: env.DB_USERNAME || 'postgres',
    password: env.DB_PASSWORD || 'postgres',
    database: env.DB_DATABASE || 'booking_service',
    logging: parseBoolean(env.DB_LOGGING, !isProduction),
    synchronize: parseBoolean(env.DB_SYNCHRONIZE, !isProduction),
  },
  app: {
    port: parseNumber(env.PORT, 3000),
  },
  jwt: {
    secret: env.JWT_SECRET || 'default_jwt_secret_key_change_in_production',
    expiresIn: env.JWT_EXPIRES_IN || '7d',
  },
  credit: {
    defaultScore: parseNumber(env.DEFAULT_CREDIT_SCORE, 100),
    threshold: parseNumber(env.CREDIT_THRESHOLD, 60),
  },
};

export default config;
