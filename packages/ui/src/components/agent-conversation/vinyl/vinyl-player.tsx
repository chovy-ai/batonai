// SPDX-License-Identifier: Apache-2.0
// Adapted from Tutti's AgentGUIVinylPlayer. See LICENSE and NOTICE.
import { memo } from 'react';
import { Image } from '../../image/image';
import chassis from './assets/agent-vinyl-player-chassis.png';
import tonearm from './assets/agent-vinyl-tonearm.png';
import vinylMaterial from './assets/vinyl-material.png';

export const VinylPlayer = memo(function VinylPlayer({ label }: { label: string }) {
  return (
    <div
      data-slot="welcome-record-player"
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 z-10 size-[440px] -translate-x-1/2 -translate-y-1/2 scale-25"
    >
      <Image
        src={chassis}
        alt=""
        draggable={false}
        className="absolute top-3 left-0 h-[416px] w-full"
      />
      <div className="absolute top-[29px] left-6 grid size-[370px] place-items-center motion-safe:animate-[spin_4s_linear_infinite]">
        <Image
          src={vinylMaterial}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full"
        />
        <Image
          src={label}
          alt=""
          draggable={false}
          className="relative size-36 rounded-full object-cover"
        />
      </div>
      <Image
        src={tonearm}
        alt=""
        draggable={false}
        className="absolute -top-5 right-3.5 h-[400px] w-[140px] origin-[50%_8%] rotate-15 object-contain"
      />
    </div>
  );
});
