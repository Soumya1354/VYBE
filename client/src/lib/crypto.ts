/**
 * VYBE End-to-End Encryption (E2EE) Module
 * Uses standard Web Crypto API primitives only — NO custom cryptography:
 *   - Key Agreement: ECDH on NIST curve P-256
 *   - Key Derivation: HKDF with SHA-256
 *   - Authenticated Encryption: AES-256-GCM with fresh random 96-bit IV per message
 *
 * Private keys are persisted ONLY on the user's device (localStorage) and never sent to the server.
 */

import type { EncryptedPayload } from '@/types';

const STORAGE_PREFIX = 'vybe_e2ee_keypair_v1_';

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.byteLength; i++) binary += String.fromCharCode(arr[i]);
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export interface StoredKeyPair {
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
}

export function isWebCryptoAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.crypto?.subtle);
}

export async function getOrCreateIdentityKeys(userId: string): Promise<StoredKeyPair | null> {
  if (!isWebCryptoAvailable()) return null;
  const key = `${STORAGE_PREFIX}${userId}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing) {
      const parsed = JSON.parse(existing) as StoredKeyPair;
      if (parsed.publicKeyJwk?.x && parsed.privateKeyJwk?.d) return parsed;
    }
  } catch {
    // Regenerate if corrupted
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const stored: StoredKeyPair = { publicKeyJwk, privateKeyJwk };
  localStorage.setItem(key, JSON.stringify(stored));
  return stored;
}

async function deriveSharedAesKey(privateKeyJwk: JsonWebKey, peerPublicKeyJwk: JsonWebKey): Promise<CryptoKey> {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );
  const peerPublicKey = await crypto.subtle.importKey(
    'jwk',
    { kty: 'EC', crv: 'P-256', x: peerPublicKeyJwk.x, y: peerPublicKeyJwk.y },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  const sharedBits = await crypto.subtle.deriveBits({ name: 'ECDH', public: peerPublicKey }, privateKey, 256);
  const hkdfKey = await crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('VYBE-E2EE-DM-V1'),
      info: new TextEncoder().encode('aes-256-gcm-message-key'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptDirectMessage(
  userId: string,
  peerPublicKeyJwk: JsonWebKey,
  plaintext: string
): Promise<EncryptedPayload | null> {
  if (!isWebCryptoAvailable() || !peerPublicKeyJwk?.x) return null;
  const myKeys = await getOrCreateIdentityKeys(userId);
  if (!myKeys) return null;

  const aesKey = await deriveSharedAesKey(myKeys.privateKeyJwk, peerPublicKeyJwk);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);

  return {
    ciphertext: toBase64(ciphertext),
    iv: toBase64(iv),
    senderPublicKeyJwk: { kty: 'EC', crv: 'P-256', x: myKeys.publicKeyJwk.x, y: myKeys.publicKeyJwk.y },
    algorithm: 'ECDH-P256+HKDF-SHA256+AES-256-GCM',
    version: 1,
  };
}

export async function decryptDirectMessage(
  userId: string,
  payload: EncryptedPayload,
  otherPartyPublicKeyJwk?: JsonWebKey | null
): Promise<string> {
  if (!isWebCryptoAvailable()) return '[Web Crypto unavailable in this browser]';
  const myKeys = await getOrCreateIdentityKeys(userId);
  if (!myKeys) return '[Missing local E2EE key]';

  // If I sent the message, derive using peer's public key; otherwise use sender's public key
  const isFromMe =
    payload.senderPublicKeyJwk?.x === myKeys.publicKeyJwk.x &&
    payload.senderPublicKeyJwk?.y === myKeys.publicKeyJwk.y;
  const remoteKey = isFromMe ? otherPartyPublicKeyJwk : payload.senderPublicKeyJwk;
  if (!remoteKey?.x) return '[Encrypted on another device — peer key unavailable]';

  try {
    const aesKey = await deriveSharedAesKey(myKeys.privateKeyJwk, remoteKey);
    const iv = fromBase64(payload.iv);
    const cipherBytes = fromBase64(payload.ciphertext);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      aesKey,
      cipherBytes as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '[Unable to decrypt — key pair rotated or mismatched]';
  }
}

export async function computeSafetyNumber(keyA?: JsonWebKey | null, keyB?: JsonWebKey | null): Promise<string> {
  if (!isWebCryptoAvailable() || !keyA?.x || !keyB?.x) return 'Unavailable (awaiting both public keys)';
  const pair = [`${keyA.x}:${keyA.y}`, `${keyB.x}:${keyB.y}`].sort().join('|');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pair));
  const bytes = new Uint8Array(digest);
  const groups: string[] = [];
  for (let i = 0; i < 12; i += 2) {
    groups.push(String(((bytes[i] << 8) | bytes[i + 1]) % 10000).padStart(4, '0'));
  }
  return groups.join(' · ');
}
