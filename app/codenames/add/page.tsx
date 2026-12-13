import { Suspense } from 'react';
import { ImageListContributor } from '@/components/codenames/ImageListContributor';

// Shareable page: /codenames/add?list=<folder> lets anyone add pictures to one list
export default function AddPicturesPage() {
  return (
    <Suspense fallback={<div className="h-dvh w-full bg-[#fafafa] dark:bg-gray-950" />}>
      <ImageListContributor />
    </Suspense>
  );
}
