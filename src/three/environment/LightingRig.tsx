import type { QualityPreset, TimeOfDay } from '@/stores/useOffice3DStore';

export function LightingRig({
  timeOfDay,
  quality,
}: {
  timeOfDay: TimeOfDay;
  quality: QualityPreset;
}) {
  const isNight =
    timeOfDay === 'EVENING' || timeOfDay === 'NIGHT' || timeOfDay === 'SUNSET';

  if (quality === 'Low') {
    return (
      <pointLight
        position={[0, 4.0, 1.5]}
        intensity={isNight ? 24 : 14}
        distance={26}
        decay={2}
        color="#FEF3C7"
      />
    );
  }

  return (
    <>
      {/* Warm Reception Pavilion & Lobby Gold Accent */}
      <pointLight
        position={[0, 3.5, 2.2]}
        intensity={isNight ? 28 : 16}
        distance={16}
        decay={2}
        color="#FDE08D"
      />

      {/* Executive & Meeting Warm Walnut Row */}
      <pointLight
        position={[-2.0, 3.2, -10.8]}
        intensity={isNight ? 24 : 14}
        distance={16}
        decay={2}
        color="#FDE68A"
      />

      {/* West Sales & CSKH Warm Ambient */}
      <pointLight
        position={[-12.5, 3.2, 5.5]}
        intensity={isNight ? 22 : 13}
        distance={16}
        decay={2}
        color="#FEF3C7"
      />

      {/* Showroom Cool Cyber-Blue Accent */}
      <pointLight
        position={[14.8, 3.3, 7.5]}
        intensity={isNight ? 36 : 22}
        distance={18}
        decay={2}
        color="#38BDF8"
      />

      {/* Tech, Warehouse & Assembly Crisp White Task Lighting */}
      <pointLight
        position={[15.5, 3.4, -6.5]}
        intensity={isNight ? 26 : 18}
        distance={18}
        decay={2}
        color="#F1F5F9"
      />
    </>
  );
}
