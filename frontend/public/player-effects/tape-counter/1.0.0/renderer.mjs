const style = `
  :host {
    all: initial;
    position: absolute; left: 3.8%; bottom: 4.1%; width: 34%; aspect-ratio: 3.64;
    pointer-events: none; container-type: inline-size;
    filter: drop-shadow(0 1.5px 1px #20181188);
  }
  .case {
    position: absolute; inset: 0; display: flex; align-items: center;
    gap: 4%; padding: 0 6%; box-sizing: border-box; border-radius: 2.6cqw;
    background: linear-gradient(162deg, #e3d7b8 0%, #b0ac97 9%, #777c70 28%, #5c665f 69%, #989982 94%, #444c46 100%);
    box-shadow: inset 0 0 0 .7cqw #332e25, inset 0 1.4cqw 0 #f2e3c6;
  }
  .case::before, .case::after {
    content: ''; position: absolute; width: 2.2%; aspect-ratio: 1; border-radius: 50%;
    background: linear-gradient(135deg,#dfd4ac 34%,#5d5a4e 38% 61%,#beb89d 64%);
  }
  .case::before { left: 2%; top: 20%; }
  .case::after { right: 2%; bottom: 19%; }
  .tape, .dial {
    position: relative; display: flex; align-items: center; box-sizing: border-box; overflow: hidden;
    background: linear-gradient(158deg,#141e1b,#313a32);
    box-shadow: 0 .75cqw 0 #e6dbb855, inset 0 .85cqw 1.5cqw #0f1514;
  }
  .tape { flex: 0 0 44%; height: 58%; justify-content: space-evenly; border-radius: 1.7cqw; }
  .tape::before {
    content: ''; position: absolute; left: 19%; right: 19%; top: 23%; bottom: 24%;
    border-block: .8cqw solid #bd9064; transform: rotate(2deg);
  }
  .tape::after {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(118deg,transparent 9%,#d0ddc912 10% 22%,transparent 23% 63%,#d0ddc90c 64% 73%,transparent 74%);
  }
  .hub {
    position: relative; width: 23%; aspect-ratio: 1; border-radius: 50%;
    background: repeating-conic-gradient(from 12deg,#4a4c42 0 32deg,#e0d5b7 35deg 114deg,#4a4c42 117deg 120deg);
    box-shadow: 0 0 0 .9cqw #95836a, 0 0 0 1.8cqw #302d23;
  }
  .hub::after { content: ''; position: absolute; inset: 30%; border-radius: 50%; background: #202923; }
  .dial {
    flex: 1; min-width: 0; height: 64%; justify-content: center; border-radius: 1.4cqw;
    color: #f6d99d; font: bold 12.2cqw/1 Consolas, 'Courier New', monospace;
    font-variant-numeric: tabular-nums; letter-spacing: -.55cqw;
  }
  .dial.long { font-size: 8.3cqw; }
  .dial::after {
    content: ''; position: absolute; height: 9%; width: 9%; right: 5%; bottom: 10%;
    background: #d88a5c; border-radius: 1px;
  }
`;

export function mount({ surface, initial }) {
  const counter = document.createElement('div');
  counter.className = 'tape-counter';
  const face = counter.attachShadow({ mode: 'open' });
  face.innerHTML = `<style>${style}</style><div class="case"><div class="tape"><i class="hub"></i><i class="hub"></i></div><span class="dial"></span></div>`;
  const dial = face.querySelector('.dial');
  const [leftHub, rightHub] = face.querySelectorAll('.hub');
  surface.append(counter);

  let lastPosition;
  function update({ signals, params, width, height }) {
    const hasTrack = Boolean(signals.trackKey && signals.trackKey !== 'empty');
    const seconds = hasTrack && Number.isFinite(signals.position) ? Math.max(0, signals.position) : null;
    let value = '–:––';
    if (params.readout === '歌词句序') {
      value = hasTrack && Number.isInteger(signals.line) && signals.line > 0
        ? '#' + String(signals.line).padStart(2, '0') : '#––';
    } else if (seconds !== null) {
      const whole = Math.floor(seconds);
      const mm = Math.floor(whole / 60) % 60;
      const ss = String(whole % 60).padStart(2, '0');
      value = whole >= 3600
        ? Math.floor(whole / 3600) + ':' + String(mm).padStart(2, '0') + ':' + ss
        : mm + ':' + ss;
    }
    if (dial.textContent !== value) {
      dial.textContent = value;
      dial.classList.toggle('long', value.length > 5);
    }
    if (!signals.visible || signals.focused || !width || !height || seconds === lastPosition) return;
    // Media time also places both reels immediately after a paused seek.
    const position = seconds ?? 0;
    leftHub.style.transform = 'rotate(' + (position * 71) % 360 + 'deg)';
    rightHub.style.transform = 'rotate(' + (position * 53 + 16) % 360 + 'deg)';
    lastPosition = seconds;
  }
  update(initial);
  return { update, destroy() { counter.remove(); } };
}
