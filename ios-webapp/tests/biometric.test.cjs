const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const source = fs.readFileSync(path.join(__dirname, "..", "js", "biometric.js"), "utf8");
const rpId = "accounting.example";
const origin = `https://${rpId}`;

function makeContext(credentials = {}) {
  function PublicKeyCredential() {}
  PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
  const window = {
    crypto: webcrypto,
    PublicKeyCredential,
    isSecureContext: true,
    location: { hostname: rpId, origin },
    btoa: (value) => Buffer.from(value, "binary").toString("base64"),
    atob: (value) => Buffer.from(value, "base64").toString("binary")
  };
  const navigator = { credentials };
  const context = { window, navigator, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView };
  vm.runInNewContext(source, context, { filename: "biometric.js" });
  return { window, navigator, biometric: window.AppBiometric };
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  return new Uint8Array(Buffer.from(base64 + "=".repeat((4 - base64.length % 4) % 4), "base64"));
}

function toExactArrayBuffer(value) {
  const bytes = new Uint8Array(value);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

function rawSignatureToDer(value) {
  const raw = new Uint8Array(value);
  const toInteger = (input) => {
    let first = 0;
    while (first < input.length - 1 && input[first] === 0) first++;
    let integer = Array.from(input.subarray(first));
    if (integer[0] & 0x80) integer.unshift(0);
    return [0x02, integer.length, ...integer];
  };
  const r = toInteger(raw.subarray(0, 32));
  const s = toInteger(raw.subarray(32, 64));
  const body = [...r, ...s];
  return Uint8Array.from([0x30, body.length, ...body]);
}

async function createKeyPair() {
  return webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
}

async function makeAssertion(options, keyPair, credentialId, { flags = 0x05, challengeOverride = null } = {}) {
  const challenge = challengeOverride || Buffer.from(options.publicKey.challenge).toString("base64url");
  const clientDataJSON = new TextEncoder().encode(JSON.stringify({
    type: "webauthn.get",
    challenge,
    origin
  }));
  const rpIdHash = new Uint8Array(await webcrypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));
  const authenticatorData = new Uint8Array(37);
  authenticatorData.set(rpIdHash, 0);
  authenticatorData[32] = flags;
  const clientDataHash = new Uint8Array(await webcrypto.subtle.digest("SHA-256", clientDataJSON));
  const signedData = new Uint8Array(authenticatorData.length + clientDataHash.length);
  signedData.set(authenticatorData, 0);
  signedData.set(clientDataHash, authenticatorData.length);
  const signature = new Uint8Array(await webcrypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    keyPair.privateKey,
    signedData
  ));
  return {
    rawId: toExactArrayBuffer(credentialId),
    response: {
      clientDataJSON: toExactArrayBuffer(clientDataJSON),
      authenticatorData: toExactArrayBuffer(authenticatorData),
      signature: toExactArrayBuffer(signature)
    }
  };
}

test("platform biometric setup creates only a public-key record with required user verification", async () => {
  const pair = await createKeyPair();
  const publicKey = await webcrypto.subtle.exportKey("spki", pair.publicKey);
  const credentialId = new Uint8Array([4, 9, 2, 6, 1]);
  let createOptions;
  const { biometric } = makeContext({
    create: async (options) => {
      createOptions = options;
      return {
        rawId: toExactArrayBuffer(credentialId),
        response: {
          getPublicKey: () => publicKey,
          getPublicKeyAlgorithm: () => -7
        }
      };
    },
    get: async () => null
  });

  const record = await biometric.createCredential(rpId);
  assert.equal(createOptions.publicKey.authenticatorSelection.authenticatorAttachment, "platform");
  assert.equal(createOptions.publicKey.authenticatorSelection.userVerification, "required");
  assert.equal(createOptions.publicKey.pubKeyCredParams.length, 1);
  assert.equal(createOptions.publicKey.pubKeyCredParams[0].type, "public-key");
  assert.equal(createOptions.publicKey.pubKeyCredParams[0].alg, -7);
  assert.equal(record.version, 1);
  assert.equal(record.algorithm, -7);
  assert.equal(record.rpId, rpId);
  assert.equal(record.origin, origin);
  assert.deepEqual(decodeBase64Url(record.id), credentialId);
  assert.deepEqual(decodeBase64Url(record.publicKey), new Uint8Array(publicKey));
});

test("biometric unlock verifies the challenge, origin, RP ID, UV flag and ECDSA signature", async () => {
  const pair = await createKeyPair();
  const publicKey = await webcrypto.subtle.exportKey("spki", pair.publicKey);
  const credentialId = new Uint8Array([8, 6, 7, 5, 3, 0, 9]);
  let record;
  const credentials = {
    create: async () => ({
      rawId: toExactArrayBuffer(credentialId),
      response: { getPublicKey: () => publicKey, getPublicKeyAlgorithm: () => -7 }
    }),
    get: async (options) => makeAssertion(options, pair, credentialId)
  };
  const { biometric } = makeContext(credentials);
  record = await biometric.createCredential(rpId);
  credentials.get = async (options) => {
    const assertion = await makeAssertion(options, pair, credentialId);
    assertion.response.signature = toExactArrayBuffer(rawSignatureToDer(assertion.response.signature));
    return assertion;
  };
  assert.equal(await biometric.authenticate(record, rpId, origin), true);

  credentials.get = async (options) => makeAssertion(options, pair, credentialId, { challengeOverride: "wrong-challenge" });
  assert.equal(await biometric.authenticate(record, rpId, origin), false);

  credentials.get = async (options) => makeAssertion(options, pair, credentialId, { flags: 0x01 });
  assert.equal(await biometric.authenticate(record, rpId, origin), false);

  credentials.get = async (options) => makeAssertion(options, pair, credentialId);
  assert.equal(await biometric.authenticate(record, "another.example", origin), false);
});

test("biometric unlock fails closed when a platform authenticator is unavailable", async () => {
  const { window, biometric } = makeContext({ create: async () => null, get: async () => null });
  window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false;
  assert.equal(await biometric.isPlatformAuthenticatorAvailable(), false);
  await assert.rejects(biometric.createCredential(rpId), (error) => error.code === "unsupported");
});
