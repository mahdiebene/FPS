import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export class Level {
    constructor(game) {
        this.game = game;
        this.createLevel();
    }

    createLevel() {
        // Floor (Grass)
        const floorGeometry = new THREE.PlaneGeometry(200, 200);
        const floorMaterial = new THREE.MeshStandardMaterial({
            color: 0x4caf50, // Green Grass
            roughness: 1.0,
            metalness: 0.0
        });
        const floor = new THREE.Mesh(floorGeometry, floorMaterial);
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        this.game.scene.add(floor);

        const floorShape = new CANNON.Plane();
        const floorBody = new CANNON.Body({ mass: 0 });
        floorBody.addShape(floorShape);
        floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        this.game.world.addBody(floorBody);

        // Walls (Stone)
        const wallHeight = 8;
        this.createWall(0, wallHeight / 2, -100, 200, wallHeight, 2); // Back
        this.createWall(0, wallHeight / 2, 100, 200, wallHeight, 2); // Front
        this.createWall(-100, wallHeight / 2, 0, 2, wallHeight, 200); // Left
        this.createWall(100, wallHeight / 2, 0, 2, wallHeight, 200); // Right

        // Obstacles (Realistic Trees)
        for (let i = 0; i < 40; i++) {
            const x = (Math.random() - 0.5) * 180;
            const z = (Math.random() - 0.5) * 180;

            // Keep center clear
            if (Math.sqrt(x * x + z * z) < 25) continue;

            this.createTree(x, z);
        }
    }

    createWall(x, y, z, w, h, d) {
        // Three.js
        const geometry = new THREE.BoxGeometry(w, h, d);
        const material = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.9 }); // Grey Stone
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.game.scene.add(mesh);

        // Cannon.js
        const shape = new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2));
        const body = new CANNON.Body({ mass: 0 });
        body.addShape(shape);
        body.position.set(x, y, z);
        this.game.world.addBody(body);
    }

    createTree(x, z) {
        const group = new THREE.Group();

        // Trunk
        const trunkGeo = new THREE.CylinderGeometry(0.4, 0.6, 2.5, 8);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 1.0 }); // Brown
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.25;
        trunk.castShadow = true;
        trunk.receiveShadow = true;
        group.add(trunk);

        // Leaves (Low Poly Sphere/Dodecahedron)
        const leavesGeo = new THREE.DodecahedronGeometry(2.5);
        const leavesMat = new THREE.MeshStandardMaterial({
            color: 0x2e7d32, // Dark Green
            roughness: 0.8
        });
        const leaves = new THREE.Mesh(leavesGeo, leavesMat);
        leaves.position.y = 3.5;
        leaves.castShadow = true;
        leaves.receiveShadow = true;
        group.add(leaves);

        group.position.set(x, 0, z);

        // Random rotation for variety
        group.rotation.y = Math.random() * Math.PI * 2;
        const scale = 0.8 + Math.random() * 0.4;
        group.scale.set(scale, scale, scale);

        this.game.scene.add(group);

        // Physics for Tree (Cylinder)
        const shape = new CANNON.Cylinder(0.6 * scale, 0.6 * scale, 2.5 * scale, 8);
        const body = new CANNON.Body({ mass: 0 });
        body.addShape(shape);
        body.position.set(x, 1.25 * scale, z);
        this.game.world.addBody(body);
    }
}
