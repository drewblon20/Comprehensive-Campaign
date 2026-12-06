/** Openly licensed photos an organization can use on its public page. Each needs its credit shown. */
export type Photo = { id: string; src: string; alt: string; credit: string; license: string; link: string; tags: string[] };

export const PHOTOS: Photo[] = [
  { id: "graduation", src: "/photos/graduation.jpg", alt: "Graduates in caps and gowns celebrating with family", credit: "EzekielFokam", license: "CC BY-SA 4.0", link: "https://commons.wikimedia.org/wiki/File:Presbyterian_University_graduation.jpg", tags: ["education", "scholarships"] },
  { id: "reading", src: "/photos/reading.jpg", alt: "Children reading books together at a table", credit: "Shixart1985", license: "CC BY 2.0", link: "https://commons.wikimedia.org/wiki/File:Children_read_books_together_in_a_bright_room.jpg", tags: ["education", "children", "k-12"] },
  { id: "food-bank", src: "/photos/food-bank.jpg", alt: "Volunteers sorting donations at a food bank warehouse", credit: "US Mission Canada", license: "CC BY 2.0", link: "https://commons.wikimedia.org/wiki/File:Toronto_Consulate_volunteers_at_food_bank.jpg", tags: ["human services", "volunteers", "hunger"] },
];

export const photoById = (id: string) => PHOTOS.find((p) => p.id === id);

/** A library photo, or an organization's own https image with the credit they typed. */
export function resolvePhoto(id: string, credit = ""): { src: string; alt: string; credit: string; license?: string; link?: string } | null {
  const lib = photoById(id);
  if (lib) return lib;
  if (/^https:\/\/\S+\.(jpe?g|png|webp)(\?\S*)?$/i.test(id)) return { src: id, alt: "", credit };
  return null;
}
