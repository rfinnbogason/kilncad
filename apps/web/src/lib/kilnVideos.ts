/**
 * Videos about Kiln. Plain links, no embeds: an embedded player would contact YouTube as soon
 * as the page opens, and Kiln keeps visitors' data to itself. `lang` is the spoken language.
 * The guide has a chapter with the same list in every language: 16-*.md in docs/guide/<language>.
 * Change both together: tests/unit/videoList.test.ts fails when a language lacks a video or lists
 * them in another order. Empty for now; the app hides the video lists while it is.
 */
export const KILN_VIDEOS: { title: string; channel: string; lang: string; url: string }[] = [];
