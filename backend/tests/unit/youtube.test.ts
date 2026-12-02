import { describe, expect, it } from "vitest";
import { extractYoutubeId, toEmbedUrl } from "../../src/modules/exercises/youtube.js";

const ID = "dQw4w9WgXcQ";

describe("extractYoutubeId (RN-12)", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?v=${ID}&t=10s`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://youtu.be/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`  https://youtu.be/${ID}  `],
  ])("aceita %s", (link) => {
    expect(extractYoutubeId(link)).toBe(ID);
  });

  it.each([
    ["texto qualquer"],
    ["https://vimeo.com/123456789"],
    ["https://youtube.com.malicioso.com/watch?v=dQw4w9WgXcQ"],
    ["https://www.youtube.com/watch?v=curto"],
    ["https://www.youtube.com/watch"],
    ["ftp://youtube.com/watch?v=dQw4w9WgXcQ"],
    ["javascript:alert(1)"],
  ])("rejeita %s", (link) => {
    expect(extractYoutubeId(link)).toBeNull();
  });
});

describe("toEmbedUrl", () => {
  it("monta a URL de embed", () => {
    expect(toEmbedUrl(`https://youtu.be/${ID}`)).toBe(`https://www.youtube.com/embed/${ID}`);
  });

  it("devolve nulo para vazio ou inválido", () => {
    expect(toEmbedUrl(null)).toBeNull();
    expect(toEmbedUrl(undefined)).toBeNull();
    expect(toEmbedUrl("")).toBeNull();
    expect(toEmbedUrl("https://exemplo.com")).toBeNull();
  });
});
