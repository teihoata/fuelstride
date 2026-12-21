import type { Context } from 'hono';

import { ApiError } from '../errors.js';
import type { AppEnv, SessionUser } from './app-env.js';

export function sessionUser(c: Context<AppEnv>): SessionUser {
  const user = c.get('user');
  if (user === undefined) {
    throw new ApiError('unauthorized', 'Sign in to continue.');
  }
  return user;
}
