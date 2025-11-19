import * as THREE from 'three';

export const POWERUP_TYPES = {
    HEAL: { color: 0x00ff00, type: 'HEAL' },
    FIRE: { color: 0xff3333, type: 'FIRE' },
    SPEED: { color: 0xffff00, type: 'SPEED' },
    THUNDER: { color: 0x00ffff, type: 'THUNDER' }
};

export class Powerup {
    constructor(game, position, typeDef) {
        this.game = game;
        this.type = typeDef.type;
        this.color = typeDef.color;
        this.active = true;

        // Visuals
        const geo = new THREE.OctahedronGeometry(0.5);
        const mat = new THREE.MeshBasicMaterial({ color: this.color, wireframe: true });
        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.position.copy(position);
        this.mesh.position.y = 1.0;

        const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: this.color }));
        this.mesh.add(inner);

        this.game.scene.add(this.mesh);

        // Animation
        this.rotSpeed = Math.random() * 2 + 1;

        this.game.powerups.push(this);
    }

    update(dt) {
        if (!this.active) return;
        this.mesh.rotation.y += dt * this.rotSpeed;
    }

    collect() {
        this.active = false;
        this.game.scene.remove(this.mesh);
        this.game.audio.playSound('powerup');
        this.game.player.applyPowerup(this.type);
    }
}
