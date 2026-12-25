// Passage is cosmetic. Offers remain available from the portrait after the cart leaves.
class FarmMerchant {
  constructor(view) {
    this.view = view;
    this.game = view.game;
    this.button = document.getElementById("merchant-button");
    this.card = document.getElementById("merchant-card");
    this.wagon = document.getElementById("merchant-wagon");
    this.note = document.getElementById("merchant-note");
    this.status = document.getElementById("merchant-status");
    this.crate = this.card.querySelector("[data-reward=crate]");
    this.xp = this.card.querySelector("[data-reward=xp]");
    this.button.onclick = () => this.card.hidden ? this.open() : this.close();
    this.wagon.onclick = () => this.open();
    document.getElementById("merchant-close").onclick = () => {
      this.close();
      this.button.focus({preventScroll:true});
    };
    for (const offer of [this.crate, this.xp]) {
      offer.onclick = () => {
        if (!this.game.claimMerchant(offer.dataset.reward)) return;
        this.receipt = offer === this.xp ? "+25 Mastery XP" : "Wooden crate opened";
        this.update();
      };
    }
    const atlas = new Image();
    atlas.onload = () => {
      const paint = (canvas, x, y, w, h) => {
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(atlas,x,y,w,h,0,0,canvas.width,canvas.height);
      };
      for (const parent of [this.button, this.card])
        paint(parent.querySelector("canvas"),1094,119,400,400);
      paint(this.crate.querySelector("canvas"),1115,595,380,328);
      this.sprite = document.createElement("canvas");
      this.sprite.width = 70;
      this.sprite.height = 50;
      paint(this.sprite,12,197,1050,750);
    };
    atlas.src = "img/farm-merchant.png";
  }

  open() {
    this.view.select(null);
    this.card.hidden = false;
    this.view.hint.parentElement.hidden = true;
    this.button.setAttribute("aria-expanded","true");
    this.update();
    document.getElementById("merchant-close").focus({preventScroll:true});
  }

  close() {
    this.receipt = "";
    if (this.card.hidden) return;
    this.card.hidden = true;
    this.button.setAttribute("aria-expanded","false");
    this.view.hint.parentElement.hidden = false;
  }

  stop() {
    this.close();
    // Keep the arrival time so reopening the panel does not replay the same visit.
    this.wagon.hidden = true;
  }

  update() {
    const {ready,seconds} = this.game.merchantStatus();
    if (ready > (this.ready || 0)) {
      this.arrival = performance.now();
      this.receipt = "";
    }
    this.ready = ready;
    const countdown = Math.floor(seconds/60) + ":" + String(seconds%60).padStart(2,"0");
    const status = ready + "/3" + (seconds ? " · Next visit " + countdown : " · Ready");
    const title = "Traveling merchant · " + status;
    GameText.attr(this.button, "aria-label", title);
    GameText.attr(this.button, "title", title);
    GameText.text(this.button.querySelector("span"), ready ? "×" + ready : countdown);
    this.button.classList.toggle("arrived", !!ready);
    if (this.card.hidden) return;
    const maxed = this.game.farmState.mastery.level >= 20;
    this.crate.disabled = !ready;
    this.xp.disabled = !ready || maxed;
    GameText.text(this.xp.querySelector("b"),maxed ? "Mastery complete" : "+25 Mastery XP");
    GameText.text(this.crate.querySelector("small"),
      "60s CpS · 1–3 goods" + (maxed ? "" : " · 10 XP"));
    GameText.text(this.status,status);
    GameText.text(this.note,this.receipt || (ready ? "Choose one free gift per visit" :
      "Visits stack offline every 30 minutes, up to three."));
  }

  draw(ctx, now, night) {
    const t = (now - this.arrival) / 1000;
    const visible = this.ready && this.sprite && t < 21 && !this.view.reduced.matches && this.card.hidden;
    this.cartX = Infinity;
    if (this.wagon.hidden !== !visible) this.wagon.hidden = !visible;
    if (!visible) return;
    // Roll in, wait at the gate for ten seconds, then continue east.
    const x = Math.round(t < 5 ? -70 + 275 * (1 - (1-t/5)**2) :
      t < 15 ? 205 : 205 + 280 * ((t-15)/6)**2);
    this.cartX = x + 35;
    const y = 261 - 50 + Math.round(Math.sin(x/6));
    this.wagon.style.left = x / 4.8 + "%";
    this.wagon.style.top = y / 2.7 + "%";
    ctx.save();
    ctx.translate(x,y);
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
