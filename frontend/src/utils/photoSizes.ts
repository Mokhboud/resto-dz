// Photos sent by owners and visitors are kept on Cloudinary at up to 1600 pixels.
// Cloudinary makes smaller copies on request, from a few words in the address:
// f_auto picks the lightest format the browser reads, q_auto a quality that looks the same.
const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;
const WIDTHS = [400, 800, 1200, 1600];

/** The photo at most `width` pixels wide. Other addresses are returned as they are. */
export function sizedPhoto(url: string, width: number): string {
  const match = url.match(CLOUDINARY);
  return match ? `${match[1]}f_auto,q_auto,c_limit,w_${width}/${match[2]}` : url;
}

/** For the srcset attribute, so the browser loads the size that fits. Undefined when there are no other sizes. */
export function photoSrcSet(url: string): string | undefined {
  if (!CLOUDINARY.test(url)) return undefined;
  return WIDTHS.map((width) => `${sizedPhoto(url, width)} ${width}w`).join(', ');
}
