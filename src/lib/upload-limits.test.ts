// Checks the upload size limits at their edges.

import { describe, expect, it } from "vitest";
import { MAX_SLIDES_MB, MAX_UPLOAD_MB, uploadTooBig } from "./upload-limits";

const MB = 1024 * 1024;

describe("uploadTooBig", () => {
  it("accepts uploads at the limits", () => {
    expect(uploadTooBig((MAX_UPLOAD_MB - MAX_SLIDES_MB) * MB, MAX_SLIDES_MB * MB)).toBeNull();
    expect(uploadTooBig(MAX_UPLOAD_MB * MB, 0)).toBeNull();
  });

  it("rejects a recording or a total over the limit", () => {
    expect(uploadTooBig(MAX_UPLOAD_MB * MB + 1, 0)).toMatch(/in total/);
    expect(uploadTooBig(40 * MB, 31 * MB)).toMatch(/in total/);
  });

  it("rejects slides over their own limit", () => {
    expect(uploadTooBig(0, MAX_SLIDES_MB * MB + 1)).toMatch(/Slides/);
  });
});
