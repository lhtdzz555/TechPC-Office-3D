import { CitySky } from './CitySky';
import { CityRoads } from './CityRoads';
import { CitySidewalks } from './CitySidewalks';
import { CityVegetation } from './CityVegetation';
import { CityStreetLights } from './CityStreetLights';
import { CityBuildings } from './CityBuildings';
import { useOffice3DStore } from '@/stores/useOffice3DStore';

export function CityEnvironment() {
  const showCity = useOffice3DStore((s) => s.showCity);

  return (
    <group>
      <CitySky />
      {showCity ? (
        <>
          <CityRoads />
          <CitySidewalks />
          <CityVegetation />
          <CityStreetLights />
          <CityBuildings />
        </>
      ) : null}
    </group>
  );
}
