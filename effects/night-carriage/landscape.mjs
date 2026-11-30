import * as THREE from 'three';

// Draw the continuous steel rails and their repeating supports in one batch per tile.
function instances(group, items) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), items.length);
  const transform = new THREE.Object3D();
  items.forEach(([x, y, z, w, h, d, color], index) => {
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    mesh.setColorAt(index, new THREE.Color(color));
  });
  group.add(mesh);
}

function railing() {
  const group = new THREE.Group();
  const pieces = [[12, -.53, -7, 24, .075, .08, '#514d52'],
    [12, -.58, -7, 24, .06, .07, '#29313a'], [12, -.76, -7, 24, .042, .08, '#343a42']];
  for (let i = 0; i < 8; i++) {
    pieces.push([i * 3, -.92, -7.06, .068, .82, .08, '#242e38']);
  }
  instances(group, pieces);
  return group;
}

function ribbon(scene, segment, length) {
  const group = new THREE.Group();
  for (let i = -1; i <= 1; i++) {
    const tile = segment.clone();
    tile.position.x = i * length;
    group.add(tile);
  }
  scene.add(group);
  return distance => { group.position.x = -(distance % length); };
}

export function landscape(scene, ridge, village) {
  ridge.wrapS = THREE.MirroredRepeatWrapping;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(240, 96),
    new THREE.MeshBasicMaterial({map: ridge, color: 0xe0e7ff}));
  sky.position.set(0, 25, -105);
  scene.add(sky);
  village.wrapS = THREE.MirroredRepeatWrapping;
  village.repeat.x = 3;
  const houses = new THREE.Mesh(new THREE.PlaneGeometry(126, 14),
    new THREE.MeshBasicMaterial({map: village, alphaTest: .5, color: 0xcdcee2}));
  houses.position.set(0, -1.7, -36);
  scene.add(houses);
  const rails = ribbon(scene, railing(), 24);
  return seconds => {
    ridge.offset.x = (seconds * .00045) % 2;
    village.offset.x = (seconds * .034) % 2;

    rails(seconds * 3.7);
  };
}
