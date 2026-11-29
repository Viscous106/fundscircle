import { describe, expect, it } from "vitest";
import { viewState } from "@/lib/view-state";

describe("viewState: a failed refresh must not throw away what is already on screen", () => {
  it("shows the data when a later refresh failed (rate-limited RPC)", () => {
    expect(viewState({ data: { id: 1 }, isPending: false, isError: true })).toBe("ready");
  });
  it("treats 'not found' (null) as an answer, not as loading", () => {
    expect(viewState({ data: null, isPending: false, isError: false })).toBe("ready");
  });
  it("is loading until the first answer arrives", () => {
    expect(viewState({ data: undefined, isPending: true, isError: false })).toBe("loading");
  });
  it("is an error only when there is nothing to show", () => {
    expect(viewState({ data: undefined, isPending: false, isError: true })).toBe("error");
  });
  it("shows data that is present while a refresh is running", () => {
    expect(viewState({ data: [], isPending: false, isError: false })).toBe("ready");
  });
});
