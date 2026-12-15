import assert from "node:assert/strict";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { userDataOverride } from "./test-profile";

const original = process.env.CYBERGO_USER_DATA_DIR;

afterEach(() => {
  if (original === undefined) delete process.env.CYBERGO_USER_DATA_DIR;
  else process.env.CYBERGO_USER_DATA_DIR = original;
});

describe("test profile override", () => {
  it("is inert when unset", () => {
    delete process.env.CYBERGO_USER_DATA_DIR;
    assert.equal(userDataOverride(), null);
  });

  it("ignores a blank value", () => {
    process.env.CYBERGO_USER_DATA_DIR = "   ";
    assert.equal(userDataOverride(), null);
  });

  it("rejects a relative path instead of resolving it", () => {
    process.env.CYBERGO_USER_DATA_DIR = "relative-profile";
    assert.equal(userDataOverride(), null);
  });

  it("returns an absolute path verbatim", () => {
    const profile = path.join(path.sep, "tmp", "cybergo-e2e");
    process.env.CYBERGO_USER_DATA_DIR = profile;
    assert.equal(userDataOverride(), profile);
  });
});
