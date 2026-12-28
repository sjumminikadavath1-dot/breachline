import type { AbilitySlot, HudState, Vec3, WeaponId } from './types';
import { AGENTS, BUYABLE_WEAPONS, SHIELD_OPTIONS, WEAPONS } from './config';
import { MAP_BOUNDS, MAP_BOXES, SITE_ZONES } from './map';

export function renderMinimap(
  canvas: HTMLCanvasElement,
  state: HudState,
  spikePos: Vec3,
  worldTime: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle dark slate radar backing
  ctx.fillStyle = 'rgba(13, 21, 28, 0.84)';
  ctx.fillRect(0, 0, w, h);

  const toX = (wx: number) => ((wx - MAP_BOUNDS.minX) / MAP_BOUNDS.width) * w;
  const toY = (wz: number) => ((wz - MAP_BOUNDS.minZ) / MAP_BOUNDS.depth) * h;

  // Site zones
  SITE_ZONES.forEach((zone) => {
    const x1 = toX(zone.minX);
    const y1 = toY(zone.minZ);
    const zw = toX(zone.maxX) - x1;
    const zh = toY(zone.maxZ) - y1;
    ctx.fillStyle = zone.id === 'A' ? 'rgba(242, 158, 56, 0.24)' : 'rgba(34, 211, 190, 0.22)';
    ctx.fillRect(x1, y1, zw, zh);
    ctx.strokeStyle = zone.color;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x1, y1, zw, zh);
    ctx.fillStyle = zone.color;
    ctx.font = '700 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(zone.id, x1 + zw * 0.5, y1 + zh * 0.5);
  });

  // Map walls & cover
  MAP_BOXES.forEach((b) => {
    if (!b.minimap) return;
    const x1 = toX(b.x - b.w * 0.5);
    const y1 = toY(b.z - b.d * 0.5);
    const bw = Math.max(1.5, toX(b.x + b.w * 0.5) - x1);
    const bh = Math.max(1.5, toY(b.z + b.d * 0.5) - y1);
    ctx.fillStyle = b.mat.includes('crate') ? '#566470' : '#32414E';
    ctx.fillRect(x1, y1, bw, bh);
  });

  // Spike diamond
  if (state.spikeState === 'planted' || state.spikeState === 'dropped') {
    const sx = toX(spikePos.x);
    const sy = toY(spikePos.z);
    ctx.fillStyle = state.spikeState === 'planted' ? '#FF4655' : '#FFB830';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5);
    ctx.lineTo(sx + 5, sy);
    ctx.lineTo(sx, sy + 5);
    ctx.lineTo(sx - 5, sy);
    ctx.closePath();
    ctx.fill();
  }

  // Roster dots
  state.roster.forEach((p) => {
    if (!p.alive) return;
    const isEnemy = p.team !== state.playerTeam;
    if (isEnemy && p.revealedUntil <= worldTime) return;
    const px = toX(p.x);
    const py = toY(p.z);

    if (p.isPlayer) {
      // View cone
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-p.yaw);
      ctx.fillStyle = 'rgba(236, 232, 225, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -22);
      ctx.lineTo(14, -22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ECE8E1';
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FF4655';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (isEnemy) {
      ctx.fillStyle = '#FF4655';
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#22E6C3';
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function renderBuyMenuMarkup(state: HudState, agentId: keyof typeof AGENTS): string {
  const ag = AGENTS[agentId];
  const weaponsHtml = BUYABLE_WEAPONS.map((wId: WeaponId) => {
    const w = WEAPONS[wId];
    const owned = state.primaryId === wId || state.sidearmId === wId;
    const affordable = state.mode === 'deathmatch' || state.credits >= w.cost;
    return `
      <button class="buy-card ${owned ? 'owned' : ''} ${!affordable && !owned ? 'locked' : ''}" data-buy-weapon="${wId}">
        <div class="buy-cat">${w.category.toUpperCase()}</div>
        <div class="buy-name">${w.name}</div>
        <div class="buy-stats">${w.damageHead} HS · ${w.damageBody} BODY</div>
        <div class="buy-cost">${owned ? 'EQUIPPED' : state.mode === 'deathmatch' ? 'FREE' : `¤ ${w.cost}`}</div>
      </button>`;
  }).join('');

  const shieldsHtml = SHIELD_OPTIONS.map((s) => {
    const owned = state.shield >= s.amount;
    const affordable = state.credits >= s.cost;
    return `
      <button class="buy-card buy-shield ${owned ? 'owned' : ''} ${!affordable && !owned ? 'locked' : ''}" data-buy-shield="${s.id}">
        <div class="buy-cat">ARMOR</div>
        <div class="buy-name">${s.name}</div>
        <div class="buy-stats">${s.desc}</div>
        <div class="buy-cost">${owned ? 'EQUIPPED' : `¤ ${s.cost}`}</div>
      </button>`;
  }).join('');

  const abilitiesHtml = (['C', 'Q', 'E'] as AbilitySlot[])
    .map((slot) => {
      const ab = ag.abilities[slot];
      const count = state.abilityCharges[slot];
      const full = count >= ab.charges;
      const canBuy = ab.cost > 0 && !full && state.credits >= ab.cost;
      return `
      <button class="buy-card buy-ab ${full ? 'owned' : ''} ${!canBuy && !full ? 'locked' : ''}" data-buy-ability="${slot}">
        <div class="buy-cat">${slot} · ${count}/${ab.charges}</div>
        <div class="buy-name">${ab.name}</div>
        <div class="buy-stats">${ab.shortDesc}</div>
        <div class="buy-cost">${ab.cost === 0 ? 'SIGNATURE' : full ? 'MAXED' : `¤ ${ab.cost}`}</div>
      </button>`;
    })
    .join('');

  return `
    <div class="buy-shell">
      <div class="buy-header">
        <div>
          <div class="eyebrow">ARMORY · ${state.phase === 'buy' ? `${Math.ceil(state.timer)}s LEFT` : 'FREE SWAP'}</div>
          <h2>TACTICAL BUY</h2>
        </div>
        <div class="buy-credits-wrap">
          <span class="credits-label">CREDITS</span>
          <span class="credits-val">¤ ${state.credits}</span>
          <button class="btn-primary-sm" data-action="close-buy">${state.phase === 'buy' ? 'READY' : 'RESUME'}</button>
        </div>
      </div>
      <div class="buy-grid-main">
        <div class="buy-section">
          <div class="sec-title">ARSENAL</div>
          <div class="buy-grid">${weaponsHtml}</div>
        </div>
        <div class="buy-side">
          <div class="buy-section">
            <div class="sec-title">SHIELDS</div>
            <div class="buy-stack">${shieldsHtml}</div>
          </div>
          <div class="buy-section">
            <div class="sec-title">${ag.name} ABILITIES</div>
            <div class="buy-stack">${abilitiesHtml}</div>
          </div>
        </div>
      </div>
    </div>`;
}

export function renderScoreboardMarkup(state: HudState): string {
  const allies = state.roster.filter((p) => p.team === state.playerTeam).sort((a, b) => b.kills - a.kills);
  const enemies = state.roster.filter((p) => p.team !== state.playerTeam).sort((a, b) => b.kills - a.kills);

  const rows = (list: typeof allies, cls: string) =>
    list
      .map(
        (p) => `
      <tr class="${cls} ${p.isPlayer ? 'is-me' : ''} ${p.alive ? '' : 'dead'}">
        <td>${p.name}</td>
        <td>${AGENTS[p.agentId].name}</td>
        <td>${p.kills}</td>
        <td>${p.deaths}</td>
        <td>${p.isPlayer ? `¤ ${p.credits}` : p.alive ? `${p.hp}` : 'OUT'}</td>
      </tr>`
      )
      .join('');

  return `
    <div class="sb-panel">
      <div class="sb-top">
        <span class="sb-score atk">${state.scoreAttack}</span>
        <span class="sb-mid">ROUND ${state.roundNumber} · FIRST TO ${state.targetRounds}</span>
        <span class="sb-score def">${state.scoreDefend}</span>
      </div>
      <table class="sb-table">
        <thead><tr><th>OPERATIVE</th><th>AGENT</th><th>K</th><th>D</th><th>CR / HP</th></tr></thead>
        <tbody>
          ${rows(allies, 'ally-row')}
          ${rows(enemies, 'enemy-row')}
        </tbody>
      </table>
    </div>`;
}
