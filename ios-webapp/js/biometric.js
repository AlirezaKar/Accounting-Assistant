/*
 * Local platform-biometric unlock for the optional app PIN lock.
 * The authenticator keeps its private key; only the credential ID and
 * public key are stored in the app's encrypted settings. This is an
 * interface lock, not a replacement for the encrypted data-store key.
 */
(() => {
  function codedError(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  function toBytes(value) {
    if (value instanceof Uint8Array) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    if (value instanceof ArrayBuffer) return new Uint8Array(value);
    if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    return new Uint8Array(value || 0);
  }

  function encodeBase64Url(value) {
    const bytes = toBytes(value);
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function decodeBase64Url(value) {
    const base64 = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
    const binary = window.atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function equalBytes(first, second) {
    const a = toBytes(first);
    const b = toBytes(second);
    if (a.length !== b.length) return false;
    let difference = 0;
    for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
    return difference === 0;
  }

  function randomBytes(length) {
    if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
      throw codedError("unsupported");
    }
    return window.crypto.getRandomValues(new Uint8Array(length));
  }

  function hasWebAuthnApi() {
    const credentials = typeof navigator !== "undefined" && navigator.credentials;
    return window.isSecureContext !== false && Boolean(window.PublicKeyCredential) && Boolean(credentials) &&
      typeof credentials.create === "function" && typeof credentials.get === "function";
  }

  async function isPlatformAuthenticatorAvailable() {
    if (!hasWebAuthnApi()) return false;
    const check = window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable;
    if (typeof check !== "function") return true;
    try {
      return Boolean(await check.call(window.PublicKeyCredential));
    } catch (_) {
      return false;
    }
  }

  async function createCredential(rpId) {
    // Start create() before the first await so mobile browsers keep the
    // Settings button's user-activation when they show Face ID/fingerprint UI.
    if (!hasWebAuthnApi()) throw codedError("unsupported");
    const relyingPartyId = String(rpId || window.location.hostname).toLowerCase();
    if (!relyingPartyId || relyingPartyId !== String(window.location.hostname).toLowerCase()) {
      throw codedError("invalid-rp");
    }

    const creation = navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { id: relyingPartyId, name: "Accounting Assistant" },
        user: {
          id: randomBytes(16),
          name: "accounting-assistant-local-user",
          displayName: "Accounting Assistant user"
        },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }], // ES256 / P-256
        timeout: 60000,
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          residentKey: "discouraged",
          userVerification: "required"
        },
        attestation: "none"
      }
    });
    const credential = await creation;

    const publicKey = credential && credential.response && typeof credential.response.getPublicKey === "function"
      ? credential.response.getPublicKey()
      : null;
    const algorithm = credential && credential.response && typeof credential.response.getPublicKeyAlgorithm === "function"
      ? credential.response.getPublicKeyAlgorithm()
      : -7;
    if (!credential || !credential.rawId || !publicKey || algorithm !== -7) throw codedError("unsupported");

    const publicKeyBytes = toBytes(publicKey);
    // Fail during setup rather than leaving a credential that this browser cannot verify.
    await window.crypto.subtle.importKey(
      "spki",
      publicKeyBytes,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );

    return {
      version: 1,
      id: encodeBase64Url(credential.rawId),
      publicKey: encodeBase64Url(publicKeyBytes),
      algorithm: -7,
      rpId: relyingPartyId,
      origin: window.location.origin
    };
  }

  function readDerLength(bytes, offsetRef) {
    const first = bytes[offsetRef.index++];
    if (first === undefined) throw codedError("invalid-assertion");
    if ((first & 0x80) === 0) return first;
    const count = first & 0x7f;
    if (!count || count > 2 || offsetRef.index + count > bytes.length) throw codedError("invalid-assertion");
    let length = 0;
    for (let i = 0; i < count; i++) length = (length << 8) | bytes[offsetRef.index++];
    return length;
  }

  function derEcdsaToRaw(signature) {
    const bytes = toBytes(signature);
    if (bytes.length === 64) return bytes; // Some WebCrypto implementations already use IEEE-P1363.
    const offset = { index: 0 };
    if (bytes[offset.index++] !== 0x30) throw codedError("invalid-assertion");
    const sequenceLength = readDerLength(bytes, offset);
    if (sequenceLength !== bytes.length - offset.index) throw codedError("invalid-assertion");

    function readInteger() {
      if (bytes[offset.index++] !== 0x02) throw codedError("invalid-assertion");
      const length = readDerLength(bytes, offset);
      const end = offset.index + length;
      if (!length || end > bytes.length) throw codedError("invalid-assertion");
      let value = bytes.subarray(offset.index, end);
      offset.index = end;
      while (value.length > 32 && value[0] === 0) value = value.subarray(1);
      if (value.length > 32) throw codedError("invalid-assertion");
      const padded = new Uint8Array(32);
      padded.set(value, 32 - value.length);
      return padded;
    }

    const r = readInteger();
    const s = readInteger();
    if (offset.index !== bytes.length) throw codedError("invalid-assertion");
    const raw = new Uint8Array(64);
    raw.set(r, 0);
    raw.set(s, 32);
    return raw;
  }

  async function authenticate(record, rpId, origin) {
    if (!record || record.version !== 1 || record.algorithm !== -7 || !record.id || !record.publicKey) return false;
    const relyingPartyId = String(rpId || window.location.hostname).toLowerCase();
    const expectedOrigin = String(origin || window.location.origin);
    if (
      relyingPartyId !== String(window.location.hostname).toLowerCase() ||
      record.rpId !== relyingPartyId ||
      record.origin !== expectedOrigin ||
      expectedOrigin !== window.location.origin
    ) return false;
    // Invoke get() synchronously from the click handler (before any awaits),
    // preserving transient user activation for the platform biometric prompt.
    if (!hasWebAuthnApi()) throw codedError("unsupported");

    const challenge = randomBytes(32);
    const authentication = navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: relyingPartyId,
        allowCredentials: [{ type: "public-key", id: decodeBase64Url(record.id) }],
        userVerification: "required",
        timeout: 60000
      }
    });
    const assertion = await authentication;
    if (!assertion || !assertion.response || !assertion.rawId || encodeBase64Url(assertion.rawId) !== record.id) return false;

    let clientData;
    try {
      clientData = JSON.parse(new TextDecoder().decode(assertion.response.clientDataJSON));
    } catch (_) {
      return false;
    }
    if (
      clientData.type !== "webauthn.get" ||
      clientData.challenge !== encodeBase64Url(challenge) ||
      clientData.origin !== expectedOrigin ||
      clientData.crossOrigin === true
    ) return false;

    const authenticatorData = toBytes(assertion.response.authenticatorData);
    if (authenticatorData.length < 37) return false;
    const flags = authenticatorData[32];
    // Require both user presence and verified user (biometric or device credential).
    if ((flags & 0x01) === 0 || (flags & 0x04) === 0) return false;

    const expectedRpIdHash = new Uint8Array(await window.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(relyingPartyId)
    ));
    if (!equalBytes(authenticatorData.subarray(0, 32), expectedRpIdHash)) return false;

    try {
      const publicKey = await window.crypto.subtle.importKey(
        "spki",
        decodeBase64Url(record.publicKey),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const clientDataHash = new Uint8Array(await window.crypto.subtle.digest("SHA-256", assertion.response.clientDataJSON));
      const signedData = new Uint8Array(authenticatorData.length + clientDataHash.length);
      signedData.set(authenticatorData, 0);
      signedData.set(clientDataHash, authenticatorData.length);
      return await window.crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        derEcdsaToRaw(assertion.response.signature),
        signedData
      );
    } catch (_) {
      return false;
    }
  }

  window.AppBiometric = { isPlatformAuthenticatorAvailable, createCredential, authenticate };
})();
