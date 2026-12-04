// What a pasted link points to, read from the link alone: nothing is downloaded to find out.
// The page uses it for its words while it waits; the server uses it to choose the tool.

export type LinkKind = "video" | "website" | "pdf";

/** The sites the video tool (url-link-parser) reads. */
const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|instagram\.com|tiktok\.com)$/i;

/**
 * A video when the link is to YouTube, Instagram or TikTok; a PDF when its path ends in ".pdf";
 * a web page for everything else. A PDF behind a link with no ".pdf" in it is found later, when
 * the web page tool says that what it got is not a page.
 */
export function linkKind(link: string): LinkKind {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return "website";
  }
  if (VIDEO_HOSTS.test(url.hostname)) return "video";
  if (/\.pdf$/i.test(decodeURIComponent(url.pathname.replace(/%(?![0-9a-f]{2})/gi, "%25")))) return "pdf";
  return "website";
}

export const KIND_WORDS: Record<LinkKind, string> = { video: "the video", website: "the web page", pdf: "the PDF" };
