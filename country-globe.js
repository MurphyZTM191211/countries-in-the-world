class CountryGlobe {
  constructor(canvas, options) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d", { alpha: true });
    this.options = options;
    this.rotation = 0;
    this.tilt = 0;
    this.targetRotation = 0;
    this.targetTilt = 0;
    this.image = null;
    this.sourceCanvas = null;
    this.sourceContext = null;
    this.sourcePixels = null;
    this.dragging = false;
    this.pointerId = null;
    this.lastX = 0;
    this.lastY = 0;
    this.animationFrame = 0;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement);
    this.bindEvents();
    this.loadImagery();
  }

  bindEvents() {
    this.canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      this.dragging = true;
      this.pointerId = event.pointerId;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.style.cursor = "grabbing";
      cancelAnimationFrame(this.animationFrame);
    });

    this.canvas.addEventListener("pointermove", (event) => {
      if (!this.dragging || event.pointerId !== this.pointerId) return;
      const bounds = this.canvas.getBoundingClientRect();
      this.rotation += (event.clientX - this.lastX) * Math.PI * 2 / bounds.width;
      this.tilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2,
        this.tilt + (event.clientY - this.lastY) * Math.PI * 2 / bounds.height));
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.render();
    });

    const stopDragging = (event) => {
      if (event.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = null;
      this.canvas.style.cursor = "grab";
    };
    this.canvas.addEventListener("pointerup", stopDragging);
    this.canvas.addEventListener("pointercancel", stopDragging);
  }

  async loadImagery() {
    const url = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?service=WMS&request=GetMap&version=1.1.1&layers=BlueMarble_NextGeneration&styles=&srs=EPSG:4326&bbox=-180,-90,180,90&width=2048&height=1024&format=image/jpeg";
    try {
      const image = new Image();
      image.crossOrigin = "anonymous";
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      this.image = image;
      this.sourceCanvas = document.createElement("canvas");
      this.sourceCanvas.width = 2048;
      this.sourceCanvas.height = 1024;
      this.sourceContext = this.sourceCanvas.getContext("2d", { willReadFrequently: true });
      this.sourceContext.drawImage(image, 0, 0, 2048, 1024);
      this.sourcePixels = this.sourceContext.getImageData(0, 0, 2048, 1024).data;
    } catch (error) {
      console.warn("The country globe is using its local fallback texture:", error);
    }
    this.render();
  }

  setLocation(latitude, longitude) {
    this.location = { latitude: latitude * Math.PI / 180, longitude: longitude * Math.PI / 180 };
    this.targetRotation = -longitude * Math.PI / 180;
    this.targetTilt = latitude * Math.PI / 180;
    this.animateToLocation();
  }

  animateToLocation() {
    cancelAnimationFrame(this.animationFrame);
    const startRotation = this.rotation;
    const startTilt = this.tilt;
    const rotationDelta = Math.atan2(
      Math.sin(this.targetRotation - startRotation),
      Math.cos(this.targetRotation - startRotation)
    );
    const startedAt = performance.now();
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900;

    const step = (now) => {
      const progress = duration ? Math.min((now - startedAt) / duration, 1) : 1;
      const eased = progress * progress * (3 - 2 * progress);
      this.rotation = startRotation + rotationDelta * eased;
      this.tilt = startTilt + (this.targetTilt - startTilt) * eased;
      this.render();
      if (progress < 1) this.animationFrame = requestAnimationFrame(step);
    };
    this.animationFrame = requestAnimationFrame(step);
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.render();
    }
  }

  render() {
    const width = this.canvas.width;
    const height = this.canvas.height;
    if (!width || !height) return;

    const context = this.context;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * .47;
    const output = context.createImageData(width, height);
    const pixels = output.data;
    const source = this.sourceContext;
    const sourceWidth = this.sourceCanvas?.width || 0;
    const sourceHeight = this.sourceCanvas?.height || 0;
    const sourcePixels = this.sourcePixels;
    const cosTilt = Math.cos(this.tilt);
    const sinTilt = Math.sin(this.tilt);

    for (let y = 0; y < height; y += 1) {
      const relativeY = (centerY - y) / radius;
      for (let x = 0; x < width; x += 1) {
        const relativeX = (x - centerX) / radius;
        const distanceSquared = relativeX * relativeX + relativeY * relativeY;
        const pixelIndex = (y * width + x) * 4;
        if (distanceSquared > 1) {
          pixels[pixelIndex + 3] = 0;
          continue;
        }

        const depth = Math.sqrt(1 - distanceSquared);
        const latitude = Math.asin(relativeY * cosTilt + depth * sinTilt);
        const longitude = Math.atan2(relativeX, depth * cosTilt - relativeY * sinTilt) - this.rotation;
        const normalX = relativeX;
        const normalY = relativeY;
        const normalZ = depth;
        const light = Math.max(-0.22, normalX * -0.42 + normalY * 0.46 + normalZ * 0.78);
        const daylight = Math.max(0, Math.min(1, (light + 0.22) / .72));
        const edge = Math.pow(1 - depth, 2.7);
        const sourceX = Math.floor(((longitude + Math.PI) / (Math.PI * 2)) * sourceWidth) % sourceWidth;
        const sourceY = Math.floor((Math.PI / 2 - latitude) / Math.PI * sourceHeight);
        const sourceIndex = sourcePixels
          ? (Math.max(0, Math.min(sourceHeight - 1, sourceY)) * sourceWidth + (sourceX < 0 ? sourceX + sourceWidth : sourceX)) * 4
          : -1;

        let red = 8;
        let green = 33;
        let blue = 66;
        if (sourceIndex >= 0) {
          red = sourcePixels[sourceIndex];
          green = sourcePixels[sourceIndex + 1];
          blue = sourcePixels[sourceIndex + 2];
        }

        const illumination = 0.26 + 0.78 * daylight;
        pixels[pixelIndex] = Math.min(255, red * illumination + 28 * edge);
        pixels[pixelIndex + 1] = Math.min(255, green * illumination + 73 * edge);
        pixels[pixelIndex + 2] = Math.min(255, blue * illumination + 140 * edge);
        pixels[pixelIndex + 3] = 255;
      }
    }

    context.clearRect(0, 0, width, height);
    context.putImageData(output, 0, 0);
    context.save();
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.clip();
    const sheen = context.createRadialGradient(width * .28, height * .23, 0, centerX, centerY, radius);
    sheen.addColorStop(0, "rgba(210, 241, 255, .22)");
    sheen.addColorStop(.48, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(0, 5, 13, .42)");
    context.fillStyle = sheen;
    context.fillRect(0, 0, width, height);
    context.restore();

    this.positionMarker(centerX, centerY, radius, width, height);
  }

  positionMarker(centerX, centerY, radius, width, height) {
    const marker = this.options.marker;
    if (!this.location) return;
    const latitude = this.location.latitude;
    const longitude = this.location.longitude + this.rotation;
    const cosLatitude = Math.cos(latitude);
    const x = cosLatitude * Math.sin(longitude);
    const y = Math.sin(latitude) * Math.cos(this.tilt) - cosLatitude * Math.cos(longitude) * Math.sin(this.tilt);
    const depth = Math.sin(latitude) * Math.sin(this.tilt) + cosLatitude * Math.cos(longitude) * Math.cos(this.tilt);
    marker.hidden = depth <= 0;
    marker.style.left = `${(centerX + x * radius) / width * 100}%`;
    marker.style.top = `${(centerY - y * radius) / height * 100}%`;
  }
}
