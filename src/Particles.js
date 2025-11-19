import * as THREE from 'three';

export class ParticleSystem {
    constructor(game) {
        this.game = game;
        this.particles = [];

        // Reusable geometries/materials
        this.boxGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        this.basicMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    }

    spawnExplosion(position, color, count = 10) {
        for (let i = 0; i < count; i++) {
            const mesh = new THREE.Mesh(this.boxGeo, this.basicMat.clone());
            mesh.material.color.setHex(color);
            mesh.position.copy(position);

            // Random velocity
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10 + 5, // Upward bias
                (Math.random() - 0.5) * 10
            );

            this.game.scene.add(mesh);
            this.particles.push({ mesh, velocity, life: 1.0 });
        }
    }

    spawnImpact(position, normal) {
        for (let i = 0; i < 5; i++) {
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), this.basicMat.clone());
            mesh.material.color.setHex(0xffff00); // Yellow sparks
            mesh.position.copy(position);

            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * 5
            );
            if (normal) velocity.add(normal.multiplyScalar(2));

            this.game.scene.add(mesh);
            this.particles.push({ mesh, velocity, life: 0.5 });
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;

            if (p.life <= 0) {
                this.game.scene.remove(p.mesh);
                p.mesh.geometry.dispose();
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
                continue;
            }

            // Physics
            p.velocity.y -= 20 * dt; // Gravity
            p.mesh.position.add(p.velocity.clone().multiplyScalar(dt));
            p.mesh.rotation.x += p.velocity.z * dt;
            p.mesh.rotation.y += p.velocity.x * dt;

            // Fade out
            p.mesh.scale.setScalar(p.life);
        }
    }
}
