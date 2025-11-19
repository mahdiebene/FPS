import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { POWERUP_TYPES, Powerup } from './Powerup.js';

export const ENEMY_TYPES = {
    CONSTRUCT: { hp: 4, speed: 6, score: 100, color: 0xff00ff, scale: 1, isMelee: false },
    SLASHER: { hp: 5, speed: 12, score: 150, color: 0xff3333, scale: 1, isMelee: true }, // Faster, Melee
    HOUND: { hp: 2, speed: 14, score: 50, color: 0xffff00, scale: 1, isMelee: false },
    TITAN: { hp: 100, speed: 4, score: 1000, color: 0xffa500, scale: 2.5, isMelee: false } // Boss
};

export class Enemy {
    constructor(game, x, z, typeKey = 'CONSTRUCT') {
        this.game = game;
        this.type = ENEMY_TYPES[typeKey];
        this.typeKey = typeKey;
        this.health = this.type.hp;
        this.speed = this.type.speed;
        this.scoreValue = this.type.score;

        // Visuals
        this.mesh = this.createMesh(this.type.color);
        this.mesh.position.set(x, 1, z); // Fixed: Lowered from 2 to 1 to touch ground
        this.game.scene.add(this.mesh);

        // Physics
        const shape = new CANNON.Cylinder(0.5 * this.type.scale, 0.5 * this.type.scale, 2 * this.type.scale, 8);
        this.body = new CANNON.Body({ mass: 1 * this.type.scale });
        this.body.addShape(shape);
        this.body.position.set(x, 1, z); // Fixed: Lowered from 2 to 1
        this.body.fixedRotation = true;
        this.body.updateMassProperties();
        this.game.world.addBody(this.body);

        this.game.enemies.push(this);

        this.lastAttackTime = 0;
    }

    createMesh(color) {
        const group = new THREE.Group();

        // Material (Realistic Metal/Paint)
        const mat = new THREE.MeshStandardMaterial({
            color: color,
            roughness: 0.3,
            metalness: 0.7
        });
        const jointMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 });

        if (this.typeKey === 'TITAN') {
            // Boss: Large Mech
            const torso = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 1.0), mat);
            torso.position.y = 1.0;
            group.add(torso);

            const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mat);
            head.position.y = 2.5;
            group.add(head);

            // Shoulders
            const shoulderGeo = new THREE.SphereGeometry(0.6);
            const leftShoulder = new THREE.Mesh(shoulderGeo, jointMat); leftShoulder.position.set(-1.2, 1.8, 0); group.add(leftShoulder);
            const rightShoulder = new THREE.Mesh(shoulderGeo, jointMat); rightShoulder.position.set(1.2, 1.8, 0); group.add(rightShoulder);

            // Arms
            const armGeo = new THREE.BoxGeometry(0.5, 1.8, 0.5);
            const leftArm = new THREE.Mesh(armGeo, mat); leftArm.position.set(-1.2, 0.5, 0); leftShoulder.add(leftArm);
            const rightArm = new THREE.Mesh(armGeo, mat); rightArm.position.set(1.2, 0.5, 0); rightShoulder.add(rightArm);
        } else if (this.typeKey === 'HOUND') {
            // Hound: Quadruped Robot
            const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 1.0), mat);
            group.add(body);

            const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.5), mat);
            head.position.set(0, 0.3, 0.6);
            group.add(head);

            // Legs
            const legGeo = new THREE.BoxGeometry(0.1, 0.6, 0.1);
            const positions = [[-0.3, -0.3, 0.4], [0.3, -0.3, 0.4], [-0.3, -0.3, -0.4], [0.3, -0.3, -0.4]];
            positions.forEach(pos => {
                const leg = new THREE.Mesh(legGeo, jointMat);
                leg.position.set(...pos);
                group.add(leg);
            });
        } else {
            // Construct/Slasher: Humanoid Robot
            // Torso
            const torso = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.8, 0.4), mat);
            torso.position.y = 0.4;
            group.add(torso);

            // Head
            const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), jointMat);
            head.position.y = 1.0;
            group.add(head);

            // Limbs
            const limbGeo = new THREE.BoxGeometry(0.15, 0.6, 0.15);
            const leftArm = new THREE.Mesh(limbGeo, mat); leftArm.position.set(-0.45, 0.4, 0); group.add(leftArm);
            const rightArm = new THREE.Mesh(limbGeo, mat); rightArm.position.set(0.45, 0.4, 0); group.add(rightArm);
            const leftLeg = new THREE.Mesh(limbGeo, mat); leftLeg.position.set(-0.2, -0.4, 0); group.add(leftLeg);
            const rightLeg = new THREE.Mesh(limbGeo, mat); rightLeg.position.set(0.2, -0.4, 0); group.add(rightLeg);

            // Sword for Slasher
            if (this.type.isMelee) {
                const swordGeo = new THREE.BoxGeometry(0.1, 1.2, 0.1);
                const swordMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.5 });
                const sword = new THREE.Mesh(swordGeo, swordMat);
                sword.position.set(0, -0.4, 0.4);
                sword.rotation.x = Math.PI / 4;
                rightArm.add(sword);
            }
        }

        group.userData.isEnemy = true;
        group.userData.enemyInstance = this;
        return group;
    }

    takeDamage(amount) {
        this.health -= amount;

        // Flash Effect
        this.mesh.traverse((child) => {
            if (child.isMesh) {
                const oldColor = child.material.color.getHex();
                child.material.color.setHex(0xffffff);
                setTimeout(() => {
                    if (this.health > 0) child.material.color.setHex(oldColor);
                }, 50);
            }
        });

        if (this.health <= 0) {
            this.destroy();
        }
    }

    update(dt) {
        // Sync Visuals
        this.mesh.position.copy(this.body.position);
        this.mesh.quaternion.copy(this.body.quaternion);

        // AI (Chase Player)
        const playerPos = this.game.player.body.position;
        const direction = new THREE.Vector3(
            playerPos.x - this.body.position.x,
            0,
            playerPos.z - this.body.position.z
        ).normalize();

        // Look at player
        this.mesh.lookAt(playerPos.x, this.mesh.position.y, playerPos.z);

        // Move
        this.body.velocity.x = direction.x * this.speed;
        this.body.velocity.z = direction.z * this.speed;

        // Attack Check
        const dist = this.body.position.distanceTo(playerPos);
        const now = this.game.clock.getElapsedTime();

        // Attack range depends on type
        const attackRange = this.type.isMelee ? 3.0 : (this.typeKey === 'TITAN' ? 20 : 15);
        const attackCooldown = this.type.isMelee ? 1.0 : (this.typeKey === 'TITAN' ? 2.0 : 1.5);

        if (dist < attackRange && now - this.lastAttackTime > attackCooldown) {
            this.lastAttackTime = now;
            this.attack(playerPos);
        }
    }

    attack(targetPos) {
        if (this.type.isMelee) {
            // Melee Attack (Dash + Damage)
            const dist = this.body.position.distanceTo(this.game.player.body.position);
            if (dist < 4.0) {
                this.game.player.takeDamage(10);
                this.game.audio.playSound('hit'); // Melee hit sound

                // Visual Swing
                this.mesh.rotation.y += 1.0;
                setTimeout(() => this.mesh.rotation.y -= 1.0, 200);
            }
        } else {
            // Ranged Attack
            // Visual Projectile
            const startPos = this.mesh.position.clone();
            startPos.y += 1; // Shoot from "chest"

            const direction = new THREE.Vector3().subVectors(targetPos, startPos).normalize();

            // Create projectile mesh
            const geometry = new THREE.SphereGeometry(0.2, 8, 8);
            const material = new THREE.MeshBasicMaterial({ color: this.type.color });
            const projectile = new THREE.Mesh(geometry, material);
            projectile.position.copy(startPos);
            this.game.scene.add(projectile);

            // Animate projectile
            const speed = 20;
            const startTime = Date.now();

            const animateProjectile = () => {
                const dt = 0.016;
                projectile.position.add(direction.clone().multiplyScalar(speed * dt));

                // Check collision with player
                if (projectile.position.distanceTo(this.game.player.body.position) < 1.5) {
                    this.game.player.takeDamage(5);
                    this.game.scene.remove(projectile);
                    return; // Hit
                }

                // Remove after 2 seconds
                if (Date.now() - startTime > 2000) {
                    this.game.scene.remove(projectile);
                    return; // Miss
                }

                requestAnimationFrame(animateProjectile);
            };
            animateProjectile();
        }
    }

    destroy() {
        this.game.scene.remove(this.mesh);
        this.game.world.removeBody(this.body);
        this.game.audio.playSound('hit'); // Explosion sound
        this.game.particles.spawnExplosion(this.mesh.position, this.type.color);

        if (this.typeKey === 'TITAN') {
            this.game.bossActive = false;
            this.game.addScreenShake(2.0); // Big shake for boss death
        }

        // Drop Powerup Chance
        if (Math.random() < 0.3) {
            let type = null;
            if (this.typeKey === 'CONSTRUCT') type = POWERUP_TYPES.HEAL;
            else if (this.typeKey === 'SLASHER') type = POWERUP_TYPES.FIRE;
            else if (this.typeKey === 'HOUND') type = POWERUP_TYPES.SPEED;
            else if (this.typeKey === 'TITAN') type = POWERUP_TYPES.THUNDER;

            if (type) {
                new Powerup(this.game, this.mesh.position.clone(), type);
            }
        }
    }
}
