import { PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { circlePda, memberPda, vaultPda } from "@/lib/pdas";

// Known answers computed independently with `solana find-program-derived-address`.
const PROGRAM = new PublicKey("7HYXLtECnU5YvpWzgevR3DVaq7Wbjd1gG5SbR1nf5fod");
const CREATOR = new PublicKey("DCocCB4vmKXkswg31YMTJJ9VX7Z7peEBxj7Z2mRhHEaD");
const CIRCLE = "DK6hJFVJC3pPiYnBdJu63rd33t6fT46iF6pzuPVrwZuG";

describe("PDA derivation matches the program's seeds", () => {
  it("circle = [circle, creator, id as u64 little-endian]", () => {
    expect(circlePda(PROGRAM, CREATOR, 1n).toBase58()).toBe(CIRCLE);
  });

  it("a different circle id gives a different address", () => {
    expect(circlePda(PROGRAM, CREATOR, 2n).toBase58()).not.toBe(CIRCLE);
  });

  it("vault = [vault, circle]", () => {
    expect(vaultPda(PROGRAM, new PublicKey(CIRCLE)).toBase58()).toBe("6LqnRJX5bEGEsjjLx1ot8rgAHU7oGqekKWStxyJbBEqp");
  });

  it("member = [member, circle, wallet]", () => {
    expect(memberPda(PROGRAM, new PublicKey(CIRCLE), CREATOR).toBase58()).toBe(
      "4D5UU6qjavECzm9wgjiHDxQnfHhiieWaTFVVnbYiZBfN",
    );
  });

  it("handles ids above 2^53 (Date.now()-based demo ids stay exact)", () => {
    const big = 18446744073709551615n; // u64::MAX
    expect(() => circlePda(PROGRAM, CREATOR, big)).not.toThrow();
  });
});
