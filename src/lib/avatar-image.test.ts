import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { imageCandidates, imageIdentity, imageInitials, photoDimensions, validPhoto, videoThumbnail, resolvedImageCandidates } from "./avatar-image";

describe("shared photos", () => {
  test("an empty directory preserves a friend's already loaded avatar", () => {
    assert.deepEqual(resolvedImageCandidates("user", [], "https://example.org/friend.webp"), ["https://example.org/friend.webp"]);
  });
  test("a nonempty directory still supplies the current shared photo", () => {
    assert.deepEqual(resolvedImageCandidates("user", ["https://example.org/current.webp"], "https://example.org/old.webp"), ["https://example.org/current.webp"]);
  });
  test("users prefer their current avatar, then their latest published thumbnail", () => {
    assert.deepEqual(imageCandidates("user", "https://example.org/me.webp", "https://example.org/video.jpg", "https://example.org/owner.jpg"), ["https://example.org/me.webp", "https://example.org/video.jpg"]);
  });
  test("projects and personas preserve cover, video and owner fallback order", () => {
    for (const kind of ["project", "persona"] as const) assert.deepEqual(imageCandidates(kind, "https://example.org/cover.webp", "https://example.org/latest.jpg", "https://example.org/owner.webp"), ["https://example.org/cover.webp", "https://example.org/latest.jpg", "https://example.org/owner.webp"]);
  });
  test("invalid image schemes are excluded and duplicate fallback URLs collapse", () => {
    assert.deepEqual(imageCandidates("project", "javascript:alert(1)", "https://example.org/video.jpg", "https://example.org/video.jpg"), ["https://example.org/video.jpg"]);
  });
  test("linked YouTube thumbnails use hqdefault without accepting malformed IDs", () => {
    assert.equal(videoThumbnail("dQw4w9WgXcQ"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
    assert.equal(videoThumbnail("../bad"), null);
    assert.equal(videoThumbnail("dQw4w9WgXcQ", "https://example.org/native.webp"), "https://example.org/native.webp");
  });
  test("images fit within 512 by 512, preserving aspect ratio without upscaling", () => {
    assert.deepEqual(photoDimensions(2048, 1024), { width: 512, height: 256 });
    assert.deepEqual(photoDimensions(1024, 2048), { width: 256, height: 512 });
    assert.deepEqual(photoDimensions(64, 128), { width: 64, height: 128 });
  });
  test("photo validation admits supported raster formats and rejects SVG and non-images", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) assert.equal(validPhoto({ type, size: 100 }), true);
    for (const type of ["image/svg+xml", "text/html", "video/mp4"]) assert.equal(validPhoto({ type, size: 100 }), false);
  });
  test("photo size accepts exactly 5 MiB but rejects larger or empty files", () => {
    assert.equal(validPhoto({ type: "image/jpeg", size: 5 * 1024 * 1024 }), true);
    assert.equal(validPhoto({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 }), false);
    assert.equal(validPhoto({ type: "image/jpeg", size: 0 }), false);
  });
  test("initials remain clean for English, Mongolian and Korean names", () => {
    assert.equal(imageInitials("Ada Lovelace"), "AL");
    assert.equal(imageInitials("Бат Эрдэнэ"), "БЭ");
    assert.equal(imageInitials("김 민수"), "김민");
  });
  test("all Mind surfaces resolve the same typed identity", () => {
    assert.deepEqual(imageIdentity("persona:123"), { kind: "persona", entityId: "123" });
    assert.deepEqual(imageIdentity("project:456"), { kind: "project", entityId: "456" });
  });
  test("legacy max-resolution thumbnails fall back to hqdefault", () => {
    assert.deepEqual(imageCandidates("video", "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg"), ["https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg", "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"]);
  });
});