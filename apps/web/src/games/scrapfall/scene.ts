// The battlefield on screen. Phaser draws what Battle says and never changes the rules.
import Phaser from 'phaser';
import { BOTS, CRATES, H, R, W, WEAPONS } from '@game-hub/shared/scrapfall';
import type { BotId, Crate, GameEvent, Shot } from '@game-hub/shared/scrapfall';
import type { Battle } from './battle.ts';
import { botImage } from './bots.ts';
import { ICON } from './icons.ts';
import { SHOT_COLOR, paintCrate, paintGround, paintShot, paintSky } from './paint.ts';
import { playEvent } from './sound.ts';

const INK = 0x0b262c,
  CREAM = 0xfff6da,
  GOLD = 0xffd27a,
  ICE = 0xbfe7ff;
/** Yours first, then the rival. */
export const TEAM = ['#ffd27a', '#ff7f66'];
const FONT = '"Arial Narrow", "Roboto Condensed", system-ui, sans-serif';
/** The ground picture is this many times sharper than the battlefield. */
const SHARP = 1.5;
const BOT_HEIGHT = 82;
const hex = (color: string) => Phaser.Display.Color.HexStringToColor(color).color;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Fighter = { body: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; hp: number };

class ArenaScene extends Phaser.Scene {
  private battle: Battle;
  private images: Map<BotId, HTMLImageElement>;
  private sky!: Phaser.GameObjects.Image;
  /** Everything in battlefield units lives in here. It is scaled to fit the screen. */
  private field!: Phaser.GameObjects.Container;
  private behind!: Phaser.GameObjects.Graphics;
  private front!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private power!: Phaser.GameObjects.Text;
  private fighters: Fighter[] = [];
  private crates = new Map<Crate, Phaser.GameObjects.Image>();
  private shots = new Map<Shot, { image: Phaser.GameObjects.Image; trail: [number, number][] }>();
  private cutCraters: () => boolean = () => false;
  private view = { k: 1, x: 0, y: 0, ui: 1 };
  private shake = 0;
  private effects = 0;

  constructor(battle: Battle, images: Map<BotId, HTMLImageElement>) {
    super('arena');
    this.battle = battle;
    this.images = images;
  }

  private isMe(i: number) {
    return i === this.battle.seat;
  }

  private team(i: number) {
    return TEAM[this.isMe(i) ? 0 : 1]!;
  }

  create() {
    for (const [id, image] of this.images) this.textures.addImage(`bot-${id}`, image);
    for (const kind of Object.keys(CRATES) as Crate['k'][]) {
      this.picture(`crate-${kind}`, 64, 88, (c) => paintCrate(c, kind, false));
      this.picture(`crate-${kind}-air`, 64, 88, (c) => paintCrate(c, kind, true));
    }
    for (const key of Object.keys(SHOT_COLOR) as Shot['w'][])
      this.picture(`shot-${key}`, 64, 64, (c) => paintShot(c, key));
    this.picture('spark', 8, 8, (c) => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 8, 8);
    });
    this.textures.createCanvas('ground', W * SHARP, H * SHARP);
    this.drawGround();

    this.sky = this.add.image(0, 0, '__DEFAULT').setOrigin(0);
    this.behind = this.add.graphics();
    this.front = this.add.graphics();
    this.overlay = this.add.graphics();
    this.power = this.write(0, 0, '', TEAM[0]!, 22);
    this.fighters = this.battle.world.s.bots.map((bot, i) => ({
      body: this.add
        .image(0, 0, `bot-${bot.id}`)
        .setOrigin(0.5, 216 / 228)
        .setScale(BOT_HEIGHT / 456),
      label: this.write(
        0,
        0,
        this.isMe(i) ? 'You' : BOTS[bot.id].name,
        this.isMe(i) ? TEAM[0]! : '#fdf1de',
        19,
      ),
      hp: bot.hp,
    }));
    this.field = this.add.container(0, 0, [
      this.behind,
      this.add
        .image(0, 0, 'ground')
        .setOrigin(0)
        .setScale(1 / SHARP),
      ...this.fighters.flatMap((f) => [f.body, f.label]),
      this.front,
      this.overlay,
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
    this.battle.onNewGround = () => this.drawGround();
  }

  /** Paint the whole ground, with every crater so far. */
  private drawGround() {
    const ground = this.textures.get('ground') as Phaser.Textures.CanvasTexture;
    ground.context.resetTransform();
    ground.context.clearRect(0, 0, W * SHARP, H * SHARP);
    this.cutCraters = paintGround(ground.context, this.battle.world, SHARP);
    this.cutCraters();
    ground.refresh();
  }

  /** Paint a small picture once and keep it under a name. */
  private picture(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
    const texture = this.textures.createCanvas(key, w * 2, h * 2)!;
    texture.context.scale(2, 2);
    paint(texture.context);
    texture.refresh();
  }

  private write(x: number, y: number, text: string, color: string, size: number) {
    return this.add
      .text(x, y, text, {
        fontFamily: FONT,
        fontSize: size * 2,
        fontStyle: 'bold',
        color,
        stroke: '#0b262c',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setScale(0.5);
  }

  /** Make the battlefield fill the screen, on phones and on computers. */
  private fit() {
    const { width, height } = this.scale.gameSize,
      dpr = this.registry.get('dpr') as number;
    const k = Math.min(width / 900, height / 640);
    this.view = {
      k,
      x: (width - W * k) / 2,
      y: height - 715 * k - Math.max(0, height - 640 * k) * 0.3,
      ui: Phaser.Math.Clamp((0.7 * dpr) / k, 1, 1.75),
    };
    this.field.setPosition(this.view.x, this.view.y).setScale(k);
    this.sky.setTexture('__DEFAULT');
    if (this.textures.exists('sky')) this.textures.remove('sky');
    const sky = this.textures.createCanvas('sky', width, height)!;
    paintSky(sky.context, width, height, this.view.y + 665 * k);
    sky.refresh();
    this.sky.setTexture('sky');
  }

  override update(time: number, delta: number) {
    const dt = Math.min(0.05, delta / 1000);
    this.battle.update(dt, this.effects > 0);
    if (this.cutCraters()) (this.textures.get('ground') as Phaser.Textures.CanvasTexture).refresh();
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
    this.drawBots(dt, time / 1000);
    this.drawShots();
    this.drawSlag(calm() ? 0 : time / 1000);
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
    this.behind.fillStyle(0xe2502b, 0.22 + 0.12 * Math.sin(t * 5));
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
        this.field.addAt(image, 2);
        this.crates.set(crate, image);
      }
      const falling = crate.y < 130 || crate.vy > 120;
      image.setPosition(crate.x, crate.y).setTexture(`crate-${crate.k}${falling ? '-air' : ''}`);
    }
  }

  private drawBots(dt: number, t: number) {
    const { ui } = this.view,
      { phase, weapon, aim } = this.battle;
    this.battle.world.s.bots.forEach((bot, i) => {
      const f = this.fighters[i]!;
      f.body.setVisible(bot.alive);
      f.label.setVisible(bot.alive);
      if (!bot.alive) return;
      f.hp += (bot.hp - f.hp) * Math.min(1, dt * 9);
      const aiming = this.isMe(i) && phase === 'plan' && WEAPONS[weapon].aim && Math.abs(aim.x) > 4;
      const bob = calm() || phase === 'play' ? 0 : Math.sin(t * 2.6 + i * 2) * 1.3;
      f.body
        .setPosition(bot.x, bot.y + R + 2 + bob)
        .setFlipX((aiming ? aim.x : bot.face) < 0)
        .setRotation(bot.vy && Math.abs(bot.vx) > 60 ? Phaser.Math.Clamp(bot.vx / 1600, -0.3, 0.3) : 0);
      if (!bot.vy) this.behind.fillStyle(INK, 0.33).fillEllipse(bot.x, bot.y + R + 2, 54, 8);
      if (bot.dome) {
        this.front.fillStyle(0x9fdcff, 0.23).fillCircle(bot.x, bot.y - 2, 50);
        this.front.lineStyle(4, ICE).strokeCircle(bot.x, bot.y - 2, 50);
      }
      const y = bot.y - 56 - 10 * ui;
      this.front.fillStyle(INK).fillRect(bot.x - 29 * ui, y, 58 * ui, 10 * ui);
      this.front
        .fillStyle(hex(this.team(i)))
        .fillRect(bot.x - 27 * ui, y + 2 * ui, (54 * ui * f.hp) / BOTS[bot.id].hp, 6 * ui);
      f.label.setPosition(bot.x, y - 12 * ui).setScale(ui / 2);
      if (bot.power) this.front.fillStyle(0xff6b35).fillCircle(bot.x + 29 * ui + 9, y + 5 * ui, 7);
      if (bot.armor) this.front.fillStyle(ICE).fillCircle(bot.x - 29 * ui - 9, y + 5 * ui, 7);
      // Above the top of the screen: show where the bot is.
      if (bot.y < this.edges.top - 20)
        this.overlay
          .fillStyle(hex(this.team(i)))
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

  private drawShots() {
    const live = this.battle.running?.shots ?? [];
    for (const [shot, { image }] of this.shots) {
      if (live.includes(shot)) continue;
      image.destroy();
      this.shots.delete(shot);
    }
    for (const shot of live) {
      let seen = this.shots.get(shot);
      if (!seen) {
        const image = this.add.image(0, 0, `shot-${shot.w}`).setScale(0.5);
        this.field.addAt(image, this.field.getIndex(this.front));
        this.shots.set(shot, (seen = { image, trail: [] }));
      }
      seen.trail.push([shot.x, shot.y]);
      if (seen.trail.length > 10) seen.trail.shift();
      this.behindShots(seen.trail, hex(SHOT_COLOR[shot.w] ?? '#ffffff'), shot.w === 'burst' ? 2 : 6);
      const spins = shot.w === 'mortar' || shot.w === 'fan',
        upright = shot.w === 'ghosts';
      seen.image
        .setPosition(shot.x, shot.y)
        .setFlipX(upright && shot.vx < 0)
        .setRotation(upright ? 0 : spins ? shot.age * 9 : Math.atan2(shot.vy, shot.vx));
    }
  }

  private behindShots(trail: [number, number][], color: number, size: number) {
    trail.forEach(([x, y], i) => {
      const q = (i + 1) / trail.length;
      this.front.fillStyle(color, q * 0.5).fillCircle(x, y, size * q + 1);
    });
  }

  private drawSlag(t: number) {
    const { slag } = this.battle.world.s,
      { left, right, bottom } = this.edges;
    const waves = [
      [0xffdf8c, -5, 0],
      [0xff8f3c, 0, 0.4],
      [0xe2502b, 13, 1.7],
      [0xa52f28, 36, 3],
    ] as const;
    for (const [color, drop, shift] of waves) {
      this.front.fillStyle(color).beginPath().moveTo(left, bottom);
      for (let x = left; x <= right + 12; x += 12)
        this.front.lineTo(
          x,
          slag + drop + Math.sin(x / 34 + t * 1.3 + shift) * 3.5 + Math.sin(x / 13 - t + shift) * 1.5,
        );
      this.front
        .lineTo(right + 12, bottom)
        .closePath()
        .fillPath();
    }
  }

  private drawAim() {
    const { battle } = this,
      { me } = battle;
    this.power.setVisible(battle.phase === 'plan');
    if (battle.phase !== 'plan') return;
    const weapon = WEAPONS[battle.weapon];
    if (!weapon.aim) {
      this.power.setVisible(false);
      this.overlay.lineStyle(3, GOLD).strokeCircle(me.x, me.y, weapon.R ?? 52);
      return;
    }
    const { pts, end } = battle.path;
    pts.forEach(([x, y], i) => {
      const q = 1 - i / (pts.length + 3);
      this.overlay.fillStyle(INK).fillCircle(x, y, 2.4 + 4 * q);
      this.overlay.fillStyle(CREAM).fillCircle(x, y, 1 + 3.6 * q);
    });
    this.power
      .setText(end === 'lost' ? 'Too far!' : `${Math.round(battle.shot.p * 100)}%`)
      .setPosition(me.x, me.y + 42 + 10 * this.view.ui)
      .setScale(this.view.ui / 2);
  }

  /** Once everyone has locked in, show what each bot picked above its head. */
  private showChoices() {
    this.battle.choices.forEach((choice, i) => {
      const bot = this.battle.world.s.bots[i];
      if (!choice || !bot) return;
      const key = `icon-${choice.w}-${i}`;
      if (!this.textures.exists(key)) {
        this.picture(key, 50, 50, (c) => {
          c.fillStyle = '#0b262c';
          c.beginPath();
          c.arc(25, 25, 25, 0, 7);
          c.fill();
          c.fillStyle = this.team(i);
          c.beginPath();
          c.arc(25, 25, 21, 0, 7);
          c.fill();
          c.translate(12, 12);
          c.scale(26 / 24, 26 / 24);
          c.fillStyle = '#0b262c';
          c.fill(new Path2D(ICON[choice.w]), 'evenodd');
        });
      }
      const lift = 60 + 57 * this.view.ui; // clear of the name and health bar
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
  private effect(ms: number, draw: (g: Phaser.GameObjects.Graphics, q: number) => void, wait = 0) {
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
    const emitter = this.add.particles(x, y, 'spark', {
      speed: { min: speed * 0.3, max: speed * 1.3 },
      angle: { min: 180, max: 360 },
      gravityY: 840,
      rotate: { min: 0, max: 360 },
      scale: { start: 1, end: 0.3 },
      alpha: { start: 1, end: 0 },
      tint: colors,
      lifespan: { min: 400, max: 800 },
      emitting: false,
    });
    this.field.add(emitter);
    emitter.explode(calm() ? Math.ceil(count / 4) : count);
    this.time.delayedCall(900, () => emitter.destroy());
  }

  private float(x: number, y: number, text: string, color: string, size = 25) {
    const half = 70 * this.view.ui;
    const label = this.write(
      Phaser.Math.Clamp(x, this.edges.left + half, this.edges.right - half),
      Math.max(y, this.edges.top + 60),
      text,
      color,
      size,
    );
    label.setScale(this.view.ui / 2);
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

  private blast(x: number, y: number, r: number, w: string) {
    const cool = ['orb', 'blink', 'ghosts'].includes(w);
    const middle = w === 'orb' ? 0x37bfb4 : cool ? 0xa08fe0 : 0xff8f3c;
    this.effect(420, (g, q) => {
      const k = 1 - (1 - q) ** 3,
        alpha = 1 - q * q;
      g.fillStyle(cool ? 0x2a5f5c : 0xe2502b, alpha).fillCircle(x, y, r * (0.5 + 0.5 * k));
      g.fillStyle(middle, alpha).fillCircle(x, y, r * (0.42 + 0.4 * k) * (1 - q * 0.3));
      g.fillStyle(cool ? 0xd8fff8 : 0xfff3d2, alpha).fillCircle(x, y, r * 0.6 * (1 - q));
    });
    this.ring(x, y, r * 1.4, CREAM);
    this.bits(x, y, Math.round(r * 0.5), r * 4.2, [0xa3513a, 0x4f2230, 0x4ba593, middle]);
    this.shake = Math.min(16, this.shake + r / 9);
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
        return this.float(
          bot.x,
          bot.y - 44,
          `-${e.n}`,
          this.isMe(e.i) ? '#ff9b7d' : '#fff6da',
          e.n > 14 ? 40 : 25,
        );
      }
      case 'blocked':
        return this.float(bots[e.i]!.x, bots[e.i]!.y - 56, 'Blocked', '#bfe7ff');
      case 'boom':
        return this.float(
          e.x,
          e.y - 70,
          this.isMe(e.i) ? 'You are out' : `${BOTS[bots[e.i]!.id].name} is out`,
          this.team(e.i),
          30,
        );
      case 'sink':
      case 'lost': {
        const name = this.isMe(e.i) ? 'You' : BOTS[bots[e.i]!.id].name;
        this.bits(e.x, slag, 34, 260, [0xffdf8c, 0xff8f3c, 0xe2502b]);
        return this.float(
          e.x,
          slag - 40,
          `${name} ${e.type === 'sink' ? 'melted' : 'fell off'}`,
          this.team(e.i),
          30,
        );
      }
      case 'bounce':
        return this.bits(e.x, e.y, 10, 200, [ICE, 0xffffff]);
      case 'split':
        return this.bits(e.x, e.y, 10, 200, [0xffdf8c, 0xff8f3c]);
      case 'splash':
        return this.bits(e.x, slag, 8, 190, [0xffdf8c, 0xff8f3c, 0xe2502b]);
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
          g.lineStyle(9 * (1 - q) + 1, CREAM, 1 - q * q);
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

/** Put the battlefield inside an element. Call the returned function to take it away again. */
export function showArena(parent: HTMLElement, battle: Battle): () => void {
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
    const images = new Map(await Promise.all(ids.map(async (id) => [id, await botImage(id)] as const)));
    if (gone) return;
    const { dpr, width, height } = size();
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      backgroundColor: '#0b262c',
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE, width, height, zoom: 1 / dpr },
      callbacks: { preBoot: (g) => g.registry.set('dpr', dpr) },
      scene: new ArenaScene(battle, images),
    });
    watch.observe(parent);
  })();
  return () => {
    gone = true;
    watch.disconnect();
    game?.destroy(true);
  };
}
