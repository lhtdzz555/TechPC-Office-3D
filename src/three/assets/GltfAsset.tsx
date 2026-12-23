import React from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';

export function GltfAsset({
  url,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  targetHeight,
  scale = 1,
  castShadow = true,
  receiveShadow = true,
}: {
  url: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  targetHeight?: number;
  scale?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const gltf = useGLTF(url);

  const cloned = React.useMemo(() => {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let factor = scale;
    if (targetHeight && size.y > 0.001) {
      factor = (targetHeight / size.y) * scale;
    }

    // Center X/Z and place bottom flush on Y = 0
    root.position.set(-center.x * factor, -box.min.y * factor, -center.z * factor);
    root.scale.setScalar(factor);

    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = receiveShadow;
      }
    });

    const wrapper = new THREE.Group();
    wrapper.add(root);
    return wrapper;
  }, [gltf.scene, targetHeight, scale, castShadow, receiveShadow]);

  return (
    <group position={position} rotation={rotation}>
      <primitive object={cloned} />
    </group>
  );
}
