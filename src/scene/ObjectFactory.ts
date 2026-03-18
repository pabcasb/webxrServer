/**
 * ObjectFactory
 * Crea los objetos 3D básicos usados como content de AR y fallback viewer.
 * Fácilmente extensible con nuevos tipos de objetos.
 */

import * as THREE from 'three';

export type PlacedObjectKind = 'cube' | 'cylinder' | 'sphere';

export interface PlacedObject {
  mesh: THREE.Mesh;
  kind: PlacedObjectKind;
  anchorId?: string;
}

// Materiales reutilizables
const materials: Record<PlacedObjectKind, THREE.Material> = {
  cube: new THREE.MeshStandardMaterial({ color: 0x2f80ed, roughness: 0.6, metalness: 0.2 }),
  cylinder: new THREE.MeshStandardMaterial({ color: 0x59d185, roughness: 0.5, metalness: 0.1 }),
  sphere: new THREE.MeshStandardMaterial({ color: 0xf6c453, roughness: 0.7, metalness: 0.0 })
};

/** Crea un mesh de un objeto según su tipo */
export function createObject(kind: PlacedObjectKind, scale = 0.1): PlacedObject {
  let geometry: THREE.BufferGeometry;

  switch (kind) {
    case 'cube':
      geometry = new THREE.BoxGeometry(scale, scale, scale);
      break;
    case 'cylinder':
      geometry = new THREE.CylinderGeometry(scale * 0.5, scale * 0.5, scale, 16);
      break;
    case 'sphere':
    default:
      geometry = new THREE.SphereGeometry(scale * 0.5, 16, 12);
      break;
  }

  const mesh = new THREE.Mesh(geometry, materials[kind].clone());
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return { mesh, kind };
}

/** Crea el reticle (anillo plano que indica dónde se colocará un objeto) */
export function createReticle(): THREE.Mesh {
  const ring = new THREE.RingGeometry(0.05, 0.08, 32);
  // El ring por defecto está en el plano XY; necesitamos XZ para apoyarse en el suelo.
  ring.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(ring, mat);
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return mesh;
}

/** Crea un plano de suelo virtual para el modo no-XR */
export function createFloor(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(8, 8);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x1a2233,
    roughness: 0.9,
    metalness: 0,
    transparent: true,
    opacity: 0.55
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = true;
  return mesh;
}
