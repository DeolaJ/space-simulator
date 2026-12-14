'use client';

import dynamic from 'next/dynamic';
import { Suspense } from 'react';

const Hangar = dynamic(() => import('@/game/Hangar'), { ssr: false });

export default function HangarPage() {
  return (
    <Suspense>
      <Hangar />
    </Suspense>
  );
}
