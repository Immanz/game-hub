// The battlefield on screen. Phaser draws what Battle says and never changes the rules.
import Phaser from 'phaser';
import { BOTS, CRATES, H, R, W, WEAPONS } from '@game-hub/shared/scrapfall';
import type { BotId, Crate, GameEvent, Point, Shot } from '@game-hub/shared/scrapfall';
import { LOOKS, look as chosenLook, picture, type Look } from '../../looks.ts';
import type { Battle } from './battle.ts';
import { botImage } from './bots.ts';
import { ICON } from './icons.ts';
import { SHOT_COLOR, paintArena, paintBit, paintBody, paintCrate, paintShape, paintShot } from './paint.ts';
import type { Art } from './paint.ts';
import { playEvent } from './sound.ts';

const WHITE = 0xffffff,
  READY = 0x6cf26c,
  GOLD = 0xffd27a,
  ICE = 0xbfe7ff;
/** The platforms are painted this many times sharper than the battlefield. */
const SHARP = 2;
/** How wide a robot and its arm are, in battlefield units. */
const BODY = 92,
  ARM = 62;
const hex = (color: string) => Phaser.Display.Color.HexStringToColor(color).color;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
type Graphics = Phaser.GameObjects.Graphics;

type Fighter = {
  body: Phaser.GameObjects.Image;
  arm: Phaser.GameObjects.Image;
  name: Phaser.GameObjects.Text;
  health: Phaser.GameObjects.Text;
  hp: number;
  /** Where the arm points. */
  reach: number;
  falling: number;
};

class ArenaScene extends Phaser.Scene {
  private battle: Battle;
  private faces: Map<BotId, HTMLImageElement>;
  private art: Art;
  private look: Look;
  private names: string[];
  private dark: number;
  private sky!: Phaser.GameObjects.Image;
  private haze!: Phaser.GameObjects.Rectangle;
  /** Everything in battlefield units lives in here. It is scaled to fit the screen. */
  private field!: Phaser.GameObjects.Container;
  private behind!: Graphics;
  private front!: Graphics;
  private overlay!: Graphics;
  private power!: Phaser.GameObjects.Text;
  private ghost!: Phaser.GameObjects.Image;
  private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fighters: Fighter[] = [];
  private crates = new Map<Crate, Phaser.GameObjects.Image>();
  private shots = new Map<Shot, Phaser.GameObjects.Image>();
  private painted = '';
  private view = { k: 1, x: 0, y: 0, ui: 1 };
  private shake = 0;
  private effects = 0;
  private puffing = 0;

  constructor(battle: Battle, faces: Map<BotId, HTMLImageElement>, art: Art, names: string[]) {
    super('arena');
    this.battle = battle;
    this.faces = faces;
    this.art = art;
    this.names = names;
    this.look = LOOKS[chosenLook];
    this.dark = hex(this.look.dark);
  }

  create() {
    const { world } = this.battle,
      { art, look } = this;
    this.textures.addImage('sky', art.bg);
    this.textures.addImage('arm', art.arm);
    world.s.bots.forEach((bot, i) => {
      const body = i ? art['body-rival'] : art.body;
      this.picture(`body-${i}`, body.width, body.height, (c) =>
        paintBody(c, look, body, this.faces.get(bot.id)!, look.team[i ? 1 : 0]),
      );
    });
    this.picture('shape', art.body.width, art.body.height, (c) => paintShape(c, art.body));
    for (const kind of Object.keys(CRATES) as Crate['k'][]) {
      this.picture(`crate-${kind}`, 64, 88, (c) => paintCrate(c, kind, false), 2);
      this.picture(`crate-${kind}-air`, 64, 88, (c) => paintCrate(c, kind, true), 2);
    }
    for (const key of Object.keys(SHOT_COLOR) as Shot['w'][])
      this.picture(`shot-${key}`, 64, 64, (c) => paintShot(c, key), 2);
    this.picture('bit', 24, 24, (c) => paintBit(c, look.blast.shape));
    this.picture('puff', 64, 64, (c) => {
      c.fillStyle = '#fff';
      for (const [x, y, r] of [
        [32, 32, 20],
        [18, 36, 13],
        [45, 38, 14],
        [26, 20, 13],
        [42, 22, 12],
      ] as const) {
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
      }
    });
    this.textures.createCanvas('arena', W * SHARP, H * SHARP);

    this.sky = this.add.image(0, 0, 'sky').setOrigin(0.5);
    this.haze = this.add.rectangle(0, 0, 1, 1, hex(look.haze), 0.3).setOrigin(0);
    this.behind = this.add.graphics();
    this.front = this.add.graphics();
    this.overlay = this.add.graphics();
    this.power = this.write('', look.team[0], 26);
    this.ghost = this.add.image(0, 0, 'shape').setScale(BODY / art.body.width);
    this.smoke = this.add.particles(0, 0, 'puff', {
      speed: { min: 6, max: 30 },
      angle: { min: 200, max: 340 },
      scale: { start: 0.16, end: 0.62 },
      alpha: { start: 0.85, end: 0 },
      rotate: { min: 0, max: 360 },
      tint: hex(look.blast.smoke),
      lifespan: { min: 450, max: 900 },
      emitting: false,
    });
    const [jx, jy] = look.joint;
    this.fighters = world.s.bots.map((bot, i) => ({
      body: this.add.image(0, 0, `body-${i}`).setScale(BODY / art.body.width),
      arm: this.add
        .image(0, 0, 'arm')
        .setOrigin(jx / art.arm.width, jy / art.arm.height)
        .setScale(ARM / art.arm.width),
      name: this.write(this.names[i] ?? BOTS[bot.id].name, '#ffffff', 19),
      health: this.write('', '#ffffff', 17),
      hp: bot.hp,
      reach: bot.face < 0 ? Math.PI - 0.25 : 0.25,
      falling: 0,
    }));
    this.field = this.add.container(0, 0, [
      this.behind,
      ...this.fighters.flatMap((f) => [f.body, f.arm]),
      this.add
        .image(0, 0, 'arena')
        .setOrigin(0)
        .setScale(1 / SHARP),
      this.smoke,
      this.front,
      this.ghost,
      this.overlay,
      ...this.fighters.flatMap((f) => [f.name, f.health]),
      this.power,
    ]);

    this.fit();
    this.scale.on('resize', this.fit, this);
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return;
      const dpr = this.registry.get('dpr') as number;
      this.battle.turnAim(
        (pointer.x - pointer.prevPosition.x) / dpr,
        (pointer.y - pointer.prevPosition.y) / dpr,
      );
    });
    this.battle.onEvent = (event) => this.hear(event);
    this.battle.onReveal = () => this.showChoices();
    this.shout(this.battle.world.s.round === 1 ? 'Battle start!' : `Round ${this.battle.world.s.round}`);
  }

  /** Paint a small picture once and keep it under a name. */
  private picture(
    key: string,
    w: number,
    h: number,
    paint: (c: CanvasRenderingContext2D) => void,
    sharp = 1,
  ) {
    const texture = this.textures.createCanvas(key, w * sharp, h * sharp)!;
    texture.context.scale(sharp, sharp);
    paint(texture.context);
    texture.refresh();
  }

  private write(text: string, color: string, size: number) {
    return this.add
      .text(0, 0, text, {
        fontFamily: `"${this.look.font}", system-ui, sans-serif`,
        fontSize: size * 2,
        color,
        stroke: this.look.dark,
        strokeThickness: 11,
      })
      .setPadding(8)
      .setOrigin(0.5)
      .setScale(0.5);
  }

  /** Show the whole arena, as large as the screen allows. */
  private fit() {
    const { width, height } = this.scale.gameSize,
      dpr = this.registry.get('dpr') as number;
    const k = Math.min(width / W, height / (H - 20));
    this.view = {
      k,
      x: (width - W * k) / 2,
      y: Math.min(height - H * k, (height - H * k) * 0.55),
      ui: Phaser.Math.Clamp((0.62 * dpr) / k, 1, 1.9),
    };
    this.field.setPosition(this.view.x, this.view.y).setScale(k);
    this.haze.setSize(width, height);
    this.sky
      .setPosition(width / 2, height / 2)
      .setScale(Math.max(width / this.art.bg.width, height / this.art.bg.height) * 1.02);
  }

  override update(time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.battle.update(dt, this.effects > 0);
    const { s } = this.battle.world,
      standing = s.blocks.join();
    if (standing !== this.painted) {
      const arena = this.textures.get('arena') as Phaser.Textures.CanvasTexture;
      paintArena(arena.context, this.look, this.art.platform, s, SHARP);
      arena.refresh();
      this.painted = standing;
    }
    this.shake = Math.max(0, this.shake - dt * 28);
    const jolt = calm() ? 0 : this.shake * this.view.k;
    this.field.setPosition(
      this.view.x + (Math.random() - 0.5) * jolt,
      this.view.y + (Math.random() - 0.5) * jolt,
    );
    this.behind.clear();
    this.front.clear();
    this.overlay.clear();
    this.drawStrike(time / 1000);
    this.drawCrates();
    this.drawBots(dt, calm() ? 0 : time / 1000);
    this.drawShots(dt);
    this.drawLiquid(calm() ? 0 : time / 1000);
    this.drawAim();
  }

  /** The part of the battlefield that is visible, in battlefield units. */
  private get edges() {
    const { k, x, y } = this.view,
      { width, height } = this.scale.gameSize;
    return { left: -x / k, right: (width - x) / k, top: -y / k, bottom: (height - y) / k };
  }

  private drawStrike(t: number) {
    const { strike, slag } = this.battle.world.s;
    if (!strike || this.battle.phase === 'over') return;
    this.behind.fillStyle(0xe2302b, 0.24 + 0.12 * Math.sin(t * 5));
    for (const x of strike) this.behind.fillRect(x - 32, this.edges.top, 64, slag - this.edges.top);
  }

  private drawCrates() {
    const { crates } = this.battle.world.s;
    for (const [crate, image] of this.crates) {
      if (crates.includes(crate)) continue;
      image.destroy();
      this.crates.delete(crate);
    }
    for (const crate of crates) {
      let image = this.crates.get(crate);
      if (!image) {
        image = this.add
          .image(0, 0, `crate-${crate.k}`)
          .setOrigin(0.5, 68 / 88)
          .setScale(0.5);
        this.field.addAt(image, 1);
        this.crates.set(crate, image);
      }
      const falling = crate.vy > 120 || (!crate.ground && crate.y < 130);
      image.setPosition(crate.x, crate.y).setTexture(`crate-${crate.k}${falling ? '-air' : ''}`);
    }
  }

  /** The middle of a robot's picture. However far it has tipped, its lowest point touches the ground. */
  private middle(x: number, y: number, rot: number): Point {
    const w = (BODY / 2) * 0.92,
      h = (w * this.art.body.height) / this.art.body.width;
    return [x, y + R + 2 - Math.abs(Math.sin(rot)) * w - Math.abs(Math.cos(rot)) * h];
  }

  private drawBots(dt: number, t: number) {
    const { ui } = this.view,
      { phase, weapon, shot, choices } = this.battle;
    const scale = BODY / this.art.body.width,
      [wx, wy, wr] = this.look.window;
    this.battle.world.s.bots.forEach((bot, i) => {
      const f = this.fighters[i]!,
        team = hex(this.look.team[i ? 1 : 0]);
      for (const part of [f.body, f.arm, f.name, f.health]) part.setVisible(bot.alive);
      if (!bot.alive) return;
      f.hp += (bot.hp - f.hp) * Math.min(1, dt * 9);

      // Dust when it lands.
      if (f.falling > 260 && !bot.vy) this.dust(bot.x, bot.y + R);
      f.falling = bot.vy;

      const choice = phase === 'plan' || phase === 'waiting' ? null : choices[i],
        aiming = i === 0 && phase === 'plan' && WEAPONS[weapon].aim;
      const a = aiming ? shot.a : choice?.a;
      const left = a === undefined ? bot.face < 0 : Math.cos(a) < 0;
      const rest = (left ? Math.PI : 0) + bot.rot + (left ? -0.3 : 0.3);
      f.reach = Phaser.Math.Angle.RotateTo(f.reach, a ?? rest, dt * 9);

      const [x, y] = this.middle(bot.x, bot.y, bot.rot),
        breathe = phase === 'play' ? 0 : Math.sin(t * 2.4 + i * 2) * 0.012;
      f.body
        .setPosition(x, y)
        .setRotation(bot.rot)
        .setFlipX(left)
        .setScale(scale * (1 - breathe), scale * (1 + breathe));
      // The shoulder sits on the edge of the body, just in front of the window.
      const sx = (wx + wr * 1.35 - this.art.body.width / 2) * scale * (left ? -1 : 1),
        sy = (wy + wr * 0.85 - this.art.body.height / 2) * scale;
      const c = Math.cos(bot.rot),
        s = Math.sin(bot.rot);
      f.arm
        .setPosition(x + sx * c - sy * s, y + sx * s + sy * c)
        .setRotation(f.reach)
        .setFlipY(Math.cos(f.reach) < 0);

      if (bot.dome) {
        this.front.fillStyle(0x9fdcff, 0.25).fillCircle(bot.x, bot.y - 12, 56);
        this.front.lineStyle(4, ICE).strokeCircle(bot.x, bot.y - 12, 56);
      }
      const top = y - Math.hypot(this.art.body.width, this.art.body.height) * scale * 0.42 - 8 * ui,
        wide = 62 * ui;
      this.overlay.fillStyle(this.dark).fillRoundedRect(bot.x - wide / 2 - 3, top - 3, wide + 6, 15, 7);
      this.overlay.fillStyle(0xffffff, 0.22).fillRoundedRect(bot.x - wide / 2, top, wide, 9, 4);
      const full = (wide * f.hp) / BOTS[bot.id].hp;
      if (full > 4) this.overlay.fillStyle(team).fillRoundedRect(bot.x - wide / 2, top, full, 9, 4);
      this.overlay.fillStyle(this.dark).fillCircle(bot.x - wide / 2 - 4, top + 4, 15 * ui);
      this.overlay.fillStyle(team).fillCircle(bot.x - wide / 2 - 4, top + 4, 12.5 * ui);
      f.health
        .setText(String(bot.hp))
        .setPosition(bot.x - wide / 2 - 4, top + 4)
        .setScale(ui / 2);
      f.name.setPosition(bot.x + 8 * ui, top - 13 * ui).setScale(ui / 2);
      if (bot.power) this.overlay.fillStyle(0xff6b35).fillCircle(bot.x + wide / 2 + 12, top + 4, 7);
      if (bot.armor) this.overlay.fillStyle(ICE).fillCircle(bot.x + wide / 2 + 28, top + 4, 7);
      // Above the top of the screen: show where the bot is.
      if (bot.y < this.edges.top - 20)
        this.overlay
          .fillStyle(team)
          .fillTriangle(
            bot.x,
            this.edges.top + 12,
            bot.x - 14,
            this.edges.top + 36,
            bot.x + 14,
            this.edges.top + 36,
          );
    });
  }

  private dust(x: number, y: number) {
    this.smoke.setParticleTint(0xf3ead8);
    for (const side of [-1, 1]) this.smoke.emitParticleAt(x + side * 18, y, calm() ? 1 : 3);
    this.smoke.setParticleTint(hex(this.look.blast.smoke));
  }

  private drawShots(dt: number) {
    const live = this.battle.running?.shots ?? [];
    for (const [shot, image] of this.shots) {
      if (live.includes(shot)) continue;
      image.destroy();
      this.shots.delete(shot);
    }
    this.puffing += dt;
    const puff = this.puffing > 0.028 && !calm();
    if (puff) this.puffing = 0;
    for (const shot of live) {
      let image = this.shots.get(shot);
      if (!image) {
        image = this.add.image(0, 0, `shot-${shot.w}`);
        this.field.addAt(image, this.field.getIndex(this.front));
        this.shots.set(shot, image);
      }
      const size = shot.w === 'burst' ? 0.5 : 0.8;
      if (puff && shot.w !== 'burst' && shot.w !== 'ghosts') {
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        this.smoke.emitParticleAt(shot.x - (shot.vx / speed) * 20, shot.y - (shot.vy / speed) * 20, 1);
      }
      const spins = shot.w === 'mortar' || shot.w === 'fan',
        upright = shot.w === 'ghosts';
      image
        .setScale(size)
        .setPosition(shot.x, shot.y)
        .setFlipX(upright && shot.vx < 0)
        .setRotation(upright ? 0 : spins ? shot.age * 9 : Math.atan2(shot.vy, shot.vx));
    }
  }

  private drawLiquid(t: number) {
    const { slag } = this.battle.world.s,
      { left, right, bottom } = this.edges,
      { wave, liquid } = this.look;
    const height = (x: number, n: number) => {
      const at = x / (34 + n * 7) + t * (n % 2 ? 0.9 : -0.7) + n * 1.9;
      if (wave === 'scallop') return 5 - Math.abs(Math.sin(at)) * 11;
      if (wave === 'paper') return Math.abs(((at * 0.9) % 2) - 1) * 10 - 5;
      return Math.sin(at) * 3.5 + Math.sin(at * 2.7) * 1.5;
    };
    liquid.forEach((color, n) => {
      const drop = [-4, 1, 20, 44][n]!;
      const points: Phaser.Math.Vector2[] = [];
      for (let x = left; x <= right + 6; x += 6)
        points.push(new Phaser.Math.Vector2(x, slag + drop + height(x, n ? n : 1)));
      points.push(new Phaser.Math.Vector2(right + 6, bottom + 4), new Phaser.Math.Vector2(left, bottom + 4));
      this.front.fillStyle(hex(color), wave === 'water' ? (n ? 0.72 : 0.9) : 1).fillPoints(points, true);
    });
  }

  private drawAim() {
    const { battle } = this,
      { me, phase } = battle;
    const locked = phase === 'waiting' || phase === 'reveal';
    const show = phase === 'plan' || locked,
      color = locked ? READY : WHITE;
    this.power.setVisible(show);
    this.ghost.setVisible(false);
    if (!show) return;
    const weapon = WEAPONS[battle.weapon],
      y = me.y + 46 + 8 * this.view.ui;
    this.power.setPosition(me.x, y).setScale(this.view.ui / 2);
    if (!weapon.aim) {
      this.power.setText(locked ? 'Ready!' : '');
      this.overlay.lineStyle(7, this.dark).strokeCircle(me.x, me.y, weapon.R ?? 52);
      this.overlay.lineStyle(3.5, color).strokeCircle(me.x, me.y, weapon.R ?? 52);
      return;
    }
    const { pts, end, rest } = battle.path;
    // Skip dots that would sit on top of each other, as when a bot rolls to a stop.
    let last: readonly [number, number] | undefined;
    pts.forEach(([px, py], i) => {
      if (last && Math.hypot(px - last[0], py - last[1]) < 15) return;
      last = [px, py];
      const r = 5.6 - (2.6 * i) / pts.length;
      this.overlay.fillStyle(this.dark).fillCircle(px, py, r + 2);
      this.overlay.fillStyle(color).fillCircle(px, py, r);
    });
    if (rest) {
      const [gx, gy] = this.middle(rest[0], rest[1], 0);
      this.ghost
        .setVisible(true)
        .setPosition(gx, gy)
        .setFlipX(battle.aim.x < 0)
        .setTint(color)
        .setAlpha(0.82);
    } else if (end === 'hit' && pts.length) {
      const [px, py] = pts[pts.length - 1]!;
      for (const [width, tint] of [
        [8, this.dark],
        [4, color],
      ] as const) {
        this.overlay.lineStyle(width, tint).strokeCircle(px, py, 15);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          this.overlay.lineBetween(px + dx * 9, py + dy * 9, px + dx * 23, py + dy * 23);
      }
    }
    this.power.setText(
      locked ? 'Ready!' : end === 'lost' ? 'Too far!' : `${Math.round(battle.shot.p * 100)}%`,
    );
  }

  /** Once everyone has locked in, show what each bot picked above its head. */
  private showChoices() {
    this.battle.choices.forEach((choice, i) => {
      const bot = this.battle.world.s.bots[i];
      if (!choice || !bot) return;
      const key = `icon-${choice.w}-${i}`;
      if (!this.textures.exists(key)) {
        this.picture(
          key,
          50,
          50,
          (c) => {
            c.fillStyle = this.look.dark;
            c.beginPath();
            c.arc(25, 25, 25, 0, 7);
            c.fill();
            c.fillStyle = this.look.team[i ? 1 : 0];
            c.beginPath();
            c.arc(25, 25, 21, 0, 7);
            c.fill();
            c.translate(12, 12);
            c.scale(26 / 24, 26 / 24);
            c.fillStyle = this.look.dark;
            c.fill(new Path2D(ICON[choice.w]), 'evenodd');
          },
          2,
        );
      }
      const lift = 96 + 52 * this.view.ui; // clear of the name and health bar
      const above = bot.y - lift > this.edges.top + 30;
      const bubble = this.add.image(bot.x, above ? bot.y - lift : bot.y + 66, key).setScale(0.5);
      this.field.add(bubble);
      this.tweens.add({
        targets: bubble,
        scale: { from: 0.1, to: 0.5 * this.view.ui },
        duration: 160,
        ease: 'Back.Out',
      });
      this.time.delayedCall(1150, () => bubble.destroy());
    });
  }

  /** Play a short animation. The turn only ends once all of them are done. */
  private effect(ms: number, draw: (g: Graphics, q: number) => void, wait = 0) {
    const g = this.add.graphics();
    this.field.add(g);
    this.effects++;
    this.tweens.addCounter({
      from: 0,
      to: 1,
      delay: wait,
      duration: ms,
      onUpdate: (tween) => draw(g.clear(), tween.getValue() ?? 1),
      onComplete: () => {
        g.destroy();
        this.effects--;
      },
    });
  }

  private ring(x: number, y: number, r: number, color: number, wait = 0) {
    this.effect(
      500,
      (g, q) => g.lineStyle(12 * (1 - q) + 1, color, 1 - q).strokeCircle(x, y, r * (1 - (1 - q) ** 2)),
      wait,
    );
  }

  private bits(x: number, y: number, count: number, speed: number, colors: number[]) {
    const emitter = this.add.particles(x, y, 'bit', {
      speed: { min: speed * 0.3, max: speed * 1.3 },
      angle: { min: 190, max: 350 },
      gravityY: 840,
      rotate: { start: 0, end: 540 },
      scale: { min: 0.3, max: 0.75 },
      alpha: { start: 1, end: 0, ease: 'Expo.In' },
      tint: colors,
      lifespan: { min: 500, max: 1000 },
      emitting: false,
    });
    this.field.add(emitter);
    emitter.explode(calm() ? Math.ceil(count / 4) : count);
    this.time.delayedCall(1100, () => emitter.destroy());
  }

  private float(x: number, y: number, text: string, color: string, size = 25) {
    const half = 70 * this.view.ui;
    const label = this.write(text, color, size)
      .setPosition(
        Phaser.Math.Clamp(x, this.edges.left + half, this.edges.right - half),
        Math.max(y, this.edges.top + 60),
      )
      .setScale(this.view.ui / 2);
    this.field.add(label);
    this.effects++;
    this.tweens.add({
      targets: label,
      y: label.y - 34,
      alpha: { from: 1, to: 0, ease: 'Expo.In' },
      duration: 1150,
      onComplete: () => {
        label.destroy();
        this.effects--;
      },
    });
  }

  /** The outline of an explosion. Every design has its own. */
  private cloud(x: number, y: number, r: number, turn: number) {
    const { shape } = this.look.blast,
      points: Phaser.Math.Vector2[] = [];
    const count = shape === 'star' ? 26 : shape === 'paper' ? 11 : 64;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + turn;
      const reach =
        shape === 'star'
          ? i % 2
            ? 0.62
            : 1 + 0.22 * Math.sin(i * 5)
          : shape === 'petal'
            ? 0.8 + 0.2 * Math.abs(Math.cos((i / count) * Math.PI * 8))
            : shape === 'paper'
              ? 0.86 + 0.16 * Math.sin(i * 7)
              : 0.93 + 0.07 * Math.sin((i / count) * Math.PI * 18);
      points.push(new Phaser.Math.Vector2(x + Math.cos(a) * r * reach, y + Math.sin(a) * r * reach));
    }
    return points;
  }

  private blast(x: number, y: number, r: number, w: string) {
    const { colors, shape } = this.look.blast;
    const cool = ['orb', 'blink', 'ghosts'].includes(w);
    const [outer, middle, core] = cool ? ['#1f6f86', '#4fd1d9', '#f1fffb'] : colors;
    const turn = Math.random() * 6,
      inked = shape === 'star' || shape === 'petal';
    this.effect(520, (g, q) => {
      const grow = 1 - (1 - Math.min(1, q * 2.2)) ** 3,
        alpha = q < 0.55 ? 1 : 1 - (q - 0.55) / 0.45;
      if (inked) g.fillStyle(this.dark, alpha).fillPoints(this.cloud(x, y, r * 1.12 * grow + 5, turn), true);
      g.fillStyle(hex(outer), alpha).fillPoints(this.cloud(x, y, r * 1.08 * grow, turn), true);
      g.fillStyle(hex(middle), alpha).fillPoints(this.cloud(x, y, r * 0.78 * grow, turn + 0.4 + q), true);
      g.fillStyle(hex(core), alpha).fillPoints(this.cloud(x, y, r * 0.5 * grow * (1 - q), turn - q), true);
    });
    this.ring(x, y, r * 1.5, hex(core));
    for (let i = 0; i < (calm() ? 2 : 9); i++) {
      const a = Math.random() * 7;
      this.smoke.emitParticleAt(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, 1);
    }
    this.bits(x, y, Math.round(r * 0.45), r * 5, this.look.bits.map(hex));
    this.shake = Math.min(18, this.shake + r / 7);
  }

  /** Big words that slam onto the screen. */
  private shout(text: string) {
    const { width, height } = this.scale.gameSize;
    const word = this.write(text, '#ffffff', 64)
      .setPosition(width / 2, height * 0.42)
      .setTint(0xffffff, 0xffffff, hex(this.look.team[0]), hex(this.look.team[0]))
      .setRotation(calm() ? 0 : -0.06);
    const size = Math.min((width * 0.62) / word.width, (height * 0.34) / word.height);
    word.setScale(size);
    if (!calm())
      this.tweens.add({
        targets: word,
        scale: { from: size * 2.4, to: size },
        duration: 240,
        ease: 'Cubic.In',
      });
    this.tweens.add({
      targets: word,
      alpha: 0,
      delay: 1000,
      duration: 250,
      onComplete: () => word.destroy(),
    });
  }

  /** Turn what happened into pictures and sounds. */
  private hear(e: GameEvent) {
    const { bots, slag } = this.battle.world.s;
    playEvent(e);
    switch (e.type) {
      case 'blast':
        return this.blast(e.x, e.y, e.r, e.w);
      case 'hurt': {
        const bot = bots[e.i]!;
        return this.float(bot.x, bot.y - 74, `-${e.n}`, '#ffffff', e.n > 14 ? 40 : 25);
      }
      case 'blocked':
        return this.float(bots[e.i]!.x, bots[e.i]!.y - 90, 'Blocked', '#bfe7ff');
      case 'boom':
        return this.float(
          e.x,
          e.y - 70,
          e.i ? `${BOTS[bots[e.i]!.id].name} is out` : 'You are out',
          this.look.team[e.i ? 1 : 0],
          30,
        );
      case 'sink':
      case 'lost': {
        const name = e.i ? BOTS[bots[e.i]!.id].name : 'You';
        this.bits(e.x, slag, 34, 260, this.look.liquid.slice(0, 3).map(hex));
        return this.float(
          e.x,
          slag - 40,
          `${name} ${e.type === 'sink' ? this.look.sank : 'fell off'}`,
          this.look.team[e.i ? 1 : 0],
          30,
        );
      }
      case 'crack':
      case 'break':
        return this.bits(e.x, e.y, e.type === 'break' ? 14 : 5, 210, this.look.bits.map(hex));
      case 'bounce':
        return this.bits(e.x, e.y, 10, 200, [ICE, 0xffffff]);
      case 'split':
        return this.bits(e.x, e.y, 10, 200, [0xffdf8c, 0xff8f3c]);
      case 'splash':
        return this.bits(e.x, slag, 8, 190, this.look.liquid.slice(0, 3).map(hex));
      case 'crate':
        this.bits(e.x, e.y, 14, 200, [GOLD, 0xffffff]);
        return this.float(e.x, e.y - 40, CRATES[e.k].split(':')[0]!, '#ffd27a');
      case 'pulse':
        for (let k = 0; k < 3; k++) this.ring(e.x, e.y, e.r, 0x9dfff0, k * 80);
        return;
      case 'blink':
        this.ring(e.x, e.y, 60, 0xc5b3ff);
        return this.ring(e.x2, e.y2, 60, 0xc5b3ff);
      case 'slash':
        return this.effect(300, (g, q) => {
          g.lineStyle(9 * (1 - q) + 1, WHITE, 1 - q * q);
          for (const a of [-0.7, 0.1, 0.8])
            g.lineBetween(
              e.x - Math.cos(a) * e.r,
              e.y - Math.sin(a) * e.r,
              e.x + Math.cos(a) * e.r,
              e.y + Math.sin(a) * e.r,
            );
        });
      case 'beam':
        this.shake = 12;
        return this.effect(500, (g, q) => {
          for (const [w, color] of [
            [30, 0xff6b35],
            [17, GOLD],
            [7, 0xffffff],
          ] as const)
            g.lineStyle(w * (1 - q), color, 1 - q).lineBetween(e.x, e.y, e.x2, e.y2);
        });
      case 'zap':
        return this.effect(450, (g, q) => {
          g.lineStyle(5, 0x9dfff0, 1 - q)
            .beginPath()
            .moveTo(e.x, e.y);
          for (let i = 1; i < 7; i++)
            g.lineTo(
              e.x + ((e.x2 - e.x) * i) / 7 + (Math.random() - 0.5) * 24,
              e.y + ((e.y2 - e.y) * i) / 7 + (Math.random() - 0.5) * 24,
            );
          g.lineTo(e.x2, e.y2).strokePath();
        });
    }
  }
}

async function loadPicture(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Put the battlefield inside an element. Call the returned function to take it away again. */
export function showArena(parent: HTMLElement, battle: Battle, names: string[]): () => void {
  let game: Phaser.Game | null = null,
    gone = false;
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    return {
      dpr,
      width: Math.max(1, Math.round(parent.clientWidth * dpr)),
      height: Math.max(1, Math.round(parent.clientHeight * dpr)),
    };
  };
  const watch = new ResizeObserver(() => {
    if (!game?.isBooted) return;
    const { dpr, width, height } = size();
    game.registry.set('dpr', dpr);
    game.scale.setZoom(1 / dpr);
    game.scale.resize(width, height);
  });
  void (async () => {
    const ids = [...new Set(battle.world.s.bots.map((bot) => bot.id))];
    const files = ['bg', 'platform', 'arm', 'body', 'body-rival'] as const;
    const [faces, art] = await Promise.all([
      Promise.all(ids.map(async (id) => [id, await botImage(id)] as const)),
      Promise.all(files.map(async (file) => [file, await loadPicture(picture(chosenLook, file))] as const)),
      // Without its lettering the game still works, so a failed download is fine.
      document.fonts.load(`40px "${LOOKS[chosenLook].font}"`).catch(() => {}),
    ]);
    if (gone) return;
    const { dpr, width, height } = size();
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: LOOKS[chosenLook].dark,
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE, width, height, zoom: 1 / dpr },
      callbacks: { preBoot: (g) => g.registry.set('dpr', dpr) },
      scene: new ArenaScene(battle, new Map(faces), Object.fromEntries(art) as Art, names),
    });
    watch.observe(parent);
  })();
  return () => {
    gone = true;
    watch.disconnect();
    game?.destroy(true);
  };
}
