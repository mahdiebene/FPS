import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { Weapon } from './Weapon.js';

export class Player {
    constructor(game, loadout) {
        this.game = game;
        this.camera = game.camera;
        this.world = game.world;

        this.controls = new PointerLockControls(this.camera, document.body);

        // Physics Body
        const radius = 1;
        this.shape = new CANNON.Sphere(radius);
        this.body = new CANNON.Body({ mass: 5 }); // Increased mass for stability
        this.body.addShape(this.shape);
        this.body.position.set(0, 5, 0);
        this.body.linearDamping = 0.9;
        this.world.addBody(this.body);

        // Weapon
        this.weapon = new Weapon(this.game, this, loadout);

        // State
        this.moveForward = false;
        this.moveBackward = false;
        this.moveLeft = false;
        this.moveRight = false;
        this.canJump = false;
        this.isDead = false;
        this.health = 100;

        // Dash & Buffs
        this.dash = { active: false, time: 0, cooldown: 0 };
        this.buffs = { damage: 0, speed: 0, fireRate: 0 };

        // Scope State
        this.isScoped = false;
        this.baseFOV = 75;
        this.targetFOV = 75;

        // Input
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        document.addEventListener('keyup', (e) => this.onKeyUp(e));
        document.addEventListener('mousedown', (e) => this.onMouseDown(e));
        document.addEventListener('mouseup', (e) => this.onMouseUp(e));

        // Contact material for jumping
        this.body.addEventListener('collide', (e) => {
            const contactNormal = new CANNON.Vec3();
            e.contact.ni.negate(contactNormal);
            const direction = contactNormal.dot(new CANNON.Vec3(0, 1, 0));
            if (direction > 0.5) {
                this.canJump = true;
            }
        });
    }

    reset() {
        this.health = 100;
        this.isDead = false;
        this.body.position.set(0, 5, 0);
        this.body.velocity.set(0, 0, 0);
        this.buffs = { damage: 0, speed: 0, fireRate: 0 };
        this.dash = { active: false, time: 0, cooldown: 0 };
        this.isScoped = false;
        this.targetFOV = this.baseFOV;
        this.camera.fov = this.baseFOV;
        this.camera.updateProjectionMatrix();
        document.getElementById('scope-overlay').classList.add('hidden');
        document.getElementById('crosshair').classList.remove('hidden');
        // Weapon reset handled by new Weapon instance or manual reset if needed
        this.weapon.updateHUD();
    }

    onMouseDown(event) {
        if (!this.game.isPlaying || this.isDead) return;

        if (event.button === 2) { // Right Click
            const weaponStats = this.weapon.activeWeapon;
            if (weaponStats.hasScope) {
                this.isScoped = true;
                this.targetFOV = this.baseFOV / weaponStats.zoomLevel;
                document.getElementById('scope-overlay').classList.remove('hidden');
                document.getElementById('crosshair').classList.add('hidden');
            }
        }
    }

    onMouseUp(event) {
        if (event.button === 2) { // Right Click Release
            this.isScoped = false;
            this.targetFOV = this.baseFOV;
            document.getElementById('scope-overlay').classList.add('hidden');
            document.getElementById('crosshair').classList.remove('hidden');
        }
    }

    onKeyDown(event) {
        switch (event.code) {
            case 'KeyW': this.moveForward = true; break;
            case 'KeyA': this.moveLeft = true; break;
            case 'KeyS': this.moveBackward = true; break;
            case 'KeyD': this.moveRight = true; break;
            case 'Space':
                if (this.canJump) {
                    this.body.velocity.y = 18; // Increased jump force for higher gravity
                    this.canJump = false;
                    this.game.audio.playSound('jump');
                }
                break;
            case 'ShiftLeft':
                if (this.dash.cooldown <= 0 && this.game.isPlaying) {
                    this.dash.active = true;
                    this.dash.time = 0.2; // Duration
                    this.dash.cooldown = 1.0;
                    this.game.audio.playSound('dash');
                    this.game.addScreenShake(0.5);

                    // Apply dash velocity
                    const direction = new THREE.Vector3();
                    this.camera.getWorldDirection(direction);
                    direction.y = 0;
                    direction.normalize();

                    // If moving sideways/backwards, dash that way
                    if (this.moveBackward) direction.negate();
                    if (this.moveLeft) direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
                    if (this.moveRight) direction.applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);

                    this.body.velocity.x = direction.x * 40;
                    this.body.velocity.z = direction.z * 40;
                }
                break;
        }
    }

    onKeyUp(event) {
        switch (event.code) {
            case 'KeyW': this.moveForward = false; break;
            case 'KeyA': this.moveLeft = false; break;
            case 'KeyS': this.moveBackward = false; break;
            case 'KeyD': this.moveRight = false; break;
        }
    }

    applyPowerup(type) {
        if (type === "HEAL") this.health = Math.min(100, this.health + 25);
        else if (type === "FIRE") this.buffs.damage = 10; // Duration in seconds
        else if (type === "SPEED") this.buffs.speed = 10;
        else if (type === "THUNDER") this.buffs.fireRate = 10;

        this.game.updateHUD();
    }

    takeDamage(amount) {
        this.health -= amount;
        this.game.updateHUD();
        this.game.addScreenShake(0.5);
        this.game.audio.playSound('damage');

        const overlay = document.getElementById('damage-overlay');
        overlay.style.opacity = 0.8;
        setTimeout(() => { overlay.style.opacity = 0; }, 200);

        if (this.health <= 0) {
            this.isDead = true;
            this.controls.unlock();
        }
    }

    update(dt) {
        // Sync Camera
        this.camera.position.copy(this.body.position);

        // Smooth Zoom
        if (Math.abs(this.camera.fov - this.targetFOV) > 0.1) {
            this.camera.fov += (this.targetFOV - this.camera.fov) * 10 * dt;
            this.camera.updateProjectionMatrix();
        }

        // Buff Timers
        if (this.buffs.damage > 0) this.buffs.damage -= dt;
        if (this.buffs.speed > 0) this.buffs.speed -= dt;
        if (this.buffs.fireRate > 0) this.buffs.fireRate -= dt;

        // Update Buff UI
        const panel = document.getElementById('buff-panel');
        panel.innerHTML = '';
        if (this.buffs.damage > 0) panel.innerHTML += `<div class="buff-item" style="color:#ff3333; border-color:#ff3333">DAMAGE UP ${(this.buffs.damage).toFixed(1)}s</div>`;
        if (this.buffs.speed > 0) panel.innerHTML += `<div class="buff-item" style="color:#ffff00; border-color:#ffff00">SPEED UP ${(this.buffs.speed).toFixed(1)}s</div>`;
        if (this.buffs.fireRate > 0) panel.innerHTML += `<div class="buff-item" style="color:#00ffff; border-color:#00ffff">RAPID FIRE ${(this.buffs.fireRate).toFixed(1)}s</div>`;

        // Dash Cooldown UI
        if (this.dash.cooldown > 0) this.dash.cooldown -= dt;
        const dashPercent = 100 - ((this.dash.cooldown / 1.0) * 100);
        const db = document.getElementById('dash-bar');
        db.style.width = Math.min(100, Math.max(0, dashPercent)) + '%';
        db.style.backgroundColor = this.dash.cooldown <= 0 ? '#ffff00' : '#555500';

        // Movement Logic
        if (this.dash.active) {
            this.dash.time -= dt;
            if (this.dash.time <= 0) this.dash.active = false;
        } else {
            const speed = (this.buffs.speed > 0) ? 15 : 10;
            const inputVector = new THREE.Vector3(0, 0, 0);

            if (this.moveForward) inputVector.z -= 1;
            if (this.moveBackward) inputVector.z += 1;
            if (this.moveLeft) inputVector.x -= 1;
            if (this.moveRight) inputVector.x += 1;

            if (inputVector.length() > 0) {
                inputVector.normalize();
                inputVector.applyQuaternion(this.camera.quaternion);
                inputVector.y = 0; // Keep movement horizontal
                inputVector.normalize();
                inputVector.multiplyScalar(speed);

                this.body.velocity.x = inputVector.x;
                this.body.velocity.z = inputVector.z;
            } else {
                // Friction/Stop
                this.body.velocity.x *= 0.9;
                this.body.velocity.z *= 0.9;
            }
        }

        this.weapon.update(dt);
    }
}
