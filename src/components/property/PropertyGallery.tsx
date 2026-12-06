import Image from "next/image";
import { useId } from "react";

import type { StudentPropertyImage } from "@/types/property";

const photoStyles = [
  { input: "peer/photo0", image: "peer-checked/photo0:block", label: "peer-checked/photo0:border-[#e8622c] peer-focus-visible/photo0:outline-2 peer-focus-visible/photo0:outline-[#102a56]" },
  { input: "peer/photo1", image: "peer-checked/photo1:block", label: "peer-checked/photo1:border-[#e8622c] peer-focus-visible/photo1:outline-2 peer-focus-visible/photo1:outline-[#102a56]" },
  { input: "peer/photo2", image: "peer-checked/photo2:block", label: "peer-checked/photo2:border-[#e8622c] peer-focus-visible/photo2:outline-2 peer-focus-visible/photo2:outline-[#102a56]" },
  { input: "peer/photo3", image: "peer-checked/photo3:block", label: "peer-checked/photo3:border-[#e8622c] peer-focus-visible/photo3:outline-2 peer-focus-visible/photo3:outline-[#102a56]" },
  { input: "peer/photo4", image: "peer-checked/photo4:block", label: "peer-checked/photo4:border-[#e8622c] peer-focus-visible/photo4:outline-2 peer-focus-visible/photo4:outline-[#102a56]" },
];

export default function PropertyGallery({
  images,
  propertyName,
}: {
  images: StudentPropertyImage[];
  propertyName: string;
}) {
  const groupId = useId();
  const visibleImages = images.slice(0, photoStyles.length);

  if (visibleImages.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
        <p className="text-sm font-semibold text-slate-500">Property photos have not been added yet.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-3" role="radiogroup" aria-label={`${propertyName} photos`}>
      {visibleImages.map((image, index) => (
        <input
          key={image.id}
          id={`${groupId}-${index}`}
          name={groupId}
          type="radio"
          defaultChecked={index === 0}
          aria-label={`View photo ${index + 1} of ${propertyName}`}
          className={`sr-only ${photoStyles[index].input}`}
        />
      ))}
      {visibleImages.map((image, index) => (
        <div key={image.id} className={`relative col-span-4 hidden aspect-[16/10] overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 ${photoStyles[index].image}`}>
          <Image src={image.url} alt={image.altText || `${propertyName} accommodation`} fill priority={index === 0} sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover" />
        </div>
      ))}
      {visibleImages.length > 1 ? visibleImages.map((image, index) => (
        <label key={image.id} htmlFor={`${groupId}-${index}`} className={`relative aspect-[4/3] cursor-pointer overflow-hidden rounded-xl border-2 border-transparent outline-offset-2 ${photoStyles[index].label}`}>
          <Image src={image.url} alt="" fill sizes="(min-width: 1024px) 14vw, 25vw" className="object-cover" />
        </label>
      )) : null}
    </div>
  );
}
