import test from "node:test";
import assert from "node:assert/strict";
import { landlordPhone } from "../src/lib/provider/contact.ts";
test("landlord contacts normalize local Nigerian numbers and international prefixes",()=>{
  for (const value of ["0801 234 5678","2348012345678","+234 801 234 5678","00234 801 234 5678"])
    assert.equal(landlordPhone(value),"+2348012345678");
  assert.equal(landlordPhone("+44 20 7946 0958"),"+442079460958");
  assert.equal(landlordPhone("+1 (415) 555-0123"),"+14155550123");
});
test("reject missing contacts, malformed input, and impossible country codes",()=>{
  for (const value of [undefined,null,"",{},"Call 08012345678","00000000000","+9997771234567","1234567","08012345678 ext 1","++2348012345678"])
    assert.equal(landlordPhone(value),null);
});
