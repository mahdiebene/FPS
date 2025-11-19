import * as THREE from 'three';

export class Projectile {
    constructor(game, position, direction, stats) {
        this.game = game;
        this.stats = stats;
        this.active = true;

        // Physics
        this.velocity = direction.clone().multiplyScalar(stats.projectileSpeed);
        this.useGravity = stats.gravity || false;
        this.radius = 0.3;

        // Visuals
        const geometry = new THREE.SphereGeometry(this.radius, 8, 8);
        const material = new THREE.MeshBasicMaterial({ color: stats.color });
        this.mesh = new THREE.Mesh(geometry, material);
        this.mesh.position.copy(position);
        this.game.scene.add(this.mesh);

        // Trail
        this.trailPoints = [];

        this.birthTime = Date.now();
        this.game.projectiles.push(this);
    }

    update(dt) {
        if (!this.active) return;

        // Gravity
        if (this.useGravity) {
            this.velocity.y -= 20 * dt;
        }

        // Move
        const moveStep = this.velocity.clone().multiplyScalar(dt);
        const nextPos = this.mesh.position.clone().add(moveStep);

        // Collision Detection (Raycast for high speed)
        const raycaster = new THREE.Raycaster(this.mesh.position, this.velocity.clone().normalize(), 0, moveStep.length());

        // Check Enemies
        const enemyMeshes = this.game.enemies.map(e => e.mesh);
        const intersects = raycaster.intersectObjects(enemyMeshes, true);

        if (intersects.length > 0) {
            this.explode(intersects[0].point);
            return;
        }

        // Check Ground/World (Simple floor check for now)
        if (nextPos.y < 0) {
            this.explode(new THREE.Vector3(nextPos.x, 0, nextPos.z));
            return;
        }

        // Update Position
        this.mesh.position.copy(nextPos);

        // Lifetime check (for Flamethrower etc)
        if (this.stats.lifetime) {
            if (Date.now() - this.birthTime > this.stats.lifetime * 1000) {
                this.active = false;
                this.game.scene.remove(this.mesh);
            }
        } else if (Date.now() - this.birthTime > 5000) { // Max lifetime 5s
            this.active = false;
            this.game.scene.remove(this.mesh);
        }
    }

    explode(point) {
        this.active = false;
        this.game.scene.remove(this.mesh);

        // Visuals
        this.game.particles.spawnExplosion(point, this.stats.color);
        this.game.audio.playSound('hit'); // Boom sound needed?

        // Area Damage or Direct Damage
        if (this.stats.explosionRadius) {
            this.game.enemies.forEach(enemy => {
                const dist = enemy.mesh.position.distanceTo(point);
                if (dist < this.stats.explosionRadius) {
                    // Falloff damage
                    const damage = this.stats.damage * (1 - dist / this.stats.explosionRadius);
                    enemy.takeDamage(damage);
                }
            });
            // Player self-damage check? Maybe later.
        } else {
            // Direct hit logic if we hit an enemy directly (already handled by raycast check mostly, but need to apply damage to specific target if not AOE)
            // For now, let's assume all projectiles do small AOE or we find the closest enemy
            this.game.enemies.forEach(enemy => {
                const dist = enemy.mesh.position.distanceTo(point);
                if (dist < 1.5) {
                    enemy.takeDamage(this.stats.damage);
                }
            });
        }
    }
}
