// The bank catalogue and the card face: picking a bank from a typed name, and
// turning a saved card into the numbers/letters printed on the plastic.
const test = require("node:test");
const assert = require("node:assert");
const vm = require("vm");
const { readClientScript } = require("./client-loader.cjs");

const source = readClientScript("bank-cards");

function load() {
  const window = {};
  const module = { exports: {} };
  vm.runInNewContext(source, { window, module }, { filename: "bank-cards.js" });
  assert.equal(module.exports, window.AppBankCards, "classic browser and CommonJS consumers share the same API");
  return window.AppBankCards;
}

const cards = load();

test("the catalogue is data, so a new bank is one more entry", () => {
  assert.ok(Array.isArray(cards.BANKS));
  assert.ok(cards.BANKS.length >= 3);
  for (const bank of cards.BANKS) {
    assert.equal(typeof bank.id, "string");
    assert.ok(bank.name_fa && bank.name_en, `${bank.id} is named in both languages`);
    assert.ok(cards.STYLE_IDS.includes(bank.style), `${bank.id} has a card style`);
    assert.ok(bank.logo.startsWith("./assets/"), `${bank.id} has artwork`);
    assert.match(bank.logo_ratio, /^\d+ \/ \d+$/, `${bank.id} states its logo ratio for CSS`);
    assert.ok(bank.alias.length, `${bank.id} can be recognised by name`);
  }
});

test("a bank is recognised from the name the user types, in either language", () => {
  const fa = cards.findBank("بانک کارآفرین");
  assert.equal(fa.id, "karafarin");
  assert.equal(cards.findBank("کارافرین").id, "karafarin", "the un-styled spelling too");
  assert.equal(cards.findBank("KARAFARIN BANK").id, "karafarin", "and the Latin one");
  assert.equal(cards.findBank("بانک ملی ایران").id, "melli");
  assert.equal(cards.findBank("melli").id, "melli");
  assert.equal(cards.findBank("بلو").id, "blu");
  assert.equal(cards.findBank("Blu Bank").id, "blu");
});

test("the longest matching name wins, so a branch suffix does not confuse it", () => {
  assert.equal(cards.findBank("بانک ملی ایران شعبه ونک").id, "melli");
  assert.equal(cards.findBank("کارت حقوق بانک کارآفرین").id, "karafarin");
});

test("an unknown or empty name falls back to the generic card", () => {
  assert.equal(cards.findBank("بانک صادرات"), null);
  assert.equal(cards.findBank(""), null);
  assert.equal(cards.findBank(null), null);
});

test("a card number is printed in four groups of four", () => {
  assert.equal(cards.groupDigits("6037991461584087"), "6037 9914 6158 4087");
  assert.equal(cards.groupDigits("6037-9914-6158-4087"), "6037 9914 6158 4087");
  assert.equal(cards.groupDigits(""), "");
  // A partially typed number keeps the empty groups on the face.
  assert.equal(cards.padGroups("1234 5678"), "1234 5678 •••• ••••");
});

test("the face prefers the card number, then the IBAN, then the account", () => {
  const full = cards.resolveFace({ card_number: "6037991461584087", bank_name: "بانک ملی ایران", card_holder: "سعید", balance_rial: 526200000 });
  assert.equal(full.style, "melli");
  assert.equal(full.logo, "./assets/bank-melli.png");
  assert.equal(full.number, "6037 9914 6158 4087");
  assert.equal(full.numberKind, "card_number");
  assert.equal(full.holder, "سعید");
  assert.equal(full.balanceRial, 526200000);

  const ibanOnly = cards.resolveFace({ iban: "IR062960000000100324200001", bank_name: "کارآفرین" });
  assert.equal(ibanOnly.numberKind, "iban");
  assert.ok(ibanOnly.number.includes("IR"));
  assert.equal(ibanOnly.numberGroups, 1, "a Sheba is one long line, not four groups");

  const accountOnly = cards.resolveFace({ account_number: "1234567890", bank_name: "بلو" });
  assert.equal(accountOnly.numberKind, "account_number");

  const unknown = cards.resolveFace({ card_number: "6037991461584087", bank_name: "بانک صادرات" });
  assert.equal(unknown.style, "generic");
  assert.equal(unknown.logo, "", "no artwork for a bank we do not know");
  assert.equal(unknown.initial, "ص", "the initial stands in for the logo");
});

test("the masked expiry on the artwork is decoration, never the real one", () => {
  const face = cards.resolveFace({ card_number: "6037991461584087", bank_name: "melli", expiry: "12/27", cvv2: "579" });
  assert.ok(!JSON.stringify(face).includes("12/27"));
  assert.ok(!JSON.stringify(face).includes("579"));
  assert.equal(face.dateLabel, "**/۰۰", "the printed expiry is a fixed mask");
});

test("copied values are what a bank form expects: no spaces, upper-case IBAN", () => {
  const fields = cards.copyableFields({
    card_number: "6037 9914 6158 4087",
    iban: "ir062960000000100324200001",
    account_number: "123 456 7890",
    card_holder: "سعید ایمانی",
    bank_name: "بانک ملی ایران",
    balance_rial: 526200000
  });
  const byKey = Object.fromEntries(fields.map((field) => [field.key, field.value]));
  assert.equal(byKey.card_number, "6037991461584087");
  assert.equal(byKey.iban, "IR062960000000100324200001");
  assert.equal(byKey.account_number, "1234567890");
  assert.equal(byKey.balance_rial, "526200000");
  // Empty fields are left out instead of copied as blanks.
  const partial = cards.copyableFields({ card_number: "6037991461584087", iban: "", card_holder: "  " });
  assert.deepEqual(partial.map((field) => field.key), ["card_number"]);
});
