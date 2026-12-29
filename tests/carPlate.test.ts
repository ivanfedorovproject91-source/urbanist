import * as THREE from 'three';
import { expect, it } from 'vitest';
import { turnWheels } from '../src/engine/voxel/carFx';

it('вождение не портит таблички госномера', () => {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), new THREE.MeshLambertMaterial());
  const geometry = new THREE.PlaneGeometry(0.52, 0.112);
  const plate = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial());
  plate.userData.plate = true;
  group.add(body, plate);
  turnWheels(group, 0, 0, 0, 0, 0);
  expect(plate.geometry).toBe(geometry);
  expect(plate.geometry.index?.count).toBe(6);
});
