/**
 * An encrypted envelope for syncing progress through a place that is not private (a GitHub gist).
 *
 * The progress JSON is compressed (gzip, where the browser supports it), then encrypted with AES-256-GCM
 * under a key derived from the learner's sync passphrase with PBKDF2-HMAC-SHA-256. Every envelope has its own
 * random salt and IV. The envelope's format fields are authenticated as additional data, so changing them
 * makes decryption fail instead of silently succeeding. Nothing here ever leaves the device unencrypted.
 *
 * Web Crypto only; no dependencies. The passphrase is never stored.
 */

export const ENVELOPE_APP = 'learnerapp-sync';
export const ENVELOPE_VERSION = 1;
/** OWASP's Password Storage Cheat Sheet figure for PBKDF2-HMAC-SHA256. */
export const KDF_ITERATIONS = 600_000;
/** A larger figure in a file is refused: a hostile file could otherwise make decrypting take minutes. */
export const MAX_KDF_ITERATIONS = 2_000_000;
export const MIN_PASSPHRASE_LENGTH = 8;

export interface Envelope {
  app: typeof ENVELOPE_APP;
  v: typeof ENVELOPE_VERSION;
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  /** 1 when the plaintext was gzip-compressed before encryption */
  z: 0 | 1;
  /** base64 of the ciphertext including GCM's authentication tag */
  data: string;
}

export type EnvelopeErrorCode = 'bad-passphrase' | 'unsupported' | 'corrupt';

export class EnvelopeError extends Error {
  readonly code: EnvelopeErrorCode;
  constructor(code: EnvelopeErrorCode, message: string) {
    super(message);
    this.name = 'EnvelopeError';
    this.code = code;
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Reads a stream of byte chunks to the end. */
async function collect(readable: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = readable.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    length += value.length;
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function pipe(
  bytes: Uint8Array,
  transform: { writable: WritableStream<BufferSource>; readable: ReadableStream<Uint8Array> },
): Promise<Uint8Array> {
  const writer = transform.writable.getWriter();
  // Write and read at the same time: awaiting the write first can deadlock on backpressure.
  const writing = writer.write(bytes as BufferSource).then(() => writer.close());
  const [result] = await Promise.all([collect(transform.readable), writing]);
  return result;
}

const canCompress = () =>
  typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

const additionalData = (iter: number, z: number) =>
  textEncoder.encode(`${ENVELOPE_APP}:${ENVELOPE_VERSION}:PBKDF2-SHA256:${iter}:${z}`);

async function deriveKey(passphrase: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', textEncoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Encrypts text. `iterations` is lowered only by tests, which would otherwise spend seconds on key derivation. */
export async function encryptText(
  passphrase: string,
  plaintext: string,
  iterations: number = KDF_ITERATIONS,
): Promise<string> {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new EnvelopeError(
      'bad-passphrase',
      `The passphrase needs at least ${MIN_PASSPHRASE_LENGTH} characters.`,
    );
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const z: 0 | 1 = canCompress() ? 1 : 0;
  let bytes: Uint8Array = textEncoder.encode(plaintext);
  if (z === 1) bytes = await pipe(bytes, new CompressionStream('gzip'));
  const key = await deriveKey(passphrase, salt, iterations);
  const cipher = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      additionalData: additionalData(iterations, z) as BufferSource,
    },
    key,
    bytes as BufferSource,
  );
  const envelope: Envelope = {
    app: ENVELOPE_APP,
    v: ENVELOPE_VERSION,
    kdf: 'PBKDF2-SHA256',
    iter: iterations,
    salt: toBase64(salt),
    iv: toBase64(iv),
    z,
    data: toBase64(new Uint8Array(cipher)),
  };
  return JSON.stringify(envelope);
}

function parseEnvelope(text: string): Envelope {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new EnvelopeError('corrupt', 'The synced file is not valid JSON.');
  }
  const e = json as Partial<Envelope> | null;
  if (!e || typeof e !== 'object' || e.app !== ENVELOPE_APP) {
    throw new EnvelopeError('corrupt', 'The synced file is not a LearnerApp sync file.');
  }
  if (e.v !== ENVELOPE_VERSION || e.kdf !== 'PBKDF2-SHA256') {
    throw new EnvelopeError('unsupported', 'The synced file was written by a newer version of LearnerApp.');
  }
  if (
    typeof e.iter !== 'number' ||
    !Number.isInteger(e.iter) ||
    e.iter < 1 ||
    e.iter > MAX_KDF_ITERATIONS ||
    typeof e.salt !== 'string' ||
    typeof e.iv !== 'string' ||
    typeof e.data !== 'string' ||
    (e.z !== 0 && e.z !== 1)
  ) {
    throw new EnvelopeError('corrupt', 'The synced file is damaged.');
  }
  return e as Envelope;
}

/** Decrypts text written by `encryptText`. A wrong passphrase and a modified file both fail authentication. */
export async function decryptText(passphrase: string, text: string): Promise<string> {
  const envelope = parseEnvelope(text);
  let plain: Uint8Array;
  try {
    const key = await deriveKey(passphrase, fromBase64(envelope.salt), envelope.iter);
    const buffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64(envelope.iv) as BufferSource,
        additionalData: additionalData(envelope.iter, envelope.z) as BufferSource,
      },
      key,
      fromBase64(envelope.data) as BufferSource,
    );
    plain = new Uint8Array(buffer);
  } catch {
    throw new EnvelopeError(
      'bad-passphrase',
      'Could not decrypt the synced copy: the passphrase is wrong, or the file was changed.',
    );
  }
  if (envelope.z === 1) {
    if (!canCompress()) {
      throw new EnvelopeError(
        'unsupported',
        'This browser cannot unpack the synced file (no DecompressionStream).',
      );
    }
    try {
      plain = await pipe(plain, new DecompressionStream('gzip'));
    } catch {
      throw new EnvelopeError('corrupt', 'The synced file is damaged.');
    }
  }
  return textDecoder.decode(plain);
}
