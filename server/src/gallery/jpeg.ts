// How large a page image is, so that the reader can leave room for it before it has come. The converter made it of a
// stranger's document, so nothing in it is believed: every step goes forward and none past the end.

/** Width and height out of the frame header near the start of a JPEG; null when `head` holds none that makes sense. */
export function jpegSize(head: Buffer): [width: number, height: number] | null {
  if (head[0] !== 0xff || head[1] !== 0xd8) return null;
  let at = 2;
  while (head[at] === 0xff) {
    while (head[at] === 0xff) at++; // a marker may have any number of fill bytes before it
    const marker = head[at++];
    // What has no length, or comes after the frame header: nothing to step over, so no size is found.
    if (marker === undefined || marker < 0xc0 || (marker >= 0xd0 && marker <= 0xda) || at + 2 > head.length) return null;
    const length = head.readUInt16BE(at);
    if (length < 2 || at + length > head.length) return null;
    // Every C0 to CF starts a frame, but for the tables and the extension between them.
    if (marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 8) return null;
      const height = head.readUInt16BE(at + 3);
      const width = head.readUInt16BE(at + 5);
      return width && height ? [width, height] : null;
    }
    at += length;
  }
  return null;
}
