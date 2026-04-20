import './style.css';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

// --- CONFIG ---
const PARTICLE_COUNT = 20000;
const SHAPES = ['sphere', 'heart', 'flower', 'saturn', 'fireworks'];
let currentShapeIndex = 0;

// --- STATE ---
let particlesGeometry: THREE.BufferGeometry;
let particlesMesh: THREE.Points;
let particlesMaterial: THREE.PointsMaterial;
let positions: Float32Array;
let colors: Float32Array;

let handLandmarker: HandLandmarker;
let webcamRunning: boolean = false;
let lastVideoTime = -1;

const video = document.getElementById('webcam') as HTMLVideoElement;
const canvasElement = document.getElementById('output_canvas') as HTMLCanvasElement;
const canvasCtx = canvasElement.getContext('2d');
const statusText = document.getElementById('status') as HTMLElement;

// --- THREE JS INITIALIZATION ---
const container = document.getElementById('canvas-container')!;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.015);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.z = 30;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// --- SHAPE GENERATORS ---
function getSpherePositions(count: number, radius: number = 15) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = Math.cbrt(Math.random()) * radius;

    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i * 3 + 2] = r * Math.cos(phi);
  }
  return pos;
}

function getHeartPositions(count: number, scale: number = 0.8) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const t = Math.random() * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const z = (Math.random() - 0.5) * 5; 

    const dr = Math.random() * 2;
    const dp = Math.random() * Math.PI * 2;

    pos[i * 3] = (x + Math.cos(dp) * dr) * scale;
    pos[i * 3 + 1] = (y + Math.sin(dp) * dr) * scale;
    pos[i * 3 + 2] = z * scale;
  }
  return pos;
}

function getFlowerPositions(count: number, scale: number = 6) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const r = Math.abs(Math.sin(theta * 2.5)); // 5 petals
    
    const spread = Math.random();
    const finalR = r * spread * scale * 2;
    
    pos[i * 3] = finalR * Math.cos(theta);
    pos[i * 3 + 1] = finalR * Math.sin(theta);
    pos[i * 3 + 2] = (Math.random() - 0.5) * 4;
  }
  return pos;
}

function getSaturnPositions(count: number, scale: number = 10) {
  const pos = new Float32Array(count * 3);
  const planetRatio = 0.3;
  const planetCount = Math.floor(count * planetRatio);
  
  // Planet
  for (let i = 0; i < planetCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = u * 2.0 * Math.PI;
    const phi = Math.acos(2.0 * v - 1.0);
    const r = scale * 0.8;

    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    pos[i * 3 + 2] = r * Math.cos(phi);
  }
  
  // Ring
  for (let i = planetCount; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const r = scale * 1.5 + Math.random() * scale * 1.0;
    
    pos[i * 3] = r * Math.cos(theta);
    pos[i * 3 + 1] = (Math.random() - 0.5) * 1.0; 
    pos[i * 3 + 2] = r * Math.sin(theta);
  }
  return pos;
}

function getFireworksPositions(count: number, scale: number = 2) {
  const pos = new Float32Array(count * 3);
  const bursts = 5;
  const ppB = Math.floor(count / bursts);
  
  for(let b=0; b < bursts; b++) {
    const cx = (Math.random() - 0.5) * 40;
    const cy = (Math.random() - 0.5) * 20;
    const cz = (Math.random() - 0.5) * 10;

    for (let i = 0; i < ppB; i++) {
      const idx = (b * ppB + i) * 3;
      const t = Math.random() * Math.PI * 2;
      const p = Math.acos((Math.random() * 2) - 1);
      const speed = Math.random() * scale * 5;

      pos[idx] = cx + Math.sin(p) * Math.cos(t) * speed;
      pos[idx + 1] = cy + Math.sin(p) * Math.sin(t) * speed;
      pos[idx + 2] = cz + Math.cos(p) * speed;
    }
  }
  return pos;
}

const generators = {
  sphere: getSpherePositions,
  heart: getHeartPositions,
  flower: getFlowerPositions,
  saturn: getSaturnPositions,
  fireworks: getFireworksPositions
};

// --- INIT PARTICLES ---
function initParticles() {
  positions = generators.sphere(PARTICLE_COUNT);
  colors = new Float32Array(PARTICLE_COUNT * 3);

  for (let i = 0; i < PARTICLE_COUNT; i++) {
     colors[i * 3] = 0.5 + Math.random() * 0.5;
     colors[i * 3 + 1] = Math.random() * 0.5;
     colors[i * 3 + 2] = 0.8 + Math.random() * 0.2;
  }

  particlesGeometry = new THREE.BufferGeometry();
  particlesGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  particlesGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  particlesMaterial = new THREE.PointsMaterial({
    size: 0.2,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.9,
  });

  particlesMesh = new THREE.Points(particlesGeometry, particlesMaterial);
  scene.add(particlesMesh);
}
initParticles();

// --- TRANSITION LOGIC ---
let isTransitioning = false;
function triggerShapeTransition() {
  if (isTransitioning) return;
  isTransitioning = true;
  
  currentShapeIndex = (currentShapeIndex + 1) % SHAPES.length;
  const newShape = SHAPES[currentShapeIndex] as keyof typeof generators;
  const newPositions = generators[newShape](PARTICLE_COUNT);
  statusText.innerText = `Shape: ${newShape.charAt(0).toUpperCase() + newShape.slice(1)}`;

  gsap.to(particlesMaterial.color, {
    r: Math.random(),
    g: Math.random(),
    b: Math.random(),
    duration: 1.5
  });

  const dummy = { t: 0 };
  const currentPos = new Float32Array(particlesGeometry.attributes.position.array);

  gsap.to(dummy, {
    t: 1,
    duration: 1.5,
    ease: "power2.inOut",
    onUpdate: () => {
      for (let i = 0; i < PARTICLE_COUNT * 3; i++) {
        positions[i] = THREE.MathUtils.lerp(currentPos[i], newPositions[i], dummy.t);
      }
      particlesGeometry.attributes.position.needsUpdate = true;
    },
    onComplete: () => {
      isTransitioning = false;
    }
  });
}

// --- MEDIAPIPE INITIALIZATION ---
async function setupMediaPipe() {
  const vision = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
  );
  handLandmarker = await HandLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
      delegate: "GPU"
    },
    runningMode: "VIDEO",
    numHands: 1
  });

  statusText.innerText = "Model loaded. Waiting for Camera...";
  
  navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } }).then((stream) => {
    video.srcObject = stream;
    video.addEventListener("loadeddata", predictWebcam);
    webcamRunning = true;
    statusText.innerText = "Camera Active! Pinch to scale, swipe/clap to change.";
  });
}

setupMediaPipe();

// --- RENDER & TRACKING LOOP ---
let lastGestureTime = 0;
let handPresentFrames = 0;

function predictWebcam() {
  canvasElement.style.width = video.videoWidth + "px";
  canvasElement.style.height = video.videoHeight + "px";
  canvasElement.width = video.videoWidth;
  canvasElement.height = video.videoHeight;
  
  if (lastVideoTime !== video.currentTime) {
    lastVideoTime = video.currentTime;
    const results = handLandmarker.detectForVideo(video, performance.now());
    
    canvasCtx?.clearRect(0, 0, canvasElement.width, canvasElement.height);

    if (results.landmarks && results.landmarks.length > 0) {
      handPresentFrames++;
      for (const landmarks of results.landmarks) {
        canvasCtx!.fillStyle = "#ff00cc";
        for(const lm of landmarks) {
          canvasCtx?.beginPath();
          canvasCtx?.arc(lm.x * canvasElement.width, lm.y * canvasElement.height, 2, 0, 2*Math.PI);
          canvasCtx?.fill();
        }
      }

      const landmarks = results.landmarks[0];
      
      gsap.to(particlesMesh.rotation, {
        x: landmarks[9].y * Math.PI - Math.PI / 2,
        y: landmarks[9].x * Math.PI - Math.PI / 2,
        duration: 0.5
      });

      const dx = landmarks[8].x - landmarks[4].x;
      const dy = landmarks[8].y - landmarks[4].y;
      const dz = landmarks[8].z - landmarks[4].z;
      const pinchDist = Math.sqrt(dx*dx + dy*dy + dz*dz);
      
      const scaleThreshold = 0.05;
      let targetScale = 1.0;
      if (pinchDist > scaleThreshold) {
         targetScale = 1.0 + (pinchDist * 2.0);
      } else {
         targetScale = 0.3;
      }
      
      gsap.to(particlesMesh.scale, {
        x: targetScale,
        y: targetScale,
        z: targetScale,
        duration: 0.5
      });

      let avgTipDist = 0;
      [8, 12, 16, 20].forEach(tipIndex => {
        const _dx = landmarks[tipIndex].x - landmarks[0].x;
        const _dy = landmarks[tipIndex].y - landmarks[0].y;
        avgTipDist += Math.sqrt(_dx*_dx + _dy*_dy);
      });
      avgTipDist /= 4;

      const now = performance.now();
      if (avgTipDist < 0.25 && (now - lastGestureTime > 2000)) {
        triggerShapeTransition();
        lastGestureTime = now;
      }
      
    } else {
      handPresentFrames = 0;
      gsap.to(particlesMesh.scale, { x: 1, y: 1, z: 1, duration: 2 });
      gsap.to(particlesMesh.rotation, { x: 0, y: 0, duration: 2 });
    }
  }
  
  if (!isTransitioning && handPresentFrames === 0) {
     particlesMesh.rotation.y += 0.001;
     particlesMesh.rotation.x += 0.0005;
  }

  renderer.render(scene, camera);
  if (webcamRunning) {
    requestAnimationFrame(predictWebcam);
  }
}

function animate() {
  if (!webcamRunning) {
    particlesMesh.rotation.y += 0.002;
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
