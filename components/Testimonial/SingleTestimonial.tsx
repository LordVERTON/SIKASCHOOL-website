import { Testimonial } from '@/types/testimonial';
import Image from 'next/image';

const SingleTestimonial = ({ review }: { review: Testimonial }) => {
  const { name, designation, image, content } = review;
  return (
    <div className="shadow-solid-9 dark:border-strokedark dark:bg-blacksection rounded-lg bg-white p-9 pt-7.5 dark:border dark:shadow-none">
      <div className="border-stroke dark:border-strokedark mb-7.5 flex items-start justify-between gap-4 border-b pb-6">
        <div>
          <h3 className="text-metatitle3 mb-1.5 text-black dark:text-white">
            {name}
          </h3>
          <p>{designation}</p>
        </div>
        <Image
          width={56}
          height={56}
          className="h-14 w-14 shrink-0 rounded-full object-cover"
          src={image}
          alt={name}
        />
      </div>

      <p>{content}</p>
    </div>
  );
};

export default SingleTestimonial;
