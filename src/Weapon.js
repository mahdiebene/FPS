import * as THREE from 'three';
import { Projectile } from './Projectile.js';

export class Weapon {
    constructor(game, player, loadout) {
        this.game = game;
        this.player = player;
        this.camera = player.camera;

        this.loadout = loadout; // Array of 2 weapon config objects
        this.currentIndex = 0;
        this.activeWeapon = this.loadout[0];

        this.lastShootTime = 0;
        this.isFiring = false;

        // Recoil & Sway State
        this.currentRecoil = { pitch: 0, yaw: 0, z: 0 };
        this.targetRecoil = { pitch: 0, yaw: 0, z: 0 };

        // Visuals
        this.mesh = new THREE.Group();
        this.mesh.position.set(0.4, -0.25, -0.5);
        this.camera.add(this.mesh);

        // Muzzle Flash (Mesh instead of just light)
        this.muzzleFlash = new THREE.Mesh(
            new THREE.PlaneGeometry(0.3, 0.3),
            new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthTest: false
            })
        );
        this.muzzleFlash.position.z = -1.0;
        this.muzzleFlash.visible = false;
        this.mesh.add(this.muzzleFlash);

        this.muzzleLight = new THREE.PointLight(0x00ffff, 0, 10);
        this.muzzleLight.position.z = -0.8;
        this.mesh.add(this.muzzleLight);

        this.createModel();

        // Input
        document.addEventListener('mousedown', (e) => {
            if (this.player.controls.isLocked && this.game.isPlaying && e.button === 0) {
                this.isFiring = true;
            }
        });
        document.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.isFiring = false;
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === '1') this.switchWeapon(0);
            if (e.key === '2') this.switchWeapon(1);
        });
    }

    switchWeapon(index) {
        if (this.currentIndex === index) return;
        this.currentIndex = index;
        this.activeWeapon = this.loadout[index];
        this.createModel();
        this.updateHUD();
        // Reset recoil on switch
        this.targetRecoil = { pitch: 0, yaw: 0, z: 0 };
    }

    createModel() {
        // Clear previous model (keep muzzle light/flash)
        // Children: 0=Flash, 1=Light, 2...=Model parts
        while (this.mesh.children.length > 2) {
            this.mesh.remove(this.mesh.children[2]);
        }

        const color = this.activeWeapon.color;
        const type = this.activeWeapon.modelType;
        const group = new THREE.Group();

        const mat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.2, metalness: 0.8 });
        const accentMat = new THREE.MeshBasicMaterial({ color: color });

        // Base Body
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.4), mat);
        group.add(body);

        // Barrel Construction based on Type
        if (type === 'SNIPER' || type === 'RAILGUN') {
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 8), mat);
            barrel.rotation.x = -Math.PI / 2;
            barrel.position.z = -0.6;
            group.add(barrel);
            // Scope visual
            const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.3, 8), mat);
            scope.rotation.x = -Math.PI / 2;
            scope.position.set(0, 0.12, -0.1);
            group.add(scope);
        } else if (type === 'SHOTGUN') {
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), mat);
            barrel.rotation.x = -Math.PI / 2;
            barrel.position.z = -0.4;
            group.add(barrel);
            const pump = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.3), accentMat);
            pump.position.set(0, -0.08, -0.4);
            group.add(pump);
        } else if (type === 'LAUNCHER') {
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 16), mat);
            barrel.rotation.x = -Math.PI / 2;
            barrel.position.z = -0.4;
            group.add(barrel);
        } else if (type === 'HEAVY') {
            // Minigun style
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 6), mat);
            barrel.rotation.x = -Math.PI / 2;
            barrel.position.z = -0.4;
            group.add(barrel);
        } else {
            // Standard (Rifle/SMG/Pistol)
            const len = type === 'PISTOL' ? 0.3 : 0.6;
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 8), mat);
            barrel.rotation.x = -Math.PI / 2;
            barrel.position.z = -len / 2 - 0.2;
            group.add(barrel);
        }

        // Core Accent
        const core = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.3), accentMat);
        core.position.y = 0.08;
        group.add(core);

        this.mesh.add(group);

        // Update Muzzle Flash Color
        this.muzzleFlash.material.color.setHex(color);
        this.muzzleLight.color.setHex(color);
    }

    shoot() {
        const now = this.game.clock.getElapsedTime();
        let fireRate = this.activeWeapon.fireRate;
        if (this.player.buffs.fireRate > 0) fireRate /= 2;

        if (now - this.lastShootTime < fireRate) return;

        this.lastShootTime = now;
        this.game.audio.playSound('shoot');

        // Apply Recoil
        const recoil = this.activeWeapon.recoil || { pitch: 0.1, yaw: 0.05, recovery: 5 };
        this.targetRecoil.pitch += recoil.pitch;
        this.targetRecoil.yaw += (Math.random() - 0.5) * recoil.yaw * 2;
        this.targetRecoil.z += 0.2; // Kickback

        this.showMuzzleFlash();

        // Fire Logic
        if (this.activeWeapon.type === 'HITSCAN') {
            const pellets = this.activeWeapon.pellets || 1;
            for (let i = 0; i < pellets; i++) {
                this.fireHitscan();
            }
        } else {
            this.fireProjectile();
        }
    }

    fireHitscan() {
        const spread = this.activeWeapon.spread;
        // Calculate spread offset
        const offset = new THREE.Vector2(
            (Math.random() - 0.5) * spread,
            (Math.random() - 0.5) * spread
        );

        // Raycast from camera center + spread
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(offset, this.camera);

        const enemyMeshes = this.game.enemies.map(e => e.mesh);
        const intersects = raycaster.intersectObjects(enemyMeshes, true);

        let targetPoint;

        if (intersects.length > 0) {
            let target = intersects[0].object;
            while (target.parent && !target.userData.isEnemy) {
                target = target.parent;
            }

            if (target.userData.isEnemy) {
                let damage = this.activeWeapon.damage;
                if (this.player.buffs.damage > 0) damage *= 2;
                target.userData.enemyInstance.takeDamage(damage);
                this.game.audio.playSound('hit');
                this.game.particles.spawnImpact(intersects[0].point, intersects[0].face.normal);
            }
            targetPoint = intersects[0].point;
        } else {
            // No hit, extend ray to max distance
            const ray = raycaster.ray;
            targetPoint = ray.at(100, new THREE.Vector3());
        }

        this.createTracer(targetPoint);
    }

    fireProjectile() {
        const startPos = new THREE.Vector3();
        this.muzzleLight.getWorldPosition(startPos);

        // Calculate target direction: Camera Center + Spread
        const raycaster = new THREE.Raycaster();
        const spread = this.activeWeapon.spread || 0;
        const offset = new THREE.Vector2(
            (Math.random() - 0.5) * spread,
            (Math.random() - 0.5) * spread
        );
        raycaster.setFromCamera(offset, this.camera);

        // Get a point far away to aim at
        const targetPoint = raycaster.ray.at(100, new THREE.Vector3());

        // Direction is Muzzle -> TargetPoint
        const direction = new THREE.Vector3().subVectors(targetPoint, startPos).normalize();

        let stats = { ...this.activeWeapon };
        if (this.player.buffs.damage > 0) stats.damage *= 2;

        new Projectile(this.game, startPos, direction, stats);
    }

    createTracer(targetPoint) {
        const startPoint = new THREE.Vector3();
        this.muzzleLight.getWorldPosition(startPoint);

        const distance = startPoint.distanceTo(targetPoint);
        const geometry = new THREE.CylinderGeometry(0.05, 0.05, distance, 8);
        geometry.rotateX(-Math.PI / 2);
        const material = new THREE.MeshBasicMaterial({ color: this.activeWeapon.color });
        const tracer = new THREE.Mesh(geometry, material);

        // Position is midpoint
        tracer.position.copy(startPoint).lerp(targetPoint, 0.5);
        tracer.lookAt(targetPoint);

        this.game.scene.add(tracer);

        // Fade out
        const startTime = Date.now();
        const animateTracer = () => {
            const elapsed = Date.now() - startTime;
            if (elapsed > 50) {
                this.game.scene.remove(tracer);
                geometry.dispose();
                material.dispose();
            } else {
                material.opacity = 1 - (elapsed / 50);
                material.transparent = true;
                requestAnimationFrame(animateTracer);
            }
        };
        animateTracer();
    }

    showMuzzleFlash() {
        this.muzzleFlash.visible = true;
        this.muzzleFlash.rotation.z = Math.random() * Math.PI;
        this.muzzleFlash.material.opacity = 1;
        this.muzzleLight.intensity = 3;

        setTimeout(() => {
            this.muzzleFlash.visible = false;
            this.muzzleLight.intensity = 0;
        }, 50);
    }

    updateHUD() {
        const ammoReserve = document.getElementById('ammo-reserve');
        if (ammoReserve) ammoReserve.innerText = this.activeWeapon.name;
    }

    update(dt) {
        if (this.isFiring) this.shoot();

        // Recoil Recovery
        const recoverySpeed = (this.activeWeapon.recoil ? this.activeWeapon.recoil.recovery : 5) * dt;

        this.currentRecoil.pitch = THREE.MathUtils.lerp(this.currentRecoil.pitch, this.targetRecoil.pitch, recoverySpeed * 2);
        this.currentRecoil.yaw = THREE.MathUtils.lerp(this.currentRecoil.yaw, this.targetRecoil.yaw, recoverySpeed * 2);
        this.currentRecoil.z = THREE.MathUtils.lerp(this.currentRecoil.z, this.targetRecoil.z, recoverySpeed * 4);

        // Decay target recoil
        this.targetRecoil.pitch = THREE.MathUtils.lerp(this.targetRecoil.pitch, 0, recoverySpeed);
        this.targetRecoil.yaw = THREE.MathUtils.lerp(this.targetRecoil.yaw, 0, recoverySpeed);
        this.targetRecoil.z = THREE.MathUtils.lerp(this.targetRecoil.z, 0, recoverySpeed);

        // Apply to mesh
        this.mesh.rotation.x = this.currentRecoil.pitch;
        this.mesh.rotation.y = this.currentRecoil.yaw;
        this.mesh.position.z = -0.5 + this.currentRecoil.z;

        // Bobbing (only if not dashing/jumping)
        if (!this.player.dash.active) {
            const time = this.game.clock.getElapsedTime();
            const bobOffset = Math.sin(time * 2) * 0.005;
            this.mesh.position.y = -0.25 + bobOffset;
        }
    }
}
