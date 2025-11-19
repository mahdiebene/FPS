import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Player } from './Player.js';
import { Level } from './Level.js';
import { Enemy } from './Enemy.js';
import { AudioController } from './Audio.js';
import { Powerup } from './Powerup.js';
import { ParticleSystem } from './Particles.js';

import { WEAPONS } from './WeaponData.js';

export class Game {
    constructor() {
        this.init();
    }

    init() {
        // Audio
        this.audio = new AudioController();
        this.particles = new ParticleSystem(this);

        // Three.js Setup
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB); // Sky Blue
        this.scene.fog = new THREE.Fog(0x87CEEB, 10, 120);

        // Camera setup (Screen Shake container)
        this.shakeContainer = new THREE.Group();
        this.scene.add(this.shakeContainer);
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.shakeContainer.add(this.camera);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        document.body.appendChild(this.renderer.domElement);

        // Lighting
        const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
        hemiLight.position.set(0, 200, 0);
        this.scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(-100, 150, -100);
        dirLight.castShadow = true;
        dirLight.shadow.camera.top = 100;
        dirLight.shadow.camera.bottom = -100;
        dirLight.shadow.camera.left = -100;
        dirLight.shadow.camera.right = 100;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        this.scene.add(dirLight);

        // Sun Mesh (Visual only)
        const sunGeo = new THREE.SphereGeometry(10, 32, 32);
        const sunMat = new THREE.MeshBasicMaterial({ color: 0xffffaa });
        const sun = new THREE.Mesh(sunGeo, sunMat);
        sun.position.copy(dirLight.position);
        this.scene.add(sun);

        this.scene.add(sun);

        // Physics World
        this.world = new CANNON.World({
            gravity: new CANNON.Vec3(0, -30, 0), // Increased gravity for snappier jumps
        });

        // Game State
        this.score = 0;
        this.nextBossScore = 1500;
        this.bossActive = false;
        this.shake = 0;
        this.powerups = [];
        this.enemies = [];
        this.projectiles = []; // Track projectiles

        // Entities
        this.level = new Level(this);
        // Player initialized in startGame now

        // Loadout Selection Logic
        this.selectedWeapons = [];
        this.initLoadoutUI();

        // Event Listeners
        window.addEventListener('resize', () => this.onWindowResize(), false);

        document.getElementById('start-btn').addEventListener('click', () => {
            this.startGame();
        });

        document.getElementById('restart-btn').addEventListener('click', () => {
            // Reset UI for restart
            document.getElementById('game-over-screen').classList.add('hidden');
            document.getElementById('start-screen').classList.remove('hidden');
            this.resetLoadoutUI();
        });

        // Game Loop
        this.clock = new THREE.Clock();
        this.animate();
    }

    initLoadoutUI() {
        const grid = document.getElementById('weapon-grid');
        grid.innerHTML = '';

        Object.keys(WEAPONS).forEach(key => {
            const w = WEAPONS[key];
            const card = document.createElement('div');
            card.className = 'weapon-card';
            card.innerHTML = `
                <h3 style="color: #${w.color.toString(16)}">${w.name}</h3>
                <p>${w.description}</p>
                <p>DMG: ${w.damage} | SPD: ${w.fireRate}</p>
            `;
            card.onclick = () => this.toggleWeapon(key, card);
            grid.appendChild(card);
        });
    }

    toggleWeapon(key, card) {
        const index = this.selectedWeapons.indexOf(key);
        if (index > -1) {
            // Deselect
            this.selectedWeapons.splice(index, 1);
            card.classList.remove('selected');
        } else {
            // Select
            if (this.selectedWeapons.length >= 2) {
                // FIFO: Remove the first (oldest) weapon
                const removedKey = this.selectedWeapons.shift();
                // Find the card for the removed key and uncheck it
                const cards = document.querySelectorAll('.weapon-card');
                cards.forEach(c => {
                    if (c.querySelector('h3').innerText === WEAPONS[removedKey].name) {
                        c.classList.remove('selected');
                    }
                });
            }
            this.selectedWeapons.push(key);
            card.classList.add('selected');
        }
        this.updateLoadoutUI();
    }

    updateLoadoutUI() {
        document.getElementById('selected-count').innerText = this.selectedWeapons.length;
        const startBtn = document.getElementById('start-btn');
        startBtn.disabled = this.selectedWeapons.length !== 2;
        if (this.selectedWeapons.length === 2) {
            startBtn.classList.remove('disabled');
        } else {
            startBtn.classList.add('disabled');
        }
    }

    resetLoadoutUI() {
        this.selectedWeapons = [];
        const cards = document.querySelectorAll('.weapon-card');
        cards.forEach(c => c.classList.remove('selected'));
        this.updateLoadoutUI();
    }

    startGame() {
        if (this.selectedWeapons.length !== 2) return;

        // Init Player with Loadout
        const loadout = this.selectedWeapons.map(key => WEAPONS[key]);
        if (this.player) {
            this.scene.remove(this.player.weapon.mesh); // Cleanup old weapon
            this.player = new Player(this, loadout);
        } else {
            this.player = new Player(this, loadout);
        }

        // Setup Controls Listener again as Player is re-created
        this.player.controls.addEventListener('lock', () => {
            document.getElementById('start-screen').classList.add('hidden');
            document.getElementById('game-over-screen').classList.add('hidden');
            this.isPlaying = true;
        });

        this.player.controls.addEventListener('unlock', () => {
            if (this.player.isDead) {
                document.getElementById('game-over-screen').classList.remove('hidden');
                document.getElementById('final-score').textContent = this.score;
            } else {
                document.getElementById('start-screen').classList.remove('hidden');
            }
            this.isPlaying = false;
        });

        this.score = 0;
        this.nextBossScore = 1500;
        this.bossActive = false;
        this.shake = 0;

        // Clear entities
        this.enemies.forEach(e => {
            this.scene.remove(e.mesh);
            this.world.removeBody(e.body);
        });
        this.enemies = [];

        this.powerups.forEach(p => {
            this.scene.remove(p.mesh);
        });
        this.powerups = [];

        this.projectiles.forEach(p => {
            this.scene.remove(p.mesh);
        });
        this.projectiles = [];

        this.updateHUD();
        this.player.controls.lock();
        this.audio.resume();
    }

    addScreenShake(amount) {
        this.shake = Math.min(this.shake + amount, 2.0);
    }

    updateHUD() {
        document.getElementById('score-val').textContent = this.score;

        // Health Bar
        const hpPercent = Math.max(0, (this.player.health / 100) * 100);
        document.getElementById('health-bar').style.width = hpPercent + '%';

        // Boss HUD
        if (this.bossActive) {
            document.getElementById('boss-hud').style.opacity = 1;
            const boss = this.enemies.find(e => e.typeKey === 'TITAN');
            if (boss) {
                const hpPercent = Math.max(0, (boss.health / boss.type.hp) * 100);
                document.getElementById('boss-health-bar').style.width = hpPercent + '%';
            }
        } else {
            document.getElementById('boss-hud').style.opacity = 0;
        }
    }

    spawnEnemy() {
        if (this.enemies.length >= 10) return; // Reduced max enemies

        // Boss Check
        if (this.score >= this.nextBossScore && !this.bossActive) {
            this.nextBossScore += 3000;
            this.bossActive = true;
            document.getElementById('boss-warning').style.display = 'block';
            setTimeout(() => document.getElementById('boss-warning').style.display = 'none', 3000);

            // Spawn Titan
            const x = (Math.random() - 0.5) * 40;
            const z = (Math.random() - 0.5) * 40;
            new Enemy(this, x, z, 'TITAN');
            this.addScreenShake(1.0);
        } else {
            const x = (Math.random() - 0.5) * 80;
            const z = (Math.random() - 0.5) * 80;
            // Random type
            const types = ['CONSTRUCT', 'SLASHER', 'HOUND'];
            const type = types[Math.floor(Math.random() * types.length)];
            new Enemy(this, x, z, type);
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        const dt = Math.min(this.clock.getDelta(), 0.1);

        if (this.isPlaying) {
            // Screen Shake
            if (this.shake > 0) {
                this.shake -= dt * 10; // Faster decay (was 5)
                if (this.shake < 0) this.shake = 0;
                this.shakeContainer.position.set(
                    (Math.random() - 0.5) * this.shake,
                    (Math.random() - 0.5) * this.shake,
                    (Math.random() - 0.5) * this.shake
                );
            }

            // Spawning
            if (Math.random() < 0.01) { // Reduced spawn rate (approx every 100 frames)
                this.spawnEnemy();
            }

            // Update Physics
            this.world.step(1 / 60, dt, 3);

            // Update Entities
            // Update Entities
            this.player.update(dt);
            this.particles.update(dt);

            // Reverse loop for enemies to safely remove
            for (let i = this.enemies.length - 1; i >= 0; i--) {
                const enemy = this.enemies[i];
                enemy.update(dt);
                if (enemy.health <= 0) {
                    enemy.destroy();
                    this.enemies.splice(i, 1);
                    this.score += enemy.scoreValue;
                    this.updateHUD();
                }
            }

            // Reverse loop for powerups
            for (let i = this.powerups.length - 1; i >= 0; i--) {
                const p = this.powerups[i];
                p.update(dt);

                // Collision Check
                const dist = p.mesh.position.distanceTo(this.player.body.position);
                if (dist < 5.0) { // Increased radius further to fix pickup issues
                    this.player.applyPowerup(p.type);
                    this.scene.remove(p.mesh);
                    this.powerups.splice(i, 1);
                    this.audio.playSound('powerup');
                } else if (!p.active) {
                    this.powerups.splice(i, 1);
                }
            }

            // Reverse loop for projectiles
            for (let i = this.projectiles.length - 1; i >= 0; i--) {
                const p = this.projectiles[i];
                p.update(dt);
                if (!p.active) {
                    this.projectiles.splice(i, 1);
                }
            }
        }

        this.renderer.render(this.scene, this.camera);
    }
}
