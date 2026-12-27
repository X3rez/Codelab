const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
const pointer = { x: -1000, y: -1000 };
const LINK_DISTANCE = 110;

let width = 0;
let height = 0;

function resize() {
  // Drawing at the screen's real density keeps lines sharp.
  const ratio = devicePixelRatio;
  width = innerWidth;
  height = innerHeight;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

const createPoint = (
  x = Math.random() * width,
  y = Math.random() * height,
) => ({
  x,
  y,
  speedX: (Math.random() - 0.5) * 60,
  speedY: (Math.random() - 0.5) * 60,
});

function move(point, seconds) {
  point.x += point.speedX * seconds;
  point.y += point.speedY * seconds;
  if (point.x < 0 || point.x > width) point.speedX *= -1;
  if (point.y < 0 || point.y > height) point.speedY *= -1;
  point.x = Math.min(Math.max(point.x, 0), width);
  point.y = Math.min(Math.max(point.y, 0), height);

  const distance = Math.hypot(point.x - pointer.x, point.y - pointer.y);
  if (distance > 0 && distance < 90) {
    point.x += ((point.x - pointer.x) / distance) * 3;
    point.y += ((point.y - pointer.y) / distance) * 3;
  }
}

function draw() {
  context.clearRect(0, 0, width, height);
  points.forEach((a, index) => {
    for (const b of points.slice(index + 1)) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > LINK_DISTANCE) continue;
      context.strokeStyle = `rgb(120 190 220 / ${1 - distance / LINK_DISTANCE})`;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
    context.fillStyle = '#f2b45c';
    context.beginPath();
    context.arc(a.x, a.y, 3, 0, Math.PI * 2);
    context.fill();
  });
}

let previous = performance.now();
function frame(now) {
  // Using elapsed time gives the same speed on every screen.
  const seconds = Math.min((now - previous) / 1000, 0.1);
  previous = now;
  for (const point of points) move(point, seconds);
  draw();
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
addEventListener('pointermove', ({ clientX, clientY }) => {
  pointer.x = clientX;
  pointer.y = clientY;
});
addEventListener('click', ({ clientX, clientY }) => {
  points.push(createPoint(clientX, clientY));
});

resize();
const points = Array.from({ length: 60 }, () => createPoint());
requestAnimationFrame(frame);
