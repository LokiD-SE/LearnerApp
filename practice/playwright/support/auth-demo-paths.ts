// Where the demo project keeps its saved logins: the OS temp folder, never a tracked folder.
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const AUTH_DIR = join(tmpdir(), 'sandpay-auth-demo');
export const CUSTOMER_STATE = join(AUTH_DIR, 'customer.json');
export const MERCHANT_STATE = join(AUTH_DIR, 'merchant.json');
