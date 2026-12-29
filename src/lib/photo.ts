/** Asks Cloudinary or Unsplash for a copy no wider than needed. Other addresses are left alone. */
export function photo(url: string, width: number): string {
  if (url.startsWith("https://res.cloudinary.com/")) return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`);
  if (url.startsWith("https://images.unsplash.com/")) {
    const u = new URL(url);
    u.searchParams.set("w", String(width));
    u.searchParams.set("q", "60");
    u.searchParams.set("auto", "format");
    return u.toString();
  }
  return url;
}
