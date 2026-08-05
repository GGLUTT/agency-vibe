document.addEventListener('DOMContentLoaded', () => {
  preloadVideos();
});

const videoUrls = [
  { id: 'video-exterior', url: 'img/video-exterior.mp4', weight: 11.37 },
  { id: 'video-interior', url: 'img/video-interior.mp4', weight: 7.99 },
  { id: 'video-garage', url: 'img/video-garage.mp4', weight: 6.88 }
];

function preloadVideos() {
  let loadedBytes = [0, 0, 0];
  const totals = [11378751, 7990613, 6878026];
  const preloaderPercent = document.getElementById('preloader-percentage');
  const preloader = document.getElementById('preloader');
  
  let finished = false;

  const promises = videoUrls.map((vid, index) => {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', vid.url, true);
      xhr.responseType = 'blob';
      
      xhr.onprogress = function(e) {
        if (finished) return;
        if (e.lengthComputable) {
          loadedBytes[index] = e.loaded;
        } else {
          loadedBytes[index] = Math.min(e.loaded, totals[index]);
        }
        updateProgress();
      };
      
      xhr.onload = function() {
        if (xhr.status === 200 || xhr.status === 0) {
          const videoElement = document.getElementById(vid.id);
          const blobUrl = URL.createObjectURL(xhr.response);
          videoElement.src = blobUrl;
          videoElement.load();
          loadedBytes[index] = totals[index];
          updateProgress();
          resolve();
        } else {
          reject(new Error('Failed to load ' + vid.url));
        }
      };
      
      xhr.onerror = function() {
        reject(new Error('CORS block or offline mode'));
      };
      
      xhr.send();
    });
  });
  
  function updateProgress() {
    const totalLoaded = loadedBytes.reduce((a, b) => a + b, 0);
    const grandTotal = totals.reduce((a, b) => a + b, 0);
    const percentage = Math.min(99, Math.floor((totalLoaded / grandTotal) * 100));
    preloaderPercent.textContent = percentage + '%';
  }
  
  // Speed Safeguard: Fallback to stream after 2.5 seconds if loading is slow
  const fastFallbackTimeout = setTimeout(() => {
    if (!finished) {
      console.log("XHR loading taking time, switching to fast video streaming fallback...");
      finished = true;
      fallbackPreload();
    }
  }, 2500);

  Promise.all(promises)
    .then(() => {
      if (finished && preloader.classList.contains('hidden')) return;
      clearTimeout(fastFallbackTimeout);
      finished = true;
      preloaderPercent.textContent = '100%';
      setTimeout(() => {
        preloader.classList.add('opacity-0');
        setTimeout(() => {
          preloader.classList.add('hidden');
        }, 1000);
        initializePage();
      }, 500);
    })
    .catch(err => {
      clearTimeout(fastFallbackTimeout);
      console.warn("XHR preload failed. Falling back to video element streaming: ", err);
      fallbackPreload();
    });
}

function fallbackPreload() {
  const preloaderPercent = document.getElementById('preloader-percentage');
  const preloader = document.getElementById('preloader');
  const vids = videoUrls.map(vid => document.getElementById(vid.id));
  
  videoUrls.forEach(vid => {
    const video = document.getElementById(vid.id);
    video.src = vid.url;
    video.load();
  });
  
  let progress = 0;
  const interval = setInterval(() => {
    progress += Math.floor(Math.random() * 12) + 5;
    if (progress >= 100) {
      progress = 100;
      clearInterval(interval);
      
      let readyCount = 0;
      const checkReady = () => {
        vids.forEach(v => {
          if (v.readyState >= 1) readyCount++;
        });
        
        if (readyCount >= 3) {
          preloaderPercent.textContent = '100%';
          setTimeout(() => {
            preloader.classList.add('opacity-0');
            setTimeout(() => {
              preloader.classList.add('hidden');
            }, 1000);
            initializePage();
          }, 800);
        } else {
          readyCount = 0;
          setTimeout(checkReady, 100);
        }
      };
      checkReady();
    } else {
      preloaderPercent.textContent = progress + '%';
    }
  }, 80);
}

let targetScroll = 0;
let currentScroll = 0;
let previousScroll = 0;
let currentSpeed = 0;

const lerpFactor = 0.06;

let video1, video2, video3;
let blackOverlay, progressIndicator, scrollGuide;
let elevationHud, speedHud, batteryHud;
let phase1Container, p1Text1, p1Text2, p1Text3;
let phase2Container, phase3Container;
let specExterior, specInterior, specGarage;

let blueprintOverlay, hotspotsContainer, vehicleVisualizer;
let compassSvg, rollVal;

let audioCtx = null;
let synthOsc1 = null;
let synthOsc2 = null;
let filterNode = null;
let mainGain = null;
let isAudioPlaying = false;

let isMobileMenuOpen = false;

function initializePage() {
  video1 = document.getElementById('video-exterior');
  video2 = document.getElementById('video-interior');
  video3 = document.getElementById('video-garage');
  
  blackOverlay = document.getElementById('black-overlay');
  progressIndicator = document.getElementById('scroll-progress-indicator');
  scrollGuide = document.getElementById('scroll-guide-indicator');
  
  elevationHud = document.getElementById('hud-elevation');
  speedHud = document.getElementById('hud-speed');
  batteryHud = document.getElementById('hud-battery');
  
  phase1Container = document.getElementById('phase1-text-container');
  p1Text1 = document.getElementById('p1-text-1');
  p1Text2 = document.getElementById('p1-text-2');
  p1Text3 = document.getElementById('p1-text-3');
  
  phase2Container = document.getElementById('phase2-text-container');
  phase3Container = document.getElementById('phase3-text-container');
  
  specExterior = document.getElementById('hud-spec-exterior');
  specInterior = document.getElementById('hud-spec-interior');
  specGarage = document.getElementById('hud-spec-garage');

  blueprintOverlay = document.getElementById('blueprint-overlay');
  hotspotsContainer = document.getElementById('interior-hotspots');
  vehicleVisualizer = document.getElementById('phase3-visualizer');
  
  compassSvg = document.getElementById('hud-gimbal-compass');
  rollVal = document.getElementById('hud-gimbal-roll');
  
  [video1, video2, video3].forEach(video => {
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  });

  selectCar('apollo');
  initBuildingFacade();
  
  window.addEventListener('scroll', handleScroll, { passive: true });
  
  requestAnimationFrame(updateLoop);
}

function handleScroll() {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  if (maxScroll <= 0) return;
  targetScroll = window.scrollY / maxScroll;
}

// Navigation Jump function
window.scrollToPhase = function(percent) {
  const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
  window.scrollTo({
    top: percent * (document.documentElement.scrollHeight - window.innerHeight),
    behavior: 'smooth'
  });
};

// Lerp helper
function lerp(start, end, amt) {
  return (1 - amt) * start + amt * end;
}

function updateLoop() {
  // Smooth scroll lerp
  currentScroll = lerp(currentScroll, targetScroll, lerpFactor);
  
  // Close oscillations
  if (Math.abs(targetScroll - currentScroll) < 0.0001) {
    currentScroll = targetScroll;
  }
  
  const progress = Math.max(0, Math.min(1, currentScroll));
  
  // Update scroll progress bar height
  if (progressIndicator) {
    progressIndicator.style.height = `${progress * 100}%`;
  }
  
  // Fade out Scroll Guide once user has scrolled past 5% of timeline
  if (scrollGuide) {
    scrollGuide.style.opacity = progress > 0.05 ? 0 : 1;
  }
  
  // Handle audio frequency modulation
  modulateAudio(progress);
  
  // Handle video playback
  handleVideos(progress);
  
  // Handle text phases and custom sections opacity
  handleTextsAndSections(progress);
  
  // Handle HUD and telemetry
  handleTelemetry(progress);
  
  previousScroll = currentScroll;
  requestAnimationFrame(updateLoop);
}

function handleVideos(progress) {
  const T1 = 0.3333;
  const T2 = 0.6667;
  const fadeWindow = 0.035; // Transition fade width
  
  // Calculate relative progress in each phase
  const p1 = Math.max(0, Math.min(1, progress / T1));
  const p2 = Math.max(0, Math.min(1, (progress - T1) / (T2 - T1)));
  const p3 = Math.max(0, Math.min(1, (progress - T2) / (1 - T2)));
  
  // 1. Scrub video times (only if durations are valid and scroll changed)
  seekVideo(video1, p1);
  seekVideo(video2, p2);
  seekVideo(video3, p3);
  
  // 2. Control active video opacities and swap at exact thresholds
  if (progress < T1) {
    video1.style.opacity = 1;
    video2.style.opacity = 0;
    video3.style.opacity = 0;
  } else if (progress >= T1 && progress < T2) {
    video1.style.opacity = 0;
    video2.style.opacity = 1;
    video3.style.opacity = 0;
  } else {
    video1.style.opacity = 0;
    video2.style.opacity = 0;
    video3.style.opacity = 1;
  }
  
  // 3. Compute "Micro-Fade" transition black overlay opacity
  let overlayOpacity = 0;
  const diff1 = Math.abs(progress - T1);
  const diff2 = Math.abs(progress - T2);
  
  if (diff1 < fadeWindow) {
    overlayOpacity = 1 - (diff1 / fadeWindow);
  } else if (diff2 < fadeWindow) {
    overlayOpacity = 1 - (diff2 / fadeWindow);
  }
  
  if (blackOverlay) {
    blackOverlay.style.opacity = overlayOpacity;
  }
}

function seekVideo(video, phaseProgress) {
  if (!video || video.readyState < 1) return;
  
  const targetTime = phaseProgress * video.duration;
  // Performance safeguard: only change currentTime if it differs significantly
  if (Math.abs(video.currentTime - targetTime) > 0.015) {
    video.currentTime = targetTime;
  }
}

function handleTextsAndSections(progress) {
  const T1 = 0.3333;
  const T2 = 0.6667;
  
  // -- SECTION 1: Phase 1 Text Dynamic crossfades & SVG blueprint overlay --
  if (progress < T1) {
    phase1Container.classList.remove('opacity-0');
    phase1Container.style.opacity = 1;
    phase2Container.style.opacity = 0;
    phase3Container.style.opacity = 0;
    
    const p1 = progress / T1; // runs 0.0 to 1.0
    
    // Text 1: "Vision to Reality"
    let t1Op = 0;
    if (p1 <= 0.15) {
      t1Op = 1;
    } else if (p1 > 0.15 && p1 < 0.35) {
      t1Op = 1 - (p1 - 0.15) / 0.20;
    }
    updateTextOpacityAndTransform(p1Text1, t1Op);
    
    // Text 2: "Building the Future"
    let t2Op = 0;
    if (p1 > 0.30 && p1 < 0.45) {
      t2Op = (p1 - 0.30) / 0.15;
    } else if (p1 >= 0.45 && p1 <= 0.58) {
      t2Op = 1;
    } else if (p1 > 0.58 && p1 < 0.73) {
      t2Op = 1 - (p1 - 0.58) / 0.15;
    }
    updateTextOpacityAndTransform(p1Text2, t2Op);
    
    // Text 3: "The Masterpiece"
    let t3Op = 0;
    if (p1 > 0.68 && p1 < 0.83) {
      t3Op = (p1 - 0.68) / 0.15;
    } else if (p1 >= 0.83 && p1 <= 0.92) {
      t3Op = 1;
    } else if (p1 > 0.92) {
      t3Op = 1 - (p1 - 0.92) / 0.08; // fade out fully before transition
    }
    updateTextOpacityAndTransform(p1Text3, t3Op);
    
    // SVG Blueprint Entrance & Exit (Visible from progress 0.08 to 0.28)
    let bpOp = 0;
    if (progress >= 0.08 && progress < 0.28) {
      if (progress < 0.14) {
        bpOp = (progress - 0.08) / 0.06; // fade-in
      } else if (progress > 0.22) {
        bpOp = 1 - (progress - 0.22) / 0.06; // fade-out
      } else {
        bpOp = 1;
      }
    }
    blueprintOverlay.style.opacity = bpOp;
    if (bpOp > 0) {
      blueprintOverlay.classList.remove('pointer-events-none');
      blueprintOverlay.style.transform = `translateX(${(1 - bpOp) * -20}px)`;
    } else {
      blueprintOverlay.classList.add('pointer-events-none');
    }

    // Hide other sections
    hotspotsContainer.style.opacity = 0;
    hotspotsContainer.classList.add('pointer-events-none');
    vehicleVisualizer.style.opacity = 0;
    vehicleVisualizer.classList.add('pointer-events-none');
    
  } 
  // -- SECTION 2: Phase 2 Text & Pulsing Material Hotspots --
  else if (progress >= T1 && progress < T2) {
    phase1Container.style.opacity = 0;
    phase2Container.classList.remove('opacity-0');
    phase3Container.style.opacity = 0;
    
    const p2 = (progress - T1) / (T2 - T1); // runs 0.0 to 1.0
    
    let p2Opacity = 0;
    if (p2 < 0.15) {
      p2Opacity = p2 / 0.15;
    } else if (p2 > 0.85) {
      p2Opacity = 1 - (p2 - 0.85) / 0.15;
    } else {
      p2Opacity = 1;
    }
    
    phase2Container.style.opacity = p2Opacity;
    const translateY = (1 - p2Opacity) * 20;
    phase2Container.style.transform = `translateY(${translateY}px)`;

    // Blueprint overlay hidden
    blueprintOverlay.style.opacity = 0;
    blueprintOverlay.classList.add('pointer-events-none');

    // Material Hotspots Entrance & Exit (Visible from progress 0.38 to 0.62)
    let hsOp = 0;
    if (progress >= 0.38 && progress < 0.62) {
      if (progress < 0.44) {
        hsOp = (progress - 0.38) / 0.06; // fade-in
      } else if (progress > 0.56) {
        hsOp = 1 - (progress - 0.56) / 0.06; // fade-out
      } else {
        hsOp = 1;
      }
    }
    hotspotsContainer.style.opacity = hsOp;
    if (hsOp > 0) {
      hotspotsContainer.classList.remove('pointer-events-none');
    } else {
      hotspotsContainer.classList.add('pointer-events-none');
      if (isHotspotDrawerOpen) {
        closeHotspotDetails();
      }
    }

    // Vehicle visualizer hidden
    vehicleVisualizer.style.opacity = 0;
    vehicleVisualizer.classList.add('pointer-events-none');
  } 
  // -- SECTION 3: Phase 3 Text & Hypercar Configurator Panel --
  else {
    phase1Container.style.opacity = 0;
    phase2Container.style.opacity = 0;
    phase3Container.classList.remove('opacity-0');
    
    const p3 = (progress - T2) / (1 - T2); // runs 0.0 to 1.0
    
    let p3Opacity = 0;
    if (p3 < 0.2) {
      p3Opacity = p3 / 0.2;
    } else {
      p3Opacity = 1;
    }
    
    phase3Container.style.opacity = p3Opacity;
    const translateY = (1 - p3Opacity) * 20;
    phase3Container.style.transform = `translateY(${translateY}px)`;

    // Hide Phase 1 & 2 items
    blueprintOverlay.style.opacity = 0;
    blueprintOverlay.classList.add('pointer-events-none');
    hotspotsContainer.style.opacity = 0;
    hotspotsContainer.classList.add('pointer-events-none');
    if (isHotspotDrawerOpen) {
      closeHotspotDetails();
    }

    // Vehicle Configurator Entrance (Visible from progress 0.72 onwards)
    let vOp = 0;
    if (progress >= 0.72 && progress < 0.98) {
      if (progress < 0.78) {
        vOp = (progress - 0.72) / 0.06; // fade-in
      } else if (progress > 0.92) {
        vOp = 1 - (progress - 0.92) / 0.06; // fade-out before final contact specs
      } else {
        vOp = 1;
      }
    }
    vehicleVisualizer.style.opacity = vOp;
    if (vOp > 0) {
      vehicleVisualizer.classList.remove('pointer-events-none');
    } else {
      vehicleVisualizer.classList.add('pointer-events-none');
    }
  }
}

function updateTextOpacityAndTransform(element, opacity) {
  if (!element) return;
  element.style.opacity = opacity;
  if (opacity > 0) {
    element.classList.remove('hidden');
    const translateY = (1 - opacity) * 24;
    const scale = 0.97 + (opacity * 0.03);
    element.style.transform = `translateY(${translateY}px) scale(${scale})`;
  } else {
    element.classList.add('hidden');
  }
}

function handleTelemetry(progress) {
  const T1 = 0.3333;
  const T2 = 0.6667;
  
  // 1. Altitude & Battery telemetry calculations
  let altitude = 35.0;
  let extOp = 0, intOp = 0, garOp = 0;
  
  if (progress < T1) {
    const p1 = progress / T1;
    altitude = 35.0 - p1 * 27.0; // flies down from 35.0m to 8.0m
    extOp = p1 > 0.9 ? (1.0 - p1) / 0.1 : 1.0;
  } else if (progress >= T1 && progress < T2) {
    const p2 = (progress - T1) / (T2 - T1);
    altitude = 8.0 - p2 * 5.2; // descends through building from 8.0m to 2.8m
    
    if (p2 < 0.1) intOp = p2 / 0.1;
    else if (p2 > 0.9) intOp = (1 - p2) / 0.1;
    else intOp = 1.0;
  } else {
    const p3 = (progress - T2) / (1 - T2);
    altitude = 2.8 - p3 * 9.3; // enters basement garage down to -6.5m
    garOp = p3 < 0.15 ? p3 / 0.15 : 1.0;
  }
  
  // Update altitude display
  if (elevationHud) {
    elevationHud.textContent = `${altitude.toFixed(1)}M`;
  }
  
  // Update battery display
  if (batteryHud) {
    const batteryVal = Math.floor(98 - progress * 7);
    batteryHud.textContent = `${batteryVal}%`;
  }
  
  // Update scroll speed display
  if (speedHud) {
    const scrollDiff = Math.abs(currentScroll - previousScroll);
    const targetSpeed = scrollDiff * 450; // calibrate speed representation
    currentSpeed = lerp(currentSpeed, targetSpeed, 0.08);
    const displaySpeed = (currentSpeed + 0.2).toFixed(1);
    speedHud.textContent = `${displaySpeed}M/S`;
  }
  
  // 2. Animate drone stabilizer gimbal widgets
  if (compassSvg) {
    const headingAngle = progress * 180; // gimbal rotates 180 degrees over timeline
    compassSvg.style.transform = `rotate(${headingAngle}deg)`;
  }
  if (rollVal) {
    const stabilizerSway = (Math.sin(progress * Math.PI * 6.5) * 3.6).toFixed(1);
    rollVal.textContent = `${stabilizerSway}°`;
  }
  
  // 3. Telemetry panel fade triggers (Right specs HUD)
  updateSpecVisibility(specExterior, extOp);
  updateSpecVisibility(specInterior, intOp);
  updateSpecVisibility(specGarage, garOp);
}

function updateSpecVisibility(element, opacity) {
  if (!element) return;
  if (opacity > 0) {
    element.classList.remove('hidden');
    element.offsetHeight; // force reflow
    element.style.opacity = opacity;
    element.style.transform = `translateX(${(1 - opacity) * 16}px)`;
  } else {
    element.style.opacity = 0;
    element.style.transform = `translateX(16px)`;
    element.classList.add('hidden');
  }
}

// 3. Synthesizer Sound Engine (Web Audio API)
function initAudio() {
  if (audioCtx) return;
  
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContextClass();
    
    // Create base oscillators for rich low-frequency cinematic chord drone
    synthOsc1 = audioCtx.createOscillator();
    synthOsc2 = audioCtx.createOscillator();
    
    synthOsc1.type = 'sawtooth';
    synthOsc1.frequency.setValueAtTime(48.99, audioCtx.currentTime); // G1 note (deep rumble)
    
    synthOsc2.type = 'triangle';
    synthOsc2.frequency.setValueAtTime(97.99, audioCtx.currentTime); // G2 note (octave higher warmth)
    
    // Create Lowpass filter to keep sound warm and filtered
    filterNode = audioCtx.createBiquadFilter();
    filterNode.type = 'lowpass';
    filterNode.frequency.setValueAtTime(700, audioCtx.currentTime);
    filterNode.Q.setValueAtTime(2.5, audioCtx.currentTime);
    
    // Volume envelope
    mainGain = audioCtx.createGain();
    mainGain.gain.setValueAtTime(0.0, audioCtx.currentTime); // silent start
    
    // Connection matrix
    synthOsc1.connect(filterNode);
    synthOsc2.connect(filterNode);
    filterNode.connect(mainGain);
    mainGain.connect(audioCtx.destination);
    
    // Trigger audio nodes
    synthOsc1.start(0);
    synthOsc2.start(0);
  } catch (error) {
    console.error("Web Audio API failed to load", error);
  }
}

window.toggleAudio = function() {
  const button = document.getElementById('soundwave-toggle');
  
  if (!audioCtx) {
    initAudio();
  }
  
  if (!audioCtx) return; // Audio not supported
  
  if (isAudioPlaying) {
    // Fade out gain
    mainGain.gain.linearRampToValueAtTime(0.0, audioCtx.currentTime + 0.5);
    setTimeout(() => {
      if (!isAudioPlaying) {
        audioCtx.suspend();
      }
    }, 550);
    
    button.classList.add('soundwave-paused');
    isAudioPlaying = false;
  } else {
    // Resume context and fade in
    audioCtx.resume().then(() => {
      mainGain.gain.linearRampToValueAtTime(0.14, audioCtx.currentTime + 0.6); // comfortable low pad volume
    });
    
    button.classList.remove('soundwave-paused');
    isAudioPlaying = true;
  }
  
  // Synchronize mobile menu status indicator if present
  syncMobileAudioIndicator();
};

function modulateAudio(progress) {
  if (isAudioPlaying && filterNode && audioCtx) {
    // As progress goes 0 -> 1, filter frequency drops 800Hz -> 200Hz (deeper, muffled, bassier sound)
    const cutoff = 800 - (progress * 580);
    filterNode.frequency.setTargetAtTime(cutoff, audioCtx.currentTime, 0.12);
  }
}

function syncMobileAudioIndicator() {
  const statusEl = document.getElementById('mobile-audio-status');
  if (statusEl) {
    statusEl.textContent = isAudioPlaying ? "ON" : "OFF";
    if (isAudioPlaying) {
      statusEl.classList.remove('bg-gold/10', 'text-gold');
      statusEl.classList.add('bg-green-500/10', 'text-green-500');
    } else {
      statusEl.classList.remove('bg-green-500/10', 'text-green-500');
      statusEl.classList.add('bg-gold/10', 'text-gold');
    }
  }
}

// 4. Hotspot Details Interactivity (Phase 2 Wood & Stone details)
let isHotspotDrawerOpen = false;
const materialData = {
  stone: {
    title: "Amalfi Travertine",
    subtitle: "QUARRIED IN TUSCANY",
    desc: "A rich, organic sedimentary limestone formed by thermal hot springs. Sourced directly from central Italy, each slab is hand-finished with an open-pore texture that highlights natural micro-vaults and catches golden coastal sunlight.",
    specs: [
      { label: "FINISH", val: "Aged honed, open-pore" },
      { label: "COLORWAY", val: "Avorio travertine warm gold" },
      { label: "THICKNESS", val: "30mm custom cut slabs" },
      { label: "SEALANT", val: "Organic hydrophobic hybrid" }
    ]
  },
  wood: {
    title: "Smoked Walnut",
    subtitle: "SUSTAINABLE FORESTRY",
    desc: "Premium American walnut wood treated with an organic fuming process to achieve a deep, chocolate-brown lustre. Built in large, horizontal-grain slats to produce acoustic dampening and warm geometric rhythm.",
    specs: [
      { label: "FINISH", val: "Ultra-matte natural oil" },
      { label: "JOINERY", val: "Seamless tongue-and-groove" },
      { label: "ACOUSTIC", val: "Class A dampening felt backing" },
      { label: "SOURCE", val: "FSC certified sustainable woodland" }
    ]
  }
};

window.openHotspotDetails = function(materialKey) {
  const data = materialData[materialKey];
  if (!data) return;
  
  const drawer = document.getElementById('hotspot-drawer');
  const content = document.getElementById('hotspot-content');
  
  let specsHtml = '';
  data.specs.forEach(s => {
    specsHtml += `
      <div class="border-b border-white/5 py-3 flex justify-between text-[9px] hud-font">
        <span class="text-white/40 uppercase tracking-widest">${s.label}</span>
        <span class="text-white font-medium uppercase tracking-wider">${s.val}</span>
      </div>
    `;
  });
  
  content.innerHTML = `
    <span class="text-[9px] uppercase tracking-[0.3em] text-gold font-semibold block mb-1.5">${data.subtitle}</span>
    <h3 class="text-xl font-light tracking-[0.1em] uppercase mb-4 text-white">${data.title}</h3>
    <p class="text-[11px] text-white/50 leading-relaxed font-light mb-6">${data.desc}</p>
    <div class="flex flex-col gap-1 border-t border-white/10 pt-4">
      ${specsHtml}
    </div>
  `;
  
  drawer.classList.add('active');
  isHotspotDrawerOpen = true;
};

window.closeHotspotDetails = function() {
  const drawer = document.getElementById('hotspot-drawer');
  if (drawer) {
    drawer.classList.remove('active');
  }
  isHotspotDrawerOpen = false;
};

// 5. Vehicle Custom Configuration Options Selector (Phase 3)
const carData = {
  apollo: {
    name: "Apollo Hypercar",
    desc: "A full-carbon track weapon integrated directly into your private elevator platform, ready for dispatch at a keystroke.",
    specs: {
      power: "1,200 HP HYBRID",
      weight: "1,150 KG CARBON",
      drive: "QUAD-MOTOR AWD",
      accel: "0-100 KM/H 1.85S"
    }
  },
  atlas: {
    name: "Atlas Electric SUV",
    desc: "Biometric security vault and extreme-terrain performance, seamlessly charging on the induction garage floorplate.",
    specs: {
      power: "850 HP ELECTRIC",
      weight: "2,400 KG ARMORED",
      drive: "SOLID-STATE BATTERY",
      accel: "0-100 KM/H 3.10S"
    }
  },
  helios: {
    name: "Helios Grand Tourer",
    desc: "Bespoke coachbuilt touring masterwork designed for Amalfi coastlines, fitted with matching custom luggage set.",
    specs: {
      power: "V12 TWIN-TURBO 720HP",
      weight: "1,650 KG ALUMINUM",
      drive: "REAR-WHEEL BIAS",
      accel: "0-100 KM/H 3.40S"
    }
  }
};

let currentCar = 'apollo';

window.selectCar = function(carKey) {
  const data = carData[carKey];
  if (!data) return;
  
  currentCar = carKey;
  
  // Update text elements
  const nameEl = document.getElementById('selected-car-name');
  const descEl = document.getElementById('selected-car-desc');
  if (nameEl) nameEl.textContent = data.name;
  if (descEl) descEl.textContent = data.desc;
  
  // Update specs HUD dynamically (Garage Specs block)
  const specBlock = document.getElementById('hud-spec-garage');
  if (specBlock) {
    specBlock.innerHTML = `
      <div class="text-gold font-semibold text-[10px] tracking-widest mb-1.5">${data.name.toUpperCase()} SPECS</div>
      <div>POWER: ${data.specs.power}</div>
      <div>WEIGHT: ${data.specs.weight}</div>
      <div>DRIVE: ${data.specs.drive}</div>
      <div>ACCEL: ${data.specs.accel}</div>
    `;
  }
  
  // Toggle selection tab styling
  const buttons = document.querySelectorAll('.car-tab-btn');
  buttons.forEach(btn => {
    btn.classList.remove('border-gold', 'text-gold', 'active');
    btn.classList.add('border-white/20', 'text-white/60');
  });
  
  const activeBtn = document.getElementById(`car-btn-${carKey}`);
  if (activeBtn) {
    activeBtn.classList.remove('border-white/20', 'text-white/60');
    activeBtn.classList.add('border-gold', 'text-gold', 'active');
  }
};

// 6. Mobile Menu Overlay state controllers
window.toggleMobileMenu = function() {
  const menu = document.getElementById('mobile-menu');
  const button = document.getElementById('mobile-menu-toggle');
  
  if (!menu || !button) return;
  
  if (isMobileMenuOpen) {
    menu.classList.remove('opacity-100');
    menu.classList.add('opacity-0', 'pointer-events-none');
    button.classList.remove('burger-active');
    isMobileMenuOpen = false;
  } else {
    menu.classList.remove('opacity-0', 'pointer-events-none');
    menu.classList.add('opacity-100');
    button.classList.add('burger-active');
    isMobileMenuOpen = true;
    
    // Sync the status text of audio
    syncMobileAudioIndicator();
  }
};

window.mobileNavTo = function(percent) {
  // Close menu and navigate
  window.toggleMobileMenu();
  window.scrollToPhase(percent);
};

window.mobileNavToInquire = function() {
  window.toggleMobileMenu();
  window.openInquiryModal();
};

window.mobileToggleAudio = function() {
  window.toggleAudio();
};

// 7. Modal inquiry trigger functions
window.openInquiryModal = function() {
  const modal = document.getElementById('inquiry-modal');
  const modalContent = document.getElementById('inquiry-modal-content');
  
  modal.classList.remove('pointer-events-none');
  modal.classList.add('opacity-100');
  modalContent.classList.remove('scale-95');
  modalContent.classList.add('scale-100');
};

window.closeInquiryModal = function() {
  const modal = document.getElementById('inquiry-modal');
  const modalContent = document.getElementById('inquiry-modal-content');
  
  modal.classList.add('pointer-events-none');
  modal.classList.remove('opacity-100');
  modalContent.classList.remove('scale-100');
  modalContent.classList.add('scale-95');
};

window.submitInquiryForm = function(e) {
  e.preventDefault();
  
  // Show toast notification
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  
  toastMsg.textContent = `Acquisition Request Received`;
  
  // Animate toast
  toast.classList.remove('translate-y-24', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');
  
  // Close Modal
  closeInquiryModal();
  
  // Reset Form
  document.getElementById('inquiry-form').reset();
  
  // Clear toast after 4s
  setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('translate-y-24', 'opacity-0');
  }, 4000);
};

// =========================================================================
// 8. INTERACTIVE 3D ARCHITECTURAL CUTAWAY FLOORPLAN & BOOKING ENGINE
// =========================================================================

let bookingViewMode = 'cutaway'; // 'cutaway' or 'facade'
let currentSelectedRoomId = 'suite-501';

const cutawayFloorplanRooms = [
  {
    id: 'suite-501',
    unitNumber: 'SUITE 501',
    floor: 5,
    title: 'Sky Penthouse Master Sanctuary',
    category: 'PENTHOUSE',
    area: '340 m²',
    beds: '4 Bedrooms • 5 Baths',
    view: '360° Tyrrhenian Sea & Amalfi Cliff',
    priceNight: 2800,
    priceSale: '$4,200,000',
    status: 'AVAILABLE',
    badge: 'VIP PENTHOUSE',
    image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=80',
    features: ['Private Rooftop Helipad Access', 'Infinity Edge Swimming Pool', 'Private Biometric Elevator', 'Integrated Smart Home Matrix'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-502',
    unitNumber: 'SUITE 502',
    floor: 5,
    title: 'Crown Horizon Penthouse',
    category: 'PENTHOUSE',
    area: '290 m²',
    beds: '3 Bedrooms • 4 Baths',
    view: 'Panoramic Coastline View',
    priceNight: 2400,
    priceSale: '$3,600,000',
    status: 'RESERVED',
    badge: 'EXCLUSIVE PENTHOUSE',
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80',
    features: ['Outdoor Heated Hydrotherapy Spa', 'Custom Italian Travertine Finishing', 'Private Wine Cellar', 'Floor-to-Ceiling Motorized Glass'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-401',
    unitNumber: 'SUITE 401',
    floor: 4,
    title: 'Amalfi Royal Ocean Suite',
    category: 'ROYAL SUITE',
    area: '230 m²',
    beds: '3 Bedrooms • 3 Baths',
    view: 'Direct Ocean View',
    priceNight: 1950,
    priceSale: '$2,850,000',
    status: 'AVAILABLE',
    badge: 'ROYAL LEVEL',
    image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=800&q=80',
    features: ['Wraparound Sun Terrace', 'Teak Wood Finishing', 'Designer Chef Kitchen', 'Acoustic Soundproofing'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-402',
    unitNumber: 'SUITE 402',
    floor: 4,
    title: 'Sunset Panorama Suite',
    category: 'ROYAL SUITE',
    area: '210 m²',
    beds: '2 Bedrooms • 3 Baths',
    view: 'West Sunset View',
    priceNight: 1750,
    priceSale: '$2,500,000',
    status: 'AVAILABLE',
    badge: 'ROYAL LEVEL',
    image: 'https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=800&q=80',
    features: ['Private Plunge Pool', 'Marble Spa Bathrooms', 'Smart Lighting Matrix', 'Sub-Zero Appliances'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-301',
    unitNumber: 'SUITE 301',
    floor: 3,
    title: 'Executive Duplex Loft A',
    category: 'EXECUTIVE DUPLEX',
    area: '180 m²',
    beds: '2 Bedrooms • 2 Baths',
    view: 'Cliff & Bay View',
    priceNight: 1400,
    priceSale: '$1,950,000',
    status: 'AVAILABLE',
    badge: 'DUPLEX LEVEL',
    image: 'https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=800&q=80',
    features: ['Double-Height Ceilings (6M)', 'Mezzanine Master Lounge', 'Automated Blinds', 'Private Balcony'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-302',
    unitNumber: 'SUITE 302',
    floor: 3,
    title: 'Executive Duplex Loft B',
    category: 'EXECUTIVE DUPLEX',
    area: '175 m²',
    beds: '2 Bedrooms • 2 Baths',
    view: 'Bay View',
    priceNight: 1350,
    priceSale: '$1,880,000',
    status: 'RESERVED',
    badge: 'DUPLEX LEVEL',
    image: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=800&q=80',
    features: ['Contemporary Open-Plan', 'Polished Concrete & Oak', 'Integrated Audio System', 'Dual Vanity Baths'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-201',
    unitNumber: 'SUITE 201',
    floor: 2,
    title: 'Garden Mediterranean Villa',
    category: 'GARDEN VILLA',
    area: '260 m²',
    beds: '3 Bedrooms • 3 Baths',
    view: 'Private Garden & Sea View',
    priceNight: 1600,
    priceSale: '$2,300,000',
    status: 'AVAILABLE',
    badge: 'GARDEN LEVEL',
    image: 'https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=800&q=80',
    features: ['Private Olive Grove Courtyard', 'Outdoor Kitchen & Firepit', 'Direct Pool Walkout', 'Zen Water Feature'],
    gridClass: 'col-span-12 sm:col-span-6'
  },
  {
    id: 'suite-101',
    unitNumber: 'SUITE 101',
    floor: 1,
    title: 'Wellness & Hydro-Spa Loft',
    category: 'WELLNESS SPA',
    area: '140 m²',
    beds: '1 Bedroom • 2 Baths',
    view: 'Botanical Garden View',
    priceNight: 950,
    priceSale: '$1,350,000',
    status: 'AVAILABLE',
    badge: 'WELLNESS LEVEL',
    image: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80',
    features: ['Direct Spa & Sauna Access', 'Private Hammam Room', 'Hydro-Massage Bath', 'Purified Oxygen HVAC'],
    gridClass: 'col-span-12 sm:col-span-6'
  }
];

const buildingData = {
  floors: [
    { id: 5, label: 'FLOOR 05 // SKY PENTHOUSE MATRIX', type: 'Penthouse Level' },
    { id: 4, label: 'FLOOR 04 // PANORAMA ROYAL SUITES', type: 'Royal Level' },
    { id: 3, label: 'FLOOR 03 // EXECUTIVE DUPLEX LOFTS', type: 'Executive Level' },
    { id: 2, label: 'FLOOR 02 // AMALFI GARDEN VILLAS', type: 'Villa Level' },
    { id: 1, label: 'FLOOR 01 // LOBBY, CONCIERGE & SPA', type: 'Amenities Level' },
  ]
};

function initBuildingFacade() {
  renderInteractiveDiagram();
  renderRoomInspector(currentSelectedRoomId);
}

window.switchBookingViewMode = function(mode) {
  bookingViewMode = mode;
  const cutawayTab = document.getElementById('view-tab-cutaway');
  const facadeTab = document.getElementById('view-tab-facade');

  if (cutawayTab && facadeTab) {
    if (mode === 'cutaway') {
      cutawayTab.classList.add('active');
      cutawayTab.classList.remove('text-white/60');
      facadeTab.classList.remove('active');
      facadeTab.classList.add('text-white/60');
    } else {
      facadeTab.classList.add('active');
      facadeTab.classList.remove('text-white/60');
      cutawayTab.classList.remove('active');
      cutawayTab.classList.add('text-white/60');
    }
  }

  renderInteractiveDiagram();
};

function renderInteractiveDiagram() {
  const container = document.getElementById('interactive-diagram-container');
  if (!container) return;

  if (bookingViewMode === 'cutaway') {
    renderTopDownCutawayFloorplan(container);
  } else {
    renderTowerFacadeView(container);
  }
}

// 1. TOP-DOWN 3D ARCHITECTURAL CUTAWAY FLOORPLAN RENDERER (CLEAN MINIMALIST SLOTS)
function renderTopDownCutawayFloorplan(container) {
  let html = `
    <div class="flex justify-between items-center mb-5 border-b border-white/10 pb-3">
      <div class="flex items-center gap-3">
        <div class="w-2.5 h-2.5 rounded-full bg-gold animate-ping"></div>
        <span class="hud-font text-[10px] uppercase tracking-widest text-gold font-semibold">BUILDING RESIDENCES BLUEPRINT</span>
      </div>
      <span class="hud-font text-[8px] text-white/40 uppercase tracking-widest">SELECT ANY UNIT SLOT</span>
    </div>

    <!-- Minimalist Architectural Unit Slots Grid -->
    <div class="floorplan-grid-overlay p-4 rounded border border-white/10 grid grid-cols-12 gap-3.5 relative">
  `;

  cutawayFloorplanRooms.forEach(room => {
    const isSelected = room.id === currentSelectedRoomId;
    const isBooked = room.status === 'RESERVED';

    html += `
      <div 
        onclick="selectCutawayRoom('${room.id}')"
        class="floorplan-room-card ${room.gridClass} ${isSelected ? 'active' : ''} ${isBooked ? 'booked' : ''} p-4 rounded flex justify-between items-center transition-all"
      >
        <div>
          <div class="flex items-center gap-2.5 mb-1">
            <span class="hud-font text-sm font-bold text-white tracking-wider">${room.unitNumber}</span>
            <span class="text-[8px] px-2 py-0.5 rounded font-mono ${isBooked ? 'status-badge-reserved' : 'status-badge-available'}">
              ${room.status}
            </span>
          </div>
          <div class="text-[9px] text-white/40 uppercase tracking-widest hud-font">${room.category}</div>
        </div>

        <div class="text-right">
          <span class="hud-font text-sm font-bold text-gold block">$${room.priceNight.toLocaleString()}</span>
          <span class="text-[7px] uppercase tracking-wider text-white/40 font-mono">PER NIGHT</span>
        </div>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
}

// 2. TOWER FACADE MATRIX RENDERER
function renderTowerFacadeView(container) {
  let html = `
    <div class="flex justify-between items-center mb-5 border-b border-white/10 pb-3">
      <div class="flex items-center gap-3">
        <div class="w-2.5 h-2.5 rounded-full bg-gold animate-ping"></div>
        <span class="hud-font text-[10px] uppercase tracking-widest text-gold font-semibold">TOWER FACADE ELEVATION</span>
      </div>
      <span class="hud-font text-[8px] text-white/40 uppercase tracking-widest">MULTI-LEVEL UNITS</span>
    </div>

    <div class="flex flex-col gap-3">
  `;

  buildingData.floors.forEach(floor => {
    html += `
      <div class="building-floor bg-white/5 border border-white/10 p-4 rounded flex flex-col gap-2">
        <div class="flex justify-between items-center hud-font text-[9px] text-white/50 border-b border-white/5 pb-2">
          <span class="text-gold font-semibold tracking-wider">${floor.label}</span>
          <span class="font-mono text-white/40">${floor.type}</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-1">
          <div onclick="selectCutawayRoom('master-suite')" class="unit-window p-3 rounded flex justify-between items-center cursor-pointer">
            <div>
              <span class="hud-font text-xs font-bold text-white block">SUITE 0${floor.id}1 WEST</span>
              <span class="text-[9px] text-white/60">Panoramic Coastline Suite • 240 m²</span>
            </div>
            <span class="hud-font text-xs font-bold text-gold">$2,800</span>
          </div>

          <div onclick="selectCutawayRoom('living-salon')" class="unit-window p-3 rounded flex justify-between items-center cursor-pointer">
            <div>
              <span class="hud-font text-xs font-bold text-white block">SUITE 0${floor.id}2 EAST</span>
              <span class="text-[9px] text-white/60">Executive Grand Salon • 190 m²</span>
            </div>
            <span class="hud-font text-xs font-bold text-gold">$2,400</span>
          </div>
        </div>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
}

window.selectCutawayRoom = function(roomId) {
  currentSelectedRoomId = roomId;
  renderInteractiveDiagram();
  renderRoomInspector(roomId);
};

function renderRoomInspector(roomId) {
  const container = document.getElementById('unit-inspector-panel');
  if (!container) return;

  const room = cutawayFloorplanRooms.find(r => r.id === roomId) || cutawayFloorplanRooms[0];
  const isBooked = room.status === 'RESERVED';

  let featuresList = room.features.map(f => `
    <li class="flex items-center gap-2 text-xs text-white/80">
      <span class="w-1.5 h-1.5 rounded-full bg-gold"></span>
      <span>${f}</span>
    </li>
  `).join('');

  container.innerHTML = `
    <div class="flex flex-col gap-4">
      <div class="relative w-full h-48 rounded overflow-hidden border border-white/10 group">
        <img src="${room.image}" alt="${room.title}" class="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105">
        <div class="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent"></div>
        <div class="absolute bottom-3 left-3 right-3 flex justify-between items-end">
          <div>
            <span class="text-[8px] uppercase tracking-[0.25em] text-gold font-bold hud-font">${room.badge}</span>
            <h4 class="text-base font-light text-white uppercase tracking-wider">${room.title}</h4>
          </div>
          <span class="text-sm font-bold text-gold hud-font">$${room.priceNight.toLocaleString()} <span class="text-[8px] text-white/40">/ NIGHT</span></span>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2 text-[9px] hud-font bg-white/5 p-3 rounded border border-white/10">
        <div>
          <span class="text-white/40 block">ROOM CELL</span>
          <span class="text-white font-semibold">${room.unitNumber}</span>
        </div>
        <div>
          <span class="text-white/40 block">ROOM AREA</span>
          <span class="text-white font-semibold">${room.area}</span>
        </div>
        <div>
          <span class="text-white/40 block">LAYOUT CONFIG</span>
          <span class="text-white font-semibold">${room.beds}</span>
        </div>
        <div>
          <span class="text-white/40 block">ORIENTATION</span>
          <span class="text-white font-semibold">${room.view}</span>
        </div>
      </div>

      <div class="flex flex-col gap-2 border-t border-white/10 pt-3">
        <span class="text-[9px] uppercase tracking-widest text-gold font-semibold hud-font">INTERIOR & AMENITIES MATRIX</span>
        <ul class="flex flex-col gap-1.5">
          ${featuresList}
        </ul>
      </div>
    </div>

    <div class="border-t border-white/10 pt-4 mt-6">
      <div class="flex justify-between items-center mb-3 text-xs hud-font">
        <span class="text-white/50">ESTATE VALUATION:</span>
        <span class="text-white font-bold">${room.priceSale}</span>
      </div>
      <button 
        onclick="openBookingModal('${room.id}')"
        ${isBooked ? 'disabled' : ''}
        class="w-full py-4 ${isBooked ? 'bg-white/10 text-white/40 cursor-not-allowed' : 'bg-gold text-black hover:bg-white'} text-xs uppercase tracking-[0.2em] font-semibold transition-colors duration-300 shadow-[0_0_20px_rgba(212,175,55,0.25)]">
        ${isBooked ? 'ROOM RESERVED' : `INITIATE RESERVATION // ${room.title.toUpperCase()}`}
      </button>
    </div>
  `;
}

// Navigation Helpers
window.scrollToBuildingSection = function() {
  const section = document.getElementById('building-booking-section');
  if (section) {
    section.scrollIntoView({ behavior: 'smooth' });
  }
};

window.mobileNavToBuilding = function() {
  window.toggleMobileMenu();
  window.scrollToBuildingSection();
};

// Booking Modal Controls
window.openBookingModal = function(roomId) {
  const targetId = roomId || currentSelectedRoomId || 'master-suite';
  const room = cutawayFloorplanRooms.find(r => r.id === targetId) || cutawayFloorplanRooms[0];

  const modal = document.getElementById('booking-modal');
  const content = document.getElementById('booking-modal-content');
  if (!modal || !content) return;

  document.getElementById('booking-unit-id').value = room.id;
  document.getElementById('booking-unit-title').textContent = `Reserve ${room.title}`;
  document.getElementById('booking-unit-subtitle').textContent = room.badge;
  document.getElementById('booking-unit-specs').textContent = `${room.unitNumber} • ${room.area} • ${room.beds}`;
  document.getElementById('booking-unit-price').textContent = `$${room.priceNight.toLocaleString()} / night`;

  // Default dates
  const today = new Date();
  const checkinDate = new Date(today);
  checkinDate.setDate(today.getDate() + 3);
  const checkoutDate = new Date(today);
  checkoutDate.setDate(today.getDate() + 6);

  document.getElementById('booking-checkin').value = checkinDate.toISOString().split('T')[0];
  document.getElementById('booking-checkout').value = checkoutDate.toISOString().split('T')[0];

  calculateBookingTotal();

  modal.classList.remove('pointer-events-none');
  modal.classList.add('opacity-100');
  content.classList.remove('scale-95');
  content.classList.add('scale-100');
};

window.closeBookingModal = function() {
  const modal = document.getElementById('booking-modal');
  const content = document.getElementById('booking-modal-content');
  if (!modal || !content) return;

  modal.classList.add('pointer-events-none');
  modal.classList.remove('opacity-100');
  content.classList.remove('scale-100');
  content.classList.add('scale-95');
};

window.calculateBookingTotal = function() {
  const roomId = document.getElementById('booking-unit-id').value || 'master-suite';
  const room = cutawayFloorplanRooms.find(r => r.id === roomId) || cutawayFloorplanRooms[0];

  const checkinVal = document.getElementById('booking-checkin').value;
  const checkoutVal = document.getElementById('booking-checkout').value;

  let nights = 1;
  if (checkinVal && checkoutVal) {
    const d1 = new Date(checkinVal);
    const d2 = new Date(checkoutVal);
    const diffTime = d2 - d1;
    nights = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  }

  let addonsTotal = 0;
  if (document.getElementById('addon-helipad').checked) addonsTotal += parseFloat(document.getElementById('addon-helipad').value);
  if (document.getElementById('addon-chef').checked) addonsTotal += parseFloat(document.getElementById('addon-chef').value) * nights;
  if (document.getElementById('addon-yacht').checked) addonsTotal += parseFloat(document.getElementById('addon-yacht').value) * nights;
  if (document.getElementById('addon-garage').checked) addonsTotal += parseFloat(document.getElementById('addon-garage').value) * nights;

  const baseTotal = nights * room.priceNight;
  const subtotal = baseTotal + addonsTotal;
  const taxes = subtotal * 0.10;
  const grandTotal = subtotal + taxes;

  document.getElementById('summary-nights').textContent = `${nights} Night(s) ($${baseTotal.toLocaleString()} USD)`;
  document.getElementById('summary-addons').textContent = `$${addonsTotal.toLocaleString()}`;
  document.getElementById('summary-taxes').textContent = `$${taxes.toLocaleString(undefined, {maximumFractionDigits: 0})}`;
  document.getElementById('summary-total').textContent = `$${grandTotal.toLocaleString(undefined, {maximumFractionDigits: 0})} USD`;
};

window.submitBookingForm = function(e) {
  e.preventDefault();

  const roomId = document.getElementById('booking-unit-id').value || 'master-suite';
  const room = cutawayFloorplanRooms.find(r => r.id === roomId) || cutawayFloorplanRooms[0];

  const checkin = document.getElementById('booking-checkin').value;
  const checkout = document.getElementById('booking-checkout').value;
  const guests = document.getElementById('booking-guests').value;
  const grandTotalText = document.getElementById('summary-total').textContent;

  // Generate reference number
  const refNum = 'KRN-' + Math.floor(100000 + Math.random() * 900000);

  // Update confirmation modal
  document.getElementById('confirm-ref').textContent = refNum;
  document.getElementById('confirm-unit').textContent = `${room.title} (${room.unitNumber})`;
  document.getElementById('confirm-dates').textContent = `${checkin} to ${checkout}`;
  document.getElementById('confirm-guests').textContent = `${guests} Guest(s)`;
  document.getElementById('confirm-total').textContent = grandTotalText;

  // Close booking modal and open confirmation dossier modal
  closeBookingModal();

  const confirmModal = document.getElementById('booking-confirmation-modal');
  if (confirmModal) {
    confirmModal.classList.remove('pointer-events-none');
    confirmModal.classList.add('opacity-100');
  }

  // Toast
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-message');
  if (toast && toastMsg) {
    toastMsg.textContent = `Reservation Dossier ${refNum} Issued!`;
    toast.classList.remove('translate-y-24', 'opacity-0');
    toast.classList.add('translate-y-0', 'opacity-100');
    setTimeout(() => {
      toast.classList.remove('translate-y-0', 'opacity-100');
      toast.classList.add('translate-y-24', 'opacity-0');
    }, 5000);
  }
};

window.closeConfirmationModal = function() {
  const modal = document.getElementById('booking-confirmation-modal');
  if (modal) {
    modal.classList.add('pointer-events-none');
    modal.classList.remove('opacity-100');
  }
};


