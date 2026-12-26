// Only the passing wagon is interactive. The simulation owns the visit and boost.
class FarmMerchant {
  constructor(view) {
    this.view = view;
    this.wagon = document.getElementById("merchant-wagon");
    this.wagon.onclick = () => {
      if (view.game.claimMerchant()) this.wagon.hidden = true;
    };
    const atlas = new Image();
    atlas.onload = () => {
      this.sprite = document.createElement("canvas");
      this.sprite.width = 70;
      this.sprite.height = 50;
      const ctx = this.sprite.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(atlas, 12, 197, 1050, 750, 0, 0, 70, 50);
    };
    atlas.src = "img/farm-merchant.png";
  }

  draw(ctx, motion, night) {
    const t = this.view.game.merchantProgress();
    this.cartX = Infinity;
    const hidden = t === null || !this.sprite;
    if (this.wagon.hidden !== hidden) this.wagon.hidden = hidden;
    if (hidden) return;
    // Pause at the gate. Reduced motion keeps the wagon there for the whole visit.
    const x = this.view.reduced.matches ? 205 : Math.round(
      t < 0.2 ? -70 + 275 * (1 - (1 - t * 5) ** 2) :
      t < 0.8 ? 205 : 205 + 280 * ((t - 0.8) * 5) ** 2);
    this.cartX = x + 35;
    const y = 261 - 50 + Math.round(Math.sin(x/6));
    this.wagon.style.left = x / 4.8 + "%";
    this.wagon.style.top = y / 2.7 + "%";
    ctx.save();
    ctx.translate(x,y);
    // Gold glints distinguish the encounter from placed decorations.
    for (let i = 0; i < 6; i++) {
      const phase = motion * 3 + i * 2;
      if (Math.cos(phase) < -0.3) continue;
      const dx = i * 15 - 5, dy = Math.round(7 + 7 * Math.sin(phase)) - 12;
      ctx.fillStyle = "#b06a22";
      ctx.fillRect(dx - 1, dy - 4, 3, 9);
      ctx.fillRect(dx - 3, dy - 1, 7, 3);
      ctx.fillStyle = "#fff88c";
      ctx.fillRect(dx, dy - 3, 1, 7);
      ctx.fillRect(dx - 2, dy, 5, 1);
    }
    ctx.fillStyle = "#34213955";
    ctx.fillRect(4,47,62,4);
    ctx.drawImage(this.sprite,0,0);
    for (const hub of [17,46]) {
      ctx.save();
      ctx.translate(hub,40.5);
      ctx.beginPath();
      ctx.arc(0,0,7.3,0,Math.PI*2);
      ctx.clip();
      ctx.rotate(x/9);
      ctx.drawImage(this.sprite,-hub,-40.5);
      ctx.restore();
    }
    if (night) {
      const light = ctx.createRadialGradient(65,17,1,65,17,16);
      light.addColorStop(0,"#fff4ae");
      light.addColorStop(1,"#ffab2800");
      ctx.fillStyle = light;
      ctx.fillRect(49,1,32,32);
    }
    ctx.restore();
  }
}
